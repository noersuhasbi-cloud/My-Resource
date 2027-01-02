export interface StoreLocation {
  id: string;
  name: string;
  city: 'Jakarta' | 'Bandung' | 'Surabaya' | 'Bali' | 'Yogyakarta' | 'Medan';
  address: string;
  district: string;
  postalCode: string;
  phone: string;
  hours: string;
  isFlagship?: boolean;
  manager: string;
  establishedYear: number;
  amenities: string[];
  coordinates: {
    lat: number;
    lng: number;
  };
  pickupAvailable: boolean;
  isEmergencyClosed?: boolean;
  closureReason?: string;
}

export interface Milestone {
  year: number;
  title: string;
  subtitle: string;
  description: string;
  metric?: string;
}

export type ProductCategory = 
  | 'produce'
  | 'bakery'
  | 'dairy_eggs'
  | 'meat_seafood'
  | 'pantry_coffee';

export interface Product {
  id: string;
  name: string;
  category: ProductCategory;
  categoryLabel: string;
  price: number; // in IDR
  unit: string;
  origin: string;
  farmPartner?: string;
  isOrganic?: boolean;
  isFarmDirect?: boolean;
  rating: number;
  reviewCount: number;
  stock: number;
  description: string;
  image: string;
  fallbackGradient: string;
  storageTip?: string;
  nutritionHighlights?: string[];
  isWeightBased?: boolean;
  pricePerKg?: number;
  storageZone?: StorageZoneType;
  sku?: string;
  salesChannel?: 'B2C' | 'B2B' | 'BOTH';
  b2cImageUrl?: string;
  b2bImageUrl?: string;
  retailPackagingSpec?: string;
  removalStrategy?: 'FEFO' | 'FIFO';
  itemClassification?: ItemClassification;
}

export interface CartItem {
  product: Product;
  quantity: number;
  notes?: string;
}

export type OrderStatus = 'placed' | 'paid' | 'packing' | 'in_transit' | 'ready_for_pickup' | 'delivered';

export interface OrderTimelineStep {
  status: OrderStatus;
  label: string;
  description: string;
  timestamp: string;
  completed: boolean;
}

export interface Order {
  id: string;
  userId?: string;
  createdAt: string;
  customerName: string;
  customerEmail: string;
  customerPhone: string;
  deliveryMethod: 'instant' | 'scheduled' | 'pickup';
  deliveryAddress?: {
    label: string;
    recipient: string;
    phone: string;
    addressLine: string;
    city: string;
    notes?: string;
  };
  pickupStore?: StoreLocation;
  items: CartItem[];
  subtotal: number;
  deliveryFee: number;
  discount: number;
  voucherApplied?: string;
  total: number;
  paymentMethod: 'qris' | 'bank_transfer' | 'card';
  paymentStatus: 'unpaid' | 'paid';
  qrisRef?: string;
  qrisNmid?: string;
  qrisPaidAt?: string;
  status: OrderStatus;
  courierName?: string;
  courierPhone?: string;
  vehiclePlate?: string;
  estimatedArrival?: string;
  timeline: OrderTimelineStep[];
}

export interface SavedAddress {
  id: string;
  label: string;
  recipient: string;
  phone: string;
  addressLine: string;
  city: string;
  postalCode: string;
  isDefault: boolean;
}

export interface CustomerAccount {
  id: string;
  name: string;
  email: string;
  phone: string;
  photoUrl?: string;
  memberTier: 'Silver Member' | 'Gold Member' | 'Platinum Member';
  grocePoints: number;
  memberSince: string;
  savedAddresses: SavedAddress[];
  role?: 'admin' | 'customer';
}

// -------------------------------------------------------------
// Role-Based Access Control (RBAC) & Operations
// -------------------------------------------------------------
export type UserRole =
  | 'cashier'
  | 'warehouse'
  | 'purchasing'
  | 'store_manager'
  | 'admin'
  | 'coo'
  | 'super_admin'
  | 'customer'
  | 'warehouse_picker'
  | 'receiving_clerk'
  | 'executive';

export interface StoreOperationalStatus {
  isOpen: boolean;
  isHolidayMode: boolean;
  noticeBanner: string;
  reopenEstimated?: string;
  maintenanceReason?: string;
  allowCatalogBrowsing: boolean;
  updatedAt: string;
  enableB2BAndStorefrontPortal?: boolean;
  enableB2BFeatures?: boolean;
  primaryCompany?: CompanyPublicBranding | null;
}

export type OutletType = 'FLAGSHIP_STORE' | 'DARK_STORE' | 'CENTRAL_HUB' | 'EXPRESS_MART';

export interface StoreOutletSchedule {
  id?: string;
  storeId: string;
  branchCode?: string;
  storeName: string;
  name?: string;
  outletType?: OutletType;
  address?: string;
  city: 'Jakarta' | 'Bandung' | 'Surabaya' | 'Bali' | 'Yogyakarta' | 'Medan' | string;
  district: string;
  timezone: 'WIB' | 'WITA' | 'WIT';
  openTime: string; // e.g. "07:00"
  closeTime: string; // e.g. "22:00"
  daysOpen: string; // e.g. "Mon - Sun"
  isEmergencyClosed: boolean;
  closureReason?: string;
  isHolidayMode: boolean;
  holidayNotice?: string;
  allowCatalogBrowsingWhenClosed: boolean;
  activeWarehouses: string[];
  contactPhone: string;
  phone?: string;
  receiptHeaderNote?: string;
  targetDailyOmzetIDR?: number;
  parentCompanyId?: string;
  parentCompanyName?: string;
  branchPartnerName?: string;
  isActive?: boolean;
  updatedAt: string;
}

// -------------------------------------------------------------
// Multi-Warehouse & Storage Zones
// -------------------------------------------------------------
export type StorageZoneType = 'ambient' | 'cold_chilled' | 'freezer';

export interface WarehouseZone {
  id: string; // e.g. WH-JKT-SEN-COLD
  storeId: string;
  name: string;
  type: StorageZoneType;
  temperatureTarget: string; // e.g. "4°C", "-18°C", "24°C"
  capacityCubicMeters: number;
  currentOccupancyPercent: number;
  managerInCharge: string;
}

// -------------------------------------------------------------
// Inventory & Valuation (Multi-Tier & Store-Specific)
// -------------------------------------------------------------
export type ItemClassification = 'MERCHANDISE' | 'FIXED_ASSET' | 'CONSUMABLE';

export interface StoreInventoryStock {
  id: string;
  sku: string;
  productId: string;
  productName: string;
  category: ProductCategory | string;
  storeId: string;
  storeName: string;
  warehouseZoneId: string;
  storageType: StorageZoneType;
  
  // Multi-tier stock tracking
  physicalStock: number;   // Actual on-hand count in bin
  availableStock: number;  // Ready to sell (physical - reserved)
  reservedStock: number;   // Locked in active checkout carts
  incomingStock: number;   // In transit from approved/partial POs
  
  // Thresholds & Buffers
  minimumThreshold: number;
  safetyStockBuffer: number;
  maxCapacity: number;
  reorderQuantity: number;
  
  // Cost & Valuation
  unitCost: number;        // WAC or FIFO cost
  sellingPrice: number;
  totalValuation?: number;
  unit: string;
  
  // Handling & Notes
  handlingInstructions?: string; // e.g. "Keep refrigerated at 4°C", "Fragile produce"
  internalNotes?: string;        // Admin notes
  supplierRemarks?: string;
  
  supplierId: string;
  supplierName: string;
  lastRestockedAt: string;
  updatedAt: string;
  // Optional GroceMatrix™ Inventory & B2B/B2C Differentiation fields
  binLocation?: string;
  rackBinCode?: string;
  lotNumber?: string;
  expiryDate?: string;
  serialNumbers?: string[];
  removalStrategy?: 'FEFO' | 'FIFO';
  rotationStrategy?: 'FEFO' | 'FIFO';
  salesChannel?: 'B2C' | 'B2B' | 'BOTH';
  image?: string;
  b2cImageUrl?: string;
  b2bImageUrl?: string;
  retailPackagingSpec?: string;
  wholesalePackagingSpec?: string;
  outerBoxBarcode?: string;
  grossWeightKg?: number;
  palletDimensions?: string;
  uomConversion?: {
    wholesaleUnitLabel: string;
    unitsPerCarton: number;
    cartonsPerPallet?: number;
    baseUnitLabel: string;
  };
  isConsignment?: boolean;
  consignmentSupplierId?: string;
  consignmentSupplier?: string;
  consignmentCommissionPercent?: number;
  consignmentCostIDR?: number;
  halalStatus?: HalalStatus;
  bpjphCertNumber?: string;
  bpjphExpiryDate?: string;
  bpomRegNumber?: string;
  wholesaleTiers?: WholesaleVolumeTier[];
  itemClassification?: ItemClassification;
  barcode?: string;
  taxCategory?: IndonesianTaxCategory | string;
  isWeighted?: boolean;
}

export interface InventoryItem {
  sku: string;
  productId: string;
  productName: string;
  name?: string;
  barcode?: string;
  category: ProductCategory | string;
  currentStock: number;
  stockLevel?: number;
  minimumThreshold: number;
  unitCost: number; // Acquisition cost in IDR
  wacUnitCost?: number;
  sellingPrice: number; // Retail price in IDR
  unit: string;
  supplierId: string;
  supplierName: string;
  lastRestockedAt: string;
  incomingStock: number; // Stock pending from approved POs
  outgoingStock: number; // Cumulative sold units
  reorderQuantity: number;
  valuationMethod: 'FIFO' | 'Weighted Average';
  stockBatches?: {
    batchId: string;
    quantity: number;
    unitCost: number;
    receivedAt: string;
  }[];
  // Extended ERP Attributes
  handlingInstructions?: string;
  internalNotes?: string;
  supplierRemarks?: string;
  safetyStockBuffer?: number;
  maxCapacity?: number;
  storageType?: StorageZoneType;
  weightGrams?: number;
  removalStrategy?: 'FEFO' | 'FIFO';
  salesChannel?: 'B2C' | 'B2B' | 'BOTH';
  image?: string;
  b2cImageUrl?: string;
  b2bImageUrl?: string;
  binLocation?: string;
  serialNumbers?: string[];
  itemClassification?: ItemClassification;
  retailPackagingSpec?: string;
  wholesalePackagingSpec?: string;
  outerBoxBarcode?: string;
  uomConversion?: {
    wholesaleUnitLabel: string;
    unitsPerCarton: number;
    cartonsPerPallet?: number;
    baseUnitLabel: string;
  };
  isConsignment?: boolean;
  consignmentSupplierId?: string;
  consignmentSupplier?: string;
  consignmentCommissionPercent?: number;
  consignmentCostIDR?: number;
  halalStatus?: HalalStatus;
  bpjphCertNumber?: string;
  bpjphExpiryDate?: string;
  bpomRegNumber?: string;
  taxCategory?: IndonesianTaxCategory | string;
  isWeighted?: boolean;
  wholesaleTiers?: WholesaleVolumeTier[];
  priceUpdatedAt?: string;
  isPromoGimmick?: boolean;
}

export type HalalStatus = 'HALAL_CERTIFIED' | 'FRESH_UNPROCESSED' | 'NON_HALAL';
export type RackHalalZone = 'HALAL_DEDICATED' | 'NON_HALAL_SEGREGATED' | 'GENERAL_AMBIENT';

export interface WholesaleVolumeTier {
  minQty: number;
  unitPriceIDR: number;
  label: string;
}

// -------------------------------------------------------------
// Procurement & Purchasing (PR, PO, and Partial Goods Receipt)
// -------------------------------------------------------------
export interface PurchaseRequest {
  id: string; // e.g. PR-2026-001
  createdAt: string;
  requestedBy: string;
  sku: string;
  productId: string;
  productName: string;
  storeId?: string;
  storeName?: string;
  suggestedQuantity: number;
  estimatedUnitCost: number;
  totalEstimatedCost: number;
  status: 'pending' | 'approved' | 'rejected' | 'converted_to_po';
  reason: 'low_stock_auto_trigger' | 'seasonal_demand' | 'manual_request';
  priority: 'high' | 'medium' | 'low';
  poId?: string;
  linkedPoIds?: string[];
  approvedAt?: string;
}

export interface PurchaseOrderItem {
  sku: string;
  productName: string;
  orderedQuantity: number;
  quantity?: number;
  receivedQuantity: number;      // Tracks cumulative received items
  remainingBackorder: number;    // ordered - received
  unitCost: number;
  totalCost: number;
  lineTotal?: number;
  handlingNotes?: string;
  isConsignment?: boolean;
  consignmentSupplierId?: string;
  consignmentSupplier?: string;
  consignmentCommissionPercent?: number;
  bonusQty?: number;
  bonusReceivedQty?: number;
  purchaseUom?: string;
  uomConversionFactor?: number;
  orderedPackQuantity?: number;
  packUnitPrice?: number;
  baseOrderedQty?: number;
  baseUnitCost?: number;
}

export interface PurchaseOrder {
  id: string; // e.g. PO-2026-089
  poNumber?: string;
  createdAt: string;
  prId?: string;
  sourcePrId?: string;
  storeId: string;
  storeName: string;
  warehouseZoneId?: string;
  supplierId?: string;
  supplierName: string;
  supplierContact?: string;
  items: PurchaseOrderItem[];
  subtotalCost?: number;
  taxPercent?: number; // e.g. 11% PPN
  taxAmount?: number;
  totalCost: number;
  totalAmount?: number;
  issueDate?: string;
  expectedDeliveryDate: string;
  actualDeliveryDate?: string;
  status: 'Draft' | 'Sent' | 'Partially Received' | 'Completed' | 'Cancelled' | 'pending_approval' | 'PENDING_APPROVAL' | 'APPROVED' | 'REJECTED';
  notes?: string;
  supplierRemarks?: string;
  paymentTerms?: 'Net 30' | 'COD' | 'Advance Payment';
  goodsReceiptIds?: string[];
  linkedGrIds?: string[];
  linkedVendorBillIds?: string[];
  closureNotes?: string;
  forceClosedAt?: string;
  isForceClosed?: boolean;
  linkedReturnIds?: string[];
  requiresApproval?: boolean;
  approvalRequestId?: string;
  updatedAt?: string;
}

export interface GoodsReceiptItem {
  sku: string;
  productName: string;
  quantityOrdered: number;
  quantityReceived: number;
  batchNumber: string;
  expiryDate?: string;
  qualityCondition: 'Passed - Grade A' | 'Minor Discrepancy' | 'Cold-Chain Verified';
  tempCheckCelsius?: number; // e.g. 3.8°C for cold produce
  isConsignment?: boolean;
  consignmentSupplierId?: string;
  consignmentSupplier?: string;
  consignmentCommissionPercent?: number;
  bonusQty?: number;
  paidQuantityReceived?: number;
}

export interface GoodsReceiptRecord {
  id: string; // e.g. GR-2026-041
  poId: string;
  sourcePoId?: string;
  sourcePrId?: string;
  linkedVendorBillId?: string;
  linkedVendorBillIds?: string[];
  storeId: string;
  storeName: string;
  warehouseZoneId: string;
  deliveryNoteNumber: string; // Surat Jalan vendor
  supplierId?: string;
  vendorName: string;
  receivedAt: string;
  receivedBy: string;
  isPartial: boolean;
  items: GoodsReceiptItem[];
  receiverNotes?: string;
  glEntryId?: string;
  unloadingLaborFeeIDR?: number;
  unloadingFeePayerCoa?: '1011' | '1010' | '2010';
  capitalizedToLandedCost?: boolean;
  linkedReturnIds?: string[];
}

export interface SupplierMasterRecord {
  id: string;
  tenantId?: string;
  code: string;
  name: string;
  npwpNik?: string;
  phone?: string;
  email?: string;
  address?: string;
  defaultPaymentTerms: 'COD' | 'Net 7' | 'Net 14' | 'Net 30' | 'Net 60' | 'Advance Payment';
  isConsignment: boolean;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}

// -------------------------------------------------------------
// Vendor Bills, 3-Way Matching & Accounts Payable (AP)
// -------------------------------------------------------------
export type VendorBillStatus = 'DRAFT' | 'MATCHED' | 'PRICE_VARIANCE' | 'QTY_VARIANCE' | 'APPROVED' | 'PAID' | 'PARTIALLY_PAID' | 'VOID' | 'REJECTED' | 'DISPUTED';
export type VendorBillPaymentStatus = 'UNPAID' | 'PARTIALLY_PAID' | 'PAID' | 'OVERDUE';
export type VendorBillPaymentMethod = 'BANK_TRANSFER' | 'GIRO' | 'CASH';

export interface VendorBillItem {
  sku: string;
  productName: string;
  poQuantity: number;
  grQuantity: number;
  billedQuantity: number;
  unitCost: number;       // In bill currency
  totalCost: number;      // In bill currency
  hasQuantityVariance?: boolean;
  hasPriceVariance?: boolean;
  notes?: string;
}

export interface VendorBill {
  id: string; // e.g. VB-2026-001
  billNumber: string; // Supplier's official invoice number (e.g. INV-KSB-2026-088)
  supplierId?: string;
  supplierName: string;
  supplierContact?: string;
  storeId: string;
  storeName: string;
  poId: string; // Purchase Order reference
  sourcePoId?: string;
  goodsReceiptId: string; // Primary Goods Receipt reference
  linkedGrIds?: string[]; // 1-to-many GR references for partial/split deliveries
  deliveryNoteNumber?: string; // Surat Jalan vendor reference
  billDate: string; // YYYY-MM-DD
  dueDate: string; // YYYY-MM-DD
  paymentTerms: 'COD' | 'Net 7' | 'Net 14' | 'Net 30' | 'Net 60';
  currency: SupportedCurrency; // 'IDR' | 'USD' | 'EUR' | 'AUD'
  exchangeRate: number; // e.g. 1 for IDR, 16000 for USD, 17200 for EUR
  items: VendorBillItem[];
  subtotal: number; // In bill currency
  taxPercent: number; // e.g. 11% PPN, or 0% for tax-exempt farm produce
  taxAmount: number; // In bill currency
  pphPercent?: number;
  pphAmount?: number;
  appliedAdvance1150IDR?: number;
  grandTotal: number; // In bill currency
  grandTotalIDR: number; // Statutory base currency amount
  amountPaid: number; // In bill currency
  remainingDue: number; // In bill currency
  remainingBalanceIDR?: number; // Alias for remainingDue in IDR
  status: VendorBillStatus;
  paymentStatus: VendorBillPaymentStatus;
  paymentMethod?: VendorBillPaymentMethod;
  paymentReference?: string;
  paidAt?: string;
  notes?: string;
  glEntryIds?: string[]; // Mapped General Ledger journal voucher IDs
  createdAt: string;
  approvedBy?: string;
  approvedAt?: string;
  isNonCreditableVat?: boolean;
  linkedReturnIds?: string[];
}

export interface CrossDocumentNavTarget {
  target: 'pr' | 'po' | 'gr' | 'vendor_bill' | 'create_vendor_bill';
  documentId: string;
  secondaryGrId?: string;
  linkedGrIds?: string[];
}

export interface PoBillingPreviewItem {
  sku: string;
  productName: string;
  orderedQuantity: number;
  totalGrReceivedQty: number;
  alreadyBilledQty: number;
  unbilledGrQty: number;
  unitCost: number;
}

