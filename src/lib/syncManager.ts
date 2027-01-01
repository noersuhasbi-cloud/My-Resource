/**
 * GroceMart ERP — Hybrid Online/Offline Sync Manager
 * - Synchronous (Online): Generates UUID v4 client_mutation_id and POSTs immediately to Cloud SQL API.
 *   Automatically enqueues into IndexedDB sync_outbox on mid-request network failure without data loss.
 * - Asynchronous (Offline): Persists mutations to IndexedDB sync_outbox in FIFO order and auto-flushes
 *   sequentially to POST /api/sync/batch on reconnect or 45-second background interval.
 */

import { useEffect, useState } from 'react';
import {
  enqueueOutboxItem,
  getMasterCache,
  listOutboxItems,
  pruneSyncedOutboxItems,
  putMasterCache,
  removeOutboxItem,
  updateOutboxItem,
  type SyncEntityType,
  type SyncOutboxItem,
} from './offlineDb';

export type { SyncEntityType, SyncOutboxItem } from './offlineDb';

export type SyncDbMode = 'cloud_sql' | 'fallback_memory' | 'unknown';

export interface SyncStatusSnapshot {
  isOnline: boolean;
  isSyncing: boolean;
  dbMode: SyncDbMode;
  pendingCount: number;
  conflictCount: number;
  failedCount: number;
  items: SyncOutboxItem[];
  lastSyncedAt: string | null;
  lastError: string | null;
}

export interface SyncBatchMutationResult {
  client_mutation_id: string;
  entity_type: SyncEntityType;
  status: 'SYNCED' | 'CONFLICT' | 'FAILED';
  idempotentReplay?: boolean;
  code?: string;
  error?: string;
  result?: unknown;
}

export interface SyncBatchResponse {
  success: boolean;
  dbMode?: SyncDbMode;
  processed: number;
  syncedCount: number;
  conflictCount: number;
  failedCount: number;
  results: SyncBatchMutationResult[];
}

export interface HybridSyncNoticeDetail {
  type: 'QUEUED_OFFLINE' | 'SYNC_FLUSH_COMPLETE' | 'SYNC_CONFLICT';
  entityType?: SyncEntityType;
  clientMutationId?: string;
  syncedCount?: number;
  conflictCount?: number;
  failedCount?: number;
}

export const HYBRID_SYNC_NOTICE_EVENT = 'grocemart-hybrid-sync-notice';

export function generateClientMutationId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  // RFC 4122 v4 fallback
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    const v = c === 'x' ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

function isBrowserOnline(): boolean {
  return typeof navigator === 'undefined' || navigator.onLine !== false;
}

function isNetworkFailureError(err: unknown): boolean {
  if (!isBrowserOnline()) return true;
  if (err instanceof TypeError) return true;
  if (err && typeof err === 'object' && 'code' in err) {
    const code = String((err as { code?: unknown }).code || '').toUpperCase();
    if (code === 'NETWORK_ERROR' || code === 'REQUEST_TIMEOUT') {
      return true;
    }
  }
  const msg =
    err && typeof err === 'object' && 'message' in err
      ? String((err as { message?: unknown }).message || '')
      : String(err || '');
  return /failed to fetch|networkerror|load failed|fetch failed|econnreset|network request failed|offline|err_internet_disconnected/i.test(
    msg
  );
}

type SyncBatchTransport = (mutations: SyncOutboxItem[]) => Promise<SyncBatchResponse>;
type HealthProbeTransport = () => Promise<{ ok?: boolean; dbMode?: SyncDbMode } | null>;
type RefreshAfterSyncCallback = () => void;

const listeners = new Set<(snapshot: SyncStatusSnapshot) => void>();

let currentSnapshot: SyncStatusSnapshot = {
  isOnline: isBrowserOnline(),
  isSyncing: false,
  dbMode: 'unknown',
  pendingCount: 0,
  conflictCount: 0,
  failedCount: 0,
  items: [],
  lastSyncedAt: null,
  lastError: null,
};

