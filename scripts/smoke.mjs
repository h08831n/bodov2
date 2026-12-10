#!/usr/bin/env node
import { spawn } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import pg from 'pg';
import fs from 'node:fs';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const projectRoot = path.resolve(__dirname, '..');

function loadEnv() {
  const envFile = path.resolve(projectRoot, '.env');
  const envExample = path.resolve(projectRoot, '.env.example');
  const envPath = fs.existsSync(envFile) ? envFile : envExample;
  const envContent = fs.existsSync(envPath) ? fs.readFileSync(envPath, 'utf8') : '';

  const env = {};
  for (const line of envContent.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const idx = trimmed.indexOf('=');
    if (idx > 0) {
      const key = trimmed.substring(0, idx).trim();
      const val = trimmed.substring(idx + 1).trim();
      env[key] = val;
    }
  }
  return env;
}

function logStep(name, ok, detail = '') {
  const symbol = ok ? '\x1b[32m✓\x1b[0m' : '\x1b[31m✗\x1b[0m';
  console.log(`  ${symbol} ${name}${detail ? ` (${detail})` : ''}`);
}

async function defaultSleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function isApiHealthy(baseUrl, fetchImpl) {
  try {
    const res = await fetchImpl(`${baseUrl}/health/live`);
    return res.status === 200;
  } catch {
    return false;
  }
}

async function defaultEnsureApiRunning({ baseUrl, env, fetchImpl, sleepFn }) {
  if (await isApiHealthy(baseUrl, fetchImpl)) {
    return { startedByUs: false, apiProcess: null, workerProcess: null };
  }

  console.log('  [info] Starting local API server and background worker...');
  const mainScript = path.resolve(projectRoot, 'apps/api/dist/main.js');
  const workerScript = path.resolve(projectRoot, 'apps/api/dist/worker.js');
  if (!fs.existsSync(mainScript)) {
    throw new Error('apps/api/dist/main.js not found. Run pnpm build first.');
  }

  const apiProcess = spawn(process.execPath, [mainScript], {
    cwd: projectRoot,
    env: { ...env, ...process.env, NODE_ENV: 'development' },
    stdio: 'ignore',
  });

  let workerProcess = null;
  if (fs.existsSync(workerScript)) {
    workerProcess = spawn(process.execPath, [workerScript], {
      cwd: projectRoot,
      env: { ...env, ...process.env, NODE_ENV: 'development' },
      stdio: 'ignore',
    });
  }

  for (let i = 0; i < 30; i++) {
    if (await isApiHealthy(baseUrl, fetchImpl)) {
      return { startedByUs: true, apiProcess, workerProcess };
    }
    await sleepFn(1000);
  }
  throw new Error('API failed to become healthy within 30 seconds.');
}

async function defaultCheckLeftoverDb({ pgConfig, dbName }) {
  const pool = new pg.Pool({
    host: pgConfig.host,
    port: pgConfig.port,
    user: pgConfig.user,
    password: pgConfig.password,
    database: 'postgres',
  });
  try {
    const checkPgRes = await pool.query(`SELECT 1 FROM pg_database WHERE datname = $1;`, [dbName]);
    return (checkPgRes.rowCount ?? 0) > 0;
  } finally {
    await pool.end();
  }
}

async function defaultDropDbFallback({ pgConfig, dbName }) {
  const pool = new pg.Pool({
    host: pgConfig.host,
    port: pgConfig.port,
    user: pgConfig.user,
    password: pgConfig.password,
    database: 'postgres',
  });
  try {
    await pool.query(
      `SELECT pg_terminate_backend(pid) FROM pg_stat_activity WHERE datname = $1 AND pid <> pg_backend_pid();`,
      [dbName],
    );
    await pool.query(`DROP DATABASE IF EXISTS "${dbName}";`);
  } finally {
    await pool.end();
  }
}

async function waitForJob({ baseUrl, adminToken, jobId, fetchImpl, sleepFn, maxAttempts = 60 }) {
  for (let i = 0; i < maxAttempts; i++) {
    const jobRes = await fetchImpl(`${baseUrl}/v1/admin/jobs/${jobId}`, {
      headers: { Authorization: `Bearer ${adminToken}` },
    });
    if (jobRes.status === 200) {
      const job = await jobRes.json();
      if (job.status === 'completed') {
        return { completed: true };
      }
      if (job.status === 'failed') {
        return { completed: false, error: job.error || 'Unknown error' };
      }
    }
    await sleepFn(1000);
  }
  return { completed: false, error: 'Job timed out' };
}