export interface PoBillingPreviewResponse {
  success: boolean;
  poId: string;
  poNumber?: string;
  supplierName: string;
  storeId: string;
  storeName: string;
  status: string;
  paymentTerms?: string;
  suggestedTaxPercent: number;
  suggestedPphPercent: number;
  openVendorAdvance1150IDR: number;
  linkedGrs: Array<{
    id: string;
    deliveryNoteNumber: string;
    receivedAt: string;
    isPartial: boolean;
    linkedVendorBillIds: string[];
    items: Array<{ sku: string; productName: string; quantityReceived: number }>;
  }>;
  items: PoBillingPreviewItem[];
  existingBillIds: string[];
  totalUnbilledGrQty: number;
}

export interface ItemInboundTraceabilityResponse {
  success: boolean;
  sku: string;
  productName: string;
  category?: string;
  unit?: string;
  itemClassification?: ItemClassification;
  financialDataMasked: boolean;
  generatedAt: string;
  summary: {
    prCount: number;
    poCount: number;
    grCount: number;
    lotCount: number;
    vendorBillCount: number;
    purchaseReturnCount?: number;
    totalOnHandStock: number;
    totalIncomingStock: number;
    totalReceivedQty: number;
  };
  prs: Array<{
    id: string;
    createdAt: string;
    requestedBy: string;
    storeName?: string;
    suggestedQuantity: number;
    status: string;
    priority: string;
    linkedPoIds: string[];
    estimatedUnitCost?: number;
    totalEstimatedCost?: number;
  }>;
  pos: Array<{
    id: string;
    poNumber?: string;
    createdAt: string;
    supplierName: string;
    storeName: string;
    status: string;
    expectedDeliveryDate: string;
    orderedQuantity: number;
    receivedQuantity: number;
    remainingBackorder: number;
    sourcePrId?: string;
    linkedGrIds: string[];
    linkedVendorBillIds: string[];
    unitCost?: number;
    totalCost?: number;
  }>;
  grs: Array<{
    id: string;
    receivedAt: string;
    receivedBy: string;
    vendorName: string;
    storeName: string;
    deliveryNoteNumber: string;
    isPartial: boolean;
    quantityReceived: number;
    batchNumber: string;
    expiryDate?: string;
    qualityCondition: string;
    qcStatus?: string;
    sourcePoId?: string;
    sourcePrId?: string;
    linkedVendorBillIds: string[];
  }>;
  lotsAndRacks: Array<{
    batchId: string;
    lotNumber: string;
    storeId: string;
    storeName: string;
    rackBinCode: string;
    storageZone: string;
    initialQuantity: number;
    currentStock: number;
    receivedDate: string;
    expiryDate: string;
    daysUntilExpiry: number;
    status: string;
    sourcePoNumber?: string;
    sourceGrId?: string;
    unitCost?: number;
  }>;
  vendorBills: Array<{
    id: string;
    billNumber: string;
    supplierName: string;
    billDate: string;
    dueDate: string;
    status: string;
    paymentStatus: string;
    currency: SupportedCurrency;
    billedQuantity: number;
    unitCost?: number;
    grandTotal?: number;
    grandTotalIDR?: number;
    remainingDue?: number;
    sourcePoId?: string;
    linkedGrIds: string[];
  }>;
  purchaseReturns?: Array<{
    id: string;
    debitNoteNumber: string;
    supplierName: string;
    storeId: string;
    storeName: string;
    lotNumber: string;
    quantityReturned: number;
    unit: string;
    reason: string;
    status: string;
    sourceGrId?: string;
    poId?: string;
    vendorBillId?: string;
    createdAt: string;
    createdBy: string;
    unitCostIDR?: number;
    subtotalReturnedIDR?: number;
    ppnMasukanReversedIDR?: number;
    totalDebitNoteIDR?: number;
  }>;
}

// -------------------------------------------------------------
// FEFO (First Expired, First Out) Batch Tracking
// -------------------------------------------------------------
export type BatchExpiryStatus = 'fresh' | 'near_expiry' | 'critical' | 'expired' | 'depleted' | 'quarantined' | 'recalled' | 'active';

export interface InventoryBatch {
  batchId: string; // e.g. BAT-2026-081
  sku: string;
  productName: string;
  storeId: string;
  storeName: string;
  warehouseZoneId: string;
  lotNumber: string;
  initialQuantity: number;
  currentStock: number;
  quantity?: number;
  remainingQuantity?: number;
  unitCost: number;
  remainingCostIDR?: number;
  sellingPrice: number;
  receivedDate: string;
  expiryDate: string;
  daysUntilExpiry: number;
  status: BatchExpiryStatus;
  storageZone: StorageZoneType;
  supplierName: string;
  sourcePoNumber?: string;
  rackBinCode?: string;
  rotationStrategy?: 'FEFO' | 'FIFO';
  notes?: string;
  markdownDiscountPercent?: number;
  markdownStatus?: 'Marked Down';
  markdownRequestStatus?: 'PENDING_MARKDOWN_APPROVAL' | 'APPROVED' | 'REJECTED';
  markdownRequest?: {
    requestedBy: string;
    requestedAt: string;
    suggestedDiscountPercent: number;
    routingTarget: string;
    notifyPosOnApproval: boolean;
    conditionNote?: string;
    targetRackBinCode?: string;
    readyForFrontRack?: boolean;
  };
  dynamicDiscountSku?: string;
  markedDownAt?: string;
  landedCostPerUnitDelta?: number;
  isConsignment?: boolean;
  consignmentSupplierId?: string;
  consignmentSupplier?: string;
  consignmentCommissionPercent?: number;
  consignmentCostIDR?: number;
  reservedQuantity?: number;
  serialNumbers?: string[];
  itemClassification?: ItemClassification;
}

export interface FEFOAllocationTrace {
  batchId: string;
  lotNumber: string;
  expiryDate: string;
  allocatedQty: number;
  unitCost: number;
  subtotalCost: number;
}

export interface FEFOAllocationResult {
  sku: string;
  productName: string;
  requestedQty: number;
  allocatedQty: number;
  remainingShortage: number;
  allocations: FEFOAllocationTrace[];
  totalCogs: number;
  fefoRuleApplied: string;
}

// -------------------------------------------------------------
// Dynamic Markdown & Expiry-Based Clearance Engine
// -------------------------------------------------------------
export interface MarkdownRuleTier {
  id: string;
  maxHoursUntilExpiry: number; // e.g. 48, 24, 12 hours
  discountPercent: number; // e.g. 25, 50, 70%
  label: string; // e.g. "Early Yellow Tag (25%)", "Clearance Red Tag (50%)", "Emergency Same-Day (70%)"
  colorCode: 'amber' | 'rose' | 'purple';
  autoApplyAtPos: boolean;
}

export interface DynamicMarkdownConfig {
  enabled: boolean;
  minGrossMarginFloorPercent: number;
  tiers: MarkdownRuleTier[];
  targetCategories: ProductCategory[];
  updatedAt: string;
  updatedBy?: string;
}

export interface BatchMarkdownCandidate {
  batchId: string;
  sku: string;
  productName: string;
  category: ProductCategory;
  currentStock: number;
  unitCost: number;
  originalPrice: number;
  markdownPrice: number;
  discountPercent: number;
  hoursRemaining: number;
  appliedTier: MarkdownRuleTier;
  isMarkdownActive: boolean;
  markdownBarcode: string;
  salvageRecoveryIDR: number;
  fullWasteLossIDR: number;
}

// -------------------------------------------------------------
// Scrap, Waste, Return-to-Vendor (RTV) & Vendor Credit Notes
// -------------------------------------------------------------
export type StandardWasteReasonCode =
  | 'EXPIRED'
  | 'DAMAGED'
  | 'MOISTURE_LOSS'
  | 'MISSING_DISCREPANCY';

export type WasteApprovalStatusCode =
  | 'AUTO_APPROVED'
  | 'PENDING_APPROVAL'
  | 'APPROVED'
  | 'REJECTED';

export type WasteReason =
  | StandardWasteReasonCode
  | 'expired'
  | 'damaged_in_transit'
  | 'chiller_temp_breach'
  | 'pest_spoilage'
  | 'trimming_loss'
  | 'customer_return_opened'
  | 'supplier_defect'
  | 'NATURAL_MOISTURE_SHRINKAGE';

export type WasteAction =
  | 'bio_compost'
  | 'safe_disposal'
  | 'supplier_claim'
  | 'donated_animal_feed'
  | 'restocked_to_inventory'
  | 'vendor_credit_note_issued';

export type WasteDisposition =
  | 'unsalvageable_scrap'      // Routed to waste cage / disposal / bio-compost (Debit #6030)
  | 'customer_return_restock'   // Restocked back to store inventory (Debit #1040)
  | 'vendor_rtv_claim';        // Defective items returned to vendor for Credit Note (Debit #2010 AP Offset)

export interface VendorCreditNote {
  creditNoteId: string; // e.g. VCN-2026-001
  rmaNumber: string; // e.g. RMA-SUPP-8921
  supplierId: string;
  supplierName: string;
  storeId: string;
  storeName: string;
  sku: string;
  productName: string;
  lotNumber?: string;
  quantityReturned: number;
  unit: string;
  unitCost: number;
  totalCreditIDR: number;
  reason: 'spoiled_on_delivery' | 'spoiled_on_arrival' | 'broken_seal' | 'cold_chain_breach' | 'pest_defect' | 'wrong_grade';
  status: 'pending_pickup' | 'verified_by_vendor' | 'applied_to_bill';
  appliedToBillId?: string;
  createdAt: string;
  approvedBy: string;
  journalEntryId?: string;
  notes?: string;
}

export interface WasteRecord {
  id: string; // e.g. WST-2026-001
  sku: string;
  productName: string;
  storeId: string;
  storeName: string;
  warehouseZoneId: string;
  batchId?: string;
  lotNumber?: string;
  quantityScrapped: number;
  unit: string;
  unitCost: number;
  totalShrinkageCost: number;
  reason: WasteReason;
  actionTaken: WasteAction;
  disposition?: WasteDisposition;
  vendorCreditNoteId?: string;
  rmaNumber?: string;
  supplierName?: string;
  reportedBy: string;
  reportedAt: string;
  status?: WasteApprovalStatusCode;
  approvalStatus?: WasteApprovalStatusCode;
  standardReason?: StandardWasteReasonCode;
  reasonCode?: StandardWasteReasonCode;
  evidencePhotoUrl?: string;
  evidencePhotoName?: string;
  evidenceFileName?: string;
  evidenceMimeType?: string;
  basisStockQty?: number;
  shrinkagePercent?: number;
  categoryTolerancePercent?: number;
  toleranceLimitPercent?: number;
  exceedsTolerance?: boolean;
  estimatedLossIDR?: number;
  realizedLossIDR?: number;
  baseUom?: 'g' | 'ml' | 'pcs';
  quantityBaseDelta?: number;
  stockLedgerEntryId?: string;
  approvedBy?: string;
  approvedByRole?: string;
  approvedAt?: string;
  rejectionReason?: string;
  glEntryId?: string;
  notes?: string;
}

// -------------------------------------------------------------
// Variable-Weight Barcodes & Catch-Weight Scanner
// -------------------------------------------------------------
export interface VariableWeightBarcodeInfo {
  rawBarcode: string;
  isVariableWeight: boolean;
  prefix: string;
  skuOrPlu: string;
  netWeightGrams: number;
  netWeightKg: number;
  embeddedPriceIDR?: number;
  matchedSku?: string;
  calculatedLineTotal: number;
  error?: string;
}

// -------------------------------------------------------------
// Zone-Based Picking & Cold Chain Preservation
// -------------------------------------------------------------
export interface ZonePickTote {
  toteId: string;
  zone: StorageZoneType;
  zoneLabel: string;
  toteBarcode: string;
  colorBadge: string;
  gelPackVerified?: boolean;
  haccpBarrierBagApplied?: boolean;
  itemCount: number;
}

export interface PickListZoneGroup {
  zone: StorageZoneType;
  zoneName: string;
  zoneTempDesc: string;
  sequenceOrder: number; // 1: Ambient, 2: Chilled, 3: Frozen
  items: PickerOrderItem[];
  isZoneComplete: boolean;
  tote?: ZonePickTote;
}

// -------------------------------------------------------------
// In-Store Picker App, Real-Time Substitutions & Catch-Weight
// -------------------------------------------------------------
export type PickerItemStatus = 'pending' | 'picked' | 'substituted' | 'out_of_stock';
export type PickerOrderStatus = 'assigned' | 'in_progress' | 'ready_for_packing' | 'completed';

export interface PickerItemSubstitution {
  replacementProductId: string;
  replacementSku: string;
  replacementName: string;
  replacementBarcode: string;
  originalPrice: number;
  replacementPrice: number;
  priceDelta: number;
  reason: string;
  customerApprovalStatus: 'pending' | 'auto_approved' | 'rejected';
  suggestedAt: string;
}

export interface PickerOrderItem {
  id: string;
  orderId: string;
  productId: string;
  productName: string;
  sku: string;
  barcode: string; // EAN-13
  aisleLocation: string; // e.g. Aisle 2 - Fresh Greens
  shelfLocation: string; // e.g. Bay B-04 Chilled
  storageZone: StorageZoneType;
  orderedQty: number;
  pickedQty: number;
  unit: string;
  pricePerUnit: number;
  
  // Catch Weight Attributes
  isCatchWeight: boolean;
  pricePer100g?: number;
  estimatedWeightGrams?: number;
  actualWeighedGrams?: number;
  weightVariancePercent?: number;
  finalPrice: number;

  status: PickerItemStatus;
  substitution?: PickerItemSubstitution;
  isReserved?: boolean;
  reservedAllocations?: FEFOAllocationTrace[];
  taxCategory?: IndonesianTaxCategory;
  taxRatePercent?: number;
  isConsignment?: boolean;
}

export interface PickerOrder {
  orderId: string;
  customerName: string;
  customerPhone: string;
  customerEmail: string;
  storeId: string;
  storeName: string;
  deliveryMethod: 'instant' | 'scheduled' | 'pickup';
  fulfillmentType?: 'PICKUP_IN_STORE' | 'DELIVERY';
  fulfillmentStatus?: 'PENDING_PICKING' | 'READY_FOR_PICKUP' | 'READY_FOR_DISPATCH' | 'COMPLETED';
  assignedPicker: string;
  pickerStatus: PickerOrderStatus;
  priority: 'express_30min' | 'standard' | 'scheduled';
  targetDispatchTime: string;
  items: PickerOrderItem[];
  totalItems: number;
  pickedItems: number;
  hasCatchWeight: boolean;
  notes?: string;
  crmAccountId?: string;
  voucherCode?: string;
  discountIDR?: number;
  deliveryFeeIDR?: number;
  deliveryAddress?: string;
  paymentStatus?: 'pending' | 'paid';
  stockReserved?: boolean;
  suratJalanId?: string;
  suratJalanNumber?: string;
  glJournalIds?: string[];
  totalFinalIDR?: number;
  createdAt: string;
  updatedAt: string;
}

// -------------------------------------------------------------
// Accounting & Financial Management (Store-Tagged Multi-COA)
// -------------------------------------------------------------
export type AccountCode = '1010' | '1020' | '1030' | '1040' | '2010' | '2020' | '3010' | '3020' | '4010' | '5010' | '6010' | '6020' | '6030' | string;

export interface ChartOfAccount {
  accountCode: AccountCode;
  accountName: string;
  category: 'Asset' | 'Liability' | 'Equity' | 'Revenue' | 'Expense';
  storeId: 'CONSOLIDATED' | string;
  normalBalance: 'Debit' | 'Credit';
  balance: number;
  description: string;
}

export interface GeneralLedgerEntry {
  id: string; // GLE-2026-0042
  timestamp: string;
  storeId?: string; // Tagged per store outlet
  storeName?: string;
  accountCode: AccountCode;
  accountName: string;
  category: 'Asset' | 'Liability' | 'Equity' | 'Revenue' | 'Expense';
  debit: number;
  credit: number;
  referenceType: 'QRIS_SALE' | 'PURCHASE_ORDER' | 'PARTIAL_GR' | 'OPEX' | 'INVENTORY_ADJUSTMENT' | 'WASTE_SHRINKAGE' | 'REVERSING_ENTRY' | 'STOCK_RECONCILIATION' | 'RETURN_REFUND' | 'VENDOR_BILL' | 'VENDOR_PAYMENT' | 'POS_SALE' | 'POS_PROMO_GIMMICK' | 'LANDED_COST' | 'B2B_WHOLESALE_ORDER' | 'GIRO_CLEARING' | 'GIRO_BOUNCED' | 'GIRO_BOUNCED_PENALTY' | 'GIRO_PDC_ISSUE' | 'STOCK_OPNAME' | 'TAX_ADJUSTMENT' | 'B2B_AR_CREDIT' | 'PURCHASE_AP' | 'POS_SHIFT_Z_REPORT' | 'POS_SAFE_DROP' | 'CONSIGNMENT_SALE' | 'CONSIGNMENT_SETTLEMENT' | 'REPACK_BUNDLE' | 'CROSS_DOCK' | 'KASBON_COLLECTION' | 'PPH_WITHHOLDING' | 'RETURNABLE_CONTAINER' | 'SUPPLIER_DEBIT_NOTE' | 'SETTLEMENT_RECONCILE' | 'BANK_MUTATION_RECONCILE' | 'CUSTOMER_PREORDER_DP' | 'UNLOADING_LABOR' | 'DRIVER_ALLOWANCE' | 'OPENING_BALANCE';
  referenceId: string; // Order ID or PO ID or GR ID or Waste ID
  description: string;
  isReversal?: boolean;
  reversesVoucherId?: string;
  isReversed?: boolean;
  reversedByVoucherId?: string;
  reversalReason?: string;
}

export interface ProfitAndLossReport {
  period: string;
  storeId?: string;
  storeName?: string;
  grossSalesRevenue: number;
  discountsGiven: number;
  netSalesRevenue: number;
  costOfGoodsSold: number;
  grossProfit: number;
  grossMarginPercent: number;
  operatingExpenses: {
    category: string;
    amount: number;
  }[];
  totalOperatingExpenses: number;
  netProfit: number;
  netMarginPercent: number;
}

export interface BalanceSheetReport {
  period: string;
  storeId?: string;
  storeName?: string;
  assets: {
    currentAssets: { category: string; amount: number }[];
    nonCurrentAssets: { category: string; amount: number }[];
    totalAssets: number;
  };
  liabilities: {
    currentLiabilities: { category: string; amount: number }[];
    totalLiabilities: number;
  };
  equity: {
    equityItems: { category: string; amount: number }[];
    totalEquity: number;
  };
  isBalanced: boolean;
}

export interface CashFlowStatementReport {
  period: string;
  storeId?: string;
  operatingActivities: { category: string; amount: number }[];
  netOperatingCash: number;
  investingActivities: { category: string; amount: number }[];
  netInvestingCash: number;
  financingActivities: { category: string; amount: number }[];
  netFinancingCash: number;
  netCashIncrease: number;
  beginningCash: number;
  endingCash: number;
}

export interface TrialBalanceAccountRow {
  accountCode: string;
  accountName: string;
  category: ChartOfAccount['category'];
  normalBalance: ChartOfAccount['normalBalance'];
  openingBalance: number;
  periodDebits: number;
  periodCredits: number;
  endingBalance: number;
  endingDebit: number;
  endingCredit: number;
}

export interface TrialBalanceReport {
  period: string;
  storeId: string;
  storeName: string;
  fromDate?: string;
  toDate?: string;
  accounts: TrialBalanceAccountRow[];
  totalOpeningDebits: number;
  totalOpeningCredits: number;
  totalPeriodDebits: number;
  totalPeriodCredits: number;
  totalDebits: number;
  totalCredits: number;
  variance: number;
  isBalanced: boolean;
}