let batchTransport: SyncBatchTransport | null = null;
let healthTransport: HealthProbeTransport | null = null;
const postSyncRefreshCallbacks = new Set<RefreshAfterSyncCallback>();
let isEngineInitialized = false;
let flushInFlight: Promise<SyncBatchResponse | null> | null = null;

function emitSnapshot(next: SyncStatusSnapshot) {
  currentSnapshot = next;
  listeners.forEach((listener) => {
    try {
      listener(currentSnapshot);
    } catch {
      // isolate subscriber errors
    }
  });
}

function dispatchSyncNotice(detail: HybridSyncNoticeDetail) {
  if (typeof window === 'undefined') return;
  try {
    window.dispatchEvent(new CustomEvent<HybridSyncNoticeDetail>(HYBRID_SYNC_NOTICE_EVENT, { detail }));
  } catch {
    // ignore
  }
}

export async function refreshSyncSnapshot(): Promise<SyncStatusSnapshot> {
  const items = await listOutboxItems(['PENDING', 'SYNCING', 'CONFLICT', 'FAILED']);
  const pendingCount = items.filter((i) => i.status === 'PENDING' || i.status === 'SYNCING').length;
  const conflictCount = items.filter((i) => i.status === 'CONFLICT').length;
  const failedCount = items.filter((i) => i.status === 'FAILED').length;

  const next: SyncStatusSnapshot = {
    ...currentSnapshot,
    isOnline: isBrowserOnline(),
    pendingCount,
    conflictCount,
    failedCount,
    items,
  };
  emitSnapshot(next);
  return next;
}

export function registerSyncTransports(opts: {
  sendBatch: SyncBatchTransport;
  probeHealth?: HealthProbeTransport;
}) {
  batchTransport = opts.sendBatch;
  if (opts.probeHealth) {
    healthTransport = opts.probeHealth;
  }
  initSyncLifecycleListeners();
}

export function subscribePostSyncRefresh(cb: RefreshAfterSyncCallback): () => void {
  postSyncRefreshCallbacks.add(cb);
  return () => {
    postSyncRefreshCallbacks.delete(cb);
  };
}

export async function probeServerDbMode(): Promise<SyncDbMode> {
  if (!healthTransport) return currentSnapshot.dbMode;
  if (!isBrowserOnline()) {
    emitSnapshot({ ...currentSnapshot, isOnline: false });
    return currentSnapshot.dbMode;
  }
  try {
    const res = await healthTransport();
    const mode: SyncDbMode =
      res?.dbMode === 'cloud_sql' || res?.dbMode === 'fallback_memory' ? res.dbMode : currentSnapshot.dbMode;
    emitSnapshot({
      ...currentSnapshot,
      isOnline: true,
      dbMode: mode,
    });
    return mode;
  } catch {
    return currentSnapshot.dbMode;
  }
}

export async function enqueueOfflineMutation(params: {
  clientMutationId?: string;
  entityType: SyncEntityType;
  payload: Record<string, unknown>;
  branchId: string;
  userId: string;
  summary?: string;
}): Promise<SyncOutboxItem> {
  const item: SyncOutboxItem = {
    client_mutation_id: params.clientMutationId || generateClientMutationId(),
    entity_type: params.entityType,
    payload: params.payload,
    branch_id: params.branchId || 'ALL',
    user_id: params.userId || 'UNKNOWN',
    created_at: new Date().toISOString(),
    retry_count: 0,
    status: 'PENDING',
    summary: params.summary,
  };

  await enqueueOutboxItem(item);
  await refreshSyncSnapshot();
  dispatchSyncNotice({
    type: 'QUEUED_OFFLINE',
    entityType: item.entity_type,
    clientMutationId: item.client_mutation_id,
  });
  return item;
}

