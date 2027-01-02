import type {
  StoreOperationalStatus,
  StoreOutletSchedule,
  OutletType,
  WarehouseZone,
  StoreInventoryStock,
  InventoryItem,
  PurchaseRequest,
  PurchaseOrder,
  GoodsReceiptRecord,
  VendorBill,
  SupplierMasterRecord,
  ChartOfAccount,
  GeneralLedgerEntry,
  ProfitAndLossReport,
  BalanceSheetReport,
  CashFlowStatementReport,
  TrialBalanceReport,
  OmzetAnalyticsReport,
  TransactionAuditRecord,
  QRISGenerateResponse,
  CartItem,
  InventoryBatch,
  FEFOAllocationResult,
  WasteRecord,
  PickerOrder,
  PickerOrderItem,
  WeightToleranceConfig,
  NaturalShrinkageAdjustment,
  SubstitutionPromptRecord,
  StaffShiftSession,
  UserRole,
  DivisionRoleCode,
  ModulePermissionsMap,
  SystemUserAccount,
  SecurityAuditTrailRecord,
  ClimateAdaptiveThresholdConfig,
  SupportedCurrency,
  AdminAuthResponse,
  POSProductItem,
  POSTransactionRequest,
  POSTransactionReceipt,
  CoaMappingConfig,
  PosCheckoutConfig,
  BulkInventoryImportRow,
  InventoryImportDraft,
  InventoryImportDraftRow,
  StockOpnameSession,
  StockTransferRecord,
  ApprovalTierRule,
  ApprovalRequest,
  SuratJalanDocument,
  DeliveryOrderDocument,
  ShipmentQuotaTracking,
  QCInspectionRecord,
  GroceryMetricsReport,
  ColdChainLogEntry,
  BatchRecallTraceResult,
  CustomerRecallNotification,
  POSHardwarePeripheralStatus,
  ThermalPrintReceiptPayload,
  POSReturnRecord,
  PromotionRule,
  MemberLoyaltyTier,
  AppliedPromotionSummary,
  AutoReplenishmentItemPlan,
  AutoReplenishmentConsolidatedPlan,
  EnterpriseSettingsConfig,
  ErpConfigurationSettings,
  LandedCostRecord,
  WarehouseBinLocation,
  WarehouseMultiStepRoute,
  AnalyticDepartment,
  ProductMarginRecord,
  EnterpriseQuotation,
  VendorCreditNote,
  DynamicMarkdownConfig,
  BatchMarkdownCandidate,
  WasteDisposition,
  B2BCustomer,
  WholesaleProduct,
  PWPRule,
  GiroPaymentRecord,
  B2BWholesaleOrder,
  B2BCartItem,
  RemovalStrategyConfig,
  CustomerRmaRecord,
  VendorRtvDebitNote,
  BlindOpnameSheet,
  PosRegisterShiftSession,
  PosShiftDenominationCount,
  PosRegisterDevice,
  StockLedgerEntry,
  SkuTaxRule,
  IndonesianTaxCategory,
  CoretaxExportRow,
  RmaDisposition,
  RmaRefundMethod,
  RmaSourceChannel,
  EnterpriseNotification,
  BranchMonitorResponse,
  OperatorBranchAssignment,
  ConfirmArrivalResponse,
  CommunicationGatewayConfig,
  TrialGovernanceConfig,
  TrialGovernanceStatusSnapshot,
  ImportExportDiagnosticReport,
  CommunicationDispatchLog,
  SendDocumentDispatchPayload,
  SendDocumentDispatchResponse,
  WarehouseRackConfig,
  WarehouseRackStorageZone,
  RackRotationPolicy,
  RemovalStrategyType,
  SkuCsvImportPayload,
  SkuCsvImportResult,
  RackStocktakeCommitPayload,
  RackStocktakeCommitResponse,
  RackStocktakePendingSubmission,
  PutawaySuggestionResponse,
  CrossDockRequest,
  CrossDockResponse,
  RepackBundleRequest,
  RepackBundleResponse,
  ComplianceRecallTraceResponse,
  ConsignmentLedgerEntry,
  SafeDropRecord,
  CrmAccount,
  CrmAccountType,
  CrmDeal,
  CrmDealStage,
  CrmActivity,
  CrmOverviewResponse,
  CrmLoyaltyTier,
  CrmRfmSegment,
  VendorScorecardResponse,
  AuditTrailOverviewResponse,
  DemandForecastHorizon,
  DemandSeasonalityProfile,
  DemandForecastResponse,
  PosValidatePromoResponse,
  EpodRecord,
  EpodReturnLine,
  RackHalalZone,
  KanvasLedgerResponse,
  KanvasRouteRecord,
  WarungKasbonAccount,
  PphWithholdingRecord,
  PphWithholdingType,
  ReturnableContainerRecord,
  ReturnableDirection,
  SupplierDebitNote,
  SupplierDebitNoteCategory,
  SettlementBatchRecord,
  SettlementReconcileResponse,
  LastPurchasePriceResponse,
  BankMutationRowInput,
  BankMutationCsvReconcileResponse,
  ExecutiveFinancialHealthSummary,
  StandingOrderRecord,
  StandingOrderType,
  StandingOrderItem,
  CustomerClaimRecord,
  CustomerClaimIssueCategory,
  StorefrontProductTrustMeta,
  WholesaleVolumeTier,
  FraudEventType,
  FraudTelemetryEvent,
  FraudRadarAlert,
  FraudRadarResponse,
  ItemInboundTraceabilityResponse,
  PoBillingPreviewResponse,
  CompanyProfile,
  CompanyPublicBranding,
  VendorBillPoPrefillResponse,
  ConsumableIssuanceRecord,
  SystemSettingsSnapshot,
  CustomerAccount,
  Order,
  OrderStatus,
  SavedAddress,
} from '../types/index.ts';
import type { PromotionEvaluationResult } from '../utils/promotionEngine.ts';
import { MOCK_VENDOR_CREDIT_NOTES, DEFAULT_MARKDOWN_CONFIG } from '../utils/groceryEngine.ts';
import {
  cacheMasterSnapshot,
  executeHybridMutation,
  readMasterSnapshot,
  registerSyncTransports,
  type SyncBatchResponse,
  type SyncDbMode,
  type SyncOutboxItem,
} from '../lib/syncManager';

export function isAbortError(err: unknown): boolean {
  if (!err || typeof err !== 'object') return false;
  const name = (err as { name?: unknown }).name;
  return name === 'AbortError';
}

function isRetryableNetworkError(err: unknown): boolean {
  if (isAbortError(err)) return false;
  if (err instanceof TypeError) return true;
  const name = typeof err === 'object' && err !== null ? String((err as { name?: unknown }).name || '') : '';
  if (name === 'TypeError') return true;
  const message =
    typeof err === 'object' && err !== null && 'message' in err
      ? String((err as { message?: unknown }).message || '')
      : String(err || '');
  return /failed to fetch|networkerror|load failed|fetch failed|econnreset|network request failed/i.test(message);
}

const sleep = (ms: number, signal?: AbortSignal | null) =>
  new Promise<void>((resolve, reject) => {
    if (signal?.aborted) {
      reject(new DOMException('The operation was aborted.', 'AbortError'));
      return;
    }
    const timer = setTimeout(() => {
      signal?.removeEventListener('abort', onAbort);
      resolve();
    }, ms);
    const onAbort = () => {
      clearTimeout(timer);
      reject(new DOMException('The operation was aborted.', 'AbortError'));
    };
    signal?.addEventListener('abort', onAbort, { once: true });
  });

let activeOperatorContext: {
  userRole: string;
  roleCode?: string;
  storeId: string;
  userId: string;
  userName?: string;
  authToken?: string;
} | null = null;

function clearLegacyBrowserAuthStorage(): void {
  if (typeof window === 'undefined') return;
  try {
    localStorage.removeItem('grocemart_auth_token');
    localStorage.removeItem('grocemart_admin_session');
  } catch {}
}

export function setApiOperatorContext(
  session: (Pick<StaffShiftSession, 'userRole' | 'storeId' | 'userId'> & {
    userName?: string;
    roleCode?: string;
    branchId?: string;
    authToken?: string;
  }) | null
) {
  clearLegacyBrowserAuthStorage();
  if (!session) {
    activeOperatorContext = null;
    return;
  }
  const isSameUserAsActive = Boolean(
    activeOperatorContext?.userId &&
      session.userId &&
      activeOperatorContext.userId === session.userId
  );
  const existingToken =
    session.authToken ||
    (isSameUserAsActive ? activeOperatorContext?.authToken : undefined);
  const resolvedStoreId = session.branchId || session.storeId;
  activeOperatorContext = {
    userRole: session.userRole,
    roleCode: session.roleCode,
    storeId: resolvedStoreId,
    userId: session.userId,
    userName: session.userName || (isSameUserAsActive ? activeOperatorContext?.userName : undefined),
    authToken: existingToken,
  };
}

export function getApiOperatorContext(): {
  userRole: string;
  roleCode?: string;
  storeId: string;
  userId: string;
  userName?: string;
  authToken?: string;
} | null {
  return activeOperatorContext;
}

export interface ApiRequestError extends Error {
  status?: number;
  code?: string;
  isTimeout?: boolean;
  isTransientServerError?: boolean;
}

function createApiError(
  message: string,
  meta?: {
    status?: number;
    code?: string;
    isTimeout?: boolean;
    isTransientServerError?: boolean;
  }
): ApiRequestError {
  const err = new Error(message) as ApiRequestError;
  if (meta?.status !== undefined) err.status = meta.status;
  if (meta?.code !== undefined) err.code = meta.code;
  if (meta?.isTimeout !== undefined) err.isTimeout = meta.isTimeout;
  if (meta?.isTransientServerError !== undefined) err.isTransientServerError = meta.isTransientServerError;
  return err;
}

async function fetchApi(
  input: RequestInfo | URL,
  init?: RequestInit,
  extraOptions?: { timeoutMs?: number; retryDelays?: number[] }
): Promise<Response> {
  const method = (init?.method || 'GET').toUpperCase();
  const isIdempotentMethod = method === 'GET' || method === 'HEAD';
  // Only idempotent reads retry by default on transient 502/503/504; mutating POST/PUT/PATCH/DELETE fail fast
  // unless explicitly opted in (e.g. non-transactional /api/auth/login cold-start retry).
  const retryDelays = extraOptions?.retryDelays ?? (isIdempotentMethod ? [350, 900] : []);
  const REQUEST_TIMEOUT_MS = extraOptions?.timeoutMs ?? 20_000;
  let lastError: unknown = null;

  const reqUrl = typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url;
  const isPublicAuthEndpoint =
    reqUrl.includes('/auth/login') ||
    reqUrl.includes('/auth/session') ||
    reqUrl.includes('/auth/demo-accounts');

  const headers = new Headers(init?.headers || {});
  if (!headers.has('x-requested-with')) {
    headers.set('x-requested-with', 'XMLHttpRequest');
  }

  const opCtx = isPublicAuthEndpoint ? null : getApiOperatorContext();
  const sentAuthToken = opCtx?.authToken || '';
  if (opCtx) {
    const branchScope = opCtx.storeId || 'ALL';
    if (!headers.has('x-operator-role')) headers.set('x-operator-role', opCtx.userRole);
    if (!headers.has('x-operator-branch')) headers.set('x-operator-branch', branchScope);
    if (!headers.has('x-branch-id')) headers.set('x-branch-id', branchScope);
    if (opCtx.roleCode && !headers.has('x-role-code')) headers.set('x-role-code', opCtx.roleCode);
    if (opCtx.userId) {
      if (!headers.has('x-operator-id')) headers.set('x-operator-id', opCtx.userId);
      if (!headers.has('x-user-id')) headers.set('x-user-id', opCtx.userId);
    }
    if (opCtx.authToken) {
      if (!headers.has('authorization')) {
        headers.set('authorization', `Bearer ${opCtx.authToken}`);
      }
      if (!headers.has('x-session-token')) {
        headers.set('x-session-token', opCtx.authToken);
      }
    }
  }
  const callerSignal = init?.signal;
  const baseInit: RequestInit = {
    credentials: init?.credentials ?? 'include',
    cache: init?.cache ?? 'no-store',
    ...init,
    headers,
  };

  for (let attempt = 0; attempt <= retryDelays.length; attempt++) {
    if (callerSignal?.aborted) {
      throw new DOMException('The operation was aborted.', 'AbortError');
    }

    const timeoutController = new AbortController();
    let timedOut = false;
    const onCallerAbort = () => timeoutController.abort();
    if (callerSignal) {
      callerSignal.addEventListener('abort', onCallerAbort, { once: true });
    }
    const timeoutId = setTimeout(() => {
      timedOut = true;
      timeoutController.abort();
    }, REQUEST_TIMEOUT_MS);

    try {
      const res = await fetch(input, { ...baseInit, signal: timeoutController.signal });
      clearTimeout(timeoutId);
      if (callerSignal) {
        callerSignal.removeEventListener('abort', onCallerAbort);
      }

      const contentType = (res.headers.get('content-type') || '').toLowerCase();
      const isGatewayRetryable = res.status === 502 || res.status === 503 || res.status === 504;
      const isJsonContentType = contentType.includes('application/json') || contentType.includes('+json');

      if (!isJsonContentType) {
        const bodyText = await res.clone().text().catch(() => '');
        const trimmed = bodyText.trim();
        const looksLikeHtml = contentType.includes('text/html') || trimmed.startsWith('<');
        const isAuthDenyStatus = res.status === 401 || res.status === 403;

        if ((isGatewayRetryable || (looksLikeHtml && !isAuthDenyStatus)) && attempt < retryDelays.length) {
          await sleep(retryDelays[attempt], callerSignal);
          continue;
        }

        if (isGatewayRetryable) {
          throw createApiError(
            `Server sedang sibuk / cold start (HTTP ${res.status}). Silakan coba lagi beberapa saat.`,
            { status: res.status, code: 'SERVER_GATEWAY_BUSY', isTransientServerError: true }
          );
        }

        if (looksLikeHtml) {
          if (isAuthDenyStatus) {
            return res;
          }
          const isWarmup = trimmed.includes('Starting Server');
          throw createApiError(
            isWarmup
              ? 'Backend server is still starting up. Please refresh in a moment.'
              : `Backend API returned HTML instead of JSON (HTTP ${res.status}).`,
            { status: res.status, code: isWarmup ? 'SERVER_WARMING_UP' : 'INVALID_API_RESPONSE', isTransientServerError: isWarmup }
          );
        }
      } else if (isGatewayRetryable && attempt < retryDelays.length) {
        await sleep(retryDelays[attempt], callerSignal);
        continue;
      }

      if (res.status === 401 && typeof window !== 'undefined') {
        const isAuthFlowUrl =
          reqUrl.includes('/auth/login') ||
          reqUrl.includes('/auth/session') ||
          reqUrl.includes('/auth/logout');
        const currentTokenNow = activeOperatorContext?.authToken || '';
        const isCurrentActiveSession = Boolean(activeOperatorContext) && sentAuthToken === currentTokenNow;
        if (!isAuthFlowUrl && isCurrentActiveSession) {
          try {
            const errBody = await res.clone().json().catch(() => null);
            if (
              errBody?.code === 'SESSION_REVOKED_OR_EXPIRED' ||
              errBody?.code === 'UNAUTHENTICATED' ||
              errBody?.code === 'INVALID_SESSION_TOKEN'
            ) {
              window.dispatchEvent(
                new CustomEvent('grocemart-session-revoked', {
                  detail: {
                    code: errBody.code,
                    message:
                      errBody.error ||
                      'Your session was revoked or expired. Please sign in again.',
                  },
                })
              );
            }
          } catch {}
        }
      }

      return res;
    } catch (err) {
      clearTimeout(timeoutId);
      if (callerSignal) {
        callerSignal.removeEventListener('abort', onCallerAbort);
      }

      if (timedOut) {
        const timeoutSeconds = Math.max(1, Math.round(REQUEST_TIMEOUT_MS / 1000));
        const timeoutErr = createApiError(
          `Permintaan melebihi batas waktu (${timeoutSeconds} detik). Server sedang sibuk — silakan coba lagi.`,
          { code: 'REQUEST_TIMEOUT', isTimeout: true, isTransientServerError: true }
        );
        lastError = timeoutErr;
        if (attempt < retryDelays.length) {
          await sleep(retryDelays[attempt], callerSignal);
          continue;
        }
        throw timeoutErr;
      }

      lastError = err;
      if (callerSignal?.aborted || isAbortError(err)) {
        throw err;
      }
      if (attempt < retryDelays.length && isRetryableNetworkError(err)) {
        await sleep(retryDelays[attempt], callerSignal);
        continue;
      }
      if (isRetryableNetworkError(err)) {
        throw createApiError(
          'Tidak dapat terhubung ke server. Periksa koneksi jaringan atau coba lagi beberapa saat.',
          { code: 'NETWORK_ERROR', isTransientServerError: true }
        );
      }
      throw err;
    }
  }

  throw lastError instanceof Error ? lastError : new Error('Backend API request failed');
}

async function parseJsonOrThrow<T>(res: Response, fallbackMessage?: string): Promise<T> {
  const data = await res.json().catch(() => null);
  if (!res.ok) {
    const msg =
      (data && typeof data === 'object' && ((data as any).error || (data as any).message)) ||
      fallbackMessage ||
      `Request failed (HTTP ${res.status})`;
    const code =
      data && typeof data === 'object' && typeof (data as any).code === 'string'
        ? (data as any).code
        : undefined;
    throw createApiError(String(msg), {
      status: res.status,
      code,
      isTransientServerError: res.status === 502 || res.status === 503 || res.status === 504,
    });
  }
  return data as T;
}

async function parseArrayOrEmpty<T>(res: Response): Promise<T[]> {
  if (!res.ok) return [];
  const data = await res.json().catch(() => []);
  return Array.isArray(data) ? (data as T[]) : [];
}