export async function runSmoke(options = {}) {
  const env = options.env || loadEnv();
  const apiPort = options.port || process.env.PORT || env.PORT || 3000;
  const baseUrl = options.baseUrl || `http://localhost:${apiPort}`;
  const randomSuffix = options.randomSuffix || Math.random().toString(36).substring(2, 8);
  const tempSlug = options.tempSlug || `smk_${randomSuffix}`;
  const tempDb = `erp_${tempSlug}`;
  const adminUser = options.adminUser || 'smoke_admin';
  const adminPass = options.adminPass || 'SmokeSecurePassword2026!';
  const masterPass =
    options.masterPass ||
    process.env.MASTER_PASSWORD ||
    env.MASTER_PASSWORD ||
    process.env.MASTER_PASSWORD_INITIAL ||
    env.MASTER_PASSWORD_INITIAL ||
    'MasterSecurePassword2026!';

  const pgConfig = options.pgConfig || {
    host: process.env.POSTGRES_HOST || env.POSTGRES_HOST || '127.0.0.1',
    port: parseInt(process.env.POSTGRES_PORT || env.POSTGRES_PORT || '5433', 10),
    user: process.env.POSTGRES_USER || env.POSTGRES_USER || 'postgres',
    password: process.env.POSTGRES_PASSWORD || env.POSTGRES_PASSWORD || 'postgres',
  };

  const fetchImpl = options.fetchImpl || globalThis.fetch;
  const sleepFn = options.sleepFn || defaultSleep;
  const ensureApiRunningFn = options.ensureApiRunningFn || defaultEnsureApiRunning;
  const checkLeftoverDbFn = options.checkLeftoverDbFn || defaultCheckLeftoverDb;
  const dropDbFallbackFn = options.dropDbFallbackFn || defaultDropDbFallback;
  const existsSyncFn = options.existsSyncFn || fs.existsSync;
  const rmSyncFn = options.rmSyncFn || fs.rmSync;
  const logStepFn = options.logStepFn || logStep;
  const filestorePath =
    options.filestorePath ||
    path.resolve(projectRoot, env.FILESTORE_DIR || 'data/filestore', tempDb);

  console.log('\n========================================================');
  console.log(' bodo ERP - S1.6 End-to-End Authentication Smoke Test');
  console.log('========================================================\n');

  let passed = false;
  let adminToken = null;
  let dbProvisionAttempted = false;
  let dbDeletedViaApi = false;
  let apiProcess = null;
  let workerProcess = null;

  try {
    // 1. Ensure API is running
    const started = await ensureApiRunningFn({ baseUrl, env, fetchImpl, sleepFn });
    apiProcess = started?.apiProcess || null;
    workerProcess = started?.workerProcess || null;
    logStepFn('API server is live and responsive', true, `${baseUrl}/health/live`);

    // 2. Master Admin Login
    const adminLoginRes = await fetchImpl(`${baseUrl}/v1/admin/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ password: masterPass }),
    });
    if (adminLoginRes.status !== 200) {
      logStepFn('Master Admin login', false, `HTTP ${adminLoginRes.status}`);
      return { passed: false, tempDb };
    }
    const adminLoginData = await adminLoginRes.json();
    adminToken = adminLoginData.token;
    logStepFn('Master Admin login', true, 'Session token acquired');

    // Clean up if temp db already existed from an aborted run
    await fetchImpl(`${baseUrl}/v1/admin/databases/${tempDb}`, {
      method: 'DELETE',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${adminToken}`,
      },
      body: JSON.stringify({ confirmName: tempDb }),
    }).catch(() => {});

    // 3. Create Temporary Database via DB Manager
    dbProvisionAttempted = true;
    const createDbRes = await fetchImpl(`${baseUrl}/v1/admin/databases`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${adminToken}`,
      },
      body: JSON.stringify({
        name: tempSlug,
        adminUsername: adminUser,
        adminFullName: 'Smoke Admin',
        adminPassword: adminPass,
      }),
    });

    if (createDbRes.status !== 202) {
      logStepFn('Provision temp database via DB Manager', false, `HTTP ${createDbRes.status}`);
      return { passed: false, tempDb };
    }
    const createJobData = await createDbRes.json();
    const createJobResult = await waitForJob({
      baseUrl,
      adminToken,
      jobId: createJobData.jobId,
      fetchImpl,
      sleepFn,
    });
    if (!createJobResult.completed) {
      logStepFn('Provision temp database via DB Manager', false, createJobResult.error);
      return { passed: false, tempDb };
    }
    logStepFn('Provision temp database via DB Manager', true, `Database: "${tempDb}"`);

    // 4. Login to new database with admin credentials
    const tenantLoginRes = await fetchImpl(`${baseUrl}/v1/auth/login`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Database': tempDb,
      },
      body: JSON.stringify({
        username: adminUser,
        password: adminPass,
      }),
    });

    if (tenantLoginRes.status !== 200) {
      logStepFn('Login as tenant administrator', false, `HTTP ${tenantLoginRes.status}`);
      return { passed: false, tempDb };
    }

    const tenantLoginData = await tenantLoginRes.json();
    const accessToken = tenantLoginData.accessToken;
    const cookieHeader = tenantLoginRes.headers.get('set-cookie');
    if (!accessToken || !cookieHeader) {
      logStepFn('Login response format (accessToken & HttpOnly cookie)', false);
      return { passed: false, tempDb };
    }
    logStepFn('Login as tenant administrator', true, 'Received accessToken and HttpOnly cookie');

    const cookieMatch = cookieHeader.match(/bodo_rt_[^=]+=([^;]+)/);
    const firstRefreshToken = cookieMatch ? cookieMatch[1] : null;

    // 5. Call GET /me with Bearer token
    const meRes = await fetchImpl(`${baseUrl}/v1/auth/me`, {
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'X-Database': tempDb,
      },
    });

    if (meRes.status !== 200) {
      logStepFn('GET /v1/auth/me profile verification', false, `HTTP ${meRes.status}`);
      return { passed: false, tempDb };
    }
    const meData = await meRes.json();
    if (meData.user?.username !== adminUser || !Array.isArray(meData.permissions)) {
      logStepFn('GET /v1/auth/me profile verification', false, 'Invalid user/permissions payload');
      return { passed: false, tempDb };
    }
    logStepFn(
      'GET /v1/auth/me profile verification',
      true,
      `User: ${meData.user.fullName}, Perms: ${meData.permissions.length}`,
    );

    // 6. Token Rotation (POST /v1/auth/refresh)
    const refreshRes = await fetchImpl(`${baseUrl}/v1/auth/refresh`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Database': tempDb,
        Origin: baseUrl,
        Cookie: `bodo_rt_${tempSlug}=${firstRefreshToken}`,
      },
      body: JSON.stringify({}),
    });

    if (refreshRes.status !== 200) {
      logStepFn('Rotate refresh token (POST /v1/auth/refresh)', false, `HTTP ${refreshRes.status}`);
      return { passed: false, tempDb };
    }
    const refreshData = await refreshRes.json();
    const rotatedAccessToken = refreshData.accessToken;
    logStepFn(
      'Rotate refresh token (POST /v1/auth/refresh)',
      true,
      'Token rotated, new cookie issued',
    );

    // 7. Refresh Token Reuse Detection
    const reuseRes = await fetchImpl(`${baseUrl}/v1/auth/refresh`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Database': tempDb,
        Origin: baseUrl,
        Cookie: `bodo_rt_${tempSlug}=${firstRefreshToken}`,
      },
      body: JSON.stringify({}),
    });

    if (reuseRes.status !== 401) {
      logStepFn('Refresh token reuse rejection', false, `Expected 401, got ${reuseRes.status}`);
      return { passed: false, tempDb };
    }
    logStepFn(
      'Refresh token reuse rejection',
      true,
      'Old refresh token strictly rejected with HTTP 401',
    );

    // 8. Logout & Instant Access Token Revocation
    const logoutRes = await fetchImpl(`${baseUrl}/v1/auth/logout`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${rotatedAccessToken}`,
        'X-Database': tempDb,
        Origin: baseUrl,
      },
    });

    if (logoutRes.status !== 200) {
      logStepFn('Logout current session', false, `HTTP ${logoutRes.status}`);
      return { passed: false, tempDb };
    }
    logStepFn('Logout current session', true, 'Session logged out and cleared');

    const afterLogoutRes = await fetchImpl(`${baseUrl}/v1/auth/me`, {
      headers: {
        Authorization: `Bearer ${rotatedAccessToken}`,
        'X-Database': tempDb,
      },
    });

    if (afterLogoutRes.status !== 401) {
      logStepFn(
        'Instant access token revocation check',
        false,
        `Expected 401, got ${afterLogoutRes.status}`,
      );
      return { passed: false, tempDb };
    }
    logStepFn(
      'Instant access token revocation check',
      true,
      'Logged out access token rejected immediately (HTTP 401)',
    );

    // 9. Delete Temporary Database via DB Manager
    const deleteRes = await fetchImpl(`${baseUrl}/v1/admin/databases/${tempDb}`, {
      method: 'DELETE',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${adminToken}`,
      },
      body: JSON.stringify({ confirmName: tempDb }),
    });

    if (deleteRes.status !== 202) {
      logStepFn('Delete temp database via DB Manager', false, `HTTP ${deleteRes.status}`);
      return { passed: false, tempDb };
    }

    const deleteJobData = await deleteRes.json();
    const deleteJobResult = await waitForJob({
      baseUrl,
      adminToken,
      jobId: deleteJobData.jobId,
      fetchImpl,
      sleepFn,
    });
    if (!deleteJobResult.completed) {
      logStepFn('Delete temp database via DB Manager', false, deleteJobResult.error);
      return { passed: false, tempDb };
    }
    dbDeletedViaApi = true;
    logStepFn('Delete temp database via DB Manager', true, `Database "${tempDb}" dropped`);

    // 10. Assert Zero Leftover Artifacts (Postgres DB, filestore directory)
    const hasLeftoverDb = await checkLeftoverDbFn({ pgConfig, dbName: tempDb });
    const hasLeftoverFiles = existsSyncFn(filestorePath);

    if (hasLeftoverDb || hasLeftoverFiles) {
      logStepFn(
        'Zero leftover databases and files verification',
        false,
        `DB exists: ${hasLeftoverDb}, Files exist: ${hasLeftoverFiles}`,
      );
      return { passed: false, tempDb };
    }
    logStepFn('Zero leftover databases and files verification', true, 'Clean teardown verified');

    passed = true;
    return { passed: true, tempDb };
  } catch (err) {
    console.error('\n[FATAL ERROR during smoke test]:', err);
    passed = false;
    return { passed: false, tempDb };
  } finally {
    // Always clean up temporary database and filestore artifacts even when a step fails
    if (dbProvisionAttempted && !dbDeletedViaApi) {
      let deleted = false;
      if (adminToken) {
        try {
          const cleanupRes = await fetchImpl(`${baseUrl}/v1/admin/databases/${tempDb}`, {
            method: 'DELETE',
            headers: {
              'Content-Type': 'application/json',
              Authorization: `Bearer ${adminToken}`,
            },
            body: JSON.stringify({ confirmName: tempDb }),
          });
          if (cleanupRes.status === 202) {
            const jobData = await cleanupRes.json();
            const jobRes = await waitForJob({
              baseUrl,
              adminToken,
              jobId: jobData.jobId,
              fetchImpl,
              sleepFn,
            });
            deleted = jobRes.completed;
          } else if (cleanupRes.status === 404) {
            deleted = true;
          }
        } catch {
          // Fall back to direct Postgres cleanup below
        }
      }

      if (!deleted) {
        await dropDbFallbackFn({ pgConfig, dbName: tempDb }).catch(() => {});
      }
    }

    if (existsSyncFn(filestorePath)) {
      try {
        rmSyncFn(filestorePath, { recursive: true, force: true });
      } catch {
        // Best-effort cleanup
      }
    }

    if (apiProcess) {
      console.log('  [info] Stopping background API server...');
      apiProcess.kill('SIGTERM');
    }
    if (workerProcess) {
      console.log('  [info] Stopping background worker process...');
      workerProcess.kill('SIGTERM');
    }

    console.log('\n========================================================');
    if (passed) {
      console.log(' \x1b[32mSUCCESS: All S1.6 smoke verification checks passed cleanly!\x1b[0m');
    } else {
      console.log(' \x1b[31mFAILURE: One or more smoke checks failed!\x1b[0m');
    }
    console.log('========================================================\n');
  }
}

export async function main(exitFn = process.exit, options = {}) {
  const result = await runSmoke(options);
  exitFn(result.passed ? 0 : 1);
  return result;
}

if (process.argv[1] && path.resolve(process.argv[1]) === __filename) {
  main().catch((err) => {
    console.error('\n[FATAL ERROR during smoke test]:', err);
    process.exit(1);
  });
}
