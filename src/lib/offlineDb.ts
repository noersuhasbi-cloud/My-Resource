/**
 * GroceMart ERP — Native IndexedDB Offline Persistence Layer
 * Zero third-party dependencies. Gracefully falls back to in-memory storage when IndexedDB is unavailable.
 *
 * Stores:
 *  - master_cache: Authenticated read snapshots keyed by `${tenant_id}::${branch_id}::${collection}`
 *  - sync_outbox:  Durable FIFO mutation queue for offline/retryable writes to Cloud SQL PostgreSQL
 */

export type SyncEntityType =
  | 'POS_SALE'
  | 'GOODS_RECEIPT'
  | 'WASTE_LOG'
  | 'STOCK_OPNAME'
  | 'STOCK_TRANSFER'
  | 'MARKDOWN_REQUEST'
  | 'SETTINGS_UPDATE';

export type SyncMutationStatus = 'PENDING' | 'SYNCING' | 'SYNCED' | 'CONFLICT' | 'FAILED';

export interface SyncOutboxItem {
  client_mutation_id: string;
  entity_type: SyncEntityType;
  payload: Record<string, unknown>;
  branch_id: string;
  user_id: string;
  created_at: string;
  retry_count: number;
  status: SyncMutationStatus;
  last_error?: string;
  /** Optional display label for the Sync Status popover */
  summary?: string;
}

export interface MasterCacheEntry<T = unknown> {
  cache_key: string;
  tenant_id: string;
  branch_id: string;
  collection: string;
  data: T;
  updated_at: string;
}

const DB_NAME = 'grocemart_erp_offline_v1';
const DB_VERSION = 1;
const STORE_MASTER_CACHE = 'master_cache';
const STORE_SYNC_OUTBOX = 'sync_outbox';

// Safe in-memory fallback for non-browser / private-mode environments without IndexedDB
const memoryMasterCache = new Map<string, MasterCacheEntry>();
const memorySyncOutbox = new Map<string, SyncOutboxItem>();

let dbPromise: Promise<IDBDatabase | null> | null = null;

function isIndexedDbSupported(): boolean {
  return typeof window !== 'undefined' && typeof window.indexedDB !== 'undefined';
}

export function buildMasterCacheKey(tenantId: string, branchId: string, collection: string): string {
  const safeTenant = (tenantId || 'TENANT-GROCEMART-ID').trim();
  const safeBranch = (branchId || 'ALL').trim();
  const safeCollection = collection.trim();
  return `${safeTenant}::${safeBranch}::${safeCollection}`;
}

async function openOfflineDb(): Promise<IDBDatabase | null> {
  if (!isIndexedDbSupported()) return null;
  if (dbPromise) return dbPromise;

  dbPromise = new Promise<IDBDatabase | null>((resolve) => {
    try {
      const req = window.indexedDB.open(DB_NAME, DB_VERSION);

      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(STORE_MASTER_CACHE)) {
          const cacheStore = db.createObjectStore(STORE_MASTER_CACHE, { keyPath: 'cache_key' });
          cacheStore.createIndex('by_branch', 'branch_id', { unique: false });
          cacheStore.createIndex('by_collection', 'collection', { unique: false });
        }
        if (!db.objectStoreNames.contains(STORE_SYNC_OUTBOX)) {
          const outboxStore = db.createObjectStore(STORE_SYNC_OUTBOX, { keyPath: 'client_mutation_id' });
          outboxStore.createIndex('by_created_at', 'created_at', { unique: false });
          outboxStore.createIndex('by_status', 'status', { unique: false });
        }
      };

      req.onsuccess = () => {
        const db = req.result;
        db.onversionchange = () => {
          db.close();
          dbPromise = null;
        };
        resolve(db);
      };

      req.onerror = () => {
        dbPromise = null;
        resolve(null);
      };
    } catch {
      dbPromise = null;
      resolve(null);
    }
  });

  return dbPromise;
}

function runIdbRequest<T>(request: IDBRequest<T>): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error || new Error('IndexedDB request failed'));
  });
}

// ---------------------------------------------------------------------------
// master_cache Operations
// ---------------------------------------------------------------------------

export async function putMasterCache<T>(
  tenantId: string,
  branchId: string,
  collection: string,
  data: T
): Promise<void> {
  const entry: MasterCacheEntry<T> = {
    cache_key: buildMasterCacheKey(tenantId, branchId, collection),
    tenant_id: tenantId || 'TENANT-GROCEMART-ID',
    branch_id: branchId || 'ALL',
    collection,
    data,
    updated_at: new Date().toISOString(),
  };

  memoryMasterCache.set(entry.cache_key, entry);

  const db = await openOfflineDb();
  if (!db) return;

  try {
    const tx = db.transaction(STORE_MASTER_CACHE, 'readwrite');
    await runIdbRequest(tx.objectStore(STORE_MASTER_CACHE).put(entry));
  } catch {
    // Keep memory cache as fallback without disrupting UI
  }
}

