import type { Express, Request, Response } from 'express';
import { IncomingMessage, ServerResponse } from 'node:http';
import { Socket } from 'node:net';

export type SyncEntityType =
  | 'POS_SALE'
  | 'GOODS_RECEIPT'
  | 'WASTE_LOG'
  | 'STOCK_OPNAME'
  | 'STOCK_TRANSFER'
  | 'MARKDOWN_REQUEST'
  | 'SETTINGS_UPDATE';

export interface QueuedSyncMutation {
  client_mutation_id: string;
  entity_type: SyncEntityType;
  payload: Record<string, unknown>;
  branch_id?: string;
  user_id?: string;
  created_at?: string;
  retry_count?: number;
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

export interface VerifiedSyncUser {
  id: string;
  roleCode: string;
  branchId?: string;
  isActive?: boolean;
}

export interface SyncBatchHandlerDeps {
  app: Express;
  validateAuth: (req: Request) => {
    ok: boolean;
    status?: number;
    code?: string;
    error?: string;
    user?: VerifiedSyncUser;
  };
  isOwnerRoleCode: (roleCode?: string) => boolean;
  getDbMode: () => 'cloud_sql' | 'fallback_memory';
  lookupIdempotency: (scope: string, key: string) => Promise<any | null>;
  claimIdempotency?: (
    key: string,
    meta: { entityType: string; branchId?: string | null; userId?: string | null }
  ) => Promise<{ claimed: boolean; existing?: { status?: string; response_json?: unknown } | null }>;
  releaseIdempotencyClaim?: (key: string) => Promise<void>;
  saveIdempotency: (
    scope: string,
    key: string,
    payload: any,
    meta?: { entityType?: string; branchId?: string | null; userId?: string | null; status?: string }
  ) => Promise<void>;
}

const VALID_ENTITY_TYPES = new Set<SyncEntityType>([
  'POS_SALE',
  'GOODS_RECEIPT',
  'WASTE_LOG',
  'STOCK_OPNAME',
  'STOCK_TRANSFER',
  'MARKDOWN_REQUEST',
  'SETTINGS_UPDATE',
]);

function resolveTargetRoute(
  entityType: SyncEntityType,
  payload: Record<string, unknown>
): { method: 'POST' | 'PUT'; url: string; body: Record<string, unknown> } | null {
  switch (entityType) {
    case 'POS_SALE':
      return {
        method: 'POST',
        url: '/api/pos/checkout',
        body: payload,
      };
    case 'GOODS_RECEIPT': {
      const poId = String(payload.poId || payload.purchaseOrderId || '').trim();
      if (!poId) return null;
      return {
        method: 'POST',
        url: '/api/admin/procurement/gr/receive-partial',
        body: {
          ...payload,
          poId,
        },
      };
    }
    case 'WASTE_LOG':
      return {
        method: 'POST',
        url: '/api/admin/waste',
        body: payload,
      };
    case 'STOCK_OPNAME': {
      if (Array.isArray(payload.counts) && payload.counts.length > 0) {
        return {
          method: 'POST',
          url: '/api/admin/inventory/stocktake/commit',
          body: payload,
        };
      }
      return {
        method: 'POST',
        url: '/api/admin/inventory/stock-opname/reconcile',
        body: payload,
      };
    }
    case 'STOCK_TRANSFER':
      return {
        method: 'POST',
        url: '/api/admin/inventory/transfer',
        body: payload,
      };
    case 'MARKDOWN_REQUEST':
      return {
        method: 'POST',
        url: '/api/admin/warehouse/rack-rotation-request',
        body: payload,
      };
    case 'SETTINGS_UPDATE':
      return {
        method: 'PUT',
        url: '/api/admin/system-settings',
        body: payload,
      };
    default:
      return null;
  }
}

async function dispatchInProcessExpress(
  app: Express,
  sourceReq: Request,
  target: { method: 'POST' | 'PUT'; url: string; body: Record<string, unknown> },
  clientMutationId: string
): Promise<{ statusCode: number; body: any }> {
  return new Promise((resolve) => {
    const socket = new Socket();
    const fakeReq = new IncomingMessage(socket) as any;
    fakeReq.method = target.method;
    fakeReq.url = target.url;
    fakeReq.originalUrl = target.url;
    fakeReq.path = target.url.split('?')[0];
    fakeReq.body = {
      ...target.body,
      idempotencyKey: target.body.idempotencyKey || clientMutationId,
      clientIdempotencyKey: target.body.clientIdempotencyKey || clientMutationId,
      client_mutation_id: clientMutationId,
    };

    const headers: Record<string, string | string[] | undefined> = {
      host: sourceReq.headers.host || 'localhost',
      'content-type': 'application/json',
      'x-requested-with': 'XMLHttpRequest',
      'x-client-mutation-id': clientMutationId,
      'idempotency-key': clientMutationId,
    };
    if (sourceReq.headers.authorization) headers.authorization = sourceReq.headers.authorization;
    if (sourceReq.headers['x-session-token']) headers['x-session-token'] = sourceReq.headers['x-session-token'];
    if (sourceReq.headers.cookie) headers.cookie = sourceReq.headers.cookie;
    if (sourceReq.headers.origin) headers.origin = sourceReq.headers.origin;
    if (sourceReq.headers['user-agent']) headers['user-agent'] = sourceReq.headers['user-agent'];
    fakeReq.headers = headers;
    fakeReq._body = true;

    const fakeRes = new ServerResponse(fakeReq) as any;
    let settled = false;
    let isResponseEnded = false;
    let statusCode = 200;
    const chunks: Buffer[] = [];
    const headerStore: Record<string, any> = {};

    Object.defineProperty(fakeRes, 'writableEnded', {
      get: () => isResponseEnded,
      configurable: true,
    });
    Object.defineProperty(fakeRes, 'headersSent', {
      get: () => isResponseEnded,
      configurable: true,
    });

    const finish = (parsedBody?: any) => {
      if (settled || isResponseEnded) return;
      settled = true;
      isResponseEnded = true;
      fakeRes.emit('finish');
      fakeRes.emit('close');
      if (parsedBody !== undefined) {
        resolve({ statusCode, body: parsedBody });
        return;
      }
      const rawText = Buffer.concat(chunks).toString('utf8');
      if (!rawText) {
        resolve({ statusCode, body: {} });
        return;
      }
      try {
        resolve({ statusCode, body: JSON.parse(rawText) });
      } catch {
        resolve({ statusCode, body: { message: rawText } });
      }
    };

    fakeRes.status = (code: number) => {
      if (!isResponseEnded) {
        statusCode = code;
        fakeRes.statusCode = code;
      }
      return fakeRes;
    };
    fakeRes.setHeader = (name: string, val: any) => {
      if (!isResponseEnded) {
        headerStore[String(name).toLowerCase()] = val;
      }
      return fakeRes;
    };
    fakeRes.getHeader = (name: string) => headerStore[String(name).toLowerCase()];
    fakeRes.removeHeader = (name: string) => {
      if (!isResponseEnded) {
        delete headerStore[String(name).toLowerCase()];
      }
    };
    fakeRes.json = (data: any) => {
      if (isResponseEnded) return fakeRes;
      finish(data);
      return fakeRes;
    };
    fakeRes.send = (data: any) => {
      if (isResponseEnded) return fakeRes;
      if (typeof data === 'object' && data !== null && !Buffer.isBuffer(data)) {
        finish(data);
      } else {
        if (data !== undefined && data !== null) chunks.push(Buffer.from(data));
        finish();
      }
      return fakeRes;
    };
    fakeRes.write = (chunk: any) => {
      if (isResponseEnded) return false;
      if (chunk !== undefined && chunk !== null) chunks.push(Buffer.from(chunk));
      return true;
    };
    fakeRes.end = (chunk?: any) => {
      if (isResponseEnded) return fakeRes;
      if (chunk !== undefined && chunk !== null) chunks.push(Buffer.from(chunk));
      if (fakeRes.statusCode) statusCode = fakeRes.statusCode;
      finish();
      return fakeRes;
    };

    try {
      (app as any).handle(fakeReq, fakeRes, (err?: any) => {
        if (err) {
          statusCode = typeof err?.status === 'number' ? err.status : 500;
          finish({ success: false, error: err?.message || 'Internal sync dispatch error' });
        } else {
          statusCode = 404;
          finish({ success: false, code: 'ROUTE_NOT_FOUND', error: `Sync target route not found: ${target.url}` });
        }
      });
    } catch (err: any) {
      statusCode = 500;
      finish({ success: false, error: err?.message || 'Sync dispatch threw an exception' });
    }
  });
}

const inFlightSyncMutations = new Set<string>();

export function createSyncBatchHandler(deps: SyncBatchHandlerDeps) {
  return async (req: Request, res: Response) => {
    const auth = deps.validateAuth(req);
    if (!auth.ok || !auth.user) {
      return res.status(auth.status || 401).json({
        success: false,
        code: auth.code || 'UNAUTHENTICATED',
        error: auth.error || 'Authentication required for batch sync.',
      });
    }

    const rawMutations = Array.isArray((req.body as any)?.mutations) ? (req.body as any).mutations : [];
    if (rawMutations.length === 0) {
      return res.json({
        success: true,
        dbMode: deps.getDbMode(),
        processed: 0,
        syncedCount: 0,
        conflictCount: 0,
        failedCount: 0,
        results: [],
      });
    }

    // Sort FIFO by created_at while preserving relative array order
    const ordered: QueuedSyncMutation[] = [...rawMutations].sort((a, b) => {
      const ta = a?.created_at ? new Date(a.created_at).getTime() : 0;
      const tb = b?.created_at ? new Date(b.created_at).getTime() : 0;
      if (Number.isFinite(ta) && Number.isFinite(tb) && ta !== tb) return ta - tb;
      return 0;
    });

    const user = auth.user;
    const isOwner = deps.isOwnerRoleCode(user.roleCode);
    const isBranchBound =
      !isOwner &&
      Boolean(user.branchId) &&
      user.branchId !== 'ALL' &&
      user.branchId !== 'CONSOLIDATED' &&
      user.branchId !== 'WH-CDC-01';

    const results: SyncBatchMutationResult[] = [];
    let syncedCount = 0;
    let conflictCount = 0;
    let failedCount = 0;

    for (const m of ordered) {
      const mutationId = String(m?.client_mutation_id || '').trim();
      const entityType = String(m?.entity_type || '').trim() as SyncEntityType;
      const payload = m?.payload && typeof m.payload === 'object' ? { ...(m.payload as Record<string, unknown>) } : {};
      const explicitBranchId = String(m?.branch_id || (payload.storeId as string) || (payload.branchId as string) || '').trim();
      const branchId = explicitBranchId || String(user.branchId || 'ALL');

      if (!mutationId || !VALID_ENTITY_TYPES.has(entityType)) {
        failedCount += 1;
        results.push({
          client_mutation_id: mutationId || 'UNKNOWN',
          entity_type: entityType,
          status: 'FAILED',
          code: 'INVALID_MUTATION',
          error: 'Valid client_mutation_id and supported entity_type are required.',
        });
        continue;
      }

      // 1. Branch-scope RBAC guard per queued mutation (before claiming idempotency)
      if (isBranchBound) {
        if (
          explicitBranchId &&
          explicitBranchId !== user.branchId
        ) {
          conflictCount += 1;
          results.push({
            client_mutation_id: mutationId,
            entity_type: entityType,
            status: 'CONFLICT',
            code: 'BRANCH_SCOPE_FORBIDDEN',
            error: `Branch-bound user (${user.branchId}) cannot sync mutation for branch '${explicitBranchId}'.`,
          });
          continue;
        }
        // Force payload branch scope to user's assigned branch when omitted
        if (!payload.storeId && user.branchId) {
          payload.storeId = user.branchId;
        }
      }

      // 2. Check existing completed idempotency BEFORE any side effect
      const cached = await deps.lookupIdempotency('sync_batch', mutationId);
      if (cached) {
        syncedCount += 1;
        results.push({
          client_mutation_id: mutationId,
          entity_type: entityType,
          status: 'SYNCED',
          idempotentReplay: true,
          result: cached,
        });
        continue;
      }

      const target = resolveTargetRoute(entityType, payload);
      if (!target) {
        failedCount += 1;
        results.push({
          client_mutation_id: mutationId,
          entity_type: entityType,
          status: 'FAILED',
          code: 'INVALID_SYNC_TARGET',
          error: `Cannot map entity_type '${entityType}' payload to an API endpoint.`,
        });
        continue;
      }

      // 3. Atomic in-flight claim (prevents double execution across concurrent sync retries)
      if (inFlightSyncMutations.has(mutationId)) {
        conflictCount += 1;
        results.push({
          client_mutation_id: mutationId,
          entity_type: entityType,
          status: 'CONFLICT',
          code: 'MUTATION_IN_PROGRESS',
          error: `Mutation '${mutationId}' is already being processed concurrently.`,
        });
        continue;
      }
      inFlightSyncMutations.add(mutationId);

      let dbClaimed = false;
      try {
        if (deps.claimIdempotency) {
          const claim = await deps.claimIdempotency(mutationId, {
            entityType,
            branchId,
            userId: user.id,
          });
          if (!claim.claimed) {
            if (claim.existing?.status === 'SYNCED') {
              syncedCount += 1;
              results.push({
                client_mutation_id: mutationId,
                entity_type: entityType,
                status: 'SYNCED',
                idempotentReplay: true,
                result: claim.existing.response_json ?? {},
              });
            } else {
              conflictCount += 1;
              results.push({
                client_mutation_id: mutationId,
                entity_type: entityType,
                status: 'CONFLICT',
                code: 'MUTATION_IN_PROGRESS',
                error: `Mutation '${mutationId}' is currently in flight on another instance.`,
              });
            }
            continue;
          }
          dbClaimed = true;
        }

        const dispatchRes = await dispatchInProcessExpress(deps.app, req, target, mutationId);
        if (dispatchRes.statusCode >= 200 && dispatchRes.statusCode < 300 && dispatchRes.body?.success !== false) {
          await deps.saveIdempotency('sync_batch', mutationId, dispatchRes.body, {
            entityType,
            branchId,
            userId: user.id,
            status: 'SYNCED',
          });
          syncedCount += 1;
          results.push({
            client_mutation_id: mutationId,
            entity_type: entityType,
            status: 'SYNCED',
            idempotentReplay: Boolean(dispatchRes.body?.deduplicated),
            result: dispatchRes.body,
          });
        } else {
          if (dbClaimed && deps.releaseIdempotencyClaim) {
            await deps.releaseIdempotencyClaim(mutationId);
          }
          if (dispatchRes.statusCode === 409 || dispatchRes.statusCode === 422 || dispatchRes.statusCode === 403) {
            conflictCount += 1;
            results.push({
              client_mutation_id: mutationId,
              entity_type: entityType,
              status: 'CONFLICT',
              code: dispatchRes.body?.code || `HTTP_${dispatchRes.statusCode}`,
              error: dispatchRes.body?.error || dispatchRes.body?.message || 'Conflict while applying queued mutation.',
              result: dispatchRes.body,
            });
          } else {
            failedCount += 1;
            results.push({
              client_mutation_id: mutationId,
              entity_type: entityType,
              status: 'FAILED',
              code: dispatchRes.body?.code || `HTTP_${dispatchRes.statusCode}`,
              error: dispatchRes.body?.error || dispatchRes.body?.message || 'Failed to apply queued mutation.',
              result: dispatchRes.body,
            });
          }
        }
      } catch (err: any) {
        if (dbClaimed && deps.releaseIdempotencyClaim) {
          await deps.releaseIdempotencyClaim(mutationId).catch(() => {});
        }
        failedCount += 1;
        results.push({
          client_mutation_id: mutationId,
          entity_type: entityType,
          status: 'FAILED',
          code: err?.code || 'SYNC_DISPATCH_ERROR',
          error: err?.message || 'Unexpected error while processing queued mutation.',
        });
      } finally {
        inFlightSyncMutations.delete(mutationId);
      }
    }

    return res.json({
      success: true,
      dbMode: deps.getDbMode(),
      processed: results.length,
      syncedCount,
      conflictCount,
      failedCount,
      results,
    });
  };
}
