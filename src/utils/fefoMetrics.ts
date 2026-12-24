import type { InventoryBatch } from '../types/index.ts';

export interface UnifiedFefoMetrics {
  storeScope: string;
  activeBatches: InventoryBatch[];
  criticalBatches: InventoryBatch[];
  warningBatches: InventoryBatch[];
  freshBatches: InventoryBatch[];
  totalActiveBatches: number;
  criticalCount: number;
  warningCount: number;
  freshCount: number;
  shrinkageRiskValueIDR: number;
  activeDiscountBatchCount: number;
  nearExpiryOrQuarantinedCount: number;
  totalActiveUnits: number;
}

/**
 * Single Source of Truth aggregation function for ALL FEFO KPI cards
 * (Total Batch Aktif, Kritis <= 2 Hari, Waspada 3-5 Hari, Nilai Risiko Susut)
 * and the Executive Stock Ticker. Guarantees zero discrepancies across views.
 */
export function computeUnifiedFefoMetrics(
  batches: InventoryBatch[],
  selectedStore?: string
): UnifiedFefoMetrics {
  const normalizedScope =
    !selectedStore || selectedStore === 'CONSOLIDATED' || selectedStore === 'ALL'
      ? 'CONSOLIDATED'
      : selectedStore;

  const activeBatches = (batches || []).filter((b) => {
    const qty = Number(b.currentStock) || 0;
    if (qty <= 0) return false;
    if (b.status === 'depleted' || b.status === 'recalled') return false;
    if (normalizedScope !== 'CONSOLIDATED' && b.storeId !== normalizedScope) return false;
    return true;
  });

  const criticalBatches = activeBatches.filter((b) => Number(b.daysUntilExpiry) <= 2);
  const warningBatches = activeBatches.filter(
    (b) => Number(b.daysUntilExpiry) > 2 && Number(b.daysUntilExpiry) <= 5
  );
  const freshBatches = activeBatches.filter((b) => Number(b.daysUntilExpiry) > 5);

  const atRiskBatches = [...criticalBatches, ...warningBatches];
  const shrinkageRiskValueIDR = atRiskBatches.reduce(
    (sum, b) => sum + Math.round((Number(b.currentStock) || 0) * (Number(b.unitCost) || 0)),
    0
  );

  const activeDiscountBatchCount = activeBatches.filter(
    (b) => (Number(b.markdownDiscountPercent) || 0) > 0 || b.markdownStatus === 'Marked Down'
  ).length;

  const nearExpiryOrQuarantinedCount = activeBatches.filter(
    (b) =>
      Number(b.daysUntilExpiry) <= 5 ||
      b.status === 'quarantined' ||
      b.markdownStatus === 'Marked Down' ||
      (Number(b.markdownDiscountPercent) || 0) > 0
  ).length;

  const totalActiveUnits = activeBatches.reduce(
    (sum, b) => sum + (Number(b.currentStock) || 0),
    0
  );

  return {
    storeScope: normalizedScope,
    activeBatches,
    criticalBatches,
    warningBatches,
    freshBatches,
    totalActiveBatches: activeBatches.length,
    criticalCount: criticalBatches.length,
    warningCount: warningBatches.length,
    freshCount: freshBatches.length,
    shrinkageRiskValueIDR,
    activeDiscountBatchCount,
    nearExpiryOrQuarantinedCount,
    totalActiveUnits: Number(totalActiveUnits.toFixed(2)),
  };
}
