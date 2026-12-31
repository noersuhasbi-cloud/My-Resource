import React, { Suspense, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import type {
  B2BWholesaleOrder,
  InventoryBatch,
  InventoryItem,
  PickerOrder,
  PurchaseOrder,
  QCInspectionRecord,
  RemovalStrategyConfig,
  RemovalStrategyType,
  StockTransferRecord,
  StoreInventoryStock,
  WarehouseBinLocation,
  WasteRecord,
  WholesaleProduct,
  StoreOutletSchedule,
  StaffShiftSession,
  WarehouseRackConfig,
  ReturnableContainerRecord,
  ReturnableDirection,
  ItemClassification,
  CrossDocumentNavTarget,
  VendorBillBridgeTarget,
  InventorySubModulesFlags,
} from '../../types/index.ts';
import type { AdminDashboardTab } from './AdminSidebar';
import { apiClient } from '../../services/apiClient';
import { formatIDR } from '../../utils/formatters';
import { getBpjphExpiryInfo } from '../../utils/indonesianCompliance';
import { useTranslation } from '../../i18n/I18nContext';
import { ModularEcosystemPattern } from '../BrandPatterns';
import { CurrencyIdrInput, QuantityInput } from '../common/NumericInputs';
import {
  canSessionViewValuation,
  normalizeEnterpriseRole,
  isSessionBranchScoped,
  getSessionAssignedBranchId,
  isOwnerRoleCode,
  mergeInventorySubModules,
} from '../../utils/rbac';
import {
  formatMultiUomStock,
  getEnterpriseSkuProfile,
  resolveEffectiveRemovalStrategy,
  resolveLotAndFefoForTier,
} from '../../utils/inventorySkuHelper';
import {
  ArrowRightLeft,
  Barcode,
  Boxes,
  Camera,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  ClipboardList,
  Clock,
  Eye,
  Filter,
  Kanban,
  Layers,
  LayoutGrid,
  List,
  MapPin,
  MoreVertical,
  Package,
  PackageCheck,
  Plus,
  RotateCcw,
  Search,
  Settings2,
  ShieldAlert,
  ShoppingBag,
  SlidersHorizontal,
  Snowflake,
  Store,
  Sun,
  Tag,
  Thermometer,
  Trash2,
  Truck,
  Warehouse,
  X,
  Scissors,
  Zap,
  GitBranch,
  PackageMinus,
} from 'lucide-react';
import { BarcodeShelfLabelModal } from './BarcodeShelfLabelModal';
import { WarehouseRackSetupPanel } from './WarehouseRackSetupPanel';
import { RackBlindOpnamePanel } from './RackBlindOpnamePanel';
import { RepackBundlePanel } from './RepackBundlePanel';
import { FefoHeatmapRackVisualizer } from './FefoHeatmapRackVisualizer';
import { FlashSaleClearanceModal } from './FlashSaleClearanceModal';
import { ItemTraceabilityModal } from './ItemTraceabilityModal';

const MobileBarcodeScannerModal = React.lazy(() =>
  import('../MobileBarcodeScannerModal').then((m) => ({ default: m.MobileBarcodeScannerModal }))
);

interface EnterpriseInventoryViewProps {
  theme: 'light' | 'dark';
  activeStaffSession?: StaffShiftSession | null;
  enableB2BFeatures?: boolean;
  selectedOutletFilter: string;
  onOutletFilterChange: (val: string) => void;
  selectedStorageZoneFilter: string;
  onStorageZoneFilterChange: (val: string) => void;
  inventorySearch: string;
  onInventorySearchChange: (val: string) => void;
  filteredTiers: StoreInventoryStock[];
  allTiers: StoreInventoryStock[];
  inventory: InventoryItem[];
  batches: InventoryBatch[];
  warehouseBins: WarehouseBinLocation[];
  purchaseOrders: PurchaseOrder[];
  qcInspections: QCInspectionRecord[];
  storeOutlets?: StoreOutletSchedule[];
  stockTransfers: StockTransferRecord[];
  pickerOrders: PickerOrder[];
  b2bOrders: B2BWholesaleOrder[];
  wholesaleProducts: WholesaleProduct[];
  wasteRecords: WasteRecord[];
  removalStrategies: RemovalStrategyConfig | null;
  onSaveRemovalStrategies: (next: Partial<RemovalStrategyConfig>) => Promise<void>;
  onNavigateTab: (tab: AdminDashboardTab) => void;
  onNavigateToDocument?: (nav: CrossDocumentNavTarget) => void;
  onNavigateToProcurementDoc?: (subTab: 'pr' | 'po' | 'gr', docId: string) => void;
  onNavigateToVendorBill?: (bridge: Omit<VendorBillBridgeTarget, 'triggerNonce'>) => void;
  onAuditSku: (sku: string) => void;
  onEditTier: (tier: StoreInventoryStock) => void;
  onRefreshData?: () => Promise<void> | void;
  onShowToast: (title: string, message: string) => void;
  allowWarehouseStockOpname?: boolean;
  inventorySubModules?: InventorySubModulesFlags;
  renderStocktakeImport?: () => React.ReactNode;
  renderStockAdjustmentImport?: () => React.ReactNode;
}

type InventoryViewMode = 'kanban' | 'list' | 'racks' | 'fefo_heatmap' | 'stocktake_opname' | 'stock_adjustment' | 'repack_bundle' | 'returnables';
type ListDisplayMode = 'table' | 'grid';
type InventoryGroupBy = 'none' | 'zone' | 'strategy' | 'channel' | 'branch';
type ChannelFilter = 'ALL' | 'B2C' | 'B2B' | 'BOTH';
type HubScope = 'ALL' | 'CDC' | 'DARK_STORE' | 'RETAIL_FRONTS';

interface MediaInspectorTarget {
  sku: string;
  productName: string;
  category: string;
  unit: string;
  unitCost: number;
  sellingPrice: number;
  physicalStock: number;
  availableStock: number;
  reservedStock: number;
  incomingStock: number;
  storeName: string;
  binLocation: string;
  rackBinCode?: string;
  strategy: RemovalStrategyType;
  salesChannel?: 'B2C' | 'B2B' | 'BOTH';
  image?: string;
  b2cImageUrl?: string;
  b2bImageUrl?: string;
  uomConversion?: StoreInventoryStock['uomConversion'];
}

const HUB_DEFINITIONS: {
  id: Exclude<HubScope, 'ALL'>;
  title: string;
  subtitle: string;
  storeIds: string[];
  code: string;
}[] = [
  {
    id: 'CDC',
    title: 'Central Distribution Center',
    subtitle: 'Senopati CDC · Master Cold-Chain & B2B Bulk Staging',
    storeIds: ['store-jkt-senopati'],
    code: 'WH-CDC-01',
  },
  {
    id: 'DARK_STORE',
    title: 'Dark Store Fulfillment Hub',
    subtitle: 'PIK 2 The Avenue · Same-Day Express & Click-and-Collect',
    storeIds: ['store-jkt-pik'],
    code: 'WH-DRK-02',
  },
  {
    id: 'RETAIL_FRONTS',
    title: 'Retail Fronts & Regional Stores',
    subtitle: 'Bandung Dago, Menteng, Surabaya & Bali Branches',
    storeIds: ['store-bdg-dago', 'store-jkt-menteng', 'store-sby-gubeng', 'store-bali-canggu'],
    code: 'WH-RTL-03',
  },
];

const CATEGORY_LABELS: Record<string, string> = {
  produce: 'Fresh Produce (Cold Chilled)',
  bakery: 'Artisan Bakery',
  dairy_eggs: 'Dairy & Farm Fresh Eggs',
  meat_seafood: 'Butchery & Seafood (Freezer)',
  pantry_coffee: 'Pantry & Roasted Coffee',
  pantry_staples: 'B2B Sembako & Rice',
  cooking_oil: 'B2B Cooking Oil',
  instant_noodles: 'B2B Instant Noodles',
  beverages: 'B2B Beverages & Coffee',
  household_hygiene: 'B2B Household & Hygiene',
};

export const EnterpriseInventoryView: React.FC<EnterpriseInventoryViewProps> = ({
  theme,
  activeStaffSession,
  enableB2BFeatures = false,
  selectedOutletFilter,
  onOutletFilterChange,
  selectedStorageZoneFilter,
  onStorageZoneFilterChange,
  inventorySearch,
  onInventorySearchChange,
  filteredTiers,
  allTiers,
  inventory,
  batches,
  warehouseBins,
  purchaseOrders,
  qcInspections,
  storeOutlets = [],
  stockTransfers,
  pickerOrders,
  b2bOrders,
  wholesaleProducts,
  wasteRecords,
  removalStrategies,
  onSaveRemovalStrategies,
  onNavigateTab,
  onNavigateToDocument,
  onAuditSku,
  onEditTier,
  onRefreshData,
  onShowToast,
  allowWarehouseStockOpname = false,
  inventorySubModules,
  renderStocktakeImport,
  renderStockAdjustmentImport,
}) => {
  const invSub = useMemo(
    () => mergeInventorySubModules(inventorySubModules),
    [inventorySubModules]
  );
  const { dict, language } = useTranslation();
  const inv = dict.inventory;
  const isLight = theme === 'light';
  const canViewValuation = canSessionViewValuation(activeStaffSession);
  const canonicalRole = activeStaffSession ? normalizeEnterpriseRole(activeStaffSession.userRole) : 'super_admin';
  const isBranchScoped = isSessionBranchScoped(activeStaffSession);
  const lockedBranchId = getSessionAssignedBranchId(activeStaffSession) || 'store-jkt-senopati';
  const canManageWarehouseTopology =
    canonicalRole === 'warehouse' ||
    canonicalRole === 'store_manager' ||
    canonicalRole === 'coo' ||
    canonicalRole === 'super_admin';
  const isWarehouseStaff = canonicalRole === 'warehouse' && !canViewValuation;
  const canAccessStockOpname = canManageWarehouseTopology && (!isWarehouseStaff || allowWarehouseStockOpname);
  const canAccessStockAdjustment =
    !isWarehouseStaff &&
    (canonicalRole === 'super_admin' || canonicalRole === 'coo' || canonicalRole === 'store_manager');
  const roleCodeUpper = String(activeStaffSession?.roleCode || '').toUpperCase();
  const isFinanceRole =
    roleCodeUpper === 'FINANCE_MANAGER' ||
    roleCodeUpper === 'AP_STAFF' ||
    roleCodeUpper === 'AR_STAFF' ||
    roleCodeUpper === 'ACCOUNTING_TAX' ||
    roleCodeUpper === 'HEAD_ACCOUNTING';
  const canViewReturnableDeposits =
    !isWarehouseStaff &&
    (canViewValuation ||
      isFinanceRole ||
      canonicalRole === 'super_admin' ||
      canonicalRole === 'admin' ||
      canonicalRole === 'coo' ||
      canonicalRole === 'store_manager');
  const canEditFefoRules =
    !activeStaffSession ||
    isOwnerRoleCode(activeStaffSession.roleCode) ||
    (!activeStaffSession.roleCode && canonicalRole === 'super_admin');
  const canViewFefoRulesReadOnly =
    !canEditFefoRules &&
    (canonicalRole === 'store_manager' ||
      canonicalRole === 'coo' ||
      roleCodeUpper === 'WAREHOUSE_HEAD');
  const canOpenFefoRules = canEditFefoRules || canViewFefoRulesReadOnly;
  const canEditWarehouseRules = canEditFefoRules;
  const [viewMode, setViewMode] = useState<InventoryViewMode>('list');
  const [listDisplayMode, setListDisplayMode] = useState<ListDisplayMode>('table');
  const [isTelemetryCollapsed, setIsTelemetryCollapsed] = useState<boolean>(false);
  const [nearExpiryOnly, setNearExpiryOnly] = useState<boolean>(false);
  const [groupBy, setGroupBy] = useState<InventoryGroupBy>('none');
  const [currentPage, setCurrentPage] = useState<number>(1);
  const [isMoreTabsOpen, setIsMoreTabsOpen] = useState<boolean>(false);
  const [moreTabsPos, setMoreTabsPos] = useState<{ top: number; left: number } | null>(null);
  const [isFilterMenuOpen, setIsFilterMenuOpen] = useState<boolean>(false);
  const [openRowMenu, setOpenRowMenu] = useState<{
    rowId: string;
    top: number;
    right: number;
    openUpward: boolean;
  } | null>(null);
  const [inspectedRowId, setInspectedRowId] = useState<string | null>(null);
  const moreTabsRef = useRef<HTMLDivElement | null>(null);
  const moreTabsBtnRef = useRef<HTMLButtonElement | null>(null);
  const moreTabsMenuRef = useRef<HTMLDivElement | null>(null);
  const filterMenuRef = useRef<HTMLDivElement | null>(null);
  const omniSearchInputRef = useRef<HTMLInputElement | null>(null);

  const [hubFilter, setHubFilter] = useState<HubScope>('ALL');
  const [channelFilter, setChannelFilter] = useState<ChannelFilter>('ALL');
  const [strategyFilter, setStrategyFilter] = useState<'ALL' | RemovalStrategyType>('ALL');
  const [classificationFilter, setClassificationFilter] = useState<'ALL' | ItemClassification>('ALL');
  const [ownershipFilter, setOwnershipFilter] = useState<'ALL' | 'OWNED' | 'CONSIGNMENT'>('ALL');
  const [includeB2BCatalogRows, setIncludeB2BCatalogRows] = useState<boolean>(true);
  const [showStrategyModal, setShowStrategyModal] = useState<boolean>(false);
  const [showBarcodeLabelModal, setShowBarcodeLabelModal] = useState<boolean>(false);
  const [showLookupScanner, setShowLookupScanner] = useState<boolean>(false);
  const [opnameWorkspaceMode, setOpnameWorkspaceMode] = useState<'standard_import' | 'rack_blind'>('standard_import');
  const [savingStrategy, setSavingStrategy] = useState<boolean>(false);
  const [mediaInspector, setMediaInspector] = useState<MediaInspectorTarget | null>(null);
  const [traceabilityTarget, setTraceabilityTarget] = useState<{ sku: string; productName: string } | null>(null);
  const [failedImages, setFailedImages] = useState<Record<string, boolean>>({});
  const [warehouseRacks, setWarehouseRacks] = useState<WarehouseRackConfig[]>([]);
  const [flashSaleTargetBatch, setFlashSaleTargetBatch] = useState<InventoryBatch | null>(null);

  const updateMoreTabsPosition = React.useCallback(() => {
    const trigger = moreTabsBtnRef.current;
    if (!trigger) return;
    const rect = trigger.getBoundingClientRect();
    const menuWidth = Math.min(240, window.innerWidth - 24);
    const left = Math.max(12, Math.min(window.innerWidth - menuWidth - 12, rect.right - menuWidth));
    const top = rect.bottom + 4;
    setMoreTabsPos({ top, left });
  }, []);

  useEffect(() => {
    if (!isMoreTabsOpen) return;
    updateMoreTabsPosition();
    const handleReposition = () => updateMoreTabsPosition();
    window.addEventListener('resize', handleReposition);
    window.addEventListener('scroll', handleReposition, true);
    return () => {
      window.removeEventListener('resize', handleReposition);
      window.removeEventListener('scroll', handleReposition, true);
    };
  }, [isMoreTabsOpen, updateMoreTabsPosition]);

  useEffect(() => {
    const handleOutsideClick = (e: MouseEvent) => {
      const target = e.target as Node | null;
      if (
        target &&
        !moreTabsRef.current?.contains(target) &&
        !moreTabsBtnRef.current?.contains(target) &&
        !moreTabsMenuRef.current?.contains(target)
      ) {
        setIsMoreTabsOpen(false);
      }
      if (filterMenuRef.current && target && !filterMenuRef.current.contains(target)) {
        setIsFilterMenuOpen(false);
      }
      setOpenRowMenu(null);
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setIsMoreTabsOpen(false);
        setIsFilterMenuOpen(false);
        setOpenRowMenu(null);
        setInspectedRowId(null);
      }
    };
    document.addEventListener('mousedown', handleOutsideClick);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleOutsideClick);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, []);
  const [returnableRecords, setReturnableRecords] = useState<ReturnableContainerRecord[]>([]);
  const [returnableSummary, setReturnableSummary] = useState<{
    totalIssuedUnits: number;
    totalReturnedUnits: number;
    totalOutstandingUnits: number;
    supplierHeldUnits?: number;
    customerDepositLiabilityIDR: number;
    supplierDepositAssetIDR: number;
  } | null>(null);
  const [isLoadingReturnables, setIsLoadingReturnables] = useState<boolean>(false);
  const [isSubmittingReturnable, setIsSubmittingReturnable] = useState<boolean>(false);
  useEffect(() => {
    if (viewMode === 'stocktake_opname' && !canAccessStockOpname) {
      setViewMode('list');
    } else if (viewMode === 'stock_adjustment' && !canAccessStockAdjustment) {
      setViewMode('list');
    } else if (viewMode === 'kanban' && !invSub.kanbanOperations) {
      setViewMode('list');
    } else if (viewMode === 'fefo_heatmap' && !invSub.fefoRackHeatmap) {
      setViewMode('list');
    } else if (viewMode === 'racks' && !invSub.warehouseRackSetup) {
      setViewMode('list');
    } else if (viewMode === 'repack_bundle' && !invSub.repacking) {
      setViewMode('list');
    } else if (viewMode === 'returnables' && !invSub.cratesDeposits) {
      setViewMode('list');
    }
  }, [
    viewMode,
    canAccessStockOpname,
    canAccessStockAdjustment,
    invSub.kanbanOperations,
    invSub.fefoRackHeatmap,
    invSub.warehouseRackSetup,
    invSub.repacking,
    invSub.cratesDeposits,
  ]);
  const [retDirection, setRetDirection] = useState<ReturnableDirection>('OUT_TO_CUSTOMER');
  const [retContainerType, setRetContainerType] = useState<string>('KRAT_PLASTIK_BUAH');
  const [retCounterparty, setRetCounterparty] = useState<string>('');
  const [retQtyIssued, setRetQtyIssued] = useState<number>(10);
  const [retDepositPerUnit, setRetDepositPerUnit] = useState<number>(50000);
  const [retRefDoc, setRetRefDoc] = useState<string>('');
  const [retSettlementAccount, setRetSettlementAccount] = useState<'1010' | '1020' | '1200'>('1010');
  const [retPartialReturnMap, setRetPartialReturnMap] = useState<Record<string, number>>({});
  const [isSecondaryTelemetryOpen, setIsSecondaryTelemetryOpen] = useState<boolean>(false);
  const [isReturnableModalOpen, setIsReturnableModalOpen] = useState<boolean>(false);

  const loadReturnables = React.useCallback(async () => {
    setIsLoadingReturnables(true);
    try {
      const res = await apiClient.getReturnableContainers({ storeId: selectedOutletFilter });
      setReturnableRecords(res.records || []);
      setReturnableSummary(res.summary || null);
    } catch {
      // keep silent on initial load if forbidden for restricted viewer
    } finally {
      setIsLoadingReturnables(false);
    }
  }, [selectedOutletFilter]);

  React.useEffect(() => {
    if (viewMode === 'returnables') {
      loadReturnables();
    }
  }, [viewMode, loadReturnables]);

  React.useEffect(() => {
    if (viewMode !== 'repack_bundle') return;
    apiClient
      .getWarehouseRacks(selectedOutletFilter)
      .then((res) => setWarehouseRacks(res.racks || []))
      .catch(() => {});
  }, [viewMode, selectedOutletFilter]);

  const cardClass =
    'gm-theme-card border shadow-sm rounded-2xl transition-colors duration-200';
  const subCardClass =
    'gm-theme-subcard border rounded-xl transition-colors duration-200';
  const textTitle = 'text-[var(--theme-text-primary)]';
  const textMuted = 'text-[var(--theme-text-muted)]';
  const tableHeaderClass =
    'gm-table-head border-b font-semibold uppercase text-[10px] tracking-wider';
  const inputClass =
    'gm-input border focus:outline-none';
  const modalClass =
    'gm-theme-card border shadow-2xl rounded-2xl';

  // Aggregate summary metrics across retail tiers + B2B catalog (merchandise excludes Fixed Assets & Consumables)
  const summaryMetrics = useMemo(() => {
    const retailValuation = allTiers
      .filter((t) => {
        if (t.itemClassification && t.itemClassification !== 'MERCHANDISE') return false;
        const invMeta = inventory.find((it) => it.sku === t.sku);
        return !(t.isConsignment || invMeta?.isConsignment);
      })
      .reduce((sum, t) => sum + (t.physicalStock || 0) * (t.unitCost || 0), 0);
    const b2bValuation = wholesaleProducts.reduce(
      (sum, p) => sum + (p.currentStockBaseUnits || 0) * Math.round((p.baseUnitPrice || 0) * 0.72),
      0
    );
    const totalPhysicalBaseUnits =
      allTiers.reduce((s, t) => s + (t.physicalStock || 0), 0) +
      wholesaleProducts.reduce((s, p) => s + (p.currentStockBaseUnits || 0), 0);
    const totalReserved = allTiers.reduce((s, t) => s + (t.reservedStock || 0), 0);
    const nearExpiryLots = batches.filter(
      (b) => b.currentStock > 0 && (b.status === 'near_expiry' || b.status === 'critical' || (b.daysUntilExpiry ?? 99) <= 5)
    ).length;
    const quarantinedLots = batches.filter(
      (b) => b.status === 'quarantined' || b.status === 'recalled' || b.status === 'expired'
    ).length;

    return {
      totalValuationIDR: retailValuation + b2bValuation,
      totalPhysicalBaseUnits,
      totalReserved,
      nearExpiryLots,
      quarantinedLots,
    };
  }, [allTiers, wholesaleProducts, batches, inventory]);

  // Build B2B Wholesale virtual Stock Quant rows for unified B2B + B2C list view
  const wholesaleQuantRows = useMemo(() => {
    if (!includeB2BCatalogRows) return [];
    const effectiveOutlet = isBranchScoped ? lockedBranchId : selectedOutletFilter;
    if (effectiveOutlet !== 'ALL' && effectiveOutlet !== 'CONSOLIDATED' && effectiveOutlet !== 'store-jkt-senopati') {
      return [];
    }
    return wholesaleProducts
      .filter((prod) => {
        if (selectedStorageZoneFilter !== 'ALL') {
          const isCold = prod.sku.includes('TELUR') || prod.sku.includes('SUSU');
          if (selectedStorageZoneFilter === 'cold_chilled' && !isCold) return false;
          if (selectedStorageZoneFilter === 'ambient' && isCold) return false;
          if (selectedStorageZoneFilter === 'freezer') return false;
        }
        return true;
      })
      .map((prod) => {
        const estimatedUnitCost = Math.round(prod.baseUnitPrice * 0.72);
        const reservedB2B = b2bOrders
          .filter((o) => o.status === 'PENDING_FINANCE' || o.status === 'CONFIRMED' || o.status === 'PICKING')
          .reduce(
            (sum, o) =>
              sum +
              o.items
                .filter((it) => it.product?.sku === prod.sku)
                .reduce((s2, it) => s2 + (it.baseUnitsCalculated || 0), 0),
            0
          );
        const physical = prod.currentStockBaseUnits;
        const available = Math.max(0, physical - reservedB2B);
        const isCold = prod.sku.includes('SUSU') || prod.sku.includes('TELUR');
        return {
          id: `B2B-QUANT-${prod.id}`,
          sku: prod.sku,
          productName: prod.name,
          category: prod.category,
          storeId: 'store-jkt-senopati',
          storeName: 'Central Distribution Center (B2B Hub)',
          warehouseZoneId: isCold ? 'WH-JKT-SEN-COLD' : 'WH-JKT-SEN-AMB',
          storageType: (isCold ? 'cold_chilled' : 'ambient') as 'ambient' | 'cold_chilled' | 'freezer',
          physicalStock: physical,
          availableStock: available,
          reservedStock: reservedB2B,
          incomingStock: 0,
          unitCost: estimatedUnitCost,
          sellingPrice: prod.baseUnitPrice,
          unit: prod.baseUnit,
          image: prod.b2bImageUrl || prod.image,
          isWholesaleRow: true as const,
          sourceTier: undefined as StoreInventoryStock | undefined,
        };
      });
  }, [
    includeB2BCatalogRows,
    wholesaleProducts,
    b2bOrders,
    isBranchScoped,
    lockedBranchId,
    selectedOutletFilter,
    selectedStorageZoneFilter,
  ]);

  // Unified filtered rows supporting Omni-Search across Product Name, SKU, Lot/Batch ID, Bin Location, and Barcodes
  const enrichedListRows = useMemo(() => {
    const effectiveOutlet = isBranchScoped ? lockedBranchId : selectedOutletFilter;
    const baseTiersSource = allTiers.length > 0 ? allTiers : filteredTiers;
    const outletAndZoneTiers = baseTiersSource.filter((tier) => {
      if (effectiveOutlet !== 'ALL' && effectiveOutlet !== 'CONSOLIDATED' && tier.storeId !== effectiveOutlet) {
        return false;
      }
      if (selectedStorageZoneFilter !== 'ALL' && tier.storageType !== selectedStorageZoneFilter) {
        return false;
      }
      return true;
    });

    const retailRows = outletAndZoneTiers.map((tier) => ({
      ...tier,
      isWholesaleRow: false as const,
      sourceTier: tier,
      image: tier.image || tier.b2cImageUrl || tier.b2bImageUrl,
    }));
    const combined = [...retailRows, ...wholesaleQuantRows];
    const query = inventorySearch.trim().toLowerCase();

    return combined
      .map((row) => {
        const invMeta = inventory.find((it) => it.sku === row.sku);
        const storedImage =
          row.image ||
          (!row.isWholesaleRow ? row.b2cImageUrl || row.b2bImageUrl : undefined) ||
          invMeta?.image ||
          invMeta?.b2cImageUrl ||
          invMeta?.b2bImageUrl;
        const storedSalesChannel =
          (!row.isWholesaleRow ? row.salesChannel : 'B2B') || invMeta?.salesChannel;
        const storedUomConversion =
          (!row.isWholesaleRow ? row.uomConversion : undefined) || invMeta?.uomConversion;
        const storedRackLocation =
          (!row.isWholesaleRow ? row.rackBinCode || row.binLocation : row.sourceTier?.binLocation) ||
          invMeta?.binLocation;
        const profile = getEnterpriseSkuProfile(
          row.sku,
          row.category,
          row.unit,
          storedImage,
          {
            salesChannel: storedSalesChannel,
            image: storedImage,
            b2cImageUrl: (!row.isWholesaleRow ? row.b2cImageUrl : undefined) || invMeta?.b2cImageUrl || storedImage,
            b2bImageUrl: (!row.isWholesaleRow ? row.b2bImageUrl : undefined) || invMeta?.b2bImageUrl || storedImage,
            uomConversion: storedUomConversion,
            binLocation: storedRackLocation,
          }
        );
        const strategy = resolveEffectiveRemovalStrategy(row.sku, row.category, removalStrategies);
        const lotInfo = resolveLotAndFefoForTier(
          row.sku,
          row.storeId,
          row.warehouseZoneId,
          batches,
          warehouseBins,
          strategy,
          profile.defaultBinLocation,
          storedRackLocation
        );
        const safePhysical = Math.max(0, Number(row.physicalStock) || 0);
        const safeReserved = Math.max(0, Number(row.reservedStock) || 0);
        const safeAvailable = Math.max(0, Number((safePhysical - safeReserved).toFixed(2)));
        const uomBreakdown = formatMultiUomStock(safePhysical, profile.uomConversion, language);
        const availableUom = formatMultiUomStock(safeAvailable, profile.uomConversion, language);
        const isConsignment = Boolean((!row.isWholesaleRow && row.isConsignment) || invMeta?.isConsignment);
        const totalValuation = isConsignment ? 0 : safePhysical * (row.unitCost || 0);
        const itemClassification: ItemClassification =
          (!row.isWholesaleRow && row.itemClassification) ||
          invMeta?.itemClassification ||
          'MERCHANDISE';

        const urgentBatch =
          batches.find(
            (b) =>
              b.sku === row.sku &&
              (b.storeId === row.storeId || row.storeId === 'CONSOLIDATED') &&
              b.currentStock > 0 &&
              b.daysUntilExpiry > 0 &&
              b.daysUntilExpiry <= 5 &&
              b.status !== 'expired' &&
              b.status !== 'recalled' &&
              b.status !== 'quarantined' &&
              (lotInfo.lotNumber ? b.lotNumber === lotInfo.lotNumber : true)
          ) || null;

        const storageZoneKey: 'ambient' | 'cold_chilled' | 'freezer' =
          row.storageType === 'freezer' || /FRZ|FREEZ/i.test(row.warehouseZoneId || '')
            ? 'freezer'
            : row.storageType === 'cold_chilled' || /COLD|CHL|CHILL/i.test(row.warehouseZoneId || '')
            ? 'cold_chilled'
            : 'ambient';

        const expiryUrgency: 'critical' | 'warning' | 'healthy' =
          lotInfo.isQuarantined ||
          lotInfo.tone === 'rose' ||
          (lotInfo.daysUntilExpiry !== null && lotInfo.daysUntilExpiry <= 2)
            ? 'critical'
            : lotInfo.tone === 'amber' ||
              (lotInfo.daysUntilExpiry !== null && lotInfo.daysUntilExpiry <= 5)
            ? 'warning'
            : 'healthy';

        return {
          row,
          safePhysical,
          safeReserved,
          safeAvailable,
          profile,
          strategy,
          lotInfo,
          uomBreakdown,
          availableUom,
          totalValuation,
          isConsignment,
          itemClassification,
          invMeta,
          urgentBatch,
          storageZoneKey,
          expiryUrgency,
        };
      })
      .filter((entry) => {
        if (query) {
          const haystacks = [
            entry.row.productName,
            entry.row.sku,
            entry.row.storeName,
            entry.lotInfo.lotNumber,
            entry.lotInfo.binLocation,
            entry.row.warehouseZoneId,
            entry.invMeta?.barcode || '',
            entry.profile.outerBoxBarcode || '',
          ];
          if (!haystacks.some((h) => h.toLowerCase().includes(query))) {
            return false;
          }
        }
        if (nearExpiryOnly) {
          const isNearOrLocked =
            entry.expiryUrgency === 'critical' ||
            entry.expiryUrgency === 'warning' ||
            entry.lotInfo.isQuarantined ||
            Boolean(entry.urgentBatch);
          if (!isNearOrLocked) return false;
        }
        if (channelFilter !== 'ALL') {
          if (channelFilter === 'B2C' && entry.profile.salesChannel === 'B2B') return false;
          if (channelFilter === 'B2B' && entry.profile.salesChannel === 'B2C') return false;
          if (channelFilter === 'BOTH' && entry.profile.salesChannel !== 'BOTH') return false;
        }
        if (strategyFilter !== 'ALL' && entry.strategy !== strategyFilter) return false;
        if (classificationFilter !== 'ALL' && entry.itemClassification !== classificationFilter) return false;
        if (ownershipFilter === 'CONSIGNMENT' && !entry.isConsignment) return false;
        if (ownershipFilter === 'OWNED' && entry.isConsignment) return false;
        return true;
      });
  }, [
    allTiers,
    filteredTiers,
    wholesaleQuantRows,
    isBranchScoped,
    lockedBranchId,
    selectedOutletFilter,
    selectedStorageZoneFilter,
    inventorySearch,
    nearExpiryOnly,
    removalStrategies,
    batches,
    warehouseBins,
    inventory,
    channelFilter,
    strategyFilter,
    classificationFilter,
    ownershipFilter,
    language,
  ]);

  const PAGE_SIZE = 25;
  const totalPages = Math.max(1, Math.ceil(enrichedListRows.length / PAGE_SIZE));
  const safeCurrentPage = Math.min(currentPage, totalPages);

  useEffect(() => {
    setCurrentPage(1);
  }, [
    selectedOutletFilter,
    selectedStorageZoneFilter,
    inventorySearch,
    nearExpiryOnly,
    channelFilter,
    strategyFilter,
    classificationFilter,
    includeB2BCatalogRows,
    groupBy,
  ]);

  const paginatedRows = useMemo(() => {
    const start = (safeCurrentPage - 1) * PAGE_SIZE;
    return enrichedListRows.slice(start, start + PAGE_SIZE);
  }, [enrichedListRows, safeCurrentPage]);

  const pageRangeStart = enrichedListRows.length === 0 ? 0 : (safeCurrentPage - 1) * PAGE_SIZE + 1;
  const pageRangeEnd = Math.min(safeCurrentPage * PAGE_SIZE, enrichedListRows.length);

  const inspectedEntry = useMemo(
    () => (inspectedRowId ? enrichedListRows.find((e) => e.row.id === inspectedRowId) || null : null),
    [inspectedRowId, enrichedListRows]
  );

  const openMenuEntry = useMemo(
    () => (openRowMenu ? enrichedListRows.find((e) => e.row.id === openRowMenu.rowId) || null : null),
    [openRowMenu, enrichedListRows]
  );

  const getZoneLabel = (zoneKey: 'ambient' | 'cold_chilled' | 'freezer') => {
    if (zoneKey === 'cold_chilled') return inv.zoneChilled;
    if (zoneKey === 'freezer') return inv.zoneFreezer;
    return inv.zoneAmbient;
  };

  const getLocalizedLotStatus = (
    lotInfo: ReturnType<typeof resolveLotAndFefoForTier>,
    strategy: RemovalStrategyType
  ) => {
    if (lotInfo.isQuarantined || lotInfo.tone === 'rose') {
      if (lotInfo.statusLabel.toLowerCase().includes('recall')) {
        return language === 'id' ? 'Ditarik · Terkunci' : 'Recalled · Locked';
      }
      if (lotInfo.statusLabel.toLowerCase().includes('expired')) {
        return language === 'id' ? 'Kedaluwarsa · Terkunci' : 'Expired · Locked';
      }
      return language === 'id' ? 'Karantina · Terkunci' : 'Quarantined · Locked';
    }
    if (lotInfo.daysUntilExpiry !== null && lotInfo.daysUntilExpiry <= 5) {
      return language === 'id'
        ? `ED ${lotInfo.daysUntilExpiry}h · Diskon`
        : `${lotInfo.daysUntilExpiry}d left · Markdown`;
    }
    if (lotInfo.daysUntilExpiry !== null) {
      return language === 'id'
        ? `Segar (${lotInfo.daysUntilExpiry}h)`
        : `Fresh (${lotInfo.daysUntilExpiry}d)`;
    }
    return strategy === 'FIFO'
      ? language === 'id'
        ? 'Kering · Siap FIFO'
        : 'Dry · FIFO Ready'
      : language === 'id'
      ? 'Stok Standar'
      : 'Standard Stock';
  };

  const groupedPaginatedRows = useMemo(() => {
    if (groupBy === 'none') {
      return [{ groupKey: '__all__', groupLabel: '', items: paginatedRows }];
    }
    const map = new Map<string, { groupKey: string; groupLabel: string; items: typeof paginatedRows }>();
    paginatedRows.forEach((entry) => {
      let key = '';
      let label = '';
      if (groupBy === 'zone') {
        key = entry.storageZoneKey;
        label =
          entry.storageZoneKey === 'cold_chilled'
            ? `${inv.zoneChilled} (4°C)`
            : entry.storageZoneKey === 'freezer'
            ? `${inv.zoneFreezer} (-18°C)`
            : `${inv.zoneAmbient} (24°C)`;
      } else if (groupBy === 'strategy') {
        key = entry.strategy;
        label = entry.strategy === 'FEFO' ? inv.strategyFefo : inv.strategyFifo;
      } else if (groupBy === 'channel') {
        key = entry.profile.salesChannel;
        label =
          entry.profile.salesChannel === 'B2B'
            ? inv.channelB2b
            : entry.profile.salesChannel === 'B2C'
            ? inv.channelB2c
            : inv.channelBoth;
      } else {
        key = entry.row.storeId;
        label = entry.row.storeName;
      }
      if (!map.has(key)) {
        map.set(key, { groupKey: key, groupLabel: label, items: [] });
      }
      map.get(key)!.items.push(entry);
    });
    return Array.from(map.values());
  }, [groupBy, paginatedRows, inv]);

  const handleOmniSearchEnter = () => {
    const q = inventorySearch.trim().toLowerCase();
    if (!q) return;
    const exactMatch = enrichedListRows.find(
      (e) =>
        e.row.sku.toLowerCase() === q ||
        e.lotInfo.lotNumber.toLowerCase() === q ||
        e.invMeta?.barcode?.toLowerCase() === q ||
        e.profile.outerBoxBarcode?.toLowerCase() === q ||
        e.lotInfo.binLocation.toLowerCase() === q
    );
    const chosen = exactMatch || (enrichedListRows.length === 1 ? enrichedListRows[0] : null);
    if (chosen) {
      setInspectedRowId(chosen.row.id);
      onShowToast(
        inv.barcodeMatchTitle,
        `${chosen.row.productName} (${chosen.row.sku} · ${chosen.lotInfo.lotNumber})`
      );
    } else if (enrichedListRows.length === 0) {
      onShowToast(inv.barcodeNoMatchTitle, inv.barcodeNoMatchDesc);
    }
  };

  const handleResetAllFilters = () => {
    if (!isBranchScoped) onOutletFilterChange('ALL');
    onStorageZoneFilterChange('ALL');
    onInventorySearchChange('');
    setNearExpiryOnly(false);
    setChannelFilter('ALL');
    setStrategyFilter('ALL');
    setClassificationFilter('ALL');
    setOwnershipFilter('ALL');
    setIncludeB2BCatalogRows(true);
    setGroupBy('none');
  };

  const activeFilterChips = useMemo(() => {
    const chips: { id: string; label: string; onRemove: () => void }[] = [];
    if (!isBranchScoped && selectedOutletFilter !== 'ALL' && selectedOutletFilter !== 'CONSOLIDATED') {
      const matchedOutlet = storeOutlets.find((s) => s.storeId === selectedOutletFilter);
      chips.push({
        id: 'branch',
        label: matchedOutlet ? matchedOutlet.storeName : selectedOutletFilter,
        onRemove: () => onOutletFilterChange('ALL'),
      });
    }
    if (selectedStorageZoneFilter !== 'ALL') {
      const zLabel =
        selectedStorageZoneFilter === 'cold_chilled'
          ? inv.zoneChilled
          : selectedStorageZoneFilter === 'freezer'
          ? inv.zoneFreezer
          : inv.zoneAmbient;
      chips.push({
        id: 'zone',
        label: zLabel,
        onRemove: () => onStorageZoneFilterChange('ALL'),
      });
    }
    if (nearExpiryOnly) {
      chips.push({
        id: 'near_expiry',
        label: inv.chipNearExpiry,
        onRemove: () => setNearExpiryOnly(false),
      });
    }
    if (channelFilter !== 'ALL') {
      const chLabel =
        channelFilter === 'B2C'
          ? inv.channelB2c
          : channelFilter === 'B2B'
          ? inv.channelB2b
          : inv.channelBoth;
      chips.push({
        id: 'channel',
        label: chLabel,
        onRemove: () => setChannelFilter('ALL'),
      });
    }
    if (strategyFilter !== 'ALL') {
      chips.push({
        id: 'strategy',
        label: strategyFilter,
        onRemove: () => setStrategyFilter('ALL'),
      });
    }
    if (classificationFilter !== 'ALL') {
      const clLabel =
        classificationFilter === 'FIXED_ASSET'
          ? inv.classFixedAsset
          : classificationFilter === 'CONSUMABLE'
          ? inv.classConsumable
          : inv.classMerchandise;
      chips.push({
        id: 'classification',
        label: clLabel,
        onRemove: () => setClassificationFilter('ALL'),
      });
    }
    if (ownershipFilter !== 'ALL') {
      chips.push({
        id: 'ownership',
        label: ownershipFilter === 'CONSIGNMENT' ? 'Consignment' : 'Owned',
        onRemove: () => setOwnershipFilter('ALL'),
      });
    }
    if (!includeB2BCatalogRows) {
      chips.push({
        id: 'b2b_off',
        label: inv.chipB2bHidden,
        onRemove: () => setIncludeB2BCatalogRows(true),
      });
    }
    if (groupBy !== 'none') {
      const gLabel =
        groupBy === 'zone'
          ? inv.groupByZone
          : groupBy === 'strategy'
          ? inv.groupByStrategy
          : groupBy === 'channel'
          ? inv.groupByChannel
          : inv.groupByBranch;
      chips.push({
        id: 'groupby',
        label: `${inv.chipGroupPrefix} ${gLabel}`,
        onRemove: () => setGroupBy('none'),
      });
    }
    return chips;
  }, [
    isBranchScoped,
    selectedOutletFilter,
    storeOutlets,
    selectedStorageZoneFilter,
    nearExpiryOnly,
    channelFilter,
    strategyFilter,
    classificationFilter,
    ownershipFilter,
    includeB2BCatalogRows,
    groupBy,
    inv,
    onOutletFilterChange,
    onStorageZoneFilterChange,
  ]);

  const handleOpenRowMenu = (e: React.MouseEvent<HTMLButtonElement>, rowId: string) => {
    e.stopPropagation();
    if (openRowMenu?.rowId === rowId) {
      setOpenRowMenu(null);
      return;
    }
    const rect = e.currentTarget.getBoundingClientRect();
    const spaceBelow = window.innerHeight - rect.bottom;
    const openUpward = spaceBelow < 230;
    setOpenRowMenu({
      rowId,
      top: openUpward ? rect.top - 6 : rect.bottom + 6,
      right: Math.max(12, window.innerWidth - rect.right),
      openUpward,
    });
  };

  const lookupCatalogItems = useMemo(() => {
    const activeBranch = isBranchScoped
      ? lockedBranchId
      : selectedOutletFilter !== 'ALL' && selectedOutletFilter !== 'CONSOLIDATED'
      ? selectedOutletFilter
      : null;

    const bySku = new Map<string, {
      sku: string;
      productName: string;
      unit?: string;
      barcode?: string;
      outerBoxBarcode?: string;
      lotNumber?: string;
      binLocation?: string;
      currentCount?: number | null;
    }>();

    allTiers
      .filter((t) => !activeBranch || t.storeId === activeBranch)
      .forEach((tier) => {
        if (bySku.has(tier.sku)) return;
        const invMeta = inventory.find((it) => it.sku === tier.sku);
        const profile = getEnterpriseSkuProfile(tier.sku, tier.category, tier.unit);
        const strategy = resolveEffectiveRemovalStrategy(tier.sku, tier.category, removalStrategies);
        const lotInfo = resolveLotAndFefoForTier(
          tier.sku,
          tier.storeId,
          tier.warehouseZoneId,
          batches,
          warehouseBins,
          strategy,
          profile.defaultBinLocation
        );
        bySku.set(tier.sku, {
          sku: tier.sku,
          productName: tier.productName,
          unit: tier.unit,
          barcode: invMeta?.barcode,
          outerBoxBarcode: profile.outerBoxBarcode,
          lotNumber: lotInfo.lotNumber,
          binLocation: lotInfo.binLocation,
          currentCount: tier.physicalStock,
        });
      });

    if (enableB2BFeatures && (!activeBranch || activeBranch === 'store-jkt-senopati')) {
      wholesaleProducts.forEach((wp) => {
        if (bySku.has(wp.sku)) return;
        const invMeta = inventory.find((it) => it.sku === wp.sku);
        const profile = getEnterpriseSkuProfile(wp.sku, wp.category, wp.baseUnit);
        bySku.set(wp.sku, {
          sku: wp.sku,
          productName: wp.name,
          unit: wp.baseUnit,
          barcode: invMeta?.barcode,
          outerBoxBarcode: profile.outerBoxBarcode,
          binLocation: profile.defaultBinLocation,
          currentCount: wp.currentStockBaseUnits,
        });
      });
    }

    return Array.from(bySku.values());
  }, [
    allTiers,
    wholesaleProducts,
    enableB2BFeatures,
    isBranchScoped,
    lockedBranchId,
    selectedOutletFilter,
    inventory,
    removalStrategies,
    batches,
    warehouseBins,
  ]);

  // Store Consumable Issuance Modal State
  const canIssueConsumables =
    !activeStaffSession?.roleCode ||
    ['WAREHOUSE_HEAD', 'WAREHOUSE_STAFF', 'STORE_MANAGER', 'HEAD_ACCOUNTING', 'CLIENT_OWNER', 'PLATFORM_OWNER', 'SUPER_ADMIN'].includes(
      activeStaffSession.roleCode
    );
  const [consumableIssueTarget, setConsumableIssueTarget] = useState<{
    sku: string;
    productName: string;
    storeId: string;
    storeName: string;
    unit: string;
    availableStock: number;
    unitCost: number;
  } | null>(null);
  const [issueQty, setIssueQty] = useState<number>(1);
  const [issueDepartment, setIssueDepartment] = useState<string>('Store Operations');
  const [issuePurpose, setIssuePurpose] = useState<string>('POS Terminal / Daily Store Operations Usage');
  const [isSubmittingConsumable, setIsSubmittingConsumable] = useState<boolean>(false);

  const handleConfirmConsumableIssuance = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!consumableIssueTarget) return;
    const qty = Number(issueQty || 0);
    if (!Number.isFinite(qty) || qty <= 0 || qty > consumableIssueTarget.availableStock) {
      onShowToast(
        'Invalid Quantity',
        `Issued quantity must be > 0 and <= available ATP (${consumableIssueTarget.availableStock} ${consumableIssueTarget.unit}).`
      );
      return;
    }
    setIsSubmittingConsumable(true);
    try {
      const res = await apiClient.issueConsumableUsage({
        sku: consumableIssueTarget.sku,
        storeId: consumableIssueTarget.storeId,
        quantity: qty,
        department: issueDepartment.trim() || 'Store Operations',
        purpose: issuePurpose.trim() || 'Internal Store Usage',
      });
      onShowToast('Consumable Issued', res.message);
      setConsumableIssueTarget(null);
      if (onRefreshData) await onRefreshData();
    } catch (err: any) {
      onShowToast('Consumable Issuance Failed', err.message || 'Failed to issue consumable usage');
    } finally {
      setIsSubmittingConsumable(false);
    }
  };

  // Compute live operational counts per Warehouse Hub for GroceMatrix™ Kanban Cards
  const hubKanbanCards = useMemo(() => {
    const visibleHubs =
      hubFilter === 'ALL' ? HUB_DEFINITIONS : HUB_DEFINITIONS.filter((h) => h.id === hubFilter);

    return visibleHubs.map((hub) => {
      const storeSet = new Set(hub.storeIds);
      const hubTiers = allTiers.filter((t) => storeSet.has(t.storeId));
      const hubPOs = purchaseOrders.filter((p) => storeSet.has(p.storeId));
      const hubBatches = batches.filter((b) => storeSet.has(b.storeId));
      const hubQc = qcInspections.filter((q) => storeSet.has(q.storeId));
      const hubWaste = wasteRecords.filter((w) => storeSet.has(w.storeId));
      const hubPickers = pickerOrders.filter((p) => storeSet.has(p.storeId));
      const hubTransfersOut = stockTransfers.filter((tr) => storeSet.has(tr.sourceStoreId) || storeSet.has(tr.destinationStoreId));

      // 1. Receipts (Inbound PO & QC)
      const poToProcess = hubPOs.filter(
        (p) =>
          p.status === 'Sent' ||
          p.status === 'Partially Received' ||
          p.status === 'pending_approval' ||
          p.status === 'PENDING_APPROVAL' ||
          p.status === 'APPROVED'
      ).length;
      const poWaitingQc = hubQc.filter((q) => q.disposition === 'QUARANTINED').length;
      const poBackorderUnits = hubPOs
        .filter((p) => p.status === 'Partially Received')
        .reduce(
          (sum, po) => sum + po.items.reduce((s2, it) => s2 + (it.remainingBackorder || 0), 0),
          0
        );

      // 2. Internal Transfers
      const lowStockNeedTransfer = hubTiers.filter((t) => t.availableStock <= t.minimumThreshold).length;
      const activeTransferCount = hubTransfersOut.filter((tr) => tr.status === 'in_transit').length;
      const completedTransfers = hubTransfersOut.length;

      // 3. B2C Retail Deliveries
      const b2cToPick = hubPickers.filter(
        (o) => o.pickerStatus === 'assigned' || o.pickerStatus === 'in_progress'
      ).length;
      const b2cReadyPack = hubPickers.filter((o) => o.pickerStatus === 'ready_for_packing').length;
      const b2cTotal = hubPickers.length || (hub.id === 'CDC' ? 2 : 1);

      // 4. B2B Wholesale Bulk Dispatch (managed primarily from CDC, shown across network context)
      const b2bToDispatch =
        hub.id === 'CDC'
          ? b2bOrders.filter((o) => o.status === 'CONFIRMED' || o.status === 'PICKING').length
          : 0;
      const b2bWaitingFinance =
        hub.id === 'CDC'
          ? b2bOrders.filter((o) => o.status === 'PENDING_FINANCE' || o.status === 'DRAFT').length
          : 0;
      const b2bDispatched =
        hub.id === 'CDC'
          ? b2bOrders.filter((o) => o.status === 'DISPATCHED' || o.status === 'DELIVERED').length
          : 0;

      // 5. POS Shelf Replenishment
      const posNeedsRestock = hubTiers.filter((t) => t.availableStock <= t.minimumThreshold).length;
      const posCriticalBuffer = hubTiers.filter((t) => t.availableStock <= t.safetyStockBuffer).length;
      const posIncomingRestock = hubTiers.filter((t) => t.incomingStock > 0).length;

      // 6. Scrap, Quarantine & Recall
      const quarantinedCount = hubBatches.filter(
        (b) => b.status === 'quarantined' || b.status === 'recalled' || b.status === 'expired'
      ).length;
      const nearExpiryCount = hubBatches.filter(
        (b) => b.currentStock > 0 && (b.status === 'near_expiry' || b.status === 'critical')
      ).length;

      const operations = [
        {
          id: 'receipts',
          title: 'Receipts (Inbound PO & QC)',
          subtitle: 'Vendor deliveries, Partial GR & Dock Inspection',
          icon: PackageCheck,
          accentColor: 'text-[#0F4C3A] dark:text-emerald-400',
          iconBg: 'bg-emerald-500/10 text-[#0F4C3A] dark:text-emerald-400',
          barColor: 'bg-[#0F4C3A] dark:bg-emerald-500',
          toProcessCount: poToProcess,
          primaryLabel: poToProcess > 0 ? `Process ${poToProcess} To Do` : 'Review Receipts',
          targetTab: 'procurement' as AdminDashboardTab,
          secondaryAction: { label: 'QC Queue', tab: 'qc' as AdminDashboardTab },
          metrics: [
            { label: 'To Receive', value: poToProcess, tone: poToProcess > 0 ? 'emerald' : 'slate' },
            { label: 'Backorder Pcs', value: poBackorderUnits, tone: poBackorderUnits > 0 ? 'amber' : 'slate' },
            { label: 'QC Hold', value: poWaitingQc, tone: poWaitingQc > 0 ? 'rose' : 'slate' },
          ],
          progressPercent: Math.min(100, poToProcess > 0 ? 45 + poToProcess * 15 : 100),
        },
        {
          id: 'transfers',
          title: 'Internal Transfers',
          subtitle: 'Inter-warehouse cold-chain balancing & bin moves',
          icon: ArrowRightLeft,
          accentColor: 'text-sky-700 dark:text-sky-400',
          iconBg: 'bg-sky-500/10 text-sky-600 dark:text-sky-400',
          barColor: 'bg-sky-600 dark:bg-sky-500',
          toProcessCount: lowStockNeedTransfer,
          primaryLabel: lowStockNeedTransfer > 0 ? `Balance ${lowStockNeedTransfer} Low SKUs` : 'New Transfer',
          targetTab: 'transfers' as AdminDashboardTab,
          secondaryAction: { label: 'Surat Jalan', tab: 'logistics' as AdminDashboardTab },
          metrics: [
            { label: 'Low Stock Req', value: lowStockNeedTransfer, tone: lowStockNeedTransfer > 0 ? 'amber' : 'slate' },
            { label: 'In Transit', value: activeTransferCount, tone: activeTransferCount > 0 ? 'sky' : 'slate' },
            { label: 'Logged Moves', value: completedTransfers, tone: 'slate' },
          ],
          progressPercent: Math.min(100, Math.max(20, 100 - lowStockNeedTransfer * 18)),
        },
        {
          id: 'b2c_deliveries',
          title: 'B2C Retail Deliveries',
          subtitle: 'Same-Day Express & Click-and-Collect Picker Queue',
          icon: ShoppingBag,
          accentColor: 'text-indigo-700 dark:text-indigo-400',
          iconBg: 'bg-indigo-500/10 text-indigo-600 dark:text-indigo-400',
          barColor: 'bg-indigo-600 dark:bg-indigo-500',
          toProcessCount: b2cToPick,
          primaryLabel: b2cToPick > 0 ? `Pick ${b2cToPick} Orders` : 'Open Picker Hub',
          targetTab: 'picker' as AdminDashboardTab,
          secondaryAction: { label: 'FEFO Lots', tab: 'fefo' as AdminDashboardTab },
          metrics: [
            { label: 'To Pick', value: b2cToPick, tone: b2cToPick > 0 ? 'amber' : 'slate' },
            { label: 'Packed Ready', value: b2cReadyPack, tone: 'emerald' },
            { label: 'Queue Total', value: b2cTotal, tone: 'slate' },
          ],
          progressPercent: b2cTotal > 0 ? Math.round(((b2cTotal - b2cToPick) / b2cTotal) * 100) : 100,
        },
        {
          id: 'b2b_dispatch',
          title: 'B2B Wholesale Bulk Dispatch',
          subtitle: 'Pallet, Dus & Renceng Outbound (Warung / Agen / HoReCa)',
          icon: Truck,
          accentColor: 'text-amber-700 dark:text-amber-400',
          iconBg: 'bg-amber-500/10 text-amber-600 dark:text-amber-400',
          barColor: 'bg-amber-600 dark:bg-amber-500',
          toProcessCount: b2bToDispatch,
          primaryLabel:
            b2bToDispatch > 0
              ? `Dispatch ${b2bToDispatch} Bulk`
              : b2bWaitingFinance > 0
              ? `Review ${b2bWaitingFinance} Credit`
              : 'Fleet & DO Docs',
          targetTab: (b2bWaitingFinance > 0 && b2bToDispatch === 0 ? 'approvals' : 'logistics') as AdminDashboardTab,
          secondaryAction: { label: 'Credit Queue', tab: 'approvals' as AdminDashboardTab },
          metrics: [
            { label: 'To Dispatch', value: b2bToDispatch, tone: b2bToDispatch > 0 ? 'emerald' : 'slate' },
            { label: 'Finance Hold', value: b2bWaitingFinance, tone: b2bWaitingFinance > 0 ? 'amber' : 'slate' },
            { label: 'Dispatched', value: b2bDispatched, tone: 'slate' },
          ],
          progressPercent:
            b2bOrders.length > 0 && hub.id === 'CDC'
              ? Math.round((b2bDispatched / b2bOrders.length) * 100)
              : 100,
        },
        {
          id: 'pos_replenishment',
          title: 'POS Shelf Replenishment',
          subtitle: 'Backroom-to-storefront restock triggers & safety buffers',
          icon: Store,
          accentColor: 'text-teal-700 dark:text-teal-400',
          iconBg: 'bg-teal-500/10 text-teal-600 dark:text-teal-400',
          barColor: 'bg-teal-600 dark:bg-teal-500',
          toProcessCount: posNeedsRestock,
          primaryLabel: posNeedsRestock > 0 ? `Restock ${posNeedsRestock} SKUs` : 'Open POS Terminal',
          targetTab: (posNeedsRestock > 0 ? 'procurement' : 'pos') as AdminDashboardTab,
          secondaryAction: { label: 'POS Counter', tab: 'pos' as AdminDashboardTab },
          metrics: [
            { label: 'Below Min', value: posNeedsRestock, tone: posNeedsRestock > 0 ? 'amber' : 'slate' },
            { label: 'Critical Buffer', value: posCriticalBuffer, tone: posCriticalBuffer > 0 ? 'rose' : 'slate' },
            { label: 'Incoming PO', value: posIncomingRestock, tone: 'emerald' },
          ],
          progressPercent:
            hubTiers.length > 0
              ? Math.max(15, Math.round(((hubTiers.length - posNeedsRestock) / hubTiers.length) * 100))
              : 100,
        },
        {
          id: 'scrap_quarantine',
          title: 'Susut, Karantina & Retur',
          subtitle: 'Lot kedaluwarsa, karantina QC & penghapusan stok rusak',
          icon: Trash2,
          accentColor: 'text-rose-700 dark:text-rose-400',
          iconBg: 'bg-rose-500/10 text-rose-600 dark:text-rose-400',
          barColor: 'bg-rose-600 dark:bg-rose-500',
          toProcessCount: quarantinedCount + nearExpiryCount,
          primaryLabel:
            quarantinedCount + nearExpiryCount > 0
              ? `Inspect ${quarantinedCount + nearExpiryCount} Lots`
              : 'Waste Ledger',
          targetTab: (nearExpiryCount > 0 ? 'fefo' : 'waste') as AdminDashboardTab,
          secondaryAction: { label: 'Write-Off', tab: 'waste' as AdminDashboardTab },
          metrics: [
            { label: 'Quarantined', value: quarantinedCount, tone: quarantinedCount > 0 ? 'rose' : 'slate' },
            { label: 'Near Expiry', value: nearExpiryCount, tone: nearExpiryCount > 0 ? 'amber' : 'slate' },
            { label: 'Scrapped Logs', value: hubWaste.length, tone: 'slate' },
          ],
          progressPercent: Math.max(10, Math.min(100, 100 - (quarantinedCount + nearExpiryCount) * 15)),
        },
      ];

      const safeStockSkus = hubTiers.filter((t) => {
        const atp = Math.max(0, t.physicalStock - t.reservedStock);
        return atp > t.minimumThreshold;
      }).length;
      const approachingSafetySkus = hubTiers.filter((t) => {
        const atp = Math.max(0, t.physicalStock - t.reservedStock);
        return atp > 0 && atp <= t.minimumThreshold;
      }).length;
      const criticalOutSkus = hubTiers.filter((t) => {
        const atp = Math.max(0, t.physicalStock - t.reservedStock);
        return atp <= 0;
      }).length;

      return {
        hub,
        skuCount: hubTiers.length + (hub.id === 'CDC' ? wholesaleProducts.length : 0),
        totalUnits:
          hubTiers.reduce((s, t) => s + t.physicalStock, 0) +
          (hub.id === 'CDC'
            ? wholesaleProducts.reduce((s, p) => s + p.currentStockBaseUnits, 0)
            : 0),
        healthSummary: {
          safe: safeStockSkus,
          approaching: approachingSafetySkus,
          critical: criticalOutSkus,
        },
        operations,
      };
    });
  }, [
    hubFilter,
    allTiers,
    purchaseOrders,
    batches,
    qcInspections,
    wasteRecords,
    pickerOrders,
    stockTransfers,
    b2bOrders,
    wholesaleProducts,
  ]);

  const handleToggleRowStrategy = async (sku: string, current: RemovalStrategyType) => {
    if (!canEditFefoRules) {
      onShowToast(inv.fefoOwnerOnlyToastTitle, inv.fefoOwnerOnlyToastDesc);
      return;
    }
    const nextStrategy: RemovalStrategyType = current === 'FEFO' ? 'FIFO' : 'FEFO';
    setSavingStrategy(true);
    try {
      await onSaveRemovalStrategies({
        skuOverrides: {
          ...(removalStrategies?.skuOverrides || {}),
          [sku]: nextStrategy,
        },
      });
      onShowToast(
        'Removal Strategy Updated',
        `${sku} switched to ${nextStrategy} (${nextStrategy === 'FEFO' ? 'First Expired, First Out' : 'First In, First Out'}).`
      );
    } catch (err) {
      onShowToast('Strategy Update Failed', String(err));
    } finally {
      setSavingStrategy(false);
    }
  };

  const handleCategoryStrategyChange = async (cat: string, value: RemovalStrategyType) => {
    if (!canEditFefoRules) {
      onShowToast(inv.fefoOwnerOnlyToastTitle, inv.fefoOwnerOnlyToastDesc);
      return;
    }
    setSavingStrategy(true);
    try {
      await onSaveRemovalStrategies({
        categoryStrategies: {
          ...(removalStrategies?.categoryStrategies || {}),
          [cat]: value,
        },
      });
      onShowToast('Category Policy Updated', `${CATEGORY_LABELS[cat] || cat} set to ${value}.`);
    } catch (err) {
      onShowToast('Update Failed', String(err));
    } finally {
      setSavingStrategy(false);
    }
  };

  const renderThumbnail = (
    src: string,
    alt: string,
    sku: string,
    sizeClass = 'w-10 h-10 rounded-lg'
  ) => {
    const key = `${sku}-${src}`;
    if (failedImages[key] || !src) {
      return (
        <div
          className={`${sizeClass} flex items-center justify-center shrink-0 border ${
            isLight
              ? 'bg-emerald-50 border-emerald-200 text-[#0F4C3A]'
              : 'bg-emerald-950/50 border-emerald-800/50 text-emerald-400'
          }`}
        >
          <Package className="w-4 h-4" />
        </div>
      );
    }
    return (
      <img
        src={src}
        alt={alt}
        referrerPolicy="no-referrer"
        onError={() => setFailedImages((prev) => ({ ...prev, [key]: true }))}
        className={`${sizeClass} object-cover shrink-0 border ${
          isLight ? 'border-slate-200 bg-slate-100' : 'border-[#1A312A]/80 bg-[#06100D]'
        }`}
      />
    );
  };

  const mostUrgentClearanceBatch = useMemo(() => {
    const candidates = batches
      .filter(
        (b) =>
          b.currentStock > 0 &&
          b.daysUntilExpiry > 0 &&
          b.daysUntilExpiry <= 5 &&
          b.status !== 'expired' &&
          b.status !== 'recalled' &&
          b.status !== 'quarantined' &&
          (selectedOutletFilter === 'ALL' ||
            selectedOutletFilter === 'CONSOLIDATED' ||
            b.storeId === selectedOutletFilter)
      )
      .sort((a, b) => a.daysUntilExpiry - b.daysUntilExpiry);
    return candidates[0] || null;
  }, [batches, selectedOutletFilter]);

  const tabButtonBase =
    'inline-flex items-center gap-1.5 px-3 py-2 text-[13px] font-medium border-b-2 transition-colors duration-150 whitespace-nowrap shrink-0 cursor-pointer';
  const tabButtonActive =
    'gm-theme-tab-active font-semibold';
  const tabButtonInactive =
    'border-transparent text-[var(--theme-text-muted)] hover:text-[var(--theme-text-primary)] hover:border-[var(--theme-border)]';

  const hasMoreAdvancedTabs = invSub.repacking || invSub.cratesDeposits;
  const promoteStockAdjustmentToTop = !hasMoreAdvancedTabs && canAccessStockAdjustment;
  const showMoreDropdown = hasMoreAdvancedTabs;
  const isSecondaryTabActive =
    (invSub.repacking && viewMode === 'repack_bundle') ||
    (invSub.cratesDeposits && viewMode === 'returnables') ||
    (!promoteStockAdjustmentToTop && canAccessStockAdjustment && viewMode === 'stock_adjustment');

  const handleToggleZoneFilter = (zone: 'ambient' | 'cold_chilled' | 'freezer') => {
    onStorageZoneFilterChange(selectedStorageZoneFilter === zone ? 'ALL' : zone);
    if (viewMode !== 'list') setViewMode('list');
  };

  return (
    <div className="space-y-2.5 text-[var(--theme-text-primary)]">
      {/* ===================================================================== */}
      {/* 1. SLEEK COLLAPSIBLE COLD-CHAIN TELEMETRY & KPI STRIP (~56px height)  */}
      {/*    Shown by default ONLY on Stock List & FEFO Heatmap views;          */}
      {/*    reclaims 48–88px on secondary operational views.                   */}
      {/* ===================================================================== */}
      {(viewMode === 'list' || viewMode === 'fefo_heatmap' || isSecondaryTelemetryOpen) && (
      <div
        data-testid="inv-telemetry-strip"
        className="gm-theme-card relative overflow-hidden border rounded-xl shadow-xs transition-colors"
      >
        <ModularEcosystemPattern
          variant="kpi-micro"
          className="absolute -top-3 -right-2 w-20 h-20 z-0 opacity-[0.055] dark:opacity-[0.085]"
        />
        {isTelemetryCollapsed ? (
          <div className="relative z-10 px-3 py-1.5 flex items-center justify-between gap-2 text-xs">
            <div className="flex items-center gap-3 min-w-0 truncate text-[11px] text-slate-500 dark:text-slate-400 font-mono tabular-nums">
              <span className="font-sans font-semibold text-slate-700 dark:text-slate-200">
                {inv.zoneAmbient} 24°C · {inv.zoneChilled} 4°C · {inv.zoneFreezer} -18°C
              </span>
              <span aria-hidden="true">|</span>
              <span>
                {summaryMetrics.totalPhysicalBaseUnits.toLocaleString('id-ID')} {inv.baseUnitsShort}
              </span>
              <span aria-hidden="true">·</span>
              <span className="text-amber-600 dark:text-amber-400 font-semibold">
                {summaryMetrics.nearExpiryLots} {inv.nearShort}
              </span>
            </div>
            <button
              type="button"
              data-testid="toggle-telemetry-strip"
              onClick={() => setIsTelemetryCollapsed(false)}
              title={inv.showTelemetry}
              aria-label={inv.showTelemetry}
              className="p-1 rounded-md text-slate-500 hover:text-[#164E29] hover:bg-slate-100 dark:text-slate-400 dark:hover:text-emerald-300 dark:hover:bg-[#132822]/80 transition-colors shrink-0 cursor-pointer"
            >
              <ChevronDown className="w-4 h-4" />
            </button>
          </div>
        ) : (
          <div className="relative z-10 px-3 py-1.5 flex items-center justify-between gap-2 flex-wrap xl:flex-nowrap">
            {/* Interactive Cold-Chain Storage Zone Filter Pills */}
            <div className="flex items-center gap-1.5 flex-wrap sm:flex-nowrap shrink-0">
              <button
                type="button"
                data-testid="zone-pill-ambient"
                onClick={() => handleToggleZoneFilter('ambient')}
                className={`inline-flex items-center gap-1 px-2 py-1 rounded-lg text-[11px] font-semibold border transition-all whitespace-nowrap shrink-0 cursor-pointer ${
                  selectedStorageZoneFilter === 'ambient'
                    ? 'bg-[#164E29] border-[#164E29] text-white dark:bg-emerald-900/90 dark:border-emerald-700 dark:text-emerald-100 shadow-2xs'
                    : 'bg-slate-50/90 border-slate-200/90 text-slate-700 hover:border-amber-400/70 hover:bg-amber-50/50 dark:bg-[#06100D] dark:border-[#1A312A] dark:text-slate-200 dark:hover:border-amber-700/60'
                }`}
              >
                <Sun
                  className={`w-3.5 h-3.5 shrink-0 ${
                    selectedStorageZoneFilter === 'ambient' ? 'text-amber-300' : 'text-amber-500'
                  }`}
                />
                <span>{inv.zoneAmbient}</span>
                <span className="font-mono tabular-nums opacity-85 text-[10.5px]">24°C · 68%</span>
              </button>

              <button
                type="button"
                data-testid="zone-pill-chilled"
                onClick={() => handleToggleZoneFilter('cold_chilled')}
                className={`inline-flex items-center gap-1 px-2 py-1 rounded-lg text-[11px] font-semibold border transition-all whitespace-nowrap shrink-0 cursor-pointer ${
                  selectedStorageZoneFilter === 'cold_chilled'
                    ? 'gm-btn-primary shadow-2xs'
                    : 'gm-btn-secondary'
                }`}
              >
                <Thermometer
                  className={`w-3.5 h-3.5 shrink-0 ${
                    selectedStorageZoneFilter === 'cold_chilled' ? 'text-sky-200' : 'text-sky-600 dark:text-sky-400'
                  }`}
                />
                <span>{inv.zoneChilled}</span>
                <span className="font-mono tabular-nums opacity-85 text-[10.5px]">4°C · 82%</span>
              </button>

              <button
                type="button"
                data-testid="zone-pill-freezer"
                onClick={() => handleToggleZoneFilter('freezer')}
                className={`inline-flex items-center gap-1 px-2 py-1 rounded-lg text-[11px] font-semibold border transition-all whitespace-nowrap shrink-0 cursor-pointer ${
                  selectedStorageZoneFilter === 'freezer'
                    ? 'gm-btn-primary shadow-2xs'
                    : 'gm-btn-secondary'
                }`}
              >
                <Snowflake
                  className={`w-3.5 h-3.5 shrink-0 ${
                    selectedStorageZoneFilter === 'freezer' ? 'text-indigo-200' : 'text-indigo-600 dark:text-indigo-400'
                  }`}
                />
                <span>{inv.zoneFreezer}</span>
                <span className="font-mono tabular-nums opacity-85 text-[10.5px]">-18°C · 54%</span>
              </button>
            </div>

            <div className="hidden xl:block w-px h-6 bg-slate-200 dark:bg-[#0F1F1B] shrink-0" />

            {/* 4 Compact Inline Stock KPIs + Collapse Chevron */}
            <div className="flex items-center gap-2.5 lg:gap-3 flex-wrap xl:flex-nowrap min-w-0 ml-auto">
              <div className="min-w-0">
                <div className="text-[10px] font-medium text-slate-500 dark:text-slate-400 leading-tight whitespace-nowrap">
                  {canViewValuation ? inv.kpiValuation : inv.kpiActiveQuants}
                </div>
                <div className="text-xs font-bold font-mono tabular-nums text-slate-900 dark:text-slate-100 leading-snug whitespace-nowrap">
                  {canViewValuation
                    ? formatIDR(summaryMetrics.totalValuationIDR)
                    : `${enrichedListRows.length} ${inv.quantsShort}`}
                </div>
              </div>

              <div className="hidden sm:block w-px h-6 bg-slate-200/80 dark:bg-[#0F1F1B]/80 shrink-0" />

              <div className="min-w-0">
                <div className="text-[10px] font-medium text-slate-500 dark:text-slate-400 leading-tight whitespace-nowrap">
                  {inv.kpiOnHandBase}
                </div>
                <div className="text-xs font-bold font-mono tabular-nums text-[#164E29] dark:text-emerald-400 leading-snug whitespace-nowrap">
                  {summaryMetrics.totalPhysicalBaseUnits.toLocaleString('id-ID')}
                </div>
              </div>

              <div className="hidden sm:block w-px h-6 bg-slate-200/80 dark:bg-[#0F1F1B]/80 shrink-0" />

              <div className="min-w-0">
                <div className="text-[10px] font-medium text-slate-500 dark:text-slate-400 leading-tight whitespace-nowrap">
                  {inv.kpiReservedLocked}
                </div>
                <div className="text-xs font-bold font-mono tabular-nums text-slate-900 dark:text-slate-100 leading-snug whitespace-nowrap">
                  {summaryMetrics.totalReserved.toLocaleString('id-ID')}
                </div>
              </div>

              <div className="hidden sm:block w-px h-6 bg-slate-200/80 dark:bg-[#0F1F1B]/80 shrink-0" />

              {/* Interactive Near-Expiry KPI Filter Toggle */}
              <button
                type="button"
                data-testid="kpi-near-expiry-toggle"
                onClick={() => {
                  setNearExpiryOnly((prev) => !prev);
                  if (viewMode !== 'list') setViewMode('list');
                }}
                className={`text-left px-2 py-1 rounded-lg border transition-all shrink-0 cursor-pointer ${
                  nearExpiryOnly
                    ? 'bg-amber-500/15 border-amber-500/50 dark:bg-amber-950/60 dark:border-amber-700'
                    : 'border-transparent hover:bg-slate-100/90 dark:hover:bg-[#132822]/70'
                }`}
              >
                <div className="text-[10px] font-medium text-slate-500 dark:text-slate-400 leading-tight whitespace-nowrap">
                  {inv.kpiNearExpiryLocked}
                </div>
                <div className="flex items-center gap-1.5 text-xs font-bold font-mono tabular-nums leading-snug whitespace-nowrap">
                  <span className="text-amber-600 dark:text-amber-400">
                    {summaryMetrics.nearExpiryLots} {inv.nearShort}
                  </span>
                  <span className="text-slate-300 dark:text-slate-600">·</span>
                  <span className="text-rose-600 dark:text-rose-400">
                    {summaryMetrics.quarantinedLots} {inv.lockedShort}
                  </span>
                </div>
              </button>

              <button
                type="button"
                data-testid="toggle-telemetry-strip"
                onClick={() => setIsTelemetryCollapsed(true)}
                title={inv.hideTelemetry}
                aria-label={inv.hideTelemetry}
                className="p-1 rounded-md text-slate-400 hover:text-[#164E29] hover:bg-slate-100 dark:hover:text-emerald-300 dark:hover:bg-[#132822]/80 transition-colors shrink-0 cursor-pointer"
              >
                <ChevronUp className="w-4 h-4" />
              </button>
            </div>
          </div>
        )}
      </div>
      )}

      {/* ===================================================================== */}
      {/* 2. ZERO-SCROLLBAR SINGLE-LINE SUB-NAVIGATION BAR + "MORE" DROPDOWN    */}
      {/* ===================================================================== */}
      {/* ROW 1: FULL-WIDTH CLEAN SUB-NAVIGATION BAR (ZERO ACTION BUTTONS OVERLAP) */}
      <div
        data-testid="inv-subnav-bar"
        className="gm-theme-card w-full flex items-center gap-2 border-b px-2 rounded-t-xl"
        role="tablist"
        aria-label={inv.tabStockList}
      >
        <div className="flex items-center gap-1 flex-nowrap min-w-0 flex-1 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
          <button
            type="button"
            role="tab"
            data-testid="inv-tab-list"
            aria-selected={viewMode === 'list'}
            onClick={() => setViewMode('list')}
            className={`${tabButtonBase} ${viewMode === 'list' ? tabButtonActive : tabButtonInactive}`}
          >
            <List className="w-3.5 h-3.5 shrink-0" />
            {inv.tabStockList}
          </button>

          {invSub.kanbanOperations && (
            <button
              type="button"
              role="tab"
              data-testid="inv-tab-kanban"
              aria-selected={viewMode === 'kanban'}
              onClick={() => setViewMode('kanban')}
              className={`${tabButtonBase} ${viewMode === 'kanban' ? tabButtonActive : tabButtonInactive}`}
            >
              <Kanban className="w-3.5 h-3.5 shrink-0" />
              {inv.tabKanban}
            </button>
          )}

          {canManageWarehouseTopology && (
            <>
              {canAccessStockOpname && (
                <button
                  type="button"
                  role="tab"
                  data-testid="inv-tab-stocktake"
                  aria-selected={viewMode === 'stocktake_opname'}
                  onClick={() => setViewMode('stocktake_opname')}
                  className={`${tabButtonBase} ${
                    viewMode === 'stocktake_opname' ? tabButtonActive : tabButtonInactive
                  }`}
                >
                  <ClipboardList className="w-3.5 h-3.5 shrink-0" />
                  {inv.tabStocktake}
                </button>
              )}

              {invSub.fefoRackHeatmap && (
                <button
                  type="button"
                  role="tab"
                  data-testid="inv-tab-fefo-heatmap"
                  aria-selected={viewMode === 'fefo_heatmap'}
                  onClick={() => setViewMode('fefo_heatmap')}
                  className={`${tabButtonBase} ${
                    viewMode === 'fefo_heatmap' ? tabButtonActive : tabButtonInactive
                  }`}
                >
                  <Layers className="w-3.5 h-3.5 shrink-0" />
                  {inv.tabFefoHeatmap}
                </button>
              )}

              {invSub.warehouseRackSetup && (
                <button
                  type="button"
                  role="tab"
                  data-testid="inv-tab-racks"
                  aria-selected={viewMode === 'racks'}
                  onClick={() => setViewMode('racks')}
                  className={`${tabButtonBase} ${viewMode === 'racks' ? tabButtonActive : tabButtonInactive}`}
                >
                  <Warehouse className="w-3.5 h-3.5 shrink-0" />
                  {inv.tabRackSetup}
                </button>
              )}

              {/* Direct Top-Level Promotion when both Repacking & Crates/Deposits are OFF */}
              {promoteStockAdjustmentToTop && (
                <button
                  type="button"
                  role="tab"
                  data-testid="inv-tab-stock-adjustment"
                  aria-selected={viewMode === 'stock_adjustment'}
                  onClick={() => setViewMode('stock_adjustment')}
                  className={`${tabButtonBase} ${
                    viewMode === 'stock_adjustment' ? tabButtonActive : tabButtonInactive
                  }`}
                >
                  <SlidersHorizontal className="w-3.5 h-3.5 shrink-0" />
                  {inv.tabStockAdjustmentImport}
                </button>
              )}
            </>
          )}
        </div>

        {/* Right Controls OUTSIDE overflow-x-auto so dropdown menu is never clipped */}
        <div className="flex items-center gap-1.5 shrink-0 pl-1">
          {canManageWarehouseTopology && showMoreDropdown && (
            <div ref={moreTabsRef} className="relative shrink-0">
              <button
                ref={moreTabsBtnRef}
                type="button"
                data-testid="inv-more-tabs-btn"
                aria-expanded={isMoreTabsOpen}
                aria-haspopup="menu"
                onClick={() => {
                  if (!isMoreTabsOpen) updateMoreTabsPosition();
                  setIsMoreTabsOpen((prev) => !prev);
                }}
                className={`${tabButtonBase} ${
                  isSecondaryTabActive ? tabButtonActive : tabButtonInactive
                }`}
              >
                <span>
                  {viewMode === 'stock_adjustment'
                    ? inv.tabStockAdjustmentImport
                    : viewMode === 'repack_bundle'
                    ? inv.tabRepacking
                    : viewMode === 'returnables'
                    ? inv.tabCratesDeposits
                    : inv.tabMore}
                </span>
                <ChevronDown
                  className={`w-3.5 h-3.5 shrink-0 transition-transform duration-150 ${
                    isMoreTabsOpen ? 'rotate-180' : ''
                  }`}
                />
              </button>

              {isMoreTabsOpen &&
                moreTabsPos &&
                typeof document !== 'undefined' &&
                createPortal(
                  <div
                    ref={moreTabsMenuRef}
                    role="menu"
                    data-testid="inv-more-tabs-menu"
                    style={{ top: moreTabsPos.top, left: moreTabsPos.left }}
                    className="gm-theme-card fixed w-60 max-w-[calc(100vw-24px)] rounded-xl border shadow-xl py-1.5 z-[9999]"
                  >
                    {canAccessStockAdjustment && (
                      <button
                        type="button"
                        role="menuitem"
                        data-testid="inv-tab-stock-adjustment"
                        onClick={() => {
                          setViewMode('stock_adjustment');
                          setIsMoreTabsOpen(false);
                        }}
                        className={`w-full px-3 py-2 text-left text-xs font-medium flex items-center justify-between gap-2 transition-colors cursor-pointer ${
                          viewMode === 'stock_adjustment'
                            ? 'gm-theme-pill font-semibold'
                            : 'text-[var(--theme-text-primary)] hover:bg-[var(--theme-accent-soft)]/60'
                        }`}
                      >
                        <span className="inline-flex items-center gap-2">
                          <SlidersHorizontal className="w-3.5 h-3.5 shrink-0" />
                          {inv.tabStockAdjustmentImport}
                        </span>
                        {viewMode === 'stock_adjustment' && <Check className="w-3.5 h-3.5 shrink-0" />}
                      </button>
                    )}

                    {invSub.repacking && (
                      <button
                        type="button"
                        role="menuitem"
                        data-testid="inv-tab-repack"
                        onClick={() => {
                          setViewMode('repack_bundle');
                          setIsMoreTabsOpen(false);
                        }}
                        className={`w-full px-3 py-2 text-left text-xs font-medium flex items-center justify-between gap-2 transition-colors cursor-pointer ${
                          viewMode === 'repack_bundle'
                            ? 'gm-theme-pill font-semibold'
                            : 'text-[var(--theme-text-primary)] hover:bg-[var(--theme-accent-soft)]/60'
                        }`}
                      >
                        <span className="inline-flex items-center gap-2">
                          <Scissors className="w-3.5 h-3.5 shrink-0" />
                          {inv.tabRepacking}
                        </span>
                        {viewMode === 'repack_bundle' && <Check className="w-3.5 h-3.5 shrink-0" />}
                      </button>
                    )}

                    {invSub.cratesDeposits && (
                      <button
                        type="button"
                        role="menuitem"
                        data-testid="inv-tab-returnables"
                        onClick={() => {
                          setViewMode('returnables');
                          setIsMoreTabsOpen(false);
                        }}
                        className={`w-full px-3 py-2 text-left text-xs font-medium flex items-center justify-between gap-2 transition-colors cursor-pointer ${
                          viewMode === 'returnables'
                            ? 'gm-theme-pill font-semibold'
                            : 'text-[var(--theme-text-primary)] hover:bg-[var(--theme-accent-soft)]/60'
                        }`}
                      >
                        <span className="inline-flex items-center gap-2">
                          <Boxes className="w-3.5 h-3.5 shrink-0" />
                          {isWarehouseStaff ? inv.retTitlePhysical : inv.tabCratesDeposits}
                        </span>
                        {viewMode === 'returnables' && <Check className="w-3.5 h-3.5 shrink-0" />}
                      </button>
                    )}
                  </div>,
                  document.body
                )}
            </div>
          )}

          {viewMode !== 'list' && viewMode !== 'fefo_heatmap' && (
            <button
              type="button"
              data-testid="toggle-secondary-telemetry-btn"
              onClick={() => setIsSecondaryTelemetryOpen((prev) => !prev)}
              title={isSecondaryTelemetryOpen ? inv.hideTelemetry : inv.showTelemetry}
              aria-label={isSecondaryTelemetryOpen ? inv.hideTelemetry : inv.showTelemetry}
              className="inline-flex items-center gap-1 px-2 py-1 rounded-lg border text-[11px] font-semibold whitespace-nowrap shrink-0 cursor-pointer border-slate-200 dark:border-[#1A312A] text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-[#132822]/80 transition-colors"
            >
              <Thermometer className="w-3.5 h-3.5 shrink-0 gm-icon-accent" />
              <span className="hidden xl:inline">
                {isSecondaryTelemetryOpen ? inv.hideTelemetry : inv.showTelemetry}
              </span>
            </button>
          )}
        </div>
      </div>

      <div key={viewMode} className="gm-tab-enter">
      {/* ===================================================================== */}
      {/* VIEW 1: KANBAN OPERATIONS DASHBOARD                                   */}
      {/* ===================================================================== */}
      {viewMode === 'kanban' && invSub.kanbanOperations && (
        <div className="space-y-4">
          {/* Warehouse Hub Filter Pills */}
          <div className="flex items-center justify-between gap-3 flex-wrap">
            <div className="flex items-center gap-1.5 flex-wrap">
              {[
                { id: 'ALL', label: inv.allHubsOption },
                { id: 'CDC', label: 'Central Distribution Center' },
                { id: 'DARK_STORE', label: 'Dark Store (PIK 2)' },
                { id: 'RETAIL_FRONTS', label: 'Retail Fronts' },
              ].map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setHubFilter(tab.id as HubScope)}
                  className={`px-3 py-1.5 rounded-xl text-xs font-semibold border transition-all duration-150 whitespace-nowrap shrink-0 cursor-pointer ${
                    hubFilter === tab.id
                      ? 'gm-btn-primary'
                      : 'gm-btn-secondary'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={() => setViewMode('list')}
              className="gm-theme-link text-xs font-semibold hover:underline inline-flex items-center gap-1 transition-all duration-150 whitespace-nowrap shrink-0 cursor-pointer"
            >
              {inv.tabStockList} →
            </button>
          </div>

          {/* Hub Sections */}
          {hubKanbanCards.map(({ hub, skuCount, totalUnits, healthSummary, operations }) => (
            <div key={hub.id} className="space-y-3">
              {/* Hub Group Header */}
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 px-1">
                <div className="flex items-center gap-2.5">
                  <div className="p-2 rounded-xl bg-[#0F4C3A]/10 text-[#0F4C3A] dark:text-emerald-400">
                    <Warehouse className="w-4 h-4" />
                  </div>
                  <div>
                    <div className="flex items-center gap-2">
                      <h3 className={`text-sm font-bold ${textTitle}`}>{hub.title}</h3>
                      <span className="font-mono text-[10px] font-semibold px-1.5 py-0.5 rounded bg-slate-200/70 dark:bg-[#06100D] dark:border dark:border-[#1A312A]/80 text-slate-700 dark:text-slate-300">
                        {hub.code}
                      </span>
                    </div>
                    <p className={`text-[11px] ${textMuted}`}>{hub.subtitle}</p>
                  </div>
                </div>
                <div className={`flex items-center flex-wrap gap-2 text-xs font-mono tabular-nums ${textMuted}`}>
                  <span>
                    <strong className={textTitle}>{skuCount}</strong> Active SKUs ·{' '}
                    <strong className={textTitle}>{totalUnits.toLocaleString('id-ID')}</strong> Units On Hand
                  </span>
                  <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-semibold bg-emerald-500/15 text-emerald-700 dark:text-emerald-300">
                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                    {healthSummary.safe} Safe
                  </span>
                  {healthSummary.approaching > 0 && (
                    <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-semibold bg-amber-500/15 text-amber-700 dark:text-amber-300">
                      <span className="w-1.5 h-1.5 rounded-full bg-amber-500" />
                      {healthSummary.approaching} Low
                    </span>
                  )}
                  {healthSummary.critical > 0 && (
                    <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-semibold bg-rose-500/15 text-rose-700 dark:text-rose-300">
                      <span className="w-1.5 h-1.5 rounded-full bg-rose-500" />
                      {healthSummary.critical} Out
                    </span>
                  )}
                </div>
              </div>

              {/* 6 GroceMatrix™ Operation Cards Grid */}
              <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
                {operations.map((op) => {
                  const Icon = op.icon;
                  return (
                    <div
                      key={`${hub.id}-${op.id}`}
                      className={`${cardClass} p-4 flex flex-col justify-between transition-all hover:border-emerald-500/40`}
                    >
                      <div>
                        {/* Card Top Row */}
                        <div className="flex items-start justify-between gap-2 mb-3">
                          <div className="flex items-start gap-2.5 min-w-0">
                            <div className={`p-2 rounded-xl shrink-0 ${op.iconBg}`}>
                              <Icon className="w-4 h-4" />
                            </div>
                            <div className="min-w-0">
                              <h4 className={`text-xs font-bold ${textTitle} truncate`}>
                                {op.title}
                              </h4>
                              <p className={`text-[11px] ${textMuted} line-clamp-1 mt-0.5`}>
                                {op.subtitle}
                              </p>
                            </div>
                          </div>
                        </div>

                        {/* Live Status Counts */}
                        <div className="grid grid-cols-3 gap-2 my-3">
                          {op.metrics.map((m) => (
                            <div
                              key={m.label}
                              className={`p-2 rounded-xl border text-center ${
                                isLight
                                  ? 'bg-slate-50/70 border-slate-200/80'
                                  : 'bg-[#06100D] border-[#1A312A]/80'
                              }`}
                            >
                              <div
                                className={`text-sm font-bold font-mono tabular-nums ${
                                  m.tone === 'emerald'
                                    ? 'text-[#0F4C3A] dark:text-emerald-400'
                                    : m.tone === 'amber'
                                    ? 'text-amber-600 dark:text-amber-400'
                                    : m.tone === 'rose'
                                    ? 'text-rose-600 dark:text-rose-400'
                                    : m.tone === 'sky'
                                    ? 'text-sky-600 dark:text-sky-400'
                                    : textTitle
                                }`}
                              >
                                {m.value}
                              </div>
                              <div className={`text-[10px] ${textMuted} truncate mt-0.5`}>
                                {m.label}
                              </div>
                            </div>
                          ))}
                        </div>

                        {/* Operation Progress Bar */}
                        <div className="space-y-1 mb-3.5">
                          <div className="flex items-center justify-between text-[10px]">
                            <span className={textMuted}>Hub Throughput Readiness</span>
                            <span className={`font-mono font-semibold ${textTitle}`}>
                              {op.progressPercent}%
                            </span>
                          </div>
                          <div className="w-full h-1.5 rounded-full bg-slate-200 dark:bg-[#06100D] overflow-hidden">
                            <div
                              className={`h-full rounded-full transition-all duration-300 ${op.barColor}`}
                              style={{ width: `${op.progressPercent}%` }}
                            />
                          </div>
                        </div>
                      </div>

                      {/* Primary + Secondary Action Footer */}
                      <div className="flex items-center justify-between gap-2 pt-3 border-t border-slate-200 dark:border-[#1A312A]/80">
                        <button
                          type="button"
                          onClick={() => onNavigateTab(op.targetTab)}
                          className="px-3 py-1.5 rounded-xl text-xs font-semibold bg-[#164E29] hover:bg-[#0F4C3A] dark:bg-emerald-950/80 dark:hover:bg-emerald-900/80 dark:text-emerald-300 dark:border dark:border-emerald-800/50 text-white transition-all duration-200 ease-out hover:scale-[1.01] active:scale-[0.99] whitespace-nowrap shrink-0 cursor-pointer"
                        >
                          {op.primaryLabel}
                        </button>
                        <button
                          type="button"
                          onClick={() => onNavigateTab(op.secondaryAction.tab)}
                          className="px-2.5 py-1.5 rounded-xl text-[11px] font-semibold border border-slate-200 dark:border-[#1A312A]/80 bg-slate-50 dark:bg-[#06100D] text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-[#0B1714]/90 transition-all duration-200 ease-out hover:scale-[1.01] active:scale-[0.99] whitespace-nowrap shrink-0 cursor-pointer"
                        >
                          {op.secondaryAction.label}
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* ===================================================================== */}
      {/* VIEW 2: ODOO-GRADE CONTROL PANEL + STOCK QUANTS TABLE / CARD GRID     */}
      {/* ===================================================================== */}
      {viewMode === 'list' && (
        <div className="space-y-2.5">
          {/* Sticky Unified Control Panel + Grocery Omni-Search Bar */}
          <div
            data-testid="inv-control-panel"
            className="gm-theme-card sticky top-[50px] z-20 backdrop-blur-md border rounded-xl px-2.5 py-1.5 shadow-xs flex items-center justify-between gap-2 flex-wrap lg:flex-nowrap"
          >
            {/* LEFT: Contextual Primary Actions + Ownership Filter Pill */}
            <div className="flex items-center gap-1.5 shrink-0 flex-wrap">
              <div
                data-testid="inv-ownership-filter"
                className="gm-theme-subcard inline-flex items-center rounded-lg border p-0.5 text-[11px] font-semibold shrink-0"
                role="group"
                aria-label={language === 'en' ? 'Stock ownership filter' : 'Filter kepemilikan stok'}
              >
                {(
                  [
                    { id: 'ALL', label: language === 'en' ? 'All Stock' : 'Semua Stok' },
                    { id: 'OWNED', label: language === 'en' ? 'Owned' : 'Milik Sendiri' },
                    { id: 'CONSIGNMENT', label: language === 'en' ? 'Consignment' : 'Titip Jual' },
                  ] as const
                ).map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    data-testid={`inv-ownership-pill-${opt.id.toLowerCase()}`}
                    onClick={() => setOwnershipFilter(opt.id)}
                    className={`px-2 py-1 rounded-md whitespace-nowrap transition-colors cursor-pointer ${
                      ownershipFilter === opt.id
                        ? 'gm-btn-primary shadow-2xs'
                        : 'text-[var(--theme-text-muted)] hover:text-[var(--theme-text-primary)]'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
              {canOpenFefoRules && (
                <button
                  type="button"
                  data-testid="inv-fefo-rules-btn"
                  onClick={() => setShowStrategyModal(true)}
                  title={!canEditFefoRules ? `${inv.btnFefoRules} · ${inv.fefoReadOnlyBadge}` : inv.btnFefoRules}
                  aria-label={inv.btnFefoRules}
                  className="gm-btn-secondary inline-flex items-center gap-1.5 px-2 py-1.5 rounded-lg text-xs font-semibold border whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <Settings2 className="w-3.5 h-3.5 gm-icon-accent shrink-0" />
                  <span className="hidden 2xl:inline">{inv.btnFefoRules}</span>
                </button>
              )}

              <button
                type="button"
                data-testid="inv-barcode-labels-btn"
                onClick={() => setShowBarcodeLabelModal(true)}
                title={inv.btnBarcodeLabels}
                aria-label={inv.btnBarcodeLabels}
                className="gm-btn-primary inline-flex items-center gap-1.5 px-2 py-1.5 rounded-lg text-xs font-semibold border whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Barcode className="w-3.5 h-3.5 shrink-0" />
                <span className="hidden 2xl:inline">{inv.btnBarcodeLabels}</span>
              </button>

              {mostUrgentClearanceBatch && (
                isWarehouseStaff ? (
                  <button
                    type="button"
                    data-testid="inv-rack-rotation-btn"
                    onClick={() => setFlashSaleTargetBatch(mostUrgentClearanceBatch)}
                    className="gm-btn-primary inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-bold border shadow-xs whitespace-nowrap shrink-0 cursor-pointer"
                    title={`${inv.btnRackRotation} · ${mostUrgentClearanceBatch.productName} (${mostUrgentClearanceBatch.lotNumber})`}
                  >
                    <ArrowRightLeft className="w-3.5 h-3.5 shrink-0" />
                    <span>
                      {inv.btnRackRotation} ({mostUrgentClearanceBatch.daysUntilExpiry}{inv.daysLeftSuffix})
                    </span>
                  </button>
                ) : (
                  <button
                    type="button"
                    data-testid="inv-flash-markdown-btn"
                    onClick={() => setFlashSaleTargetBatch(mostUrgentClearanceBatch)}
                    className="gm-btn-markdown inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-bold whitespace-nowrap shrink-0 cursor-pointer"
                    title={`${inv.btnFlashMarkdown50} · ${mostUrgentClearanceBatch.productName} (${mostUrgentClearanceBatch.lotNumber})`}
                  >
                    <Zap className="w-3.5 h-3.5 shrink-0" />
                    <span>
                      {inv.btnFlashMarkdown50} ({mostUrgentClearanceBatch.daysUntilExpiry}{inv.daysLeftSuffix})
                    </span>
                  </button>
                )
              )}
            </div>

            {/* CENTER: Odoo-Style Omni-Search + Inline Filter Chips + Filter/Group By Popover */}
            <div ref={filterMenuRef} className="relative flex-1 min-w-[180px]">
              <div
                onClick={() => omniSearchInputRef.current?.focus()}
                className="gm-input gm-input-group flex items-center flex-wrap gap-1 min-h-[34px] px-2.5 py-1 rounded-lg border transition-colors"
              >
                <Search className="w-3.5 h-3.5 text-[var(--theme-text-muted)] shrink-0 mr-0.5" />

                {/* Active Filter Facet Chips */}
                {activeFilterChips.map((chip) => (
                  <span
                    key={chip.id}
                    data-testid={`omni-chip-${chip.id}`}
                    className="inline-flex items-center gap-1 pl-2 pr-1 py-0.5 rounded-md text-[11px] font-semibold bg-[#164E29]/12 text-[#164E29] dark:bg-emerald-950/90 dark:text-emerald-300 border border-[#164E29]/20 dark:border-emerald-800/60 whitespace-nowrap"
                  >
                    <span>{chip.label}</span>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        chip.onRemove();
                      }}
                      aria-label={`Remove ${chip.label}`}
                      className="p-0.5 rounded hover:bg-[#164E29]/15 dark:hover:bg-emerald-800/60 cursor-pointer"
                    >
                      <X className="w-2.5 h-2.5" />
                    </button>
                  </span>
                ))}

                <input
                  ref={omniSearchInputRef}
                  type="text"
                  data-testid="inv-omni-search"
                  value={inventorySearch}
                  onChange={(e) => onInventorySearchChange(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      handleOmniSearchEnter();
                    } else if (e.key === 'Backspace' && !inventorySearch && activeFilterChips.length > 0) {
                      activeFilterChips[activeFilterChips.length - 1].onRemove();
                    }
                  }}
                  placeholder={activeFilterChips.length > 0 ? '' : inv.omniSearchPlaceholder}
                  className="flex-1 min-w-[110px] bg-transparent text-xs text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none py-0.5"
                />

                {inventorySearch && (
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onInventorySearchChange('');
                      omniSearchInputRef.current?.focus();
                    }}
                    aria-label={dict.sidebar.searchClear}
                    className="p-1 rounded text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 cursor-pointer shrink-0"
                  >
                    <X className="w-3 h-3" />
                  </button>
                )}

                <button
                  type="button"
                  data-testid="inv-barcode-scan-btn"
                  onClick={(e) => {
                    e.stopPropagation();
                    setShowLookupScanner(true);
                  }}
                  title={inv.barcodeScanTitle}
                  aria-label={inv.barcodeScanTitle}
                  className="p-1 rounded-md text-[#164E29] dark:text-emerald-400 hover:bg-emerald-50 dark:hover:bg-emerald-950/60 transition-colors cursor-pointer shrink-0"
                >
                  <Camera className="w-3.5 h-3.5" />
                </button>

                <span className="w-px h-4 bg-slate-200 dark:bg-slate-700 mx-0.5 shrink-0" />

                <button
                  type="button"
                  data-testid="inv-filter-dropdown-btn"
                  aria-expanded={isFilterMenuOpen}
                  aria-haspopup="true"
                  title={inv.filterDropdownTitle}
                  onClick={(e) => {
                    e.stopPropagation();
                    setIsFilterMenuOpen((prev) => !prev);
                  }}
                  className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md text-[11px] font-semibold transition-colors cursor-pointer shrink-0 ${
                    isFilterMenuOpen || activeFilterChips.length > 0
                      ? 'bg-[#164E29]/12 text-[#164E29] dark:bg-emerald-950/80 dark:text-emerald-300'
                      : 'text-slate-600 dark:text-slate-300 hover:bg-slate-200/70 dark:hover:bg-[#132822]'
                  }`}
                >
                  <Filter className="w-3 h-3" />
                  {activeFilterChips.length > 0 && (
                    <span className="font-mono tabular-nums">{activeFilterChips.length}</span>
                  )}
                  <ChevronDown
                    className={`w-3.5 h-3.5 transition-transform duration-150 ${
                      isFilterMenuOpen ? 'rotate-180' : ''
                    }`}
                  />
                </button>
              </div>

              {/* Filters & Group By Popover Panel */}
              {isFilterMenuOpen && (
                <div
                  data-testid="inv-filter-popover"
                  className="absolute left-0 right-0 sm:left-auto sm:right-0 top-full mt-1.5 sm:w-[520px] max-w-[92vw] rounded-xl border border-slate-200 dark:border-[#1A312A] bg-white dark:bg-[#0B1714] shadow-xl p-4 z-40"
                >
                  <div className="grid grid-cols-1 sm:grid-cols-12 gap-4">
                    {/* Filters Section */}
                    <div className="sm:col-span-7 space-y-2.5">
                      <div className="flex items-center justify-between border-b border-slate-100 dark:border-[#1A312A] pb-1.5">
                        <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                          {inv.filterSectionTitle}
                        </span>
                        <button
                          type="button"
                          onClick={handleResetAllFilters}
                          className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#164E29] dark:text-emerald-400 hover:underline cursor-pointer"
                        >
                          <RotateCcw className="w-3 h-3" />
                          {inv.resetFilters}
                        </button>
                      </div>

                      <div className="space-y-2 text-xs">
                        <div>
                          <label className="block text-[11px] font-medium text-slate-500 dark:text-slate-400 mb-0.5">
                            {inv.filterBranch}
                          </label>
                          <select
                            disabled={isBranchScoped}
                            value={isBranchScoped ? lockedBranchId : selectedOutletFilter}
                            onChange={(e) => {
                              if (isBranchScoped) return;
                              onOutletFilterChange(e.target.value);
                            }}
                            className={`w-full px-2.5 py-1.5 text-xs rounded-lg ${inputClass} ${
                              isBranchScoped ? 'opacity-70 cursor-not-allowed' : ''
                            }`}
                          >
                            {!isBranchScoped && <option value="ALL">{inv.allOutletsOption}</option>}
                            {storeOutlets && storeOutlets.length > 0 ? (
                              storeOutlets
                                .filter((st) => !isBranchScoped || st.storeId === lockedBranchId)
                                .map((st) => (
                                  <option key={st.storeId} value={st.storeId}>
                                    {st.storeName} ({st.city})
                                  </option>
                                ))
                            ) : (
                              <>
                                <option value="store-jkt-senopati">Senopati Flagship / CDC (Jakarta)</option>
                                <option value="store-jkt-pik">PIK 2 Dark Store (Jakarta)</option>
                                <option value="store-bdg-dago">Dago Green Market (Bandung)</option>
                              </>
                            )}
                          </select>
                        </div>

                        <div className="grid grid-cols-2 gap-2">
                          <div>
                            <label className="block text-[11px] font-medium text-slate-500 dark:text-slate-400 mb-0.5">
                              {inv.filterZone}
                            </label>
                            <select
                              value={selectedStorageZoneFilter}
                              onChange={(e) => onStorageZoneFilterChange(e.target.value)}
                              className={`w-full px-2 py-1.5 text-xs rounded-lg ${inputClass}`}
                            >
                              <option value="ALL">{inv.zoneAll}</option>
                              <option value="cold_chilled">{inv.zoneChilled} (4°C)</option>
                              <option value="freezer">{inv.zoneFreezer} (-18°C)</option>
                              <option value="ambient">{inv.zoneAmbient} (24°C)</option>
                            </select>
                          </div>

                          <div>
                            <label className="block text-[11px] font-medium text-slate-500 dark:text-slate-400 mb-0.5">
                              {inv.filterChannel}
                            </label>
                            <select
                              value={channelFilter}
                              onChange={(e) => setChannelFilter(e.target.value as ChannelFilter)}
                              className={`w-full px-2 py-1.5 text-xs rounded-lg ${inputClass}`}
                            >
                              <option value="ALL">{inv.allChannelsOption}</option>
                              <option value="B2C">{inv.channelB2c}</option>
                              <option value="B2B">{inv.channelB2b}</option>
                              <option value="BOTH">{inv.channelBoth}</option>
                            </select>
                          </div>
                        </div>

                        <div className="grid grid-cols-2 gap-2">
                          <div>
                            <label className="block text-[11px] font-medium text-slate-500 dark:text-slate-400 mb-0.5">
                              {inv.filterStrategy}
                            </label>
                            <select
                              value={strategyFilter}
                              onChange={(e) => setStrategyFilter(e.target.value as 'ALL' | RemovalStrategyType)}
                              className={`w-full px-2 py-1.5 text-xs rounded-lg ${inputClass}`}
                            >
                              <option value="ALL">{inv.allStrategiesOption}</option>
                              <option value="FEFO">{inv.strategyFefo}</option>
                              <option value="FIFO">{inv.strategyFifo}</option>
                            </select>
                          </div>

                          <div>
                            <label className="block text-[11px] font-medium text-slate-500 dark:text-slate-400 mb-0.5">
                              {inv.filterClassification}
                            </label>
                            <select
                              value={classificationFilter}
                              onChange={(e) =>
                                setClassificationFilter(e.target.value as 'ALL' | ItemClassification)
                              }
                              className={`w-full px-2 py-1.5 text-xs rounded-lg ${inputClass}`}
                            >
                              <option value="ALL">{inv.allClassificationsOption}</option>
                              <option value="MERCHANDISE">{inv.classMerchandise}</option>
                              <option value="FIXED_ASSET">{inv.classFixedAsset}</option>
                              <option value="CONSUMABLE">{inv.classConsumable}</option>
                            </select>
                          </div>
                        </div>

                        <div className="pt-1.5 border-t border-slate-100 dark:border-[#1A312A] space-y-1.5">
                          <label className="flex items-center gap-2 text-xs cursor-pointer select-none">
                            <input
                              type="checkbox"
                              checked={nearExpiryOnly}
                              onChange={(e) => setNearExpiryOnly(e.target.checked)}
                              className="rounded border-slate-300 text-[#164E29] focus:ring-[#164E29]"
                            />
                            <span className="text-slate-700 dark:text-slate-200">
                              {inv.filterNearExpiryOnly}
                            </span>
                          </label>

                          <label className="flex items-center gap-2 text-xs cursor-pointer select-none">
                            <input
                              type="checkbox"
                              checked={includeB2BCatalogRows}
                              onChange={(e) => setIncludeB2BCatalogRows(e.target.checked)}
                              className="rounded border-slate-300 text-[#164E29] focus:ring-[#164E29]"
                            />
                            <span className="text-slate-700 dark:text-slate-200">
                              {inv.filterIncludeB2b}
                            </span>
                          </label>
                        </div>
                      </div>
                    </div>

                    {/* Group By Section */}
                    <div className="sm:col-span-5 sm:border-l sm:border-slate-100 dark:sm:border-[#1A312A] sm:pl-4 space-y-2">
                      <div className="border-b border-slate-100 dark:border-[#1A312A] pb-1.5">
                        <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                          {inv.groupBySectionTitle}
                        </span>
                      </div>
                      <div className="space-y-1">
                        {(
                          [
                            { id: 'none', label: inv.groupNone },
                            { id: 'zone', label: inv.groupByZone },
                            { id: 'strategy', label: inv.groupByStrategy },
                            { id: 'channel', label: inv.groupByChannel },
                            { id: 'branch', label: inv.groupByBranch },
                          ] as { id: InventoryGroupBy; label: string }[]
                        ).map((opt) => (
                          <button
                            key={opt.id}
                            type="button"
                            onClick={() => setGroupBy(opt.id)}
                            className={`w-full px-2.5 py-1.5 rounded-lg text-xs text-left flex items-center justify-between gap-2 transition-colors cursor-pointer ${
                              groupBy === opt.id
                                ? 'bg-[#164E29]/12 text-[#164E29] font-semibold dark:bg-emerald-950/70 dark:text-emerald-300'
                                : 'text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-[#132822]/70'
                            }`}
                          >
                            <span>{opt.label}</span>
                            {groupBy === opt.id && <Check className="w-3.5 h-3.5 shrink-0" />}
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>
                </div>
              )}
            </div>

            {/* RIGHT: Compact Pagination + Odoo-Style View Switcher Toggle */}
            <div className="flex items-center gap-2 shrink-0 ml-auto xl:ml-0">
              <div className="inline-flex items-center gap-1 text-xs font-mono tabular-nums text-slate-600 dark:text-slate-300 whitespace-nowrap">
                <span>
                  {pageRangeStart}–{pageRangeEnd} / {enrichedListRows.length}
                </span>
                <div className="inline-flex items-center rounded-lg border border-slate-200 dark:border-[#1A312A] overflow-hidden ml-1">
                  <button
                    type="button"
                    disabled={safeCurrentPage <= 1}
                    onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                    aria-label={inv.prevPageAria}
                    className="p-1 hover:bg-slate-100 dark:hover:bg-[#132822] disabled:opacity-35 disabled:cursor-not-allowed cursor-pointer"
                  >
                    <ChevronLeft className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    disabled={safeCurrentPage >= totalPages}
                    onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                    aria-label={inv.nextPageAria}
                    className="p-1 border-l border-slate-200 dark:border-[#1A312A] hover:bg-slate-100 dark:hover:bg-[#132822] disabled:opacity-35 disabled:cursor-not-allowed cursor-pointer"
                  >
                    <ChevronRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>

              {/* View Switcher: List Table | Card Grid */}
              <div
                className="inline-flex items-center p-0.5 rounded-lg border border-slate-200 dark:border-[#1A312A] bg-slate-100/80 dark:bg-[#06100D]"
                role="group"
                aria-label="Stock display layout"
              >
                <button
                  type="button"
                  data-testid="inv-view-table"
                  onClick={() => setListDisplayMode('table')}
                  title={inv.viewListAria}
                  aria-label={inv.viewListAria}
                  aria-pressed={listDisplayMode === 'table'}
                  className={`p-1.5 rounded-md transition-colors cursor-pointer ${
                    listDisplayMode === 'table'
                      ? 'bg-[var(--theme-card-bg)] gm-theme-link shadow-2xs'
                      : 'text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200'
                  }`}
                >
                  <List className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  data-testid="inv-view-grid"
                  onClick={() => setListDisplayMode('grid')}
                  title={inv.viewGridAria}
                  aria-label={inv.viewGridAria}
                  aria-pressed={listDisplayMode === 'grid'}
                  className={`p-1.5 rounded-md transition-colors cursor-pointer ${
                    listDisplayMode === 'grid'
                      ? 'bg-[var(--theme-card-bg)] gm-theme-link shadow-2xs'
                      : 'text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200'
                  }`}
                >
                  <LayoutGrid className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          </div>

          {/* =================================================================== */}
          {/* DISPLAY MODE A: RESPONSIVE STOCK & LOT LIST TABLE (ZERO CLIPPING)   */}
          {/* =================================================================== */}
          {listDisplayMode === 'table' ? (
            <div
              data-testid="inv-stock-table-container"
              className="gm-theme-card bg-white dark:bg-[#0B1714] border border-slate-200 dark:border-[#1A312A]/80 rounded-xl shadow-xs overflow-hidden"
            >
              <div className="max-h-[calc(100vh-300px)] overflow-y-auto overflow-x-auto">
                <table className="w-full min-w-[960px] table-fixed text-left text-xs border-collapse">
                  <thead className="sticky top-0 z-10">
                    <tr className="gm-table-head border-b border-slate-200 dark:border-[#1A312A] bg-slate-50 dark:bg-[#0F1F1B] text-slate-600 dark:text-slate-300 font-semibold text-[11px]">
                      <th className="py-2 pl-3.5 pr-2 w-[28%]">{inv.colSkuProduct}</th>
                      <th className="py-2 px-2 w-[16%]">{inv.colLocationZone}</th>
                      <th className="py-2 px-2 w-[18%]">{inv.colLotExpiry}</th>
                      <th className="py-2 px-2 w-[20%]">{inv.colMultiUomStock}</th>
                      <th className="py-2 pl-2 pr-3 text-right w-[18%]">{inv.colActions}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-[#1A312A]/70">
                    {groupedPaginatedRows.map((group) => (
                      <React.Fragment key={group.groupKey}>
                        {groupBy !== 'none' && (
                          <tr className="bg-[var(--theme-card-elevated)]">
                            <td
                              colSpan={5}
                              className="py-1.5 px-3.5 text-[11px] font-bold gm-theme-link"
                            >
                              {group.groupLabel}{' '}
                              <span className="font-mono font-normal text-slate-500 dark:text-slate-400">
                                ({group.items.length})
                              </span>
                            </td>
                          </tr>
                        )}

                        {group.items.map((entry) => {
                          const {
                            row,
                            safeReserved,
                            safeAvailable,
                            profile,
                            strategy,
                            lotInfo,
                            uomBreakdown,
                            totalValuation,
                            isConsignment,
                            itemClassification,
                            urgentBatch,
                            storageZoneKey,
                            expiryUrgency,
                          } = entry;
                          const safetyThreshold =
                            !row.isWholesaleRow && 'minimumThreshold' in row ? row.minimumThreshold : 10;
                          const isLowStock = safeAvailable > 0 && safeAvailable <= safetyThreshold;
                          const isOutOfStock = safeAvailable <= 0;
                          const displayThumb =
                            profile.salesChannel === 'B2B' ? profile.b2bImageUrl : profile.b2cImageUrl;
                          const isPromoActive = Boolean(
                            urgentBatch &&
                              (urgentBatch.markdownStatus === 'Marked Down' ||
                                (urgentBatch.markdownDiscountPercent || 0) >= 50)
                          );
                          const urgencyBorderClass =
                            expiryUrgency === 'critical'
                              ? 'border-l-[3px] border-l-rose-500/90'
                              : expiryUrgency === 'warning'
                              ? 'border-l-[3px] border-l-amber-500/90'
                              : 'border-l-[3px] border-l-emerald-600/75';
                          const zoneDotClass =
                            storageZoneKey === 'cold_chilled'
                              ? 'bg-sky-500'
                              : storageZoneKey === 'freezer'
                              ? 'bg-indigo-500'
                              : 'bg-amber-500';
                          const channelShort =
                            profile.salesChannel === 'BOTH'
                              ? 'B2C+B2B'
                              : profile.salesChannel === 'B2B'
                              ? 'B2B'
                              : 'B2C';
                          const isSelected = inspectedRowId === row.id;

                          return (
                            <tr
                              key={row.id}
                              data-testid={`inv-stock-row-${row.sku}`}
                              onClick={() => setInspectedRowId(row.id)}
                              className={`${urgencyBorderClass} gm-table-row transition-colors cursor-pointer ${
                                isSelected ? 'gm-selected-row' : ''
                              }`}
                            >
                              {/* 1. SKU & Product */}
                              <td className="py-2.5 pl-3 pr-2 align-middle">
                                <div className="flex items-center gap-2.5 min-w-0">
                                  {renderThumbnail(displayThumb, row.productName, row.sku, 'w-9 h-9 rounded-lg')}
                                  <div className="min-w-0 flex-1">
                                    <div
                                      title={row.productName}
                                      className="font-semibold text-[12.5px] text-slate-900 dark:text-slate-100 truncate leading-snug"
                                    >
                                      {row.productName}
                                    </div>
                                    <div className="flex items-center gap-1.5 text-[11px] text-slate-500 dark:text-slate-400 truncate mt-0.5">
                                      <span className="font-mono font-semibold gm-theme-link shrink-0">
                                        {row.sku}
                                      </span>
                                      <span aria-hidden="true">·</span>
                                      <span className="shrink-0">{channelShort}</span>
                                      <span aria-hidden="true">·</span>
                                      <span
                                        className={`font-medium shrink-0 ${
                                          isOutOfStock
                                            ? 'text-rose-600 dark:text-rose-400'
                                            : isLowStock
                                            ? 'text-amber-600 dark:text-amber-400'
                                            : 'text-emerald-700 dark:text-emerald-400'
                                        }`}
                                      >
                                        {isOutOfStock
                                          ? inv.statusOut
                                          : isLowStock
                                          ? inv.statusLow
                                          : inv.statusSafe}
                                      </span>
                                      {itemClassification !== 'MERCHANDISE' && (
                                        <>
                                          <span aria-hidden="true">·</span>
                                          <span className="truncate text-amber-700 dark:text-amber-300 font-medium">
                                            {itemClassification === 'FIXED_ASSET'
                                              ? inv.classFixedAsset
                                              : inv.classConsumable}
                                          </span>
                                        </>
                                      )}
                                      {isConsignment && (
                                        <>
                                          <span aria-hidden="true">·</span>
                                          <span
                                            data-testid={`inv-consignment-badge-${row.sku}`}
                                            className="gm-theme-pill inline-flex items-center px-1.5 py-0.2 rounded text-[10px] font-bold whitespace-nowrap border shrink-0"
                                          >
                                            Consignment · Rp 0 Owned Val
                                          </span>
                                        </>
                                      )}
                                    </div>
                                  </div>
                                </div>
                              </td>

                              {/* 2. Location & Zone */}
                              <td className="py-2.5 px-2 align-middle">
                                <div
                                  title={row.storeName}
                                  className="font-medium text-slate-800 dark:text-slate-200 truncate leading-snug"
                                >
                                  {row.storeName}
                                </div>
                                <div className="flex items-center gap-1.5 text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 min-w-0">
                                  <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${zoneDotClass}`} />
                                  <span className="shrink-0">{getZoneLabel(storageZoneKey)}</span>
                                  <span aria-hidden="true">·</span>
                                  <span title={lotInfo.binLocation} className="font-mono truncate">
                                    {lotInfo.binLocation}
                                  </span>
                                </div>
                              </td>

                              {/* 3. Lot / Batch & Expiry */}
                              <td className="py-2.5 px-2 align-middle">
                                <div className="flex items-center gap-1.5 min-w-0">
                                  <span
                                    title={lotInfo.lotNumber}
                                    className="font-mono text-[11px] font-semibold text-slate-800 dark:text-slate-200 truncate"
                                  >
                                    {lotInfo.lotNumber}
                                  </span>
                                  <button
                                    type="button"
                                    disabled={savingStrategy || !canEditWarehouseRules}
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      if (!canEditWarehouseRules) return;
                                      handleToggleRowStrategy(row.sku, strategy);
                                    }}
                                    title={
                                      canEditWarehouseRules
                                        ? inv.strategyToggleHint
                                        : inv.readOnlyRoleHint
                                    }
                                    className={`px-1.5 py-0.5 rounded text-[9.5px] font-bold font-mono border shrink-0 transition-colors disabled:opacity-70 ${
                                      canEditWarehouseRules ? 'cursor-pointer' : 'cursor-default'
                                    } ${
                                      strategy === 'FEFO'
                                        ? 'gm-theme-pill'
                                        : 'bg-sky-500/10 border-sky-500/30 text-sky-700 dark:text-sky-300'
                                    }`}
                                  >
                                    {strategy}
                                  </button>
                                </div>
                                <div className="flex items-center gap-1.5 text-[10.5px] font-mono tabular-nums mt-0.5 truncate">
                                  <span className="text-slate-500 dark:text-slate-400 shrink-0">
                                    {inv.expiryPrefix}: {lotInfo.expiryDate}
                                  </span>
                                  <span aria-hidden="true" className="text-slate-300 dark:text-slate-600">
                                    ·
                                  </span>
                                  <span
                                    className={`font-sans font-semibold truncate ${
                                      expiryUrgency === 'critical'
                                        ? 'text-rose-600 dark:text-rose-400'
                                        : expiryUrgency === 'warning'
                                        ? 'text-amber-600 dark:text-amber-400'
                                        : 'text-emerald-700 dark:text-emerald-400'
                                    }`}
                                  >
                                    {getLocalizedLotStatus(lotInfo, strategy)}
                                  </span>
                                </div>
                              </td>

                              {/* 4. Multi-UOM Stock */}
                              <td className="py-2.5 px-2 align-middle font-mono tabular-nums">
                                <div
                                  title={uomBreakdown.wholesaleSummary}
                                  className="font-bold text-[12px] text-slate-900 dark:text-slate-100 truncate leading-snug"
                                >
                                  {uomBreakdown.wholesaleSummary}
                                </div>
                                <div className="text-[10.5px] text-slate-500 dark:text-slate-400 truncate mt-0.5">
                                  <span>{uomBreakdown.baseSummary}</span>
                                  <span aria-hidden="true"> · </span>
                                  <span
                                    className={
                                      isOutOfStock || lotInfo.isQuarantined
                                        ? 'text-rose-600 dark:text-rose-400 font-semibold'
                                        : isLowStock
                                        ? 'text-amber-600 dark:text-amber-400 font-semibold'
                                        : 'text-[#164E29] dark:text-emerald-400 font-semibold'
                                    }
                                  >
                                    {inv.atpLabel} {safeAvailable}
                                  </span>
                                  <span aria-hidden="true"> · </span>
                                  <span>
                                    {inv.resLabel} {safeReserved}
                                  </span>
                                </div>
                                {canViewValuation && (
                                  <div className="text-[10px] text-slate-400 dark:text-slate-500 truncate">
                                    {isConsignment ? 'Rp 0 Owned Val' : formatIDR(totalValuation)}
                                  </div>
                                )}
                              </td>

                              {/* 5. Compact Actions: Zero-Clipping Flex Container + ⋮ Overflow Menu */}
                              <td
                                className="py-2.5 pl-2 pr-3 align-middle text-right whitespace-nowrap"
                                onClick={(e) => e.stopPropagation()}
                              >
                                <div className="flex items-center justify-end gap-1.5 whitespace-nowrap">
                                  {urgentBatch ? (
                                    isWarehouseStaff ? (
                                      <>
                                        {isPromoActive && (
                                          <span
                                            data-status-badge="true"
                                            className="inline-flex items-center px-1.5 py-0.5 rounded-md text-[10px] font-bold whitespace-nowrap shrink-0 bg-amber-500/15 text-amber-700 dark:text-amber-300 border border-amber-500/30"
                                          >
                                            {inv.badgePromo50Active}
                                          </span>
                                        )}
                                        <button
                                          type="button"
                                          onClick={() => setFlashSaleTargetBatch(urgentBatch)}
                                          className="gm-btn-secondary inline-flex items-center gap-1 px-2 py-1 rounded-lg text-[11px] font-semibold border whitespace-nowrap shrink-0 cursor-pointer"
                                          title={inv.btnRackRotation}
                                        >
                                          <ArrowRightLeft className="w-3 h-3 gm-icon-accent shrink-0" />
                                          <span>{inv.btnRackRotation}</span>
                                        </button>
                                      </>
                                    ) : (
                                      <button
                                        type="button"
                                        onClick={() => setFlashSaleTargetBatch(urgentBatch)}
                                        className={`inline-flex items-center gap-1 px-2 py-1 rounded-lg text-[11px] font-bold whitespace-nowrap shrink-0 cursor-pointer ${
                                          isPromoActive
                                            ? 'gm-theme-pill border'
                                            : 'gm-btn-markdown'
                                        }`}
                                        title={inv.actionAutoMarkdown}
                                      >
                                        <Zap className="w-3 h-3 shrink-0" />
                                        <span>
                                          {isPromoActive ? inv.btnFlashMarkdownActive : inv.btnFlashMarkdownShort}
                                        </span>
                                      </button>
                                    )
                                  ) : (
                                    <button
                                      type="button"
                                      onClick={() =>
                                        setTraceabilityTarget({
                                          sku: row.sku,
                                          productName: row.productName,
                                        })
                                      }
                                      className="gm-btn-secondary inline-flex items-center gap-1 px-2 py-1 rounded-lg text-[11px] font-semibold border whitespace-nowrap shrink-0 cursor-pointer"
                                      title={inv.actionTraceability}
                                    >
                                      <GitBranch className="w-3 h-3 gm-icon-accent shrink-0" />
                                      <span>{inv.actionTraceability}</span>
                                    </button>
                                  )}

                                  <button
                                    type="button"
                                    data-testid={`inv-row-menu-${row.sku}`}
                                    aria-label={inv.actionMoreAria}
                                    aria-haspopup="menu"
                                    aria-expanded={openRowMenu?.rowId === row.id}
                                    onClick={(e) => handleOpenRowMenu(e, row.id)}
                                    className="gm-btn-secondary p-1.5 rounded-lg border cursor-pointer shrink-0"
                                  >
                                    <MoreVertical className="w-3.5 h-3.5" />
                                  </button>
                                </div>
                              </td>
                            </tr>
                          );
                        })}
                      </React.Fragment>
                    ))}

                    {enrichedListRows.length === 0 && (
                      <tr>
                        <td colSpan={5} className="py-12 text-center">
                          <p className="text-xs font-semibold text-slate-700 dark:text-slate-200">
                            {inv.emptyTitle}
                          </p>
                          <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">
                            {inv.emptyHint}
                          </p>
                          {activeFilterChips.length > 0 && (
                            <button
                              type="button"
                              onClick={handleResetAllFilters}
                              className="mt-3 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-[#164E29] text-white hover:bg-[#0F4C3A] cursor-pointer"
                            >
                              <RotateCcw className="w-3.5 h-3.5" />
                              {inv.resetFilters}
                            </button>
                          )}
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          ) : (
            /* ================================================================= */
            /* DISPLAY MODE B: VISUAL CARD GRID VIEW (ODOO-INSPIRED, GROCERY)    */
            /* ================================================================= */
            <div data-testid="inv-card-grid" className="space-y-4">
              {groupedPaginatedRows.map((group) => (
                <div key={group.groupKey} className="space-y-2.5">
                  {groupBy !== 'none' && (
                    <div className="text-xs font-bold text-[#164E29] dark:text-emerald-300 px-1">
                      {group.groupLabel}{' '}
                      <span className="font-mono font-normal text-slate-500 dark:text-slate-400">
                        ({group.items.length})
                      </span>
                    </div>
                  )}

                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4 gap-3">
                    {group.items.map((entry) => {
                      const {
                        row,
                        safeReserved,
                        safeAvailable,
                        profile,
                        strategy,
                        lotInfo,
                        uomBreakdown,
                        urgentBatch,
                        storageZoneKey,
                        expiryUrgency,
                      } = entry;
                      const displayThumb =
                        profile.salesChannel === 'B2B' ? profile.b2bImageUrl : profile.b2cImageUrl;
                      const urgencyBorderClass =
                        expiryUrgency === 'critical'
                          ? 'border-l-[3px] border-l-rose-500/90'
                          : expiryUrgency === 'warning'
                          ? 'border-l-[3px] border-l-amber-500/90'
                          : 'border-l-[3px] border-l-emerald-600/75';
                      const zoneDotClass =
                        storageZoneKey === 'cold_chilled'
                          ? 'bg-sky-500'
                          : storageZoneKey === 'freezer'
                          ? 'bg-indigo-500'
                          : 'bg-amber-500';
                      const isSelected = inspectedRowId === row.id;

                      return (
                        <div
                          key={row.id}
                          data-testid={`inv-stock-card-${row.sku}`}
                          onClick={() => setInspectedRowId(row.id)}
                          className={`${urgencyBorderClass} rounded-xl border p-2.5 transition-all cursor-pointer flex flex-col justify-between gap-2 ${
                            isSelected
                              ? 'border-[#164E29] bg-emerald-50/40 dark:border-emerald-500 dark:bg-emerald-950/30 shadow-sm'
                              : 'border-slate-200 dark:border-[#1A312A]/80 bg-white dark:bg-[#0B1714] hover:border-slate-300 dark:hover:border-slate-700 hover:shadow-sm'
                          }`}
                        >
                          {/* Top: Thumbnail + Title + SKU/Lot + Overflow Menu */}
                          <div className="flex items-start gap-2">
                            {renderThumbnail(displayThumb, row.productName, row.sku, 'w-9 h-9 rounded-lg')}
                            <div className="min-w-0 flex-1">
                              <div className="flex items-start justify-between gap-1.5">
                                <h4
                                  title={row.productName}
                                  className="font-semibold text-[13px] text-slate-900 dark:text-slate-100 leading-snug line-clamp-2"
                                >
                                  {row.productName}
                                </h4>
                                <button
                                  type="button"
                                  aria-label={inv.actionMoreAria}
                                  onClick={(e) => handleOpenRowMenu(e, row.id)}
                                  className="p-1 rounded-md text-slate-400 hover:text-slate-700 hover:bg-slate-100 dark:hover:text-slate-200 dark:hover:bg-[#132822] shrink-0 cursor-pointer"
                                >
                                  <MoreVertical className="w-3.5 h-3.5" />
                                </button>
                              </div>
                              <div className="flex items-center gap-1.5 text-[11px] font-mono text-slate-500 dark:text-slate-400 mt-0.5 truncate">
                                <span className="font-semibold text-[#164E29] dark:text-emerald-400">
                                  {row.sku}
                                </span>
                                <span>·</span>
                                <span className="truncate">{lotInfo.lotNumber}</span>
                              </div>
                            </div>
                          </div>

                          {/* Middle: Multi-UOM On-Hand */}
                          <div className="flex items-baseline justify-between gap-2 pt-1.5 border-t border-slate-100 dark:border-[#1A312A]/70 font-mono tabular-nums">
                            <div className="min-w-0">
                              <div className="text-sm font-bold text-slate-900 dark:text-slate-100 truncate">
                                {uomBreakdown.wholesaleSummary}
                              </div>
                              <div className="text-[10.5px] text-slate-500 dark:text-slate-400">
                                {uomBreakdown.baseSummary} · {inv.atpLabel} {safeAvailable} · {inv.resLabel}{' '}
                                {safeReserved}
                              </div>
                            </div>
                            <span className="text-[10px] font-bold px-1.5 py-0.5 rounded border border-slate-200 dark:border-[#1A312A] text-slate-700 dark:text-slate-300 shrink-0">
                              {strategy}
                            </span>
                          </div>

                          {/* Bottom: Bin Location + Expiry Status / Quick Markdown */}
                          <div className="flex items-center justify-between gap-2 text-[11px] text-slate-500 dark:text-slate-400">
                            <div className="flex items-center gap-1.5 min-w-0">
                              <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${zoneDotClass}`} />
                              <span className="font-mono truncate">{lotInfo.binLocation}</span>
                            </div>
                            {urgentBatch ? (
                              isWarehouseStaff ? (
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    setFlashSaleTargetBatch(urgentBatch);
                                  }}
                                  className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10.5px] font-bold bg-[#164E29] hover:bg-[#0F4C3A] text-white shrink-0 whitespace-nowrap cursor-pointer"
                                >
                                  <ArrowRightLeft className="w-3 h-3" />
                                  {inv.btnRackRotation}
                                </button>
                              ) : (
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    setFlashSaleTargetBatch(urgentBatch);
                                  }}
                                  className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10.5px] font-bold bg-amber-600 hover:bg-amber-500 text-white shrink-0 whitespace-nowrap cursor-pointer"
                                >
                                  <Zap className="w-3 h-3" />
                                  {inv.btnFlashMarkdownShort}
                                </button>
                              )
                            ) : (
                              <span
                                className={`font-medium shrink-0 ${
                                  expiryUrgency === 'critical'
                                    ? 'text-rose-600 dark:text-rose-400'
                                    : expiryUrgency === 'warning'
                                    ? 'text-amber-600 dark:text-amber-400'
                                    : 'text-emerald-700 dark:text-emerald-400'
                                }`}
                              >
                                {getLocalizedLotStatus(lotInfo, strategy)}
                              </span>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              ))}

              {enrichedListRows.length === 0 && (
                <div className="rounded-xl border border-slate-200 dark:border-[#1A312A] bg-white dark:bg-[#0B1714] py-12 text-center">
                  <p className="text-xs font-semibold text-slate-700 dark:text-slate-200">{inv.emptyTitle}</p>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">{inv.emptyHint}</p>
                </div>
              )}
            </div>
          )}

          {/* Portaled Row Overflow Actions Dropdown (Never Clipped by Table Scroll) */}
          {openRowMenu &&
            openMenuEntry &&
            typeof document !== 'undefined' &&
            createPortal(
              <div
                role="menu"
                data-testid="inv-row-overflow-menu"
                onMouseDown={(e) => e.stopPropagation()}
                style={{
                  position: 'fixed',
                  top: openRowMenu.openUpward ? undefined : openRowMenu.top,
                  bottom: openRowMenu.openUpward ? window.innerHeight - openRowMenu.top : undefined,
                  right: openRowMenu.right,
                }}
                className={`${theme === 'dark' ? 'dark' : ''} z-[90] w-56 rounded-xl border border-slate-200 dark:border-[#1A312A] bg-white dark:bg-[#0B1714] text-slate-900 dark:text-slate-100 shadow-xl py-1.5 text-xs`}
              >
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    const { row, lotInfo, strategy } = openMenuEntry;
                    setMediaInspector({
                      sku: row.sku,
                      productName: row.productName,
                      category: row.category,
                      unit: row.unit,
                      unitCost: row.unitCost,
                      sellingPrice: row.sellingPrice,
                      physicalStock: row.physicalStock,
                      availableStock: row.availableStock,
                      reservedStock: row.reservedStock,
                      incomingStock: row.incomingStock,
                      storeName: row.storeName,
                      binLocation: lotInfo.binLocation,
                      strategy,
                    });
                    setOpenRowMenu(null);
                  }}
                  className="w-full px-3 py-2 text-left flex items-center gap-2 hover:bg-slate-50 dark:hover:bg-[#132822]/80 cursor-pointer"
                >
                  <Eye className="w-3.5 h-3.5 text-slate-500 shrink-0" />
                  <span>{inv.actionB2bB2c}</span>
                </button>

                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setTraceabilityTarget({
                      sku: openMenuEntry.row.sku,
                      productName: openMenuEntry.row.productName,
                    });
                    setOpenRowMenu(null);
                  }}
                  className="w-full px-3 py-2 text-left flex items-center gap-2 hover:bg-slate-50 dark:hover:bg-[#132822]/80 cursor-pointer"
                >
                  <GitBranch className="w-3.5 h-3.5 text-[#164E29] dark:text-emerald-400 shrink-0" />
                  <span>{inv.actionTraceability}</span>
                </button>

                {canManageWarehouseTopology && !openMenuEntry.row.isWholesaleRow && openMenuEntry.row.sourceTier && (
                  <>
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        onAuditSku(openMenuEntry.row.sku);
                        setOpenRowMenu(null);
                      }}
                      className="w-full px-3 py-2 text-left flex items-center gap-2 hover:bg-slate-50 dark:hover:bg-[#132822]/80 cursor-pointer"
                    >
                      <ClipboardList className="w-3.5 h-3.5 text-slate-500 shrink-0" />
                      <span>{inv.actionAuditCount}</span>
                    </button>

                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        onEditTier(openMenuEntry.row.sourceTier!);
                        setOpenRowMenu(null);
                      }}
                      className="w-full px-3 py-2 text-left flex items-center gap-2 hover:bg-slate-50 dark:hover:bg-[#132822]/80 cursor-pointer"
                    >
                      <SlidersHorizontal className="w-3.5 h-3.5 text-slate-500 shrink-0" />
                      <span>{inv.actionEditNotes}</span>
                    </button>
                  </>
                )}

                {canIssueConsumables &&
                  openMenuEntry.itemClassification === 'CONSUMABLE' &&
                  !openMenuEntry.row.isWholesaleRow &&
                  openMenuEntry.safeAvailable > 0 && (
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        const { row, safeAvailable } = openMenuEntry;
                        setConsumableIssueTarget({
                          sku: row.sku,
                          productName: row.productName,
                          storeId: row.storeId,
                          storeName: row.storeName,
                          unit: row.unit,
                          availableStock: safeAvailable,
                          unitCost: row.unitCost,
                        });
                        setIssueQty(Math.min(1, safeAvailable));
                        setIssueDepartment('Store Operations');
                        setIssuePurpose('POS Terminal / Daily Store Operations Usage');
                        setOpenRowMenu(null);
                      }}
                      className="w-full px-3 py-2 text-left flex items-center gap-2 text-amber-700 dark:text-amber-300 hover:bg-amber-50 dark:hover:bg-amber-950/40 cursor-pointer"
                    >
                      <PackageMinus className="w-3.5 h-3.5 shrink-0" />
                      <span>{inv.actionIssueConsumable}</span>
                    </button>
                  )}

                {openMenuEntry.urgentBatch && (
                  <>
                    <div className="my-1 border-t border-slate-100 dark:border-[#1A312A]" />
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        setFlashSaleTargetBatch(openMenuEntry.urgentBatch);
                        setOpenRowMenu(null);
                      }}
                      className={`w-full px-3 py-2 text-left flex items-center gap-2 font-semibold cursor-pointer ${
                        isWarehouseStaff
                          ? 'text-[#164E29] dark:text-emerald-300 hover:bg-emerald-50 dark:hover:bg-emerald-950/40'
                          : 'text-amber-700 dark:text-amber-300 hover:bg-amber-50 dark:hover:bg-amber-950/40'
                      }`}
                    >
                      {isWarehouseStaff ? (
                        <>
                          <ArrowRightLeft className="w-3.5 h-3.5 shrink-0" />
                          <span>{inv.btnRackRotation}</span>
                        </>
                      ) : (
                        <>
                          <Zap className="w-3.5 h-3.5 shrink-0" />
                          <span>{inv.actionAutoMarkdown}</span>
                        </>
                      )}
                    </button>
                  </>
                )}
              </div>,
              document.body
            )}

          {/* =================================================================== */}
          {/* MODERN SLIDE-OVER QUICK INSPECTOR DRAWER (Preserves Scroll Pos)     */}
          {/* =================================================================== */}
          {inspectedEntry &&
            typeof document !== 'undefined' &&
            createPortal(
              <div
                className={`${theme === 'dark' ? 'dark' : ''} fixed inset-0 z-[95] flex justify-end`}
                role="dialog"
                aria-modal="true"
                aria-label={inv.inspectorTitle}
                data-testid="inv-slideover-inspector"
              >
                <div
                  className="fixed inset-0 bg-[#0B1714]/35 backdrop-blur-[1px] transition-opacity"
                  onClick={() => setInspectedRowId(null)}
                />
                <aside className="relative z-10 w-full max-w-md h-full bg-white dark:bg-[#0B1714] border-l border-slate-200 dark:border-[#1A312A] text-slate-900 dark:text-slate-100 shadow-2xl flex flex-col overflow-hidden">
                  {/* Drawer Header */}
                  <div className="px-5 py-4 border-b border-slate-200 dark:border-[#1A312A] flex items-start justify-between gap-3">
                    <div className="flex items-start gap-3 min-w-0">
                      {renderThumbnail(
                        inspectedEntry.profile.salesChannel === 'B2B'
                          ? inspectedEntry.profile.b2bImageUrl
                          : inspectedEntry.profile.b2cImageUrl,
                        inspectedEntry.row.productName,
                        inspectedEntry.row.sku,
                        'w-12 h-12 rounded-xl'
                      )}
                      <div className="min-w-0">
                        <div className="text-[11px] font-mono font-bold text-[#164E29] dark:text-emerald-400">
                          {inspectedEntry.row.sku} · {inspectedEntry.profile.salesChannel}
                        </div>
                        <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100 leading-snug mt-0.5">
                          {inspectedEntry.row.productName}
                        </h3>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 truncate">
                          {inspectedEntry.profile.salesChannel === 'B2B'
                            ? inspectedEntry.profile.wholesalePackagingSpec
                            : inspectedEntry.profile.retailPackagingSpec}
                        </p>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => setInspectedRowId(null)}
                      aria-label={inv.inspectorClose}
                      className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 dark:hover:text-slate-200 dark:hover:bg-[#132822] transition-colors cursor-pointer shrink-0"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>

                  {/* Drawer Body */}
                  <div className="flex-1 overflow-y-auto px-5 py-4 space-y-4 text-xs">
                    {/* Stock Breakdown */}
                    <section className="rounded-xl border border-slate-200 dark:border-[#1A312A] bg-slate-50/70 dark:bg-[#06100D] p-3.5 space-y-2.5">
                      <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                        {inv.inspectorStockSection}
                      </div>
                      <div className="font-mono tabular-nums">
                        <div className="text-base font-bold text-slate-900 dark:text-slate-100">
                          {inspectedEntry.uomBreakdown.wholesaleSummary}
                        </div>
                        <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                          {inv.baseLabel}: {inspectedEntry.uomBreakdown.baseSummary}
                        </div>
                      </div>
                      <div className="grid grid-cols-3 gap-2 pt-2 border-t border-slate-200/80 dark:border-[#1A312A] font-mono tabular-nums">
                        <div>
                          <div className="text-[10px] text-slate-500 dark:text-slate-400">{inv.atpLabel}</div>
                          <div className="text-sm font-bold text-[#164E29] dark:text-emerald-400">
                            {inspectedEntry.safeAvailable}
                          </div>
                        </div>
                        <div>
                          <div className="text-[10px] text-slate-500 dark:text-slate-400">{inv.resLabel}</div>
                          <div className="text-sm font-bold text-slate-900 dark:text-slate-100">
                            {inspectedEntry.safeReserved}
                          </div>
                        </div>
                        <div>
                          <div className="text-[10px] text-slate-500 dark:text-slate-400">{inv.incLabel}</div>
                          <div className="text-sm font-bold text-sky-600 dark:text-sky-400">
                            +{inspectedEntry.row.incomingStock}
                          </div>
                        </div>
                      </div>
                    </section>

                    {/* Lot / Batch & Expiry */}
                    <section className="rounded-xl border border-slate-200 dark:border-[#1A312A] p-3.5 space-y-2">
                      <div className="flex items-center justify-between">
                        <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                          {inv.inspectorLotSection}
                        </span>
                        <button
                          type="button"
                          disabled={savingStrategy || !canEditFefoRules}
                          onClick={() => {
                            if (!canEditFefoRules) return;
                            handleToggleRowStrategy(inspectedEntry.row.sku, inspectedEntry.strategy);
                          }}
                          title={canEditFefoRules ? inv.strategyToggleHint : inv.fefoReadOnlyBadge}
                          className={`px-2 py-0.5 rounded-md text-[10px] font-bold font-mono border border-emerald-500/30 bg-emerald-500/10 text-[#164E29] dark:text-emerald-300 disabled:opacity-60 ${
                            canEditFefoRules ? 'cursor-pointer' : 'cursor-default'
                          }`}
                        >
                          {inspectedEntry.strategy}
                        </button>
                      </div>
                      <div className="flex items-center justify-between font-mono text-xs">
                        <span className="font-bold text-slate-900 dark:text-slate-100">
                          {inspectedEntry.lotInfo.lotNumber}
                        </span>
                        <span className="text-slate-500 dark:text-slate-400">
                          {inv.expiryPrefix}: {inspectedEntry.lotInfo.expiryDate}
                        </span>
                      </div>
                      <div
                        className={`text-xs font-semibold ${
                          inspectedEntry.expiryUrgency === 'critical'
                            ? 'text-rose-600 dark:text-rose-400'
                            : inspectedEntry.expiryUrgency === 'warning'
                            ? 'text-amber-600 dark:text-amber-400'
                            : 'text-emerald-700 dark:text-emerald-400'
                        }`}
                      >
                        {getLocalizedLotStatus(inspectedEntry.lotInfo, inspectedEntry.strategy)}
                      </div>
                    </section>

                    {/* Location & Storage Zone */}
                    <section className="rounded-xl border border-slate-200 dark:border-[#1A312A] p-3.5 space-y-1.5">
                      <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                        {inv.inspectorLocationSection}
                      </div>
                      <div className="font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-1.5">
                        <MapPin className="w-3.5 h-3.5 text-[#164E29] dark:text-emerald-400 shrink-0" />
                        <span>{inspectedEntry.row.storeName}</span>
                      </div>
                      <div className="font-mono text-[11px] text-slate-600 dark:text-slate-300">
                        {inspectedEntry.lotInfo.binLocation} · {inspectedEntry.row.warehouseZoneId}
                      </div>
                      <div className="text-[11px] text-slate-500 dark:text-slate-400">
                        {getZoneLabel(inspectedEntry.storageZoneKey)}
                      </div>
                    </section>

                    {/* Valuation (Role-Gated) */}
                    {canViewValuation && (
                      <section className="rounded-xl border border-slate-200 dark:border-[#1A312A] p-3.5 flex items-center justify-between font-mono tabular-nums">
                        <div>
                          <div className="text-[11px] font-sans font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                            {inv.inspectorValuationSection}
                          </div>
                          <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                            {inv.avgLabel}: {formatIDR(inspectedEntry.row.unitCost)} /{' '}
                            {inspectedEntry.profile.uomConversion.baseUnitLabel}
                          </div>
                        </div>
                        <div className="text-sm font-bold text-slate-900 dark:text-slate-100">
                          {inspectedEntry.isConsignment ? (
                            <span className="text-teal-700 dark:text-teal-300">Rp 0 (Consignment)</span>
                          ) : (
                            formatIDR(inspectedEntry.totalValuation)
                          )}
                        </div>
                      </section>
                    )}

                    {/* Halal & BPOM Compliance (if present) */}
                    {(() => {
                      const invMeta = inspectedEntry.invMeta;
                      if (!invMeta?.halalStatus && !invMeta?.bpomRegNumber && !invMeta?.bpjphCertNumber) {
                        return null;
                      }
                      const bpjphInfo = getBpjphExpiryInfo(invMeta.bpjphExpiryDate);
                      return (
                        <section className="rounded-xl border border-slate-200 dark:border-[#1A312A] p-3.5 space-y-1.5">
                          <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                            {inv.inspectorComplianceSection}
                          </div>
                          <div className="flex flex-wrap items-center gap-2 text-[11px] text-slate-700 dark:text-slate-300">
                            {invMeta.halalStatus && (
                              <span className="font-semibold text-[#164E29] dark:text-emerald-400">
                                {invMeta.halalStatus.replace(/_/g, ' ')}
                              </span>
                            )}
                            {invMeta.bpomRegNumber && (
                              <span className="font-mono text-slate-500 dark:text-slate-400">
                                {invMeta.bpomRegNumber}
                              </span>
                            )}
                            {(bpjphInfo.isExpiringSoon || bpjphInfo.isExpired) && (
                              <span className="font-semibold text-amber-600 dark:text-amber-400">
                                {bpjphInfo.isExpired
                                  ? 'BPJPH Expired'
                                  : `BPJPH ${bpjphInfo.daysUntilExpiry}${inv.daysLeftSuffix}`}
                              </span>
                            )}
                          </div>
                        </section>
                      );
                    })()}

                    {/* All Row Actions Cleanly Laid Out */}
                    <section className="space-y-2 pt-1">
                      <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                        {inv.inspectorActionsSection}
                      </div>

                      <div className="grid grid-cols-2 gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            const { row, lotInfo, strategy } = inspectedEntry;
                            setMediaInspector({
                              sku: row.sku,
                              productName: row.productName,
                              category: row.category,
                              unit: row.unit,
                              unitCost: row.unitCost,
                              sellingPrice: row.sellingPrice,
                              physicalStock: row.physicalStock,
                              availableStock: row.availableStock,
                              reservedStock: row.reservedStock,
                              incomingStock: row.incomingStock,
                              storeName: row.storeName,
                              binLocation: lotInfo.binLocation,
                              strategy,
                            });
                          }}
                          className="gm-btn-secondary flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold border cursor-pointer"
                        >
                          <Eye className="w-3.5 h-3.5" />
                          <span>B2B / B2C</span>
                        </button>

                        <button
                          type="button"
                          onClick={() =>
                            setTraceabilityTarget({
                              sku: inspectedEntry.row.sku,
                              productName: inspectedEntry.row.productName,
                            })
                          }
                          className="gm-btn-secondary flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold border cursor-pointer"
                        >
                          <GitBranch className="w-3.5 h-3.5 gm-icon-accent" />
                          <span>{inv.actionTraceability}</span>
                        </button>

                        {canManageWarehouseTopology &&
                          !inspectedEntry.row.isWholesaleRow &&
                          inspectedEntry.row.sourceTier && (
                            <>
                              <button
                                type="button"
                                onClick={() => onAuditSku(inspectedEntry.row.sku)}
                                className="flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold border border-slate-200 dark:border-[#1A312A] bg-slate-50 dark:bg-[#0B1714] hover:bg-slate-100 dark:hover:bg-[#132822] cursor-pointer"
                              >
                                <ClipboardList className="w-3.5 h-3.5" />
                                <span>{inv.actionAuditCount}</span>
                              </button>

                              <button
                                type="button"
                                onClick={() => onEditTier(inspectedEntry.row.sourceTier!)}
                                className="flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold border border-[#164E29]/25 dark:border-emerald-800/60 bg-emerald-50/70 dark:bg-emerald-950/50 text-[#164E29] dark:text-emerald-300 hover:bg-emerald-100/70 cursor-pointer"
                              >
                                <SlidersHorizontal className="w-3.5 h-3.5" />
                                <span>{inv.actionEditNotes}</span>
                              </button>
                            </>
                          )}
                      </div>

                      {canIssueConsumables &&
                        inspectedEntry.itemClassification === 'CONSUMABLE' &&
                        !inspectedEntry.row.isWholesaleRow &&
                        inspectedEntry.safeAvailable > 0 && (
                          <button
                            type="button"
                            onClick={() => {
                              const { row, safeAvailable } = inspectedEntry;
                              setConsumableIssueTarget({
                                sku: row.sku,
                                productName: row.productName,
                                storeId: row.storeId,
                                storeName: row.storeName,
                                unit: row.unit,
                                availableStock: safeAvailable,
                                unitCost: row.unitCost,
                              });
                              setIssueQty(Math.min(1, safeAvailable));
                              setIssueDepartment('Store Operations');
                              setIssuePurpose('POS Terminal / Daily Store Operations Usage');
                            }}
                            className="w-full flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold border border-amber-500/35 bg-amber-500/15 text-amber-800 dark:text-amber-300 hover:bg-amber-500/25 cursor-pointer"
                          >
                            <PackageMinus className="w-3.5 h-3.5" />
                            <span>{inv.actionIssueConsumable}</span>
                          </button>
                        )}

                      {inspectedEntry.urgentBatch && (
                        <button
                          type="button"
                          onClick={() => setFlashSaleTargetBatch(inspectedEntry.urgentBatch)}
                          className={`w-full flex items-center justify-center gap-1.5 px-3 py-2.5 rounded-lg text-xs font-bold text-white shadow-xs cursor-pointer ${
                            isWarehouseStaff
                              ? 'bg-[#164E29] hover:bg-[#0F4C3A]'
                              : 'bg-amber-600 hover:bg-amber-500'
                          }`}
                        >
                          {isWarehouseStaff ? (
                            <>
                              <ArrowRightLeft className="w-3.5 h-3.5" />
                              <span>{inv.btnRackRotation}</span>
                            </>
                          ) : (
                            <>
                              <Zap className="w-3.5 h-3.5" />
                              <span>{inv.actionAutoMarkdown}</span>
                            </>
                          )}
                        </button>
                      )}
                    </section>
                  </div>
                </aside>
              </div>,
              document.body
            )}
        </div>
      )}

      {/* ===================================================================== */}
      {/* VIEW 3: PER-OUTLET WAREHOUSE RACK / BIN & FEFO/FIFO TOPOLOGY */}
      {/* ===================================================================== */}
      {viewMode === 'racks' && canManageWarehouseTopology && invSub.warehouseRackSetup && (
        <WarehouseRackSetupPanel
          theme={theme}
          activeStaffSession={activeStaffSession}
          storeOutlets={storeOutlets}
          selectedOutletFilter={selectedOutletFilter}
          inventory={inventory}
          batches={batches}
          readOnly={isWarehouseStaff}
          onRefreshAll={async () => {
            if (onRefreshData) await onRefreshData();
          }}
          onShowToast={onShowToast}
        />
      )}

      {viewMode === 'fefo_heatmap' && canManageWarehouseTopology && invSub.fefoRackHeatmap && (
        <FefoHeatmapRackVisualizer
          theme={theme}
          selectedStore={selectedOutletFilter}
          batches={batches}
          racks={warehouseRacks}
          inventory={inventory}
          activeStaffSession={activeStaffSession}
          onRefreshData={async () => {
            if (onRefreshData) await onRefreshData();
            apiClient
              .getWarehouseRacks(selectedOutletFilter)
              .then((res) => setWarehouseRacks(res.racks || []))
              .catch(() => {});
          }}
          onShowToast={onShowToast}
        />
      )}

      {/* ===================================================================== */}
      {/* VIEW 4: STOCK OPNAME (STRICT 2-LAYER WORKSPACE — PHYSICAL COUNTING) */}
      {/* ===================================================================== */}
      {viewMode === 'stocktake_opname' && canAccessStockOpname && (
        <div className="space-y-3">
          <div className={`${cardClass} px-3 py-2 flex flex-wrap items-center justify-between gap-2`}>
            <div className="inline-flex items-center gap-1 p-0.5 rounded-xl bg-slate-100 dark:bg-[#06100D] border border-slate-200 dark:border-[#1A312A]/80">
              <button
                type="button"
                data-testid="opname-layer2-blind-btn"
                onClick={() => setOpnameWorkspaceMode('standard_import')}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer whitespace-nowrap ${
                  opnameWorkspaceMode === 'standard_import'
                    ? 'bg-[#0F4C3A] text-white shadow-xs'
                    : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                <ClipboardList className="w-3.5 h-3.5 shrink-0" />
                <span>{inv.opnameModeBlind}</span>
              </button>
              <button
                type="button"
                data-testid="opname-layer2-rack-blind-btn"
                onClick={() => setOpnameWorkspaceMode('rack_blind')}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer whitespace-nowrap ${
                  opnameWorkspaceMode === 'rack_blind'
                    ? 'bg-[#0F4C3A] text-white shadow-xs'
                    : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                <Layers className="w-3.5 h-3.5 shrink-0" />
                <span>{inv.opnameModeRackBlindShort}</span>
              </button>
            </div>
            {canAccessStockAdjustment && (
              <button
                type="button"
                onClick={() => setViewMode('stock_adjustment')}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold border border-slate-200 dark:border-[#1A312A] bg-white dark:bg-[#06100D] text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-[#0B1714] whitespace-nowrap cursor-pointer"
              >
                <SlidersHorizontal className="w-3.5 h-3.5 shrink-0 text-[#0F4C3A] dark:text-emerald-400" />
                <span>{inv.tabStockAdjustmentImport}</span>
              </button>
            )}
          </div>

          {renderStocktakeImport && opnameWorkspaceMode === 'standard_import' ? (
            renderStocktakeImport()
          ) : (
            <RackBlindOpnamePanel
              theme={theme}
              activeStaffSession={activeStaffSession}
              storeOutlets={storeOutlets}
              selectedOutletFilter={selectedOutletFilter}
              inventory={inventory}
              batches={batches}
              onRefreshAll={async () => {
                if (onRefreshData) await onRefreshData();
              }}
              onShowToast={onShowToast}
            />
          )}
        </div>
      )}

      {/* ===================================================================== */}
      {/* VIEW 4B: STOCK ADJUSTMENT & BULK CSV/EXCEL IMPORT (OWNER/MANAGER ONLY) */}
      {/* ===================================================================== */}
      {viewMode === 'stock_adjustment' && canAccessStockAdjustment && (
        <div className="space-y-3" data-testid="stock-adjustment-view">
          {renderStockAdjustmentImport ? renderStockAdjustmentImport() : null}
        </div>
      )}

      {/* ===================================================================== */}
      {/* VIEW 5: WAREHOUSE REPACKING (BREAK-BULK) & BUNDLING / HAMPERS */}
      {/* ===================================================================== */}
      {viewMode === 'repack_bundle' && canManageWarehouseTopology && invSub.repacking && (
        <RepackBundlePanel
          theme={theme}
          selectedStore={selectedOutletFilter}
          inventoryTiers={allTiers}
          batches={batches}
          racks={warehouseRacks}
          onCompleted={async () => {
            if (onRefreshData) await onRefreshData();
            apiClient
              .getWarehouseRacks(selectedOutletFilter)
              .then((res) => setWarehouseRacks(res.racks || []))
              .catch(() => {});
          }}
          onShowToast={onShowToast}
        />
      )}

      {/* ===================================================================== */}
      {/* VIEW 6: RETURNABLE CONTAINERS (PHYSICAL LOG vs FINANCIAL DEPOSIT) */}
      {/* ===================================================================== */}
      {viewMode === 'returnables' && canManageWarehouseTopology && invSub.cratesDeposits && (
        <div className="space-y-2.5" data-testid="returnables-view">
          {/* Compact 1-Row KPI Strip + Primary Modal Trigger */}
          <div className="flex flex-col lg:flex-row lg:items-stretch gap-2.5">
            <div className="flex-1 grid grid-cols-2 lg:grid-cols-4 gap-2">
              <div className={`${cardClass} px-3 py-2`}>
                <div className={`text-[10.5px] font-medium ${textMuted}`}>{inv.retKpiIssuedLabel}</div>
                <div className={`text-base font-bold font-mono leading-tight ${textTitle}`}>
                  {returnableSummary?.totalIssuedUnits ?? 0} {inv.retUnitsWord}
                </div>
                <div className={`text-[10px] truncate ${textMuted}`}>{inv.retKpiIssuedHint}</div>
              </div>
              <div className={`${cardClass} px-3 py-2`}>
                <div className={`text-[10.5px] font-medium ${textMuted}`}>{inv.retKpiUnreturnedLabel}</div>
                <div className="text-base font-bold font-mono leading-tight text-amber-600 dark:text-amber-400">
                  {returnableSummary?.totalOutstandingUnits ?? 0} {inv.retUnitsWord}
                </div>
                <div className={`text-[10px] truncate ${textMuted}`}>
                  {inv.retKpiReturnedLabel}: {returnableSummary?.totalReturnedUnits ?? 0} {inv.retUnitsWord}
                </div>
              </div>
              {canViewReturnableDeposits ? (
                <>
                  <div className={`${cardClass} px-3 py-2`} data-testid="ret-kpi-cust-deposit">
                    <div className={`text-[10.5px] font-medium ${textMuted}`}>{inv.retKpiCustDepositLabel}</div>
                    <div className="text-base font-bold font-mono leading-tight text-[#0F4C3A] dark:text-emerald-400 truncate">
                      {formatIDR(returnableSummary?.customerDepositLiabilityIDR ?? 0)}
                    </div>
                    <div className={`text-[10px] truncate ${textMuted}`}>{inv.retKpiCustDepositHint}</div>
                  </div>
                  <div className={`${cardClass} px-3 py-2`} data-testid="ret-kpi-sup-deposit">
                    <div className={`text-[10.5px] font-medium ${textMuted}`}>{inv.retKpiSupDepositLabel}</div>
                    <div className="text-base font-bold font-mono leading-tight text-indigo-600 dark:text-indigo-400 truncate">
                      {formatIDR(returnableSummary?.supplierDepositAssetIDR ?? 0)}
                    </div>
                    <div className={`text-[10px] truncate ${textMuted}`}>{inv.retKpiSupDepositHint}</div>
                  </div>
                </>
              ) : (
                <>
                  <div className={`${cardClass} px-3 py-2`} data-testid="ret-kpi-returned-phys">
                    <div className={`text-[10.5px] font-medium ${textMuted}`}>{inv.retKpiReturnedLabel}</div>
                    <div className="text-base font-bold font-mono leading-tight text-[#0F4C3A] dark:text-emerald-400">
                      {returnableSummary?.totalReturnedUnits ?? 0} {inv.retUnitsWord}
                    </div>
                    <div className={`text-[10px] truncate ${textMuted}`}>{inv.retKpiIssuedHint}</div>
                  </div>
                  <div className={`${cardClass} px-3 py-2`} data-testid="ret-kpi-supplier-held">
                    <div className={`text-[10.5px] font-medium ${textMuted}`}>{inv.retKpiSupplierHeldLabel}</div>
                    <div className="text-base font-bold font-mono leading-tight text-indigo-600 dark:text-indigo-400">
                      {returnableSummary?.supplierHeldUnits ??
                        returnableRecords
                          .filter((r) => r.direction === 'IN_FROM_SUPPLIER')
                          .reduce((s, r) => s + Math.max(0, r.qtyIssued - r.qtyReturned), 0)}{' '}
                      {inv.retUnitsWord}
                    </div>
                    <div className={`text-[10px] truncate ${textMuted}`}>{inv.retKpiSupplierHeldHint}</div>
                  </div>
                </>
              )}
            </div>

            <div className="flex items-center shrink-0">
              <button
                type="button"
                data-testid="ret-open-issue-modal-btn"
                onClick={() => setIsReturnableModalOpen(true)}
                className="w-full lg:w-auto lg:h-full inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl text-xs font-bold bg-[#164E29] hover:bg-[#0F4C3A] text-white shadow-xs transition-all whitespace-nowrap cursor-pointer"
                title={canViewReturnableDeposits ? inv.retTitleFinancial : inv.retTitlePhysical}
              >
                <Plus className="w-4 h-4 shrink-0" />
                <span>{canViewReturnableDeposits ? (language === 'id' ? 'Catat Deposit' : 'Issue Deposit') : (language === 'id' ? 'Catat Wadah' : 'Log Container')}</span>
              </button>
            </div>
          </div>

          {/* Portaled Issue Returnable Container Modal (replaces cramped 6-col inline form) */}
          {isReturnableModalOpen &&
            typeof document !== 'undefined' &&
            createPortal(
              <div
                className="fixed inset-0 z-[100] bg-black/70 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4 gm-backdrop-fade"
                onClick={() => setIsReturnableModalOpen(false)}
              >
                <div
                  data-testid="ret-issue-modal"
                  className={`${cardClass} w-full max-w-2xl max-h-[90vh] flex flex-col rounded-2xl border shadow-2xl overflow-hidden gm-modal-pop`}
                  onClick={(e) => e.stopPropagation()}
                >
                  <div className="px-5 py-3.5 border-b border-slate-200 dark:border-[#1A312A] flex items-start justify-between gap-3 shrink-0">
                    <div className="min-w-0">
                      <h3 className={`text-sm sm:text-base font-bold ${textTitle}`}>
                        {canViewReturnableDeposits ? inv.retTitleFinancial : inv.retTitlePhysical}
                      </h3>
                      <p className={`text-xs mt-0.5 ${textMuted}`}>
                        {canViewReturnableDeposits ? inv.retSubtitleFinancial : inv.retSubtitlePhysical}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setIsReturnableModalOpen(false)}
                      aria-label="Close"
                      className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 dark:hover:text-slate-200 dark:hover:bg-[#132822] shrink-0 cursor-pointer"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>

                  <form
                    onSubmit={async (e) => {
                      e.preventDefault();
                      if (!retCounterparty.trim() || retQtyIssued <= 0) {
                        onShowToast(inv.retTitlePhysical, inv.retCounterpartyLabel);
                        return;
                      }
                      setIsSubmittingReturnable(true);
                      try {
                        const labelMap: Record<string, string> = {
                          KRAT_PLASTIK_BUAH: inv.retTypeCrate,
                          GALON_AIR_19L: inv.retTypeGalon,
                          TABUNG_GAS_LPG_12KG: inv.retTypeLpg,
                          PALLET_KAYU_B2B: inv.retTypePallet,
                        };
                        const res = await apiClient.postReturnableContainer({
                          action: 'ISSUE',
                          storeId: selectedOutletFilter === 'CONSOLIDATED' ? 'store-jkt-senopati' : selectedOutletFilter,
                          direction: retDirection,
                          containerType: retContainerType,
                          containerLabel: labelMap[retContainerType] || retContainerType,
                          counterpartyName: retCounterparty.trim(),
                          qtyIssued: retQtyIssued,
                          depositPerUnitIDR: canViewReturnableDeposits ? retDepositPerUnit : 0,
                          referenceDoc: retRefDoc.trim() || undefined,
                          settlementAccountCode: canViewReturnableDeposits ? retSettlementAccount : '1010',
                        });
                        onShowToast(
                          canViewReturnableDeposits ? inv.retBtnSaveFinancial : inv.retBtnSavePhysical,
                          res.message
                        );
                        setRetCounterparty('');
                        setRetRefDoc('');
                        setIsReturnableModalOpen(false);
                        await loadReturnables();
                        if (onRefreshData) await onRefreshData();
                      } catch (err: unknown) {
                        onShowToast('Error', err instanceof Error ? err.message : String(err));
                      } finally {
                        setIsSubmittingReturnable(false);
                      }
                    }}
                    className="flex flex-col flex-1 min-h-0"
                  >
                    <div className="flex-1 overflow-y-auto px-5 py-4 grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                      <div>
                        <label className={`block text-[11px] font-semibold mb-1 ${textMuted}`}>{inv.retDirectionLabel}</label>
                        <select
                          data-testid="ret-direction-select"
                          value={retDirection}
                          onChange={(e) => setRetDirection(e.target.value as ReturnableDirection)}
                          className={`w-full px-3 py-2 rounded-lg text-xs ${inputClass}`}
                        >
                          <option value="OUT_TO_CUSTOMER">
                            {canViewReturnableDeposits ? inv.retDirOutCustFinancial : inv.retDirOutCustPhysical}
                          </option>
                          <option value="IN_FROM_SUPPLIER">
                            {canViewReturnableDeposits ? inv.retDirInSupFinancial : inv.retDirInSupPhysical}
                          </option>
                        </select>
                      </div>

                      <div>
                        <label className={`block text-[11px] font-semibold mb-1 ${textMuted}`}>{inv.retContainerTypeLabel}</label>
                        <select
                          value={retContainerType}
                          onChange={(e) => setRetContainerType(e.target.value)}
                          className={`w-full px-3 py-2 rounded-lg text-xs ${inputClass}`}
                        >
                          <option value="KRAT_PLASTIK_BUAH">{inv.retTypeCrate}</option>
                          <option value="GALON_AIR_19L">{inv.retTypeGalon}</option>
                          <option value="TABUNG_GAS_LPG_12KG">{inv.retTypeLpg}</option>
                          <option value="PALLET_KAYU_B2B">{inv.retTypePallet}</option>
                        </select>
                      </div>

                      <div>
                        <label className={`block text-[11px] font-semibold mb-1 ${textMuted}`}>{inv.retCounterpartyLabel}</label>
                        <input
                          type="text"
                          value={retCounterparty}
                          onChange={(e) => setRetCounterparty(e.target.value)}
                          placeholder={inv.retCounterpartyPlaceholder}
                          className={`w-full px-3 py-2 rounded-lg text-xs ${inputClass}`}
                        />
                      </div>

                      <div>
                        <label className={`block text-[11px] font-semibold mb-1 ${textMuted}`}>{inv.retQtyIssuedLabel}</label>
                        <QuantityInput
                          min={1}
                          value={retQtyIssued}
                          onChange={(val) => setRetQtyIssued(Math.max(1, val))}
                          className={`w-full px-3 py-2 rounded-lg text-xs font-mono ${inputClass}`}
                        />
                      </div>

                      {canViewReturnableDeposits && (
                        <>
                          <div>
                            <label className={`block text-[11px] font-semibold mb-1 ${textMuted}`}>{inv.retDepositPerUnitLabel}</label>
                            <CurrencyIdrInput
                              data-testid="ret-deposit-input"
                              min={0}
                              value={retDepositPerUnit}
                              onChange={(val) => setRetDepositPerUnit(Math.max(0, val))}
                              className={`w-full px-3 py-2 rounded-lg text-xs font-mono ${inputClass}`}
                            />
                          </div>

                          <div>
                            <label className={`block text-[11px] font-semibold mb-1 ${textMuted}`}>
                              {language === 'id' ? 'Akun Penyelesaian' : 'Payment / Settlement Method'}
                            </label>
                            <select
                              data-testid="ret-account-select"
                              value={retSettlementAccount}
                              onChange={(e) => setRetSettlementAccount(e.target.value as '1010' | '1020' | '1200')}
                              className={`w-full px-3 py-2 rounded-lg text-xs ${inputClass}`}
                            >
                              <option value="1010">{inv.retAccountCash}</option>
                              <option value="1020">{inv.retAccountBank}</option>
                              <option value="1200">{inv.retAccountAr}</option>
                            </select>
                          </div>
                        </>
                      )}
                    </div>

                    <div className="px-5 py-3 border-t border-slate-200 dark:border-[#1A312A] flex items-center justify-end gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => setIsReturnableModalOpen(false)}
                        className="px-4 py-2 rounded-lg text-xs font-semibold border border-slate-200 dark:border-[#1A312A] text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-[#132822] transition-colors cursor-pointer"
                      >
                        {language === 'id' ? 'Batal' : 'Cancel'}
                      </button>
                      <button
                        type="submit"
                        data-testid={canViewReturnableDeposits ? undefined : 'ret-submit-physical-btn'}
                        disabled={isSubmittingReturnable}
                        className="px-5 py-2 rounded-lg text-xs font-semibold bg-[#164E29] hover:bg-[#0F4C3A] text-white transition-all whitespace-nowrap cursor-pointer disabled:opacity-50"
                      >
                        {isSubmittingReturnable
                          ? inv.retBtnSaving
                          : canViewReturnableDeposits
                          ? inv.retBtnSaveFinancial
                          : inv.retBtnSavePhysical}
                      </button>
                    </div>
                  </form>
                </div>
              </div>,
              document.body
            )}

          <div className={`${cardClass} overflow-hidden`}>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className={tableHeaderClass}>
                  <tr>
                    <th className="py-2.5 px-4">{inv.retColRefStore}</th>
                    <th className="py-2.5 px-4">{inv.retColContainerDir}</th>
                    <th className="py-2.5 px-4">{inv.retColCounterparty}</th>
                    <th className="py-2.5 px-4">{inv.retColIssuedReturned}</th>
                    {canViewReturnableDeposits && (
                      <th className="py-2.5 px-4" data-testid="ret-col-deposit-held">{inv.retColDepositHeld}</th>
                    )}
                    <th className="py-2.5 px-4">{inv.retColStatus}</th>
                    <th className="py-2.5 px-4 text-right">{inv.retColReturnUnits}</th>
                  </tr>
                </thead>
                <tbody className={`divide-y ${isLight ? 'divide-slate-100' : 'divide-[#1A312A]/80'}`}>
                  {returnableRecords.length === 0 ? (
                    <tr>
                      <td colSpan={canViewReturnableDeposits ? 7 : 6} className={`py-8 text-center text-xs ${textMuted}`}>
                        {inv.retEmptyState}
                      </td>
                    </tr>
                  ) : (
                    returnableRecords.map((rec) => {
                      const outstanding = Math.max(0, rec.qtyIssued - rec.qtyReturned);
                      const returnInput = retPartialReturnMap[rec.id] ?? outstanding;
                      const localizedTypeLabel =
                        rec.containerType === 'KRAT_PLASTIK_BUAH'
                          ? inv.retTypeCrate
                          : rec.containerType === 'GALON_AIR_19L'
                          ? inv.retTypeGalon
                          : rec.containerType === 'TABUNG_GAS_LPG_12KG'
                          ? inv.retTypeLpg
                          : rec.containerType === 'PALLET_KAYU_B2B'
                          ? inv.retTypePallet
                          : rec.containerLabel;
                      const statusLabel =
                        rec.status === 'RETURNED'
                          ? inv.retStatusReturned
                          : rec.status === 'PARTIAL_RETURNED'
                          ? inv.retStatusPartial
                          : inv.retStatusOpen;
                      return (
                        <tr key={rec.id} className="hover:bg-slate-50/70 dark:hover:bg-[#0B1714]/70 transition-colors">
                          <td className="py-2.5 px-4">
                            <div className="font-mono font-bold text-[#0F4C3A] dark:text-emerald-400">{rec.id}</div>
                            <div className={`text-[11px] ${textMuted}`}>{rec.storeName}</div>
                          </td>
                          <td className="py-2.5 px-4">
                            <div className="font-semibold">{localizedTypeLabel}</div>
                            <div className={`text-[10.5px] ${textMuted}`}>
                              {rec.direction === 'OUT_TO_CUSTOMER'
                                ? canViewReturnableDeposits
                                  ? inv.retDirOutCustFinancial
                                  : inv.retDirOutCustPhysical
                                : canViewReturnableDeposits
                                ? inv.retDirInSupFinancial
                                : inv.retDirInSupPhysical}
                            </div>
                          </td>
                          <td className="py-2.5 px-4 font-medium">{rec.counterpartyName}</td>
                          <td className="py-2.5 px-4 font-mono">
                            <span className="font-bold">{rec.qtyIssued}</span> {inv.retIssuedWord} ·{' '}
                            <span className="text-emerald-600 dark:text-emerald-400">{rec.qtyReturned}</span> {inv.retReturnedWord}
                          </td>
                          {canViewReturnableDeposits && (
                            <td className="py-2.5 px-4 font-mono font-semibold">{formatIDR(rec.depositHeldIDR)}</td>
                          )}
                          <td className="py-2.5 px-4">
                            <span
                              className={`px-2 py-0.5 rounded-md text-[10px] font-bold uppercase ${
                                rec.status === 'RETURNED'
                                  ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-400'
                                  : rec.status === 'PARTIAL_RETURNED'
                                  ? 'bg-amber-500/15 text-amber-700 dark:text-amber-400'
                                  : 'bg-blue-500/15 text-blue-700 dark:text-blue-400'
                              }`}
                            >
                              {statusLabel}
                            </span>
                          </td>
                          <td className="py-2.5 px-4 text-right">
                            {outstanding > 0 ? (
                              <div className="inline-flex items-center gap-1.5">
                                <QuantityInput
                                  min={1}
                                  max={outstanding}
                                  value={returnInput}
                                  onChange={(val) =>
                                    setRetPartialReturnMap((prev) => ({
                                      ...prev,
                                      [rec.id]: Math.max(1, Math.min(outstanding, val || 1)),
                                    }))
                                  }
                                  className={`w-16 px-2 py-1 rounded-md text-xs font-mono ${inputClass}`}
                                />
                                <button
                                  type="button"
                                  disabled={isSubmittingReturnable}
                                  onClick={async () => {
                                    setIsSubmittingReturnable(true);
                                    try {
                                      const res = await apiClient.postReturnableContainer({
                                        action: 'RETURN',
                                        id: rec.id,
                                        qtyReturned: returnInput,
                                      });
                                      onShowToast(inv.retBtnReturn, res.message);
                                      await loadReturnables();
                                      if (onRefreshData) await onRefreshData();
                                    } catch (err: unknown) {
                                      onShowToast('Error', err instanceof Error ? err.message : String(err));
                                    } finally {
                                      setIsSubmittingReturnable(false);
                                    }
                                  }}
                                  className="px-2.5 py-1 rounded-md bg-[#164E29] hover:bg-[#0F4C3A] text-white text-[11px] font-semibold transition-all cursor-pointer disabled:opacity-50 whitespace-nowrap"
                                >
                                  {inv.retBtnReturn}
                                </button>
                              </div>
                            ) : (
                              <span className={`text-[11px] font-medium ${textMuted}`}>{inv.retStatusReturned}</span>
                            )}
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      </div>

      {/* ===================================================================== */}
      {/* MODAL 1: FEFO / FIFO REMOVAL STRATEGY CONFIGURATION */}
      {/* ===================================================================== */}
      {showStrategyModal &&
        canOpenFefoRules &&
        createPortal(
          <div className="fixed inset-0 z-[100] bg-black/75 backdrop-blur-xs flex items-center justify-center overflow-y-auto p-4 gm-backdrop-fade">
          <div className={`${modalClass} max-w-2xl w-full p-6 space-y-4 my-auto gm-modal-pop`}>
            <div className={`flex items-center justify-between border-b pb-3 ${isLight ? 'border-slate-200' : 'border-[#1A312A]/80'}`}>
              <div className="min-w-0 pr-3">
                <div className="flex items-center gap-2 flex-wrap">
                  <h3 className={`text-base font-bold ${textTitle}`}>
                    {inv.fefoModalTitle}
                  </h3>
                  {!canEditFefoRules && (
                    <span
                      data-testid="fefo-rules-readonly-badge"
                      className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold border whitespace-nowrap ${
                        isLight
                          ? 'bg-amber-50 border-amber-200 text-amber-800'
                          : 'bg-amber-950/40 border-amber-800/60 text-amber-300'
                      }`}
                    >
                      <ShieldAlert className="w-3 h-3 shrink-0" />
                      {inv.fefoReadOnlyBadge}
                    </span>
                  )}
                </div>
                <p className={`text-xs mt-0.5 ${textMuted}`}>
                  {inv.fefoModalSubtitle}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowStrategyModal(false)}
                className={`p-1.5 rounded-lg transition-colors cursor-pointer shrink-0 ${
                  isLight ? 'hover:bg-slate-100 text-slate-500' : 'hover:bg-[#0B1714] text-slate-300'
                }`}
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {!canEditFefoRules && (
              <div
                data-testid="fefo-rules-readonly-banner"
                className={`px-3 py-2 rounded-xl border text-xs flex items-center gap-2 ${
                  isLight
                    ? 'bg-emerald-50 border-emerald-200 text-[#164E29]'
                    : 'bg-emerald-950/30 border-emerald-800/60 text-emerald-300'
                }`}
              >
                <ShieldAlert className="w-4 h-4 shrink-0" />
                <span>{inv.fefoReadOnlyBadge}</span>
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 max-h-[60vh] overflow-y-auto pr-1">
              {Object.entries(CATEGORY_LABELS).map(([catKey, catLabel]) => {
                const activeStrat: RemovalStrategyType =
                  removalStrategies?.categoryStrategies?.[catKey] ||
                  (catKey.includes('pantry') || catKey.includes('oil') || catKey.includes('noodle') || catKey.includes('beverage') || catKey.includes('household')
                    ? 'FIFO'
                    : 'FEFO');
                return (
                  <div
                    key={catKey}
                    className={`p-3 rounded-xl border flex items-center justify-between gap-2 ${
                      isLight ? 'bg-slate-50 border-slate-200' : 'bg-[#06100D] border-[#1A312A]/80'
                    }`}
                  >
                    <div className="min-w-0">
                      <div className={`text-xs font-bold ${textTitle} truncate`}>{catLabel}</div>
                      <div className={`text-[10px] font-mono ${textMuted}`}>{catKey}</div>
                    </div>
                    <select
                      disabled={savingStrategy || !canEditFefoRules}
                      value={activeStrat}
                      onChange={(e) => {
                        if (!canEditFefoRules) return;
                        handleCategoryStrategyChange(catKey, e.target.value as RemovalStrategyType);
                      }}
                      className={`px-2.5 py-1 text-xs font-mono font-bold rounded-lg disabled:opacity-60 disabled:cursor-not-allowed ${inputClass}`}
                    >
                      <option value="FEFO">{inv.fefoOptionFefo}</option>
                      <option value="FIFO">{inv.fefoOptionFifo}</option>
                    </select>
                  </div>
                );
              })}
            </div>

            {removalStrategies && Object.keys(removalStrategies.skuOverrides || {}).length > 0 && (
              <div className={`p-3 rounded-xl border text-xs ${subCardClass}`}>
                <div className="font-semibold mb-1.5">{inv.fefoSkuOverridesTitle}</div>
                <div className="flex flex-wrap gap-1.5">
                  {Object.entries(removalStrategies.skuOverrides).map(([sku, strat]) => (
                    <span
                      key={sku}
                      className="inline-flex items-center whitespace-nowrap px-2 py-0.5 rounded-md font-mono text-[10px] font-bold bg-[#0F4C3A]/10 text-[#0F4C3A] border border-[#0F4C3A]/20 dark:bg-emerald-500/15 dark:text-emerald-300 dark:border-emerald-500/25"
                    >
                      {sku}: {strat}
                    </span>
                  ))}
                </div>
              </div>
            )}

            <div className="flex justify-end pt-3 border-t border-slate-200 dark:border-[#1A312A]/80">
              <button
                type="button"
                onClick={() => setShowStrategyModal(false)}
                className="px-4 py-2 text-xs font-semibold bg-[#164E29] hover:bg-[#0F4C3A] dark:bg-emerald-950/80 dark:hover:bg-emerald-900/80 dark:text-emerald-300 dark:border dark:border-emerald-800/50 text-white rounded-xl transition-all duration-200 ease-out hover:scale-[1.01] active:scale-[0.99] cursor-pointer"
              >
                {inv.fefoDoneBtn}
              </button>
            </div>
          </div>
        </div>,
          document.body
        )}

      {/* ===================================================================== */}
      {/* MODAL 2: B2B vs. B2C MEDIA, PACKAGING & MULTI-UOM INSPECTOR */}
      {/* ===================================================================== */}
      {mediaInspector && (() => {
        const invMeta = inventory.find((it) => it.sku === mediaInspector.sku);
        const inspectorImg =
          mediaInspector.image ||
          mediaInspector.b2cImageUrl ||
          mediaInspector.b2bImageUrl ||
          invMeta?.image ||
          invMeta?.b2cImageUrl ||
          invMeta?.b2bImageUrl;
        const profile = getEnterpriseSkuProfile(
          mediaInspector.sku,
          mediaInspector.category,
          mediaInspector.unit,
          inspectorImg,
          {
            salesChannel: mediaInspector.salesChannel || invMeta?.salesChannel,
            image: inspectorImg,
            b2cImageUrl: mediaInspector.b2cImageUrl || invMeta?.b2cImageUrl || inspectorImg,
            b2bImageUrl: mediaInspector.b2bImageUrl || invMeta?.b2bImageUrl || inspectorImg,
            uomConversion: mediaInspector.uomConversion || invMeta?.uomConversion,
            binLocation: mediaInspector.rackBinCode || mediaInspector.binLocation || invMeta?.binLocation,
          }
        );
        const skuLots = batches.filter((b) => b.sku === mediaInspector.sku);
        const multiUom = formatMultiUomStock(mediaInspector.physicalStock, profile.uomConversion, language);

        return createPortal(
          <div className="fixed inset-0 z-[100] bg-black/75 backdrop-blur-xs flex items-center justify-center overflow-y-auto p-4 gm-backdrop-fade">
            <div className={`${modalClass} max-w-3xl w-full p-6 space-y-5 my-auto gm-modal-pop`}>
              <div className={`flex items-start justify-between gap-3 border-b pb-3 ${isLight ? 'border-slate-200' : 'border-[#1A312A]/80'}`}>
                <div>
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="font-mono text-xs font-bold text-[#0F4C3A] dark:text-emerald-400">
                      {mediaInspector.sku}
                    </span>
                    <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-emerald-500/15 text-[#0F4C3A] dark:text-emerald-300">
                      {language === 'id' ? 'Kanal:' : 'Channel:'}{' '}
                      {profile.salesChannel === 'BOTH'
                        ? language === 'id'
                          ? 'Ritel B2C + Grosir B2B'
                          : 'B2C Retail + B2B Wholesale'
                        : profile.salesChannel}
                    </span>
                    <span className="px-2 py-0.5 rounded text-[10px] font-mono font-bold bg-sky-500/15 text-sky-700 dark:text-sky-300">
                      {language === 'id' ? `Strategi ${mediaInspector.strategy}` : `${mediaInspector.strategy} Removal`}
                    </span>
                  </div>
                  <h3 className={`text-base font-bold ${textTitle} mt-1`}>
                    {mediaInspector.productName}
                  </h3>
                  <p className={`text-xs ${textMuted}`}>
                    {mediaInspector.storeName} · {language === 'id' ? 'Rak:' : 'Bin:'}{' '}
                    <span className="font-mono">{mediaInspector.binLocation}</span>
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setMediaInspector(null)}
                  className={`p-1.5 rounded-lg transition-colors cursor-pointer ${
                    isLight ? 'hover:bg-slate-100 text-slate-500' : 'hover:bg-[#0B1714] text-slate-300'
                  }`}
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              {/* Strict B2C vs B2B Visual & Packaging Differentiation Cards */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {/* B2C Retail Card */}
                <div className={`${subCardClass} p-4 space-y-3`}>
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-sky-700 dark:text-sky-400 uppercase tracking-wider">
                      B2C Consumer Storefront Asset
                    </span>
                    <span className="font-mono text-[11px] font-bold text-[#0F4C3A] dark:text-emerald-400">
                      {formatIDR(mediaInspector.sellingPrice)} / {profile.uomConversion.baseUnitLabel}
                    </span>
                  </div>
                  {renderThumbnail(
                    profile.b2cImageUrl,
                    `${mediaInspector.productName} B2C Retail`,
                    `${mediaInspector.sku}-b2c`,
                    'w-full h-40 rounded-xl'
                  )}
                  <div className="space-y-1.5 text-xs">
                    <div>
                      <span className={`text-[10px] uppercase font-semibold ${textMuted} block`}>
                        Retail Packaging Spec
                      </span>
                      <span className={`font-medium ${textTitle}`}>{profile.retailPackagingSpec}</span>
                    </div>
                    <div className="flex justify-between pt-1 border-t border-slate-200 dark:border-[#1A312A]/80 font-mono text-[11px]">
                      <span className={textMuted}>Retail Base UoM:</span>
                      <span className={`font-bold ${textTitle}`}>{multiUom.baseSummary}</span>
                    </div>
                  </div>
                </div>

                {/* B2B Wholesale Card */}
                <div className={`${subCardClass} p-4 space-y-3`}>
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-amber-700 dark:text-amber-400 uppercase tracking-wider">
                      B2B Wholesale Master Carton / Pallet
                    </span>
                    <span className="font-mono text-[11px] font-bold text-amber-700 dark:text-amber-300">
                      {profile.uomConversion.unitsPerCarton}x {profile.uomConversion.baseUnitLabel} / {profile.uomConversion.wholesaleUnitLabel}
                    </span>
                  </div>
                  {renderThumbnail(
                    profile.b2bImageUrl,
                    `${mediaInspector.productName} B2B Wholesale`,
                    `${mediaInspector.sku}-b2b`,
                    'w-full h-40 rounded-xl'
                  )}
                  <div className="space-y-1.5 text-xs">
                    <div>
                      <span className={`text-[10px] uppercase font-semibold ${textMuted} block`}>
                        Wholesale Carton &amp; Pallet Spec
                      </span>
                      <span className={`font-medium ${textTitle}`}>{profile.wholesalePackagingSpec}</span>
                    </div>
                    <div className="grid grid-cols-2 gap-2 pt-1 border-t border-slate-200 dark:border-[#1A312A]/80 font-mono text-[10px]">
                      <div>
                        <span className={textMuted}>Outer GTIN:</span>{' '}
                        <strong className={textTitle}>{profile.outerBoxBarcode}</strong>
                      </div>
                      <div>
                        <span className={textMuted}>Gross Wt:</span>{' '}
                        <strong className={textTitle}>{profile.grossWeightKg} kg</strong>
                      </div>
                      <div className="col-span-2">
                        <span className={textMuted}>Pallet Ti-Hi:</span>{' '}
                        <strong className={textTitle}>{profile.palletDimensions}</strong>
                      </div>
                    </div>
                  </div>
                </div>
              </div>

              {/* Lot / Batch Breakdown for this SKU */}
              <div className="space-y-2">
                <div className="flex items-center justify-between text-xs">
                  <span className={`font-bold ${textTitle}`}>
                    Active Lot / Batch Allocation Queue ({mediaInspector.strategy} Order)
                  </span>
                  <span className={`font-mono text-[11px] ${textMuted}`}>
                    {skuLots.length} Tracked Lots
                  </span>
                </div>
                {skuLots.length > 0 ? (
                  <div className="overflow-x-auto rounded-xl border border-slate-200 dark:border-[#1A312A]/80">
                    <table className="w-full text-left text-xs font-mono">
                      <thead>
                        <tr className={tableHeaderClass}>
                          <th className="py-2 px-3">Lot #</th>
                          <th className="py-2 px-3">Received</th>
                          <th className="py-2 px-3">Expiry</th>
                          <th className="py-2 px-3 text-right">Stock</th>
                          <th className="py-2 px-3 text-right">Status</th>
                        </tr>
                      </thead>
                      <tbody className={`divide-y ${isLight ? 'divide-slate-200' : 'divide-[#1A312A]/80'}`}>
                        {skuLots
                          .slice()
                          .sort((a, b) =>
                            mediaInspector.strategy === 'FIFO'
                              ? new Date(a.receivedDate).getTime() - new Date(b.receivedDate).getTime()
                              : new Date(a.expiryDate).getTime() - new Date(b.expiryDate).getTime()
                          )
                          .map((lot) => (
                            <tr key={lot.batchId}>
                              <td className="py-2 px-3 font-bold">{lot.lotNumber}</td>
                              <td className={`py-2 px-3 ${textMuted}`}>{lot.receivedDate.split('T')[0]}</td>
                              <td className={`py-2 px-3 ${textMuted}`}>{lot.expiryDate.split('T')[0]}</td>
                              <td className="py-2 px-3 text-right font-bold">{lot.currentStock}</td>
                              <td className="py-2 px-3 text-right uppercase text-[10px]">{lot.status.replace(/_/g, ' ')}</td>
                            </tr>
                          ))}
                      </tbody>
                    </table>
                  </div>
                ) : (
                  <p className={`text-xs ${textMuted} p-3 rounded-xl border border-dashed border-slate-300 dark:border-[#1A312A]/80`}>
                    Single-lot dry/wholesale bulk stock managed under {mediaInspector.strategy} valuation.
                  </p>
                )}
              </div>

              <div className="flex justify-end pt-3 border-t border-slate-200 dark:border-[#1A312A]/80">
                <button
                  type="button"
                  onClick={() => setMediaInspector(null)}
                  className="px-4 py-2 text-xs font-semibold bg-[#164E29] hover:bg-[#0F4C3A] dark:bg-emerald-950/80 dark:hover:bg-emerald-900/80 dark:text-emerald-300 dark:border dark:border-emerald-800/50 text-white rounded-xl transition-all duration-200 ease-out hover:scale-[1.01] active:scale-[0.99] cursor-pointer"
                >
                  Close Inspector
                </button>
              </div>
            </div>
          </div>,
          document.body
        );
      })()}

      {/* Additive EAN-13 Bulk Scale Barcode & Permendag Shelf Label Generator */}
      <BarcodeShelfLabelModal
        theme={theme}
        isOpen={showBarcodeLabelModal}
        onClose={() => setShowBarcodeLabelModal(false)}
        products={inventory.map((it) => {
          const isWeighted = ['kg', 'g', 'gram'].includes((it.unit || '').toLowerCase());
          return {
            sku: it.sku,
            productName: it.name || it.productName || it.sku,
            category: String(it.category),
            unit: it.unit,
            sellingPrice: it.sellingPrice,
            pricePerKg: isWeighted ? it.sellingPrice : it.sellingPrice * 2,
            isWeighted,
            priceUpdatedAt: it.priceUpdatedAt,
            wholesaleTiers: it.wholesaleTiers,
            halalStatus: it.halalStatus,
            bpjphCertNumber: it.bpjphCertNumber,
          };
        })}
        onShowToast={onShowToast}
      />

      {/* 1-Click Flash Sale / Clearance Generator Modal (RBAC-aware: Physical Rotation for Warehouse Staff) */}
      <FlashSaleClearanceModal
        isOpen={Boolean(flashSaleTargetBatch)}
        onClose={() => setFlashSaleTargetBatch(null)}
        theme={theme}
        batch={flashSaleTargetBatch}
        inventory={inventory}
        racks={warehouseRacks}
        activeStaffSession={activeStaffSession}
        onCompleted={async () => {
          if (onRefreshData) await onRefreshData();
        }}
        onShowToast={onShowToast}
      />

      {/* Bidirectional Inbound Supply-Chain Traceability Modal (PR -> PO -> GR -> Lot -> Vendor Bill) */}
      {traceabilityTarget && (
        <ItemTraceabilityModal
          theme={theme}
          sku={traceabilityTarget.sku}
          productName={traceabilityTarget.productName}
          onClose={() => setTraceabilityTarget(null)}
          onNavigateToDocument={onNavigateToDocument}
        />
      )}

      {/* Internal Store Consumable Issuance Modal */}
      {consumableIssueTarget &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            className="fixed inset-0 z-[105] bg-black/75 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4 overflow-y-auto gm-backdrop-fade"
            onClick={() => setConsumableIssueTarget(null)}
          >
            <div
              className={`w-full max-w-md rounded-2xl border p-5 sm:p-6 shadow-2xl space-y-4 my-auto gm-modal-pop ${
                isLight ? 'bg-white border-gray-200 text-slate-900' : 'bg-[#0B1714] border-[#1A312A]/80 text-slate-100'
              }`}
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-start justify-between gap-3 pb-3 border-b border-gray-200 dark:border-[#1A312A]/80">
                <div className="flex items-center gap-2.5">
                  <div className="p-2 rounded-xl bg-amber-500/15 text-amber-700 dark:text-amber-300">
                    <PackageMinus className="w-5 h-5" />
                  </div>
                  <div>
                    <h3 className="text-base font-bold">Issue Internal Store Consumable</h3>
                    <p className="text-[11px] font-mono text-gray-500 dark:text-slate-400">
                      {consumableIssueTarget.sku} · {consumableIssueTarget.storeName}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setConsumableIssueTarget(null)}
                  className="p-1.5 rounded-lg hover:bg-gray-100 dark:hover:bg-[#132822] cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <form onSubmit={handleConfirmConsumableIssuance} className="space-y-3.5 text-xs">
                <div className={`p-3 rounded-xl border ${isLight ? 'bg-gray-50 border-gray-200' : 'bg-[#06100D] border-[#1A312A]/80'}`}>
                  <div className="font-bold">{consumableIssueTarget.productName}</div>
                  <div className="font-mono text-[11px] text-gray-500 dark:text-slate-400 mt-0.5">
                    Available ATP: <strong className="text-[#0F4C3A] dark:text-emerald-400">{consumableIssueTarget.availableStock} {consumableIssueTarget.unit}</strong> · Unit Cost: {formatIDR(consumableIssueTarget.unitCost)}
                  </div>
                </div>

                <div>
                  <label className="block font-semibold mb-1">
                    Quantity to Issue ({consumableIssueTarget.unit})
                  </label>
                  <QuantityInput
                    allowDecimal
                    min={0.01}
                    max={consumableIssueTarget.availableStock}
                    required
                    value={issueQty}
                    onChange={(val) => setIssueQty(Math.max(0, val))}
                    className={`w-full px-3 py-2 rounded-xl border font-mono font-bold ${
                      isLight ? 'bg-white border-gray-300 text-slate-900' : 'bg-[#06100D] border-[#1A312A]/80 text-slate-100'
                    }`}
                  />
                </div>

                <div>
                  <label className="block font-semibold mb-1">Receiving Department / Cost Center</label>
                  <input
                    type="text"
                    required
                    value={issueDepartment}
                    onChange={(e) => setIssueDepartment(e.target.value)}
                    placeholder="e.g. POS Frontline, Cold-Chain Packaging"
                    className={`w-full px-3 py-2 rounded-xl border ${
                      isLight ? 'bg-white border-gray-300 text-slate-900' : 'bg-[#06100D] border-[#1A312A]/80 text-slate-100'
                    }`}
                  />
                </div>

                <div>
                  <label className="block font-semibold mb-1">Usage Purpose</label>
                  <input
                    type="text"
                    required
                    value={issuePurpose}
                    onChange={(e) => setIssuePurpose(e.target.value)}
                    className={`w-full px-3 py-2 rounded-xl border ${
                      isLight ? 'bg-white border-gray-300 text-slate-900' : 'bg-[#06100D] border-[#1A312A]/80 text-slate-100'
                    }`}
                  />
                </div>

                <div className={`p-3 rounded-xl border text-[11px] font-mono ${isLight ? 'bg-amber-50/70 border-amber-200 text-amber-900' : 'bg-amber-950/25 border-amber-800/50 text-amber-200'}`}>
                  {language === 'id'
                    ? `Estimasi Nilai Pemakaian Perlengkapan Toko: ${formatIDR(Math.round((issueQty || 0) * consumableIssueTarget.unitCost))} (otomatis dicatat sebagai beban perlengkapan toko)`
                    : `Estimated Supplies Usage Value: ${formatIDR(Math.round((issueQty || 0) * consumableIssueTarget.unitCost))} (automatically recorded as store supplies expense)`}
                </div>

                <div className="flex justify-end gap-2 pt-2 border-t border-gray-200 dark:border-[#1A312A]/80">
                  <button
                    type="button"
                    onClick={() => setConsumableIssueTarget(null)}
                    className="px-4 py-2 rounded-xl border border-gray-300 dark:border-[#1A312A]/80 font-semibold cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={isSubmittingConsumable}
                    className="px-4 py-2 rounded-xl bg-[#0F4C3A] hover:bg-[#0b382b] disabled:opacity-50 text-white font-bold cursor-pointer"
                  >
                    {isSubmittingConsumable ? 'Issuing & Posting GL...' : 'Confirm Internal Issuance'}
                  </button>
                </div>
              </form>
            </div>
          </div>,
          document.body
        )}

      {showLookupScanner && (
        <Suspense fallback={null}>
          <MobileBarcodeScannerModal
            isOpen={showLookupScanner}
            onClose={() => setShowLookupScanner(false)}
            theme={theme}
            mode="lookup"
            title="Quick Item & Traceability Lookup"
            subtitle="Scan barcode kemasan untuk memfilter Stock & Lot List atau membuka PR ↔ PO ↔ GR Traceability."
            catalogItems={lookupCatalogItems}
            secondaryActionLabel="Buka Rak, Lot & Traceability"
            onSecondaryAction={(item) =>
              setTraceabilityTarget({
                sku: item.sku,
                productName: item.productName,
              })
            }
            onCaptureScan={({ code, matchedItem }) => {
              const q = code.trim().toLowerCase();
              const matched =
                matchedItem ||
                lookupCatalogItems.find(
                  (it) =>
                    it.sku.toLowerCase() === q ||
                    it.barcode?.toLowerCase() === q ||
                    it.outerBoxBarcode?.toLowerCase() === q ||
                    it.lotNumber?.toLowerCase() === q
                );
              if (!matched) {
                return {
                  ok: false,
                  title: 'Item Tidak Ditemukan',
                  detail: `Barcode "${code}" tidak cocok dengan katalog stok outlet aktif.`,
                };
              }
              onInventorySearchChange(matched.sku);
              return {
                ok: true,
                title: `${matched.productName}`,
                detail: `SKU: ${matched.sku} · Rak: ${matched.binLocation || '-'} · Lot: ${matched.lotNumber || '-'}`,
              };
            }}
          />
        </Suspense>
      )}
    </div>
  );
};