/**
 * Hybrid Mutation Executor:
 * - Online: attempts immediate synchronous POST with UUID v4 client_mutation_id.
 *   If a network failure occurs mid-request, durably queues into IndexedDB sync_outbox without losing user input.
 * - Offline: immediately saves to IndexedDB sync_outbox and returns optimistic local response.
 */
export async function executeHybridMutation<T>(options: {
  entityType: SyncEntityType;
  payload: Record<string, unknown>;
  branchId: string;
  userId: string;
  summary?: string;
  onlineExecute: (clientMutationId: string) => Promise<T>;
  buildOptimisticResult: (clientMutationId: string) => T;
}): Promise<T> {
  const clientMutationId = generateClientMutationId();
  const browserOnline = isBrowserOnline();

  if (!browserOnline) {
    await enqueueOfflineMutation({
      clientMutationId,
      entityType: options.entityType,
      payload: options.payload,
      branchId: options.branchId,
      userId: options.userId,
      summary: options.summary,
    });
    return options.buildOptimisticResult(clientMutationId);
  }

  try {
    const result = await options.onlineExecute(clientMutationId);
    emitSnapshot({
      ...currentSnapshot,
      isOnline: true,
      lastSyncedAt: new Date().toISOString(),
      lastError: null,
    });
    return result;
  } catch (err) {
    if (isNetworkFailureError(err)) {
      await enqueueOfflineMutation({
        clientMutationId,
        entityType: options.entityType,
        payload: options.payload,
        branchId: options.branchId,
        userId: options.userId,
        summary: options.summary,
      });
      return options.buildOptimisticResult(clientMutationId);
    }
    throw err;
  }
}

/**
 * Flush queued PENDING / retryable items sequentially in FIFO order to POST /api/sync/batch.
 */
export async function flushOutbox(): Promise<SyncBatchResponse | null> {
  if (flushInFlight) return flushInFlight;
  if (!batchTransport) return null;
  if (!isBrowserOnline()) {
    await refreshSyncSnapshot();
    return null;
  }

  flushInFlight = (async () => {
    const queued = await listOutboxItems(['PENDING']);
    if (queued.length === 0) {
      await refreshSyncSnapshot();
      return null;
    }

    emitSnapshot({
      ...currentSnapshot,
      isOnline: true,
      isSyncing: true,
      lastError: null,
    });

    for (const item of queued) {
      await updateOutboxItem(item.client_mutation_id, { status: 'SYNCING' });
    }
    await refreshSyncSnapshot();

    try {
      const response = await batchTransport(queued);
      let syncedCount = 0;
      let conflictCount = 0;
      let failedCount = 0;

      const resultsById = new Map<string, SyncBatchMutationResult>(
        (response.results || []).map((r) => [r.client_mutation_id, r])
      );

      for (const item of queued) {
        const res = resultsById.get(item.client_mutation_id);
        if (!res) {
          failedCount += 1;
          await updateOutboxItem(item.client_mutation_id, {
            status: 'FAILED',
            retry_count: item.retry_count + 1,
            last_error: 'Missing server acknowledgement in batch response',
          });
          continue;
        }

        if (res.status === 'SYNCED') {
          syncedCount += 1;
          await updateOutboxItem(item.client_mutation_id, {
            status: 'SYNCED',
            last_error: undefined,
          });
        } else if (res.status === 'CONFLICT') {
          conflictCount += 1;
          await updateOutboxItem(item.client_mutation_id, {
            status: 'CONFLICT',
            retry_count: item.retry_count + 1,
            last_error: res.error || res.code || 'Conflict detected by server',
          });
        } else {
          failedCount += 1;
          await updateOutboxItem(item.client_mutation_id, {
            status: 'FAILED',
            retry_count: item.retry_count + 1,
            last_error: res.error || 'Sync failed',
          });
        }
      }

      await pruneSyncedOutboxItems();

      const updatedSnapshot = await refreshSyncSnapshot();
      emitSnapshot({
        ...updatedSnapshot,
        isSyncing: false,
        dbMode: response.dbMode || updatedSnapshot.dbMode,
        lastSyncedAt: syncedCount > 0 ? new Date().toISOString() : updatedSnapshot.lastSyncedAt,
        lastError: failedCount > 0 || conflictCount > 0 ? `${conflictCount + failedCount} item(s) need review` : null,
      });

      if (syncedCount > 0) {
        dispatchSyncNotice({
          type: 'SYNC_FLUSH_COMPLETE',
          syncedCount,
          conflictCount,
          failedCount,
        });
        postSyncRefreshCallbacks.forEach((cb) => {
          try {
            cb();
          } catch {
            // ignore
          }
        });
      } else if (conflictCount > 0 || failedCount > 0) {
        dispatchSyncNotice({
          type: 'SYNC_CONFLICT',
          syncedCount,
          conflictCount,
          failedCount,
        });
      }

      return response;
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Sync batch request failed';
      for (const item of queued) {
        await updateOutboxItem(item.client_mutation_id, {
          status: isNetworkFailureError(err) ? 'PENDING' : 'FAILED',
          retry_count: item.retry_count + 1,
          last_error: msg,
        });
      }
      const next = await refreshSyncSnapshot();
      emitSnapshot({
        ...next,
        isSyncing: false,
        isOnline: isBrowserOnline(),
        lastError: msg,
      });
      return null;
    } finally {
      flushInFlight = null;
    }
  })();

  return flushInFlight;
}