export interface OmzetAnalyticsReport {
  totalRevenueMTD: number;
  dodGrowthPercent: number; // Day-over-Day
  wowGrowthPercent: number; // Week-over-Week
  momGrowthPercent: number; // Month-over-Month
  totalOrders: number;
  averageBasketValue: number;
  qrisMetrics: {
    totalAttempts: number;
    settledCount: number;
    failedOrExpiredCount: number;
    conversionRatePercent: number;
    averageSettlementSeconds: number;
  };
  storeBreakdown: {
    storeId: string;
    storeName: string;
    city: string;
    omzet: number;
    orderCount: number;
    sharePercent: number;
    status: 'Open' | 'Closed' | 'Maintenance';
  }[];
  categoryBreakdown: {
    category: ProductCategory | string;
    label: string;
    omzet: number;
    unitsSold: number;
    sharePercent: number;
  }[];
  topSkus: {
    sku: string;
    productName: string;
    category: string;
    unitsSold: number;
    revenue: number;
  }[];
  b2bVsB2cSplit?: {
    b2cRevenue: number;
    b2bRevenue: number;
    totalRevenue: number;
    b2bSharePercent: number;
    b2cSharePercent: number;
    b2bOrdersCount: number;
    b2cOrders?: number;
    b2bOrders?: number;
  };
  arAgingSummary?: {
    currentIDR: number;
    days31to60IDR: number;
    overdue60PlusIDR: number;
    totalArIDR: number;
    overdueAccountsCount: number;
    totalOutstandingAR?: number;
    current0To30Days?: number;
    aging31To60Days?: number;
    overdueAbove60Days?: number;
    overdueInvoicesCount?: number;
  };
  informalLandedCostSummary?: {
    totalAbsorbedIDR: number;
    kuliBongkarFeesIDR: number;
    dockRetribusiIDR: number;
    grossMarginProtectionPercent: number;
    voucherCount?: number;
  };
}

export interface TransactionAuditRecord {
  id: string;
  qrisReference?: string;
  orderId: string;
  storeId?: string;
  customerName: string;
  customerEmail: string;
  amount: number;
  paymentTimestamp: string;
  settlementChannel: 'BCA QRIS' | 'GoPay' | 'OVO' | 'ShopeePay' | 'Dana' | 'POS Cashier Counter' | string;
  journalEntryIds: string[];
  inventoryDeducted: {
    sku: string;
    quantity: number;
    cogsCost: number;
  }[];
  status: 'SETTLED' | 'PENDING' | 'FAILED';
}

// -------------------------------------------------------------
// QRIS OpenAPI Payload Interfaces
// -------------------------------------------------------------
export interface QRISGenerateRequest {
  orderId: string;
  amount: number;
  customerName: string;
  customerEmail: string;
  itemsCount: number;
}

export interface QRISGenerateResponse {
  success: boolean;
  orderId: string;
  qrisReference: string;
  nmid: string;
  merchantName: string;
  merchantCity: string;
  postalCode: string;
  amount: number;
  currency: string;
  qrPayloadString: string;
  expiresAt: string;
  fee: number;
  acquirer: string;
}

export interface QRISStatusResponse {
  orderId: string;
  qrisReference: string;
  status: 'unpaid' | 'paid' | 'expired';
  amount: number;
  paidAt?: string;
  settlementChannel?: string;
}

// =============================================================
// MODULE 1: Shrinkage & Natural Weight Loss (Evaporation)
// =============================================================
export interface WeightToleranceConfig {
  category: ProductCategory | string;
  categoryLabel: string;
  maxEvaporationTolerancePercent: number; // e.g. 5.0% for produce, 3.0% for meat
  auditIntervalHours: number;
  description: string;
}

export interface NaturalShrinkageAdjustment {
  id: string; // e.g. EVAP-2026-001
  timestamp: string;
  sku: string;
  productName: string;
  category: ProductCategory | string;
  storeId: string;
  storeName: string;
  warehouseZoneId: string;
  batchId?: string;
  lotNumber?: string;
  recordedGrossWeightGrams: number;
  actualAuditWeightGrams: number;
  weightLossGrams: number;
  weightLossPercent: number;
  toleranceThresholdPercent: number;
  isWithinNaturalTolerance: boolean;
  classification: 'Natural Shrinkage / Evaporation Loss' | 'Anomalous Spoilage Loss';
  unitCost: number;
  totalLossCost: number;
  glEntryId?: string;
  auditorId: string;
  auditorName: string;
  shiftId: string;
  notes?: string;
}

// =============================================================
// MODULE 2: Substitution & Customer WhatsApp/App Prompt Engine
// =============================================================
export interface SubstitutionPromptRecord {
  id: string; // SUB-PRM-2026-001
  orderId: string;
  itemId: string;
  customerName: string;
  customerPhone: string;
  originalSku: string;
  originalProductName: string;
  originalPrice: number;
  originalQty: number;
  originalBatchId?: string;
  replacementSku: string;
  replacementProductName: string;
  replacementPrice: number;
  replacementBatchId: string;
  replacementLotNumber: string;
  replacementExpiryDate: string;
  priceDelta: number; // positive = customer pays more or store absorbs, negative = refund
  absorbPriceDifference: boolean;
  promptStatus: 'pending_customer_approval' | 'approved_by_customer' | 'declined_by_customer' | 'auto_timeout_approved';
  channel: 'WhatsApp' | 'InAppPush' | 'SMS';
  simulationMessage: string;
  timestamp: string;
  decidedAt?: string;
  packerId: string;
  storeId: string;
  glJournalIds?: string[];
  fifoAuditLog?: string;
}

// =============================================================
// MODULE 3: Granular RBAC by Shift, Physical Zone & Multi-Outlet
// =============================================================

export type DivisionRoleCode =
  | 'PLATFORM_OWNER'
  | 'CLIENT_OWNER'
  | 'SUPER_ADMIN'
  | 'WAREHOUSE_STAFF'
  | 'WAREHOUSE_ADMIN'
  | 'WAREHOUSE_HEAD'
  | 'PURCHASING_STAFF'
  | 'PURCHASING_HEAD'
  | 'QC_INSPECTOR'
  | 'POS_CASHIER'
  | 'STORE_MANAGER'
  | 'AR_STAFF'
  | 'AP_STAFF'
  | 'ACCOUNTING_TAX'
  | 'FINANCE_MANAGER'
  | 'HEAD_ACCOUNTING';

export type ModulePermissionKey =
  | 'dashboard'
  | 'pos'
  | 'storefront'
  | 'crm'
  | 'quotations'
  | 'outlets'
  | 'inventory'
  | 'fefoBatches'
  | 'wasteShrinkage'
  | 'fulfillment'
  | 'warehouseTransfers'
  | 'logistics'
  | 'procurement'
  | 'qualityControl'
  | 'approvalMatrix'
  | 'analytics'
  | 'accounting'
  | 'fraudRadar'
  | 'settings';

export type ModulePermissionAction = 'view' | 'create' | 'edit' | 'approve' | 'export';

export type AccountingSubFlagKey =
  | 'canAccessAR'
  | 'canAccessAP'
  | 'canAccessGLTax'
  | 'canApprovePayments'
  | 'canLockPeriod';

export interface ModulePermissionSet {
  view: boolean;
  create: boolean;
  edit: boolean;
  approve: boolean;
  export: boolean;
  // Granular Finance & Accounting sub-flags (populated on modulePermissions.accounting)
  canAccessAR?: boolean;
  canAccessAP?: boolean;
  canAccessGLTax?: boolean;
  canApprovePayments?: boolean;
  canLockPeriod?: boolean;
}

export type ModulePermissionsMap = Record<ModulePermissionKey, ModulePermissionSet>;

export type ErpThemeId =
  | 'emerald-night'
  | 'ocean-holst'
  | 'glacier-mint'
  | 'persimmon-teal'
  | 'alpine-dusk';

export interface SystemUserAccount {
  id: string;
  fullName: string;
  username: string;
  email: string;
  password?: string;
  maskedPassword?: string;
  roleCode: DivisionRoleCode;
  divisionLabel: string;
  branchId: string; // 'ALL' or specific storeId
  branchName?: string;
  isActive: boolean;
  supervisorPin?: string;
  viewCost?: boolean;
  hideFinancialCost: boolean;
  defaultLandingTab: string;
  themePreference?: ErpThemeId;
  modulePermissions: ModulePermissionsMap;
  tokenVersion?: number;
  updatedAt?: string;
  updatedBy?: string;
}

export interface StaffShiftSession {
  userId: string;
  userName: string;
  username?: string;
  email?: string;
  userRole: UserRole;
  roleCode?: DivisionRoleCode;
  divisionLabel?: string;
  supervisorPin?: string;
  hasSupervisorPin?: boolean;
  viewCost?: boolean;
  hideFinancialCost?: boolean;
  defaultLandingTab?: string;
  themePreference?: ErpThemeId;
  modulePermissions?: ModulePermissionsMap;
  storeId: string; // Assigned physical store/hub or 'ALL' for multi-branch roles
  branchId?: string; // Canonical branchId mirror for branch-scoped checks
  assignedBranchId?: string; // Explicit branch/hub ID mirror for branch-scoped locks
  isBranchScoped?: boolean; // True when bound to a specific branch/outlet
  storeName: string;
  activeShiftId: string; // e.g. SHIFT-JKT-MORNING-01
  shiftName: 'Morning Shift' | 'Afternoon Shift' | 'Night Shift';
  assignedZones: StorageZoneType[]; // e.g. ['cold_chilled', 'ambient']
  loginTimestamp: string;
  isActive?: boolean;
  permissions: {
    canViewPos: boolean;
    canViewInventory: boolean;
    canAdjustInventory: boolean;
    canPickZone: (zone: StorageZoneType) => boolean;
    canReceiveGoods: boolean;
    canApprovePurchaseOrder: boolean;
    canViewFinancePnL: boolean;
    canManageOutlets: boolean;
    canOverrideStoreClosure: boolean;
    // Granular 7-Role Enterprise Capabilities
    canViewValuation?: boolean;
    canCreatePrPo?: boolean;
    canPayVendorBills?: boolean;
    canManageGiro?: boolean;
    canModifyCoa?: boolean;
    canFactoryReset?: boolean;
    canManagePromos?: boolean;
    canOverridePosPrice?: boolean;
    canApproveStocktake?: boolean;
    canViewMultiBranchRevenue?: boolean;
    canViewBranchMonitor?: boolean;
    canConfirmArrival?: boolean;
    canManageOperatorAssignments?: boolean;
  };
}

export interface SecurityAuditTrailRecord {
  id: string; // AUD-SEC-2026-0001
  timestamp: string;
  actionType:
    | 'GOODS_RECEIPT_APPROVAL'
    | 'PURCHASE_ORDER_APPROVAL'
    | 'PRICE_OVERRIDE'
    | 'SHRINKAGE_WRITE_OFF'
    | 'SUBSTITUTION_DISPATCH'
    | 'STORE_EMERGENCY_OVERRIDE'
    | 'ZONE_CONFIG_UPDATE'
    | 'USER_AUTHENTICATION'
    | 'USER_LOGOUT'
    | 'COA_MAPPING_UPDATE'
    | 'POS_CONFIG_UPDATE'
    | 'INVENTORY_IMPORT_BULK'
    | 'STOCK_OPNAME_RECONCILE'
    | 'STOCK_TRANSFER_INTER_WAREHOUSE'
    | 'HARDWARE_DRAWER_KICK'
    | 'RETURN_REFUND_PROCESSED'
    | 'AUTO_REPLENISHMENT_PO_GENERATED'
    | 'POLICY_UPDATE'
    | 'APPROVAL_MATRIX_UPDATE'
    | 'QC_INSPECTION_LOGGED'
    | 'LOGISTICS_DOCUMENT_ISSUED';
  resourceId: string;
  userId: string;
  userName: string;
  userRole: UserRole;
  storeId: string;
  shiftId: string;
  ipAddress?: string;
  status: 'AUTHORIZED_EXECUTED' | 'PERMISSION_DENIED';
  metadata: Record<string, any>;
}

export interface AdminAuthResponse {
  success: boolean;
  token?: string;
  session: StaffShiftSession;
  user?: SystemUserAccount;
  roleCode?: DivisionRoleCode;
  divisionLabel?: string;
  branchId?: string;
  modulePermissions?: ModulePermissionsMap;
  availableProfiles?: StaffShiftSession[];
  message?: string;
}

// =============================================================
// MODULE 4: Global Scalability (Multi-Currency & Climate Cold-Chain)
// =============================================================
export type SupportedCurrency = 'IDR' | 'USD' | 'EUR' | 'AUD';

export interface CurrencyExchangeRate {
  code: SupportedCurrency;
  symbol: string;
  rateToIDR: number; // e.g. 1 USD = 16,000 IDR, 1 EUR = 17,200 IDR, 1 AUD = 10,400 IDR
  decimalPlaces: number;
}

export interface ClimateAdaptiveThresholdConfig {
  warehouseZoneId: string;
  zoneName: string;
  storeId: string;
  regionalClimateProfile: 'Tropical High-Humidity (Jakarta/Bali)' | 'Temperate (Europe)' | 'Extreme Heat Arid (Australia)' | 'Highland Mild (Bandung)';
  ambientExternalTempCelsius: number;
  externalHumidityPercent: number;
  standardTempMinCelsius: number;
  standardTempMaxCelsius: number;
  adaptiveOffsetCelsius: number; // Dynamic margin reduction in heatwaves
  activeAlertThresholdCelsius: number;
  currentActualTempCelsius: number;
  coolingCompressorDutyCyclePercent: number;
  isTempAlertActive: boolean;
  alertSeverity: 'NORMAL' | 'ELEVATED' | 'CRITICAL_BREACH';
  lastUpdated: string;
}

// =============================================================
// MODULE 5: POS (Point of Sale) & Cashier Station
// =============================================================
export interface POSProductItem {
  sku: string;
  productId: string;
  name: string;
  category: string;
  itemClassification?: ItemClassification;
  sellingPrice: number; // IDR
  unitCost: number; // IDR
  unit: string;
  barcode: string;
  image: string;
  currentStock: number;
  availableStock: number;
  isWeighted?: boolean;
  pricePerKg?: number;
  // FEFO Batch details
  nearestBatchId?: string;
  lotNumber?: string;
  expiryDate?: string;
  daysUntilExpiry?: number;
  batchStatus?: 'fresh' | 'near_expiry' | 'critical';
  isConsignment?: boolean;
  consignmentSupplier?: string;
  consignmentCommissionPercent?: number;
  halalStatus?: HalalStatus;
  bpjphCertNumber?: string;
  bpjphExpiryDate?: string;
  bpomRegNumber?: string;
  wholesaleTiers?: WholesaleVolumeTier[];
  isDynamicDiscountSku?: boolean;
  sourceBatchId?: string;
  originalSku?: string;
  originalSellingPrice?: number;
  discountPercent?: number;
  markdownStatus?: 'Marked Down';
  priceUpdatedAt?: string;
  isPromoGimmick?: boolean;
}

export interface POSCartItem {
  id: string; // unique cart line ID
  sku: string;
  productId: string;
  name: string;
  category: string;
  unitPrice: number; // in IDR
  baseUnitPrice?: number;
  unitCost: number; // in IDR
  quantity: number; // or kg for weighted items
  unit: string;
  isWeighted?: boolean;
  tareWeightGrams?: number;
  grossWeightGrams?: number;
  netWeightGrams?: number;
  batchId?: string;
  lotNumber?: string;
  expiryDate?: string;
  daysUntilExpiry?: number;
  lineTotal: number; // in IDR
  image?: string;
  isConsignment?: boolean;
  consignmentSupplier?: string;
  appliedWholesaleTierLabel?: string;
  isManualPriceOverride?: boolean;
  isPromoGimmick?: boolean;
  isDynamicDiscountSku?: boolean;
  sourceBatchId?: string;
  originalSku?: string;
  originalSellingPrice?: number;
  discountPercent?: number;
  markdownStatus?: 'Marked Down';
}

export type POSPaymentMethod = 'cash' | 'qris' | 'debit_card' | 'credit_card' | 'split';

export interface POSSplitPaymentLeg {
  method: 'CASH' | 'QRIS' | 'CARD';
  amountIDR: number;
  referenceNo?: string;
}

export interface POSTransactionRequest {
  storeId: string;
  storeName: string;
  cashierId: string;
  cashierName: string;
  shiftId: string;
  items: POSCartItem[];
  subtotal: number; // in IDR
  discount: number; // in IDR
  tax: number; // in IDR (11% VAT / PPN)
  total: number; // in IDR
  currency: SupportedCurrency;
  currencyRateToIDR: number;
  currencyTotal: number;
  paymentMethod: POSPaymentMethod;
  splitPayments?: POSSplitPaymentLeg[];
  cashTendered?: number;
  cashChange?: number;
  customerName?: string;
  customerPhone?: string;
  customerMemberId?: string;
  crmAccountId?: string;
  redeemPoints?: number;
  promoCode?: string;
  appliedPromos?: AppliedPromotionSummary[];
  promoDiscountIDR?: number;
  simulateHappyHourActive?: boolean;
  notes?: string;
  clientIdempotencyKey?: string;
  idempotencyKey?: string;
  offlineReceiptNumber?: string;
  offlineReceiptId?: string;
  supervisorMarginOverride?: boolean;
  supervisorPin?: string;
  supervisorName?: string;
}

export interface POSTransactionReceipt {
  receiptNumber: string;
  transactionId: string;
  orderId: string;
  timestamp: string;
  storeId: string;
  storeName: string;
  cashierId: string;
  cashierName: string;
  shiftId: string;
  shiftSessionId?: string;
  items: POSCartItem[];
  subtotal: number;
  discount: number;
  tax: number;
  ppnIDR?: number;
  pb1TaxIDR?: number;
  total: number;
  currency: SupportedCurrency;
  currencyTotal: number;
  currencyRateToIDR: number;
  paymentMethod: POSPaymentMethod;
  splitPayments?: POSSplitPaymentLeg[];
  cashTendered?: number;
  cashChange?: number;
  qrisRef?: string;
  cardLast4?: string;
  journalEntryIds: string[];
  inventoryDeductedCount: number;
  totalCogsCost: number;
  crmAccountId?: string;
  crmMemberTier?: 'SILVER' | 'GOLD' | 'PLATINUM';
  loyaltyPointsEarned?: number;
  loyaltyPointsRedeemed?: number;
  loyaltyPointsDiscountIDR?: number;
  promoCode?: string;
  appliedPromos?: AppliedPromotionSummary[];
  promoDiscountIDR?: number;
  freeGimmickItems?: Array<{
    sku: string;
    name: string;
    quantity: number;
    ruleCode: string;
    ruleName: string;
  }>;
  clientIdempotencyKey?: string;
  offlineReceiptNumber?: string;
  offlineSynced?: boolean;
  isOfflinePendingSync?: boolean;
  marginComplianceStatus?: 'NORMAL' | 'SUPERVISOR_OVERRIDE' | 'CLEARANCE_BELOW_COST';
  belowCostClearanceSkus?: string[];
  returnIds?: string[];
  returnedBySku?: Record<string, number>;
}

