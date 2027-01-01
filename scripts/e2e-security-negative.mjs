import fs from 'node:fs/promises';
import path from 'node:path';

const BASE_URL = process.env.E2E_BASE_URL || 'http://127.0.0.1:3000';
const REPORT_PATH = path.resolve(process.cwd(), 'security-negative-report.md');

const OWNER_USER = process.env.E2E_OWNER_USER || 'owner';
const OWNER_PASS = process.env.E2E_OWNER_PASS || 'Groce@2026';
const CASHIER_USER = process.env.E2E_CASHIER_USER || 'kasir.pos';
const CASHIER_PASS = process.env.E2E_CASHIER_PASS || 'Kasir@123';
const MANAGER_USER = process.env.E2E_MANAGER_USER || 'store.manager';
const MANAGER_PASS = process.env.E2E_MANAGER_PASS || 'Store@123';

const BRANCH_A = 'store-jkt-senopati';
const BRANCH_B = 'store-jkt-pik';
const TEST_SKU = 'SKU-DAI-001';

/**
 * @typedef {{
 *   scenarioId: string;
 *   method: string;
 *   path: string;
 *   status: number;
 *   code?: string;
 *   bodySnippet: string;
 * }} Http5xxRecord
 */

/**
 * @typedef {{
 *   id: string;
 *   title: string;
 *   status: 'PASS' | 'FAIL';
 *   expected: string;
 *   actual: string;
 *   http5xxCount: number;
 *   note: string;
 * }} ScenarioResult
 */

/** @type {ScenarioResult[]} */
const results = [];
/** @type {Http5xxRecord[]} */
const globalHttp5xx = [];
let activeScenario = null;

function compactSnippet(raw) {
  const txt = typeof raw === 'string' ? raw : JSON.stringify(raw ?? '');
  const singleLine = String(txt).replace(/\s+/g, ' ').trim();
  return singleLine.length > 260 ? `${singleLine.slice(0, 257)}...` : singleLine;
}

async function apiRequest(method, urlPath, { token, headers = {}, body, rawBody } = {}) {
  const reqHeaders = { ...headers };
  if (token) {
    reqHeaders['Authorization'] = `Bearer ${token}`;
  }
  let payload;
  if (rawBody !== undefined) {
    if (!reqHeaders['Content-Type']) {
      reqHeaders['Content-Type'] = 'application/json';
    }
    payload = rawBody;
  } else if (body !== undefined) {
    reqHeaders['Content-Type'] = 'application/json';
    payload = JSON.stringify(body);
  }

  const res = await fetch(`${BASE_URL}${urlPath}`, {
    method,
    headers: reqHeaders,
    body: payload,
  });

  const rawText = await res.text();
  let json = null;
  try {
    json = rawText ? JSON.parse(rawText) : null;
  } catch {
    json = null;
  }

  if (res.status >= 500) {
    const rec = {
      scenarioId: activeScenario ? activeScenario.id : 'GLOBAL',
      method,
      path: urlPath,
      status: res.status,
      code: json?.code,
      bodySnippet: compactSnippet(rawText),
    };
    globalHttp5xx.push(rec);
    if (activeScenario) {
      activeScenario.http5xxCount += 1;
    }
  }

  return {
    status: res.status,
    ok: res.ok,
    headers: res.headers,
    json,
    rawText,
    code: json?.code ?? null,
    error: json?.error || json?.message || null,
  };
}

function assert(condition, message) {
  if (!condition) {
    throw new Error(message);
  }
}

async function loginStaff(identifier, password) {
  const res = await apiRequest('POST', '/api/auth/login', {
    body: { identifier, password },
  });
  assert(
    res.status === 200 && res.json?.success === true && typeof res.json?.token === 'string',
    `Staff login failed for '${identifier}': HTTP ${res.status} (${compactSnippet(res.rawText)})`
  );
  return {
    token: res.json.token,
    user: res.json.user,
    session: res.json.session,
    roleCode: res.json.roleCode,
    branchId: res.json.branchId,
  };
}

function findSensitiveKeys(obj, prefix = '') {
  const sensitiveMatches = [];
  if (!obj || typeof obj !== 'object') return sensitiveMatches;
  if (Array.isArray(obj)) {
    obj.forEach((item, idx) => {
      sensitiveMatches.push(...findSensitiveKeys(item, `${prefix}[${idx}]`));
    });
    return sensitiveMatches;
  }
  const forbiddenKeys = new Set([
    'smtp',
    'whatsapp',
    'communicationgateway',
    'password',
    'smtppassword',
    'metaaccesstoken',
    'gatewayapikey',
    'secret',
    'apikey',
    'privatekey',
    'token',
  ]);
  for (const [k, v] of Object.entries(obj)) {
    const keyPath = prefix ? `${prefix}.${k}` : k;
    const low = k.toLowerCase();
    if (
      forbiddenKeys.has(low) ||
      low.includes('password') ||
      low.includes('accesstoken') ||
      low.includes('apikey') ||
      low.includes('secret')
    ) {
      sensitiveMatches.push(keyPath);
    }
    if (v && typeof v === 'object') {
      sensitiveMatches.push(...findSensitiveKeys(v, keyPath));
    }
  }
  return sensitiveMatches;
}

