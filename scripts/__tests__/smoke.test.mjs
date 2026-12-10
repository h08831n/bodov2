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
  let shareRevoked = false;
  const shareToken = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopq'; // 43 chars (>=32B base64url)

  const fetchImpl = async (url, init = {}) => {
    const method = (init.method || 'GET').toUpperCase();
    const authHeader = init.headers?.Authorization || init.headers?.authorization || '';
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
      const body = init.body ? JSON.parse(init.body) : {};
      if (body.username === 'smoke_noperm') {
        return makeResponse(200, { accessToken: 'access-noperm' });
      }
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
    if (url.endsWith('/v1/contacts') && method === 'POST') {
      return makeResponse(201, {
        id: '11111111-1111-4111-8111-111111111111',
        name: 'فولاد سازان اسموک',
        currencyCode: 'IRT',
        creditLimit: '500000000',
      });
    }
    if (url.endsWith('/v1/contacts') && method === 'GET') {
      if (authHeader === 'Bearer access-noperm') {
        return makeResponse(403, { error: { code: 'FORBIDDEN' } });
      }
      return makeResponse(200, []);
    }
    if (url.endsWith('/v1/products/uoms') && method === 'GET') {
      return makeResponse(200, [
        { id: 'uom-kg', name: 'کیلوگرم' },
        { id: 'uom-branch', name: 'شاخه' },
      ]);
    }
    if (url.endsWith('/v1/products') && method === 'POST') {
      return makeResponse(201, {
        id: '22222222-2222-4222-8222-222222222222',
        code: 'SMK-RB-1',
        name: 'میلگرد ۱۶ اسموک',
        mill: 'ذوب آهن اصفهان',
        allowedSalesUomIds: ['uom-kg', 'uom-branch'],
      });
    }
    if (url.endsWith('/v1/sales/quotations') && method === 'POST') {
      const body = JSON.parse(init.body);
      if (body.currencyCode === 'USD') {
        return makeResponse(201, {
          id: '33333333-3333-4333-8333-333333333334',
          quotationNo: 'SQ-1405-0002',
          currencyCode: 'USD',
          subtotal: '0.30',
          taxAmount: '0.00',
          freightAmount: '0.00',
          grandTotal: '0.30',
        });
      }
      return makeResponse(201, {
        id: '33333333-3333-4333-8333-333333333333',
        quotationNo: 'SQ-1405-0001',
        currencyCode: 'IRT',
        subtotal: '1000000',
        taxAmount: '100000',
        freightAmount: '50000',
        grandTotal: '1150000',
      });
    }
    if (url.endsWith('/confirm') && method === 'POST') {
      return makeResponse(200, {
        id: '33333333-3333-4333-8333-333333333333',
        stage: 'CONFIRMED',
        orderNo: 'SO-1405-0001',
      });
    }
    if (url.endsWith('/v1/sales/reports/by-currency') && method === 'GET') {
      return makeResponse(200, [
        { currencyCode: 'IRT', grandTotal: '1150000' },
        { currencyCode: 'USD', grandTotal: '0.30' },
      ]);
    }
    if (url.endsWith('/share') && method === 'POST') {
      return makeResponse(201, {
        id: '44444444-4444-4444-8444-444444444444',
        token: shareToken,
      });
    }
    if (url.includes('/v1/settings/official-invoice/shares/') && method === 'DELETE') {
      shareRevoked = true;
      return makeResponse(200, { success: true });
    }
    if (url.includes('/v1/settings/official-invoice/shared/') && method === 'GET') {
      if (url.endsWith(shareToken) && !shareRevoked) {
        return makeResponse(200, {
          invoiceNumber: 'SO-1405-0001',
          totals: { grandTotal: '1150000' },
        });
      }
      return makeResponse(404, { error: { code: 'NOT_FOUND' } });
    }
    if (url.includes('/v1/settings/official-invoice/') && method === 'GET') {
      if (authHeader === 'Bearer access-noperm') {
        return makeResponse(403, { error: { code: 'FORBIDDEN' } });
      }
      if (!authHeader) {
        return makeResponse(401, { error: { code: 'UNAUTHENTICATED' } });
      }
      return makeResponse(200, { invoiceNumber: 'SO-1405-0001' });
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
      createNoPermUserFn: async () => {},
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
      createNoPermUserFn: async () => {},
      existsSyncFn: () => false,
      rmSyncFn: () => {
        throw new Error('Filestore cleanup should not run if directory does not exist');
      },
      logStepFn: () => {},
    },
  );

  assert.equal(exitCode, 0);
  assert.equal(leftoverDbChecked, true);
  assert.ok(calls.some((c) => c.url.endsWith('/v1/auth/logout') && c.method === 'POST'));
  assert.ok(calls.some((c) => c.url.endsWith('/v1/sales/reports/by-currency') && c.method === 'GET'));
});