// -------------------------------------------------------------
// SETTINGS & CONFIGURATION SYSTEM TYPES
// -------------------------------------------------------------
export interface CoaMappingConfig {
  posRevenueAccountCode: string;
  posRevenueAccountName: string;
  inventoryAssetAccountCode: string;
  inventoryAssetAccountName: string;
  shrinkageExpenseAccountCode: string;
  shrinkageExpenseAccountName: string;
  cogsAccountCode: string;
  cogsAccountName: string;
  cashClearingAccountCode: string;
  cashClearingAccountName: string;
  qrisClearingAccountCode: string;
  qrisClearingAccountName: string;
  edcClearingAccountCode: string;
  edcClearingAccountName: string;
  taxPayableAccountCode: string;
  taxPayableAccountName: string;
  cashShortAccountCode?: string;
  cashShortAccountName?: string;
  cashOverAccountCode?: string;
  cashOverAccountName?: string;
  accountsPayableAccountCode?: string;
  accountsPayableAccountName?: string;
  consignmentPayableAccountCode?: string;
  consignmentPayableAccountName?: string;
  inputVatAccountCode?: string;
  inputVatAccountName?: string;
  cashAccountCode?: string;
  cashAccountName?: string;
  posCashDrawerAccountCode?: string;
  posCashDrawerAccountName?: string;
  outputVatAccountCode?: string;
  outputVatAccountName?: string;
  pb1TaxPayableAccountCode?: string;
  pb1TaxPayableAccountName?: string;
  b2bArAccountCode?: string;
  b2bArAccountName?: string;
  giroPdcAccountCode?: string;
  giroPdcAccountName?: string;
  b2bRevenueAccountCode?: string;
  b2bRevenueAccountName?: string;
  fixedAssetAccountCode?: string;
  fixedAssetAccountName?: string;
  consumableAccountCode?: string;
  consumableAccountName?: string;
  openingEquityAccountCode?: string;
  openingEquityAccountName?: string;
  inventoryVarianceAccountCode?: string;
  inventoryVarianceAccountName?: string;
  updatedAt: string;
  updatedBy: string;
}

export type PosRoundingRule =
  | 'none'
  | 'nearest_100'
  | 'nearest_500'
  | 'nearest_1000'
  | 'ceil_1000';

export interface PosCheckoutConfig {
  roundingRule: PosRoundingRule;
  ppnTaxPercent: number; // e.g. 11%
  isTaxInclusive: boolean;
  maxCashierDiscountPercent: number; // e.g. 15%
  enableVivoNearExpiryDiscount: boolean;
  vivoNearExpiryDiscountPercent: number; // e.g. 25%
  cashDrawerFloatIDR: number; // e.g. 500,000 IDR
  loyaltyPointsPer1000IDR: number; // e.g. 1 point
  requireManagerPinForVoid: boolean;
  storeReceiptFooterText: string;
  updatedAt: string;
  updatedBy: string;
}

export interface BulkInventoryImportRow {
  sku: string;
  productName: string;
  category: string;
  storeId: string;
  storeName: string;
  warehouseZoneId: string;
  storageType: StorageZoneType;
  physicalStock: number;
  unitCost: number;
  sellingPrice: number;
  unit: string;
  minimumThreshold: number;
  reorderQuantity?: number;
  supplierName?: string;
  stock?: number;
  costPrice?: number;
  rackLocation?: string;
  lotNumber?: string;
  expiryDate?: string;
  serialNumbers?: string[];
  itemClassification?: ItemClassification;
}

export type InventoryImportIntent = 'CATALOG_ONLY' | 'OPENING_BALANCE' | 'STOCK_ADJUSTMENT';

export type InventoryImportDraftRowStatus = 'NEW_SKU' | 'RESTOCK' | 'VALIDATION_ERROR';

export interface InventoryImportDraftRow {
  rowId: string;
  sku: string;
  productName: string;
  category: string;
  itemClassification?: ItemClassification;
  importIntent?: InventoryImportIntent;
  barcode?: string;
  taxCategory?: 'PPN_BKP_11' | 'PPN_EXEMPT_STAPLE' | 'PB1_10' | IndonesianTaxCategory;
  isWeighted?: boolean;
  salesChannel?: 'BOTH' | 'B2C' | 'B2B';
  storageZone?: 'AMBIENT' | 'CHILLED' | 'SUB_ZERO';
  image?: string;
  b2cImageUrl?: string;
  b2bImageUrl?: string;
  bulkUnitLabel?: string;
  unitsPerBulkPack?: number;
  bulkPackPrice?: number;
  physicalStock: number;
  unitCost: number;
  sellingPrice: number;
  minimumThreshold: number;
  unit: string;
  supplierName: string;
  rackLocation: string;
  lotNumber: string;
  expiryDate: string; // YYYY-MM-DD
  serialNumbers: string[];
  isConsignment?: boolean;
  rotationStrategy?: 'FEFO' | 'FIFO';
  status: InventoryImportDraftRowStatus;
  validationError?: string;
}

export type InventoryImportDraftStatus = 'DRAFT' | 'APPLIED' | 'DISCARDED';

export interface InventoryImportDraft {
  id: string;
  storeId: string;
  storeName: string;
  sourceFilename?: string;
  importIntent?: InventoryImportIntent;
  status: InventoryImportDraftStatus;
  createdAt: string;
  createdBy: string;
  updatedAt: string;
  appliedAt?: string;
  appliedBy?: string;
  rows: InventoryImportDraftRow[];
  summary: {
    totalRows: number;
    newSkuCount: number;
    restockCount: number;
    errorCount: number;
    totalUnits: number;
    totalValuationIDR: number;
  };
  appliedMeta?: {
    createdSkusCount: number;
    updatedSkusCount: number;
    createdRacksCount: number;
    createdBatchesCount: number;
    glVoucherIds: string[];
    totalValuationIDR: number;
    importIntent?: InventoryImportIntent;
    contraAccountCode?: string;
    stockLedgerEntryIds?: string[];
    coaBreakdown?: {
      coa1040IDR: number;
      coa1510IDR: number;
      coa1050IDR: number;
    };
  };
}

export interface StockOpnameItem {
  sku: string;
  productName: string;
  category: string;
  storeId: string;
  storeName: string;
  warehouseZoneId: string;
  systemStock: number;
  countedStock: number;
  varianceQty: number; // countedStock - systemStock
  unitCost: number;
  financialVarianceIDR: number; // varianceQty * unitCost
  notes?: string;
  reason?: string;
  status: 'matched' | 'shortage' | 'surplus';
}

export interface StockOpnameSession {
  id: string;
  date: string;
  storeId: string;
  storeName: string;
  warehouseZoneId: string;
  auditorId: string;
  auditorName: string;
  status: 'draft' | 'completed' | 'reconciled' | 'PENDING_APPROVAL';
  items: StockOpnameItem[];
  totalSystemUnits: number;
  totalCountedUnits: number;
  totalVarianceUnits: number;
  netFinancialVarianceIDR: number;
  glEntryIds: string[];
  reason?: string;
  notes?: string;
  completedAt?: string;
}

export interface StockTransferRecord {
  id: string;
  timestamp: string;
  sku: string;
  productName: string;
  sourceStoreId: string;
  sourceStoreName: string;
  destinationStoreId: string;
  destinationStoreName: string;
  quantity: number;
  unitCost: number;
  totalTransferValue: number;
  transferredBy: string;
  requestedBy?: string;
  approvedBy?: string;
  approvedAt?: string;
  rejectionReason?: string;
  costMasked?: boolean;
  status: 'completed' | 'in_transit' | 'PENDING_APPROVAL' | 'REJECTED';
  notes?: string;
  suratJalanNumber?: string;
  returnableAssetId?: string;
  returnableAssetType?: string;
  returnableAssetIds?: string;
  returnableAssetQty?: number;
  returnableAssetOutstanding?: number;
  returnableAssetStatus?: 'OPEN' | 'PARTIAL_RETURNED' | 'RETURNED';
}

// =============================================================
// MODULE 6: APPROVAL WORKFLOW & MULTI-TIER MATRIX
// =============================================================
export type ApprovalModuleType =
  | 'procurement_pr'
  | 'procurement_po'
  | 'stock_adjustment'
  | 'waste_write_off'
  | 'b2b_credit_term'
  | 'b2b_transfer_verification'
  | 'blind_stock_opname'
  | 'rack_stocktake'
  | 'stock_transfer'
  | 'markdown_request';

export interface ApprovalTierRule {
  id: string;
  module: ApprovalModuleType;
  tierLevel: number; // 1, 2, 3
  tierName: string; // e.g. "Store Supervisor", "Branch Operations Manager", "Director of Supply Chain"
  minThresholdIDR: number;
  maxThresholdIDR: number | null; // null = infinity
  requiredRole: UserRole | string;
  requiresPin: boolean;
  autoApproveBelowMin: boolean;
  slaHours: number;
  description: string;
}

export interface ApprovalActionLog {
  tierLevel: number;
  tierName: string;
  approverId: string;
  approverName: string;
  approverRole: string;
  action: 'APPROVED' | 'REJECTED';
  timestamp: string;
  comments?: string;
}

export interface ApprovalRequest {
  id: string; // e.g. APR-2026-001
  module: ApprovalModuleType;
  documentId: string; // e.g. PR-2026-0042, PO-2026-0015, ADJ-SKU-001
  documentTitle: string;
  requestedBy: string;
  requestedAt: string;
  amountIDR: number;
  storeId: string;
  storeName: string;
  currentTierLevel: number;
  requiredTierLevel: number;
  status: 'PENDING' | 'APPROVED' | 'REJECTED';
  history: ApprovalActionLog[];
  payloadSummary: {
    sku?: string;
    productName?: string;
    quantity?: number;
    reason?: string;
    batchId?: string;
    transferId?: string;
    suggestedDiscountPct?: number;
    branchId?: string;
    requestedBy?: string;
    requestedById?: string;
  };
}

// =============================================================
// MODULE 7: LOGISTICS & OPERATIONAL SHIPPING DOCUMENTS
// =============================================================
export interface SuratJalanItem {
  sku: string;
  productName: string;
  batchNumber: string;
  quantity: number;
  unit: string;
  packagingType: 'Plastic Crate' | 'Corrugated Box' | 'Vacuum Cold Pack' | 'Wooden Pallet';
  condition: 'Fresh / Intact' | 'Cold-Chilled OK' | 'Frozen Solid';
  notes?: string;
}

export interface SuratJalanDocument {
  id: string; // e.g. SJ-2026-0418
  documentNumber: string; // SJ/GMRT/JKT/2026/0418
  issueDate: string;
  deliveryOrderRef?: string;
  transferRef?: string;
  poRef?: string;
  senderStoreId: string;
  senderStoreName: string;
  senderAddress: string;
  senderPhone: string;
  recipientName: string;
  recipientAddress: string;
  recipientPhone: string;
  recipientStoreId?: string;
  carrierName: string;
  vehiclePlateNumber: string;
  vehicleType: string;
  driverName: string;
  driverPhone: string;
  coldChainTempCelsius?: number;
  specialHandlingInstructions: string;
  items: SuratJalanItem[];
  totalPackages: number;
  totalWeightKg: number;
  status: 'draft' | 'READY_FOR_DISPATCH' | 'dispatched' | 'in_transit' | 'delivered' | 'partial_return' | 'signed';
  senderSignatureName: string;
  driverSignatureName?: string;
  recipientSignatureName?: string;
  signedAt?: string;
  orderId?: string;
  b2bOrderRef?: string;
  crmAccountId?: string;
  recipientEmail?: string;
  tripId?: string;
  routeZone?: string;
  warehouseHandoverConfirmedAt?: string;
  warehouseHandoverConfirmedBy?: string;
  epod?: EpodRecord;
}

export interface EpodReturnLine {
  sku: string;
  productName?: string;
  dispatchedQty?: number;
  returnedQty: number;
  condition: 'GOOD_RESTOCK' | 'DAMAGED_QUARANTINE';
  reason?: string;
  unitPriceIDR?: number;
  unitCostIDR?: number;
}

export interface EpodRecord {
  receiverName: string;
  deliveredAt: string;
  arrivalTempCelsius: number;
  outcome: 'DELIVERED_FULL' | 'PARTIAL_RETURN';
  returnedItems: EpodReturnLine[];
  creditMemoNumber?: string;
  creditAmountIDR?: number;
  glEntryIds?: string[];
  notes?: string;
  recordedBy?: string;
}

export interface DeliveryOrderItem {
  sku: string;
  productName: string;
  orderedQty: number;
  dispatchedQty: number;
  unit: string;
  unitPriceIDR: number;
  totalPriceIDR: number;
}

export interface DeliveryOrderDocument {
  id: string; // e.g. DO-2026-0210
  doNumber: string; // DO/GMRT/2026/0210
  issueDate: string;
  poNumber?: string;
  customerOrStoreName: string;
  deliveryAddress: string;
  deliveryWindow: string; // e.g. "Morning Slot (08:00 - 12:00)"
  authorizedOfficer: string;
  items: DeliveryOrderItem[];
  subtotalIDR: number;
  taxIDR: number;
  totalAmountIDR: number;
  status: 'pending' | 'in_transit' | 'fulfilled' | 'cancelled';
  notes?: string;
}

export interface ShipmentQuotaTracking {
  id: string; // e.g. SHP-2026-001
  tripId: string;
  vehicleType: 'Refrigerated Van 1.5T' | 'Chilled Truck 4T' | 'Electric Cargo Trike' | 'Standard Courier' | string;
  vehiclePlate: string;
  maxPayloadKg: number;
  currentPayloadKg: number;
  quotaUtilizationPercent: number;
  storageZone: StorageZoneType;
  currentTempCelsius: number;
  targetTempCelsius: number;
  departureHub: string;
  destinationHub: string;
  departureTime: string;
  estimatedArrival: string;
  actualArrival?: string;
  driverName: string;
  driverContact: string;
  assignedOrdersCount: number;
  status: 'loading' | 'in_transit' | 'arrived' | 'delayed';
  routeZone?: string;
  suratJalanIds?: string[];
  suratJalanNumbers?: string[];
  coldChainCompliant?: boolean;
  coldChainAdvisory?: string;
  customerNotificationsSent?: number;
  driverTripAllowanceIDR?: number;
  allowancePayerCoa?: '1011' | '1010';
}

// =============================================================
// MODULE 8: INVENTORY QUALITY CONTROL (QC) INSPECTION
// =============================================================
export type QCDisposition = 'PASSED' | 'QUARANTINED' | 'REJECTED';
export type QCDispositionAction =
  | 'RELEASE_TO_SHELF'
  | 'QUARANTINE_HOLD'
  | 'RETURN_TO_VENDOR'
  | 'SCRAP_WASTE';

export interface QCInspectionRecord {
  id: string; // e.g. QC-2026-0042
  timestamp: string;
  referenceType: 'INCOMING_PO' | 'INTER_WAREHOUSE_TRANSFER' | 'PERIODIC_SPOILAGE_CHECK';
  referenceId: string;
  sku: string;
  productName: string;
  category: string;
  batchNumber: string;
  expiryDate: string;
  sampleQuantity: number;
  totalBatchQuantity: number;
  storeId: string;
  storeName: string;
  inspectorId: string;
  inspectorName: string;
  parameters: {
    visualFreshness: 'Grade A (Pristine)' | 'Grade B (Acceptable)' | 'Defective (Browning/Bruised)';
    temperatureCelsius: number;
    coldChainCompliant: boolean;
    packagingIntegrity: 'Sealed & Intact' | 'Minor Scuff' | 'Damaged/Leaking';
    sensoryOdorCheck: 'Normal & Fresh' | 'Off-Odor / Souring';
    brixSugarContent?: number;
    weightToleranceCompliant: boolean;
  };
  disposition: QCDisposition;
  actionTaken: QCDispositionAction;
  putawayRackBinCode?: string;
  notes?: string;
}

// =============================================================
// MODULE 9: SPECIALIZED GROCERY METRICS & INTELLIGENCE
// =============================================================
export interface GroceryMetricsReport {
  generatedAt: string;
  storeId: string;
  fifoExpiryMetrics: {
    criticalBatchesCount: number; // < 3 days
    nearExpiryBatchesCount: number; // 4 - 7 days
    freshBatchesCount: number; // 8 - 14 days
    stableBatchesCount: number; // > 15 days
    atRiskInventoryValueIDR: number;
    vivoDiscountSoldUnits: number;
    vivoRevenueRecoveredIDR: number;
    batchTurnoverRateDays: number;
    agingBuckets: { bucket: string; units: number; valueIDR: number }[];
  };
  wasteShrinkageMetrics: {
    totalShrinkLossIDR: number;
    shrinkToSalesRatioPercent: number; // e.g. 1.8% vs benchmark < 2.5%
    naturalMoistureLossIDR: number;
    prepAndWashLossIDR: number;
    handlingDamageLossIDR: number;
    expiredSpoilageLossIDR: number;
    departmentBreakdown: {
      department: string;
      lossIDR: number;
      percentage: number;
    }[];
  };
  fulfillmentMetrics: {
    averagePickTimeMinutes: number;
    catchWeightAccuracyPercent: number;
    substitutionsAcceptedPercent: number;
    onTimeDeliveryPercent: number;
    clickAndCollectFulfillmentRatePercent: number;
  };
}

// =============================================================
// GLOBAL COMPLIANCE: Cold Chain Monitoring & Food Safety Logs
// (US FDA FSMA 204, EU Regulation 852/2004, FSANZ 3.2.2, HACCP CCP)
// =============================================================
export interface ColdChainLogEntry {
  id: string; // CCL-2026-001
  warehouseZoneId: string;
  zoneName: string;
  storeId: string;
  storeName: string;
  sensorId: string;
  timestamp: string;
  temperatureCelsius: number;
  temperatureFahrenheit: number;
  humidityPercent: number;
  isExcursion: boolean;
  severity: 'NORMAL' | 'ELEVATED' | 'CRITICAL_SPIKE';
  complianceStandard: 'FDA FSMA 204' | 'EU Reg 852/2004' | 'FSANZ 3.2.2' | 'HACCP CCP';
  correctiveAction?: string;
  inspectorName: string;
}

// =============================================================
// GLOBAL COMPLIANCE: FDA / EU Food Safety Lot Recall & Traceability
// =============================================================
export interface BatchRecallTraceResult {
  batchId: string;
  lotNumber: string;
  sku: string;
  productName: string;
  category: string;
  supplierName: string;
  receivedDate: string;
  expiryDate: string;
  currentWarehouseStock: number;
  quarantinedStock: number;
  recallStatus: 'none' | 'quarantined' | 'fda_class_1_active' | 'eu_rasff_active' | 'fsanz_active';
  quarantineReason?: string;
  quarantinedAt?: string;
  upstreamOrigin: {
    poId?: string;
    supplierId?: string;
    supplierName: string;
    deliveryNoteNumber?: string;
    intakeTempCelsius?: number;
    intakeQualityStatus?: string;
    receivedDate: string;
  };
  warehouseLocations: Array<{
    storeId: string;
    storeName: string;
    warehouseZoneId: string;
    storageType: string;
    physicalStock: number;
    availableStock: number;
    isQuarantined: boolean;
  }>;
  posSales: Array<{
    receiptNumber: string;
    transactionId: string;
    orderId: string;
    timestamp: string;
    storeName: string;
    cashierName: string;
    customerName: string;
    quantitySold: number;
    lineTotal: number;
  }>;
  onlineOrders: Array<{
    orderId: string;
    customerName: string;
    customerEmail?: string;
    customerPhone?: string;
    orderDate: string;
    status: string;
    quantity: number;
    deliveryAddress?: string;
  }>;
  regulatoryNotice?: {
    recallClassification: 'Class I (High Risk / Immediate Hazard)' | 'Class II (Moderate Risk)' | 'Class III (Minor / Technical Defect)';
    fdaReportableFoodRegistryId: string;
    euRasffReferenceNumber: string;
    fsanzAlertId: string;
    hazardDescription: string;
    recommendedAction: string;
    mandatoryActionRequired?: string;
  };
}