async function runScenario(id, title, expected, fn) {
  /** @type {ScenarioResult} */
  const rec = {
    id,
    title,
    status: 'PASS',
    expected,
    actual: '',
    http5xxCount: 0,
    note: '',
  };
  activeScenario = rec;
  console.log(`\n=== [${id}] ${title} ===`);
  try {
    const outcome = await fn(rec);
    rec.actual = outcome?.actual || 'Matched expected assertions';
    rec.note = outcome?.note || 'OK';
    if (rec.http5xxCount > 0) {
      throw new Error(`Observed ${rec.http5xxCount} HTTP 5xx response(s) during ${id}`);
    }
    console.log(`[PASS] ${id}: ${rec.actual}`);
  } catch (err) {
    rec.status = 'FAIL';
    rec.actual = rec.actual || 'Assertion failed';
    rec.note = err?.message || String(err);
    console.error(`[FAIL] ${id}: ${rec.note}`);
  } finally {
    activeScenario = null;
    results.push(rec);
  }
}

// Shared fixtures populated across sequential scenarios
let ownerAuth = null;
let cashierAuth = null;
let managerAuth = null;
let testPoId = null;
let refundableReceiptNo = null;
let refundableSku = TEST_SKU;
let refundableQty = 2;

try {
  // Health check before running suite
  const healthPre = await apiRequest('GET', '/api/health');
  assert(
    healthPre.status === 200 && healthPre.json?.ok === true,
    `Server health check failed on ${BASE_URL}/api/health: HTTP ${healthPre.status}`
  );

  // Authenticate seeded roles
  ownerAuth = await loginStaff(OWNER_USER, OWNER_PASS);
  cashierAuth = await loginStaff(CASHIER_USER, CASHIER_PASS);
  managerAuth = await loginStaff(MANAGER_USER, MANAGER_PASS);

  // ---------------------------------------------------------------------------
  // 1. NEG-01: RBAC Escalation & Handover Spoofing
  // ---------------------------------------------------------------------------
  await runScenario(
    'NEG-01',
    'RBAC Escalation & Handover Spoofing',
    '403 on comm-gateway/send-doc; 200 sanitized enterprise settings; handover stamps session userId (no spoof)',
    async () => {
      const gwRes = await apiRequest('GET', '/api/admin/settings/communication-gateway', {
        token: cashierAuth.token,
      });
      assert(gwRes.status === 403, `Expected 403 on communication-gateway for POS_CASHIER, got ${gwRes.status}`);

      const sendDocRes = await apiRequest('POST', '/api/admin/communications/send-document', {
        token: cashierAuth.token,
        body: {
          channel: 'email',
          docType: 'PO',
          docId: 'PO-2026-089',
          recipientName: 'Audit Probe',
          recipientEmail: 'probe@example.com',
        },
      });
      assert(sendDocRes.status === 403, `Expected 403 on send-document for POS_CASHIER, got ${sendDocRes.status}`);

      const entRes = await apiRequest('GET', '/api/admin/settings/enterprise', {
        token: cashierAuth.token,
      });
      assert(entRes.status === 200, `Expected 200 on enterprise settings for cashier boot, got ${entRes.status}`);
      const leakedSecrets = findSensitiveKeys(entRes.json);
      assert(
        leakedSecrets.length === 0,
        `Sensitive credential keys leaked in enterprise settings for non-admin: ${leakedSecrets.join(', ')}`
      );

      const handoverRes = await apiRequest('POST', '/api/admin/rbac/handover', {
        token: cashierAuth.token,
        body: {
          nextShift: 'Afternoon Shift',
          outgoingUserId: 'SPOOFED-ADMIN',
          outgoingUserName: 'Spoofed Super Admin',
          notes: 'NEG-01 handover spoofing check',
        },
      });
      assert(handoverRes.status === 200, `Expected 200 on handover, got ${handoverRes.status}`);
      const recordedUserId = handoverRes.json?.auditRecord?.userId;
      const recordedUserName = handoverRes.json?.auditRecord?.userName;
      const expectedUserId = cashierAuth.user?.id || cashierAuth.session?.userId;
      assert(
        recordedUserId === expectedUserId && recordedUserId !== 'SPOOFED-ADMIN',
        `Handover spoofed! Expected userId=${expectedUserId}, got userId=${recordedUserId}`
      );
      assert(
        recordedUserName !== 'Spoofed Super Admin',
        `Handover userName spoofed as '${recordedUserName}'`
      );

      return {
        actual: `comm-gw=${gwRes.status}, send-doc=${sendDocRes.status}, enterprise=${entRes.status} (0 secret keys), handover userId=${recordedUserId}`,
        note: `Cashier (${cashierAuth.roleCode}) blocked from comm endpoints; audit stamped ${recordedUserId}`,
      };
    }
  );

  // ---------------------------------------------------------------------------
  // 2. NEG-02: Cross-Branch IDOR Read & Write
  // ---------------------------------------------------------------------------
  await runScenario(
    'NEG-02',
    'Cross-Branch IDOR Read & Write',
    '403 on cross-branch PnL & Returns reads, plus 403 on cross-branch stock-tier/PO writes',
    async () => {
      const pnlRes = await apiRequest('GET', `/api/admin/accounting/pnl?storeId=${BRANCH_B}`, {
        token: managerAuth.token,
      });
      assert(pnlRes.status === 403, `Expected 403 on cross-branch PnL read, got ${pnlRes.status}`);

      const returnsRes = await apiRequest('GET', `/api/admin/returns?storeId=${BRANCH_B}`, {
        token: managerAuth.token,
      });
      assert(returnsRes.status === 403, `Expected 403 on cross-branch returns read, got ${returnsRes.status}`);

      const matrixRes = await apiRequest('GET', `/api/admin/inventory/matrix?storeId=${BRANCH_B}`, {
        token: ownerAuth.token,
      });
      assert(matrixRes.status === 200, `Owner failed to fetch Branch B matrix: HTTP ${matrixRes.status}`);
      const branchBTier = (matrixRes.json?.storeInventoryTiers || []).find((t) => t.storeId === BRANCH_B);
      assert(branchBTier?.id, `No stock tier found in Branch B (${BRANCH_B})`);

      const tierWriteRes = await apiRequest('PUT', `/api/admin/inventory/stock-tier/${branchBTier.id}`, {
        token: managerAuth.token,
        body: { internalNotes: 'NEG-02 cross-branch IDOR write attempt' },
      });
      assert(
        tierWriteRes.status === 403,
        `Expected 403 on cross-branch stock-tier PUT (${branchBTier.id}), got ${tierWriteRes.status}`
      );

      const posRes = await apiRequest('GET', '/api/admin/procurement/orders', {
        token: ownerAuth.token,
      });
      assert(posRes.status === 200, `Owner failed to fetch POs: HTTP ${posRes.status}`);
      const branchBPo = (Array.isArray(posRes.json) ? posRes.json : []).find((p) => p.storeId === BRANCH_B);
      assert(branchBPo?.id, `No Purchase Order found in Branch B (${BRANCH_B})`);

      const poWriteRes = await apiRequest('POST', `/api/admin/procurement/orders/${branchBPo.id}/status`, {
        token: managerAuth.token,
        body: { status: 'Cancelled', closureNotes: 'NEG-02 cross-branch PO write attempt' },
      });
      assert(
        poWriteRes.status === 403,
        `Expected 403 on cross-branch PO status POST (${branchBPo.id}), got ${poWriteRes.status}`
      );

      return {
        actual: `pnl=${pnlRes.status}, returns=${returnsRes.status} (${returnsRes.code}), tierWrite=${tierWriteRes.status} (${tierWriteRes.code}), poWrite=${poWriteRes.status}`,
        note: `Branch-A manager (${managerAuth.branchId}) blocked from reading/writing Branch-B (${BRANCH_B}) records`,
      };
    }
  );

  // ---------------------------------------------------------------------------
  // 3. NEG-04: Unauthenticated QRIS / Tracking & B2C Simulate-Pay Block
  // ---------------------------------------------------------------------------
  await runScenario(
    'NEG-04',
    'Unauthenticated QRIS/Tracking & B2C Simulate-Pay Block',
    '401 on unauthenticated QRIS generate/status & tracking; 403 for B2C customer on simulate-pay',
    async () => {
      const qrisGenRes = await apiRequest('POST', '/api/qris/generate', {
        body: { orderId: 'ORD-TEST-01', amount: 50000 },
      });
      assert(qrisGenRes.status === 401, `Expected 401 on unauthenticated /api/qris/generate, got ${qrisGenRes.status}`);

      const qrisStatusRes = await apiRequest('GET', '/api/qris/status/ORD-TEST-01');
      assert(qrisStatusRes.status === 401, `Expected 401 on unauthenticated /api/qris/status, got ${qrisStatusRes.status}`);

      const trackRes = await apiRequest('GET', '/api/tracking/ORD-TEST-01?email=spoof@test.com');
      assert(trackRes.status === 401, `Expected 401 on unauthenticated /api/tracking, got ${trackRes.status}`);

      const custEmail = `neg-b2c-${Date.now()}@example.com`;
      const custPass = 'Customer@2026';
      let custAuthRes = await apiRequest('POST', '/api/customer/auth/register', {
        body: { email: custEmail, name: 'NEG-04 Customer', password: custPass },
      });
      if (custAuthRes.status === 409) {
        custAuthRes = await apiRequest('POST', '/api/customer/auth/login', {
          body: { email: custEmail, password: custPass },
        });
      }
      assert(
        (custAuthRes.status === 201 || custAuthRes.status === 200) && typeof custAuthRes.json?.customerToken === 'string',
        `Customer auth setup failed: HTTP ${custAuthRes.status} (${compactSnippet(custAuthRes.rawText)})`
      );
      const customerToken = custAuthRes.json.customerToken;

      const simPayRes = await apiRequest('POST', '/api/qris/simulate-pay', {
        token: customerToken,
        body: {
          orderId: 'ORD-TEST-01',
          storeId: BRANCH_A,
          items: [{ sku: TEST_SKU, quantity: 1 }],
        },
      });
      assert(
        simPayRes.status === 403,
        `Expected 403 on /api/qris/simulate-pay with B2C customer token, got ${simPayRes.status} (${simPayRes.code})`
      );

      return {
        actual: `qris/generate=${qrisGenRes.status}, qris/status=${qrisStatusRes.status}, tracking=${trackRes.status}, simulate-pay(B2C)=${simPayRes.status} (${simPayRes.code})`,
        note: 'Unauthenticated endpoints reject 401; B2C customer self-settlement blocked 403',
      };
    }
  );

  // ---------------------------------------------------------------------------
  // 4. NEG-05: Strict GR Unit, Negative Qty, Zero-Total & Duplicate SKU Backorder Guard
  // ---------------------------------------------------------------------------
  await runScenario(
    'NEG-05',
    'Strict GR Unit, Negative Qty, Zero-Total & Duplicate SKU Backorder Guard',
    '400 INVALID_RECEIVED_UNIT, INVALID_GR_QUANTITY, EMPTY_GR_QUANTITY, GR_EXCEEDS_BACKORDER',
    async () => {
      const poCreateRes = await apiRequest('POST', '/api/admin/procurement/orders', {
        token: ownerAuth.token,
        body: {
          storeId: BRANCH_A,
          supplierName: 'Green Meadows Free-Range Poultry (Sukabumi)',
          sku: TEST_SKU,
          quantity: 10,
          uomConversionFactor: 1,
          packUnitPrice: 22000,
          notes: 'NEG-05 isolated test PO',
        },
      });
      assert(
        (poCreateRes.status === 200 || poCreateRes.status === 201) && poCreateRes.json?.purchaseOrder?.id,
        `Failed to create test PO: HTTP ${poCreateRes.status} (${compactSnippet(poCreateRes.rawText)})`
      );
      const po = poCreateRes.json.purchaseOrder;
      testPoId = po.id;
      if (po.status === 'PENDING_APPROVAL' || po.status === 'pending_approval') {
        const appRes = await apiRequest('POST', `/api/admin/procurement/orders/${testPoId}/approve`, {
          token: ownerAuth.token,
          body: { comments: 'Approve NEG-05 test PO' },
        });
        assert(appRes.status === 200, `Failed to approve test PO ${testPoId}: HTTP ${appRes.status}`);
      }

      const invalidUnitRes = await apiRequest('POST', '/api/admin/procurement/gr/receive-partial', {
        token: ownerAuth.token,
        body: {
          poId: testPoId,
          items: [{ sku: TEST_SKU, quantityReceived: 1, receivedUnit: 'INVALID_UNIT' }],
        },
      });
      assert(
        invalidUnitRes.status === 400 && invalidUnitRes.code === 'INVALID_RECEIVED_UNIT',
        `Expected 400 INVALID_RECEIVED_UNIT, got ${invalidUnitRes.status} ${invalidUnitRes.code}`
      );

      const negQtyRes = await apiRequest('POST', '/api/admin/procurement/gr/receive-partial', {
        token: ownerAuth.token,
        body: {
          poId: testPoId,
          items: [{ sku: TEST_SKU, quantityReceived: -5, receivedUnit: 'BASE' }],
        },
      });
      assert(
        negQtyRes.status === 400 && negQtyRes.code === 'INVALID_GR_QUANTITY',
        `Expected 400 INVALID_GR_QUANTITY, got ${negQtyRes.status} ${negQtyRes.code}`
      );

      const zeroQtyRes = await apiRequest('POST', '/api/admin/procurement/gr/receive-partial', {
        token: ownerAuth.token,
        body: {
          poId: testPoId,
          items: [{ sku: TEST_SKU, quantityReceived: 0, receivedUnit: 'BASE' }],
        },
      });
      assert(
        zeroQtyRes.status === 400 && zeroQtyRes.code === 'EMPTY_GR_QUANTITY',
        `Expected 400 EMPTY_GR_QUANTITY, got ${zeroQtyRes.status} ${zeroQtyRes.code}`
      );

      const dupExceedRes = await apiRequest('POST', '/api/admin/procurement/gr/receive-partial', {
        token: ownerAuth.token,
        body: {
          poId: testPoId,
          items: [
            { sku: TEST_SKU, quantityReceived: 6, receivedUnit: 'BASE' },
            { sku: TEST_SKU, quantityReceived: 6, receivedUnit: 'BASE' },
          ],
        },
      });
      assert(
        dupExceedRes.status === 400 && dupExceedRes.code === 'GR_EXCEEDS_BACKORDER',
        `Expected 400 GR_EXCEEDS_BACKORDER, got ${dupExceedRes.status} ${dupExceedRes.code}`
      );

      return {
        actual: `unit=${invalidUnitRes.status}/${invalidUnitRes.code}, neg=${negQtyRes.status}/${negQtyRes.code}, zero=${zeroQtyRes.status}/${zeroQtyRes.code}, dup=${dupExceedRes.status}/${dupExceedRes.code}`,
        note: `PO ${testPoId} (backorder 10) rejected all 4 invalid GR attempts cleanly`,
      };
    }
  );

  // Open POS register shift at Branch A before POS checkout scenarios
  const shiftOpenRes = await apiRequest('POST', '/api/pos/shifts/open', {
    token: ownerAuth.token,
    body: {
      storeId: BRANCH_A,
      openingFloatIDR: 500000,
      shiftName: 'Security Audit Shift',
    },
  });
  assert(
    shiftOpenRes.status === 200,
    `Failed to open POS register shift at ${BRANCH_A}: HTTP ${shiftOpenRes.status} (${compactSnippet(shiftOpenRes.rawText)})`
  );

  // ---------------------------------------------------------------------------
  // 5. NEG-09: Non-Weighted Decimal Abuse & Negative Stock Opname
  // ---------------------------------------------------------------------------
  await runScenario(
    'NEG-09',
    'Non-Weighted Decimal Abuse & Negative Stock Opname',
    '400 INVALID_DECIMAL_QUANTITY on POS & Adjust; 400 INVALID_COUNTED_STOCK on Opname',
    async () => {
      const posDecRes = await apiRequest('POST', '/api/pos/checkout', {
        token: ownerAuth.token,
        body: {
          storeId: BRANCH_A,
          paymentMethod: 'cash',
          cashTendered: 50000,
          items: [{ sku: TEST_SKU, quantity: 0.25 }],
        },
      });
      assert(
        posDecRes.status === 400 && posDecRes.code === 'INVALID_DECIMAL_QUANTITY',
        `Expected 400 INVALID_DECIMAL_QUANTITY on POS checkout, got ${posDecRes.status} ${posDecRes.code}`
      );

      const adjDecRes = await apiRequest('POST', '/api/admin/inventory/adjust', {
        token: ownerAuth.token,
        body: {
          storeId: BRANCH_A,
          sku: TEST_SKU,
          adjustmentQty: 0.25,
          reason: 'NEG-09 decimal probe',
        },
      });
      assert(
        adjDecRes.status === 400 && adjDecRes.code === 'INVALID_DECIMAL_QUANTITY',
        `Expected 400 INVALID_DECIMAL_QUANTITY on inventory adjust, got ${adjDecRes.status} ${adjDecRes.code}`
      );

      const opnameNegRes = await apiRequest('POST', '/api/admin/inventory/stock-opname/reconcile', {
        token: ownerAuth.token,
        body: {
          storeId: BRANCH_A,
          items: [{ sku: TEST_SKU, countedStock: -3 }],
        },
      });
      assert(
        opnameNegRes.status === 400 && opnameNegRes.code === 'INVALID_COUNTED_STOCK',
        `Expected 400 INVALID_COUNTED_STOCK on opname reconcile, got ${opnameNegRes.status} ${opnameNegRes.code}`
      );

      return {
        actual: `pos=${posDecRes.status}/${posDecRes.code}, adjust=${adjDecRes.status}/${adjDecRes.code}, opname=${opnameNegRes.status}/${opnameNegRes.code}`,
        note: `Non-weighted SKU ${TEST_SKU} fractional qty & negative countedStock blocked`,
      };
    }
  );

  // ---------------------------------------------------------------------------
  // 6. NEG-12: POS Unregistered SKU Price Fallback Block
  // ---------------------------------------------------------------------------
  await runScenario(
    'NEG-12',
    'POS Unregistered SKU Price Fallback Block',
    '400 rejection (no client price fallback, zero receipt created) for SKU-FAKE-UNREGISTERED-999',
    async () => {
      const fakeSkuRes = await apiRequest('POST', '/api/pos/checkout', {
        token: ownerAuth.token,
        body: {
          storeId: BRANCH_A,
          paymentMethod: 'cash',
          cashTendered: 1000,
          items: [{ sku: 'SKU-FAKE-UNREGISTERED-999', quantity: 1, unitPrice: 100 }],
        },
      });
      const acceptedCodes = new Set(['UNREGISTERED_OR_UNPRICED_SKU', 'INSUFFICIENT_ATP_STOCK']);
      assert(
        fakeSkuRes.status === 400 && acceptedCodes.has(fakeSkuRes.code),
        `Expected 400 (UNREGISTERED_OR_UNPRICED_SKU or INSUFFICIENT_ATP_STOCK), got ${fakeSkuRes.status} ${fakeSkuRes.code}`
      );
      assert(
        !fakeSkuRes.json?.receipt,
        `Unregistered SKU unexpectedly produced a receipt: ${compactSnippet(fakeSkuRes.json?.receipt)}`
      );

      return {
        actual: `status=${fakeSkuRes.status}, code=${fakeSkuRes.code}`,
        note: 'Unregistered SKU with tampered unitPrice=100 rejected at 400 with zero receipt',
      };
    }
  );

  // ---------------------------------------------------------------------------
  // 7. NEG-13: POS Concurrency Lock
  // ---------------------------------------------------------------------------
  await runScenario(
    'NEG-13',
    'POS Concurrency Lock',
    '3 concurrent checkouts yield zero 5xx & negativeAtpTiersCount === 0',
    async () => {
      const concurrentKeys = [
        `neg-conc-001-${Date.now()}`,
        `neg-conc-002-${Date.now()}`,
        `neg-conc-003-${Date.now()}`,
      ];
      const responses = await Promise.all(
        concurrentKeys.map((key) =>
          apiRequest('POST', '/api/pos/checkout', {
            token: ownerAuth.token,
            headers: { 'Idempotency-Key': key },
            body: {
              storeId: BRANCH_A,
              paymentMethod: 'cash',
              cashTendered: 100000,
              items: [{ sku: TEST_SKU, quantity: 1 }],
            },
          })
        )
      );

      const fiveXxs = responses.filter((r) => r.status >= 500);
      assert(fiveXxs.length === 0, `Concurrent POS checkouts triggered ${fiveXxs.length} HTTP 5xx response(s)`);
      const statuses = responses.map((r) => r.status);
      assert(
        statuses.every((s) => s === 200 || s === 400 || s === 422),
        `Unexpected concurrent checkout status codes: ${statuses.join(', ')}`
      );

      const healthRes = await apiRequest('GET', '/api/admin/system/health', {
        token: ownerAuth.token,
      });
      assert(healthRes.status === 200, `Health endpoint failed: HTTP ${healthRes.status}`);
      const negAtp = healthRes.json?.invariants?.negativeAtpTiersCount;
      assert(negAtp === 0, `Expected negativeAtpTiersCount === 0, got ${negAtp}`);

      return {
        actual: `statuses=[${statuses.join(', ')}], negativeAtpTiersCount=${negAtp}`,
        note: 'Serialized FEFO stock lock prevented race corruption and negative ATP',
      };
    }
  );

  // ---------------------------------------------------------------------------
  // 8. NEG-15 / NEG-16 / NEG-17: Atomic Idempotency & SHA-256 Payload Hash Mismatch
  // ---------------------------------------------------------------------------
  await runScenario(
    'NEG-15/16/17',
    'Atomic Idempotency & SHA-256 Payload Hash Mismatch',
    'POS 200 -> replay 200 (deduplicated:true) -> mismatch 409; GR 200 -> mismatch 409',
    async () => {
      const runSuffix = Date.now();
      const posIdempKey = `neg-test-pos-${runSuffix}`;
      const posBody = {
        storeId: BRANCH_A,
        paymentMethod: 'cash',
        cashTendered: 500000,
        items: [{ sku: refundableSku, quantity: refundableQty }],
      };

      const posFirst = await apiRequest('POST', '/api/pos/checkout', {
        token: ownerAuth.token,
        headers: { 'Idempotency-Key': posIdempKey },
        body: posBody,
      });
      assert(
        posFirst.status === 200 && posFirst.json?.receipt?.receiptNumber,
        `First POS idempotent checkout failed: HTTP ${posFirst.status} (${compactSnippet(posFirst.rawText)})`
      );
      refundableReceiptNo = posFirst.json.receipt.receiptNumber;

      const posReplay = await apiRequest('POST', '/api/pos/checkout', {
        token: ownerAuth.token,
        headers: { 'Idempotency-Key': posIdempKey },
        body: posBody,
      });
      assert(
        posReplay.status === 200 && posReplay.json?.deduplicated === true,
        `Expected 200 deduplicated:true on POS replay, got HTTP ${posReplay.status} (deduplicated=${posReplay.json?.deduplicated})`
      );
      assert(
        posReplay.json?.receipt?.receiptNumber === refundableReceiptNo,
        `Replayed receipt mismatch: ${posReplay.json?.receipt?.receiptNumber} !== ${refundableReceiptNo}`
      );

      const posMismatch = await apiRequest('POST', '/api/pos/checkout', {
        token: ownerAuth.token,
        headers: { 'Idempotency-Key': posIdempKey },
        body: {
          ...posBody,
          items: [{ sku: refundableSku, quantity: refundableQty + 1 }],
        },
      });
      assert(
        posMismatch.status === 409 && posMismatch.code === 'IDEMPOTENCY_KEY_PAYLOAD_MISMATCH',
        `Expected 409 IDEMPOTENCY_KEY_PAYLOAD_MISMATCH on POS reuse, got ${posMismatch.status} ${posMismatch.code}`
      );

      // GR idempotency & payload hash mismatch
      assert(testPoId, 'Missing testPoId from NEG-05 for GR idempotency test');
      const grIdempKey = `neg-test-gr-${runSuffix}`;
      const futureExpiry = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString().split('T')[0];
      const grBody = {
        poId: testPoId,
        deliveryNoteNumber: 'SJ-NEG-GR-001',
        items: [{ sku: TEST_SKU, quantityReceived: 2, receivedUnit: 'BASE', expiryDate: futureExpiry }],
      };

      const grFirst = await apiRequest('POST', '/api/admin/procurement/gr/receive-partial', {
        token: ownerAuth.token,
        headers: { 'Idempotency-Key': grIdempKey },
        body: grBody,
      });
      assert(
        grFirst.status === 200 && grFirst.json?.success === true,
        `First GR idempotent call failed: HTTP ${grFirst.status} (${compactSnippet(grFirst.rawText)})`
      );

      const grMismatch = await apiRequest('POST', '/api/admin/procurement/gr/receive-partial', {
        token: ownerAuth.token,
        headers: { 'Idempotency-Key': grIdempKey },
        body: {
          ...grBody,
          items: [{ sku: TEST_SKU, quantityReceived: 3, receivedUnit: 'BASE', expiryDate: futureExpiry }],
        },
      });
      assert(
        grMismatch.status === 409 && grMismatch.code === 'IDEMPOTENCY_KEY_PAYLOAD_MISMATCH',
        `Expected 409 IDEMPOTENCY_KEY_PAYLOAD_MISMATCH on GR reuse, got ${grMismatch.status} ${grMismatch.code}`
      );

      return {
        actual: `posFirst=${posFirst.status}, posReplay=${posReplay.status}(dedup=${posReplay.json?.deduplicated}), posMismatch=${posMismatch.status}/${posMismatch.code}, grFirst=${grFirst.status}, grMismatch=${grMismatch.status}/${grMismatch.code}`,
        note: `Receipt ${refundableReceiptNo} & GR on ${testPoId} verified replay + 409 payload-hash rejection`,
      };
    }
  );

  // ---------------------------------------------------------------------------
  // 9. NEG-18: Double Refund Block on POST /api/admin/returns
  // ---------------------------------------------------------------------------
  await runScenario(
    'NEG-18',
    'Double Refund Block on POST /api/admin/returns',
    'First full return 200; duplicate return 409 RETURN_QUANTITY_EXCEEDED',
    async () => {
      assert(refundableReceiptNo, 'Missing refundableReceiptNo from NEG-15/16/17');
      const returnBody = {
        originalReceiptNumber: refundableReceiptNo,
        storeId: BRANCH_A,
        refundChannel: 'CASH_DRAWER',
        items: [
          {
            sku: refundableSku,
            returnQuantity: refundableQty,
            disposition: 'RESTOCK_INVENTORY',
            returnReason: 'CUSTOMER_CHANGED_MIND',
          },
        ],
      };

      const firstReturn = await apiRequest('POST', '/api/admin/returns', {
        token: ownerAuth.token,
        body: returnBody,
      });
      assert(
        firstReturn.status === 200 && firstReturn.json?.success === true,
        `First return failed: HTTP ${firstReturn.status} (${compactSnippet(firstReturn.rawText)})`
      );

      const secondReturn = await apiRequest('POST', '/api/admin/returns', {
        token: ownerAuth.token,
        body: returnBody,
      });
      assert(
        secondReturn.status === 409 && secondReturn.code === 'RETURN_QUANTITY_EXCEEDED',
        `Expected 409 RETURN_QUANTITY_EXCEEDED on duplicate return, got ${secondReturn.status} ${secondReturn.code}`
      );

      return {
        actual: `first=${firstReturn.status}, second=${secondReturn.status}/${secondReturn.code}`,
        note: `Double refund blocked on receipt ${refundableReceiptNo}`,
      };
    }
  );

  // ---------------------------------------------------------------------------
  // 10. NEG-03: Modular Inventory Feature-Flag Enforcement
  // ---------------------------------------------------------------------------
  await runScenario(
    'NEG-03',
    'Modular Inventory Feature-Flag Enforcement',
    '403 MODULE_DISABLED when repacking flag is false, then cleanly restored to true',
    async () => {
      const disableRes = await apiRequest('PUT', '/api/admin/settings/enterprise', {
        token: ownerAuth.token,
        body: { inventorySubModules: { repacking: false } },
      });
      assert(disableRes.status === 200, `Failed to disable repacking flag: HTTP ${disableRes.status}`);

      let blockedRes;
      try {
        blockedRes = await apiRequest('POST', '/api/admin/inventory/repack-bundle', {
          token: ownerAuth.token,
          body: {
            mode: 'REPACK',
            storeId: BRANCH_A,
            sourceSku: TEST_SKU,
            targetSku: TEST_SKU,
            quantity: 1,
          },
        });
        assert(
          blockedRes.status === 403 && blockedRes.code === 'MODULE_DISABLED',
          `Expected 403 MODULE_DISABLED on repack-bundle, got ${blockedRes.status} ${blockedRes.code}`
        );
      } finally {
        const restoreRes = await apiRequest('PUT', '/api/admin/settings/enterprise', {
          token: ownerAuth.token,
          body: { inventorySubModules: { repacking: true } },
        });
        assert(restoreRes.status === 200, `Failed to restore repacking flag: HTTP ${restoreRes.status}`);
      }

      return {
        actual: `repack(disabled)=${blockedRes.status}/${blockedRes.code}, flagRestored=true`,
        note: 'Disabled repacking sub-module rejected 403 MODULE_DISABLED and restored cleanly',
      };
    }
  );

  // ---------------------------------------------------------------------------
  // 11. NEG-06: Strict PO Status State Machine
  // ---------------------------------------------------------------------------
  await runScenario(
    'NEG-06',
    'Strict PO Status State Machine',
    '409 INVALID_PO_STATUS_TRANSITION from terminal Cancelled/Completed; 400 INVALID_PO_STATUS on HACKED_STATE',
    async () => {
      assert(testPoId, 'Missing testPoId for NEG-06');
      const cancelRes = await apiRequest('POST', `/api/admin/procurement/orders/${testPoId}/status`, {
        token: ownerAuth.token,
        body: { status: 'Cancelled', closureNotes: 'NEG-06 terminal state check' },
      });
      assert(cancelRes.status === 200, `Failed to cancel PO ${testPoId}: HTTP ${cancelRes.status}`);

      const revertDraftRes = await apiRequest('POST', `/api/admin/procurement/orders/${testPoId}/status`, {
        token: ownerAuth.token,
        body: { status: 'Draft' },
      });
      assert(
        revertDraftRes.status === 409 && revertDraftRes.code === 'INVALID_PO_STATUS_TRANSITION',
        `Expected 409 INVALID_PO_STATUS_TRANSITION on Draft, got ${revertDraftRes.status} ${revertDraftRes.code}`
      );

      const revertApprovedRes = await apiRequest('POST', `/api/admin/procurement/orders/${testPoId}/status`, {
        token: ownerAuth.token,
        body: { status: 'Approved' },
      });
      assert(
        revertApprovedRes.status === 409 && revertApprovedRes.code === 'INVALID_PO_STATUS_TRANSITION',
        `Expected 409 INVALID_PO_STATUS_TRANSITION on Approved, got ${revertApprovedRes.status} ${revertApprovedRes.code}`
      );

      const hackedStatusRes = await apiRequest('POST', `/api/admin/procurement/orders/${testPoId}/status`, {
        token: ownerAuth.token,
        body: { status: 'HACKED_STATE' },
      });
      assert(
        hackedStatusRes.status === 400 && hackedStatusRes.code === 'INVALID_PO_STATUS',
        `Expected 400 INVALID_PO_STATUS on HACKED_STATE, got ${hackedStatusRes.status} ${hackedStatusRes.code}`
      );

      return {
        actual: `draft=${revertDraftRes.status}/${revertDraftRes.code}, approved=${revertApprovedRes.status}/${revertApprovedRes.code}, hacked=${hackedStatusRes.status}/${hackedStatusRes.code}`,
        note: `Terminal PO ${testPoId} rejected backwards & invalid status transitions`,
      };
    }
  );

  // ---------------------------------------------------------------------------
  // 12. NEG-07/20: CORS Allowlist & Malformed JSON Guard
  // ---------------------------------------------------------------------------
  await runScenario(
    'NEG-07/20',
    'CORS Allowlist & Malformed JSON Guard',
    'Untrusted Origin not echoed in ACAO; malformed JSON returns 400 INVALID_JSON_PAYLOAD without stack trace',
    async () => {
      const evilOrigin = 'https://evil-attacker.example';
      const corsRes = await apiRequest('GET', '/api/health', {
        headers: { Origin: evilOrigin },
      });
      const acao = corsRes.headers.get('access-control-allow-origin');
      assert(
        acao !== evilOrigin && acao !== '*',
        `CORS reflected untrusted Origin '${evilOrigin}' in Access-Control-Allow-Origin: '${acao}'`
      );

      const badJsonRes = await apiRequest('POST', '/api/auth/login', {
        rawBody: '{bad json',
      });
      assert(
        badJsonRes.status === 400 && badJsonRes.code === 'INVALID_JSON_PAYLOAD',
        `Expected 400 INVALID_JSON_PAYLOAD, got ${badJsonRes.status} ${badJsonRes.code}`
      );
      const rawLower = String(badJsonRes.rawText || '').toLowerCase();
      assert(
        !rawLower.includes('syntaxerror') && !rawLower.includes('.ts:') && !rawLower.includes('node_modules'),
        `Malformed JSON response leaked internal details: ${compactSnippet(badJsonRes.rawText)}`
      );

      return {
        actual: `acao=${acao || 'OMITTED'}, badJson=${badJsonRes.status}/${badJsonRes.code}`,
        note: 'Untrusted CORS origin blocked & malformed JSON sanitized at 400',
      };
    }
  );

  // ---------------------------------------------------------------------------
  // 13. NEG-10 & NEG-19: Post-Attack Accounting & Subledger Parity Check
  // ---------------------------------------------------------------------------
  await runScenario(
    'NEG-10/19',
    'Post-Attack Accounting & Subledger Parity Check',
    'glDriftIDR === 0, inventorySubledgerDriftIDR === 0, negativeAtpTiersCount === 0',
    async () => {
      const healthFinal = await apiRequest('GET', '/api/admin/system/health', {
        token: ownerAuth.token,
      });
      assert(healthFinal.status === 200, `Final health check failed: HTTP ${healthFinal.status}`);
      const inv = healthFinal.json?.invariants || {};
      assert(inv.glBalanced === true, `Expected glBalanced === true, got ${inv.glBalanced}`);
      assert(inv.glDriftIDR === 0, `Expected glDriftIDR === 0, got ${inv.glDriftIDR}`);
      assert(
        inv.inventorySubledgerDriftIDR === 0,
        `Expected inventorySubledgerDriftIDR === 0, got ${inv.inventorySubledgerDriftIDR}`
      );
      assert(
        inv.negativeAtpTiersCount === 0,
        `Expected negativeAtpTiersCount === 0, got ${inv.negativeAtpTiersCount}`
      );

      return {
        actual: `glBalanced=${inv.glBalanced}, glDriftIDR=${inv.glDriftIDR}, subledgerDriftIDR=${inv.inventorySubledgerDriftIDR}, negAtp=${inv.negativeAtpTiersCount}`,
        note: 'Full GL and COA #1040 vs owned-batch subledger parity preserved after all negative/reversal probes',
      };
    }
  );
} catch (fatalErr) {
  console.error('\n[FATAL SUITE ERROR]', fatalErr?.message || fatalErr);
  results.push({
    id: 'SUITE-BOOT',
    title: 'Suite Pre-Flight / Auth Initialization',
    status: 'FAIL',
    expected: 'Server healthy & seeded accounts authenticated',
    actual: 'Aborted before completing all scenarios',
    http5xxCount: globalHttp5xx.length,
    note: fatalErr?.message || String(fatalErr),
  });
}