export async function retryOutboxItem(clientMutationId: string): Promise<void> {
  await updateOutboxItem(clientMutationId, {
    status: 'PENDING',
    last_error: undefined,
  });
  await refreshSyncSnapshot();
  if (isBrowserOnline()) {
    await flushOutbox();
  }
}

export async function discardOutboxItem(clientMutationId: string): Promise<void> {
  await removeOutboxItem(clientMutationId);
  await refreshSyncSnapshot();
}

export async function cacheMasterSnapshot<T>(
  branchId: string,
  collection: string,
  data: T,
  tenantId = 'TENANT-GROCEMART-ID'
): Promise<void> {
  await putMasterCache(tenantId, branchId, collection, data);
}

export async function readMasterSnapshot<T>(
  branchId: string,
  collection: string,
  tenantId = 'TENANT-GROCEMART-ID'
): Promise<T | null> {
  const entry = await getMasterCache<T>(tenantId, branchId, collection);
  return entry ? entry.data : null;
}

function initSyncLifecycleListeners() {
  if (isEngineInitialized || typeof window === 'undefined') return;
  isEngineInitialized = true;

  const handleOnline = () => {
    emitSnapshot({ ...currentSnapshot, isOnline: true });
    void probeServerDbMode();
    void flushOutbox();
  };

  const handleOffline = () => {
    emitSnapshot({ ...currentSnapshot, isOnline: false, isSyncing: false });
  };

  window.addEventListener('online', handleOnline);
  window.addEventListener('offline', handleOffline);

  // Gentle 45-second background sync check whenever online and pending items exist
  window.setInterval(() => {
    if (isBrowserOnline() && currentSnapshot.pendingCount > 0 && !currentSnapshot.isSyncing) {
      void flushOutbox();
    }
  }, 45_000);

  void refreshSyncSnapshot();
  void probeServerDbMode();
}

export function getSyncStatusSnapshot(): SyncStatusSnapshot {
  return currentSnapshot;
}

export function useSyncStatus() {
  const [snapshot, setSnapshot] = useState<SyncStatusSnapshot>(currentSnapshot);

  useEffect(() => {
    initSyncLifecycleListeners();
    listeners.add(setSnapshot);
    void refreshSyncSnapshot();
    return () => {
      listeners.delete(setSnapshot);
    };
  }, []);

  return {
    ...snapshot,
    totalQueued: snapshot.pendingCount + snapshot.conflictCount + snapshot.failedCount,
    flushOutbox,
    retryOutboxItem,
    discardOutboxItem,
    refreshSyncSnapshot,
  };
}