export interface CustomerRecallNotification {
  id: string;
  recallId: string;
  batchId: string;
  channel: 'WhatsApp' | 'SMS' | 'Email';
  recipientName: string;
  recipientContact: string;
  orderId: string;
  message: string;
  timestamp: string;
  status: 'SENT' | 'DELIVERED';
}

// =============================================================
// MODULE 8: POS HARDWARE & PERIPHERAL INTEGRATION
// =============================================================
export interface POSHardwarePeripheralStatus {
  thermalPrinter: {
    status: 'connected' | 'disconnected' | 'out_of_paper' | 'simulated';
    model: string;
    paperWidthMm: 58 | 80;
    lastPrintedAt?: string;
  };
  cashDrawer: {
    status: 'closed' | 'open' | 'kick_triggered';
    kickPulseMs: number;
    lastKickedAt?: string;
  };
  barcodeScanner: {
    status: 'active_listening' | 'idle' | 'wedge_error';
    interfaceType: 'USB-HID-Wedge' | 'Serial' | 'Bluetooth';
    lastScannedBarcode?: string;
    lastScannedAt?: string;
  };
  digitalScale: {
    status: 'streaming' | 'motion' | 'stable' | 'zeroed';
    currentWeightGrams: number;
    tareGrams: number;
    unit: 'kg' | 'g' | 'lb' | 'oz';
    isStable: boolean;
    lastStabilizedAt?: string;
  };
}

export interface ThermalPrintReceiptPayload {
  receiptNumber: string;
  storeName: string;
  storeAddress: string;
  cashierName: string;
  timestamp: string;
  items: Array<{
    name: string;
    sku: string;
    quantity: number;
    unit: string;
    unitPrice: number;
    lineTotal: number;
    discount?: number;
    isWeighted?: boolean;
    netWeightGrams?: number;
  }>;
  subtotal: number;
  discount: number;
  tax: number;
  total: number;
  currency: string;
  currencyTotal: number;
  paymentMethod: string;
  cashTendered?: number;
  cashChange?: number;
  qrisRef?: string;
  footerNotes?: string;
}

// =============================================================
// MODULE 9: REVERSE LOGISTICS & RETURNS / REFUNDS / EXCHANGES
// =============================================================
export type ReturnCageDisposition = 'RETURN_CAGE_WASTE' | 'RESTOCK_INVENTORY';
export type RefundPaymentChannel = 'CASH_DRAWER' | 'BANK_EDC_REVERSAL' | 'QRIS_CLEARING_REFUND' | 'STORE_CREDIT_VOUCHER';

export interface POSReturnItemLine {
  sku: string;
  productName: string;
  category: string;
  originalQuantity: number;
  returnQuantity: number;
  unitPrice: number;
  unitCost: number;
  refundAmount: number;
  returnReason: 'PERISHABLE_DEFECT' | 'INCORRECT_ITEM' | 'CUSTOMER_REMORSE_UNOPENED' | 'EXPIRED_ON_SHELF' | 'PACKAGING_DAMAGED';
  disposition: ReturnCageDisposition;
  conditionNotes?: string;
}

export interface POSReturnRecord {
  id: string; // RET-2026-0001
  originalReceiptNumber: string;
  originalOrderId?: string;
  storeId: string;
  storeName: string;
  processedByUserId: string;
  processedByUserName: string;
  timestamp: string;
  items: POSReturnItemLine[];
  totalRefundAmountIDR: number;
  refundChannel: RefundPaymentChannel;
  wasteRecordId?: string;
  glVoucherIds: string[];
  status: 'COMPLETED' | 'PENDING_APPROVAL';
  customerName?: string;
  customerPhone?: string;
}

// =============================================================
// MODULE 10: ADVANCED PROMOTION & LOYALTY ENGINE
// =============================================================
export type PromotionType =
  | 'BOGO'
  | 'MIX_AND_MATCH'
  | 'HAPPY_HOUR'
  | 'CRM_VOUCHER'
  | 'PERCENTAGE_DISCOUNT'
  | 'FIXED_DISCOUNT'
  | 'MEMBER_TIER'
  | 'CATEGORY_BUNDLE'
  | 'PROMO_GIMMICK';

export type MemberLoyaltyTier = 'BRONZE' | 'SILVER' | 'GOLD' | 'PLATINUM';

export interface PromotionRule {
  id: string; // PRM-2026-01
  name: string;
  code: string; // e.g. ORGANIC20, B2G1_APPLES
  type: PromotionType;
  targetType: 'ALL' | 'CATEGORY' | 'SKU';
  targetValue: string; // e.g. 'produce' or 'SKU-PRD-001'
  discountPercent?: number; // e.g. 20 for 20%
  discountAmountIDR?: number; // e.g. 50000
  minOrderSubtotalIDR?: number; // e.g. 100000
  minQty?: number; // e.g. 3 items for MIX_AND_MATCH
  buyQty?: number; // e.g. 2 for Buy 2 Get 1 Free
  getQty?: number; // e.g. 1
  getDiscountPercent?: number; // 100 for 100% free, 50 for 50% off
  happyHourStart?: string; // HH:MM (e.g. '19:00')
  happyHourEnd?: string; // HH:MM (e.g. '21:00')
  simulateHappyHourActive?: boolean;
  memberTier?: MemberLoyaltyTier;
  gimmickSkuId?: string;
  gimmickMinSpendIDR?: number;
  active: boolean;
  startDate?: string;
  endDate?: string;
  description: string;
  usageCount: number;
}

export interface AppliedPromotionSummary {
  ruleId: string;
  ruleCode: string;
  name: string;
  discountAmountIDR: number;
  promoType: PromotionType;
  appliedSku?: string;
  badgeLabel: string;
}

// =============================================================
// MODULE 11: AUTO-REPLENISHMENT & MIN-MAX STOCK PLANNING
// =============================================================
export interface AutoReplenishmentItemPlan {
  sku: string;
  productName: string;
  category: string;
  storeId: string;
  storeName: string;
  warehouseZoneId: string;
  physicalStock: number;
  availableStock: number;
  reservedStock: number;
  incomingStock: number;
  minimumThreshold: number;
  safetyStockBuffer: number;
  maxCapacity: number;
  reorderQuantity: number;
  dailySalesVelocity: number; // units sold / day
  daysOfInventoryLeft: number; // availableStock / dailySalesVelocity
  supplierLeadTimeDays: number; // default 3 days
  reorderPoint: number; // safetyStock + (dailySalesVelocity * leadTimeDays)
  isReorderTriggered: boolean;
  urgencyLevel: 'CRITICAL_OUT_OF_STOCK' | 'BELOW_SAFETY_STOCK' | 'HEALTHY_STOCK' | 'OVERSTOCKED';
  suggestedOrderQty: number;
  unitCost: number;
  estimatedOrderCostIDR: number;
  supplierId: string;
  supplierName: string;
}

export interface AutoReplenishmentConsolidatedPlan {
  storeId: string;
  storeName: string;
  calculatedAt: string;
  totalSkusEvaluated: number;
  skusNeedingRestockCount: number;
  criticalSkusCount: number;
  totalSuggestedCostIDR: number;
  items: AutoReplenishmentItemPlan[];
  bySupplier: Array<{
    supplierId: string;
    supplierName: string;
    skuCount: number;
    totalOrderQty: number;
    totalAmountIDR: number;
    suggestedPoId: string;
  }>;
}

// =============================================================
// MODULE 12: ENTERPRISE SETTINGS & CONFIGURATION ENGINE
// Valuation Landed Costs, Warehouse Multi-Step Routes & Bins,
// 3-Way Matching Controls, Analytic Accounting, and Quotations.
// =============================================================

export interface EnterpriseSettingsConfig {
  landedCosts: {
    enabled: boolean;
    defaultJournal: string; // e.g. "MISC_OPERATIONS" | "GENERAL_JOURNAL"
    freightExpenseAccountCode: string; // "5040" Freight & Inbound Shipping
    freightExpenseAccountName: string;
    customsDutyAccountCode: string; // "5050" Import Tariffs & Customs
    customsDutyAccountName: string;
    handlingAccountCode: string; // "5060" Cold-Chain Handling & Port Fee
    handlingAccountName: string;
    clearingAccountCode: string; // "2040" Landed Cost Clearing / Accrual
    clearingAccountName: string;
    defaultAllocationMethod: 'EQUAL' | 'BY_QUANTITY' | 'BY_VALUE' | 'BY_WEIGHT';
  };
  invoiceTracking: {
    displayLotsOnInvoices: boolean;
    displaySerialExpiryOnDeliveryDocs: boolean;
    requireLotScanOnFulfillment: boolean;
  };
  warehouseRouting: {
    multiStepRoutingEnabled: boolean;
    defaultRouteSteps: 'DIRECT' | 'TWO_STEP' | 'THREE_STEP';
    storageBinsEnabled: boolean;
    autoAssignPutawayBin: boolean;
    zones: Array<{
      zoneId: string;
      zoneName: string;
      routeType: 'DIRECT' | 'TWO_STEP' | 'THREE_STEP';
      steps: string[];
      activeBinsCount: number;
    }>;
  };
  threeWayMatching: {
    enforcementMode: 'STRICT_3_WAY' | 'TOLERANCE_3_WAY' | 'TWO_WAY';
    quantityTolerancePercent: number; // e.g. 2.0%
    priceTolerancePercent: number; // e.g. 1.0%
    blockPaymentOnMismatch: boolean;
    requireManagerApprovalForVariance: boolean;
  };
  analyticAccounting: {
    enabled: boolean;
    defaultDepartment: string;
    departments: Array<{
      id: string;
      name: string;
      code: string;
      manager: string;
      annualBudgetIDR: number;
      actualCostIDR: number;
      committedCostIDR: number;
      expectedRevenueIDR?: number;
      actualRevenueIDR?: number;
      varianceIDR?: number;
      utilizationPercent?: number;
      status?: 'ON_TRACK' | 'WARNING' | 'OVER_BUDGET';
    }>;
    marginWarningThresholdPercent: number; // e.g. 25%
  };
  quotationsAndSales: {
    mandatoryProductsEnabled: boolean;
    mandatoryRules: Array<{
      id: string;
      targetCategory: string;
      mandatorySku: string;
      mandatoryProductName: string;
      mandatoryPriceIDR: number;
      reason: string;
    }>;
    onlineSignaturesRequired: boolean;
    paymentConfirmationThreshold: 'FULL_100' | 'DEPOSIT_50' | 'PAY_ON_DELIVERY';
    defaultValidityDays: number;
    allowProFormaInvoice: boolean;
    autoGeneratePdfQuote: boolean;
    termsAndConditionsText: string;
  };
  erpSettings?: ErpConfigurationSettings;
}

export interface ErpChannelRateConfig {
  markupPct: number;
  commissionPct: number;
}

export interface ErpConfigurationSettings {
  // Indonesian Tax & Coretax
  activeVatRatePct: number;
  pph22RatePct: number;
  pph23RatePct: number;
  companyNpwp: string;
  efakturSignerName: string;
  // POS Treasury, MDR & Quick-Commerce Rules
  safeDropThresholdIDR: number;
  pettyCashMaxWithoutPinIDR: number;
  qrisMdrPct: number;
  edcCardMdrPct: number;
  ojolChannelRates: {
    grabMart: ErpChannelRateConfig;
    goMart: ErpChannelRateConfig;
    shopeeFood: ErpChannelRateConfig;
  };
  // Warehouse, Cold-Chain & Halal Compliance
  naturalMoistureShrinkageTolerancePct: number;
  halalCertExpiryWarningDays: number;
  threeWayMatchTolerancePct: number;
  // CRM Loyalty & Accounting Period Lock
  loyaltySpendPerPointIDR: number;
  loyaltyPointRedeemValueIDR: number;
  goldTierThresholdIDR: number;
  platinumTierThresholdIDR: number;
  accountingLockBeforeDate: string; // Optional YYYY-MM-DD preventing backdated GL mutations
  minMarginFloorPct?: number; // Dynamic Margin Floor above WAC unitCost (default 2.0%)
  maxAllowedOutlets?: number; // Maximum active outlets allowed under SaaS quota (default 10)
  maxAllowedUsers?: number; // Maximum active user accounts allowed under SaaS quota (default 25)
  enableB2BAndStorefrontPortal?: boolean; // Feature flag controlling Customer Storefront, B2B Portal & Quotations visibility (default false)
  enableB2BFeatures?: boolean; // Alias for enableB2BAndStorefrontPortal
  localizationCountry?: string;
  primaryCurrency?: string;
  language?: 'id' | 'en';
  activeModules?: ActiveModulesFlags;
  inventorySubModules?: InventorySubModulesFlags;
  coldStorageMode?: ColdStorageMode;
  businessRules?: SystemBusinessRules;
  rbacSixRoleMatrix?: RbacSixRoleMatrixRow[];
  allowWarehouseStockOpname?: boolean; // Default: false (Segregation of Duties for Admin Gudang)
  updatedAt?: string;
  updatedBy?: string;
}

export type BaseUomCode = 'g' | 'ml' | 'pcs';

export type StockLedgerMovementType =
  | 'OPENING_BALANCE'
  | 'GOODS_RECEIPT'
  | 'POS_SALE'
  | 'POS_RETURN_RESTOCK'
  | 'WASTE_APPROVED'
  | 'WASTE_WRITE_OFF'
  | 'STOCK_OPNAME_ADJ'
  | 'TRANSFER_OUT'
  | 'TRANSFER_IN'
  | 'PROMO_GIMMICK_OUT'
  | 'FEFO_ALLOCATION'
  | 'B2B_SALE'
  | 'B2B_ORDER_REJECT_REVERSAL'
  | 'CONSIGNMENT_GR'
  | 'RTV_OUT'
  | 'CONSIGNMENT_RTV_OUT';

export interface StockLedgerEntry {
  id: string;
  timestamp: string;
  storeId: string;
  storeName: string;
  sku: string;
  productName: string;
  batchId?: string;
  lotNumber?: string;
  movementType: StockLedgerMovementType;
  quantityBaseDelta: number;
  baseUom: BaseUomCode;
  quantityDisplayDelta: number;
  displayUnit: string;
  balanceAfterBase: number;
  unitCostIDR: number;
  totalValueIDR: number;
  referenceType: string;
  referenceId: string;
  actorName: string;
  actorRole: string;
  notes?: string;
}

export interface PosRegisterDevice {
  branchId: string;
  storeName: string;
  registerId: string;
  terminalId?: string;
  deviceLabel: string;
  maxOpeningFloatIDR: number;
  isLocked: boolean;
  qrisNmid?: string;
  qrisMerchantName?: string;
  printerPaperWidth?: '58mm' | '80mm';
  scannerMode?: 'USB_HID' | 'CAMERA' | 'BOTH';
  updatedBy?: string;
  updatedAt: string;
}

export interface InventorySubModulesFlags {
  kanbanOperations: boolean;
  fefoRackHeatmap: boolean;
  warehouseRackSetup: boolean;
  repacking: boolean;
  cratesDeposits: boolean;
}

export type InventorySubModuleKey = keyof InventorySubModulesFlags;

export type ActiveModuleFlagKey =
  | 'inventoryFefo'
  | 'wasteShrinkage'
  | 'purchasing'
  | 'posKasir'
  | 'akuntansiCoa'
  | 'crm'
  | 'fleetLogistik'
  | 'iotColdChain';

export interface ActiveModulesFlags {
  inventoryFefo: boolean;
  wasteShrinkage: boolean;
  purchasing: boolean;
  posKasir: boolean;
  akuntansiCoa: boolean;
  crm: boolean;
  fleetLogistik: boolean;
  iotColdChain: boolean; // Default: false
  inventorySubModules?: InventorySubModulesFlags;
}

export type ColdStorageMode = 'manual_log' | 'iot_sensor';

export interface SystemBusinessRules {
  allow_negative_stock: boolean; // Default: false
  pos_blind_close: boolean; // Default: true
}

export type RbacSixRoleKey =
  | 'owner_super_admin'
  | 'finance'
  | 'kepala_cabang'
  | 'purchasing'
  | 'gudang'
  | 'kasir';

export interface RbacSixRoleMatrixRow {
  roleKey: RbacSixRoleKey;
  label: string;
  branchLocked: boolean;
  canViewExecutiveTicker: boolean;
  canSelectAllOutlets: boolean;
  modules: {
    inventoryFefo: boolean;
    wasteShrinkage: boolean;
    purchasing: boolean;
    posKasir: boolean;
    akuntansiCoa: boolean;
    crm: boolean;
    fleetLogistik: boolean;
  };
}

export type RbacDepartmentGroup =
  | 'executive'
  | 'store_pos'
  | 'warehouse_quality'
  | 'procurement'
  | 'finance_tax';

export interface RbacFifteenRoleMatrixRow {
  roleCode: DivisionRoleCode;
  label: string;
  department: RbacDepartmentGroup;
  branchLocked: boolean;
  canViewExecutiveTicker: boolean;
  canSelectAllOutlets: boolean;
  blindOpnameOnly: boolean;
  hideFinancialCost: boolean;
  modules: {
    inventoryFefo: boolean;
    wasteShrinkage: boolean;
    qualityControl: boolean;
    purchasing: boolean;
    posKasir: boolean;
    akuntansiCoa: boolean;
    crm: boolean;
    fleetLogistik: boolean;
  };
  activeModulesCount: number;
}

export type BusinessModePresetId =
  | 'back_office_core'
  | 'b2c_retail'
  | 'b2b_wholesale'
  | 'hybrid_all_in';

export interface BusinessModePreset {
  id: BusinessModePresetId;
  activeModules: Omit<ActiveModulesFlags, 'iotColdChain' | 'inventorySubModules'>;
  inventorySubModules: InventorySubModulesFlags;
  enableB2BAndStorefrontPortal: boolean;
}

export interface SystemSettingsSnapshot {
  language?: 'id' | 'en';
  activeModules: ActiveModulesFlags;
  inventorySubModules?: InventorySubModulesFlags;
  enableB2BAndStorefrontPortal?: boolean;
  businessModePreset?: BusinessModePresetId;
  coldStorageMode: ColdStorageMode;
  businessRules: SystemBusinessRules;
  rbacMatrix: RbacSixRoleMatrixRow[];
  allowWarehouseStockOpname?: boolean;
  coaMapping: CoaMappingConfig;
  weightTolerances: WeightToleranceConfig[];
  updatedAt?: string;
  updatedBy?: string;
}

export interface LandedCostRecord {
  id: string; // e.g. LC-2026-001
  timestamp: string;
  poId?: string;
  billNumber?: string;
  receiptNumber?: string;
  description: string;
  currency: SupportedCurrency;
  exchangeRate: number;
  freightCostIDR: number;
  customsDutyIDR: number;
  handlingCostIDR: number;
  insuranceCostIDR: number;
  informalLaborCostIDR?: number; // Biaya Kuli Bongkar / Retribusi Non-Faktur (Petty Cash)
  totalLandedCostIDR: number;
  allocationMethod: 'EQUAL' | 'BY_QUANTITY' | 'BY_VALUE' | 'BY_WEIGHT';
  allocatedItems: Array<{
    sku: string;
    productName: string;
    quantity: number;
    baseUnitCost: number;
    allocatedCostIDR: number;
    newUnitCost: number;
    totalLineLandedCost: number;
  }>;
  glEntryIds: string[];
  status: 'POSTED' | 'DRAFT';
  createdBy: string;
}

export interface WarehouseBinLocation {
  id: string; // e.g. BIN-SEN-C01
  storeId: string;
  storeName: string;
  zoneId: string;
  rack: string;
  shelf: string;
  binCode: string;
  type: 'COLD_CHUTE' | 'AMBIENT_SHELF' | 'SECURE_CAGE' | 'RECEIVING_DOCK';
  currentSku?: string;
  productName?: string;
  capacityUnits: number;
  occupancyUnits: number;
  status: 'AVAILABLE' | 'OCCUPIED' | 'MAINTENANCE';
}

