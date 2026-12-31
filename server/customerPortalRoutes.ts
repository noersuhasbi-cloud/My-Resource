/**
 * GroceMart B2C Customer Portal Router (Strictly Isolated from Staff ERP Auth)
 *
 * Security model:
 * - Signs customer tokens with a SEPARATE derived HMAC-SHA256 secret AND `aud: 'grocemart-customer'` / `typ: 'CUSTOMER'`.
 * - Fail-fast in production: refuses to sign or verify if CUSTOMER_AUTH_SECRET / AUTH_SECRET (< 32 chars) is missing.
 * - Requires real scrypt + timingSafeEqual password verification on login and registration (never issues JWT from bare email).
 * - Computes all order line prices, taxes, delivery fees, and totals strictly server-side from live product catalog.
 * - Enforces a strict customer status state machine on PATCH /orders/:orderId/status (only cancellation from pending/placed).
 * - Persists customer accounts and orders through shared ERP runtime state / Cloud SQL persistence.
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

export interface StoredCustomerAccount extends CustomerAccount {
  passwordHash?: string;
}

export interface CatalogProductLookup {
  id: string;
  sku: string;
  name: string;
  price: number;
  category?: string;
  unit?: string;
  image?: string;
}

export interface CustomerPortalDeps {
  getOrders: () => Order[];
  getCustomerAccounts?: () => StoredCustomerAccount[];
  resolveProductCatalogItem?: (skuOrId: string) => CatalogProductLookup | null;
  computeTaxForLine?: (
    lineSubtotal: number,
    sku: string,
    category?: string,
    name?: string
  ) => { ppnIDR: number; pb1IDR: number };
  scheduleStateSave: () => void;
  persistStateNow?: () => Promise<void>;
  validateBranchAndStock?: (
    branchId: string,
    items: Array<{ sku: string; quantity: number }>
  ) => { ok: boolean; status?: number; code?: string; error?: string };
  defaultBranchId?: string;
}

const CUSTOMER_COOKIE_NAME = 'gm_customer_token';
const CUSTOMER_DEV_FALLBACK_SEED = 'grocemart-b2c-customer-isolated-jwt-secret-v3';
const CUSTOMER_TTL_SECONDS = 60 * 60 * 24 * 7; // 7 days
const CUSTOMER_SCRYPT_PREFIX = 'scrypt$';

const fallbackCustomerAccounts: StoredCustomerAccount[] = [];
const revokedCustomerTokens = new Set<string>();

function isScryptHash(stored?: string): boolean {
  if (typeof stored !== 'string' || !stored.startsWith(CUSTOMER_SCRYPT_PREFIX)) return false;
  const parts = stored.split('$');
  return parts.length === 3 && parts[1].length >= 16 && parts[2].length === 128;
}

export function hashCustomerPasswordScrypt(plain: string): string {
  const raw = String(plain || '');
  if (isScryptHash(raw)) return raw;
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(raw, salt, 64).toString('hex');
  return `${CUSTOMER_SCRYPT_PREFIX}${salt}$${derived}`;
}

export function verifyCustomerPasswordScrypt(provided: string, stored?: string): boolean {
  if (typeof provided !== 'string' || !provided || typeof stored !== 'string' || !stored) {
    return false;
  }
  if (!isScryptHash(stored)) {
    return false;
  }
  const [, salt, storedHex] = stored.split('$');
  try {
    const derivedBuf = crypto.scryptSync(provided, salt, 64);
    const storedBuf = Buffer.from(storedHex, 'hex');
    if (derivedBuf.length !== storedBuf.length) return false;
    return crypto.timingSafeEqual(derivedBuf, storedBuf);
  } catch {
    return false;
  }
}

export function sanitizeCustomerAccount(account: StoredCustomerAccount): CustomerAccount {
  const { passwordHash: _redacted, ...safe } = account;
  return safe;
}

export function createSeedCustomerAccounts(): StoredCustomerAccount[] {
  if (process.env.NODE_ENV === 'production') {
    return [];
  }
  return [
    {
      id: 'CUST-DEMO-SARAH',
      name: 'Sarah Wijaya',
      email: 'sarah.wijaya@example.com',
      phone: '+62 812-9988-7766',
      passwordHash: hashCustomerPasswordScrypt('Sarah@2026'),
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
    },
    {
      id: 'CUST-DEMO-BUDI',
      name: 'Budi Pratama',
      email: 'budi.santoso@example.com',
      phone: '+62 813-4455-6677',
      passwordHash: hashCustomerPasswordScrypt('Budi@2026'),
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
    },
  ];
}

function ensureSeededCustomerAccounts(list: StoredCustomerAccount[]): StoredCustomerAccount[] {
  const isProd = process.env.NODE_ENV === 'production';
  if (list.length === 0) {
    if (!isProd) {
      list.push(...createSeedCustomerAccounts());
    }
  } else {
    for (const acc of list) {
      if (!acc.passwordHash) {
        acc.passwordHash = !isProd
          ? acc.id === 'CUST-DEMO-SARAH'
            ? hashCustomerPasswordScrypt('Sarah@2026')
            : acc.id === 'CUST-DEMO-BUDI'
            ? hashCustomerPasswordScrypt('Budi@2026')
            : hashCustomerPasswordScrypt(crypto.randomBytes(24).toString('hex'))
          : hashCustomerPasswordScrypt(crypto.randomBytes(24).toString('hex'));
      }
    }
  }
  return list;
}

export function getCustomerJwtSecret(): string {
  const customerSecret = (process.env.CUSTOMER_AUTH_SECRET || '').trim();
  const staffSecret = (process.env.AUTH_SECRET || '').trim();
  if (process.env.NODE_ENV === 'production') {
    const verifiedSecret =
      customerSecret.length >= 32
        ? customerSecret
        : staffSecret.length >= 32
        ? staffSecret
        : '';
    if (!verifiedSecret) {
      throw new Error(
        'FATAL: CUSTOMER_AUTH_SECRET or AUTH_SECRET (>= 32 chars) must be set in production'
      );
    }
    return crypto.createHash('sha256').update(`CUSTOMER_DOMAIN::${verifiedSecret}`).digest('hex');
  }
  const raw = customerSecret || staffSecret;
  const base = raw.length >= 16 ? `CUSTOMER_DOMAIN::${raw}` : CUSTOMER_DEV_FALLBACK_SEED;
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
    const header = JSON.parse(b64UrlDecode(h));
    if (header?.alg !== 'HS256') return null;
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
    if (k === name) {
      try {
        return decodeURIComponent(part.slice(eq + 1).trim());
      } catch {
        return undefined;
      }
    }
  }
  return undefined;
}

export function extractCustomerToken(req: Request): string | undefined {
  const customHdr = req.headers['x-customer-token'];
  if (typeof customHdr === 'string' && customHdr.trim()) return customHdr.trim();
  const auth = req.headers['authorization'];
  if (typeof auth === 'string' && auth.toLowerCase().startsWith('bearer ')) {
    return auth.slice(7).trim();
  }
  return parseCookieValue(req.headers.cookie, CUSTOMER_COOKIE_NAME);
}

function setCustomerCookie(res: Response, token: string) {
  const isProd = process.env.NODE_ENV === 'production' || Boolean(process.env.VERCEL);
  const secureFlag = isProd ? '; Secure; SameSite=None; Partitioned' : '; SameSite=Lax';
  res.setHeader(
    'Set-Cookie',
    `${CUSTOMER_COOKIE_NAME}=${encodeURIComponent(token)}; Path=/; HttpOnly; Max-Age=${CUSTOMER_TTL_SECONDS}${secureFlag}`
  );
}

function clearCustomerCookie(res: Response) {
  const isProd = process.env.NODE_ENV === 'production' || Boolean(process.env.VERCEL);
  const secureFlag = isProd ? '; Secure; SameSite=None; Partitioned' : '; SameSite=Lax';
  res.setHeader(
    'Set-Cookie',
    `${CUSTOMER_COOKIE_NAME}=; Path=/; HttpOnly; Max-Age=0${secureFlag}`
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

export function createCustomerPortalRouter(deps: CustomerPortalDeps): Router {
  const router = express.Router();
  const fallbackBranchId = deps.defaultBranchId || 'store-jkt-senopati';

  const getAccountsList = (): StoredCustomerAccount[] => {
    const list = deps.getCustomerAccounts ? deps.getCustomerAccounts() : fallbackCustomerAccounts;
    return ensureSeededCustomerAccounts(list);
  };

  const persistUpdate = async () => {
    if (deps.persistStateNow) {
      await deps.persistStateNow();
    } else {
      deps.scheduleStateSave();
    }
  };

  const findAccountByIdentifier = (identifier: string): StoredCustomerAccount | undefined => {
    const accounts = getAccountsList();
    const cleanId = String(identifier || '').trim();
    const lowId = cleanId.toLowerCase();
    return accounts.find(
      (acc) =>
        acc.email.toLowerCase() === lowId ||
        acc.phone.trim() === cleanId ||
        acc.id === cleanId
    );
  };

  const resolveAuthenticatedCustomer = (
    req: Request
  ): {
    account: StoredCustomerAccount;
    token: string;
    payload: CustomerJwtPayload;
  } | null => {
    const token = extractCustomerToken(req);
    if (!token) return null;
    const payload = verifyCustomerToken(token);
    if (!payload) return null;
    const accounts = getAccountsList();
    const account = accounts.find((a) => a.id === payload.sub);
    if (!account) {
      return null;
    }
    const accountMeta = account as StoredCustomerAccount & {
      isActive?: boolean;
      deletedAt?: string | null;
      status?: string;
    };
    if (
      accountMeta.isActive === false ||
      Boolean(accountMeta.deletedAt) ||
      String(accountMeta.status || '').toUpperCase() === 'DEACTIVATED'
    ) {
      return null;
    }
    return { account, token, payload };
  };

  // 1a. POST /api/customer/auth/register (Password required + scrypt hashed + persisted)
  router.post('/auth/register', async (req: Request, res: Response) => {
    const body = (req.body || {}) as {
      email?: string;
      name?: string;
      phone?: string;
      password?: string;
    };
    const email = String(body.email || '').trim().toLowerCase();
    const password = String(body.password || '');
    if (!email || !email.includes('@')) {
      return res.status(400).json({
        success: false,
        code: 'INVALID_CUSTOMER_EMAIL',
        error: 'Valid email address is required for customer registration.',
      });
    }
    if (password.length < 8) {
      return res.status(400).json({
        success: false,
        code: 'WEAK_CUSTOMER_PASSWORD',
        error: 'Password must be at least 8 characters long.',
      });
    }
    const existing = findAccountByIdentifier(email);
    if (existing) {
      return res.status(409).json({
        success: false,
        code: 'CUSTOMER_ALREADY_EXISTS',
        error: 'An account with this email already exists. Please sign in.',
      });
    }

    const id = `CUST-${crypto.randomUUID().replace(/-/g, '').slice(0, 10).toUpperCase()}`;
    const displayName =
      String(body.name || '').trim() ||
      email
        .split('@')[0]
        .replace(/[._-]/g, ' ')
        .replace(/\b\w/g, (ch) => ch.toUpperCase());
    const created: StoredCustomerAccount = {
      id,
      name: displayName,
      email,
      phone: String(body.phone || '').trim(),
      passwordHash: hashCustomerPasswordScrypt(password),
      memberTier: 'Silver Member',
      grocePoints: 0,
      memberSince: new Date().toLocaleDateString('en-US', { month: 'long', year: 'numeric' }),
      savedAddresses: [],
    };
    getAccountsList().push(created);
    await persistUpdate();

    const safeAccount = sanitizeCustomerAccount(created);
    const token = signCustomerToken(safeAccount);
    setCustomerCookie(res, token);
    return res.status(201).json({
      success: true,
      customerToken: token,
      token,
      account: safeAccount,
      customer: safeAccount,
      orders: [],
    });
  });

  // 1b. POST /api/customer/auth/login (Strict scrypt + timingSafeEqual verification; NEVER bare email)
  router.post('/auth/login', (req: Request, res: Response) => {
    const body = (req.body || {}) as {
      identifier?: string;
      email?: string;
      password?: string;
      demoProfile?: 'sarah' | 'budi';
    };
    const rawIdentifier =
      String(body.identifier || body.email || '').trim() ||
      (body.demoProfile === 'sarah'
        ? 'sarah.wijaya@example.com'
        : body.demoProfile === 'budi'
        ? 'budi.santoso@example.com'
        : '');
    const password = typeof body.password === 'string' ? body.password : '';

    if (!rawIdentifier || !password) {
      return res.status(401).json({
        success: false,
        code: 'INVALID_CUSTOMER_CREDENTIALS',
        error: 'Email/phone and password are required to sign in.',
      });
    }

    const account = findAccountByIdentifier(rawIdentifier);
    if (!account || !verifyCustomerPasswordScrypt(password, account.passwordHash)) {
      return res.status(401).json({
        success: false,
        code: 'INVALID_CUSTOMER_CREDENTIALS',
        error: 'Invalid email/phone or password.',
      });
    }

    const accountMeta = account as StoredCustomerAccount & {
      isActive?: boolean;
      deletedAt?: string | null;
      status?: string;
    };
    if (
      accountMeta.isActive === false ||
      Boolean(accountMeta.deletedAt) ||
      String(accountMeta.status || '').toUpperCase() === 'DEACTIVATED'
    ) {
      return res.status(403).json({
        success: false,
        code: 'ACCOUNT_DEACTIVATED',
        error: 'This customer account has been deactivated.',
      });
    }

    const safeAccount = sanitizeCustomerAccount(account);
    const token = signCustomerToken(safeAccount);
    setCustomerCookie(res, token);
    const orders = deps.getOrders().filter((o) => isOrderOwnedByCustomer(o, safeAccount));
    return res.json({
      success: true,
      customerToken: token,
      token,
      account: safeAccount,
      customer: safeAccount,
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
    const safeAccount = sanitizeCustomerAccount(auth.account);
    const orders = deps.getOrders().filter((o) => isOrderOwnedByCustomer(o, safeAccount));
    return res.status(200).json({
      authenticated: true,
      customer: safeAccount,
      account: safeAccount,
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
    const safeAccount = sanitizeCustomerAccount(auth.account);
    const orders = deps.getOrders().filter((o) => isOrderOwnedByCustomer(o, safeAccount));
    return res.json({ orders });
  });

  // 5. POST /api/customer/orders (100% server-side catalog pricing, tax, and total computation)
  router.post('/orders', async (req: Request, res: Response) => {
    const auth = resolveAuthenticatedCustomer(req);
    if (!auth) {
      return res.status(401).json({
        success: false,
        code: 'CUSTOMER_UNAUTHENTICATED',
        error: 'Silakan masuk ke akun pelanggan untuk membuat pesanan.',
      });
    }
    const raw = (req.body || {}) as Partial<Order> & {
      storeId?: string;
      branchId?: string;
      deliveryMethod?: string;
      fulfillmentType?: string;
    };
    if (!Array.isArray(raw.items) || raw.items.length === 0) {
      return res.status(400).json({
        success: false,
        code: 'EMPTY_CUSTOMER_ORDER',
        error: 'Keranjang pesanan pelanggan tidak boleh kosong.',
      });
    }

    const pricedItems: Order['items'] = [];
    const branchStockRequests: Array<{ sku: string; quantity: number }> = [];
    let serverSubtotalIDR = 0;
    let serverPpnIDR = 0;
    let serverPb1IDR = 0;

    for (const rawItem of raw.items as Array<Record<string, any>>) {
      const qty = Number(rawItem?.quantity ?? rawItem?.qty ?? 0);
      if (!Number.isFinite(qty) || qty <= 0 || qty > 1000) {
        return res.status(400).json({
          success: false,
          code: 'INVALID_ITEM_QUANTITY',
          error: 'Each order line must have a valid positive quantity.',
        });
      }
      const lookupKey = String(
        rawItem?.sku ||
          rawItem?.product?.sku ||
          rawItem?.productId ||
          rawItem?.product?.id ||
          rawItem?.id ||
          ''
      ).trim();

      const catalogItem =
        lookupKey && deps.resolveProductCatalogItem
          ? deps.resolveProductCatalogItem(lookupKey)
          : null;

      if (!catalogItem || !Number.isFinite(catalogItem.price) || catalogItem.price <= 0) {
        return res.status(400).json({
          success: false,
          code: 'UNKNOWN_CATALOG_ITEM',
          error: `Product '${lookupKey || 'UNKNOWN'}' is not available in the live store catalog.`,
        });
      }

      const unitLabel = String(catalogItem.unit || 'pcs').trim();
      const isWeightedUnit = /\b(kg|g|gram|gr|ons|lb|oz)\b/i.test(unitLabel);
      if (isWeightedUnit) {
        if (!Number.isFinite(qty) || qty < 0.05 || qty > 1000) {
          return res.status(400).json({
            success: false,
            code: 'INVALID_ITEM_QUANTITY',
            error: `Weighted item '${catalogItem.sku}' requires a quantity between 0.05 and 1000 ${unitLabel}.`,
          });
        }
      } else {
        if (!Number.isInteger(qty) || qty < 1 || qty > 1000) {
          return res.status(400).json({
            success: false,
            code: 'INVALID_ITEM_QUANTITY',
            error: `Non-weighted item '${catalogItem.sku}' (${unitLabel}) requires a positive integer quantity >= 1.`,
          });
        }
      }

      const unitPrice = Math.round(catalogItem.price);
      const lineSubtotal = Math.round(unitPrice * qty);
      serverSubtotalIDR += lineSubtotal;
      branchStockRequests.push({ sku: catalogItem.sku, quantity: qty });

      if (deps.computeTaxForLine) {
        const tax = deps.computeTaxForLine(
          lineSubtotal,
          catalogItem.sku,
          catalogItem.category,
          catalogItem.name
        );
        serverPpnIDR += Math.round(tax.ppnIDR || 0);
        serverPb1IDR += Math.round(tax.pb1IDR || 0);
      }

      pricedItems.push({
        product: {
          id: catalogItem.id,
          sku: catalogItem.sku,
          name: catalogItem.name,
          price: unitPrice,
          category: (catalogItem.category || 'produce') as Order['items'][number]['product']['category'],
          categoryLabel: catalogItem.category || 'Groceries',
          unit: unitLabel,
          origin: 'Indonesia',
          rating: 5,
          reviewCount: 0,
          stock: 0,
          description: '',
          image: catalogItem.image || '',
          fallbackGradient: 'from-emerald-600 to-teal-700',
          isFresh: true,
          shelfLifeDays: 7,
        } as Order['items'][number]['product'],
        sku: catalogItem.sku,
        name: catalogItem.name,
        quantity: qty,
        unitPrice,
        price: unitPrice,
        lineTotal: lineSubtotal,
      } as unknown as Order['items'][number]);
    }

    const branchId =
      String(raw.storeId || raw.branchId || fallbackBranchId).trim() || fallbackBranchId;
    if (deps.validateBranchAndStock) {
      const check = deps.validateBranchAndStock(branchId, branchStockRequests);
      if (!check.ok) {
        return res.status(check.status || 400).json({
          success: false,
          code: check.code || 'BRANCH_OR_STOCK_VALIDATION_FAILED',
          error: check.error || 'Selected branch or item stock is unavailable.',
        });
      }
    }

    const serverTaxIDR = serverPpnIDR + serverPb1IDR;
    const isPickup =
      String(raw.deliveryMethod || raw.fulfillmentType || '').toLowerCase().includes('pickup');
    const serverDeliveryFeeIDR = isPickup ? 0 : serverSubtotalIDR >= 250000 ? 0 : 15000;
    const serverGrandTotalIDR = serverSubtotalIDR + serverTaxIDR + serverDeliveryFeeIDR;

    const orderId = `ORD-B2C-${crypto.randomUUID().replace(/-/g, '').slice(0, 10).toUpperCase()}`;
    const nowIso = new Date().toISOString();

    const safeAccount = sanitizeCustomerAccount(auth.account);
    const rawAddr =
      raw.deliveryAddress && typeof raw.deliveryAddress === 'object'
        ? (raw.deliveryAddress as Partial<SavedAddress>)
        : undefined;
    const sanitizedDeliveryAddress =
      !isPickup && rawAddr
        ? {
            label: String(rawAddr.label || 'Delivery Address').trim().slice(0, 60),
            recipient: String(rawAddr.recipient || raw.customerName || safeAccount.name).trim().slice(0, 100),
            phone: String(rawAddr.phone || raw.customerPhone || safeAccount.phone).trim().slice(0, 32),
            addressLine: String(rawAddr.addressLine || '').trim().slice(0, 250),
            city: String(rawAddr.city || 'Jakarta').trim().slice(0, 80),
            postalCode: rawAddr.postalCode ? String(rawAddr.postalCode).trim().slice(0, 20) : undefined,
          }
        : undefined;
    const sanitizedNotes =
      typeof (raw as { notes?: unknown }).notes === 'string'
        ? String((raw as { notes?: string }).notes).trim().slice(0, 500)
        : undefined;

    const order: Order = {
      id: orderId,
      createdAt: nowIso,
      userId: safeAccount.id,
      customerEmail: safeAccount.email,
      customerName: String(raw.customerName || safeAccount.name).trim().slice(0, 100),
      customerPhone: String(raw.customerPhone || safeAccount.phone).trim().slice(0, 32),
      deliveryMethod: isPickup ? 'pickup' : raw.deliveryMethod === 'scheduled' ? 'scheduled' : 'instant',
      ...(sanitizedDeliveryAddress ? { deliveryAddress: sanitizedDeliveryAddress } : {}),
      ...(sanitizedNotes ? { notes: sanitizedNotes } : {}),
      items: pricedItems,
      subtotal: serverSubtotalIDR,
      deliveryFee: serverDeliveryFeeIDR,
      discount: 0,
      total: serverGrandTotalIDR,
      paymentMethod: raw.paymentMethod === 'bank_transfer' || raw.paymentMethod === 'card' ? raw.paymentMethod : 'qris',
      // Strictly server-controlled initial state — customers can never self-mark paid/delivered
      paymentStatus: 'unpaid',
      status: 'placed',
      timeline: [
        {
          status: 'placed',
          label: 'Order Placed',
          description: 'Customer order received and queued for branch confirmation.',
          timestamp: nowIso,
          completed: true,
        },
      ],
    };
    (order as unknown as { storeId: string; tax: number; ppnIDR: number; pb1IDR: number }).storeId = branchId;
    (order as unknown as { tax: number }).tax = serverTaxIDR;
    (order as unknown as { ppnIDR: number }).ppnIDR = serverPpnIDR;
    (order as unknown as { pb1IDR: number }).pb1IDR = serverPb1IDR;

    const orders = deps.getOrders();
    orders.unshift(order);
    await persistUpdate();

    return res.status(201).json({
      success: true,
      order,
      branchId,
      serverPricing: {
        subtotalIDR: serverSubtotalIDR,
        ppnIDR: serverPpnIDR,
        pb1IDR: serverPb1IDR,
        taxIDR: serverTaxIDR,
        deliveryFeeIDR: serverDeliveryFeeIDR,
        grandTotalIDR: serverGrandTotalIDR,
      },
    });
  });

  // 6. PATCH /api/customer/orders/:orderId/status (Strict customer-only state machine)
  router.patch('/orders/:orderId/status', async (req: Request, res: Response) => {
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
    const safeAccount = sanitizeCustomerAccount(auth.account);
    if (!isOrderOwnedByCustomer(target, safeAccount)) {
      return res.status(403).json({
        success: false,
        code: 'CUSTOMER_ORDER_FORBIDDEN',
        error: 'Akses ditolak: Anda hanya dapat memperbarui pesanan milik Anda sendiri.',
      });
    }

    const requestedStatusRaw = String((req.body as { status?: string })?.status || '').trim();
    const requestedUpper = requestedStatusRaw.toUpperCase();
    const currentUpper = String(target.status || '').toUpperCase();

    // Customers may ONLY cancel their own order while it is still PENDING / PLACED.
    // Staff/payment webhook actions (PAID, PACKING, IN_TRANSIT, DELIVERED, etc.) are strictly forbidden.
    const isValidCustomerCancel =
      (requestedUpper === 'CANCELLED' || requestedUpper === 'CANCELED') &&
      (currentUpper === 'PLACED' || currentUpper === 'PENDING');

    if (!isValidCustomerCancel) {
      return res.status(403).json({
        success: false,
        code: 'CUSTOMER_STATUS_TRANSITION_FORBIDDEN',
        error: `Customers cannot transition order '${orderId}' from '${target.status}' to '${requestedStatusRaw || 'UNKNOWN'}'. Only cancellation from 'placed'/'pending' is permitted.`,
      });
    }

    const nowIso = new Date().toISOString();
    target.status = 'cancelled' as Order['status'];
    target.timeline = [
      ...(Array.isArray(target.timeline) ? target.timeline : []),
      {
        status: 'cancelled' as Order['status'],
        label: 'Cancelled by Customer',
        description: 'Order cancelled by customer prior to store fulfillment.',
        timestamp: nowIso,
        completed: true,
      },
    ];
    await persistUpdate();
    return res.json({ success: true, order: target });
  });

  // 7. PUT /api/customer/addresses
  router.put('/addresses', async (req: Request, res: Response) => {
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
    if (savedAddresses.length > 10) {
      return res.status(400).json({
        success: false,
        code: 'TOO_MANY_ADDRESSES',
        error: 'Maksimal 10 alamat pengiriman tersimpan per akun pelanggan.',
      });
    }
    auth.account.savedAddresses = savedAddresses.map((addr, idx) => ({
      id: String(addr?.id || `addr-${crypto.randomUUID().slice(0, 8)}`).trim().slice(0, 64),
      label: String(addr?.label || `Address ${idx + 1}`).trim().slice(0, 60),
      recipient: String(addr?.recipient || auth.account.name).trim().slice(0, 100),
      phone: String(addr?.phone || auth.account.phone).trim().slice(0, 32),
      addressLine: String(addr?.addressLine || '').trim().slice(0, 250),
      city: String(addr?.city || 'Jakarta').trim().slice(0, 80),
      postalCode: String(addr?.postalCode || '10220').trim().slice(0, 20),
      isDefault: Boolean(addr?.isDefault),
    }));
    await persistUpdate();
    return res.json({
      success: true,
      savedAddresses: auth.account.savedAddresses,
    });
  });

  return router;
}