export const apiClient = {
  // -------------------------------------------------------------
  // QRIS Payment APIs
  // -------------------------------------------------------------
  async generateQRIS(
    orderId: string,
    amount: number,
    customerName: string,
    customerEmail: string,
    storeId?: string
  ): Promise<QRISGenerateResponse> {
    const res = await fetchApi('/api/qris/generate', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ orderId, amount, customerName, customerEmail, ...(storeId ? { storeId } : {}) }),
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.error || 'Failed to generate QRIS payment code');
    }
    return res.json();
  },

  async getQRISStatus(orderId: string): Promise<{ orderId: string; status: 'unpaid' | 'paid' | 'expired'; amount: number }> {
    const res = await fetchApi(`/api/qris/status/${encodeURIComponent(orderId)}`);
    return parseJsonOrThrow(res, 'Failed to fetch QRIS payment status');
  },

  async simulateQRISPayment(payload: {
    orderId: string;
    amount: number;
    channel?: string;
    customerName: string;
    customerEmail: string;
    storeId?: string;
    discount?: number;
    deliveryFee?: number;
    items?: CartItem[];
  }): Promise<{ success: boolean; message: string; auditRecordId: string; journalEntryIds: string[] }> {
    const res = await fetchApi('/api/qris/simulate-pay', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.error || 'Payment simulation failed');
    }
    return res.json();
  },

  // -------------------------------------------------------------
  // Store Operations & Outlets APIs
  // -------------------------------------------------------------
  async getStoreStatus(): Promise<StoreOperationalStatus> {
    const res = await fetchApi('/api/admin/store-status');
    return parseJsonOrThrow(res, 'Failed to fetch store operational status');
  },

  async updateStoreStatus(update: Partial<StoreOperationalStatus> & { forceOverride?: boolean }): Promise<{
    success: boolean;
    storeStatus?: StoreOperationalStatus;
    warning?: string;
    requiresConfirmation?: boolean;
    activeOrdersCount?: number;
    activeOrders?: any[];
    message?: string;
  }> {
    const res = await fetchApi('/api/admin/store-status', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(update),
    });
    return res.json();
  },

  async getStoreOutlets(): Promise<StoreOutletSchedule[]> {
    const branchId = getApiOperatorContext()?.storeId || 'ALL';
    try {
      const res = await fetchApi('/api/admin/store-outlets');
      const data = await parseArrayOrEmpty<StoreOutletSchedule>(res);
      if (data.length > 0) {
        void cacheMasterSnapshot(branchId, 'outlets', data);
      }
      return data;
    } catch (err) {
      const cached = await readMasterSnapshot<StoreOutletSchedule[]>(branchId, 'outlets');
      if (cached) return cached;
      throw err;
    }
  },

  async updateStoreOutlet(storeId: string, update: Partial<StoreOutletSchedule> & { forceOverride?: boolean }): Promise<{
    success: boolean;
    outlet?: StoreOutletSchedule;
    warning?: string;
    requiresConfirmation?: boolean;
    activeOrdersCount?: number;
    activeOrders?: any[];
    message?: string;
    storeName?: string;
  }> {
    const res = await fetchApi(`/api/admin/store-outlets/${encodeURIComponent(storeId)}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(update),
    });
    return res.json();
  },

  async checkStoreOpen(storeId: string): Promise<{
    isOpen: boolean;
    storeName: string;
    isEmergencyClosed?: boolean;
    reason?: string;
    message: string;
    resumeTime?: string;
    hours?: string;
  }> {
    const res = await fetchApi(`/api/store/check-open/${encodeURIComponent(storeId)}`);
    return res.json();
  },

  // -------------------------------------------------------------
  // Multi-Warehouse & Inventory Matrix APIs
  // -------------------------------------------------------------
  async getInventory(): Promise<{
    items: InventoryItem[];
    metrics: {
      totalStockCount: number;
      totalValuationWAC: number;
      lowStockCount: number;
      totalSkus: number;
    };
  }> {
    const branchId = getApiOperatorContext()?.storeId || 'ALL';
    try {
      const res = await fetchApi('/api/admin/inventory');
      const data = await parseJsonOrThrow<{
        items: InventoryItem[];
        metrics: {
          totalStockCount: number;
          totalValuationWAC: number;
          lowStockCount: number;
          totalSkus: number;
        };
      }>(res, 'Failed to fetch inventory');
      void cacheMasterSnapshot(branchId, 'products', data);
      return data;
    } catch (err) {
      const cached = await readMasterSnapshot<{
        items: InventoryItem[];
        metrics: {
          totalStockCount: number;
          totalValuationWAC: number;
          lowStockCount: number;
          totalSkus: number;
        };
      }>(branchId, 'products');
      if (cached) return cached;
      throw err;
    }
  },

  async getInventoryMatrix(): Promise<{
    warehouseZones: WarehouseZone[];
    storeInventoryTiers: StoreInventoryStock[];
    outlets: StoreOutletSchedule[];
  }> {
    const res = await fetchApi('/api/admin/inventory/matrix');
    return parseJsonOrThrow(res, 'Failed to fetch inventory matrix');
  },

  async updateStockTier(id: string, update: Partial<StoreInventoryStock>): Promise<{ success: boolean; stockTier: StoreInventoryStock }> {
    const res = await fetchApi(`/api/admin/inventory/stock-tier/${encodeURIComponent(id)}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(update),
    });
    return parseJsonOrThrow(res, 'Failed to update stock tier');
  },

  async updateThreshold(sku: string, minimumThreshold: number, reorderQuantity?: number): Promise<{ success: boolean; item: InventoryItem }> {
    const res = await fetchApi('/api/admin/inventory/threshold', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ sku, minimumThreshold, reorderQuantity }),
    });
    return parseJsonOrThrow(res, 'Failed to update stock threshold');
  },

  async adjustStock(sku: string, adjustmentQty: number, reason: string, storeId?: string): Promise<{ success: boolean; item: InventoryItem; gleId: string }> {
    const res = await fetchApi('/api/admin/inventory/adjust', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ sku, adjustmentQty, reason, storeId }),
    });
    return parseJsonOrThrow(res, 'Failed to adjust stock');
  },

  async getRemovalStrategies(): Promise<RemovalStrategyConfig> {
    const res = await fetchApi('/api/admin/inventory/removal-strategies');
    if (!res.ok) {
      return {
        categoryStrategies: {
          produce: 'FEFO',
          dairy_eggs: 'FEFO',
          meat_seafood: 'FEFO',
          bakery: 'FEFO',
          pantry_coffee: 'FIFO',
        },
        skuOverrides: {},
        updatedAt: new Date().toISOString(),
      };
    }
    return res.json();
  },

  async updateRemovalStrategies(payload: Partial<RemovalStrategyConfig>): Promise<{
    success: boolean;
    config: RemovalStrategyConfig;
    message: string;
  }> {
    const res = await fetchApi('/api/admin/inventory/removal-strategies', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.error || 'Failed to update removal strategies');
    }
    return res.json();
  },

  // -------------------------------------------------------------
  // Procurement & Partial Goods Receipt APIs
  // -------------------------------------------------------------
  async getPurchaseRequests(): Promise<PurchaseRequest[]> {
    const res = await fetchApi('/api/admin/procurement/requests');
    return parseJsonOrThrow<PurchaseRequest[]>(res, 'Failed to load purchase requests');
  },

  async createPurchaseRequest(payload: {
    sku: string;
    suggestedQuantity: number;
    reason?: string;
    priority?: string;
    requestedBy?: string;
    storeId?: string;
  }): Promise<{ success: boolean; purchaseRequest: PurchaseRequest }> {
    const res = await fetchApi('/api/admin/procurement/requests', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    return parseJsonOrThrow(res, 'Failed to create purchase request');
  },

  async approvePurchaseRequest(id: string): Promise<{ success: boolean; purchaseRequest: PurchaseRequest; purchaseOrder: PurchaseOrder }> {
    const res = await fetchApi(`/api/admin/procurement/requests/${encodeURIComponent(id)}/approve`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({}),
    });
    const data = await res.json();
    if (!res.ok) {
      throw new Error(data.message || data.error || 'Failed to approve Purchase Request');
    }
    return data;
  },

  async approvePurchaseOrder(
    id: string,
    payload?: { comments?: string; reason?: string }
  ): Promise<{
    success: boolean;
    alreadyApproved?: boolean;
    purchaseOrder: PurchaseOrder;
    syncedApprovalIds?: string[];
    message?: string;
  }> {
    const res = await fetchApi(`/api/admin/procurement/purchase-orders/${encodeURIComponent(id)}/approve`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload || {}),
    });
    const data = await res.json();
    if (!res.ok) {
      throw new Error(data.message || data.error || 'Failed to approve Purchase Order');
    }
    return data;
  },

  async getPurchaseOrders(): Promise<PurchaseOrder[]> {
    const res = await fetchApi('/api/admin/procurement/orders');
    return parseJsonOrThrow<PurchaseOrder[]>(res, 'Failed to load purchase orders');
  },

  async updatePurchaseOrderStatus(
    id: string,
    status: 'Completed' | 'Cancelled' | 'Partially Received' | 'Sent',
    closureNotes?: string
  ): Promise<{
    success: boolean;
    purchaseOrder?: PurchaseOrder;
    error?: string;
    message?: string;
  }> {
    const res = await fetchApi(`/api/admin/procurement/orders/${encodeURIComponent(id)}/status`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ status, closureNotes }),
    });
    const data = await res.json();
    if (!res.ok) {
      throw new Error(data.message || data.error || 'Failed to update Purchase Order status');
    }
    return data;
  },

  async getGoodsReceipts(): Promise<GoodsReceiptRecord[]> {
    const res = await fetchApi('/api/admin/procurement/gr');
    return parseJsonOrThrow<GoodsReceiptRecord[]>(res, 'Failed to load goods receipts');
  },

  async receivePartialGoods(payload: {
    poId: string;
    deliveryNoteNumber: string;
    receivedBy: string;
    receiverNotes?: string;
    warehouseZoneId?: string;
    items: {
      sku: string;
      quantityReceived: number;
      receivedUnit?: 'BASE' | 'PACK';
      bonusQty?: number;
      batchNumber?: string;
      expiryDate?: string;
      qualityCondition?: string;
      tempCheckCelsius?: number;
    }[];
    landedCostAllocation?: {
      freightCostIDR?: number;
      insuranceCostIDR?: number;
      customsDutyIDR?: number;
      coldChainLogisticsIDR?: number;
      allocationMethod?: 'BY_QUANTITY' | 'BY_VALUE';
    };
    unloadingLaborFeeIDR?: number;
    unloadingFeePayerCoa?: '1011' | '1010' | '2010';
    capitalizedToLandedCost?: boolean;
    idempotencyKey?: string;
  }): Promise<{
    success: boolean;
    deduplicated?: boolean;
    goodsReceipt: GoodsReceiptRecord;
    purchaseOrder: PurchaseOrder;
    isPartial: boolean;
    remainingBackorder: number;
    journalEntryIds: string[];
    landedCostSummary?: {
      id: string;
      totalLandedCostIDR: number;
      allocatedItems: Array<{
        sku: string;
        productName: string;
        quantity: number;
        baseUnitCost: number;
        allocatedCostIDR: number;
        newUnitCost: number;
        totalLineLandedCost: number;
      }>;
    };
    unloadingLaborSummary?: {
      unloadingLaborFeeIDR: number;
      capitalizedToLandedCost: boolean;
      payerCoa: string;
      glEntryIds: string[];
    };
  }> {
    const opCtx = getApiOperatorContext();
    return executeHybridMutation({
      entityType: 'GOODS_RECEIPT',
      payload: payload as unknown as Record<string, unknown>,
      branchId: payload.warehouseZoneId || opCtx?.storeId || 'ALL',
      userId: opCtx?.userId || payload.receivedBy || 'STAFF',
      summary: `GR ${payload.deliveryNoteNumber || payload.poId} (${payload.items.length} SKU)`,
      onlineExecute: async (clientMutationId) => {
        const headers: Record<string, string> = {
          'Content-Type': 'application/json',
          'X-Client-Mutation-Id': clientMutationId,
          'Idempotency-Key': payload.idempotencyKey || clientMutationId,
        };
        const res = await fetchApi('/api/admin/procurement/gr/receive-partial', {
          method: 'POST',
          headers,
          body: JSON.stringify({ ...payload, idempotencyKey: payload.idempotencyKey || clientMutationId }),
        });
        if (!res.ok) {
          const err = await res.json().catch(() => ({}));
          throw new Error(err.error || 'Failed to process Goods Receipt');
        }
        return res.json();
      },
      buildOptimisticResult: (clientMutationId) => ({
        success: true,
        goodsReceipt: {
          id: `GR-OFFLINE-${clientMutationId.slice(0, 8).toUpperCase()}`,
          poId: payload.poId,
          poNumber: payload.poId,
          deliveryNoteNumber: payload.deliveryNoteNumber,
          receivedBy: payload.receivedBy,
          receivedAt: new Date().toISOString(),
          items: payload.items.map((it) => ({
            sku: it.sku,
            name: it.sku,
            orderedQty: it.quantityReceived,
            receivedQty: it.quantityReceived,
            unitCost: 0,
            subtotal: 0,
            batchNumber: it.batchNumber,
            expiryDate: it.expiryDate,
          })),
          totalReceivedValue: 0,
          status: 'Completed',
        } as unknown as GoodsReceiptRecord,
        purchaseOrder: { id: payload.poId, status: 'Partially Received' } as unknown as PurchaseOrder,
        isPartial: false,
        remainingBackorder: 0,
        journalEntryIds: [],
      }),
    });
  },

  // -------------------------------------------------------------
  // Vendor Bills, 3-Way Matching & Accounts Payable (AP)
  // -------------------------------------------------------------
  async getVendorBills(storeId?: string, status?: string, currency?: string): Promise<VendorBill[]> {
    const params = new URLSearchParams();
    if (storeId && storeId !== 'CONSOLIDATED') params.append('storeId', storeId);
    if (status && status !== 'ALL') params.append('status', status);
    if (currency && currency !== 'ALL') params.append('currency', currency);

    const qs = params.toString() ? `?${params.toString()}` : '';
    const res = await fetchApi(`/api/admin/procurement/vendor-bills${qs}`);
    return parseJsonOrThrow<VendorBill[]>(res, 'Failed to load vendor bills');
  },

  async getPoBillingPreview(poId: string): Promise<PoBillingPreviewResponse> {
    const res = await fetchApi(`/api/admin/procurement/vendor-bills/preview/${encodeURIComponent(poId)}`);
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.error || 'Failed to load PO billing preview');
    }
    return res.json();
  },

  async getItemTraceability(sku: string): Promise<ItemInboundTraceabilityResponse> {
    const res = await fetchApi(`/api/admin/inventory/items/${encodeURIComponent(sku)}/traceability`);
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.error || 'Failed to load item inbound traceability');
    }
    return res.json();
  },

  async getVendorBillPoPrefill(poId: string): Promise<VendorBillPoPrefillResponse> {
    const res = await fetchApi(`/api/admin/procurement/vendor-bills/preview/${encodeURIComponent(poId)}`);
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.error || 'Failed to load PO billing prefill');
    }
    return res.json();
  },

  async createVendorBill(payload: {
    billNumber: string;
    poId: string;
    goodsReceiptId: string;
    linkedGrIds?: string[];
    supplierName?: string;
    supplierContact?: string;
    storeId?: string;
    storeName?: string;
    deliveryNoteNumber?: string;
    billDate?: string;
    dueDate?: string;
    paymentTerms?: string;
    currency?: string;
    exchangeRate?: number;
    items: {
      sku: string;
      productName?: string;
      billedQuantity: number;
      unitCost: number;
      notes?: string;
    }[];
    taxPercent?: number;
    pphPercent?: number;
    isNonCreditableVat?: boolean;
    notes?: string;
    autoApprove?: boolean;
    idempotencyKey?: string;
  }): Promise<{
    success: boolean;
    vendorBill: VendorBill;
    journalEntryIds?: string[];
    message?: string;
  }> {
    const idemKey =
      (payload.idempotencyKey && String(payload.idempotencyKey).trim()) ||
      (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
        ? `vb-${crypto.randomUUID()}`
        : `vb-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`);
    const res = await fetchApi('/api/admin/procurement/vendor-bills', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Idempotency-Key': idemKey,
      },
      body: JSON.stringify(payload),
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.error || 'Failed to create Vendor Bill');
    }
    return res.json();
  },

  async approveVendorBill(id: string, approverName?: string): Promise<{
    success: boolean;
    vendorBill: VendorBill;
    journalEntryIds?: string[];
    message?: string;
  }> {
    const res = await fetchApi(`/api/admin/procurement/vendor-bills/${encodeURIComponent(id)}/approve`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ approverName }),
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.error || 'Failed to approve Vendor Bill');
    }
    return res.json();
  },

  async payVendorBill(
    id: string,
    payload: {
      amountPaid: number;
      paymentMethod?: string;
      paymentReference?: string;
      notes?: string;
    }
  ): Promise<{
    success: boolean;
    vendorBill: VendorBill;
    journalEntryIds?: string[];
    message?: string;
  }> {
    const res = await fetchApi(`/api/admin/procurement/vendor-bills/${encodeURIComponent(id)}/pay`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.error || 'Failed to record payment');
    }
    return res.json();
  },

  async voidVendorBill(id: string, reason?: string): Promise<{
    success: boolean;
    vendorBill: VendorBill;
    message?: string;
  }> {
    const res = await fetchApi(`/api/admin/procurement/vendor-bills/${encodeURIComponent(id)}/void`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ reason }),
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.error || 'Failed to void Vendor Bill');
    }
    return res.json();
  },
  async getChartOfAccounts(): Promise<ChartOfAccount[]> {
    const res = await fetchApi('/api/admin/accounting/coa');
    return parseJsonOrThrow<ChartOfAccount[]>(res, 'Failed to load Chart of Accounts');
  },

  async getGeneralLedger(storeId?: string): Promise<GeneralLedgerEntry[]> {
    const url = storeId && storeId !== 'CONSOLIDATED'
      ? `/api/admin/accounting/general-ledger?storeId=${encodeURIComponent(storeId)}`
      : '/api/admin/accounting/general-ledger';
    const res = await fetchApi(url);
    return parseJsonOrThrow<GeneralLedgerEntry[]>(res, 'Failed to load General Ledger');
  },

  async getPnLReport(storeId?: string): Promise<ProfitAndLossReport> {
    const url = storeId && storeId !== 'CONSOLIDATED'
      ? `/api/admin/accounting/pnl?storeId=${encodeURIComponent(storeId)}`
      : '/api/admin/accounting/pnl';
    const res = await fetchApi(url);
    return parseJsonOrThrow<ProfitAndLossReport>(res, 'Failed to load P&L report');
  },

  async getBalanceSheet(storeId?: string): Promise<BalanceSheetReport> {
    const url = storeId && storeId !== 'CONSOLIDATED'
      ? `/api/admin/accounting/balance-sheet?storeId=${encodeURIComponent(storeId)}`
      : '/api/admin/accounting/balance-sheet';
    const res = await fetchApi(url);
    return parseJsonOrThrow<BalanceSheetReport>(res, 'Failed to load Balance Sheet');
  },

  async getCashFlow(storeId?: string): Promise<CashFlowStatementReport> {
    const url = storeId && storeId !== 'CONSOLIDATED'
      ? `/api/admin/accounting/cash-flow?storeId=${encodeURIComponent(storeId)}`
      : '/api/admin/accounting/cash-flow';
    const res = await fetchApi(url);
    return parseJsonOrThrow<CashFlowStatementReport>(res, 'Failed to load Cash Flow report');
  },

  async getOmzetAnalytics(): Promise<OmzetAnalyticsReport> {
    const res = await fetchApi('/api/admin/analytics/omzet');
    return parseJsonOrThrow<OmzetAnalyticsReport>(res, 'Failed to load revenue analytics');
  },

  async getAuditTrail(): Promise<TransactionAuditRecord[]> {
    const res = await fetchApi('/api/admin/accounting/audit-trail');
    return parseJsonOrThrow<TransactionAuditRecord[]>(res, 'Failed to load audit trail');
  },

  async reverseGeneralLedgerEntry(id: string, reason?: string): Promise<{
    success: boolean;
    message: string;
    originalVoucher: GeneralLedgerEntry;
    reversingVoucher: GeneralLedgerEntry;
  }> {
    const res = await fetchApi(`/api/admin/accounting/general-ledger/${encodeURIComponent(id)}/reverse`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ reason }),
    });
    const data = await res.json();
    if (!res.ok) {
      throw new Error(data.message || data.error || 'Failed to post reversing journal entry');
    }
    return data;
  },

  async testInventoryConcurrency(sku = 'SKU-PRD-001', concurrentRequests = 10, qtyPerRequest = 1): Promise<{
    success: boolean;
    sku: string;
    productName: string;
    initialStock: number;
    currentStock: number;
    totalAttempts: number;
    successfulAllocations: number;
    rejectedOversellAttempts: number;
    raceConditionDetected: boolean;
    negativeInventoryPrevented: boolean;
    trace: { attempt: number; success: boolean; stockRemaining: number; error?: string }[];
  }> {
    const res = await fetchApi('/api/admin/inventory/concurrency-test', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ sku, concurrentRequests, qtyPerRequest }),
    });
    return res.json();
  },

  async testQRISWebhook(payload: any): Promise<{
    success: boolean;
    message: string;
    isIdempotentReplay?: boolean;
    idempotencyKey?: string;
  }> {
    const res = await fetchApi('/api/qris/webhook', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    return res.json();
  },

  // -------------------------------------------------------------
  // FEFO (First Expired, First Out) Batch APIs
  // -------------------------------------------------------------
  async getInventoryBatches(
    storeId?: string,
    sku?: string,
    status?: string,
    signal?: AbortSignal
  ): Promise<InventoryBatch[]> {
    const params = new URLSearchParams();
    if (storeId && storeId !== 'ALL') params.append('storeId', storeId);
    if (sku) params.append('sku', sku);
    if (status && status !== 'ALL') params.append('status', status);
    const query = params.toString() ? `?${params.toString()}` : '';
    const res = await fetchApi(`/api/admin/inventory/batches${query}`, signal ? { signal } : undefined);
    return parseJsonOrThrow<InventoryBatch[]>(res, 'Failed to load inventory batches');
  },

  async allocateFEFO(sku: string, quantity: number, storeId?: string): Promise<{ success: boolean; result: FEFOAllocationResult }> {
    const res = await fetchApi('/api/inventory/fefo-allocate', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ sku, quantity, storeId }),
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.error || 'Failed to simulate FEFO allocation');
    }
    return res.json();
  },

  // -------------------------------------------------------------
  // Scrap & Waste Management (Shrinkage Accounting) APIs
  // -------------------------------------------------------------
  async getWasteRecords(storeId?: string, signal?: AbortSignal): Promise<{
    records: WasteRecord[];
    metrics: {
      totalShrinkageCost: number;
      pendingApprovalCount?: number;
      pendingApprovalValueIDR?: number;
      approvedCount?: number;
      count: number;
      byReason: { [reason: string]: number };
      byStore: { [store: string]: number };
    };
  }> {
    const url = storeId && storeId !== 'ALL' && storeId !== 'CONSOLIDATED'
      ? `/api/admin/waste?storeId=${encodeURIComponent(storeId)}`
      : '/api/admin/waste';
    const res = await fetchApi(url, signal ? { signal } : undefined);
    return parseJsonOrThrow(res, 'Failed to load waste records');
  },

  async logWaste(payload: {
    sku: string;
    storeId?: string;
    batchId?: string;
    quantityScrapped: number;
    reason?: string;
    standardReason?: string;
    reasonCode?: string;
    evidencePhotoUrl?: string;
    evidencePhotoName?: string;
    evidenceFileName?: string;
    evidenceMimeType?: string;
    actionTaken?: string;
    reportedBy?: string;
    notes?: string;
  }): Promise<{
    success: boolean;
    wasteRecord: WasteRecord;
    journalEntryIds: string[];
    message?: string;
    naturalMoistureShrinkage?: {
      tolerancePercent: number;
      actualShrinkagePercent: number;
      withinToleranceQty: number;
      excessQtyPendingApproval: number;
      approvalRequestId?: string;
    };
  }> {
    const opCtx = getApiOperatorContext();
    return executeHybridMutation({
      entityType: 'WASTE_LOG',
      payload: payload as unknown as Record<string, unknown>,
      branchId: (payload as any).storeId || opCtx?.storeId || 'ALL',
      userId: opCtx?.userId || payload.reportedBy || 'STAFF',
      summary: `Waste ${(payload as any).sku || (payload as any).batchId || ''} (${(payload as any).quantity || 0})`,
      onlineExecute: async (clientMutationId) => {
        const res = await fetchApi('/api/admin/waste', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'X-Client-Mutation-Id': clientMutationId,
          },
          body: JSON.stringify({ ...payload, client_mutation_id: clientMutationId }),
        });
        if (!res.ok) {
          const err = await res.json().catch(() => ({}));
          throw new Error(err.error || 'Failed to log waste');
        }
        return res.json();
      },
      buildOptimisticResult: (clientMutationId) => ({
        success: true,
        wasteRecord: {
          id: `WST-OFFLINE-${clientMutationId.slice(0, 8).toUpperCase()}`,
          storeId: (payload as any).storeId || opCtx?.storeId || 'store-jkt-senopati',
          sku: (payload as any).sku || '',
          productName: (payload as any).productName || (payload as any).sku || 'Queued Offline Item',
          quantity: Number((payload as any).quantity || 0),
          reason: (payload as any).reason || 'Spoilage',
          lossValueIDR: 0,
          reportedBy: payload.reportedBy || opCtx?.userName || 'Staff',
          loggedAt: new Date().toISOString(),
          approvalStatus: 'PENDING_APPROVAL',
          notes: payload.notes,
        } as unknown as WasteRecord,
        journalEntryIds: [],
        message: 'Queued offline — will auto-sync to Cloud SQL when online',
      }),
    });
  },

  // -------------------------------------------------------------
  // In-Store Picker & Packer App APIs
  // -------------------------------------------------------------
  async getPickerOrders(storeId?: string, pickerStatus?: string): Promise<PickerOrder[]> {
    const params = new URLSearchParams();
    if (storeId && storeId !== 'ALL') params.append('storeId', storeId);
    if (pickerStatus && pickerStatus !== 'ALL') params.append('pickerStatus', pickerStatus);
    const query = params.toString() ? `?${params.toString()}` : '';
    const res = await fetchApi(`/api/admin/picker/orders${query}`);
    return parseJsonOrThrow<PickerOrder[]>(res, 'Failed to load picker orders');
  },

  async pickOrderItem(orderId: string, itemId: string, barcode?: string): Promise<{ success: boolean; order: PickerOrder; item: PickerOrderItem }> {
    const res = await fetchApi(`/api/admin/picker/orders/${encodeURIComponent(orderId)}/items/${encodeURIComponent(itemId)}/pick`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ barcode }),
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.error || 'Failed to pick item');
    }
    return res.json();
  },

  async substituteOrderItem(orderId: string, itemId: string, payload: {
    replacementSku: string;
    reason?: string;
  }): Promise<{ success: boolean; order: PickerOrder; item: PickerOrderItem; notificationMessage: string }> {
    const res = await fetchApi(`/api/admin/picker/orders/${encodeURIComponent(orderId)}/items/${encodeURIComponent(itemId)}/substitute`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.error || 'Failed to substitute item');
    }
    return res.json();
  },

  async completePickerOrder(orderId: string): Promise<{ success: boolean; order: PickerOrder; message: string }> {
    const res = await fetchApi(`/api/admin/picker/orders/${encodeURIComponent(orderId)}/complete`, {
      method: 'POST',
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.error || 'Failed to complete picker order');
    }
    return res.json();
  },

  async createStorefrontOrder(payload: {
    orderId?: string;
    storeId?: string;
    fulfillmentType?: 'PICKUP_IN_STORE' | 'DELIVERY';
    deliveryMethod?: 'instant' | 'scheduled' | 'pickup';
    customerName: string;
    customerEmail: string;
    customerPhone: string;
    deliveryAddress?: string;
    crmAccountId?: string;
    voucherCode?: string;
    discount?: number;
    deliveryFee?: number;
    paymentStatus?: 'pending' | 'paid';
    notes?: string;
    items: Array<
      | CartItem
      | {
          sku: string;
          productId?: string;
          productName?: string;
          quantity: number;
          unitPrice?: number;
          unit?: string;
          isCatchWeight?: boolean;
          estimatedWeightGrams?: number;
        }
    >;
  }): Promise<{
    success: boolean;
    alreadyReserved?: boolean;
    orderId: string;
    fulfillmentType: 'PICKUP_IN_STORE' | 'DELIVERY';
    status: string;
    fulfillmentOrder: PickerOrder;
    reservations?: Array<{
      sku: string;
      reservedQty: number;
      newReservedStock: number;
      newAvailableStock: number;
      batchIds: string[];
    }>;
    message: string;
  }> {
    const res = await fetchApi('/api/storefront/orders', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error(data.error || 'Failed to place storefront order & reserve stock');
    }
    return data;
  },

  async cancelStorefrontOrder(
    orderId: string,
    reason?: string
  ): Promise<{
    success: boolean;
    alreadyCancelled?: boolean;
    order?: any;
    fulfillmentOrder?: PickerOrder;
    releasedAllocations: Array<{ sku: string; releasedQty: number; newReservedStock: number; newAvailableStock: number }>;
    message: string;
  }> {
    const res = await fetchApi(`/api/storefront/orders/${encodeURIComponent(orderId)}/cancel`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ reason }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error(data.error || 'Failed to cancel storefront order');
    }
    return data;
  },

  async completeFulfillmentOrder(
    orderId: string,
    payload?: {
      items?: Array<{
        itemId?: string;
        sku?: string;
        pickedQty?: number;
        actualWeightGrams?: number;
        actualWeighedGrams?: number;
      }>;
      actualWeights?: Record<string, number>;
      returnableAsset?: {
        assetType?: string;
        assetIds?: string;
        quantity?: number;
      };
    }
  ): Promise<{
    success: boolean;
    alreadyCompleted?: boolean;
    order: PickerOrder;
    fulfillmentStatus?: string;
    returnableAssetRecord?: ReturnableContainerRecord;
    totals?: {
      subtotalIDR: number;
      discountIDR: number;
      deliveryFeeIDR: number;
      netRevenueIDR: number;
      ppnIDR: number;
      pb1IDR: number;
      grandTotalIDR: number;
      cogsIDR: number;
    };
    glJournalIds?: string[];
    loyaltyPointsAwarded?: number;
    suratJalan?: SuratJalanDocument;
    message: string;
  }> {
    const res = await fetchApi(`/api/admin/fulfillment/${encodeURIComponent(orderId)}/complete`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload || {}),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error(data.error || 'Failed to complete omnichannel fulfillment order');
    }
    return data;
  },

  // -------------------------------------------------------------
  // Catch Weight Management API
  // -------------------------------------------------------------
  async recordCatchWeight(orderId: string, itemId: string, actualWeighedGrams: number): Promise<{
    success: boolean;
    item: PickerOrderItem;
    order: PickerOrder;
    priceAdjustment: {
      previousPrice: number;
      newPrice: number;
      difference: number;
      gramsRecorded: number;
      variancePercent: number;
    };
  }> {
    const res = await fetchApi('/api/admin/catch-weight/weigh', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ orderId, itemId, actualWeighedGrams }),
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.error || 'Failed to record catch weight');
    }
    return res.json();
  },

  // -------------------------------------------------------------
  // MODULE 1: Shrinkage & Natural Weight Loss (Evaporation)
  // -------------------------------------------------------------
  async getWeightTolerances(): Promise<WeightToleranceConfig[]> {
    const res = await fetchApi('/api/admin/shrinkage/tolerances');
    return parseArrayOrEmpty<WeightToleranceConfig>(res);
  },

  async updateWeightTolerance(category: string, update: { maxEvaporationTolerancePercent?: number; auditIntervalHours?: number }): Promise<{
    success: boolean;
    config: WeightToleranceConfig;
  }> {
    const res = await fetchApi(`/api/admin/shrinkage/tolerances/${encodeURIComponent(category)}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(update),
    });
    return parseJsonOrThrow(res, 'Failed to update weight tolerance');
  },

  async getNaturalShrinkageAdjustments(storeId?: string, category?: string): Promise<NaturalShrinkageAdjustment[]> {
    const params = new URLSearchParams();
    if (storeId) params.append('storeId', storeId);
    if (category) params.append('category', category);
    const res = await fetchApi(`/api/admin/shrinkage/adjustments?${params.toString()}`);
    return parseArrayOrEmpty<NaturalShrinkageAdjustment>(res);
  },

  async logNaturalShrinkage(payload: {
    sku: string;
    storeId: string;
    recordedGrossWeightGrams: number;
    actualAuditWeightGrams: number;
    batchId?: string;
    auditorNotes?: string;
  }): Promise<{
    success: boolean;
    message: string;
    adjustment: NaturalShrinkageAdjustment;
    journalEntryIds: string[];
  }> {
    const res = await fetchApi('/api/admin/shrinkage/adjust-natural', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.error || 'Failed to record natural shrinkage adjustment');
    }
    return res.json();
  },

  // -------------------------------------------------------------
  // MODULE 2: Substitution & Customer Prompt Engine
  // -------------------------------------------------------------
  async getSubstitutionPrompts(status?: string, storeId?: string): Promise<SubstitutionPromptRecord[]> {
    const params = new URLSearchParams();
    if (status) params.append('status', status);
    if (storeId) params.append('storeId', storeId);
    const res = await fetchApi(`/api/admin/substitutions/prompts?${params.toString()}`);
    return parseArrayOrEmpty<SubstitutionPromptRecord>(res);
  },

  async requestSubstitutionPrompt(payload: {
    orderId: string;
    itemId: string;
    replacementSku: string;
    channel?: 'WhatsApp' | 'InAppPush' | 'SMS';
    absorbPriceDifference?: boolean;
  }): Promise<{
    success: boolean;
    message: string;
    prompt: SubstitutionPromptRecord;
  }> {
    const res = await fetchApi('/api/admin/substitutions/request-prompt', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.error || 'Failed to dispatch customer substitution prompt');
    }
    return res.json();
  },

  async respondSubstitutionPrompt(promptId: string, action: 'approve' | 'decline'): Promise<{
    success: boolean;
    message: string;
    prompt: SubstitutionPromptRecord;
  }> {
    const res = await fetchApi(`/api/admin/substitutions/${encodeURIComponent(promptId)}/respond`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action }),
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.error || 'Failed to process prompt response');
    }
    return res.json();
  },

  // -------------------------------------------------------------
  // MODULE 3: Granular RBAC by Shift, Physical Zone & Multi-Outlet
  // -------------------------------------------------------------
  setOperatorContext(session: (Pick<StaffShiftSession, 'userRole' | 'storeId' | 'userId'> & { authToken?: string }) | null) {
    setApiOperatorContext(session);
  },

  async getRbacSession(): Promise<{
    currentSession: StaffShiftSession;
    availableProfiles: StaffShiftSession[];
  }> {
    const res = await fetchApi('/api/admin/rbac/current-session');
    return parseJsonOrThrow(res, 'Failed to load current RBAC session');
  },

  getOperatorContext() {
    return getApiOperatorContext();
  },

  async getAuthSession(): Promise<{
    success: boolean;
    authenticated: boolean;
    token?: string;
    session?: StaffShiftSession;
  }> {
    const res = await fetchApi('/api/auth/session');
    if (!res.ok) {
      return { success: false, authenticated: false };
    }
    const data = await res.json().catch(() => ({ success: false, authenticated: false }));
    if (data?.authenticated && data?.session && data?.token) {
      setApiOperatorContext({ ...data.session, authToken: data.token });
    }
    return data;
  },

  async updateUserThemePreference(theme: string): Promise<{
    success: boolean;
    userId?: string;
    roleCode?: string;
    themePreference?: string;
  }> {
    const res = await fetchApi('/api/user/preferences/theme', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ theme }),
    });
    const data = await res.json().catch(() => ({ success: false }));
    if (!res.ok) {
      throw new Error(data.error || 'Failed to save theme preference');
    }
    return data;
  },

  async switchRbacSession(userId: string): Promise<{
    success: boolean;
    token?: string;
    session: StaffShiftSession;
  }> {
    const res = await fetchApi('/api/admin/rbac/switch-session', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ userId }),
    });
    const data = await res.json();
    if (!res.ok) {
      throw new Error(data.error || 'Failed to switch RBAC session');
    }
    if (data?.session) {
      setApiOperatorContext({ ...data.session, authToken: data.token });
    }
    return data;
  },

  async getDemoAccounts(): Promise<{
    success: boolean;
    accounts: Array<{
      id: string;
      fullName: string;
      email: string;
      roleCode: DivisionRoleCode;
      divisionLabel: string;
      branchId: string;
      branchName: string;
      isActive: boolean;
    }>;
  }> {
    const res = await fetchApi('/api/auth/demo-accounts');
    if (!res.ok) {
      return { success: false, accounts: [] };
    }
    return res.json();
  },

  prewarmBackend(): void {
    if (typeof window === 'undefined' || typeof fetch !== 'function') return;
    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), 5_000);
    fetch('/api/health?warm=1', {
      method: 'GET',
      cache: 'no-store',
      credentials: 'same-origin',
      headers: { 'x-requested-with': 'XMLHttpRequest' },
      signal: controller.signal,
    })
      .catch(() => {
        // Silent best-effort cold-start wake-up ping
      })
      .finally(() => {
        window.clearTimeout(timer);
      });
  },

  async adminLogin(params: {
    identifier?: string;
    email?: string;
    userId?: string;
    username?: string;
    password?: string;
    pin?: string;
    shiftName?: string;
  }): Promise<AdminAuthResponse> {
    // 30s timeout aligned with Vercel maxDuration: 30, plus a single automatic retry
    // strictly on cold-start 502/503/504 or network abort (never retries 401/403/400/429).
    const res = await fetchApi(
      '/api/auth/login',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(params),
      },
      { timeoutMs: 30_000, retryDelays: [800] }
    );
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      const isTransient = res.status === 502 || res.status === 503 || res.status === 504;
      throw createApiError(
        err.error ||
          (isTransient
            ? 'Server sedang menyiapkan koneksi database. Silakan coba masuk lagi beberapa saat.'
            : 'Authentication failed. Please verify credentials or select a valid staff profile.'),
        {
          status: res.status,
          code: err.code || (isTransient ? 'SERVER_GATEWAY_BUSY' : 'AUTH_FAILED'),
          isTransientServerError: isTransient,
        }
      );
    }
    const data: AdminAuthResponse = await res.json();
    if (data?.session) {
      setApiOperatorContext({ ...data.session, authToken: data.token });
    }
    return data;
  },

  async adminLogout(): Promise<{ success: boolean; message?: string }> {
    const res = await fetchApi('/api/admin/auth/logout', { method: 'POST' });
    setApiOperatorContext(null);
    return res.json().catch(() => ({ success: true }));
  },

  async getSecurityAuditTrail(storeId?: string, actionType?: string): Promise<SecurityAuditTrailRecord[]> {
    const params = new URLSearchParams();
    if (storeId) params.append('storeId', storeId);
    if (actionType) params.append('actionType', actionType);
    const res = await fetchApi(`/api/admin/rbac/security-audit-trail?${params.toString()}`);
    return parseArrayOrEmpty<SecurityAuditTrailRecord>(res);
  },

  async checkZoneAccess(zoneType: string): Promise<{
    success: boolean;
    authorized: boolean;
    error?: string;
  }> {
    const res = await fetchApi('/api/admin/rbac/check-zone-access', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ zoneType }),
    });
    return res.json();
  },

  async submitRbacHandover(payload: {
    nextShift: string;
    notes: string;
    outgoingUserId?: string;
    outgoingUserName?: string;
  }): Promise<{ success: boolean; auditRecord: SecurityAuditTrailRecord; message: string }> {
    const res = await fetchApi('/api/admin/rbac/handover', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.error || 'Failed to record shift handover');
    }
    return res.json();
  },

  // -------------------------------------------------------------
  // MODULE 4: Multi-Currency & Climate-Adaptive Cold Chain
  // -------------------------------------------------------------
  async getClimateThresholds(storeId?: string): Promise<ClimateAdaptiveThresholdConfig[]> {
    const params = new URLSearchParams();
    if (storeId) params.append('storeId', storeId);
    const res = await fetchApi(`/api/admin/scalability/climate-thresholds?${params.toString()}`);
    return parseArrayOrEmpty<ClimateAdaptiveThresholdConfig>(res);
  },

  async updateClimateThreshold(zoneId: string, update: Partial<ClimateAdaptiveThresholdConfig>): Promise<{
    success: boolean;
    config: ClimateAdaptiveThresholdConfig;
  }> {
    const res = await fetchApi(`/api/admin/scalability/climate-thresholds/${encodeURIComponent(zoneId)}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(update),
    });
    return parseJsonOrThrow(res, 'Failed to update climate threshold');
  },

  async getMultiCurrencyPnL(storeId?: string, currency?: SupportedCurrency): Promise<any> {
    const params = new URLSearchParams();
    if (storeId) params.append('storeId', storeId);
    if (currency) params.append('currency', currency);
    const res = await fetchApi(`/api/admin/accounting/pnl-multicurrency?${params.toString()}`);
    return parseJsonOrThrow(res, 'Failed to load multi-currency P&L');
  },

  // -------------------------------------------------------------
  // MODULE 5: POS (Point of Sale) & Cashier Module APIs
  // -------------------------------------------------------------
  async getPosProducts(storeId?: string): Promise<POSProductItem[]> {
    const params = new URLSearchParams();
    if (storeId) params.append('storeId', storeId);
    const res = await fetchApi(`/api/pos/products?${params.toString()}`);
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.error || 'Failed to fetch POS product catalog');
    }
    return res.json();
  },

  async posCheckout(payload: POSTransactionRequest): Promise<{
    success: boolean;
    alreadySynced?: boolean;
    deduplicated?: boolean;
    receipt: POSTransactionReceipt;
    message: string;
  }> {
    const opCtx = getApiOperatorContext();
    return executeHybridMutation({
      entityType: 'POS_SALE',
      payload: payload as unknown as Record<string, unknown>,
      branchId: payload.storeId || opCtx?.storeId || 'ALL',
      userId: opCtx?.userId || payload.cashierId || 'CASHIER',
      summary: `POS ${payload.paymentMethod || 'SALE'} (${payload.items?.length || 0} item)`,
      onlineExecute: async (clientMutationId) => {
        const headers: Record<string, string> = {
          'Content-Type': 'application/json',
          'X-Client-Mutation-Id': clientMutationId,
        };
        const idemKey = payload.idempotencyKey || payload.clientIdempotencyKey || clientMutationId;
        headers['Idempotency-Key'] = idemKey;
        const res = await fetchApi('/api/pos/checkout', {
          method: 'POST',
          headers,
          body: JSON.stringify({ ...payload, idempotencyKey: idemKey }),
        });
        if (!res.ok) {
          const err = await res.json().catch(() => ({}));
          const errorObj = new Error(err.error || 'POS Transaction processing failed') as Error & {
            code?: string;
            data?: any;
          };
          errorObj.code = err.code;
          errorObj.data = err;
          throw errorObj;
        }
        return res.json();
      },
      buildOptimisticResult: (clientMutationId) => ({
        success: true,
        receipt: {
          receiptId: `POS-OFFLINE-${clientMutationId.slice(0, 8).toUpperCase()}`,
          receiptNumber: `OFF-${clientMutationId.slice(0, 6).toUpperCase()}`,
          storeId: payload.storeId || opCtx?.storeId || 'store-jkt-senopati',
          timestamp: new Date().toISOString(),
          paymentMethod: payload.paymentMethod || 'CASH',
          items: payload.items || [],
          subtotal: 0,
          tax: 0,
          total: 0,
          cashierName: opCtx?.userName || 'Cashier',
        } as unknown as POSTransactionReceipt,
        message: 'Saved offline — POS transaction queued for Cloud SQL sync',
      }),
    });
  },

  async getPosHistory(storeId?: string): Promise<POSTransactionReceipt[]> {
    const params = new URLSearchParams();
    if (storeId) params.append('storeId', storeId);
    const res = await fetchApi(`/api/pos/history?${params.toString()}`);
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.error || 'Failed to fetch POS transaction history');
    }
    return res.json();
  },

  // -------------------------------------------------------------
  // MODULE 6: Settings, COA Mapping, POS Config & Stock Opname APIs
  // -------------------------------------------------------------
  async getCoaMapping(): Promise<CoaMappingConfig> {
    const res = await fetchApi('/api/admin/settings/coa-mapping');
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.error || 'Failed to fetch COA mapping configuration');
    }
    return res.json();
  },

  async updateCoaMapping(config: Partial<CoaMappingConfig>): Promise<{ success: boolean; config: CoaMappingConfig; message?: string }> {
    const res = await fetchApi('/api/admin/settings/coa-mapping', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(config),
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.error || 'Failed to update COA mapping');
    }
    return res.json();
  },

  async getPosConfig(): Promise<PosCheckoutConfig> {
    const res = await fetchApi('/api/admin/settings/pos-config');
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.error || 'Failed to fetch POS checkout configuration');
    }
    return res.json();
  },

  async updatePosConfig(config: Partial<PosCheckoutConfig>): Promise<{ success: boolean; config: PosCheckoutConfig; message?: string }> {
    const res = await fetchApi('/api/admin/settings/pos-config', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(config),
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.error || 'Failed to update POS checkout configuration');
    }
    return res.json();
  },

  async bulkImportInventory(rows: BulkInventoryImportRow[]): Promise<{
    success: boolean;
    importedCount: number;
    tiersUpdatedCount: number;
    message: string;
  }> {
    const res = await fetchApi('/api/admin/inventory/bulk-import', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ rows }),
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.error || 'Bulk inventory import failed');
    }
    return res.json();
  },

  async getInventoryImportDrafts(storeId?: string): Promise<{ drafts: InventoryImportDraft[]; masterSkus?: string[] }> {
    const params = new URLSearchParams();
    if (storeId && storeId !== 'ALL' && storeId !== 'CONSOLIDATED') params.append('storeId', storeId);
    const qs = params.toString();
    const res = await fetchApi(`/api/admin/inventory/import-drafts${qs ? `?${qs}` : ''}`);
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.error || 'Failed to load inventory import drafts');
    }
    return res.json();
  },

  async createInventoryImportDraft(payload: {
    storeId: string;
    sourceFilename?: string;
    importIntent?: 'CATALOG_ONLY' | 'OPENING_BALANCE' | 'STOCK_ADJUSTMENT';
    rows: Partial<InventoryImportDraftRow>[];
  }): Promise<{
    success: boolean;
    draft: InventoryImportDraft;
    diagnosticReport?: ImportExportDiagnosticReport;
    message: string;
  }> {
    const res = await fetchApi('/api/admin/inventory/import-drafts', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      const errorObj: any = new Error(err.error || 'Failed to stage inventory import draft');
      if (err.code) errorObj.code = err.code;
      if (err.diagnosticReport) errorObj.diagnosticReport = err.diagnosticReport;
      throw errorObj;
    }
    return res.json();
  },

  async updateInventoryImportDraft(
    id: string,
    payload: {
      storeId?: string;
      importIntent?: 'CATALOG_ONLY' | 'OPENING_BALANCE' | 'STOCK_ADJUSTMENT';
      rows: Partial<InventoryImportDraftRow>[];
    }
  ): Promise<{ success: boolean; draft: InventoryImportDraft; message: string }> {
    const res = await fetchApi(`/api/admin/inventory/import-drafts/${encodeURIComponent(id)}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.error || 'Failed to update inventory import draft');
    }
    return res.json();
  },

  async discardInventoryImportDraft(id: string): Promise<{
    success: boolean;
    draft: InventoryImportDraft;
    message: string;
  }> {
    const res = await fetchApi(`/api/admin/inventory/import-drafts/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.error || 'Failed to discard inventory import draft');
    }
    return res.json();
  },

  async applyInventoryImportDraft(
    id: string,
    rows?: Partial<InventoryImportDraftRow>[],
    storeId?: string,
    options?: {
      importIntent?: 'CATALOG_ONLY' | 'OPENING_BALANCE' | 'STOCK_ADJUSTMENT';
      transactionDate?: string;
    }
  ): Promise<{ success: boolean; draft: InventoryImportDraft; message: string }> {
    const res = await fetchApi(`/api/admin/inventory/import-drafts/${encodeURIComponent(id)}/apply`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        ...(rows ? { rows } : {}),
        ...(storeId ? { storeId } : {}),
        ...(options?.importIntent ? { importIntent: options.importIntent } : {}),
        ...(options?.transactionDate ? { transactionDate: options.transactionDate } : {}),
      }),
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      const errorObj: any = new Error(err.error || 'Failed to apply inventory import draft');
      if (err.code) errorObj.code = err.code;
      if (err.status) errorObj.status = err.status;
      if (err.diagnosticReport) errorObj.diagnosticReport = err.diagnosticReport;
      throw errorObj;
    }
    return res.json();
  },

  async getStockOpnameSessions(storeId?: string): Promise<StockOpnameSession[]> {
    const params = new URLSearchParams();
    if (storeId && storeId !== 'ALL' && storeId !== 'CONSOLIDATED') params.append('storeId', storeId);
    const res = await fetchApi(`/api/admin/inventory/stock-opname?${params.toString()}`);
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.error || 'Failed to fetch Stock Opname sessions');
    }
    return res.json();
  },

  async reconcileStockOpname(session: Partial<StockOpnameSession>): Promise<{
    success: boolean;
    session: StockOpnameSession;
    journalEntryIds: string[];
    message: string;
  }> {
    const opCtx = getApiOperatorContext();
    return executeHybridMutation({
      entityType: 'STOCK_OPNAME',
      payload: session as unknown as Record<string, unknown>,
      branchId: session.storeId || opCtx?.storeId || 'ALL',
      userId: opCtx?.userId || 'STAFF',
      summary: `Stock Opname (${session.items?.length || 0} SKU)`,
      onlineExecute: async (clientMutationId) => {
        const res = await fetchApi('/api/admin/inventory/stock-opname/reconcile', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'X-Client-Mutation-Id': clientMutationId,
          },
          body: JSON.stringify({ ...session, client_mutation_id: clientMutationId }),
        });
        if (!res.ok) {
          const err = await res.json().catch(() => ({}));
          throw new Error(err.error || 'Stock Opname reconciliation failed');
        }
        return res.json();
      },
      buildOptimisticResult: (clientMutationId) => ({
        success: true,
        session: {
          ...session,
          id: `OPN-OFFLINE-${clientMutationId.slice(0, 8).toUpperCase()}`,
          status: 'PENDING_SYNC',
        } as unknown as StockOpnameSession,
        journalEntryIds: [],
        message: 'Saved offline — Stock Opname queued for Cloud SQL sync',
      }),
    });
  },

  async transferStock(payload: {
    sku: string;
    sourceStoreId: string;
    destinationStoreId: string;
    quantity: number;
    notes?: string;
    returnableAsset?: {
      assetType?: string;
      assetIds?: string;
      quantity?: number;
      recipientName?: string;
    };
  }): Promise<{
    success: boolean;
    record: StockTransferRecord;
    returnableAssetRecord?: ReturnableContainerRecord;
    message: string;
  }> {
    const opCtx = getApiOperatorContext();
    return executeHybridMutation({
      entityType: 'STOCK_TRANSFER',
      payload: payload as unknown as Record<string, unknown>,
      branchId: payload.sourceStoreId || opCtx?.storeId || 'ALL',
      userId: opCtx?.userId || 'STAFF',
      summary: `Transfer ${payload.sku} (${payload.quantity}) -> ${payload.destinationStoreId}`,
      onlineExecute: async (clientMutationId) => {
        const res = await fetchApi('/api/admin/inventory/transfer', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'X-Client-Mutation-Id': clientMutationId,
          },
          body: JSON.stringify({ ...payload, client_mutation_id: clientMutationId }),
        });
        if (!res.ok) {
          const err = await res.json().catch(() => ({}));
          throw new Error(err.error || 'Inter-warehouse stock transfer failed');
        }
        return res.json();
      },
      buildOptimisticResult: (clientMutationId) => ({
        success: true,
        record: {
          id: `TRF-OFFLINE-${clientMutationId.slice(0, 8).toUpperCase()}`,
          sku: payload.sku,
          sourceStoreId: payload.sourceStoreId,
          destinationStoreId: payload.destinationStoreId,
          quantity: payload.quantity,
          status: 'PENDING_APPROVAL',
          createdAt: new Date().toISOString(),
        } as unknown as StockTransferRecord,
        message: 'Saved offline — Stock transfer queued for Cloud SQL sync',
      }),
    });
  },

  async getStockTransfers(storeId?: string): Promise<StockTransferRecord[]> {
    const params = new URLSearchParams();
    if (storeId && storeId !== 'ALL' && storeId !== 'CONSOLIDATED') params.append('storeId', storeId);
    const res = await fetchApi(`/api/admin/inventory/transfer?${params.toString()}`);
    return parseArrayOrEmpty<StockTransferRecord>(res);
  },

  async receiveStockTransfer(id: string): Promise<{
    success: boolean;
    record: StockTransferRecord;
    message: string;
  }> {
    const res = await fetchApi(`/api/admin/inventory/transfer/${encodeURIComponent(id)}/receive`, {
      method: 'POST',
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.error || 'Failed to receive stock transfer');
    }
    return res.json();
  },

  async approveStockTransfer(id: string): Promise<{
    success: boolean;
    record: StockTransferRecord;
    message: string;
  }> {
    const res = await fetchApi(`/api/admin/inventory/transfer/${encodeURIComponent(id)}/approve`, {
      method: 'POST',
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error(data.error || 'Failed to approve stock transfer');
    }
    return data;
  },

  async rejectStockTransfer(id: string, reason?: string): Promise<{
    success: boolean;
    record: StockTransferRecord;
    message: string;
  }> {
    const res = await fetchApi(`/api/admin/inventory/transfer/${encodeURIComponent(id)}/reject`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ reason }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error(data.error || 'Failed to reject stock transfer');
    }
    return data;
  },

  async submitWarehouseRackRotationRequest(payload: {
    batchId: string;
    targetRackBinCode?: string;
    requestMarkdownApproval?: boolean;
    notes?: string;
    suggestedDiscountPercent?: number;
    routingTarget?: string;
    notifyPosOnApproval?: boolean;
    conditionNote?: string;
    readyForFrontRack?: boolean;
  }): Promise<{
    success: boolean;
    batchId: string;
    targetRackBinCode: string;
    approvalRequested: boolean;
    markdownRequestStatus?: 'PENDING_MARKDOWN_APPROVAL' | 'APPROVED' | 'REJECTED';
    message: string;
  }> {
    const opCtx = getApiOperatorContext();
    return executeHybridMutation({
      entityType: 'MARKDOWN_REQUEST',
      payload: payload as unknown as Record<string, unknown>,
      branchId: opCtx?.storeId || 'ALL',
      userId: opCtx?.userId || 'STAFF',
      summary: `Markdown ${payload.batchId} (${payload.suggestedDiscountPercent || 50}%)`,
      onlineExecute: async (clientMutationId) => {
        const res = await fetchApi('/api/admin/warehouse/rack-rotation-request', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'X-Client-Mutation-Id': clientMutationId,
          },
          body: JSON.stringify({ ...payload, client_mutation_id: clientMutationId }),
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) {
          throw new Error(data.error || 'Failed to submit warehouse rotation / markdown request');
        }
        return data;
      },
      buildOptimisticResult: () => ({
        success: true,
        batchId: payload.batchId,
        targetRackBinCode: payload.targetRackBinCode || 'FRONT-PROMO',
        approvalRequested: true,
        markdownRequestStatus: 'PENDING_MARKDOWN_APPROVAL' as const,
        message: 'Saved offline — Markdown request queued for Cloud SQL sync',
      }),
    });
  },

  async confirmTransferReturnableReturn(
    id: string,
    payload?: { qtyReturned?: number; notes?: string }
  ): Promise<{
    success: boolean;
    record: StockTransferRecord;
    containerRecord: ReturnableContainerRecord;
    message: string;
  }> {
    const res = await fetchApi(`/api/admin/inventory/transfer/${encodeURIComponent(id)}/return-assets`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload || {}),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error(data.error || 'Failed to confirm returnable asset return');
    }
    return data;
  },

  // -------------------------------------------------------------
  // APPROVAL WORKFLOW & MATRIX APIS
  // -------------------------------------------------------------
  async getApprovalRules(): Promise<ApprovalTierRule[]> {
    const res = await fetchApi('/api/admin/approvals/rules');
    return parseArrayOrEmpty<ApprovalTierRule>(res);
  },

  async updateApprovalRules(rules: ApprovalTierRule[]): Promise<{ success: boolean; rules: ApprovalTierRule[]; message: string }> {
    const res = await fetchApi('/api/admin/approvals/rules', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ rules }),
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.error || 'Failed to update approval rules');
    }
    return res.json();
  },

  async getApprovalQueue(storeId?: string, status?: string): Promise<ApprovalRequest[]> {
    const params = new URLSearchParams();
    if (storeId && storeId !== 'ALL' && storeId !== 'CONSOLIDATED') params.append('storeId', storeId);
    if (status && status !== 'ALL') params.append('status', status);
    const res = await fetchApi(`/api/admin/approvals/queue?${params.toString()}`);
    return parseArrayOrEmpty<ApprovalRequest>(res);
  },

  async decideApprovalRequest(
    requestId: string,
    payload: {
      decision: 'APPROVED' | 'REJECTED';
      tier?: number;
      operatorName?: string;
      operatorRole?: string;
      reason?: string;
    }
  ): Promise<{
    success: boolean;
    request: ApprovalRequest;
    message: string;
  }> {
    const res = await fetchApi(`/api/admin/approvals/${encodeURIComponent(requestId)}/decide`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.error || 'Approval action failed');
    }
    return res.json();
  },

  async processApprovalAction(
    requestId: string,
    action: 'APPROVED' | 'REJECTED',
    comments?: string,
    extra?: { tier?: number; operatorName?: string; operatorRole?: string }
  ): Promise<{
    success: boolean;
    request: ApprovalRequest;
    message: string;
  }> {
    return apiClient.decideApprovalRequest(requestId, {
      decision: action,
      tier: extra?.tier,
      operatorName: extra?.operatorName,
      operatorRole: extra?.operatorRole,
      reason: comments,
    });
  },

  // -------------------------------------------------------------
  // LOGISTICS & SHIPPING DOCUMENTS APIS
  // -------------------------------------------------------------
  async getSuratJalanList(storeId?: string): Promise<SuratJalanDocument[]> {
    const params = new URLSearchParams();
    if (storeId && storeId !== 'ALL' && storeId !== 'CONSOLIDATED') params.append('storeId', storeId);
    const res = await fetchApi(`/api/admin/logistics/surat-jalan?${params.toString()}`);
    return parseArrayOrEmpty<SuratJalanDocument>(res);
  },

  async createSuratJalan(doc: Partial<SuratJalanDocument>): Promise<{
    success: boolean;
    document: SuratJalanDocument;
    message: string;
  }> {
    const res = await fetchApi('/api/admin/logistics/surat-jalan', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(doc),
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.error || 'Failed to issue Surat Jalan');
    }
    return res.json();
  },

  async getDeliveryOrders(): Promise<DeliveryOrderDocument[]> {
    const res = await fetchApi('/api/admin/logistics/delivery-orders');
    return parseArrayOrEmpty<DeliveryOrderDocument>(res);
  },

  async createDeliveryOrder(doc: Partial<DeliveryOrderDocument>): Promise<{
    success: boolean;
    document: DeliveryOrderDocument;
    message: string;
  }> {
    const res = await fetchApi('/api/admin/logistics/delivery-orders', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(doc),
    });
    return parseJsonOrThrow(res, 'Failed to create delivery order');
  },

  async getShipments(): Promise<ShipmentQuotaTracking[]> {
    const res = await fetchApi('/api/admin/logistics/shipments');
    return parseArrayOrEmpty<ShipmentQuotaTracking>(res);
  },

  async getShipmentQuotaTracking(): Promise<ShipmentQuotaTracking[]> {
    return this.getShipments();
  },

  async createShipment(data: Partial<ShipmentQuotaTracking>): Promise<{
    success: boolean;
    shipment: ShipmentQuotaTracking;
    message: string;
  }> {
    const res = await fetchApi('/api/admin/logistics/shipments', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(data),
    });
    return parseJsonOrThrow(res, 'Failed to create shipment');
  },

  async createLogisticsTrip(payload: {
    suratJalanIds: string[];
    routeZone: string;
    vehicleType: string;
    vehiclePlate: string;
    maxPayloadKg?: number;
    targetTempCelsius?: number;
    currentTempCelsius?: number;
    driverName: string;
    driverContact?: string;
    departureHub?: string;
    estimatedArrival?: string;
    notifyCustomers?: boolean;
    driverTripAllowanceIDR?: number;
    allowancePayerCoa?: '1011' | '1010';
  }): Promise<{
    success: boolean;
    trip: ShipmentQuotaTracking;
    suratJalans: SuratJalanDocument[];
    notificationsSent: number;
    journalEntryIds?: string[];
    message: string;
  }> {
    const res = await fetchApi('/api/admin/logistics/trips', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error(data.error || 'Failed to consolidate route trip');
    }
    return data;
  },

  async submitSuratJalanEpod(
    sjIdOrDoc: string,
    payload: {
      receiverName: string;
      deliveredAt?: string;
      arrivalTempCelsius: number;
      outcome: 'DELIVERED_FULL' | 'PARTIAL_RETURN';
      returnedItems?: Array<{
        sku: string;
        returnedQty: number;
        condition: 'GOOD_RESTOCK' | 'DAMAGED_QUARANTINE';
        reason?: string;
      }>;
      notes?: string;
    }
  ): Promise<{
    success: boolean;
    document: SuratJalanDocument;
    epod: EpodRecord;
    creditMemoNumber?: string;
    creditAmountIDR?: number;
    glEntryIds: string[];
    message: string;
  }> {
    const res = await fetchApi(
      `/api/admin/logistics/surat-jalan/${encodeURIComponent(sjIdOrDoc)}/epod`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      }
    );
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error(data.error || 'Failed to record electronic Proof of Delivery (e-POD)');
    }
    return data;
  },

  async confirmSuratJalanHandover(sjIdOrDoc: string): Promise<{
    success: boolean;
    document: SuratJalanDocument;
    message: string;
  }> {
    const res = await fetchApi(
      `/api/admin/logistics/surat-jalan/${encodeURIComponent(sjIdOrDoc)}/confirm-handover`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
      }
    );
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error(data.error || 'Failed to confirm courier load handover');
    }
    return data;
  },

  // -------------------------------------------------------------
  // INVENTORY QUALITY CONTROL (QC) APIS
  // -------------------------------------------------------------
  async getQCInspections(
    storeId?: string,
    disposition?: string,
    signal?: AbortSignal
  ): Promise<QCInspectionRecord[]> {
    const params = new URLSearchParams();
    if (storeId && storeId !== 'ALL' && storeId !== 'CONSOLIDATED') params.append('storeId', storeId);
    if (disposition && disposition !== 'ALL') params.append('disposition', disposition);
    const query = params.toString() ? `?${params.toString()}` : '';
    const res = await fetchApi(`/api/admin/qc/inspections${query}`, signal ? { signal } : undefined);
    return parseArrayOrEmpty<QCInspectionRecord>(res);
  },

  async submitQCInspection(payload: Partial<QCInspectionRecord>): Promise<{
    success: boolean;
    record: QCInspectionRecord;
    message: string;
  }> {
    const res = await fetchApi('/api/admin/qc/inspections', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.error || 'Failed to record QC inspection');
    }
    return res.json();
  },

  // -------------------------------------------------------------
  // MANUAL COA MANAGEMENT APIS
  // -------------------------------------------------------------
  async createCoaAccount(account: Partial<ChartOfAccount>): Promise<{
    success: boolean;
    account: ChartOfAccount;
    message: string;
  }> {
    const res = await fetchApi('/api/admin/settings/coa-account', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(account),
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.error || 'Failed to create COA account');
    }
    return res.json();
  },

  async updateCoaAccount(code: string, update: Partial<ChartOfAccount>): Promise<{
    success: boolean;
    account: ChartOfAccount;
    message: string;
  }> {
    const res = await fetchApi(`/api/admin/settings/coa-account/${encodeURIComponent(code)}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(update),
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.error || 'Failed to update COA account');
    }
    return res.json();
  },

  async deleteCoaAccount(code: string): Promise<{ success: boolean; message: string }> {
    const res = await fetchApi(`/api/admin/settings/coa-account/${encodeURIComponent(code)}`, {
      method: 'DELETE',
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.error || 'Failed to delete COA account');
    }
    return res.json();
  },

  // -------------------------------------------------------------
  // SPECIALIZED GROCERY METRICS APIS
  // -------------------------------------------------------------
  async getGroceryMetrics(storeId?: string): Promise<GroceryMetricsReport> {
    const params = new URLSearchParams();
    if (storeId && storeId !== 'ALL' && storeId !== 'CONSOLIDATED') params.append('storeId', storeId);
    const res = await fetchApi(`/api/admin/reports/grocery-metrics?${params.toString()}`);
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.error || 'Failed to fetch grocery metrics');
    }
    return res.json();
  },

  // -------------------------------------------------------------
  // GLOBAL COMPLIANCE: COLD CHAIN TELEMETRY LOGS
  // -------------------------------------------------------------
  async getColdChainLogs(zoneId?: string, storeId?: string): Promise<ColdChainLogEntry[]> {
    const params = new URLSearchParams();
    if (zoneId && zoneId !== 'ALL') params.append('zoneId', zoneId);
    if (storeId && storeId !== 'ALL' && storeId !== 'CONSOLIDATED') params.append('storeId', storeId);
    const res = await fetchApi(`/api/admin/cold-chain/logs?${params.toString()}`);
    return parseArrayOrEmpty<ColdChainLogEntry>(res);
  },

  async recordColdChainTelemetry(payload: Partial<ColdChainLogEntry>): Promise<{
    success: boolean;
    log: ColdChainLogEntry;
    message: string;
  }> {
    const res = await fetchApi('/api/admin/cold-chain/logs', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.error || 'Failed to record cold chain log');
    }
    return res.json();
  },

  // -------------------------------------------------------------
  // GLOBAL COMPLIANCE: BATCH RECALL & FDA/EU TRACEABILITY APIS
  // -------------------------------------------------------------
  async traceBatchRecall(query: string): Promise<BatchRecallTraceResult> {
    const res = await fetchApi(`/api/admin/batch-recall/trace/${encodeURIComponent(query)}`);
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.error || `No batch found matching query '${query}'`);
    }
    return res.json();
  },

  async quarantineBatch(payload: {
    batchId: string;
    reason?: string;
    recallClassification?: string;
    hazardDescription?: string;
    auditorName?: string;
  }): Promise<{ success: boolean; message: string; quarantinedUnits: number }> {
    const res = await fetchApi('/api/admin/batch-recall/quarantine', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.error || 'Failed to quarantine batch');
    }
    return res.json();
  },

  async notifyRecallCustomers(payload: {
    batchId: string;
    message?: string;
    channel?: 'WhatsApp' | 'SMS' | 'Email';
  }): Promise<{ success: boolean; message: string; notifications: CustomerRecallNotification[] }> {
    const res = await fetchApi('/api/admin/batch-recall/notify-customers', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.error || 'Failed to send recall notifications');
    }
    return res.json();
  },

  async releaseBatchRecall(batchId: string): Promise<{ success: boolean; message: string }> {
    const res = await fetchApi('/api/admin/batch-recall/release', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ batchId }),
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.error || 'Failed to release quarantined batch');
    }
    return res.json();
  },

  // -------------------------------------------------------------
  // MODULE 1: POS HARDWARE & PERIPHERAL INTEGRATION
  // -------------------------------------------------------------
  async getHardwareStatus(): Promise<POSHardwarePeripheralStatus> {
    const res = await fetchApi('/api/admin/hardware/status');
    return parseJsonOrThrow(res, 'Failed to load hardware status');
  },

  async kickCashDrawer(pulseMs?: number, cashierName?: string): Promise<{
    success: boolean;
    message: string;
    status: POSHardwarePeripheralStatus;
  }> {
    const res = await fetchApi('/api/admin/hardware/kick-drawer', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ pulseMs, cashierName }),
    });
    return parseJsonOrThrow(res, 'Failed to kick cash drawer');
  },

  async closeCashDrawer(): Promise<{ success: boolean; status: POSHardwarePeripheralStatus }> {
    const res = await fetchApi('/api/admin/hardware/close-drawer', { method: 'POST' });
    return parseJsonOrThrow(res, 'Failed to close cash drawer');
  },

  async testPrintThermalReceipt(
    paperWidthMm?: 58 | 80,
    storeName?: string
  ): Promise<{
    success: boolean;
    message: string;
    slipText: string;
    status: POSHardwarePeripheralStatus;
  }> {
    const res = await fetchApi('/api/admin/hardware/test-print', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ paperWidthMm, storeName }),
    });
    return parseJsonOrThrow(res, 'Failed to test print thermal receipt');
  },

  async scaleTare(tareGrams: number): Promise<{ success: boolean; status: POSHardwarePeripheralStatus }> {
    const res = await fetchApi('/api/admin/hardware/scale/tare', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ tareGrams }),
    });
    return parseJsonOrThrow(res, 'Failed to tare scale');
  },

  async scaleZero(): Promise<{ success: boolean; status: POSHardwarePeripheralStatus }> {
    const res = await fetchApi('/api/admin/hardware/scale/zero', { method: 'POST' });
    return parseJsonOrThrow(res, 'Failed to zero scale');
  },

  async scaleWeigh(
    weightGrams: number,
    isStable?: boolean
  ): Promise<{ success: boolean; status: POSHardwarePeripheralStatus }> {
    const res = await fetchApi('/api/admin/hardware/scale/weigh', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ weightGrams, isStable }),
    });
    return parseJsonOrThrow(res, 'Failed to weigh on scale');
  },

  async simulateScannerBarcode(barcode: string): Promise<{
    success: boolean;
    barcode: string;
    matchedItem: any;
    status: POSHardwarePeripheralStatus;
  }> {
    const res = await fetchApi('/api/admin/hardware/scanner/simulate', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ barcode }),
    });
    return parseJsonOrThrow(res, 'Failed to simulate barcode scan');
  },

  // -------------------------------------------------------------
  // MODULE 2: REVERSE LOGISTICS & RETURNS / REFUNDS / EXCHANGES
  // -------------------------------------------------------------
  async getPosReturns(storeId?: string): Promise<POSReturnRecord[]> {
    const params = new URLSearchParams();
    if (storeId && storeId !== 'ALL' && storeId !== 'CONSOLIDATED') params.append('storeId', storeId);
    const res = await fetchApi(`/api/admin/returns?${params.toString()}`);
    return parseArrayOrEmpty<POSReturnRecord>(res);
  },

  async lookupReturnReceipt(query: string): Promise<any> {
    const res = await fetchApi(`/api/admin/returns/lookup-receipt/${encodeURIComponent(query)}`);
    return parseJsonOrThrow(res, 'Receipt lookup failed');
  },

  async processPosReturn(payload: {
    originalReceiptNumber: string;
    originalOrderId?: string;
    storeId?: string;
    processedByUserId?: string;
    processedByUserName?: string;
    items: any[];
    refundChannel: string;
    customerName?: string;
    customerPhone?: string;
  }): Promise<{
    success: boolean;
    returnRecord: POSReturnRecord;
    glVoucherIds: string[];
    slipText: string;
    message: string;
  }> {
    const res = await fetchApi('/api/admin/returns', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.error || 'Failed to process return');
    }
    return res.json();
  },

  // -------------------------------------------------------------
  // MODULE 3: ADVANCED PROMOTION & LOYALTY ENGINE
  // -------------------------------------------------------------
  async getPromotions(): Promise<PromotionRule[]> {
    const res = await fetchApi('/api/admin/promotions');
    return parseArrayOrEmpty<PromotionRule>(res);
  },

  async createPromotion(rule: Partial<PromotionRule>): Promise<{
    success: boolean;
    rule: PromotionRule;
    message: string;
  }> {
    const res = await fetchApi('/api/admin/promotions', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(rule),
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.error || 'Failed to create promotion');
    }
    return res.json();
  },

  async updatePromotion(
    id: string,
    updates: Partial<PromotionRule>
  ): Promise<{
    success: boolean;
    rule: PromotionRule;
    message: string;
  }> {
    const res = await fetchApi(`/api/admin/promotions/${id}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(updates),
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.error || 'Failed to update promotion');
    }
    return res.json();
  },

  async deletePromotion(id: string): Promise<{ success: boolean; message: string }> {
    const res = await fetchApi(`/api/admin/promotions/${encodeURIComponent(id)}`, { method: 'DELETE' });
    return parseJsonOrThrow(res, 'Failed to delete promotion');
  },

  async evaluatePromotions(payload: {
    cartItems: any[];
    couponCode?: string;
    memberTier?: MemberLoyaltyTier;
    memberId?: string;
  }): Promise<PromotionEvaluationResult> {
    const res = await fetchApi('/api/admin/promotions/evaluate', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    return parseJsonOrThrow(res, 'Failed to evaluate promotions');
  },

  // -------------------------------------------------------------
  // MODULE 4: AUTO-REPLENISHMENT & MIN-MAX PLANNING
  // -------------------------------------------------------------
  async getReplenishmentPlan(storeId?: string): Promise<AutoReplenishmentConsolidatedPlan> {
    const params = new URLSearchParams();
    if (storeId && storeId !== 'ALL' && storeId !== 'CONSOLIDATED') params.append('storeId', storeId);
    const res = await fetchApi(`/api/admin/replenishment/plan?${params.toString()}`);
    return parseJsonOrThrow(res, 'Failed to load replenishment plan');
  },

  async generateReplenishmentPO(payload: {
    storeId: string;
    selectedSkus?: string[];
  }): Promise<{
    success: boolean;
    generatedOrders: any[];
    message: string;
  }> {
    const res = await fetchApi('/api/admin/replenishment/generate-po', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.error || 'Failed to generate replenishment POs');
    }
    return res.json();
  },

  // -------------------------------------------------------------
  // MODULE 12: ENTERPRISE SETTINGS, VALUATION, ROUTING, & QUOTES
  // -------------------------------------------------------------
  async getEnterpriseSettings(): Promise<EnterpriseSettingsConfig> {
    const res = await fetchApi('/api/admin/settings/enterprise');
    if (!res.ok) throw new Error('Failed to fetch enterprise settings');
    return res.json();
  },

  async updateEnterpriseSettings(settings: Partial<EnterpriseSettingsConfig>): Promise<{
    success: boolean;
    settings: EnterpriseSettingsConfig;
    message: string;
  }> {
    const res = await fetchApi('/api/admin/settings/enterprise', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(settings),
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.error || 'Failed to update enterprise settings');
    }
    return res.json();
  },

  async getErpSettingsConfig(): Promise<{
    success: boolean;
    config: ErpConfigurationSettings;
    erpSettings: ErpConfigurationSettings;
    settings: EnterpriseSettingsConfig;
  }> {
    const res = await fetchApi('/api/admin/settings/config');
    if (!res.ok) throw new Error('Failed to fetch ERP configuration parameters');
    return res.json();
  },

  async updateErpSettingsConfig(patch: Partial<ErpConfigurationSettings>): Promise<{
    success: boolean;
    config: ErpConfigurationSettings;
    erpSettings: ErpConfigurationSettings;
    settings: EnterpriseSettingsConfig;
    message: string;
  }> {
    const res = await fetchApi('/api/admin/settings/config', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(patch),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error(data.error || 'Failed to update ERP configuration parameters');
    }
    return data;
  },

  async getLandedCosts(): Promise<LandedCostRecord[]> {
    const res = await fetchApi('/api/admin/valuation/landed-costs');
    return parseArrayOrEmpty<LandedCostRecord>(res);
  },

  async createLandedCost(payload: {
    description: string;
    poId?: string;
    billNumber?: string;
    receiptNumber?: string;
    currency?: string;
    exchangeRate?: number;
    freightCostIDR: number;
    customsDutyIDR?: number;
    handlingCostIDR?: number;
    insuranceCostIDR?: number;
    informalLaborCostIDR?: number;
    allocationMethod: 'EQUAL' | 'BY_QUANTITY' | 'BY_VALUE' | 'BY_WEIGHT';
    items: Array<{ sku: string; quantity: number }>;
  }): Promise<{
    success: boolean;
    record: LandedCostRecord;
    journalEntryIds: string[];
    message: string;
  }> {
    const res = await fetchApi('/api/admin/valuation/landed-costs', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.error || 'Failed to create landed cost record');
    }
    return res.json();
  },

  async getWarehouseBins(storeId?: string, zoneId?: string, status?: string): Promise<WarehouseBinLocation[]> {
    const params = new URLSearchParams();
    if (storeId && storeId !== 'ALL' && storeId !== 'CONSOLIDATED') params.append('storeId', storeId);
    if (zoneId && zoneId !== 'ALL') params.append('zoneId', zoneId);
    if (status && status !== 'ALL') params.append('status', status);
    const res = await fetchApi(`/api/admin/warehouse/bins?${params.toString()}`);
    return parseArrayOrEmpty<WarehouseBinLocation>(res);
  },

  async createWarehouseBin(bin: Partial<WarehouseBinLocation>): Promise<{
    success: boolean;
    bin: WarehouseBinLocation;
    message: string;
  }> {
    const res = await fetchApi('/api/admin/warehouse/bins', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(bin),
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.error || 'Failed to create warehouse bin');
    }
    return res.json();
  },

  async updateWarehouseBin(id: string, updates: Partial<WarehouseBinLocation>): Promise<{
    success: boolean;
    bin: WarehouseBinLocation;
    message: string;
  }> {
    const res = await fetchApi(`/api/admin/warehouse/bins/${encodeURIComponent(id)}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(updates),
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.error || 'Failed to update warehouse bin');
    }
    return res.json();
  },

  async getWarehouseRoutes(): Promise<WarehouseMultiStepRoute[]> {
    const res = await fetchApi('/api/admin/warehouse/routes');
    return parseArrayOrEmpty<WarehouseMultiStepRoute>(res);
  },

  async updateWarehouseRoute(id: string, updates: Partial<WarehouseMultiStepRoute>): Promise<{
    success: boolean;
    route: WarehouseMultiStepRoute;
    message: string;
  }> {
    const res = await fetchApi(`/api/admin/warehouse/routes/${encodeURIComponent(id)}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(updates),
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.error || 'Failed to update warehouse route');
    }
    return res.json();
  },

  async getInvoiceTrackingSettings(): Promise<{
    displayLotsOnInvoices: boolean;
    displaySerialExpiryOnDeliveryDocs: boolean;
    requireLotScanOnFulfillment: boolean;
  }> {
    const res = await fetchApi('/api/settings/invoice-tracking');
    if (!res.ok) {
      return {
        displayLotsOnInvoices: true,
        displaySerialExpiryOnDeliveryDocs: true,
        requireLotScanOnFulfillment: false,
      };
    }
    return res.json();
  },

  async getTrialBalance(params?: {
    storeId?: string;
    fromDate?: string;
    toDate?: string;
  }): Promise<TrialBalanceReport> {
    const qs = new URLSearchParams();
    if (params?.storeId && params.storeId !== 'ALL') qs.set('storeId', params.storeId);
    if (params?.fromDate) qs.set('fromDate', params.fromDate);
    if (params?.toDate) qs.set('toDate', params.toDate);
    const suffix = qs.toString() ? `?${qs.toString()}` : '';
    const res = await fetchApi(`/api/admin/accounting/trial-balance${suffix}`);
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.error || 'Failed to fetch trial balance');
    }
    return res.json();
  },

  async getAnalyticDepartments(): Promise<AnalyticDepartment[]> {
    const res = await fetchApi('/api/admin/accounting/analytic-departments');
    return parseArrayOrEmpty<AnalyticDepartment>(res);
  },

  async createAnalyticDepartment(payload: {
    code: string;
    name: string;
    manager?: string;
    annualBudgetIDR: number;
    actualCostIDR?: number;
    expectedRevenueIDR?: number;
    actualRevenueIDR?: number;
  }): Promise<{
    success: boolean;
    department: AnalyticDepartment;
    message: string;
  }> {
    const res = await fetchApi('/api/admin/accounting/analytic-departments', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.error || 'Failed to create cost center');
    }
    return res.json();
  },

  async updateAnalyticDepartment(id: string, updates: Partial<AnalyticDepartment>): Promise<{
    success: boolean;
    department: AnalyticDepartment;
    message: string;
  }> {
    const res = await fetchApi(`/api/admin/accounting/analytic-departments/${encodeURIComponent(id)}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(updates),
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.error || 'Failed to update analytic department');
    }
    return res.json();
  },

  async getMarginAnalysis(): Promise<ProductMarginRecord[]> {
    const res = await fetchApi('/api/admin/accounting/margin-analysis');
    return parseArrayOrEmpty<ProductMarginRecord>(res);
  },

  async getEnterpriseQuotations(): Promise<EnterpriseQuotation[]> {
    const res = await fetchApi('/api/admin/sales/quotations');
    return parseArrayOrEmpty<EnterpriseQuotation>(res);
  },

  async createEnterpriseQuotation(payload: Partial<EnterpriseQuotation>): Promise<{
    success: boolean;
    quotation: EnterpriseQuotation;
    message: string;
  }> {
    const res = await fetchApi('/api/admin/sales/quotations', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.error || 'Failed to create quotation');
    }
    return res.json();
  },

  async signEnterpriseQuotation(id: string, payload: { signedBy: string; signatureDataUrl?: string }): Promise<{
    success: boolean;
    quotation: EnterpriseQuotation;
    message: string;
  }> {
    const res = await fetchApi(`/api/admin/sales/quotations/${encodeURIComponent(id)}/sign`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.error || 'Failed to sign quotation');
    }
    return res.json();
  },

  async convertQuotationToOrder(id: string): Promise<{
    success: boolean;
    order: any;
    quotation: EnterpriseQuotation;
    message: string;
  }> {
    const res = await fetchApi(`/api/admin/sales/quotations/${encodeURIComponent(id)}/convert-to-order`, {
      method: 'POST',
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.error || 'Failed to convert quotation to order');
    }
    return res.json();
  },

  // -------------------------------------------------------------
  // GROCERY MODULE: Return-to-Vendor (RTV) & Vendor Credit Notes
  // -------------------------------------------------------------
  async getVendorCreditNotes(storeId?: string): Promise<VendorCreditNote[]> {
    try {
      const res = await fetchApi(`/api/admin/vendor-credit-notes${storeId && storeId !== 'ALL' ? `?storeId=${encodeURIComponent(storeId)}` : ''}`);
      if (res.ok) return await res.json();
    } catch {}
    return MOCK_VENDOR_CREDIT_NOTES;
  },

  async createVendorCreditNote(payload: Partial<VendorCreditNote>): Promise<{
    success: boolean;
    creditNote: VendorCreditNote;
    journalEntryId: string;
    message: string;
  }> {
    const res = await fetchApi('/api/admin/vendor-credit-notes', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.error || 'Failed to generate Return-to-Vendor credit note');
    }
    return res.json();
  },

  async applyCreditNoteToBill(creditNoteId: string, vendorBillId: string): Promise<{
    success: boolean;
    creditNote: VendorCreditNote;
    vendorBill: any;
    message: string;
  }> {
    const res = await fetchApi(`/api/admin/vendor-credit-notes/${encodeURIComponent(creditNoteId)}/apply`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ vendorBillId }),
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.error || 'Failed to apply vendor credit note to bill');
    }
    return res.json();
  },

  // -------------------------------------------------------------
  // GROCERY MODULE: Dynamic Markdown Engine
  // -------------------------------------------------------------
  async getDynamicMarkdownConfig(): Promise<DynamicMarkdownConfig> {
    try {
      const res = await fetchApi('/api/admin/markdown-rules');
      if (res.ok) return await res.json();
    } catch {}
    return DEFAULT_MARKDOWN_CONFIG;
  },

  async saveDynamicMarkdownConfig(config: DynamicMarkdownConfig): Promise<{
    success: boolean;
    config: DynamicMarkdownConfig;
    message: string;
  }> {
    const res = await fetchApi('/api/admin/markdown-rules', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(config),
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.error || 'Failed to save dynamic markdown rules');
    }
    return res.json();
  },

  async applyDynamicBatchMarkdowns(
    batchIds: string[],
    discountPercentOverride?: number
  ): Promise<{
    success: boolean;
    appliedCount: number;
    skippedExpiredCount?: number;
    createdDynamicSkus?: Array<{
      dynamicSku: string;
      originalSku: string;
      batchId: string;
      lotNumber: string;
      productName: string;
      discountPercent: number;
      markdownPrice: number;
      currentStock: number;
    }>;
    message: string;
  }> {
    const res = await fetchApi('/api/admin/markdown-rules/apply-batches', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        batchIds,
        ...(typeof discountPercentOverride === 'number' ? { discountPercentOverride } : {}),
      }),
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.error || 'Failed to apply markdown prices to POS & Storefront');
    }
    return res.json();
  },

  // -------------------------------------------------------------
  // MODULE 14: ENTERPRISE B2B WHOLESALE & GIRO APIS
  // -------------------------------------------------------------
  async getB2BCustomers(): Promise<B2BCustomer[]> {
    const res = await fetchApi('/api/b2b/customers');
    if (res.status === 401 || res.status === 403) {
      return [];
    }
    if (!res.ok) {
      const { INITIAL_B2B_CUSTOMERS } = await import('../data/b2bWholesaleData.ts');
      return INITIAL_B2B_CUSTOMERS;
    }
    return res.json().catch(async () => {
      const { INITIAL_B2B_CUSTOMERS } = await import('../data/b2bWholesaleData.ts');
      return INITIAL_B2B_CUSTOMERS;
    });
  },

  async createB2BCustomer(payload: {
    code?: string;
    name?: string;
    companyName: string;
    branchId?: string;
    tier?: 'warung_retailer' | 'agen_grosir' | 'horeca';
    creditLimit?: number;
    contactPerson?: string;
    phone?: string;
    email?: string;
    address?: string;
    npwp?: string;
    paymentTerms?: string;
    paymentTermsAllowed?: Array<'cash' | 'net7' | 'net14' | 'net30' | 'giro' | 'transfer_proof'>;
  }): Promise<{ success: boolean; customer: B2BCustomer; message: string }> {
    const res = await fetchApi('/api/b2b/customers', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    return parseJsonOrThrow(res, 'Gagal mendaftarkan pelanggan B2B');
  },

  async updateB2BCustomer(customerId: string, update: Partial<B2BCustomer>): Promise<B2BCustomer> {
    const res = await fetchApi(`/api/b2b/customers/${encodeURIComponent(customerId)}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(update),
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.error || 'Failed to update customer profile');
    }
    return res.json();
  },

  async getSuppliers(params?: {
    search?: string;
    isActive?: boolean;
    isConsignment?: boolean;
  }): Promise<{ success: boolean; suppliers: SupplierMasterRecord[]; total: number }> {
    const sp = new URLSearchParams();
    if (params?.search) sp.set('search', params.search);
    if (params?.isActive !== undefined) sp.set('isActive', String(params.isActive));
    if (params?.isConsignment !== undefined) sp.set('isConsignment', String(params.isConsignment));
    const qs = sp.toString() ? `?${sp.toString()}` : '';
    const res = await fetchApi(`/api/admin/suppliers${qs}`);
    return parseJsonOrThrow(res, 'Gagal memuat master supplier');
  },

  async createSupplier(payload: {
    code?: string;
    name: string;
    npwpNik?: string;
    phone?: string;
    email?: string;
    address?: string;
    defaultPaymentTerms?: SupplierMasterRecord['defaultPaymentTerms'];
    isConsignment?: boolean;
    isActive?: boolean;
  }): Promise<{ success: boolean; supplier: SupplierMasterRecord; message: string }> {
    const res = await fetchApi('/api/admin/suppliers', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    return parseJsonOrThrow(res, 'Gagal menambah master supplier');
  },

  async updateSupplier(
    id: string,
    payload: Partial<{
      code: string;
      name: string;
      npwpNik: string;
      phone: string;
      email: string;
      address: string;
      defaultPaymentTerms: SupplierMasterRecord['defaultPaymentTerms'];
      isConsignment: boolean;
      isActive: boolean;
    }>
  ): Promise<{ success: boolean; supplier: SupplierMasterRecord; message: string }> {
    const res = await fetchApi(`/api/admin/suppliers/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    return parseJsonOrThrow(res, 'Gagal memperbarui master supplier');
  },

  async getB2BProducts(): Promise<WholesaleProduct[]> {
    const res = await fetchApi('/api/b2b/products');
    if (res.status === 401 || res.status === 403) {
      return [];
    }
    if (!res.ok) {
      const { WHOLESALE_PRODUCTS } = await import('../data/b2bWholesaleData.ts');
      return WHOLESALE_PRODUCTS;
    }
    return res.json().catch(async () => {
      const { WHOLESALE_PRODUCTS } = await import('../data/b2bWholesaleData.ts');
      return WHOLESALE_PRODUCTS;
    });
  },

  async getPWPRules(): Promise<PWPRule[]> {
    const res = await fetchApi('/api/b2b/pwp-rules');
    if (res.status === 401 || res.status === 403) {
      return [];
    }
    if (!res.ok) {
      const { INITIAL_PWP_RULES } = await import('../data/b2bWholesaleData.ts');
      return INITIAL_PWP_RULES;
    }
    return res.json().catch(async () => {
      const { INITIAL_PWP_RULES } = await import('../data/b2bWholesaleData.ts');
      return INITIAL_PWP_RULES;
    });
  },

  async getB2BOrders(): Promise<B2BWholesaleOrder[]> {
    const res = await fetchApi('/api/b2b/orders');
    if (res.status === 401 || res.status === 403) {
      return [];
    }
    if (!res.ok) {
      const { INITIAL_B2B_ORDERS } = await import('../data/b2bWholesaleData.ts');
      return INITIAL_B2B_ORDERS;
    }
    return res.json().catch(async () => {
      const { INITIAL_B2B_ORDERS } = await import('../data/b2bWholesaleData.ts');
      return INITIAL_B2B_ORDERS;
    });
  },

  async checkoutB2BOrder(payload: {
    customerId: string;
    items: B2BCartItem[];
    paymentMethod: 'term_net7' | 'term_net14' | 'term_net30' | 'bilyet_giro' | 'transfer_verification' | 'instant_va';
    giroDetails?: {
      giroNumber: string;
      bankName: string;
      clearingDueDate: string;
      nominal: number;
    };
    transferProofUrl?: string;
  }): Promise<{
    success: boolean;
    order: B2BWholesaleOrder;
    message: string;
    requiresApproval?: boolean;
    journalEntryIds: string[];
    customerUpdated: B2BCustomer;
  }> {
    const res = await fetchApi('/api/b2b/checkout', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.error || 'B2B Wholesale checkout failed');
    }
    return res.json();
  },

  async getGiroRecords(): Promise<GiroPaymentRecord[]> {
    const res = await fetchApi('/api/b2b/giro-records');
    if (res.status === 401 || res.status === 403) {
      return [];
    }
    if (!res.ok) {
      const { INITIAL_GIRO_RECORDS } = await import('../data/b2bWholesaleData.ts');
      return INITIAL_GIRO_RECORDS;
    }
    return res.json().catch(async () => {
      const { INITIAL_GIRO_RECORDS } = await import('../data/b2bWholesaleData.ts');
      return INITIAL_GIRO_RECORDS;
    });
  },

  async clearGiro(giroId: string): Promise<{
    success: boolean;
    giro: GiroPaymentRecord;
    journalEntryIds: string[];
    message: string;
  }> {
    const res = await fetchApi(`/api/b2b/giro/${encodeURIComponent(giroId)}/clear`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.error || 'Failed to clear Bilyet Giro');
    }
    return res.json();
  },

  async bounceGiro(giroId: string, reason?: string): Promise<{
    success: boolean;
    giro: GiroPaymentRecord;
    customer: B2BCustomer;
    penaltyFee: number;
    journalEntryIds: string[];
    message: string;
  }> {
    const res = await fetchApi(`/api/b2b/giro/${encodeURIComponent(giroId)}/bounce`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ reason }),
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.error || 'Failed to process bounced Giro');
    }
    return res.json();
  },

  // -------------------------------------------------------------
  // MODULE 15: INDONESIAN REGULATORY COMPLIANCE SUITE
  // -------------------------------------------------------------
  async getComplianceRmaList(storeId?: string): Promise<CustomerRmaRecord[]> {
    const params = new URLSearchParams();
    if (storeId && storeId !== 'ALL' && storeId !== 'CONSOLIDATED') params.append('storeId', storeId);
    const res = await fetchApi(`/api/admin/compliance/rma?${params.toString()}`);
    if (!res.ok) return [];
    return res.json().catch(() => []);
  },

  async getComplianceRmaSources(): Promise<{
    posReceipts: Array<any>;
    b2cOrders: Array<any>;
    b2bOrders: Array<any>;
  }> {
    const res = await fetchApi('/api/admin/compliance/rma-sources');
    if (!res.ok) return { posReceipts: [], b2cOrders: [], b2bOrders: [] };
    return res.json().catch(() => ({ posReceipts: [], b2cOrders: [], b2bOrders: [] }));
  },

  async createComplianceRma(payload: {
    sourceChannel: RmaSourceChannel;
    sourceReferenceId: string;
    storeId?: string;
    storeName?: string;
    customerId?: string;
    customerName?: string;
    customerNpwpOrNik?: string;
    refundMethod: RmaRefundMethod;
    items: Array<{
      sku: string;
      productName: string;
      category?: string;
      quantity: number;
      unitPriceIDR: number;
      unitCostIDR?: number;
      disposition: RmaDisposition;
      lotNumber?: string;
      reason?: string;
    }>;
    notes?: string;
  }): Promise<{ success: boolean; rma: CustomerRmaRecord; message: string }> {
    const res = await fetchApi('/api/admin/compliance/rma', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.error || 'Failed to issue Customer RMA / Nota Retur');
    }
    return res.json();
  },

  async getComplianceRtvList(storeId?: string): Promise<VendorRtvDebitNote[]> {
    const params = new URLSearchParams();
    if (storeId && storeId !== 'ALL' && storeId !== 'CONSOLIDATED') params.append('storeId', storeId);
    const res = await fetchApi(`/api/admin/compliance/rtv?${params.toString()}`);
    if (!res.ok) return [];
    return res.json().catch(() => []);
  },

  async createComplianceRtv(payload: {
    grId?: string;
    goodsReceiptId?: string;
    poId?: string;
    vendorBillId?: string;
    qcInspectionId?: string;
    supplierId?: string;
    supplierName?: string;
    supplierNpwp?: string;
    storeId?: string;
    storeName?: string;
    sku: string;
    productName?: string;
    lotNumber?: string;
    quantityReturned: number;
    unit?: string;
    unitCostIDR?: number;
    reason?: string;
  }): Promise<{ success: boolean; rtv: VendorRtvDebitNote; message: string }> {
    const res = await fetchApi('/api/admin/compliance/rtv', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.error || 'Failed to generate RTV Debit Note');
    }
    return res.json();
  },

  async getBlindOpnameSheets(storeId?: string): Promise<BlindOpnameSheet[]> {
    const params = new URLSearchParams();
    if (storeId && storeId !== 'ALL' && storeId !== 'CONSOLIDATED') params.append('storeId', storeId);
    const res = await fetchApi(`/api/admin/compliance/blind-opname?${params.toString()}`);
    if (!res.ok) return [];
    return res.json().catch(() => []);
  },

  async generateBlindOpnameSheet(payload: {
    warehouseHub: 'CDC' | 'DARK_STORE' | 'RETAIL_FRONT';
    storeId?: string;
    zoneFilter?: string;
  }): Promise<{ success: boolean; sheet: BlindOpnameSheet; message: string }> {
    const res = await fetchApi('/api/admin/compliance/blind-opname/generate', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.error || 'Failed to generate Blind Cycle Count sheet');
    }
    return res.json();
  },

  async submitBlindOpnameCounts(
    sheetId: string,
    payload: {
      counts: Array<{ sku: string; countedQty: number; countedLotNumber?: string; notes?: string }>;
      submittedBy?: string;
    }
  ): Promise<{ success: boolean; sheet: BlindOpnameSheet; approvalRequestId: string; message: string }> {
    const res = await fetchApi(`/api/admin/compliance/blind-opname/${encodeURIComponent(sheetId)}/submit`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.error || 'Failed to submit blind opname counts');
    }
    return res.json();
  },

  async approveBlindOpnameSheet(
    sheetId: string,
    action: 'APPROVED' | 'REJECTED',
    approverNotes?: string
  ): Promise<{ success: boolean; sheet: BlindOpnameSheet; glVoucherIds?: string[]; message: string }> {
    const res = await fetchApi(`/api/admin/compliance/blind-opname/${encodeURIComponent(sheetId)}/approve`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action, approverNotes }),
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.error || 'Failed to process blind opname approval');
    }
    return res.json();
  },

  async scanIncrementStocktake(
    stocktakeId: string,
    payload: {
      barcode?: string;
      sku?: string;
      lotNumber?: string;
      deltaQty?: number;
      mode?: 'add' | 'set';
      storeId?: string;
      countedLotNumber?: string;
      notes?: string;
    }
  ): Promise<{
    success: boolean;
    stocktakeId: string;
    sheetNumber?: string;
    storeId: string;
    sku: string;
    batchId?: string;
    productName: string;
    unit: string;
    previousQty: number;
    countedQty: number;
    deltaApplied: number;
    blindMasked: boolean;
    liveStockMutated: boolean;
    sheet?: BlindOpnameSheet;
    message: string;
  }> {
    const res = await fetchApi(`/api/admin/inventory/stocktakes/${encodeURIComponent(stocktakeId)}/scan-increment`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error((data as any)?.error || 'Failed to record stocktake barcode scan');
    }
    return data;
  },

  async getActivePosShift(storeId: string): Promise<{ activeShift: PosRegisterShiftSession | null }> {
    const params = new URLSearchParams({ storeId });
    const res = await fetchApi(`/api/pos/shifts/active?${params.toString()}`);
    if (!res.ok) return { activeShift: null };
    return res.json().catch(() => ({ activeShift: null }));
  },

  async getPosShiftHistory(storeId?: string): Promise<PosRegisterShiftSession[]> {
    const params = new URLSearchParams();
    if (storeId && storeId !== 'ALL' && storeId !== 'CONSOLIDATED') params.append('storeId', storeId);
    const res = await fetchApi(`/api/pos/shifts/history?${params.toString()}`);
    if (!res.ok) return [];
    return res.json().catch(() => []);
  },

  async openPosShift(payload: {
    storeId: string;
    branchId?: string;
    storeName: string;
    registerId?: string;
    shiftName?: string;
    openingPettyCashIDR?: number;
    openingFloatIDR: number;
    cashierName?: string;
    clientTimestampIso?: string;
  }): Promise<{ success: boolean; shift: PosRegisterShiftSession; message: string }> {
    const res = await fetchApi('/api/pos/shifts/open', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.error || 'Failed to open POS shift');
    }
    return res.json();
  },

  async closePosShift(payload: {
    shiftId?: string;
    storeId: string;
    denominations?: PosShiftDenominationCount[];
    actualClosingCashIDR?: number;
    countedQrisBatchIDR?: number;
    countedEdcBatchIDR?: number;
    notes?: string;
  }): Promise<{
    success: boolean;
    shift: PosRegisterShiftSession;
    zReportNumber: string;
    expectedCashIDR?: number;
    actualClosingCashIDR?: number;
    cashVarianceIDR?: number;
    message: string;
  }> {
    const res = await fetchApi('/api/pos/shifts/close', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.error || 'Failed to close POS shift and generate Z-Report');
    }
    return res.json();
  },

  async getSkuTaxRules(): Promise<SkuTaxRule[]> {
    const res = await fetchApi('/api/admin/compliance/sku-tax-rules');
    if (!res.ok) return [];
    return res.json().catch(() => []);
  },

  async updateSkuTaxRule(payload: {
    sku: string;
    taxCategory: IndonesianTaxCategory;
    taxRatePercent?: number;
    b2cTaxInclusive?: boolean;
    b2bTaxExclusive?: boolean;
  }): Promise<{ success: boolean; rules: SkuTaxRule[]; message: string }> {
    const res = await fetchApi('/api/admin/compliance/sku-tax-rules', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.error || 'Failed to update SKU tax rule');
    }
    return res.json();
  },

  async validateNpwpOrNik(
    npwpOrNik: string,
    b2bCustomerId?: string
  ): Promise<{
    valid: boolean;
    type: 'NPWP_16' | 'NIK_16' | 'NPWP_15' | 'INVALID';
    cleanDigits: string;
    formatted: string;
    error?: string;
  }> {
    const res = await fetchApi('/api/admin/compliance/validate-npwp', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ npwpOrNik, b2bCustomerId }),
    });
    return res.json();
  },

  async getCoretaxExport(): Promise<{
    generatedAt: string;
    summary: {
      totalRows: number;
      totalPpnKeluaranIDR: number;
      totalNotaReturPpnIDR: number;
      b2bMissingNpwpCount: number;
      sembakoExemptCount?: number;
      standardPpnCount?: number;
      pphTotalWithheldIDR?: number;
    };
    rows: CoretaxExportRow[];
    csvContent: string;
    xmlContent: string;
  }> {
    const res = await fetchApi('/api/admin/accounting/coretax-export');
    if (!res.ok) {
      throw new Error('Failed to compile Coretax / e-Faktur DJP export');
    }
    return res.json();
  },

  // -------------------------------------------------------------
  // REAL-TIME ENTERPRISE NOTIFICATION CENTER APIS
  // -------------------------------------------------------------
  async getAdminNotifications(): Promise<{
    notifications: EnterpriseNotification[];
    unreadCount: number;
  }> {
    const res = await fetchApi('/api/admin/notifications');
    if (!res.ok) {
      return { notifications: [], unreadCount: 0 };
    }
    return res.json().catch(() => ({ notifications: [], unreadCount: 0 }));
  },

  async markNotificationsRead(payload: {
    id?: string;
    markAll?: boolean;
  }): Promise<{
    success: boolean;
    notifications: EnterpriseNotification[];
    unreadCount: number;
  }> {
    const res = await fetchApi('/api/admin/notifications/mark-read', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.error || 'Failed to mark notifications as read');
    }
    return res.json();
  },

  async clearAdminNotifications(payload?: { onlyRead?: boolean }): Promise<{
    success: boolean;
    notifications: EnterpriseNotification[];
    unreadCount: number;
  }> {
    const res = await fetchApi('/api/admin/notifications/clear', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload || { onlyRead: true }),
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.error || 'Failed to clear notifications');
    }
    return res.json();
  },

  // -------------------------------------------------------------
  // EDITABLE OUTLET / BRANCH PROFILES & QUOTA + MULTI-BRANCH MONITOR
  // -------------------------------------------------------------
  async getAdminOutlets(): Promise<{
    success: boolean;
    outlets: StoreOutletSchedule[];
    quota: { activeOutlets: number; maxAllowedOutlets: number; remainingSlots: number };
    branchOptions: Array<{ storeId: string; storeName: string; hubType: string }>;
  }> {
    const res = await fetchApi('/api/admin/settings/outlets');
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error(data.error || 'Failed to load outlet profiles');
    }
    return data;
  },

  async getAdminCompanies(): Promise<{
    success: boolean;
    companies: CompanyProfile[];
    primaryCompany: CompanyPublicBranding | null;
  }> {
    const res = await fetchApi('/api/admin/companies');
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error(data.error || 'Failed to load master companies');
    }
    return data;
  },

  async createAdminCompany(
    payload: Omit<CompanyProfile, 'id' | 'createdAt' | 'updatedAt'>
  ): Promise<{
    success: boolean;
    company: CompanyProfile;
    companies: CompanyProfile[];
    primaryCompany: CompanyPublicBranding | null;
    message: string;
  }> {
    const res = await fetchApi('/api/admin/companies', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error(data.error || 'Gagal membuat perusahaan baru');
    }
    return data;
  },

  async updateAdminCompany(
    id: string,
    patch: Partial<CompanyProfile>
  ): Promise<{
    success: boolean;
    company: CompanyProfile;
    companies: CompanyProfile[];
    primaryCompany: CompanyPublicBranding | null;
    message: string;
  }> {
    const res = await fetchApi(`/api/admin/companies/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(patch),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error(data.error || 'Gagal memperbarui perusahaan');
    }
    return data;
  },

  async createAdminOutlet(payload: {
    parentCompanyId?: string;
    branchPartnerName?: string;
    branchCode: string;
    name: string;
    outletType: OutletType;
    address: string;
    city: string;
    district?: string;
    phone: string;
    receiptHeaderNote?: string;
    targetDailyOmzetIDR?: number;
    openTime?: string;
    closeTime?: string;
    timezone?: 'WIB' | 'WITA' | 'WIT';
    isActive?: boolean;
  }): Promise<{
    success: boolean;
    outlet: StoreOutletSchedule;
    outlets: StoreOutletSchedule[];
    companies?: CompanyProfile[];
    quota: { activeOutlets: number; maxAllowedOutlets: number; remainingSlots: number };
    branchOptions: Array<{ storeId: string; storeName: string; hubType: string }>;
    message: string;
  }> {
    const res = await fetchApi('/api/admin/settings/outlets', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error(data.error || 'Gagal membuat profil outlet baru');
    }
    return data;
  },

  async updateAdminOutlet(
    id: string,
    patch: Partial<{
      parentCompanyId: string;
      branchPartnerName: string;
      branchCode: string;
      name: string;
      storeName: string;
      outletType: OutletType;
      address: string;
      city: string;
      district: string;
      phone: string;
      receiptHeaderNote: string;
      targetDailyOmzetIDR: number;
      openTime: string;
      closeTime: string;
      timezone: 'WIB' | 'WITA' | 'WIT';
      isActive: boolean;
    }>
  ): Promise<{
    success: boolean;
    outlet: StoreOutletSchedule;
    outlets: StoreOutletSchedule[];
    companies?: CompanyProfile[];
    quota: { activeOutlets: number; maxAllowedOutlets: number; remainingSlots: number };
    branchOptions: Array<{ storeId: string; storeName: string; hubType: string }>;
    message: string;
  }> {
    const res = await fetchApi(`/api/admin/settings/outlets/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(patch),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error(data.error || 'Gagal memperbarui profil outlet');
    }
    return data;
  },

  async deleteAdminOutlet(id: string): Promise<{
    success: boolean;
    action: 'DELETED';
    storeId: string;
    storeName?: string;
    outlets?: StoreOutletSchedule[];
    companies?: CompanyProfile[];
    quota?: { activeOutlets: number; maxAllowedOutlets: number; remainingSlots: number };
    branchOptions?: Array<{ storeId: string; storeName: string; hubType: string }>;
    message: string;
  }> {
    const res = await fetchApi(`/api/admin/settings/outlets/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      const err = new Error(data.error || 'Gagal menghapus cabang') as Error & {
        status?: number;
        code?: string;
        canArchive?: boolean;
        totalTransactions?: number;
        transactionCounts?: Record<string, number>;
      };
      err.status = res.status;
      err.code = data.code;
      err.canArchive = data.canArchive;
      err.totalTransactions = data.totalTransactions;
      err.transactionCounts = data.transactionCounts;
      throw err;
    }
    return data;
  },

  async getBranchMonitor(): Promise<BranchMonitorResponse> {
    const res = await fetchApi('/api/admin/settings/branch-monitor');
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.error || 'Failed to load multi-branch network monitor');
    }
    return res.json();
  },

  async confirmBranchArrival(payload: {
    type: 'TRANSFER' | 'PO';
    id: string;
  }): Promise<ConfirmArrivalResponse> {
    const res = await fetchApi('/api/admin/settings/confirm-arrival', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error(data.error || 'Failed to confirm incoming delivery arrival');
    }
    return data;
  },

  async getOperatorAssignments(): Promise<{
    assignments: OperatorBranchAssignment[];
    branchOptions: { storeId: string; storeName: string; hubType: string }[];
  }> {
    const res = await fetchApi('/api/admin/settings/operator-assignments');
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error(data.error || 'Failed to load operator branch assignments');
    }
    return data;
  },

  async updateOperatorAssignment(payload: {
    userId: string;
    storeId?: string;
    userRole?: UserRole;
    isActive?: boolean;
    loginPin?: string;
  }): Promise<{
    success: boolean;
    message: string;
    assignments: OperatorBranchAssignment[];
    updatedProfile: StaffShiftSession;
    currentSession: StaffShiftSession;
    availableProfiles: StaffShiftSession[];
  }> {
    const res = await fetchApi('/api/admin/settings/operator-assignments', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error(data.error || 'Failed to update operator branch assignment');
    }
    if (data?.currentSession) {
      setApiOperatorContext(data.currentSession);
    }
    return data;
  },

  async getSystemUsers(): Promise<{
    success: boolean;
    users: SystemUserAccount[];
    branchOptions: Array<{ storeId: string; storeName: string; hubType: string }>;
    quota?: {
      activeUsers: number;
      totalUsers: number;
      maxAllowedUsers: number;
      remainingSlots: number;
    };
  }> {
    const res = await fetchApi('/api/admin/settings/users');
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error(data.error || 'Gagal memuat daftar user & hak akses modul');
    }
    return data;
  },

  async createSystemUser(payload: {
    fullName: string;
    username: string;
    email: string;
    password: string;
    roleCode: DivisionRoleCode;
    branchId: string;
    isActive?: boolean;
    supervisorPin?: string;
    viewCost?: boolean;
    hideFinancialCost?: boolean;
    defaultLandingTab?: string;
    modulePermissions?: ModulePermissionsMap;
  }): Promise<{
    success: boolean;
    message: string;
    user: SystemUserAccount;
    users: SystemUserAccount[];
    quota?: {
      activeUsers: number;
      totalUsers: number;
      maxAllowedUsers: number;
      remainingSlots: number;
    };
  }> {
    const res = await fetchApi('/api/admin/settings/users', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error(data.error || 'Gagal membuat akun user baru');
    }
    return data;
  },

  async updateSystemUser(
    id: string,
    patch: {
      fullName?: string;
      username?: string;
      email?: string;
      password?: string;
      roleCode?: DivisionRoleCode;
      branchId?: string;
      isActive?: boolean;
      supervisorPin?: string;
      viewCost?: boolean;
      hideFinancialCost?: boolean;
      defaultLandingTab?: string;
      modulePermissions?: ModulePermissionsMap;
    }
  ): Promise<{
    success: boolean;
    message: string;
    user: SystemUserAccount;
    users: SystemUserAccount[];
    quota?: {
      activeUsers: number;
      totalUsers: number;
      maxAllowedUsers: number;
      remainingSlots: number;
    };
  }> {
    const res = await fetchApi(`/api/admin/settings/users/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(patch),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error(data.error || 'Gagal memperbarui akun user');
    }
    return data;
  },

  async resetDemoData(): Promise<{
    success: boolean;
    timestamp: string;
    batchesCount: number;
    message: string;
  }> {
    const res = await fetchApi('/api/admin/system/reset-demo-data', {
      method: 'POST',
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.error || 'Failed to reset demo data');
    }
    return res.json();
  },

  async downloadSystemBackup(): Promise<{ blob: Blob; filename: string }> {
    const res = await fetchApi('/api/admin/system/backup', {
      method: 'GET',
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      const errorObj: any = new Error(err.error || 'Failed to export system backup');
      if (err.code) errorObj.code = err.code;
      if (err.diagnosticReport) errorObj.diagnosticReport = err.diagnosticReport;
      throw errorObj;
    }
    const disposition = res.headers.get('Content-Disposition') || '';
    const match = /filename="?([^"]+)"?/i.exec(disposition);
    const today = new Date().toISOString().slice(0, 10);
    const filename = match?.[1] || `.grocematrix-backup-${today}.json`;
    const blob = await res.blob();
    return { blob, filename };
  },

  async restoreSystemSnapshot(snapshot: Record<string, unknown>): Promise<{
    success: boolean;
    restoredAt: string;
    stats: {
      glEntries: number;
      batchesCount: number;
      coaAccounts: number;
    };
    message: string;
  }> {
    const res = await fetchApi('/api/admin/system/restore', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(snapshot),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      const errorObj: any = new Error(data.error || 'Failed to restore system snapshot');
      if (data.code) errorObj.code = data.code;
      if (data.diagnosticReport) errorObj.diagnosticReport = data.diagnosticReport;
      throw errorObj;
    }
    return data;
  },

  async initProductionStore(): Promise<{
    success: boolean;
    timestamp: string;
    isCleanProductionMode: boolean;
    trialGovernance?: TrialGovernanceStatusSnapshot;
    stats: {
      coa1040BalanceIDR: number;
      glEntries: number;
      batchesCount: number;
      coaAccountsPreserved: number;
      rbacUsersPreserved: number;
    };
    message: string;
  }> {
    const res = await fetchApi('/api/admin/system/init-production', {
      method: 'POST',
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error(data.error || 'Failed to initialize clean production store');
    }
    return data;
  },

  async getCommunicationGateway(): Promise<{
    config: CommunicationGatewayConfig;
    logs: CommunicationDispatchLog[];
    canEdit: boolean;
  }> {
    const res = await fetchApi('/api/admin/settings/communication-gateway');
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error(data.error || 'Failed to load communication gateway configuration');
    }
    return data;
  },

  async saveCommunicationGateway(
    config: CommunicationGatewayConfig
  ): Promise<{
    success: boolean;
    message: string;
    config: CommunicationGatewayConfig;
  }> {
    const res = await fetchApi('/api/admin/settings/communication-gateway', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(config),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error(data.error || 'Failed to save communication gateway configuration');
    }
    return data;
  },

  async testEmailGateway(payload?: {
    recipientEmail?: string;
  }): Promise<{
    success: boolean;
    message: string;
    log: CommunicationDispatchLog;
  }> {
    const res = await fetchApi('/api/admin/communications/test-email', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload || {}),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error(data.error || 'Failed to test SMTP connection');
    }
    return data;
  },

  async testWhatsappGateway(payload: {
    recipientPhone: string;
    recipientName?: string;
  }): Promise<{
    success: boolean;
    message: string;
    waMeUrl?: string;
    log: CommunicationDispatchLog;
  }> {
    const res = await fetchApi('/api/admin/communications/test-whatsapp', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error(data.error || 'Failed to send test WhatsApp message');
    }
    return data;
  },

  async sendDocumentCommunication(
    payload: SendDocumentDispatchPayload
  ): Promise<SendDocumentDispatchResponse> {
    const res = await fetchApi('/api/admin/communications/send-document', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error(data.error || 'Failed to dispatch document');
    }
    return data;
  },

  // -------------------------------------------------------------
  // WAREHOUSE RACK TOPOLOGY, BULK CSV SKU/BATCH IMPORT & RACK BLIND OPNAME
  // -------------------------------------------------------------
  async getWarehouseRacks(storeId?: string): Promise<{
    racks: WarehouseRackConfig[];
  }> {
    const params = new URLSearchParams();
    if (storeId && storeId !== 'ALL' && storeId !== 'CONSOLIDATED') {
      params.append('storeId', storeId);
    }
    const qs = params.toString() ? `?${params.toString()}` : '';
    const res = await fetchApi(`/api/admin/warehouse/racks${qs}`);
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error(data.error || 'Failed to load warehouse rack topology');
    }
    return data;
  },

  async saveWarehouseRack(payload: {
    id?: string;
    rackBinCode: string;
    storeId: string;
    storageZone: WarehouseRackStorageZone;
    rotationPolicy: RackRotationPolicy;
    maxCapacity: number;
    rackHalalZone?: RackHalalZone;
    notes?: string;
  }): Promise<{
    success: boolean;
    rack: WarehouseRackConfig;
    racks: WarehouseRackConfig[];
    message: string;
  }> {
    const res = await fetchApi('/api/admin/warehouse/racks', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error(data.error || 'Failed to save warehouse rack configuration');
    }
    return data;
  },

  async assignSkuBatchToRack(payload: {
    storeId: string;
    sku: string;
    rackBinCode: string;
    rotationStrategy: RemovalStrategyType;
    batchId?: string;
  }): Promise<{
    success: boolean;
    message: string;
    rack: WarehouseRackConfig;
    updatedBatchesCount: number;
    removalStrategies: RemovalStrategyConfig;
  }> {
    const res = await fetchApi('/api/admin/warehouse/racks/assign', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error(data.error || 'Failed to assign SKU/batch to rack');
    }
    return data;
  },

  async importSkusCsv(payload: SkuCsvImportPayload): Promise<SkuCsvImportResult> {
    const res = await fetchApi('/api/admin/inventory/import-skus', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error(data.error || 'Failed to import SKUs and initial batches');
    }
    return data;
  },

  async getRackStocktakeSubmissions(storeId?: string): Promise<RackStocktakePendingSubmission[]> {
    const params = new URLSearchParams();
    if (storeId && storeId !== 'ALL' && storeId !== 'CONSOLIDATED') {
      params.append('storeId', storeId);
    }
    const qs = params.toString() ? `?${params.toString()}` : '';
    const res = await fetchApi(`/api/admin/inventory/stocktake/submissions${qs}`);
    const data = await res.json().catch(() => ([]));
    if (!res.ok) {
      throw new Error((data as any)?.error || 'Failed to load rack stocktake history');
    }
    return Array.isArray(data) ? data : [];
  },

  async commitRackStocktake(payload: RackStocktakeCommitPayload): Promise<RackStocktakeCommitResponse> {
    const opCtx = getApiOperatorContext();
    return executeHybridMutation({
      entityType: 'STOCK_OPNAME',
      payload: { ...payload, opnameKind: 'RACK_BLIND_STOCKTAKE' } as unknown as Record<string, unknown>,
      branchId: payload.storeId || opCtx?.storeId || 'ALL',
      userId: opCtx?.userId || 'STAFF',
      summary: `Blind Opname ${payload.rackBinCode || payload.storeId || ''}`,
      onlineExecute: async (clientMutationId) => {
        const res = await fetchApi('/api/admin/inventory/stocktake/commit', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'X-Client-Mutation-Id': clientMutationId,
          },
          body: JSON.stringify({ ...payload, client_mutation_id: clientMutationId }),
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) {
          throw new Error(data.error || 'Failed to commit rack blind stock opname');
        }
        return data;
      },
      buildOptimisticResult: (clientMutationId) => ({
        success: true,
        status: 'PENDING_APPROVAL',
        submissionId: `OPN-OFFLINE-${clientMutationId.slice(0, 8).toUpperCase()}`,
        message: 'Saved offline — Blind stock opname queued for Cloud SQL sync',
      } as unknown as RackStocktakeCommitResponse),
    });
  },

  // -------------------------------------------------------------
  // PUTAWAY, CROSS-DOCK, REPACK/BUNDLE, RECALL, CONSIGNMENT & SAFE DROP
  // -------------------------------------------------------------
  async getQcPutawaySuggestion(payload: {
    sku: string;
    storeId: string;
    qty?: number;
    lotNumber?: string;
    storageZone?: string;
    category?: string;
  }): Promise<PutawaySuggestionResponse> {
    const res = await fetchApi('/api/admin/qc/putaway-suggestion', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || 'Failed to compute directed putaway suggestion');
    return data;
  },

  async executeCrossDock(payload: CrossDockRequest): Promise<CrossDockResponse> {
    const res = await fetchApi('/api/admin/procurement/cross-dock', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || 'Cross-dock direct fulfillment failed');
    return data;
  },

  async executeRepackOrBundle(payload: RepackBundleRequest): Promise<RepackBundleResponse> {
    const res = await fetchApi('/api/admin/inventory/repack-bundle', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || 'Repack/Bundle operation failed');
    return data;
  },

  async getComplianceRecallTrace(lotNumber: string): Promise<ComplianceRecallTraceResponse> {
    const res = await fetchApi(`/api/admin/compliance/recall-trace/${encodeURIComponent(lotNumber)}`);
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || 'Failed to trace batch lot');
    return data;
  },

  async executeComplianceRecall(
    lotNumber: string,
    reason?: string
  ): Promise<{
    success: boolean;
    trace: ComplianceRecallTraceResponse;
    quarantinedBatchesCount: number;
    affectedUnits: number;
    message: string;
  }> {
    const res = await fetchApi(`/api/admin/compliance/recall-execute/${encodeURIComponent(lotNumber)}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ reason }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || 'Failed to execute batch recall freeze');
    return data;
  },

  async getConsignmentDashboard(
    storeId?: string,
    supplierName?: string
  ): Promise<{
    summary: {
      unsettledPayableIDR: number;
      settledTotalIDR: number;
      totalStoreCommissionIDR: number;
      totalUnsoldUnits: number;
      activeBatchesCount: number;
    };
    suppliers: string[];
    activeStock: InventoryBatch[];
    salesLedger: ConsignmentLedgerEntry[];
  }> {
    const params = new URLSearchParams();
    if (storeId && storeId !== 'ALL' && storeId !== 'CONSOLIDATED') params.append('storeId', storeId);
    if (supplierName && supplierName !== 'ALL') params.append('supplierName', supplierName);
    const qs = params.toString() ? `?${params.toString()}` : '';
    const res = await fetchApi(`/api/admin/accounting/consignment${qs}`);
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || 'Failed to load consignment ledger');
    return data;
  },

  async settleConsignmentSupplier(payload: {
    supplierName?: string;
    ledgerIds?: string[];
  }): Promise<{
    success: boolean;
    vendorBill: VendorBill;
    settledCount: number;
    totalPayableIDR: number;
    glVoucherIds: string[];
    message: string;
  }> {
    const res = await fetchApi('/api/admin/accounting/consignment/settle', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || 'Failed to settle consignment payables');
    return data;
  },

  async returnConsignmentStockRtv(payload: {
    batchId: string;
    quantity?: number;
    reason?: string;
  }): Promise<{
    success: boolean;
    batch: InventoryBatch;
    returnedQuantity: number;
    glImpactIDR: number;
    message: string;
  }> {
    const res = await fetchApi('/api/admin/accounting/consignment/rtv', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || 'Failed to return consignment stock');
    return data;
  },

  async getPosSafeDrops(storeId?: string, shiftId?: string): Promise<SafeDropRecord[]> {
    const params = new URLSearchParams();
    if (storeId && storeId !== 'ALL' && storeId !== 'CONSOLIDATED') params.append('storeId', storeId);
    if (shiftId) params.append('shiftId', shiftId);
    const qs = params.toString() ? `?${params.toString()}` : '';
    const res = await fetchApi(`/api/pos/safe-drops${qs}`);
    if (!res.ok) return [];
    return res.json().catch(() => []);
  },

  async createPosSafeDrop(payload: {
    storeId: string;
    shiftId?: string;
    amountIDR: number;
    supervisorName?: string;
    sealBagNumber?: string;
    notes?: string;
  }): Promise<{
    success: boolean;
    safeDrop: SafeDropRecord;
    shift: PosRegisterShiftSession;
    glVoucherIds: string[];
    message: string;
  }> {
    const res = await fetchApi('/api/pos/safe-drop', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || 'Failed to log POS safe drop');
    return data;
  },

  // =============================================================
  // STANDALONE CRM, LOYALTY & B2B CUSTOMER 360 ENDPOINTS
  // =============================================================
  async searchPosCrmMembers(q?: string): Promise<
    Array<{
      id: string;
      accountType: CrmAccountType;
      name: string;
      companyName?: string;
      phone: string;
      email: string;
      tier: CrmLoyaltyTier;
      pointsBalance: number;
      contractDiscountPct: number;
    }>
  > {
    const qs = q && q.trim() ? `?q=${encodeURIComponent(q.trim())}` : '';
    const res = await fetchApi(`/api/pos/crm-members${qs}`);
    if (!res.ok) return [];
    return res.json().catch(() => []);
  },

  async getCrmOverview(storeId?: string): Promise<CrmOverviewResponse> {
    const params = new URLSearchParams();
    if (storeId && storeId !== 'ALL' && storeId !== 'CONSOLIDATED') {
      params.append('storeId', storeId);
    }
    const qs = params.toString() ? `?${params.toString()}` : '';
    const res = await fetchApi(`/api/admin/crm/overview${qs}`);
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || 'Failed to load CRM & Loyalty 360 overview');
    return data;
  },

  async getCrmAccountHistory(id: string): Promise<{
    account: CrmAccount;
    posOrders: POSTransactionReceipt[];
    b2bOrders: B2BWholesaleOrder[];
    quotations: EnterpriseQuotation[];
    communications: CommunicationDispatchLog[];
    activities: CrmActivity[];
  }> {
    const res = await fetchApi(`/api/admin/crm/accounts/${encodeURIComponent(id)}/history`);
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || 'Failed to load customer 360 history');
    return data;
  },

  async createCrmAccount(payload: {
    accountType: CrmAccountType;
    name: string;
    companyName?: string;
    storeId?: string;
    phone: string;
    email?: string;
    npwp?: string;
    tier?: CrmLoyaltyTier;
    pointsBalance?: number;
    contractDiscountPct?: number;
    creditLimitIDR?: number;
    paymentTerms?: 'CASH' | 'NET_7' | 'NET_14' | 'NET_30';
    preferredCategories?: string[];
    notes?: string;
  }): Promise<{ success: boolean; account: CrmAccount; message: string }> {
    const res = await fetchApi('/api/admin/crm/accounts', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || 'Failed to create CRM account');
    return data;
  },

  async updateCrmAccount(
    id: string,
    payload: Partial<
      Pick<
        CrmAccount,
        | 'name'
        | 'companyName'
        | 'phone'
        | 'email'
        | 'npwp'
        | 'tier'
        | 'contractDiscountPct'
        | 'creditLimitIDR'
        | 'paymentTerms'
        | 'preferredCategories'
        | 'notes'
      >
    >
  ): Promise<{ success: boolean; account: CrmAccount; message: string }> {
    const res = await fetchApi(`/api/admin/crm/accounts/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || 'Failed to update CRM account');
    return data;
  },

  async createCrmDeal(payload: {
    title: string;
    crmAccountId?: string;
    companyName?: string;
    contactName?: string;
    contactPhone?: string;
    contactEmail?: string;
    storeId?: string;
    stage?: CrmDealStage;
    estimatedMonthlyValueIDR: number;
    nextActivity?: string;
    nextActivityDate?: string;
    notes?: string;
  }): Promise<{ success: boolean; deal: CrmDeal; message: string }> {
    const res = await fetchApi('/api/admin/crm/deals', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || 'Failed to create CRM deal');
    return data;
  },

  async updateCrmDealStage(
    id: string,
    stage: CrmDealStage
  ): Promise<{ success: boolean; deal: CrmDeal; onboardedAccount?: CrmAccount; message: string }> {
    const res = await fetchApi(`/api/admin/crm/deals/${encodeURIComponent(id)}/stage`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ stage }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || 'Failed to update deal stage');
    return data;
  },

  async convertCrmDealToQuotation(id: string): Promise<{
    success: boolean;
    deal: CrmDeal;
    quotation: EnterpriseQuotation;
    message: string;
  }> {
    const res = await fetchApi(`/api/admin/crm/deals/${encodeURIComponent(id)}/convert-quotation`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || 'Failed to convert deal to quotation');
    return data;
  },

  async createCrmActivity(payload: {
    crmAccountId?: string;
    dealId?: string;
    type: CrmActivity['type'];
    subject: string;
    outcome?: string;
  }): Promise<{ success: boolean; activity: CrmActivity; message: string }> {
    const res = await fetchApi('/api/admin/crm/activities', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || 'Failed to log CRM activity');
    return data;
  },

  async dispatchCrmCampaign(payload: {
    channel: 'email' | 'whatsapp' | 'both';
    segment?: CrmRfmSegment | 'ALL';
    accountIds?: string[];
    campaignTitle: string;
    messageTemplate: string;
    voucherCode?: string;
  }): Promise<{
    success: boolean;
    campaignRef: string;
    recipientCount: number;
    dispatchCount: number;
    waMeUrl?: string;
    logs: CommunicationDispatchLog[];
    message: string;
  }> {
    const res = await fetchApi('/api/admin/crm/campaigns/dispatch', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || 'Failed to dispatch CRM campaign');
    return data;
  },

  // -------------------------------------------------------------
  // SRM VENDOR SCORECARD, DIRECT PO & GOVERNANCE AUDIT TRAIL APIS
  // -------------------------------------------------------------
  async getVendorScorecard(params?: {
    grade?: string;
    q?: string;
  }): Promise<VendorScorecardResponse> {
    const qs = new URLSearchParams();
    if (params?.grade && params.grade !== 'ALL') qs.set('grade', params.grade);
    if (params?.q && params.q.trim()) qs.set('q', params.q.trim());
    const suffix = qs.toString() ? `?${qs.toString()}` : '';
    const res = await fetchApi(`/api/admin/procurement/vendor-scorecard${suffix}`);
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || 'Failed to load vendor scorecard metrics');
    return data;
  },

  async createDirectPurchaseOrder(payload: {
    storeId: string;
    supplierName: string;
    sku: string;
    quantity: number;
    bonusQty?: number;
    expectedDeliveryDate?: string;
    paymentTerms?: 'Net 30' | 'COD' | 'Advance Payment';
    notes?: string;
    isConsignment?: boolean;
    consignmentSupplierId?: string;
    consignmentSupplier?: string;
    consignmentCommissionPercent?: number;
    purchaseUom?: string;
    uomConversionFactor?: number;
    packUnitPrice?: number;
    unitCost?: number;
  }): Promise<{
    success: boolean;
    purchaseOrder: PurchaseOrder;
    requiresApproval?: boolean;
    approvalRequestId?: string;
    message?: string;
  }> {
    const res = await fetchApi('/api/admin/procurement/orders', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || 'Failed to create direct Purchase Order');
    return data;
  },

  async getSettingsAuditTrail(params?: {
    module?: string;
    q?: string;
  }): Promise<AuditTrailOverviewResponse> {
    const qs = new URLSearchParams();
    if (params?.module && params.module !== 'ALL') qs.set('module', params.module);
    if (params?.q && params.q.trim()) qs.set('q', params.q.trim());
    const suffix = qs.toString() ? `?${qs.toString()}` : '';
    const res = await fetchApi(`/api/admin/settings/audit-trail${suffix}`);
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || 'Failed to retrieve audit trail & operator KPIs');
    return data;
  },

  // -------------------------------------------------------------
  // SMART DEMAND FORECASTING & PROMOTIONAL VOUCHER RULES ENGINE
  // -------------------------------------------------------------
  async getDemandForecast(params?: {
    storeId?: string;
    horizon?: DemandForecastHorizon;
    profile?: DemandSeasonalityProfile;
  }): Promise<DemandForecastResponse> {
    const qs = new URLSearchParams();
    if (params?.storeId) qs.set('storeId', params.storeId);
    if (params?.horizon) qs.set('horizon', String(params.horizon));
    if (params?.profile) qs.set('profile', params.profile);
    const suffix = qs.toString() ? `?${qs.toString()}` : '';
    const res = await fetchApi(`/api/admin/procurement/demand-forecast${suffix}`);
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || 'Failed to compute smart demand forecast');
    return data;
  },

  async createSmartForecastPRs(payload: {
    storeId?: string;
    horizonDays?: DemandForecastHorizon;
    seasonalityProfile?: DemandSeasonalityProfile;
    items: Array<{ sku: string; quantity?: number; supplierName?: string }>;
  }): Promise<{
    success: boolean;
    purchaseRequests: PurchaseRequest[];
    message: string;
  }> {
    const res = await fetchApi('/api/admin/procurement/demand-forecast/create-pr', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || 'Failed to generate Smart Purchase Requests');
    return data;
  },

  async getCrmPromotions(): Promise<{
    promotions: PromotionRule[];
    stats: { activeCount: number; totalRedemptions: number; happyHourActiveCount: number };
  }> {
    const res = await fetchApi('/api/admin/crm/promotions');
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || 'Failed to load CRM promo & voucher rules');
    return data;
  },

  async saveCrmPromotion(rule: Partial<PromotionRule>): Promise<{
    success: boolean;
    rule: PromotionRule;
    message: string;
  }> {
    const res = await fetchApi('/api/admin/crm/promotions', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(rule),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || 'Failed to save promotional rule');
    return data;
  },

  async validatePosPromo(payload: {
    cartItems: Array<{ sku: string; name?: string; category?: string; quantity: number; unitPrice: number; lineTotal?: number; isPromoGimmick?: boolean }>;
    promoCode?: string;
    memberId?: string;
    memberTier?: string;
    simulateHappyHourActive?: boolean;
    storeId?: string;
  }): Promise<PosValidatePromoResponse> {
    const res = await fetchApi('/api/pos/validate-promo', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || 'Failed to validate promo / voucher');
    return data;
  },

  async updateInventorySkuPrice(payload: {
    sku: string;
    sellingPrice: number;
    wholesaleTiers?: WholesaleVolumeTier[];
  }): Promise<{
    success: boolean;
    item: InventoryItem;
    priceUpdatedAt: string;
    message: string;
  }> {
    const res = await fetchApi('/api/admin/inventory/sku-price', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || 'Failed to update SKU retail price');
    return data;
  },

  // -------------------------------------------------------------
  // INDONESIA ENTERPRISE PACK: KANVAS VAN-SELLING, KASBON & PPH 22/23
  // -------------------------------------------------------------
  async getKanvasLedger(): Promise<KanvasLedgerResponse> {
    const res = await fetchApi('/api/admin/crm/kanvas-ledger');
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || 'Failed to load Salesman Kanvas & Warung Kasbon ledger');
    return data;
  },

  async postKanvasLedgerAction(payload: {
    action: 'CREATE_ROUTE' | 'CREATE_KASBON' | 'COLLECT_PAYMENT' | 'MARK_REMINDER_SENT';
    salesmanName?: string;
    vehiclePlate?: string;
    routeArea?: string;
    outletCount?: number;
    dailyTargetIDR?: number;
    warungName?: string;
    ownerName?: string;
    phone?: string;
    creditLimitIDR?: number;
    outstandingBalanceIDR?: number;
    dueDate?: string;
    accountId?: string;
    amountIDR?: number;
  }): Promise<{
    success: boolean;
    route?: KanvasRouteRecord;
    account?: WarungKasbonAccount;
    effectivePaidIDR?: number;
    glEntryIds?: string[];
    ledger: KanvasLedgerResponse;
    message?: string;
  }> {
    const res = await fetchApi('/api/admin/crm/kanvas-ledger', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || 'Kanvas/Kasbon operation failed');
    return data;
  },

  async getPphWithholdings(): Promise<{
    records: PphWithholdingRecord[];
    summary: {
      totalPph22IDR: number;
      totalPph23IDR: number;
      totalWithheldIDR: number;
    };
  }> {
    const res = await fetchApi('/api/admin/accounting/pph-withholding');
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || 'Failed to load PPh 22/23 withholding ledger');
    return data;
  },

  async postPphWithholding(payload: {
    pphType: PphWithholdingType;
    counterpartyName: string;
    counterpartyNpwp?: string;
    invoiceRef: string;
    grossDppIDR: number;
    notes?: string;
  }): Promise<{
    success: boolean;
    record: PphWithholdingRecord;
    summary: {
      totalPph22IDR: number;
      totalPph23IDR: number;
      totalWithheldIDR: number;
    };
    message: string;
  }> {
    const res = await fetchApi('/api/admin/accounting/pph-withholding', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || 'Failed to record PPh 22/23 withholding tax');
    return data;
  },

  // -------------------------------------------------------------
  // PRECISION PACK: RETURNABLE CONTAINERS, DEBIT NOTES & SETTLEMENT RECONCILE
  // -------------------------------------------------------------
  async getReturnableContainers(params?: {
    storeId?: string;
    direction?: ReturnableDirection | 'ALL';
  }): Promise<{
    records: ReturnableContainerRecord[];
    summary: {
      totalIssuedUnits: number;
      totalReturnedUnits: number;
      totalOutstandingUnits: number;
      supplierHeldUnits?: number;
      customerDepositLiabilityIDR: number;
      supplierDepositAssetIDR: number;
    };
  }> {
    const qs = new URLSearchParams();
    if (params?.storeId && params.storeId !== 'ALL' && params.storeId !== 'CONSOLIDATED') {
      qs.set('storeId', params.storeId);
    }
    if (params?.direction && params.direction !== 'ALL') {
      qs.set('direction', params.direction);
    }
    const suffix = qs.toString() ? `?${qs.toString()}` : '';
    const res = await fetchApi(`/api/admin/inventory/returnable-containers${suffix}`);
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || 'Failed to load returnable containers ledger');
    return data;
  },

  async postReturnableContainer(payload: {
    action?: 'ISSUE' | 'RETURN';
    id?: string;
    storeId?: string;
    containerType?: string;
    containerLabel?: string;
    direction?: ReturnableDirection;
    counterpartyName?: string;
    referenceDoc?: string;
    settlementAccountCode?: '1010' | '1020' | '1200';
    qtyIssued?: number;
    qtyReturned?: number;
    depositPerUnitIDR?: number;
    notes?: string;
  }): Promise<{
    success: boolean;
    record: ReturnableContainerRecord;
    glEntryIds: string[];
    message: string;
  }> {
    const res = await fetchApi('/api/admin/inventory/returnable-containers', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || 'Returnable container transaction failed');
    return data;
  },

  async getSupplierDebitNotes(storeId?: string): Promise<SupplierDebitNote[]> {
    const qs =
      storeId && storeId !== 'ALL' && storeId !== 'CONSOLIDATED'
        ? `?storeId=${encodeURIComponent(storeId)}`
        : '';
    const res = await fetchApi(`/api/admin/procurement/debit-notes${qs}`);
    const data = await res.json().catch(() => ([]));
    if (!res.ok) throw new Error((data as any)?.error || 'Failed to load supplier debit notes');
    return Array.isArray(data) ? data : [];
  },

  async createSupplierDebitNote(payload: {
    storeId?: string;
    supplierName: string;
    category: SupplierDebitNoteCategory;
    sku?: string;
    vendorBillId?: string;
    amountIDR: number;
    description: string;
  }): Promise<{
    success: boolean;
    debitNote: SupplierDebitNote;
    glEntryIds: string[];
    message: string;
  }> {
    const res = await fetchApi('/api/admin/procurement/debit-notes', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || 'Failed to issue supplier debit note');
    return data;
  },

  async getSettlementReconcile(): Promise<SettlementReconcileResponse> {
    const res = await fetchApi('/api/admin/accounting/settlement-reconcile');
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || 'Failed to load QRIS / EDC clearing queue');
    return data;
  },

  async postSettlementReconcile(payload: {
    channel: 'QRIS' | 'EDC';
    grossAmountIDR?: number;
    mdrPercent?: number;
    destinationAccountCode?: '1020' | '1010';
    sourceAccountCode?: '1030' | '1020';
    receiptIds?: string[];
    storeId?: string;
    notes?: string;
  }): Promise<{
    success: boolean;
    batch: SettlementBatchRecord;
    glEntryIds: string[];
    message: string;
  }> {
    const res = await fetchApi('/api/admin/accounting/settlement-reconcile', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || 'Failed to reconcile QRIS/EDC settlement batch');
    return data;
  },

  async createStandaloneGiro(payload: {
    direction: 'INCOMING' | 'OUTGOING';
    counterpartyName: string;
    giroNumber: string;
    issuingBank: string;
    amountIDR: number;
    clearingDueDate: string;
    orderOrBillRef?: string;
  }): Promise<{
    success: boolean;
    giro: GiroPaymentRecord;
    glEntryIds: string[];
    message: string;
  }> {
    const res = await fetchApi('/api/b2b/giro', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || 'Failed to register Bilyet Giro');
    return data;
  },

  async getLastPurchasePrice(sku: string, supplierName?: string): Promise<LastPurchasePriceResponse> {
    const params = new URLSearchParams({ sku });
    if (supplierName) params.append('supplierName', supplierName);
    const res = await fetchApi(`/api/admin/procurement/last-purchase-price?${params.toString()}`);
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || 'Failed to look up last purchase price');
    return data;
  },

  async reconcileBankMutationCsv(payload: {
    csvText?: string;
    mutations?: BankMutationRowInput[];
    bankAccountCode?: '1020' | '1015' | '1010';
    previewOnly?: boolean;
  }): Promise<BankMutationCsvReconcileResponse> {
    const res = await fetchApi('/api/admin/accounting/bank-mutation-reconcile', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || 'Failed to reconcile bank mutation CSV');
    return data;
  },

  async getExecutiveAccountingSummary(storeId?: string): Promise<ExecutiveFinancialHealthSummary> {
    const query = storeId && storeId !== 'CONSOLIDATED' ? `?storeId=${encodeURIComponent(storeId)}` : '';
    const res = await fetchApi(`/api/admin/accounting/executive-summary${query}`);
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || 'Failed to load executive financial summary');
    return data;
  },

  // -------------------------------------------------------------
  // INDONESIAN GROCERY CUSTOMER-CENTRIC BLIND SPOT PACK APIs
  // -------------------------------------------------------------
  async getFulfillmentSubstituteSuggestions(
    orderId: string,
    sku: string
  ): Promise<{
    orderId: string;
    storeId: string;
    suggestions: Array<{
      sku: string;
      productName: string;
      category: string;
      sellingPrice: number;
      availableAtp: number;
      sameCategory: boolean;
      priceDelta: number;
    }>;
  }> {
    const res = await fetchApi(
      `/api/admin/fulfillment/${encodeURIComponent(orderId)}/substitute-suggestions?sku=${encodeURIComponent(sku)}`
    );
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || 'Failed to load substitute suggestions');
    return data;
  },

  async proposeFulfillmentSubstitute(
    orderId: string,
    payload: {
      itemId?: string;
      originalSku?: string;
      replacementSku?: string;
      reason?: string;
      absorbPriceDelta?: boolean;
      channel?: 'whatsapp' | 'email';
      customerPhone?: string;
      customerEmail?: string;
    }
  ): Promise<{
    success: boolean;
    order: PickerOrder;
    item: PickerOrderItem;
    reservationSwap: {
      oldProductName: string;
      originalLineTotal: number;
      replacementLineFull: number;
      rawPriceDelta: number;
      effectivePriceDelta: number;
      oldTierAvailableAfter: number | null;
      newTierAvailableAfter: number | null;
    };
    waMeUrl?: string;
    message: string;
  }> {
    const res = await fetchApi(`/api/admin/fulfillment/${encodeURIComponent(orderId)}/substitute`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || 'Failed to propose substitution');
    return data;
  },

  async getStorefrontCatalogTrust(storeId?: string): Promise<{
    storeId: string;
    generatedAt: string;
    items: StorefrontProductTrustMeta[];
    byProductId: Record<string, StorefrontProductTrustMeta>;
    bySku: Record<string, StorefrontProductTrustMeta>;
  }> {
    const qs = storeId ? `?storeId=${encodeURIComponent(storeId)}` : '';
    const res = await fetchApi(`/api/storefront/catalog-trust${qs}`);
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || 'Failed to load storefront catalog trust metadata');
    return data;
  },

  async getStandingOrders(
    storeId?: string,
    type?: StandingOrderType | 'ALL'
  ): Promise<{
    orders: StandingOrderRecord[];
    summary: {
      totalCount: number;
      activeCount: number;
      dueCount: number;
      weeklyCount: number;
      seasonalPreOrderCount: number;
      totalDpLiabilityIDR: number;
    };
  }> {
    const params = new URLSearchParams();
    if (storeId && storeId !== 'ALL' && storeId !== 'CONSOLIDATED') params.append('storeId', storeId);
    if (type && type !== 'ALL') params.append('type', type);
    const qs = params.toString() ? `?${params.toString()}` : '';
    const res = await fetchApi(`/api/admin/crm/standing-orders${qs}`);
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || 'Failed to load standing orders');
    return data;
  },

  async createStandingOrder(payload: {
    type: StandingOrderType;
    title?: string;
    crmAccountId?: string;
    customerName: string;
    customerPhone: string;
    customerEmail?: string;
    deliveryAddress?: string;
    storeId?: string;
    scheduleDays?: string[];
    targetFulfillmentDate?: string;
    items: Array<Partial<StandingOrderItem> & { productId?: string }>;
    downPaymentIDR?: number;
    dpMethod?: 'CASH' | 'BANK_QRIS';
    notes?: string;
  }): Promise<{
    success: boolean;
    standingOrder: StandingOrderRecord;
    glEntryIds: string[];
    message: string;
  }> {
    const res = await fetchApi('/api/admin/crm/standing-orders', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || 'Failed to create standing order');
    return data;
  },

  async triggerDueStandingOrders(standingOrderIds?: string[]): Promise<{
    success: boolean;
    triggeredCount: number;
    createdOrderIds: string[];
    skipped: Array<{ standingOrderId: string; reason: string }>;
    orders: StandingOrderRecord[];
    message: string;
  }> {
    const res = await fetchApi('/api/admin/crm/standing-orders/trigger-due', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ standingOrderIds }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || 'Failed to trigger standing orders');
    return data;
  },

  async getCrmClaims(): Promise<{
    claims: CustomerClaimRecord[];
    summary: {
      totalClaims: number;
      totalCompensationIDR: number;
    };
  }> {
    const res = await fetchApi('/api/admin/crm/claims');
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || 'Failed to load CRM claims');
    return data;
  },

  async createCrmClaim(payload: {
    referenceId: string;
    crmAccountId?: string;
    customerName?: string;
    customerPhone?: string;
    customerEmail?: string;
    storeId?: string;
    sku?: string;
    productName?: string;
    issueCategory: CustomerClaimIssueCategory;
    compensationAmountIDR: number;
    dispatchChannel?: 'whatsapp' | 'email' | 'both';
    notes?: string;
  }): Promise<{
    success: boolean;
    claim: CustomerClaimRecord;
    voucherRule: PromotionRule;
    waMeUrl?: string;
    message: string;
  }> {
    const res = await fetchApi('/api/admin/crm/claims', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || 'Failed to create instant customer claim');
    return data;
  },

  async sendPosReceiptWhatsapp(
    receiptId: string,
    payload: {
      toPhone: string;
      recipientName?: string;
    }
  ): Promise<{
    success: boolean;
    log: CommunicationDispatchLog;
    waMeUrl?: string;
    loyaltyStatement: {
      tier: string;
      pointsEarned: number;
      liveBalancePoints: number;
    };
    message: string;
  }> {
    const res = await fetchApi(`/api/pos/receipts/${encodeURIComponent(receiptId)}/send-wa`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || 'Failed to dispatch WhatsApp POS receipt');
    return data;
  },

  async logPosTelemetryEvent(payload: {
    eventType: FraudEventType;
    storeId?: string;
    shiftId?: string;
    operatorId?: string;
    operatorName?: string;
    sku?: string;
    productName?: string;
    amountIDR?: number;
    quantity?: number;
    reason?: string;
    supervisorName?: string;
  }): Promise<{ success: boolean; event: FraudTelemetryEvent }> {
    const res = await fetchApi('/api/pos/telemetry-event', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || 'Failed to record POS telemetry event');
    return data;
  },

  async getFraudRadar(storeId?: string): Promise<FraudRadarResponse> {
    const qs = storeId && storeId !== 'ALL' && storeId !== 'CONSOLIDATED'
      ? `?storeId=${encodeURIComponent(storeId)}`
      : '';
    const res = await fetchApi(`/api/admin/audit/fraud-radar${qs}`);
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || 'Failed to load Fraud & Loss Prevention Radar');
    return data;
  },

  async resolveFraudRadarAlert(
    alertId: string,
    resolutionNote?: string
  ): Promise<{
    success: boolean;
    alert: FraudRadarAlert;
    overview: FraudRadarResponse;
    message: string;
  }> {
    const res = await fetchApi(`/api/admin/audit/fraud-radar/${encodeURIComponent(alertId)}/resolve`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ resolutionNote }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || 'Failed to resolve Fraud Radar alert');
    return data;
  },

  // -------------------------------------------------------------
  // TRIAL / DEMO GOVERNANCE & IMPORT/EXPORT DIAGNOSTICS APIS
  // -------------------------------------------------------------
  async getTrialGovernance(): Promise<{
    success: boolean;
    governance: TrialGovernanceStatusSnapshot;
  }> {
    const res = await fetchApi('/api/admin/settings/trial-governance');
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error(data.error || 'Failed to load Trial & Demo Governance configuration');
    }
    return data;
  },

  async updateTrialGovernance(patch: Partial<TrialGovernanceConfig>): Promise<{
    success: boolean;
    governance: TrialGovernanceStatusSnapshot;
    message: string;
  }> {
    const res = await fetchApi('/api/admin/settings/trial-governance', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(patch),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error(data.error || 'Failed to update Trial & Demo Governance configuration');
    }
    return data;
  },

  async getImportExportDiagnostics(): Promise<{
    success: boolean;
    reports: ImportExportDiagnosticReport[];
  }> {
    const res = await fetchApi('/api/admin/settings/import-export-diagnostics');
    const data = await res.json().catch(() => ({ success: false, reports: [] }));
    if (!res.ok) {
      return { success: false, reports: [] };
    }
    return data;
  },

  async recordImportExportDiagnostic(report: Partial<ImportExportDiagnosticReport>): Promise<{
    success: boolean;
    report?: ImportExportDiagnosticReport;
  }> {
    const res = await fetchApi('/api/admin/settings/import-export-diagnostics', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(report),
    });
    return res.json().catch(() => ({ success: false }));
  },

  // -------------------------------------------------------------
  // 5 OPERATIONAL CLOSURE APIS (POS RETURN, PURCHASE RETURN, CONSUMABLES, OPENING BALANCES)
  // -------------------------------------------------------------
  async submitPosReturn(payload: {
    receiptNumber: string;
    supervisorPin: string;
    refundMethod?: RmaRefundMethod;
    customerNpwpOrNik?: string;
    reason?: string;
    notes?: string;
    items: Array<{
      sku: string;
      productName?: string;
      category?: string;
      quantity: number;
      unitPriceIDR?: number;
      unitCostIDR?: number;
      disposition: 'RESTOCK' | 'DAMAGED_WASTE' | RmaDisposition;
      lotNumber?: string;
      reason?: string;
    }>;
  }): Promise<{
    success: boolean;
    rma: CustomerRmaRecord;
    posReturn: POSReturnRecord;
    notaReturNumber: string;
    message: string;
  }> {
    const res = await fetchApi('/api/pos/returns', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error(data.error || 'Failed to process POS return & Nota Retur');
    }
    return data;
  },

  async createPurchaseReturn(payload: {
    grId?: string;
    goodsReceiptId?: string;
    poId?: string;
    vendorBillId?: string;
    qcInspectionId?: string;
    supplierId?: string;
    supplierName?: string;
    supplierNpwp?: string;
    storeId?: string;
    storeName?: string;
    sku: string;
    productName?: string;
    lotNumber?: string;
    quantityReturned: number;
    unit?: string;
    unitCostIDR?: number;
    reason?: string;
  }): Promise<{
    success: boolean;
    rtv: VendorRtvDebitNote;
    notaReturNumber: string;
    apOffsetIDR: number;
    vendorPrepaymentAdvanceIDR: number;
    linkedBillId?: string;
    message: string;
  }> {
    const res = await fetchApi('/api/admin/procurement/purchase-returns', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error(data.error || 'Failed to issue Purchase Return Debit Note');
    }
    return data;
  },

  async getConsumableIssuances(storeId?: string): Promise<{
    success: boolean;
    issuances: ConsumableIssuanceRecord[];
  }> {
    const params = new URLSearchParams();
    if (storeId && storeId !== 'ALL' && storeId !== 'CONSOLIDATED') params.append('storeId', storeId);
    const res = await fetchApi(`/api/admin/inventory/consumables/issuances?${params.toString()}`);
    if (!res.ok) return { success: false, issuances: [] };
    return res.json().catch(() => ({ success: false, issuances: [] }));
  },

  async issueConsumableUsage(payload: {
    sku: string;
    storeId?: string;
    quantity: number;
    department?: string;
    purpose?: string;
  }): Promise<{
    success: boolean;
    issuance: ConsumableIssuanceRecord;
    remainingAvailableStock: number;
    message: string;
  }> {
    const res = await fetchApi('/api/admin/inventory/consumables/issue', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error(data.error || 'Failed to issue internal consumable usage');
    }
    return data;
  },

  async setOpeningBalances(payload: {
    storeId?: string;
    effectiveDate?: string;
    cashOnHand1010IDR: number;
    bankAccounts1020IDR: number;
    openingAccountsReceivable1110IDR: number;
    openingAccountsPayable2010IDR: number;
    notes?: string;
  }): Promise<{
    success: boolean;
    batchRef: string;
    effectiveDate: string;
    storeId: string;
    glVoucherIds: string[];
    netEquityOffsetIDR: number;
    totalDebit: number;
    totalCredit: number;
    message: string;
  }> {
    const res = await fetchApi('/api/admin/accounting/opening-balances', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error(data.message || data.error || 'Failed to post opening balances');
    }
    return data;
  },

  async getSystemSettings(): Promise<{
    success: boolean;
    settings: SystemSettingsSnapshot;
    isSuperAdmin: boolean;
  }> {
    const res = await fetchApi('/api/admin/system-settings');
    return parseJsonOrThrow(res, 'Gagal memuat Pengaturan Sistem');
  },

  async updateSystemSettings(payload: Partial<SystemSettingsSnapshot>): Promise<{
    success: boolean;
    settings: SystemSettingsSnapshot;
    enterpriseSettings?: EnterpriseSettingsConfig;
    message: string;
  }> {
    const opCtx = getApiOperatorContext();
    return executeHybridMutation({
      entityType: 'SETTINGS_UPDATE',
      payload: payload as unknown as Record<string, unknown>,
      branchId: opCtx?.storeId || 'ALL',
      userId: opCtx?.userId || 'ADMIN',
      summary: 'System Settings Update',
      onlineExecute: async (clientMutationId) => {
        const res = await fetchApi('/api/admin/system-settings', {
          method: 'PUT',
          headers: {
            'Content-Type': 'application/json',
            'X-Client-Mutation-Id': clientMutationId,
          },
          body: JSON.stringify(payload),
        });
        return parseJsonOrThrow(res, 'Gagal menyimpan Pengaturan Sistem');
      },
      buildOptimisticResult: () => ({
        success: true,
        settings: payload as SystemSettingsSnapshot,
        message: 'Saved offline — System settings queued for Cloud SQL sync',
      }),
    });
  },

  async approveWasteRecord(
    wasteId: string,
    action: 'APPROVED' | 'REJECTED',
    comments?: string
  ): Promise<{
    success: boolean;
    wasteRecord: WasteRecord;
    message: string;
  }> {
    const res = await fetchApi(`/api/admin/waste/${encodeURIComponent(wasteId)}/approve`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action, comments }),
    });
    return parseJsonOrThrow(res, 'Gagal memproses persetujuan susut');
  },

  async getStockLedger(
    storeIdOrOpts?: string | { storeId?: string; sku?: string; batchId?: string; movementType?: string },
    skuArg?: string
  ): Promise<{
    entries: StockLedgerEntry[];
    summary: {
      sumInBase: number;
      sumOutBase: number;
      endingBalanceBase: number;
      entryCount: number;
    };
  }> {
    const storeId = typeof storeIdOrOpts === 'string' ? storeIdOrOpts : storeIdOrOpts?.storeId;
    const sku = typeof storeIdOrOpts === 'string' ? skuArg : storeIdOrOpts?.sku || skuArg;
    const params = new URLSearchParams();
    if (storeId && storeId !== 'ALL' && storeId !== 'CONSOLIDATED') params.append('storeId', storeId);
    if (sku) params.append('sku', sku);
    const qs = params.toString();
    const res = await fetchApi(`/api/admin/stock-ledger${qs ? `?${qs}` : ''}`);
    return parseJsonOrThrow(res, 'Gagal memuat kartu mutasi stok');
  },

  async getPosRegisterDevices(storeId?: string): Promise<{
    devices: PosRegisterDevice[];
    currentDevice?: PosRegisterDevice | null;
    activeDevice?: PosRegisterDevice | null;
    canModify?: boolean;
    canModifyDevice?: boolean;
  }> {
    const qs = storeId && storeId !== 'ALL' && storeId !== 'CONSOLIDATED'
      ? `?storeId=${encodeURIComponent(storeId)}`
      : '';
    const res = await fetchApi(`/api/pos/devices${qs}`);
    return parseJsonOrThrow(res, 'Gagal memuat perangkat kasir');
  },

  async updatePosRegisterDevice(
    branchId: string,
    payload: {
      registerId?: string;
      terminalId?: string;
      deviceLabel?: string;
      maxOpeningFloatIDR?: number;
      qrisNmid?: string;
      qrisMerchantName?: string;
      printerPaperWidth?: '58mm' | '80mm';
      scannerMode?: 'USB_HID' | 'CAMERA' | 'BOTH';
    }
  ): Promise<{ success: boolean; device: PosRegisterDevice; message?: string }> {
    const res = await fetchApi(`/api/pos/devices/${encodeURIComponent(branchId)}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        ...payload,
        registerId: payload.registerId || payload.terminalId,
      }),
    });
    return parseJsonOrThrow(res, 'Gagal memperbarui perangkat kasir');
  },

  // =========================================================================
  // B2C CUSTOMER STOREFRONT REST AUTH, ORDERS & ADDRESSES (Replaces Firebase)
  // =========================================================================
  async customerLogin(payload: {
    identifier: string;
    name?: string;
    phone?: string;
    password?: string;
    demoProfile?: 'sarah' | 'budi';
  }): Promise<{ success: boolean; account: CustomerAccount; orders?: Order[] }> {
    const res = await fetchApi('/api/customer/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    return parseJsonOrThrow(res, 'Gagal masuk akun pelanggan');
  },

  async customerGetSession(): Promise<{
    authenticated: boolean;
    account?: CustomerAccount | null;
    orders?: Order[];
  }> {
    const res = await fetchApi('/api/customer/auth/session');
    return parseJsonOrThrow(res, 'Gagal memuat sesi pelanggan');
  },

  async customerLogout(): Promise<{ success: boolean }> {
    const res = await fetchApi('/api/customer/auth/logout', { method: 'POST' });
    return parseJsonOrThrow(res, 'Gagal keluar akun pelanggan');
  },

  async customerGetOrders(): Promise<{ orders: Order[] }> {
    const res = await fetchApi('/api/customer/orders');
    return parseJsonOrThrow(res, 'Gagal memuat riwayat pesanan pelanggan');
  },

  async customerSaveOrder(order: Order): Promise<{ success: boolean; order: Order }> {
    const res = await fetchApi('/api/customer/orders', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(order),
    });
    return parseJsonOrThrow(res, 'Gagal menyimpan pesanan pelanggan');
  },

  async customerUpdateOrderStatus(
    orderId: string,
    status: OrderStatus,
    timeline: any[]
  ): Promise<{ success: boolean }> {
    const res = await fetchApi(`/api/customer/orders/${encodeURIComponent(orderId)}/status`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ status, timeline }),
    });
    return parseJsonOrThrow(res, 'Gagal memperbarui status pesanan');
  },

  async customerSaveAddresses(
    addresses: SavedAddress[]
  ): Promise<{ success: boolean; savedAddresses: SavedAddress[] }> {
    const res = await fetchApi('/api/customer/addresses', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ savedAddresses: addresses }),
    });
    return parseJsonOrThrow(res, 'Gagal menyimpan alamat pelanggan');
  },

  // -------------------------------------------------------------
  // Cloud SQL Hybrid Sync & Health APIs
  // -------------------------------------------------------------
  async getHealth(): Promise<{
    ok: boolean;
    status: string;
    dbMode: SyncDbMode;
    cloudSqlConfigured?: boolean;
    serverTimeUtc?: string;
    sslEnabled?: boolean;
  }> {
    const res = await fetchApi('/api/health');
    return parseJsonOrThrow(res, 'Health check failed');
  },

  async syncBatch(mutations: SyncOutboxItem[]): Promise<SyncBatchResponse> {
    const res = await fetchApi('/api/sync/batch', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ mutations }),
    });
    return parseJsonOrThrow<SyncBatchResponse>(res, 'Batch sync failed');
  },
};

registerSyncTransports({
  sendBatch: (mutations) => apiClient.syncBatch(mutations),
  probeHealth: async () => {
    try {
      const h = await apiClient.getHealth();
      return { ok: Boolean(h.ok), dbMode: h.dbMode };
    } catch {
      return null;
    }
  },
});