export interface WarehouseMultiStepRoute {
  id: string;
  name: string;
  routeType: 'DIRECT' | 'TWO_STEP' | 'THREE_STEP';
  description: string;
  active?: boolean;
  steps: Array<{
    stepNumber: number;
    stepName: string;
    locationSource: string;
    locationDestination: string;
    action: string;
  }>;
}

export interface AnalyticDepartment {
  id: string;
  name: string;
  code: string;
  manager: string;
  annualBudgetIDR: number;
  actualCostIDR: number;
  committedCostIDR: number;
  expectedRevenueIDR?: number;
  actualRevenueIDR?: number;
  varianceIDR: number;
  utilizationPercent: number;
  status: 'ON_TRACK' | 'WARNING' | 'OVER_BUDGET';
}

export interface ProductMarginRecord {
  sku: string;
  name: string;
  category: string;
  sellingPrice: number;
  baseCost: number;
  landedCostAbsorption: number;
  totalUnitCost: number;
  grossProfit: number;
  marginPercent: number;
  unitsSoldMonth: number;
  totalGrossProfitMonth: number;
  isLowMarginAlert: boolean;
  qtySold?: number;
  grossRevenue?: number;
  netRevenue?: number;
  revenue?: number;
  actualCogs?: number;
  actualWasteCost?: number;
  netMargin?: number;
  marginPct?: number;
}

export interface EnterpriseQuotationItem {
  sku: string;
  productName: string;
  category: string;
  quantity: number;
  unit: string;
  unitPrice: number;
  unitCost: number;
  lineTotal: number;
  isMandatoryAddon?: boolean;
}

export interface EnterpriseQuotation {
  id: string; // e.g. QUO-2026-001
  quotationNumber: string;
  customerName: string;
  customerCompany?: string;
  customerEmail: string;
  customerPhone: string;
  date: string;
  validUntil: string;
  items: EnterpriseQuotationItem[];
  subtotal: number;
  taxAmount: number;
  total: number;
  currency: SupportedCurrency;
  requiredDepositPercent: number;
  depositAmount: number;
  signatureStatus: 'PENDING' | 'SIGNED';
  signedBy?: string;
  signedAt?: string;
  signatureDataUrl?: string;
  status: 'DRAFT' | 'SENT' | 'CONFIRMED' | 'CONVERTED_TO_ORDER' | 'EXPIRED';
  notes?: string;
  isProForma: boolean;
  convertedOrderId?: string;
}

// =============================================================
// MODULE 14: ENTERPRISE B2B WHOLESALE CUSTOMER PORTAL & ERP
// =============================================================
export type B2BCustomerTier = 'warung_retailer' | 'agen_grosir' | 'horeca';

export interface B2BCustomer {
  id: string; // e.g. "B2B-CUST-001"
  code?: string;
  name: string; // e.g. "Toko Berkah Mandiri"
  companyName: string;
  branchId?: string;
  storeId?: string;
  preferredBranchId?: string;
  tier: B2BCustomerTier;
  tierLabel: string;
  creditLimit: number;
  outstandingAR: number;
  availableCredit: number;
  status: 'ACTIVE' | 'CREDIT_LOCKED' | 'SUSPENDED';
  overdueDaysMax: number;
  overdueInvoicesCount: number;
  lockReason?: string;
  contactPerson: string;
  phone: string;
  email: string;
  address: string;
  npwp?: string;
  nik?: string;
  paymentTermsAllowed: Array<'cash' | 'net7' | 'net14' | 'net30' | 'giro' | 'transfer_proof'>;
}

export type WholesaleUoM = 'pallet' | 'carton' | 'slop' | 'pack' | 'renceng' | 'pcs';

export interface UoMHierarchyLevel {
  uom: WholesaleUoM;
  label: string;
  multiplierToBase: number; // e.g. 1 Carton = 40 Pcs -> 40
  unitPrice: number; // Price in IDR per this UoM
  minBulkQty?: number;
  tierDiscountPercent?: number;
}

export interface WholesaleProduct {
  id: string;
  sku: string;
  name: string;
  category: string;
  categoryLabel: string;
  baseUnit: string; // e.g. "Pcs", "Sachet", "Bungkus", "Kg"
  baseUnitPrice: number;
  image: string;
  fallbackGradient: string;
  description: string;
  currentStockBaseUnits: number;
  isRestrictedForPwp?: boolean; // Cigarettes / Infant Formula excluded from PWP spend
  uomTiers: UoMHierarchyLevel[];
  allowFractional: boolean; // allows 0.5 Renceng or 1.5 Carton
  // Optional B2B Differentiation & Removal Strategy fields
  salesChannel?: 'B2C' | 'B2B' | 'BOTH';
  b2bImageUrl?: string;
  b2cImageUrl?: string;
  wholesalePackagingSpec?: string;
  outerBoxBarcode?: string;
  grossWeightKg?: number;
  palletDimensions?: string;
  removalStrategy?: 'FEFO' | 'FIFO';
  binLocation?: string;
  halalStatus?: HalalStatus;
  bpjphCertNumber?: string;
  bpjphExpiryDate?: string;
  bpomRegNumber?: string;
  wholesaleTiers?: WholesaleVolumeTier[];
}

export interface B2BCartItem {
  id: string;
  product: WholesaleProduct;
  selectedUoM: WholesaleUoM;
  quantity: number; // can be fractional like 1.5
  unitPrice: number;
  baseUnitsCalculated: number; // quantity * multiplierToBase
  lineTotal: number;
  isPwpRedemption?: boolean;
  appliedWholesaleTierLabel?: string;
}

export interface PWPRule {
  id: string;
  title: string;
  description: string;
  minSpendIDR: number; // e.g. 1,000,000
  excludedCategories: string[]; // e.g. ['cigarettes', 'infant_formula']
  redemptionProductSku: string;
  redemptionProductName: string;
  promoPriceIDR: number; // e.g. 10,000
  normalPriceIDR: number; // e.g. 38,000
  maxUnitsPerInvoice: number; // exactly 1 (non-cumulative)
  image?: string;
}

export interface GiroPaymentRecord {
  id: string; // e.g. "GIRO-2026-001"
  orderId: string;
  customerName: string;
  customerId: string;
  giroNumber: string; // e.g. "BG-BCA-9842103"
  issuingBank: string; // e.g. "Bank Central Asia (BCA)"
  amountIDR: number;
  issueDate: string;
  clearingDueDate: string; // Jatuh tempo
  slipPhotoUrl?: string;
  status: 'PENDING_CLEARING' | 'CLEARED' | 'BOUNCED';
  clearedAt?: string;
  bouncedAt?: string;
  bounceReason?: string;
  penaltyFeeIDR?: number;
  journalEntryIds?: string[];
  direction?: 'INCOMING' | 'OUTGOING';
  vendorBillId?: string;
  settlementCoaCode?: string;
}

export interface B2BWholesaleOrder {
  id: string; // e.g. "B2B-2026-0081"
  customerId: string;
  customerName: string;
  companyName: string;
  customerTier: B2BCustomerTier;
  items: B2BCartItem[];
  subtotalIDR: number;
  pwpDiscountIDR: number;
  taxPPN11IDR: number;
  ppnIDR?: number;
  pb1TaxIDR?: number;
  totalAmountIDR: number;
  paymentMethod: 'term_net7' | 'term_net14' | 'term_net30' | 'bilyet_giro' | 'transfer_verification' | 'instant_va';
  paymentStatus: 'AWAITING_APPROVAL' | 'PENDING_VERIFICATION' | 'APPROVED_CREDIT' | 'GIRO_PENDING' | 'PARTIALLY_PAID' | 'SETTLED' | 'BOUNCED';
  paidAmountIDR?: number;
  giroDetails?: {
    giroNumber: string;
    bankName: string;
    clearingDueDate: string;
    nominal: number;
  };
  transferProofUrl?: string;
  approvalRequestId?: string;
  status: 'DRAFT' | 'PENDING_FINANCE' | 'CONFIRMED' | 'PICKING' | 'DISPATCHED' | 'DELIVERED';
  totalBaseUnits: number;
  totalCogsIDR: number;
  orderDate: string;
  duePaymentDate?: string;
  journalEntryIds: string[];
}

// =============================================================
// GROCEMATRIX™ INVENTORY REMOVAL STRATEGY CONFIG
// =============================================================
export type RemovalStrategyType = 'FEFO' | 'FIFO';
export type SalesChannelScope = 'B2C' | 'B2B' | 'BOTH';

export interface RemovalStrategyConfig {
  categoryStrategies: Record<string, RemovalStrategyType>;
  skuOverrides: Record<string, RemovalStrategyType>;
  outletSkuStrategies?: Record<string, Record<string, RemovalStrategyType>>;
  updatedAt: string;
  updatedBy?: string;
}

// =============================================================
// INDONESIAN RETAIL & WHOLESALE REGULATORY COMPLIANCE MODULES
// =============================================================
export type IndonesianTaxCategory =
  | 'BKP_STANDARD'     // Taxable Goods: PPN 11% / 12%
  | 'BKP_DIBEBASKAN'   // VAT-Exempt Strategic Staples (Sembako: beras, daging, telur, sayur, susu)
  | 'NON_BKP_PB1';     // Non-PPN / Regional Restaurant & Deli Tax (PB1 10%)

export interface SkuTaxRule {
  sku: string;
  productName: string;
  category: string;
  taxCategory: IndonesianTaxCategory;
  taxRatePercent: number; // 11 or 12 for BKP_STANDARD, 0 for BKP_DIBEBASKAN, 10 for NON_BKP_PB1
  b2cTaxInclusive: boolean;
  b2bTaxExclusive: boolean;
  updatedAt?: string;
}

export type RmaDisposition = 'RESTOCK_ATP' | 'SCRAP_QUARANTINE';
export type RmaSourceChannel = 'POS' | 'B2C' | 'B2B';
export type RmaRefundMethod = 'CASH' | 'STORE_CREDIT' | 'AR_REDUCTION';

export interface CustomerRmaItem {
  sku: string;
  productName: string;
  category?: string;
  quantity: number;
  unitPriceIDR: number;
  unitCostIDR: number;
  lineTotalIDR: number;
  taxCategory: IndonesianTaxCategory;
  ppnAdjustmentIDR: number;
  disposition: RmaDisposition;
  lotNumber?: string;
  reason: string;
}

export interface CustomerRmaRecord {
  id: string; // RMA-2026-0001
  notaReturNumber: string; // NR-2026-0001 (DJP Nota Retur)
  sourceChannel: RmaSourceChannel;
  sourceReferenceId: string; // Receipt # or Order #
  storeId: string;
  storeName: string;
  customerId?: string;
  customerName: string;
  customerNpwpOrNik?: string;
  items: CustomerRmaItem[];
  subtotalReversedIDR: number;
  ppnReversedIDR: number;
  totalCreditNoteIDR: number;
  refundMethod: RmaRefundMethod;
  status: 'COMPLETED' | 'PENDING_QC';
  glVoucherIds: string[];
  createdAt: string;
  processedBy: string;
  notes?: string;
}

export interface VendorRtvDebitNote {
  id: string; // RTV-2026-0001
  debitNoteNumber: string; // NRP-2026-0001 (Nota Retur Pembelian)
  qcInspectionId?: string;
  sourceGrId?: string;
  poId?: string;
  vendorBillId?: string;
  vendorCreditNoteId?: string;
  supplierId: string;
  supplierName: string;
  supplierNpwp?: string;
  storeId: string;
  storeName: string;
  sku: string;
  productName: string;
  lotNumber: string;
  quantityReturned: number;
  unit: string;
  unitCostIDR: number;
  subtotalReturnedIDR: number;
  ppnMasukanReversedIDR: number;
  totalDebitNoteIDR: number;
  reason: string;
  status: 'ISSUED' | 'OFFSET_TO_AP';
  glVoucherIds: string[];
  createdAt: string;
  createdBy: string;
}

export interface BlindOpnameLine {
  sku: string;
  productName: string;
  category: string;
  unit: string;
  warehouseZoneId: string;
  binLocation: string;
  expectedLotNumber: string;
  countedLotNumber: string;
  countedQty: number | null; // null until counter inputs physical count
  // Strictly omitted (undefined) while status === 'COUNTING' so counter cannot see book stock
  systemQty?: number;
  varianceQty?: number;
  unitCostIDR?: number;
  varianceValueIDR?: number;
  status?: 'MATCHED' | 'SURPLUS' | 'SHORTAGE';
  notes?: string;
}

export interface BlindOpnameSheet {
  id: string; // BLIND-OPN-2026-001
  sheetNumber: string;
  warehouseHub: 'CDC' | 'DARK_STORE' | 'RETAIL_FRONT';
  storeId: string;
  storeName: string;
  zoneFilter: string;
  status: 'COUNTING' | 'PENDING_APPROVAL' | 'APPROVED' | 'REJECTED';
  createdAt: string;
  createdBy: string;
  submittedAt?: string;
  submittedBy?: string;
  approvedAt?: string;
  approvedBy?: string;
  approvalRequestId?: string;
  totalSurplusValueIDR: number;
  totalShortageValueIDR: number;
  netVarianceValueIDR: number;
  glVoucherIds: string[];
  items: BlindOpnameLine[];
}

export interface PosShiftDenominationCount {
  denomination: number; // 100000, 50000, ... 100
  count: number;
  subtotalIDR: number;
}

export interface PosRegisterShiftSession {
  id: string; // SHF-2026-0001
  zReportNumber?: string; // Z-RPT-2026-0001
  storeId: string;
  storeName: string;
  registerId: string;
  shiftName?: string;
  cashierId: string;
  cashierName: string;
  status: 'OPEN' | 'CLOSED';
  openedAt: string;
  closedAt?: string;
  openingFloatIDR: number;
  transactionCount: number;
  expectedCashSalesIDR: number;
  expectedQrisSalesIDR: number;
  expectedEdcSalesIDR: number;
  expectedTotalCashInDrawerIDR: number; // openingFloatIDR + expectedCashSalesIDR - cashRefundsIDR - safeDropsTotalIDR
  cashRefundsIDR: number;
  safeDropsTotalIDR?: number;
  // Blind count submitted at shift close
  denominations?: PosShiftDenominationCount[];
  countedCashIDR?: number;
  countedQrisBatchIDR?: number;
  countedEdcBatchIDR?: number;
  cashVarianceIDR?: number; // countedCashIDR - expectedTotalCashInDrawerIDR (Selisih Kasir)
  qrisVarianceIDR?: number;
  edcVarianceIDR?: number;
  varianceGlVoucherIds?: string[];
  notes?: string;
}

export interface CoretaxExportRow {
  rowId: string;
  documentType: 'FAKTUR_KELUARAN_B2B' | 'DIGUNGGUNG_B2C_POS' | 'NOTA_RETUR_PENJUALAN' | 'NOTA_RETUR_PEMBELIAN';
  kodeTransaksi: string; // e.g. '01', '04', '08'
  documentNumber: string;
  documentDate: string;
  counterpartyName: string;
  npwpOrNik: string;
  isNpwpValid: boolean;
  taxClassification: IndonesianTaxCategory;
  dppIDR: number; // Dasar Pengenaan Pajak
  ppnIDR: number;
  pb1IDR: number;
  totalIDR: number;
  referenceId: string;
}

export type EnterpriseNotificationCategory =
  | 'PERISHABLES'
  | 'INVENTORY'
  | 'QUALITY_CONTROL'
  | 'PROCUREMENT_FINANCE'
  | 'B2B_FINANCE'
  | 'FULFILLMENT'
  | 'LOGISTICS'
  | 'POS_OPERATIONS';

export type EnterpriseNotificationSeverity =
  | 'CRITICAL'
  | 'WARNING'
  | 'ACTION_REQUIRED'
  | 'INFO';

export interface EnterpriseNotification {
  id: string;
  dedupeKey: string;
  category: EnterpriseNotificationCategory;
  severity: EnterpriseNotificationSeverity;
  title: string;
  message: string;
  metadataLabel?: string;
  targetTab: string;
  targetSubTab?: string;
  isRead: boolean;
  createdAt: string;
  updatedAt: string;
}
export interface BranchMonitorHubSummary {
  storeId: string;
  branchCode: string;
  storeName: string;
  city: string;
  district: string;
  hubType: 'Retail Flagship' | 'Dark Store' | 'Central CDC' | 'Express Mart';
  outletType?: OutletType;
  address?: string;
  phone?: string;
  receiptHeaderNote?: string;
  targetDailyOmzetIDR?: number;
  isActive?: boolean;
  openTime?: string;
  closeTime?: string;
  timezone?: 'WIB' | 'WITA' | 'WIT';
  status: 'Open' | 'Active' | 'Emergency Closed' | 'Holiday Mode' | 'Inactive';
  isEmergencyClosed: boolean;
  orderCount: number;
  liveOmzetIDR: number;
  posOmzetIDR: number;
  b2cOmzetIDR: number;
  b2bOmzetIDR: number;
  stockValuationIDR: number;
  totalStockUnits: number;
  incomingPoCount: number;
  inTransitTransferCount: number;
  parentCompanyId?: string;
  parentCompanyName?: string;
  branchPartnerName?: string;
}

export interface BranchMonitorIncomingPO {
  poId: string;
  supplierName: string;
  destinationBranchId: string;
  destinationBranchName: string;
  expectedItemsCount: number;
  expectedUnitsQty: number;
  remainingBackorderQty: number;
  incomingValueIDR: number;
  status: 'Pending' | 'Approved' | 'Partially Received' | 'Completed';
  expectedDeliveryDate: string;
  itemsSummary: string;
}

export interface BranchMonitorInTransitTransfer {
  transferId: string;
  sku: string;
  productName: string;
  originBranchId: string;
  originBranchName: string;
  destinationBranchId: string;
  destinationBranchName: string;
  quantity: number;
  unitCostIDR: number;
  totalTransferValueIDR: number;
  waybillNumber?: string;
  timestamp: string;
  status: 'in_transit' | 'completed';
}

export interface BranchMonitorResponse {
  generatedAt: string;
  quota?: {
    activeOutlets: number;
    maxAllowedOutlets: number;
    remainingSlots: number;
  };
  totals: {
    totalBranches: number;
    openBranches: number;
    totalLiveOmzetIDR: number;
    totalOrders: number;
    totalStockValuationIDR: number;
    openPoCount: number;
    inTransitCount: number;
  };
  branches: BranchMonitorHubSummary[];
  openPurchaseOrders: BranchMonitorIncomingPO[];
  inTransitTransfers: BranchMonitorInTransitTransfer[];
}

export interface OperatorBranchAssignment {
  userId: string;
  userName: string;
  userRole: UserRole;
  storeId: string;
  storeName: string;
  isBranchScoped: boolean;
  isActive?: boolean;
  loginPin?: string;
  hasCustomPin?: boolean;
  updatedAt?: string;
  updatedBy?: string;
}

export interface ConfirmArrivalResponse {
  success: boolean;
  message: string;
  type: 'TRANSFER' | 'PO';
  id: string;
}

// =============================================================
// ADDITIVE COMMUNICATION DISPATCH GATEWAY (SMTP & WHATSAPP)
// =============================================================
export type CommunicationDocType =
  | 'QUOTATION'
  | 'PR'
  | 'PO'
  | 'GR'
  | 'QC_REPORT'
  | 'POS_RECEIPT'
  | 'B2B_INVOICE'
  | 'SURAT_JALAN'
  | 'RECALL_ALERT'
  | 'CRM_CAMPAIGN'
  | 'KASBON_BILLING'
  | 'SUBSTITUTION_NOTICE'
  | 'CLAIM_VOUCHER'
  | 'STANDING_ORDER';