export async function getMasterCache<T>(
  tenantId: string,
  branchId: string,
  collection: string
): Promise<MasterCacheEntry<T> | null> {
  const key = buildMasterCacheKey(tenantId, branchId, collection);
  const db = await openOfflineDb();
  if (!db) {
    return (memoryMasterCache.get(key) as MasterCacheEntry<T> | undefined) ?? null;
  }

  try {
    const tx = db.transaction(STORE_MASTER_CACHE, 'readonly');
    const result = await runIdbRequest(tx.objectStore(STORE_MASTER_CACHE).get(key));
    if (result) {
      return result as MasterCacheEntry<T>;
    }
  } catch {
    // Fallback to memory cache
  }
  return (memoryMasterCache.get(key) as MasterCacheEntry<T> | undefined) ?? null;
}

// ---------------------------------------------------------------------------
// sync_outbox Operations (Strict FIFO ordering by created_at)
// ---------------------------------------------------------------------------

export async function enqueueOutboxItem(item: SyncOutboxItem): Promise<SyncOutboxItem> {
  memorySyncOutbox.set(item.client_mutation_id, item);

  const db = await openOfflineDb();
  if (!db) return item;

  try {
    const tx = db.transaction(STORE_SYNC_OUTBOX, 'readwrite');
    await runIdbRequest(tx.objectStore(STORE_SYNC_OUTBOX).put(item));
  } catch {
    // Memory queue retains item if IDB quota/lock fails
  }
  return item;
}

export async function updateOutboxItem(
  clientMutationId: string,
  patch: Partial<SyncOutboxItem>
): Promise<SyncOutboxItem | null> {
  const existing = await getOutboxItem(clientMutationId);
  if (!existing) return null;

  const updated: SyncOutboxItem = {
    ...existing,
    ...patch,
    client_mutation_id: existing.client_mutation_id,
  };
  memorySyncOutbox.set(updated.client_mutation_id, updated);

  const db = await openOfflineDb();
  if (db) {
    try {
      const tx = db.transaction(STORE_SYNC_OUTBOX, 'readwrite');
      await runIdbRequest(tx.objectStore(STORE_SYNC_OUTBOX).put(updated));
    } catch {
      // ignore
    }
  }
  return updated;
}

export async function getOutboxItem(clientMutationId: string): Promise<SyncOutboxItem | null> {
  const db = await openOfflineDb();
  if (!db) {
    return memorySyncOutbox.get(clientMutationId) ?? null;
  }

  try {
    const tx = db.transaction(STORE_SYNC_OUTBOX, 'readonly');
    const result = await runIdbRequest(tx.objectStore(STORE_SYNC_OUTBOX).get(clientMutationId));
    if (result) return result as SyncOutboxItem;
  } catch {
    // fallback
  }
  return memorySyncOutbox.get(clientMutationId) ?? null;
}

export async function removeOutboxItem(clientMutationId: string): Promise<void> {
  memorySyncOutbox.delete(clientMutationId);

  const db = await openOfflineDb();
  if (!db) return;

  try {
    const tx = db.transaction(STORE_SYNC_OUTBOX, 'readwrite');
    await runIdbRequest(tx.objectStore(STORE_SYNC_OUTBOX).delete(clientMutationId));
  } catch {
    // ignore
  }
}

export async function listOutboxItems(filterStatuses?: SyncMutationStatus[]): Promise<SyncOutboxItem[]> {
  let allItems: SyncOutboxItem[] = [];
  const db = await openOfflineDb();

  if (!db) {
    allItems = Array.from(memorySyncOutbox.values());
  } else {
    try {
      const tx = db.transaction(STORE_SYNC_OUTBOX, 'readonly');
      const result = await runIdbRequest(tx.objectStore(STORE_SYNC_OUTBOX).getAll());
      allItems = Array.isArray(result) ? (result as SyncOutboxItem[]) : [];
    } catch {
      allItems = Array.from(memorySyncOutbox.values());
    }
  }

  // Strict FIFO order by created_at ascending
  allItems.sort((a, b) => a.created_at.localeCompare(b.created_at));

  if (filterStatuses && filterStatuses.length > 0) {
    const allowed = new Set(filterStatuses);
    return allItems.filter((item) => allowed.has(item.status));
  }
  return allItems;
}

export async function pruneSyncedOutboxItems(): Promise<void> {
  const synced = await listOutboxItems(['SYNCED']);
  for (const item of synced) {
    await removeOutboxItem(item.client_mutation_id);
  }
}
