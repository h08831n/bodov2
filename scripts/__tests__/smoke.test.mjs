import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { main } from '../smoke.mjs';

function makeResponse(status, body = {}, headers = {}) {
  const normalizedHeaders = new Map(Object.entries(headers).map(([k, v]) => [k.toLowerCase(), v]));
  return {
    status,
    headers: {
      get(name) {
        return normalizedHeaders.get(name.toLowerCase()) ?? null;
      },
    },
    async json() {
      return body;
    },
  };
}

function createMockFetch({ meStatus = 200 } = {}) {
  const calls = [];
  let refreshAttempt = 0;

  const fetchImpl = async (url, init = {}) => {
    const method = (init.method || 'GET').toUpperCase();
    calls.push({ url, method });

    if (url.endsWith('/v1/admin/login') && method === 'POST') {
      return makeResponse(200, { token: 'admin-jwt' });
    }
    if (url.endsWith('/v1/admin/databases') && method === 'POST') {
      return makeResponse(202, { jobId: 'job-create-1' });
    }
    if (url.includes('/v1/admin/databases/') && method === 'DELETE') {
      return makeResponse(202, { jobId: 'job-delete-1' });
    }
    if (url.includes('/v1/admin/jobs/') && method === 'GET') {
      return makeResponse(200, { status: 'completed' });
    }
    if (url.endsWith('/v1/auth/login') && method === 'POST') {
      return makeResponse(
        200,
        { accessToken: 'access-1' },
        { 'set-cookie': 'bodo_rt_smk_test01=sess1.secret1; HttpOnly; Path=/v1/auth' },
      );
    }
    if (url.endsWith('/v1/auth/me') && method === 'GET') {
      if (meStatus !== 200) {
        return makeResponse(meStatus, { error: { code: 'INTERNAL' } });
      }
      const authHeader = init.headers?.Authorization || init.headers?.authorization;
      if (authHeader === 'Bearer access-2') {
        return makeResponse(401, { error: { code: 'UNAUTHENTICATED' } });
      }
      return makeResponse(200, {
        user: { username: 'smoke_admin', fullName: 'Smoke Admin' },
        permissions: ['user.read'],
      });
    }
    if (url.endsWith('/v1/auth/refresh') && method === 'POST') {
      refreshAttempt += 1;
      if (refreshAttempt === 1) {
        return makeResponse(
          200,
          { accessToken: 'access-2' },
          { 'set-cookie': 'bodo_rt_smk_test01=sess2.secret2; HttpOnly; Path=/v1/auth' },
        );
      }
      return makeResponse(401, { error: { code: 'UNAUTHENTICATED' } });
    }
    if (url.endsWith('/v1/auth/logout') && method === 'POST') {
      return makeResponse(200, { success: true });
    }

    throw new Error(`Unexpected request: ${method} ${url}`);
  };

  return { fetchImpl, calls };
}

test('smoke exits with code 1 and cleans up temp database and filestore on step failure', async () => {
  const { fetchImpl, calls } = createMockFetch({ meStatus: 500 });
  const deletedPaths = [];
  let exitCode = null;
  let filestorePresent = true;

  await main(
    (code) => {
      exitCode = code;
    },
    {
      baseUrl: 'http://localhost:3999',
      tempSlug: 'smk_test01',
      filestorePath: path.resolve('data/filestore/erp_smk_test01'),
      fetchImpl,
      sleepFn: async () => {},
      ensureApiRunningFn: async () => ({
        startedByUs: false,
        apiProcess: null,
        workerProcess: null,
      }),
      checkLeftoverDbFn: async () => false,
      dropDbFallbackFn: async () => {},
      existsSyncFn: () => filestorePresent,
      rmSyncFn: (target) => {
        deletedPaths.push(target);
        filestorePresent = false;
      },
      logStepFn: () => {},
    },
  );

  assert.equal(exitCode, 1);
  // First DELETE is pre-clean before create, second DELETE is finally cleanup after GET /me 500
  const deleteCalls = calls.filter(
    (c) => c.method === 'DELETE' && c.url.endsWith('/v1/admin/databases/erp_smk_test01'),
  );
  assert.equal(deleteCalls.length, 2);
  assert.equal(deletedPaths.length, 1);
  assert.match(deletedPaths[0], /erp_smk_test01$/);
});

test('smoke exits with code 0 and verifies clean teardown when all checks succeed', async () => {
  const { fetchImpl, calls } = createMockFetch({ meStatus: 200 });
  let exitCode = null;
  let leftoverDbChecked = false;

  await main(
    (code) => {
      exitCode = code;
    },
    {
      baseUrl: 'http://localhost:3999',
      tempSlug: 'smk_test01',
      filestorePath: path.resolve('data/filestore/erp_smk_test01'),
      fetchImpl,
      sleepFn: async () => {},
      ensureApiRunningFn: async () => ({
        startedByUs: false,
        apiProcess: null,
        workerProcess: null,
      }),
      checkLeftoverDbFn: async ({ dbName }) => {
        leftoverDbChecked = true;
        assert.equal(dbName, 'erp_smk_test01');
        return false;
      },
      dropDbFallbackFn: async () => {
        throw new Error('Fallback drop should not be needed when API delete succeeds');
      },
      existsSyncFn: () => false,
      rmSyncFn: () => {},
      logStepFn: () => {},
    },
  );

  assert.equal(exitCode, 0);
  assert.equal(leftoverDbChecked, true);
  const deleteCalls = calls.filter(
    (c) => c.method === 'DELETE' && c.url.endsWith('/v1/admin/databases/erp_smk_test01'),
  );
  assert.equal(deleteCalls.length, 2);
});