export type SmtpProviderPreset =
  | 'custom'
  | 'google_workspace'
  | 'amazon_ses'
  | 'sendgrid_mailgun'
  | 'microsoft_365';

export type SmtpEncryptionMode = 'STARTTLS' | 'SSL_TLS' | 'NONE';

export type WhatsAppProviderType = 'meta_cloud' | 'indonesian_gateway';

export interface CommunicationGatewayConfig {
  smtp: {
    providerPreset: SmtpProviderPreset;
    host: string;
    port: number;
    encryption: SmtpEncryptionMode;
    username: string;
    password: string;
    senderName: string;
    senderEmail: string;
    ccAuditEmail?: string;
    enableLiveSmtp: boolean;
  };
  whatsapp: {
    providerType: WhatsAppProviderType;
    metaPhoneNumberId: string;
    metaWabaId: string;
    metaAccessToken: string;
    gatewayApiUrl: string;
    gatewayApiKey: string;
    gatewaySenderNumber: string;
    enableDirectWaApi: boolean;
    fallbackWaWebInSandbox: boolean;
    vendorMessageTemplate: string;
    customerMessageTemplate: string;
  };
  updatedAt: string;
  updatedBy?: string;
}

export interface CommunicationDispatchLog {
  id: string;
  timestamp: string;
  channel: 'email' | 'whatsapp';
  docType: CommunicationDocType | 'TEST_EMAIL' | 'TEST_WHATSAPP';
  docId: string;
  docNumber: string;
  recipientName: string;
  recipientAddress: string;
  mode: 'LIVE' | 'SANDBOX';
  status: 'SENT' | 'FAILED';
  subjectOrPreview?: string;
  waMeUrl?: string;
  errorMessage?: string;
  sentBy?: string;
}

export interface SendDocumentDispatchPayload {
  channel: 'email' | 'whatsapp' | 'both';
  docType: CommunicationDocType;
  docId: string;
  recipientName: string;
  recipientEmail?: string;
  recipientPhone?: string;
  customNote?: string;
}

export interface SendDocumentDispatchResponse {
  success: boolean;
  message: string;
  waMeUrl?: string;
  logs: CommunicationDispatchLog[];
}

// =============================================================
// ADDITIVE WAREHOUSE RACK/BIN TOPOLOGY, BULK CSV IMPORT & RACK BLIND OPNAME
// =============================================================
export type WarehouseRackStorageZone =
  | 'Ambient Dry'
  | 'Chilled Walk-In (2°C–4°C)'
  | 'Deep Freeze (-20°C)'
  | 'Quarantine Hold Cage';

export type RackRotationPolicy = 'STRICT_FEFO' | 'STRICT_FIFO';

export interface WarehouseRackConfig {
  id: string;
  rackBinCode: string;
  storeId: string;
  storeName: string;
  storageZone: WarehouseRackStorageZone;
  rotationPolicy: RackRotationPolicy;
  maxCapacity: number;
  currentOccupancy: number;
  assignedSkus: string[];
  rackHalalZone?: RackHalalZone;
  notes?: string;
  updatedAt: string;
  updatedBy?: string;
}

export interface SkuCsvImportRow {
  sku: string;
  product_name: string;
  category: string;
  uom: string;
  unit_cost_idr: number;
  selling_price_idr: number;
  tax_category: IndonesianTaxCategory;
  rotation_strategy: RemovalStrategyType;
  outlet_code: string;
  rack_bin_code: string;
  batch_lot_no: string;
  expiry_date: string;
  initial_qty: number;
  is_consignment?: boolean;
  consignment_supplier_id?: string;
  consignment_supplier?: string;
  consignment_commission_pct?: number;
}

export interface SkuCsvImportPayload {
  rows: SkuCsvImportRow[];
  postOpeningBalanceGl?: boolean;
}

export interface SkuCsvImportResult {
  success: boolean;
  importedCount: number;
  createdSkusCount: number;
  updatedSkusCount: number;
  createdRacksCount: number;
  totalImportedQty: number;
  totalOpeningValuationIDR: number;
  glVoucherIds: string[];
  message: string;
}

export interface RackStocktakeLineInput {
  batchId: string;
  sku: string;
  lotNumber: string;
  rackBinCode: string;
  physicalCount: number;
  notes?: string;
}

export interface RackStocktakeLineResult {
  batchId: string;
  sku: string;
  productName: string;
  lotNumber: string;
  rackBinCode: string;
  systemOnHand: number;
  physicalCount: number;
  varianceQty: number;
  unitCostIDR: number;
  varianceValueIDR: number;
  status: 'MATCHED' | 'SURPLUS' | 'SHORTAGE' | 'QUARANTINE_LOCKED';
}

export interface RackStocktakeCommitPayload {
  storeId: string;
  storageZone?: string;
  rackBinCode?: string;
  counts: RackStocktakeLineInput[];
  tolerancePercent?: number;
  toleranceValueIDR?: number;
  supervisorAuthorized?: boolean;
  notes?: string;
}

export interface RackStocktakePendingSubmission {
  id: string;
  sheetNumber: string;
  storeId: string;
  storeName: string;
  storageZone: string;
  rackBinCode: string;
  submittedBy: string;
  submittedAt: string;
  status: 'COMMITTED' | 'PENDING_APPROVAL' | 'APPROVED' | 'REJECTED';
  approvalRequestId?: string;
  totalSurplusValueIDR: number;
  totalShortageValueIDR: number;
  netVarianceValueIDR: number;
  glVoucherIds: string[];
  lines: RackStocktakeLineResult[];
  notes?: string;
}

export interface RackStocktakeCommitResponse {
  success: boolean;
  status: 'COMMITTED' | 'PENDING_APPROVAL';
  routedToApproval: boolean;
  stockMutated: boolean;
  approvalRequestId?: string;
  submission: RackStocktakePendingSubmission;
  glVoucherIds: string[];
  message: string;
}

// =============================================================
// ADDITIVE MODULES: PUTAWAY, CROSS-DOCK, REPACK/BUNDLE,
// BATCH RECALL, CONSIGNMENT TITIP JUAL & POS SAFE DROP
// =============================================================
export interface PutawayCandidateRack {
  rackBinCode: string;
  storeId: string;
  storageZone: WarehouseRackStorageZone;
  rotationPolicy: RackRotationPolicy;
  maxCapacity: number;
  currentOccupancy: number;
  remainingCapacity: number;
  score: number;
  reason: string;
  hasSameSkuDifferentLot: boolean;
  hasSameLot: boolean;
  rackHalalZone?: RackHalalZone;
}

export interface PutawaySuggestionResponse {
  sku: string;
  storeId: string;
  lotNumber?: string;
  requiredStorageZone: WarehouseRackStorageZone;
  recommendedRack: PutawayCandidateRack | null;
  alternatives: PutawayCandidateRack[];
  reason: string;
  skuHalalStatus?: HalalStatus;
  bpjphCertNumber?: string;
  bpjphExpiryDate?: string;
  bpomRegNumber?: string;
  bpjphExpiringSoon?: boolean;
  bpjphDaysUntilExpiry?: number;
  segregationAlert?: string;
}

export interface CrossDockAllocationInput {
  targetStoreId: string;
  targetStoreName?: string;
  qty: number;
}

export interface CrossDockRequest {
  poId: string;
  deliveryNoteNumber?: string;
  receivedBy?: string;
  driverName?: string;
  vehiclePlateNumber?: string;
  receiverNotes?: string;
  items: Array<{
    sku: string;
    batchNumber?: string;
    expiryDate?: string;
    tempCheckCelsius?: number;
    allocations: CrossDockAllocationInput[];
  }>;
}

export interface CrossDockResponse {
  success: boolean;
  goodsReceipt: GoodsReceiptRecord;
  transfers: any[];
  suratJalans: any[];
  glVoucherIds: string[];
  message: string;
}

export interface RepackBundleRequest {
  mode: 'REPACK' | 'BUNDLE';
  storeId: string;
  // REPACK fields
  sourceSku?: string;
  sourceBatchId?: string;
  sourceQty?: number;
  targetSku?: string;
  targetName?: string;
  targetUnit?: string;
  targetQtyProduced?: number;
  targetSellingPriceIDR?: number;
  targetRackBinCode?: string;
  packagingFeeIDR?: number;
  // BUNDLE fields
  bundleSku?: string;
  bundleName?: string;
  bundleCategory?: string;
  bundleUnit?: string;
  bundleQty?: number;
  bundleSellingPriceIDR?: number;
  bundleRackBinCode?: string;
  components?: Array<{
    sku: string;
    qtyPerBundle: number;
  }>;
  notes?: string;
}

export interface RepackBundleResponse {
  success: boolean;
  mode: 'REPACK' | 'BUNDLE';
  producedSku: string;
  producedBatch: InventoryBatch;
  totalSourceCogsIDR: number;
  unitCostIDR: number;
  glVoucherIds: string[];
  message: string;
}

export interface ComplianceRecallTraceResponse {
  lotNumber: string;
  sku: string;
  productName: string;
  isQuarantined: boolean;
  recalledAt?: string;
  recalledBy?: string;
  origin: {
    poNumbers: string[];
    supplierNames: string[];
    goodsReceipts: Array<{
      id: string;
      poId: string;
      receivedAt: string;
      storeName: string;
      deliveryNoteNumber: string;
      qtyReceived: number;
    }>;
    qcInspections: Array<{
      id: string;
      timestamp: string;
      disposition: string;
      actionTaken: string;
      inspectorName: string;
      temperatureCelsius: number;
    }>;
  };
  currentHoldings: Array<{
    batchId: string;
    sku: string;
    productName: string;
    storeId: string;
    storeName: string;
    rackBinCode: string;
    currentStock: number;
    status: string;
    expiryDate: string;
    unitCost: number;
  }>;
  totalRemainingUnits: number;
  downstreamImpact: {
    b2bOrders: Array<{
      orderId: string;
      companyName: string;
      customerName: string;
      orderDate: string;
      qty: number;
      status: string;
    }>;
    posReceipts: Array<{
      receiptNumber: string;
      timestamp: string;
      storeName: string;
      cashierName: string;
      qty: number;
      totalIDR: number;
    }>;
    b2cOrders: Array<{
      orderId: string;
      customerName: string;
      customerEmail: string;
      createdAt: string;
      qty: number;
      status: string;
    }>;
    transfers: Array<{
      transferId: string;
      suratJalanNumber?: string;
      fromStoreName: string;
      toStoreName: string;
      qty: number;
      status: string;
      requestedAt: string;
    }>;
  };
}

export interface ConsignmentLedgerEntry {
  id: string;
  timestamp: string;
  storeId: string;
  storeName: string;
  channel: 'POS' | 'B2B';
  referenceId: string; // receiptNumber or B2B orderId
  sku: string;
  productName: string;
  consignmentSupplierId?: string;
  supplierName: string;
  lotNumber?: string;
  quantitySold: number;
  sellingPriceIDR: number;
  grossSalesIDR: number;
  commissionPercent: number;
  storeMarginIDR: number;
  payableToVendorIDR: number;
  status: 'UNSETTLED' | 'SETTLED';
  vendorBillId?: string;
  settledAt?: string;
  glVoucherIds: string[];
}

export interface SafeDropRecord {
  id: string;
  slipNumber: string;
  timestamp: string;
  storeId: string;
  storeName: string;
  shiftId: string;
  registerId: string;
  cashierId: string;
  cashierName: string;
  supervisorName?: string;
  amountIDR: number;
  drawerBalanceBeforeIDR: number;
  drawerBalanceAfterIDR: number;
  sealBagNumber?: string;
  notes?: string;
  glVoucherIds: string[];
}

// =============================================================
// STANDALONE CRM, LOYALTY & B2B CUSTOMER 360 MODULE
// =============================================================
export type CrmAccountType = 'B2C_MEMBER' | 'B2B_ACCOUNT';
export type CrmLoyaltyTier = 'SILVER' | 'GOLD' | 'PLATINUM';
export type CrmRfmSegment = 'VIP_CHAMPION' | 'LOYAL_REGULAR' | 'NEW_SIGNUP' | 'AT_RISK_CHURN';
export type CrmDealStage =
  | 'NEW_LEAD'
  | 'COLD_CHAIN_TRIAL'
  | 'QUOTATION_SENT'
  | 'NEGOTIATION'
  | 'WON'
  | 'LOST';

export interface CrmPointsLedgerEntry {
  id: string;
  timestamp: string;
  type: 'EARN' | 'REDEEM' | 'BONUS';
  pointsDelta: number;
  balanceAfter: number;
  referenceId: string;
  channel: 'POS' | 'B2B' | 'CAMPAIGN';
  note: string;
}

export interface CrmAccount {
  id: string;
  accountType: CrmAccountType;
  name: string;
  companyName?: string;
  linkedB2bCustomerId?: string;
  storeId: string;
  storeName: string;
  phone: string;
  email: string;
  npwp?: string;
  tier: CrmLoyaltyTier;
  pointsBalance: number;
  lifetimeSpendIDR: number;
  orderCount: number;
  lastOrderAt?: string;
  avgOrderCadenceDays: number;
  contractDiscountPct: number;
  creditLimitIDR: number;
  paymentTerms: 'CASH' | 'NET_7' | 'NET_14' | 'NET_30';
  preferredCategories: string[];
  topRecurringSkus: Array<{
    sku: string;
    name: string;
    unit: string;
    avgQty: number;
    unitPriceIDR: number;
  }>;
  rfmSegment: CrmRfmSegment;
  pointsLedger: CrmPointsLedgerEntry[];
  notes?: string;
  createdAt: string;
  updatedAt: string;
}

export interface CrmDeal {
  id: string;
  title: string;
  crmAccountId: string;
  companyName: string;
  contactName: string;
  contactPhone: string;
  contactEmail: string;
  storeId: string;
  storeName: string;
  stage: CrmDealStage;
  estimatedMonthlyValueIDR: number;
  probabilityPct: number;
  nextActivity: string;
  nextActivityDate: string;
  linkedQuotationId?: string;
  ownerName: string;
  suggestedItems?: Array<{
    sku: string;
    productName: string;
    category: string;
    quantity: number;
    unit: string;
    unitPrice: number;
  }>;
  notes?: string;
  createdAt: string;
  updatedAt: string;
}

export interface CrmActivity {
  id: string;
  crmAccountId?: string;
  dealId?: string;
  type: 'CALL' | 'TASTING' | 'COLD_CHAIN_DEMO' | 'FOLLOW_UP' | 'CAMPAIGN';
  subject: string;
  outcome: string;
  performedBy: string;
  timestamp: string;
}

export interface CrmPredictiveRestockAlert {
  crmAccountId: string;
  accountName: string;
  accountType: CrmAccountType;
  companyName?: string;
  phone: string;
  email: string;
  storeId: string;
  storeName: string;
  avgCadenceDays: number;
  daysSinceLastOrder: number;
  overdueDays: number;
  urgency: 'OVERDUE' | 'DUE_TODAY' | 'UPCOMING';
  topSkus: Array<{
    sku: string;
    name: string;
    unit: string;
    suggestedQty: number;
    unitPriceIDR: number;
  }>;
  suggestedOfferMessage: string;
}

export interface CrmSegmentBreakdown {
  segment: CrmRfmSegment;
  label: string;
  description: string;
  count: number;
  totalLifetimeSpendIDR: number;
  avgOrderValueIDR: number;
}

export interface CrmOverviewResponse {
  kpis: {
    totalActiveMembers: number;
    b2cMembersCount: number;
    b2bAccountsCount: number;
    b2bPipelineValueIDR: number;
    weightedPipelineValueIDR: number;
    atRiskChurnCount: number;
    loyaltyPointsLiabilityCount: number;
    loyaltyPointsLiabilityIDR: number;
  };
  accounts: CrmAccount[];
  deals: CrmDeal[];
  activities: CrmActivity[];
  segmentBreakdown: CrmSegmentBreakdown[];
  predictiveRestocks: CrmPredictiveRestockAlert[];
}

// =============================================================
// SUPPLIER RELATIONSHIP MANAGEMENT (SRM) & AUDIT TRAIL EXPLORER
// =============================================================
export type VendorSrmGrade = 'A' | 'B' | 'C';

export interface VendorScorecardRecord {
  supplierName: string;
  totalPOs: number;
  completedGRs: number;
  onTimeGRs: number;
  inspectedLots: number;
  totalInspectedQty: number;
  passedInspectedQty: number;
  rtvCount: number;
  totalBills: number;
  matchedBills: number;
  totalSpendIDR: number;
  onTimeDeliveryRate: number | null; // Weight 35%
  qcPassRate: number | null; // Weight 40%
  billingAccuracyRate: number | null; // Weight 25%
  compositeScore: number; // 0 - 100
  grade: VendorSrmGrade;
  gradeLabel: 'GRADE A • PREFERRED PARTNER' | 'GRADE B • STANDARD VENDOR' | 'GRADE C • PROBATION / REVIEW';
  advisoryNote: string;
  availableMetricsCount: number;
}

export interface VendorScorecardResponse {
  generatedAt: string;
  scorecards: VendorScorecardRecord[];
  summary: {
    totalVendors: number;
    gradeACount: number;
    gradeBCount: number;
    gradeCCount: number;
    avgCompositeScore: number;
    avgOtdRate: number | null;
    avgQcPassRate: number | null;
    avgBillingAccuracyRate: number | null;
  };
}

export type AuditTrailModuleType =
  | 'FINANCE'
  | 'INVENTORY'
  | 'POS'
  | 'PROCUREMENT'
  | 'QUALITY'
  | 'SECURITY';

export interface AuditTrailLogEntry {
  id: string;
  timestamp: string;
  actorName: string;
  actorRole: string;
  branchScope: string;
  module: AuditTrailModuleType;
  action: string;
  referenceId: string;
  summary: string;
  clientIp?: string;
  before?: unknown;
  after?: unknown;
  metadata?: Record<string, unknown>;
  requestId?: string;
}

export interface OperatorKpiSummary {
  cashiers: {
    totalReceiptsProcessed: number;
    totalNetSalesIDR: number;
    avgBasketSizeIDR: number;
    shiftsClosedCount: number;
    zeroVarianceShiftsCount: number;
    shiftVarianceAccuracyPct: number;
    totalCashVarianceIDR: number;
    safeDropsCount: number;
    safeDropsTotalIDR: number;
  };
  warehouseQc: {
    totalGoodsReceiptsProcessed: number;
    totalQcInspectionsProcessed: number;
    qcPassRatePct: number;
    stocktakeCountAccuracyPct: number;
    stocktakeSessionsCount: number;
    crossDockDispatchesCount: number;
    totalTransfersCount: number;
  };
  procurementFinance: {
    totalPOsIssued: number;
    totalVendorBillsCount: number;
    threeWayMatchAutoApprovalRatePct: number;
    approvalMatrixTurnaroundCount: number;
    approvalMatrixPendingCount: number;
  };
}

export interface AuditTrailOverviewResponse {
  generatedAt: string;
  logs: AuditTrailLogEntry[];
  totalLogs: number;
  operatorKpis: OperatorKpiSummary;
}

// =============================================================
// SMART DEMAND FORECASTING & PROMOTIONAL VOUCHER RULES ENGINE
// =============================================================
export type DemandForecastHorizon = 7 | 14 | 30;
export type DemandSeasonalityProfile = 'NORMAL' | 'WEEKEND_PEAK' | 'FESTIVE_SURGE';
export type DemandForecastUrgency = 'STOCKOUT_IMMINENT' | 'REORDER_SOON' | 'HEALTHY';

