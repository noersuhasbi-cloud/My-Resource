/**
 * GroceMart B2C Customer Portal Router (Strictly Isolated from Staff ERP Auth)
 *
 * Security model:
 * - Signs customer tokens with a SEPARATE derived HMAC-SHA256 secret AND `aud: 'grocemart-customer'` / `typ: 'CUSTOMER'`.
 * - A customer token can NEVER verify against staff `verifyAuthToken()` in `server/jwtAuth.ts`,
 *   nor access `/api/admin/*` or `/api/pos/*`.
 * - All order status updates and listings are strictly scoped to the authenticated customer.
 */

import crypto from 'node:crypto';
import express, { type Request, type Response, type Router } from 'express';
import type { CustomerAccount, Order, SavedAddress } from '../src/types/index.ts';

export interface CustomerJwtPayload {
  sub: string;
  email: string;
  aud: 'grocemart-customer';
  typ: 'CUSTOMER';
  iat: number;
  exp: number;
  jti: string;
}

export interface CustomerPortalDeps {
  getOrders: () => Order[];
  scheduleStateSave: () => void;
  defaultBranchId?: string;
}

const CUSTOMER_COOKIE_NAME = 'gm_customer_token';
const CUSTOMER_FALLBACK_SEED = 'grocemart-b2c-customer-isolated-jwt-secret-v3';
const CUSTOMER_TTL_SECONDS = 60 * 60 * 24 * 7; // 7 days

const customerAccountsStore = new Map<string, CustomerAccount>();
const revokedCustomerTokens = new Set<string>();

function seedDefaultCustomerAccounts() {
  if (customerAccountsStore.size > 0) return;
  const sarah: CustomerAccount = {
    id: 'CUST-DEMO-SARAH',
    name: 'Sarah Wijaya',
    email: 'sarah.wijaya@example.com',
    phone: '+62 812-9988-7766',
    memberTier: 'Gold Member',
    grocePoints: 1450,
    memberSince: 'January 2025',
    savedAddresses: [
      {
        id: 'addr-sarah-1',
        label: 'Home — Senopati',
        recipient: 'Sarah Wijaya',
        phone: '+62 812-9988-7766',
        addressLine: 'Jl. Senopati No. 45, Kebayoran Baru',
        city: 'Jakarta Selatan',
        postalCode: '12190',
        isDefault: true,
      },
    ],
  };
  const budi: CustomerAccount = {
    id: 'CUST-DEMO-BUDI',
    name: 'Budi Pratama',
    email: 'budi.santoso@example.com',
    phone: '+62 813-4455-6677',
    memberTier: 'Silver Member',
    grocePoints: 620,
    memberSince: 'June 2025',
    savedAddresses: [
      {
        id: 'addr-budi-1',
        label: 'Apartment — Menteng',
        recipient: 'Budi Pratama',
        phone: '+62 813-4455-6677',
        addressLine: 'Jl. Teuku Umar No. 18, Menteng',
        city: 'Jakarta Pusat',
        postalCode: '10350',
        isDefault: true,
      },
    ],
  };
  customerAccountsStore.set(sarah.id, sarah);
  customerAccountsStore.set(budi.id, budi);
}

function getCustomerJwtSecret(): string {
  const raw = (process.env.CUSTOMER_AUTH_SECRET || process.env.AUTH_SECRET || '').trim();
  const base = raw.length >= 16 ? `CUSTOMER_DOMAIN::${raw}` : CUSTOMER_FALLBACK_SEED;
  return crypto.createHash('sha256').update(base).digest('hex');
}