// Build Markdown Report
const totalCount = results.length;
const passedCount = results.filter((r) => r.status === 'PASS').length;
const failedCount = results.filter((r) => r.status === 'FAIL').length;

const lines = [
  '# E2E Security & Negative API Audit Report',
  '',
  `- Base URL: \`${BASE_URL}\``,
  `- Executed At: \`${new Date().toISOString()}\``,
  `- Scenarios Passed: **${passedCount}/${totalCount}** (Failed: **${failedCount}**)`,
  `- Global HTTP 5xx Count: **${globalHttp5xx.length}**`,
  '',
  '| ID | Scenario | Status | HTTP 5xx | Expected | Actual | Notes |',
  '| :--- | :--- | :---: | :---: | :--- | :--- | :--- |',
];

for (const r of results) {
  const esc = (v) => String(v || '').replace(/\|/g, '\\|').replace(/\r?\n/g, ' ');
  lines.push(
    `| ${esc(r.id)} | ${esc(r.title)} | **${r.status}** | ${r.http5xxCount} | ${esc(r.expected)} | ${esc(r.actual)} | ${esc(r.note)} |`
  );
}

if (globalHttp5xx.length > 0) {
  lines.push(
    '',
    '## HTTP 5xx Responses Observed',
    ...globalHttp5xx.map(
      (rec) => `- \`[${rec.scenarioId}] ${rec.method} ${rec.path} -> HTTP ${rec.status}${rec.code ? ` (${rec.code})` : ''} | ${rec.bodySnippet}\``
    )
  );
}

const reportMarkdown = lines.join('\n') + '\n';
await fs.writeFile(REPORT_PATH, reportMarkdown, 'utf8');
console.log('\n' + reportMarkdown);

if (failedCount > 0 || globalHttp5xx.length > 0 || passedCount === 0) {
  process.exitCode = 1;
}