export interface DemandForecastItem {
  sku: string;
  productName: string;
  category: string;
  storeId: string;
  storeName: string;
  availableStock: number;
  incomingStock: number;
  baseDailySales: number;
  adjustedDailySales: number;
  seasonalityMultiplier: number;
  horizonDemandUnits: number;
  leadTimeDays: number;
  safetyStockDays: number;
  daysOfSupply: number;
  projectedStockoutDate: string | null;
  recommendedReorderQty: number;
  estimatedUnitCostIDR: number;
  estimatedOrderValueIDR: number;
  urgencyStatus: DemandForecastUrgency;
  urgencyLabel: string;
  recommendedSupplierName: string;
  recommendedSupplierSrmGrade: 'A' | 'B' | 'C';
  recommendedSupplierSrmScore: number;
  isGradeARecommended: boolean;
}

export interface DemandForecastResponse {
  generatedAt: string;
  storeId: string;
  storeName: string;
  horizonDays: DemandForecastHorizon;
  seasonalityProfile: DemandSeasonalityProfile;
  seasonalityMultiplier: number;
  items: DemandForecastItem[];
  summary: {
    totalSkus: number;
    stockoutImminentCount: number;
    reorderSoonCount: number;
    healthyCount: number;
    totalRecommendedOrderValueIDR: number;
  };
}

export interface PosValidatePromoResponse {
  valid: boolean;
  promoCode: string;
  message: string;
  totalPromoDiscountIDR: number;
  autoPromoDiscountIDR: number;
  voucherDiscountIDR: number;
  appliedPromos: AppliedPromotionSummary[];
  lineDiscounts: Record<string, number>;
  happyHourActive: boolean;
  freeGimmickItems?: Array<{
    sku: string;
    name: string;
    quantity: number;
    ruleCode: string;
    ruleName: string;
  }>;
}

// =============================================================
// INDONESIA ENTERPRISE PACK: KANVAS VAN-SELLING, KASBON & PPH 22/23
// =============================================================
export interface KanvasRouteRecord {
  id: string;
  salesmanName: string;
  vehiclePlate: string;
  routeArea: string;
  outletCount: number;
  dailyTargetIDR: number;
  collectedKasbonIDR: number;
  status: 'ON_ROUTE' | 'COMPLETED' | 'SETTLED';
  updatedAt: string;
}

export type KasbonAgingStatus = 'LANCAR' | 'JATUH_TEMPO' | 'MENUNGGAK_7_HARI' | 'LUNAS';

export interface WarungKasbonAccount {
  id: string;
  warungName: string;
  ownerName: string;
  phone: string;
  salesmanName: string;
  routeArea: string;
  creditLimitIDR: number;
  outstandingBalanceIDR: number;
  dueDate: string;
  agingStatus: KasbonAgingStatus;
  lastPaymentAt?: string;
  lastReminderSentAt?: string;
}

export interface KanvasLedgerResponse {
  routes: KanvasRouteRecord[];
  kasbonAccounts: WarungKasbonAccount[];
  summary: {
    totalRoutes: number;
    activeRoutes: number;
    totalOutstandingKasbonIDR: number;
    overdueKasbonCount: number;
    totalCollectedTodayIDR: number;
  };
}

export type PphWithholdingType = 'PPH_22' | 'PPH_23';

export interface PphWithholdingRecord {
  id: string;
  timestamp: string;
  storeId?: string;
  pphType: PphWithholdingType;
  ratePercent: number;
  counterpartyName: string;
  counterpartyNpwp: string;
  invoiceRef: string;
  grossDppIDR: number;
  withheldAmountIDR: number;
  glEntryIds: string[];
  notes?: string;
  recordedBy: string;
}

// =============================================================
// INDONESIAN GROCERY INVENTORY, PURCHASING & ACCOUNTING PRECISION PACK
// =============================================================
export type ReturnableContainerType =
  | 'KRAT_PLASTIK_BUAH'
  | 'GALON_AIR_19L'
  | 'TABUNG_GAS_LPG_12KG'
  | 'PALLET_KAYU_B2B';

export type ReturnableDirection = 'OUT_TO_CUSTOMER' | 'IN_FROM_SUPPLIER';
export type ReturnableStatus = 'OPEN' | 'PARTIAL_RETURNED' | 'RETURNED';

export interface ReturnableContainerRecord {
  id: string;
  createdAt: string;
  updatedAt: string;
  storeId: string;
  storeName: string;
  containerType: ReturnableContainerType | string;
  containerLabel: string;
  direction: ReturnableDirection;
  counterpartyName: string;
  referenceDoc?: string;
  settlementAccountCode?: '1010' | '1020' | '1200';
  qtyIssued: number;
  qtyReturned: number;
  qtyOutstanding: number;
  depositPerUnitIDR: number;
  totalDepositIDR: number;
  depositHeldIDR: number;
  status: ReturnableStatus;
  glEntryIds: string[];
  notes?: string;
}

export type SupplierDebitNoteCategory = 'RAFAKSI_HARGA' | 'GONDOLA_REBATE' | 'RETUR_BARANG';

export interface SupplierDebitNote {
  id: string;
  createdAt: string;
  storeId: string;
  storeName: string;
  supplierName: string;
  category: SupplierDebitNoteCategory;
  sku?: string;
  productName?: string;
  vendorBillId?: string;
  amountIDR: number;
  description: string;
  issuedBy: string;
  glEntryIds: string[];
}

export interface SettlementBatchRecord {
  id: string;
  timestamp: string;
  storeId: string;
  storeName: string;
  channel: 'QRIS' | 'EDC';
  grossAmountIDR: number;
  mdrPercent: number;
  mdrFeeIDR: number;
  netSettledIDR: number;
  sourceAccountCode: string;
  destinationAccountCode: string;
  receiptCount: number;
  receiptIds: string[];
  reconciledBy: string;
  glEntryIds: string[];
  notes?: string;
}

export interface UnsettledTenderItem {
  id: string;
  timestamp: string;
  storeId: string;
  storeName: string;
  channel: 'QRIS' | 'EDC';
  paymentMethod: string;
  amountIDR: number;
  customerOrRef: string;
}

export interface SettlementReconcileResponse {
  qrisReceivableCoaBalanceIDR: number;
  edcClearingPendingIDR: number;
  defaultQrisMdrPercent: number;
  defaultEdcMdrPercent: number;
  unsettledQrisItems: UnsettledTenderItem[];
  unsettledEdcItems: UnsettledTenderItem[];
  batches: SettlementBatchRecord[];
}

export interface LastPurchasePriceResponse {
  found: boolean;
  sku: string;
  supplierName: string;
  matchedSameSupplier: boolean;
  lastUnitCostIDR: number | null;
  lastOrderDate: string | null;
  lastPoId: string | null;
  lastVendorName: string | null;
  currentCatalogCostIDR: number;
  priceVariancePercent: number | null;
  historicalCount: number;
}

export interface BankMutationRowInput {
  date: string;
  description: string;
  amountIDR: number;
  type?: 'CR' | 'DB';
  referenceCode?: string;
}

export interface BankMutationMatchItem {
  rowNumber: number;
  mutationDate: string;
  description: string;
  amountIDR: number;
  bankFormat: 'BCA' | 'MANDIRI' | 'GENERIC';
  status: 'MATCHED_AND_SETTLED' | 'MATCHED_PREVIEW' | 'UNMATCHED' | 'IGNORED_DEBIT';
  matchedOrderId?: string;
  matchedCustomerName?: string;
  matchedCustomerId?: string;
  previousPaymentStatus?: string;
  glEntryIds?: string[];
  reason?: string;
}

export interface BankMutationCsvReconcileResponse {
  success: boolean;
  previewOnly: boolean;
  bankAccountCode: string;
  parsedRowsCount: number;
  creditMutationsCount: number;
  matchedCount: number;
  settledCount: number;
  totalMatchedIDR: number;
  unmatchedCount: number;
  matches: BankMutationMatchItem[];
  message: string;
}

export interface ExecutiveFinancialHealthSummary {
  generatedAt: string;
  storeId: string;
  storeName: string;
  cashAndBank: {
    totalLiquidCashIDR: number;
    vaultAndRegistersIDR: number;
    posDrawerIDR: number;
    storeBankVaultIDR: number;
    bankBcaClearingIDR: number;
    qrisReceivablePendingIDR: number;
  };
  receivablesAging: {
    totalOutstandingArIDR: number;
    coaArBalanceIDR: number;
    pendingGiroReceivableIDR: number;
    current0To30IDR: number;
    days31To60IDR: number;
    over60DaysIDR: number;
    lockedCustomersCount: number;
    unpaidB2bOrdersCount: number;
  };
  upcomingPayables: {
    totalOpenApIDR: number;
    coaApBalanceIDR: number;
    overduePayablesIDR: number;
    dueWithin7DaysIDR: number;
    dueWithin30DaysIDR: number;
    outgoingGiroPayableIDR: number;
    consignmentPayableIDR: number;
    openVendorBillsCount: number;
  };
}

// =============================================================
// INDONESIAN GROCERY CUSTOMER-CENTRIC BLIND SPOT PACK TYPES
// =============================================================
export type StandingOrderType = 'WEEKLY_SUBSCRIPTION' | 'SEASONAL_PREORDER';
export type StandingOrderStatus = 'ACTIVE' | 'PAUSED' | 'DUE' | 'CONVERTED' | 'CANCELLED';

export interface StandingOrderItem {
  sku: string;
  productName: string;
  quantity: number;
  unitPriceIDR: number;
}

export interface StandingOrderRecord {
  id: string;
  createdAt: string;
  updatedAt: string;
  type: StandingOrderType;
  title: string;
  crmAccountId?: string;
  customerName: string;
  customerPhone: string;
  customerEmail: string;
  deliveryAddress: string;
  storeId: string;
  storeName: string;
  scheduleDays: string[];
  targetFulfillmentDate?: string;
  items: StandingOrderItem[];
  estimatedTotalIDR: number;
  downPaymentIDR: number;
  dpPaid: boolean;
  dpMethod?: 'CASH' | 'BANK_QRIS';
  dpGlEntryIds: string[];
  status: StandingOrderStatus;
  lastTriggeredAt?: string;
  lastFulfillmentOrderId?: string;
  triggerCount: number;
  notes?: string;
}

export type CustomerClaimIssueCategory =
  | 'DAMAGED_IN_TRANSIT'
  | 'SPOILED_NEAR_EXPIRY'
  | 'MISSING_ITEM'
  | 'QUALITY_MISMATCH';

export interface CustomerClaimRecord {
  id: string;
  createdAt: string;
  referenceId: string;
  crmAccountId?: string;
  customerName: string;
  customerPhone: string;
  customerEmail?: string;
  storeId: string;
  storeName: string;
  sku?: string;
  productName?: string;
  issueCategory: CustomerClaimIssueCategory;
  compensationAmountIDR: number;
  voucherCode: string;
  voucherRuleId: string;
  dispatchChannel: 'whatsapp' | 'email' | 'both';
  waMeUrl?: string;
  notes?: string;
  recordedBy: string;
}

export interface StorefrontProductTrustMeta {
  sku: string;
  productId?: string;
  halalStatus?: 'HALAL_CERTIFIED' | 'NON_HALAL' | 'FRESH_UNPROCESSED';
  bpjphCertNumber?: string;
  nearestBatchDaysUntilExpiry: number | null;
  hasFreshnessGuarantee: boolean;
  activeMarkdownPercent: number;
  basePriceIDR: number;
  discountedPriceIDR?: number;
}

export type FraudEventType =
  | 'CART_LINE_VOID'
  | 'HIGH_VALUE_EXCHANGE'
  | 'CASH_PAID_OUT'
  | 'MARGIN_OVERRIDE_APPROVED';

export interface FraudTelemetryEvent {
  id: string;
  timestamp: string;
  eventType: FraudEventType;
  storeId: string;
  shiftId?: string;
  operatorId: string;
  operatorName: string;
  operatorRole: string;
  sku?: string;
  productName?: string;
  amountIDR?: number;
  quantity?: number;
  reason?: string;
  supervisorName?: string;
}

export interface FraudRadarAlert {
  id: string;
  ruleCode:
    | 'EXCESSIVE_POS_VOIDS'
    | 'HIGH_VALUE_EXCHANGE_PAIDOUT'
    | 'HIGH_VALUE_SKU_SHRINKAGE'
    | 'MARGIN_OVERRIDE_ACTIVITY';
  severity: 'HIGH_RISK' | 'MEDIUM_RISK' | 'CRITICAL_LOSS';
  title: string;
  description: string;
  storeId: string;
  operatorId?: string;
  operatorName?: string;
  sku?: string;
  productName?: string;
  metricValue: number;
  thresholdValue: number;
  amountIDR?: number;
  eventIds: string[];
  detectedAt: string;
  status: 'ACTIVE' | 'RESOLVED';
  resolvedBy?: string;
  resolvedAt?: string;
  resolutionNote?: string;
}

export interface FraudRadarResponse {
  alerts: FraudRadarAlert[];
  activeCount: number;
  criticalCount: number;
  highRiskCount: number;
  resolvedCount: number;
  recentEvents: FraudTelemetryEvent[];
  generatedAt: string;
}

// =============================================================
// TRIAL / DEMO GOVERNANCE & IMPORT/EXPORT DIAGNOSTICS (ADDITIVE)
// =============================================================
export type TrialLifecycleStatus =
  | 'ACTIVE_TRIAL'
  | 'EXPIRING_SOON'
  | 'LOCKED_EXPIRED'
  | 'CONVERTED_PAID'
  | 'SUSPENDED';

export type GovernanceMode = 'TRIAL' | 'DEMO' | 'PRODUCTION';

export type EnterpriseLicenseMode = 'ENTERPRISE_PRODUCTION' | 'ACTIVE_TRIAL';

export type TrialManualStatusOverride = 'AUTO' | TrialLifecycleStatus;

export interface GovernanceRbacSummary {
  totalRoles: number;
  restrictedSubRolesCount: number;
  unrestrictedSubRolesCount: number;
  restrictedModulesCount: number;
  restrictedModuleSlotsCount: number;
  totalModuleRestrictionRules: number;
  restrictedAccountingFlagsCount: number;
  restrictedSubRoleCodes: DivisionRoleCode[];
  restrictedModuleKeys: ModulePermissionKey[];
  computedFrom: 'SYSTEM_USERS_RBAC';
}

export interface TrialAccountingSubAccess {
  ar: boolean;
  ap: boolean;
  glTax: boolean;
  financeApproval: boolean;
}

export interface TrialGovernanceConfig {
  mode: GovernanceMode;
  licenseMode?: EnterpriseLicenseMode;
  enforceRestrictions: boolean;
  startDateIso: string; // YYYY-MM-DD
  durationDays: number;
  expirationDateIso: string; // YYYY-MM-DD or ISO timestamp
  warningWindowDays: number;
  graceHours: number;
  manualStatusOverride: TrialManualStatusOverride;
  allowDemoQuickFill: boolean;
  allowLegacyQuickIds: boolean;
  restrictExternalExport: boolean;
  maxTrialImportRows: number;
  maskSensitiveWorkflowMetadata: boolean;
  enforceSingleSessionPerUser: boolean;
  demoSessionTimeoutMinutes: number;
  moduleAccess: Partial<Record<ModulePermissionKey, boolean>>;
  subRoleAccess: Partial<Record<DivisionRoleCode, boolean>>;
  accountingSubAccess: TrialAccountingSubAccess;
  updatedAt: string;
  updatedBy: string;
}

export interface TrialGovernanceStatusSnapshot {
  config: TrialGovernanceConfig;
  licenseMode?: EnterpriseLicenseMode;
  effectiveStatus: TrialLifecycleStatus;
  serverTimestampIso: string;
  serverTimestampWib?: string;
  expiresAtIso: string;
  graceEndsAtIso: string;
  daysRemaining: number;
  hoursRemaining: number;
  isOperationalLocked: boolean;
  isExpiringSoon: boolean;
  isInGraceWindow: boolean;
  statusMessage: string;
  rbacSummary?: GovernanceRbacSummary;
}

export type ImportExportErrorType =
  | 'INVALID_FILE_FORMAT'
  | 'SCHEMA_MISMATCH'
  | 'MISSING_REQUIRED_FIELD'
  | 'INVALID_VALUE_TYPE'
  | 'DUPLICATE_KEY'
  | 'CONSTRAINT_RELATION_MISMATCH'
  | 'TRIAL_LIMIT_EXCEEDED'
  | 'TRIAL_LOCKED'
  | 'EXPORT_RESTRICTED'
  | 'SERVER_ERROR';

export interface ImportExportDiagnosticIssue {
  errorType: ImportExportErrorType;
  severity: 'error' | 'warning';
  reference: string;
  field?: string;
  rowNumber?: number;
  rootCause: string;
  remediationHint: string;
}

export interface ImportExportDiagnosticReport {
  id: string;
  timestamp: string;
  operation: 'IMPORT' | 'EXPORT';
  source: string;
  status: 'SUCCESS' | 'PARTIAL_ERROR' | 'FAILED';
  totalRecords: number;
  errorCount: number;
  warningCount: number;
  summary: string;
  issues: ImportExportDiagnosticIssue[];
  actorName?: string;
}

export type IndonesiaTimezone = 'Asia/Jakarta' | 'Asia/Makassar' | 'Asia/Jayapura';

export interface CompanySocialMedia {
  instagram?: string;
  whatsappBusiness?: string;
  tiktok?: string;
  linkedin?: string;
}

export interface CompanyPublicBranding {
  id: string;
  companyName: string;
  partnerName?: string;
  logoUrl?: string;
  npwp?: string;
  street?: string;
  city?: string;
  province?: string;
  postalCode?: string;
  phoneNumber?: string;
  companyEmail?: string;
  website?: string;
  isPrimary?: boolean;
}

export interface CompanyProfile extends CompanyPublicBranding {
  country: 'Indonesia';
  currency: 'IDR';
  timezone: IndonesiaTimezone;
  emailDomain?: string;
  socialMedia?: CompanySocialMedia;
  updatedAt?: string;
  createdAt?: string;
}

export interface ProcurementFocusTarget {
  subTab: 'pr' | 'po' | 'gr' | 'vendor_bills';
  docId?: string;
  triggerNonce: number;
}

export interface VendorBillBridgeTarget {
  mode: 'create' | 'view';
  poId?: string;
  grId?: string;
  grIds?: string[];
  billId?: string;
  triggerNonce: number;
}

export interface VendorBillPoPrefillUnbilledGr {
  grId: string;
  deliveryNoteNumber: string;
  receivedAt: string;
  totalUnbilledQty: number;
  items: Array<{
    sku: string;
    productName: string;
    receivedQty: number;
    unbilledQty: number;
  }>;
}

export interface VendorBillPoPrefillResponse {
  success: boolean;
  poId: string;
  poNumber?: string;
  supplierName: string;
  storeId: string;
  storeName: string;
  suggestedTaxPercent?: number;
  openAdvance1150IDR: number;
  unbilledGrs: VendorBillPoPrefillUnbilledGr[];
  existingBillIds?: string[];
  totalUnbilledGrQty?: number;
}

export interface ConsumableIssuanceRecord {
  id: string;
  sku: string;
  productName: string;
  storeId: string;
  storeName: string;
  quantity: number;
  unit: string;
  unitCostIDR: number;
  totalExpenseIDR: number;
  department: string;
  purpose: string;
  issuedBy: string;
  issuedAt: string;
  glVoucherIds: string[];
}