function b64UrlEncode(input: string | Buffer): string {
  return Buffer.from(input)
    .toString('base64')
    .replace(/=/g, '')
    .replace(/\+/g, '-')
    .replace(/\//g, '_');
}

function b64UrlDecode(input: string): string {
  let padded = input.replace(/-/g, '+').replace(/_/g, '/');
  while (padded.length % 4 !== 0) padded += '=';
  return Buffer.from(padded, 'base64').toString('utf8');
}

function hmacSign(signingInput: string, secret: string): string {
  return b64UrlEncode(crypto.createHmac('sha256', secret).update(signingInput).digest());
}

export function signCustomerToken(account: CustomerAccount): string {
  const nowSec = Math.floor(Date.now() / 1000);
  const header = { alg: 'HS256', typ: 'JWT' };
  const payload: CustomerJwtPayload = {
    sub: account.id,
    email: account.email,
    aud: 'grocemart-customer',
    typ: 'CUSTOMER',
    iat: nowSec,
    exp: nowSec + CUSTOMER_TTL_SECONDS,
    jti: crypto.randomUUID(),
  };
  const h = b64UrlEncode(JSON.stringify(header));
  const p = b64UrlEncode(JSON.stringify(payload));
  const sig = hmacSign(`${h}.${p}`, getCustomerJwtSecret());
  return `${h}.${p}.${sig}`;
}

export function verifyCustomerToken(token: string): CustomerJwtPayload | null {
  if (!token || typeof token !== 'string') return null;
  if (revokedCustomerTokens.has(token)) return null;
  const parts = token.split('.');
  if (parts.length !== 3) return null;
  const [h, p, sig] = parts;
  const expected = hmacSign(`${h}.${p}`, getCustomerJwtSecret());
  const a = Buffer.from(sig, 'utf8');
  const b = Buffer.from(expected, 'utf8');
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
  try {
    const payload = JSON.parse(b64UrlDecode(p)) as CustomerJwtPayload;
    if (
      !payload ||
      payload.aud !== 'grocemart-customer' ||
      payload.typ !== 'CUSTOMER' ||
      typeof payload.sub !== 'string' ||
      typeof payload.exp !== 'number'
    ) {
      return null;
    }
    if (Math.floor(Date.now() / 1000) >= payload.exp) return null;
    return payload;
  } catch {
    return null;
  }
}

function parseCookieValue(cookieHeader: string | undefined, name: string): string | undefined {
  if (!cookieHeader) return undefined;
  const parts = cookieHeader.split(';');
  for (const part of parts) {
    const eq = part.indexOf('=');
    if (eq === -1) continue;
    const k = part.slice(0, eq).trim();
    if (k === name) return decodeURIComponent(part.slice(eq + 1).trim());
  }
  return undefined;
}

function extractCustomerToken(req: Request): string | undefined {
  const customHdr = req.headers['x-customer-token'];
  if (typeof customHdr === 'string' && customHdr.trim()) return customHdr.trim();
  const auth = req.headers['authorization'];
  if (typeof auth === 'string' && auth.toLowerCase().startsWith('bearer ')) {
    return auth.slice(7).trim();
  }
  return parseCookieValue(req.headers.cookie, CUSTOMER_COOKIE_NAME);
}

function setCustomerCookie(res: Response, token: string) {
  const secureFlag = process.env.NODE_ENV === 'production' || Boolean(process.env.VERCEL) ? '; Secure' : '';
  res.setHeader(
    'Set-Cookie',
    `${CUSTOMER_COOKIE_NAME}=${encodeURIComponent(token)}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${CUSTOMER_TTL_SECONDS}${secureFlag}`
  );
}

function clearCustomerCookie(res: Response) {
  res.setHeader(
    'Set-Cookie',
    `${CUSTOMER_COOKIE_NAME}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0`
  );
}

function isOrderOwnedByCustomer(order: Order, account: CustomerAccount): boolean {
  if (order.userId && order.userId === account.id) return true;
  if (
    order.customerEmail &&
    account.email &&
    order.customerEmail.toLowerCase() === account.email.toLowerCase()
  ) {
    return true;
  }
  return false;
}

function findOrCreateCustomerAccount(params: {
  identifier: string;
  name?: string;
  phone?: string;
  demoProfile?: 'sarah' | 'budi';
}): CustomerAccount {
  seedDefaultCustomerAccounts();
  if (params.demoProfile === 'sarah') {
    return customerAccountsStore.get('CUST-DEMO-SARAH')!;
  }
  if (params.demoProfile === 'budi') {
    return customerAccountsStore.get('CUST-DEMO-BUDI')!;
  }
  const cleanId = String(params.identifier || '').trim();
  const lowId = cleanId.toLowerCase();
  for (const acc of customerAccountsStore.values()) {
    if (acc.email.toLowerCase() === lowId || acc.phone === cleanId || acc.id === cleanId) {
      return acc;
    }
  }
  const email = lowId.includes('@') ? lowId : `${lowId.replace(/[^a-z0-9]/g, '') || 'guest'}@customer.grocemart.id`;
  const id = `CUST-${crypto.randomUUID().replace(/-/g, '').slice(0, 8).toUpperCase()}`;
  const displayName =
    String(params.name || '').trim() ||
    email
      .split('@')[0]
      .replace(/[._-]/g, ' ')
      .replace(/\b\w/g, (ch) => ch.toUpperCase());
  const created: CustomerAccount = {
    id,
    name: displayName,
    email,
    phone: String(params.phone || '+62 812-0000-0000').trim(),
    memberTier: 'Silver Member',
    grocePoints: 0,
    memberSince: new Date().toLocaleDateString('en-US', { month: 'long', year: 'numeric' }),
    savedAddresses: [],
  };
  customerAccountsStore.set(id, created);
  return created;
}

function resolveAuthenticatedCustomer(req: Request): {
  account: CustomerAccount;
  token: string;
  payload: CustomerJwtPayload;
} | null {
  seedDefaultCustomerAccounts();
  const token = extractCustomerToken(req);
  if (!token) return null;
  const payload = verifyCustomerToken(token);
  if (!payload) return null;
  let account = customerAccountsStore.get(payload.sub);
  if (!account) {
    // Stateless cold-start rehydration so customer JWT survives serverless restarts
    account = {
      id: payload.sub,
      name: payload.email.split('@')[0].replace(/[._-]/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase()),
      email: payload.email,
      phone: '',
      memberTier: 'Silver Member',
      grocePoints: 0,
      memberSince: 'Active',
      savedAddresses: [],
    };
    customerAccountsStore.set(account.id, account);
  }
  return { account, token, payload };
}

export function createCustomerPortalRouter(deps: CustomerPortalDeps): Router {
  seedDefaultCustomerAccounts();
  const router = express.Router();
  const fallbackBranchId = deps.defaultBranchId || 'store-jkt-senopati';

  // 1. POST /api/customer/auth/login
  router.post('/auth/login', (req: Request, res: Response) => {
    const body = (req.body || {}) as {
      identifier?: string;
      email?: string;
      name?: string;
      phone?: string;
      demoProfile?: 'sarah' | 'budi';
    };
    const identifier = String(body.identifier || body.email || body.demoProfile || '').trim();
    if (!identifier && !body.demoProfile) {
      return res.status(400).json({
        success: false,
        code: 'INVALID_CUSTOMER_IDENTIFIER',
        error: 'Masukkan email atau nomor telepon untuk masuk ke akun pelanggan.',
      });
    }
    const account = findOrCreateCustomerAccount({
      identifier,
      name: body.name,
      phone: body.phone,
      demoProfile: body.demoProfile,
    });
    const token = signCustomerToken(account);
    setCustomerCookie(res, token);
    const orders = deps.getOrders().filter((o) => isOrderOwnedByCustomer(o, account));
    return res.json({
      success: true,
      customerToken: token,
      token,
      account,
      customer: account,
      orders,
    });
  });

  // 2. GET /api/customer/auth/session (Always HTTP 200 when logged out — NEVER 404)
  router.get('/auth/session', (req: Request, res: Response) => {
    const auth = resolveAuthenticatedCustomer(req);
    if (!auth) {
      return res.status(200).json({
        authenticated: false,
        customer: null,
        account: null,
        orders: [],
      });
    }
    const orders = deps.getOrders().filter((o) => isOrderOwnedByCustomer(o, auth.account));
    return res.status(200).json({
      authenticated: true,
      customer: auth.account,
      account: auth.account,
      orders,
    });
  });

  // 3. POST /api/customer/auth/logout
  router.post('/auth/logout', (req: Request, res: Response) => {
    const token = extractCustomerToken(req);
    if (token) revokedCustomerTokens.add(token);
    clearCustomerCookie(res);
    return res.json({ success: true });
  });

  // 4. GET /api/customer/orders
  router.get('/orders', (req: Request, res: Response) => {
    const auth = resolveAuthenticatedCustomer(req);
    if (!auth) {
      return res.status(401).json({
        success: false,
        code: 'CUSTOMER_UNAUTHENTICATED',
        error: 'Silakan masuk ke akun pelanggan untuk melihat riwayat pesanan.',
      });
    }
    const orders = deps.getOrders().filter((o) => isOrderOwnedByCustomer(o, auth.account));
    return res.json({ orders });
  });

  // 5. POST /api/customer/orders
  router.post('/orders', (req: Request, res: Response) => {
    const auth = resolveAuthenticatedCustomer(req);
    if (!auth) {
      return res.status(401).json({
        success: false,
        code: 'CUSTOMER_UNAUTHENTICATED',
        error: 'Silakan masuk ke akun pelanggan untuk membuat pesanan.',
      });
    }
    const raw = (req.body || {}) as Partial<Order> & { storeId?: string; branchId?: string };
    if (!Array.isArray(raw.items) || raw.items.length === 0) {
      return res.status(400).json({
        success: false,
        code: 'EMPTY_CUSTOMER_ORDER',
        error: 'Keranjang pesanan pelanggan tidak boleh kosong.',
      });
    }
    const orderId =
      typeof raw.id === 'string' && raw.id.trim()
        ? raw.id.trim()
        : `ORD-B2C-${crypto.randomUUID().replace(/-/g, '').slice(0, 8).toUpperCase()}`;
    const branchId = String(raw.storeId || raw.branchId || fallbackBranchId).trim() || fallbackBranchId;
    const validStatuses = new Set<Order['status']>([
      'placed',
      'paid',
      'packing',
      'in_transit',
      'ready_for_pickup',
      'delivered',
    ]);
    const normalizedStatus: Order['status'] =
      raw.status && validStatuses.has(raw.status) ? raw.status : 'placed';

    const order: Order = {
      ...(raw as Order),
      id: orderId,
      userId: auth.account.id,
      customerEmail: auth.account.email,
      customerName: raw.customerName || auth.account.name,
      customerPhone: raw.customerPhone || auth.account.phone,
      status: normalizedStatus,
      timeline: Array.isArray(raw.timeline) ? raw.timeline : [],
    };
    (order as unknown as { storeId: string }).storeId = branchId;

    const orders = deps.getOrders();
    const existingIdx = orders.findIndex((o) => o.id === order.id);
    if (existingIdx >= 0) {
      if (!isOrderOwnedByCustomer(orders[existingIdx], auth.account)) {
        return res.status(403).json({
          success: false,
          code: 'CUSTOMER_ORDER_FORBIDDEN',
          error: 'Akses ditolak: Pesanan ini milik akun pelanggan lain.',
        });
      }
      orders[existingIdx] = order;
    } else {
      orders.unshift(order);
    }
    deps.scheduleStateSave();
    return res.status(201).json({ success: true, order, branchId });
  });

  // 6. PATCH /api/customer/orders/:orderId/status
  router.patch('/orders/:orderId/status', (req: Request, res: Response) => {
    const auth = resolveAuthenticatedCustomer(req);
    if (!auth) {
      return res.status(401).json({
        success: false,
        code: 'CUSTOMER_UNAUTHENTICATED',
        error: 'Silakan masuk ke akun pelanggan untuk memperbarui status pesanan.',
      });
    }
    const { orderId } = req.params;
    const orders = deps.getOrders();
    const target = orders.find((o) => o.id === orderId);
    if (!target) {
      return res.status(404).json({
        success: false,
        code: 'ORDER_NOT_FOUND',
        error: `Pesanan '${orderId}' tidak ditemukan.`,
      });
    }
    if (!isOrderOwnedByCustomer(target, auth.account)) {
      return res.status(403).json({
        success: false,
        code: 'CUSTOMER_ORDER_FORBIDDEN',
        error: 'Akses ditolak: Anda hanya dapat memperbarui pesanan milik Anda sendiri.',
      });
    }
    const { status, timeline } = (req.body || {}) as { status?: Order['status']; timeline?: Order['timeline'] };
    if (status) target.status = status;
    if (Array.isArray(timeline)) target.timeline = timeline;
    deps.scheduleStateSave();
    return res.json({ success: true, order: target });
  });

  // 7. PUT /api/customer/addresses
  router.put('/addresses', (req: Request, res: Response) => {
    const auth = resolveAuthenticatedCustomer(req);
    if (!auth) {
      return res.status(401).json({
        success: false,
        code: 'CUSTOMER_UNAUTHENTICATED',
        error: 'Silakan masuk ke akun pelanggan untuk menyimpan alamat pengiriman.',
      });
    }
    const { savedAddresses } = (req.body || {}) as { savedAddresses?: SavedAddress[] };
    if (!Array.isArray(savedAddresses)) {
      return res.status(400).json({
        success: false,
        code: 'INVALID_ADDRESSES',
        error: 'Format daftar alamat pengiriman tidak valid.',
      });
    }
    auth.account.savedAddresses = savedAddresses.map((addr, idx) => ({
      id: addr.id || `addr-${crypto.randomUUID().slice(0, 8)}`,
      label: String(addr.label || `Address ${idx + 1}`).trim(),
      recipient: String(addr.recipient || auth.account.name).trim(),
      phone: String(addr.phone || auth.account.phone).trim(),
      addressLine: String(addr.addressLine || '').trim(),
      city: String(addr.city || 'Jakarta').trim(),
      postalCode: String(addr.postalCode || '10220').trim(),
      isDefault: Boolean(addr.isDefault),
    }));
    customerAccountsStore.set(auth.account.id, auth.account);
    deps.scheduleStateSave();
    return res.json({
      success: true,
      savedAddresses: auth.account.savedAddresses,
    });
  });

  return router;
}
