import React, { useState, useEffect, useRef, useMemo } from 'react';
import { createPortal } from 'react-dom';
import type {
  ActiveModulesFlags,
  B2BCustomer,
  B2BCustomerTier,
  ChartOfAccount,
  EnterpriseSettingsConfig,
  ErpConfigurationSettings,
  InventoryBatch,
  InventoryItem,
  ModulePermissionsMap,
  PosRegisterDevice,
  StaffShiftSession,
  StoreInventoryStock,
  StoreOutletSchedule,
  SupplierMasterRecord,
  TrialGovernanceStatusSnapshot,
  WarehouseBinLocation,
  WarehouseMultiStepRoute,
  WarehouseZone,
} from '../../types/index.ts';
import { apiClient } from '../../services/apiClient';
import {
  INITIAL_ENTERPRISE_SETTINGS,
  INITIAL_WAREHOUSE_BINS,
  INITIAL_WAREHOUSE_ROUTES,
} from '../../data/inventoryData';
import { formatIDR } from '../../utils/formatters';
import {
  canSessionViewValuation,
  getDefaultModulePermissions,
  hasModuleAccess,
  isOwnerRoleCode,
  normalizeEnterpriseRole,
} from '../../utils/rbac';
import { CurrencyIdrInput } from '../common/NumericInputs';
import { SettingsModule } from './SettingsModule';
import { WarehouseRackSetupPanel } from './WarehouseRackSetupPanel';
import { WarehouseRoutingSettingsTab } from './WarehouseRoutingSettingsTab';
import { IndonesianTaxRulesPanel } from './IndonesianTaxRulesPanel';
import {
  BookOpen,
  Briefcase,
  Building2,
  CheckCircle2,
  Edit3,
  Layers,
  Lock,
  MonitorSmartphone,
  Package,
  Plus,
  RefreshCw,
  Search,
  ShieldCheck,
  Store,
  Truck,
  Users,
  Warehouse,
  X,
  XCircle,
} from 'lucide-react';

export type MasterDataTabId =
  | 'companies_branches'
  | 'warehouses_racks'
  | 'products_sku'
  | 'suppliers'
  | 'b2b_customers'
  | 'accounting_tax'
  | 'users_pos';

interface MasterDataHubModuleProps {
  theme: 'light' | 'dark';
  activeStaffSession?: StaffShiftSession | null;
  storeOutlets: StoreOutletSchedule[];
  warehouseZones: WarehouseZone[];
  inventory: InventoryItem[];
  inventoryTiers: StoreInventoryStock[];
  batches: InventoryBatch[];
  chartOfAccounts: ChartOfAccount[];
  selectedOutletFilter: string;
  activeModules?: ActiveModulesFlags;
  onShowToast: (title: string, message: string) => void;
  onRefreshData: () => void;
  onTrialGovernanceUpdated?: (snapshot: TrialGovernanceStatusSnapshot) => void;
  onErpSettingsUpdated?: (erpSettings: ErpConfigurationSettings) => void;
}

const SUPPLIER_PAYMENT_TERMS: SupplierMasterRecord['defaultPaymentTerms'][] = [
  'COD',
  'Net 7',
  'Net 14',
  'Net 30',
  'Net 60',
  'Advance Payment',
];

const B2B_PAYMENT_TERM_OPTIONS: Array<{
  id: 'cash' | 'net7' | 'net14' | 'net30' | 'giro' | 'transfer_proof';
  label: string;
}> = [
  { id: 'cash', label: 'Tunai / COD' },
  { id: 'net7', label: 'NET 7 Hari' },
  { id: 'net14', label: 'NET 14 Hari' },
  { id: 'net30', label: 'NET 30 Hari' },
  { id: 'giro', label: 'Bilyet Giro' },
  { id: 'transfer_proof', label: 'Transfer Bank' },
];

const B2B_TIER_LABELS: Record<B2BCustomerTier, string> = {
  warung_retailer: 'Warung / Toko Eceran',
  agen_grosir: 'Agen Grosir',
  horeca: 'HORECA (Hotel/Resto/Kafe)',
};

export const MasterDataHubModule: React.FC<MasterDataHubModuleProps> = ({
  theme,
  activeStaffSession,
  storeOutlets,
  warehouseZones,
  inventory,
  inventoryTiers,
  batches,
  chartOfAccounts,
  selectedOutletFilter,
  activeModules,
  onShowToast,
  onRefreshData,
  onTrialGovernanceUpdated,
  onErpSettingsUpdated,
}) => {
  const isLight = theme === 'light';
  const [activeTab, setActiveTab] = useState<MasterDataTabId>('companies_branches');
  const [warehouseSubView, setWarehouseSubView] = useState<'racks' | 'routing'>('racks');

  // Role & capability flags aligned cleanly with backend RBAC & 19-module permissions
  const currentRole = normalizeEnterpriseRole(activeStaffSession?.userRole);
  const roleCodeUpper = String(activeStaffSession?.roleCode || '').toUpperCase();
  const isSuperAdmin = currentRole === 'super_admin';
  const isCoo = currentRole === 'coo';
  const isOwner =
    !activeStaffSession ||
    isOwnerRoleCode(activeStaffSession?.roleCode) ||
    (!activeStaffSession?.roleCode && (isSuperAdmin || isCoo));
  const mp = useMemo<ModulePermissionsMap | undefined>(() => {
    if (!activeStaffSession) return undefined;
    if (activeStaffSession.modulePermissions) return activeStaffSession.modulePermissions;
    if (activeStaffSession.roleCode) return getDefaultModulePermissions(activeStaffSession.roleCode);
    return undefined;
  }, [activeStaffSession]);
  const canViewValuation = canSessionViewValuation(activeStaffSession);
  const isWarehouseStaffOrAdmin =
    roleCodeUpper === 'WAREHOUSE_STAFF' ||
    roleCodeUpper === 'WAREHOUSE_ADMIN' ||
    (currentRole === 'warehouse' && !canViewValuation);

  const [serverCanModifyPosDevice, setServerCanModifyPosDevice] = useState<boolean | null>(null);
  const canModifyPosDevice = serverCanModifyPosDevice ?? (isOwner || currentRole === 'store_manager');

  // Strict per-tab view gates matching 19-module RBAC schema
  const canViewCompaniesBranches =
    isOwner || mp?.settings?.view === true || mp?.outlets?.view === true;
  const canViewWarehousesRacks =
    isOwner || mp?.inventory?.view === true || mp?.outlets?.view === true;
  const canViewProductsSku =
    isOwner || mp?.inventory?.view === true || mp?.procurement?.view === true;
  const canViewSuppliers =
    isOwner || mp?.procurement?.view === true || mp?.settings?.view === true;
  const canViewB2BCustomers =
    isOwner ||
    mp?.crm?.view === true ||
    (mp?.accounting?.view === true && mp?.accounting?.canAccessAR === true);
  const canViewAccountingTax =
    isOwner ||
    (mp?.accounting?.view === true && mp?.accounting?.canAccessGLTax === true) ||
    mp?.settings?.view === true;
  const canViewUsersPos =
    isOwner || mp?.settings?.view === true || (mp?.pos?.view === true && canModifyPosDevice);

  // Strict per-entity mutation & API read gates aligned with server.ts
  const canReadSystemUsers =
    isOwner || hasModuleAccess(activeStaffSession, 'settings', 'view');
  const canReadSuppliersApi =
    canViewSuppliers || mp?.inventory?.view === true || mp?.accounting?.view === true;
  const canReadB2BApi = canViewB2BCustomers;
  const canReadPosDevicesApi =
    isOwner || mp?.pos?.view === true || mp?.settings?.view === true || mp?.dashboard?.view === true;
  const canManageSuppliers =
    isOwner || mp?.procurement?.create === true || mp?.procurement?.edit === true;
  const canCreateB2BCustomer =
    isOwner ||
    roleCodeUpper === 'FINANCE_MANAGER' ||
    roleCodeUpper === 'FINANCE_DIRECTOR' ||
    roleCodeUpper === 'HEAD_ACCOUNTING';
  const canEditB2BCredit =
    isOwner ||
    roleCodeUpper === 'FINANCE_MANAGER' ||
    roleCodeUpper === 'FINANCE_DIRECTOR' ||
    roleCodeUpper === 'HEAD_ACCOUNTING';
  const canMutateCoa =
    isOwner ||
    (mp?.accounting?.view === true &&
      mp?.accounting?.canAccessGLTax === true &&
      (mp?.accounting?.create === true || mp?.accounting?.edit === true));
  const canMutateRacks =
    isOwner ||
    currentRole === 'store_manager' ||
    (currentRole === 'warehouse' && !isWarehouseStaffOrAdmin);
  const canMutateCatalog =
    isOwner ||
    (currentRole === 'store_manager' &&
      (mp ? mp.inventory?.create === true || mp.inventory?.edit === true : true));
  const canReadInventoryMeta =
    isOwner || hasModuleAccess(activeStaffSession, 'inventory', 'view');

  // Trigger bridge into embedded SettingsModule sub-screens
  const [settingsActionTrigger, setSettingsActionTrigger] = useState<{
    action: 'company' | 'outlet' | 'coa' | 'user' | 'manual_sku';
    nonce: number;
  } | null>(null);
  const triggerExternalAction = (action: 'company' | 'outlet' | 'coa' | 'user' | 'manual_sku') => {
    setSettingsActionTrigger({ action, nonce: Date.now() + Math.floor(Math.random() * 1000) });
  };

  // Hub-wide telemetry & Master lists
  const [isLoadingHub, setIsLoadingHub] = useState<boolean>(false);
  const [suppliers, setSuppliers] = useState<SupplierMasterRecord[]>([]);
  const [b2bCustomers, setB2bCustomers] = useState<B2BCustomer[]>([]);
  const [posDevices, setPosDevices] = useState<PosRegisterDevice[]>([]);
  const [activeUsersCount, setActiveUsersCount] = useState<number | null>(null);
  const [totalUsersCount, setTotalUsersCount] = useState<number | null>(null);
  const [enterpriseSettingsState, setEnterpriseSettingsState] = useState<EnterpriseSettingsConfig>(
    INITIAL_ENTERPRISE_SETTINGS
  );
  const [warehouseBinsState, setWarehouseBinsState] = useState<WarehouseBinLocation[]>(INITIAL_WAREHOUSE_BINS);
  const [warehouseRoutesState, setWarehouseRoutesState] = useState<WarehouseMultiStepRoute[]>(
    INITIAL_WAREHOUSE_ROUTES
  );

  // Tab 3: Produk & SKU Catalog Search & Filter
  const [skuSearch, setSkuSearch] = useState<string>('');
  const [skuCategoryFilter, setSkuCategoryFilter] = useState<string>('ALL');
  const [skuChannelFilter, setSkuChannelFilter] = useState<'ALL' | 'B2C' | 'B2B' | 'BOTH'>('ALL');
  const [showAllSkus, setShowAllSkus] = useState<boolean>(false);
  const skuImportSectionRef = useRef<HTMLDivElement>(null);

  // Tab 4: Supplier Search, Filter & Modal
  const [supplierSearch, setSupplierSearch] = useState<string>('');
  const [supplierStatusFilter, setSupplierStatusFilter] = useState<'ALL' | 'ACTIVE' | 'INACTIVE'>('ALL');
  const [supplierTypeFilter, setSupplierTypeFilter] = useState<'ALL' | 'REGULAR' | 'CONSIGNMENT'>('ALL');
  const [isSupplierModalOpen, setIsSupplierModalOpen] = useState<boolean>(false);
  const [editingSupplier, setEditingSupplier] = useState<SupplierMasterRecord | null>(null);
  const [isSavingSupplier, setIsSavingSupplier] = useState<boolean>(false);
  const [supCode, setSupCode] = useState<string>('');
  const [supName, setSupName] = useState<string>('');
  const [supNpwpNik, setSupNpwpNik] = useState<string>('');
  const [supPhone, setSupPhone] = useState<string>('');
  const [supEmail, setSupEmail] = useState<string>('');
  const [supAddress, setSupAddress] = useState<string>('');
  const [supPaymentTerms, setSupPaymentTerms] =
    useState<SupplierMasterRecord['defaultPaymentTerms']>('Net 30');
  const [supIsConsignment, setSupIsConsignment] = useState<boolean>(false);
  const [supIsActive, setSupIsActive] = useState<boolean>(true);
  const [supError, setSupError] = useState<string | null>(null);

  // Tab 5: Pelanggan B2B Search, Filter & Modals
  const [b2bSearch, setB2bSearch] = useState<string>('');
  const [b2bTierFilter, setB2bTierFilter] = useState<string>('ALL');
  const [b2bStatusFilter, setB2bStatusFilter] = useState<string>('ALL');
  const [isB2BModalOpen, setIsB2BModalOpen] = useState<boolean>(false);
  const [editingB2BCustomer, setEditingB2BCustomer] = useState<B2BCustomer | null>(null);
  const [isSavingB2B, setIsSavingB2B] = useState<boolean>(false);
  const [b2bError, setB2bError] = useState<string | null>(null);
  const [b2bCode, setB2bCode] = useState<string>('');
  const [b2bCompanyName, setB2bCompanyName] = useState<string>('');
  const [b2bName, setB2bName] = useState<string>('');
  const [b2bTier, setB2bTier] = useState<B2BCustomerTier>('agen_grosir');
  const [b2bBranchId, setB2bBranchId] = useState<string>('ALL');
  const [b2bContactPerson, setB2bContactPerson] = useState<string>('');
  const [b2bPhone, setB2bPhone] = useState<string>('');
  const [b2bEmail, setB2bEmail] = useState<string>('');
  const [b2bNpwp, setB2bNpwp] = useState<string>('');
  const [b2bAddress, setB2bAddress] = useState<string>('');
  const [b2bCreditLimit, setB2bCreditLimit] = useState<number>(15000000);
  const [b2bStatus, setB2bStatus] = useState<'ACTIVE' | 'CREDIT_LOCKED' | 'SUSPENDED'>('ACTIVE');
  const [b2bLockReason, setB2bLockReason] = useState<string>('');
  const [b2bTermsAllowed, setB2bTermsAllowed] = useState<
    Array<'cash' | 'net7' | 'net14' | 'net30' | 'giro' | 'transfer_proof'>
  >(['cash', 'net14']);
  const [togglingB2BId, setTogglingB2BId] = useState<string | null>(null);

  const loadHubData = async () => {
    setIsLoadingHub(true);
    try {
      const [supRes, b2bRes, posRes, sysUsersRes, entRes, binsRes, routesRes] = await Promise.all([
        canReadSuppliersApi ? apiClient.getSuppliers().catch(() => null) : Promise.resolve(null),
        canReadB2BApi ? apiClient.getB2BCustomers().catch(() => [] as B2BCustomer[]) : Promise.resolve([] as B2BCustomer[]),
        canReadPosDevicesApi ? apiClient.getPosRegisterDevices().catch(() => null) : Promise.resolve(null),
        canReadSystemUsers ? apiClient.getSystemUsers().catch(() => null) : Promise.resolve(null),
        apiClient.getEnterpriseSettings().catch(() => INITIAL_ENTERPRISE_SETTINGS),
        canReadInventoryMeta ? apiClient.getWarehouseBins().catch(() => INITIAL_WAREHOUSE_BINS) : Promise.resolve([]),
        canReadInventoryMeta ? apiClient.getWarehouseRoutes().catch(() => INITIAL_WAREHOUSE_ROUTES) : Promise.resolve([]),
      ]);

      if (supRes?.suppliers) setSuppliers(supRes.suppliers);
      if (Array.isArray(b2bRes)) setB2bCustomers(b2bRes);
      if (posRes?.devices) setPosDevices(posRes.devices);
      if (typeof posRes?.canModify === 'boolean') {
        setServerCanModifyPosDevice(posRes.canModify);
      } else if (typeof posRes?.canModifyDevice === 'boolean') {
        setServerCanModifyPosDevice(posRes.canModifyDevice);
      } else if (!canReadPosDevicesApi) {
        setServerCanModifyPosDevice(false);
      }
      if (sysUsersRes?.users) {
        setTotalUsersCount(sysUsersRes.users.length);
        setActiveUsersCount(
          sysUsersRes.quota?.activeUsers ?? sysUsersRes.users.filter((u) => u.isActive).length
        );
      }
      if (entRes) setEnterpriseSettingsState(entRes);
      if (Array.isArray(binsRes)) setWarehouseBinsState(binsRes);
      if (Array.isArray(routesRes)) setWarehouseRoutesState(routesRes);
    } finally {
      setIsLoadingHub(false);
    }
  };

  useEffect(() => {
    setServerCanModifyPosDevice(null);
    void loadHubData();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeStaffSession?.roleCode, activeStaffSession?.userId]);

  const handleRefreshAll = () => {
    void loadHubData();
    onRefreshData();
  };

  const handleUpdateEnterpriseSettings = async (updated: Partial<EnterpriseSettingsConfig>) => {
    try {
      const res = await apiClient.updateEnterpriseSettings(updated);
      if (res.success && res.settings) {
        setEnterpriseSettingsState(res.settings);
        if (res.settings.erpSettings) {
          onErpSettingsUpdated?.(res.settings.erpSettings);
        }
        onShowToast('Pengaturan Gudang Tersimpan', 'Konfigurasi routing gudang berhasil diperbarui.');
      }
    } catch (err: unknown) {
      onShowToast('Gagal Menyimpan', err instanceof Error ? err.message : 'Gagal memperbarui pengaturan.');
    }
  };

  const handleRefreshBins = async () => {
    if (!canReadInventoryMeta) return;
    const bins = await apiClient.getWarehouseBins().catch(() => null);
    if (bins) setWarehouseBinsState(bins);
  };

  const handleRefreshRoutes = async () => {
    if (!canReadInventoryMeta) return;
    const routes = await apiClient.getWarehouseRoutes().catch(() => null);
    if (routes) setWarehouseRoutesState(routes);
  };

  // --- Supplier Modal Handlers ---
  const openCreateSupplierModal = () => {
    setEditingSupplier(null);
    setSupCode('');
    setSupName('');
    setSupNpwpNik('');
    setSupPhone('');
    setSupEmail('');
    setSupAddress('');
    setSupPaymentTerms('Net 30');
    setSupIsConsignment(false);
    setSupIsActive(true);
    setSupError(null);
    setIsSupplierModalOpen(true);
  };

  const openEditSupplierModal = (sup: SupplierMasterRecord) => {
    setEditingSupplier(sup);
    setSupCode(sup.code || '');
    setSupName(sup.name || '');
    setSupNpwpNik(sup.npwpNik || '');
    setSupPhone(sup.phone || '');
    setSupEmail(sup.email || '');
    setSupAddress(sup.address || '');
    setSupPaymentTerms(sup.defaultPaymentTerms || 'Net 30');
    setSupIsConsignment(Boolean(sup.isConsignment));
    setSupIsActive(sup.isActive !== false);
    setSupError(null);
    setIsSupplierModalOpen(true);
  };

  const handleSaveSupplier = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canManageSuppliers) return;
    if (!supName.trim()) {
      setSupError('Nama supplier wajib diisi.');
      return;
    }
    setIsSavingSupplier(true);
    setSupError(null);
    try {
      if (editingSupplier) {
        await apiClient.updateSupplier(editingSupplier.id, {
          code: supCode.trim().toUpperCase() || undefined,
          name: supName.trim(),
          npwpNik: supNpwpNik.trim(),
          phone: supPhone.trim(),
          email: supEmail.trim(),
          address: supAddress.trim(),
          defaultPaymentTerms: supPaymentTerms,
          isConsignment: supIsConsignment,
          isActive: supIsActive,
        });
        onShowToast('Supplier Diperbarui', `${supName.trim()} berhasil diperbarui.`);
      } else {
        await apiClient.createSupplier({
          code: supCode.trim().toUpperCase() || undefined,
          name: supName.trim(),
          npwpNik: supNpwpNik.trim(),
          phone: supPhone.trim(),
          email: supEmail.trim(),
          address: supAddress.trim(),
          defaultPaymentTerms: supPaymentTerms,
          isConsignment: supIsConsignment,
          isActive: supIsActive,
        });
        onShowToast('Supplier Ditambahkan', `${supName.trim()} telah terdaftar di Master Supplier.`);
      }
      setIsSupplierModalOpen(false);
      setEditingSupplier(null);
      await loadHubData();
      onRefreshData();
    } catch (err: unknown) {
      setSupError(err instanceof Error ? err.message : 'Gagal menyimpan data supplier.');
    } finally {
      setIsSavingSupplier(false);
    }
  };

  const handleToggleSupplierActive = async (sup: SupplierMasterRecord) => {
    if (!canManageSuppliers) return;
    try {
      await apiClient.updateSupplier(sup.id, { isActive: sup.isActive === false });
      onShowToast(
        sup.isActive === false ? 'Supplier Diaktifkan' : 'Supplier Dinonaktifkan',
        `${sup.name} kini ${sup.isActive === false ? 'Aktif' : 'Nonaktif'}.`
      );
      await loadHubData();
    } catch (err: unknown) {
      onShowToast('Gagal Mengubah Status', err instanceof Error ? err.message : 'Operasi gagal.');
    }
  };

  // --- B2B Customer Modal Handlers ---
  const openCreateB2BModal = () => {
    setEditingB2BCustomer(null);
    setB2bCode('');
    setB2bCompanyName('');
    setB2bName('');
    setB2bTier('agen_grosir');
    setB2bBranchId('ALL');
    setB2bContactPerson('');
    setB2bPhone('');
    setB2bEmail('');
    setB2bNpwp('');
    setB2bAddress('');
    setB2bCreditLimit(15000000);
    setB2bStatus('ACTIVE');
    setB2bLockReason('');
    setB2bTermsAllowed(['cash', 'net14']);
    setB2bError(null);
    setIsB2BModalOpen(true);
  };

  const openEditB2BModal = (cust: B2BCustomer) => {
    setEditingB2BCustomer(cust);
    setB2bCode(cust.code || '');
    setB2bCompanyName(cust.companyName || cust.name || '');
    setB2bName(cust.name || '');
    setB2bTier(cust.tier || 'agen_grosir');
    setB2bBranchId(cust.branchId || cust.preferredBranchId || 'ALL');
    setB2bContactPerson(cust.contactPerson || '');
    setB2bPhone(cust.phone || '');
    setB2bEmail(cust.email || '');
    setB2bNpwp(cust.npwp || cust.nik || '');
    setB2bAddress(cust.address || '');
    setB2bCreditLimit(Number(cust.creditLimit || 0));
    setB2bStatus(cust.status || 'ACTIVE');
    setB2bLockReason(cust.lockReason || '');
    setB2bTermsAllowed(
      Array.isArray(cust.paymentTermsAllowed) && cust.paymentTermsAllowed.length > 0
        ? cust.paymentTermsAllowed
        : ['cash']
    );
    setB2bError(null);
    setIsB2BModalOpen(true);
  };

  const handleToggleB2BTerm = (
    term: 'cash' | 'net7' | 'net14' | 'net30' | 'giro' | 'transfer_proof'
  ) => {
    setB2bTermsAllowed((prev) =>
      prev.includes(term) ? (prev.length > 1 ? prev.filter((t) => t !== term) : prev) : [...prev, term]
    );
  };

  const handleSaveB2BCustomer = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!b2bCompanyName.trim()) {
      setB2bError('Nama perusahaan / toko B2B wajib diisi.');
      return;
    }
    setIsSavingB2B(true);
    setB2bError(null);
    try {
      if (editingB2BCustomer) {
        if (!canEditB2BCredit) {
          throw new Error('Perubahan plafon kredit & status B2B hanya untuk Owner / Finance Manager.');
        }
        await apiClient.updateB2BCustomer(editingB2BCustomer.id, {
          name: b2bName.trim() || b2bCompanyName.trim(),
          companyName: b2bCompanyName.trim(),
          tier: b2bTier,
          tierLabel: B2B_TIER_LABELS[b2bTier],
          branchId: b2bBranchId !== 'ALL' ? b2bBranchId : undefined,
          contactPerson: b2bContactPerson.trim(),
          phone: b2bPhone.trim(),
          email: b2bEmail.trim(),
          npwp: b2bNpwp.trim(),
          address: b2bAddress.trim(),
          creditLimit: Math.max(0, Math.round(Number(b2bCreditLimit) || 0)),
          status: b2bStatus,
          lockReason: b2bStatus === 'CREDIT_LOCKED' ? b2bLockReason.trim() || 'Dibekukan via Master Data Hub' : '',
          paymentTermsAllowed: b2bTermsAllowed,
        });
        onShowToast('Pelanggan B2B Diperbarui', `${b2bCompanyName.trim()} berhasil diperbarui.`);
      } else {
        if (!canCreateB2BCustomer) {
          throw new Error('Penambahan pelanggan B2B hanya diizinkan untuk Owner / Admin / Finance Manager.');
        }
        await apiClient.createB2BCustomer({
          code: b2bCode.trim().toUpperCase() || undefined,
          name: b2bName.trim() || b2bCompanyName.trim(),
          companyName: b2bCompanyName.trim(),
          branchId: b2bBranchId !== 'ALL' ? b2bBranchId : undefined,
          tier: b2bTier,
          creditLimit: Math.max(0, Math.round(Number(b2bCreditLimit) || 0)),
          contactPerson: b2bContactPerson.trim(),
          phone: b2bPhone.trim(),
          email: b2bEmail.trim(),
          npwp: b2bNpwp.trim(),
          address: b2bAddress.trim(),
          paymentTermsAllowed: b2bTermsAllowed,
        });
        onShowToast(
          'Pelanggan B2B Ditambahkan',
          `${b2bCompanyName.trim()} terdaftar di direktori wholesale.`
        );
      }
      setIsB2BModalOpen(false);
      setEditingB2BCustomer(null);
      await loadHubData();
      onRefreshData();
    } catch (err: unknown) {
      setB2bError(err instanceof Error ? err.message : 'Gagal menyimpan pelanggan B2B.');
    } finally {
      setIsSavingB2B(false);
    }
  };

  const handleToggleB2BFreeze = async (cust: B2BCustomer) => {
    if (!canEditB2BCredit) return;
    const nextStatus = cust.status === 'ACTIVE' ? 'CREDIT_LOCKED' : 'ACTIVE';
    setTogglingB2BId(cust.id);
    try {
      await apiClient.updateB2BCustomer(cust.id, {
        status: nextStatus,
        lockReason: nextStatus === 'CREDIT_LOCKED' ? 'Kredit dibekukan via Master Data Hub' : '',
      });
      onShowToast(
        nextStatus === 'ACTIVE' ? 'Kredit B2B Diaktifkan' : 'Kredit B2B Dibekukan',
        `${cust.companyName} kini berstatus ${nextStatus === 'ACTIVE' ? 'Aktif' : 'Kredit Dibekukan'}.`
      );
      await loadHubData();
    } catch (err: unknown) {
      onShowToast('Gagal Mengubah Status', err instanceof Error ? err.message : 'Operasi gagal.');
    } finally {
      setTogglingB2BId(null);
    }
  };

  // --- Filtered datasets ---
  const uniqueCategories = useMemo(
    () => Array.from(new Set(inventory.map((i) => i.category).filter(Boolean))).sort(),
    [inventory]
  );

  const filteredSkus = useMemo(() => {
    const q = skuSearch.trim().toLowerCase();
    return inventory.filter((item) => {
      if (skuCategoryFilter !== 'ALL' && item.category !== skuCategoryFilter) return false;
      const ch = item.salesChannel || 'BOTH';
      if (skuChannelFilter !== 'ALL' && ch !== skuChannelFilter) return false;
      if (!q) return true;
      return (
        item.sku.toLowerCase().includes(q) ||
        item.productName.toLowerCase().includes(q) ||
        (item.barcode || '').toLowerCase().includes(q) ||
        String(item.category || '').toLowerCase().includes(q)
      );
    });
  }, [inventory, skuSearch, skuCategoryFilter, skuChannelFilter]);

  const filteredSuppliers = useMemo(() => {
    const q = supplierSearch.trim().toLowerCase();
    return suppliers.filter((s) => {
      if (supplierStatusFilter === 'ACTIVE' && s.isActive === false) return false;
      if (supplierStatusFilter === 'INACTIVE' && s.isActive !== false) return false;
      if (supplierTypeFilter === 'CONSIGNMENT' && !s.isConsignment) return false;
      if (supplierTypeFilter === 'REGULAR' && s.isConsignment) return false;
      if (!q) return true;
      return (
        s.name.toLowerCase().includes(q) ||
        (s.code || '').toLowerCase().includes(q) ||
        (s.npwpNik || '').toLowerCase().includes(q) ||
        (s.phone || '').toLowerCase().includes(q) ||
        (s.email || '').toLowerCase().includes(q) ||
        (s.address || '').toLowerCase().includes(q)
      );
    });
  }, [suppliers, supplierSearch, supplierStatusFilter, supplierTypeFilter]);

  const filteredB2BCustomers = useMemo(() => {
    const q = b2bSearch.trim().toLowerCase();
    return b2bCustomers.filter((c) => {
      if (b2bTierFilter !== 'ALL' && c.tier !== b2bTierFilter) return false;
      if (b2bStatusFilter !== 'ALL' && c.status !== b2bStatusFilter) return false;
      if (!q) return true;
      return (
        (c.companyName || '').toLowerCase().includes(q) ||
        (c.name || '').toLowerCase().includes(q) ||
        (c.code || '').toLowerCase().includes(q) ||
        (c.contactPerson || '').toLowerCase().includes(q) ||
        (c.phone || '').toLowerCase().includes(q) ||
        (c.npwp || c.nik || '').toLowerCase().includes(q)
      );
    });
  }, [b2bCustomers, b2bSearch, b2bTierFilter, b2bStatusFilter]);

  // --- Shared styling tokens (Executive Light Mode default + clean Dark Mode) ---
  const cardSurface = isLight
    ? 'bg-white border border-slate-200 shadow-2xs rounded-2xl'
    : 'bg-[#0B1714]/90 border border-[#1A312A]/80 shadow-2xs rounded-2xl';
  const inputSurface = isLight
    ? 'bg-white border-slate-200 text-slate-900 placeholder:text-slate-400 focus:border-emerald-600 focus:ring-2 focus:ring-emerald-600/15'
    : 'bg-[#06100D] border-[#1A312A] text-slate-100 placeholder:text-slate-500 focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/20';
  const labelClass = `block text-[11px] font-semibold mb-1.5 ${
    isLight ? 'text-slate-700' : 'text-slate-300'
  }`;

  // Readiness strip metrics
  const activeBranchesCount = storeOutlets.filter((o) => o.isActive !== false).length;
  const activeSuppliersCount = suppliers.filter((s) => s.isActive !== false).length;
  const activeB2BCount = b2bCustomers.filter((c) => c.status === 'ACTIVE').length;
  const configuredQrisDevicesCount = posDevices.filter((d) => Boolean(d.qrisNmid?.trim())).length;

  const allTabs: Array<{
    id: MasterDataTabId;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
    badge?: string | number;
    visible: boolean;
  }> = [
    { id: 'companies_branches', label: 'Perusahaan & Cabang', icon: Building2, badge: storeOutlets.length, visible: canViewCompaniesBranches },
    { id: 'warehouses_racks', label: 'Gudang & Rak', icon: Warehouse, badge: warehouseBinsState.length, visible: canViewWarehousesRacks },
    { id: 'products_sku', label: 'Produk & SKU', icon: Package, badge: inventory.length, visible: canViewProductsSku },
    { id: 'suppliers', label: 'Supplier / Vendor', icon: Truck, badge: suppliers.length, visible: canViewSuppliers },
    { id: 'b2b_customers', label: 'Pelanggan B2B', icon: Briefcase, badge: b2bCustomers.length, visible: canViewB2BCustomers },
    { id: 'accounting_tax', label: 'Akuntansi & Pajak', icon: BookOpen, badge: chartOfAccounts.length, visible: canViewAccountingTax },
    { id: 'users_pos', label: 'User, RBAC & POS', icon: MonitorSmartphone, badge: posDevices.length, visible: canViewUsersPos },
  ];
  const tabs = allTabs.filter((t) => t.visible);
  const firstVisibleTabId = tabs[0]?.id ?? null;
  const resolvedActiveTab: MasterDataTabId | null = tabs.some((t) => t.id === activeTab)
    ? activeTab
    : firstVisibleTabId;

  useEffect(() => {
    if (firstVisibleTabId && !tabs.some((t) => t.id === activeTab)) {
      setActiveTab(firstVisibleTabId);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    firstVisibleTabId,
    activeTab,
    canViewCompaniesBranches,
    canViewWarehousesRacks,
    canViewProductsSku,
    canViewSuppliers,
    canViewB2BCustomers,
    canViewAccountingTax,
    canViewUsersPos,
  ]);

  const showUserReadinessCard = canViewUsersPos && (isOwner || mp?.settings?.view === true);
  const visibleReadinessCardsCount = [
    canViewCompaniesBranches,
    canViewProductsSku,
    canViewSuppliers,
    canViewB2BCustomers,
    showUserReadinessCard,
    canViewUsersPos,
  ].filter(Boolean).length;

  // Contextual header primary action button metadata per active tab
  const primaryActionMeta: {
    label: string;
    disabled: boolean;
    disabledTip?: string;
    onClick: () => void;
    secondaryLabel?: string;
    onSecondaryClick?: () => void;
  } | null = (() => {
    switch (resolvedActiveTab) {
      case 'companies_branches':
        return {
          label: '+ Tambah Cabang',
          disabled: !isOwner,
          disabledTip: 'Khusus Owner / Super Admin',
          onClick: () => triggerExternalAction('outlet'),
          secondaryLabel: '+ Tambah Perusahaan',
          onSecondaryClick: () => triggerExternalAction('company'),
        };
      case 'warehouses_racks':
        return {
          label: warehouseSubView === 'racks' ? 'Atur Routing & Bin' : 'Kelola Denah & Rak',
          disabled: false,
          onClick: () => setWarehouseSubView((v) => (v === 'racks' ? 'routing' : 'racks')),
        };
      case 'products_sku':
        return {
          label: '+ Tambah SKU Manual',
          disabled: !canMutateCatalog,
          disabledTip: 'Memerlukan hak akses Katalog / Manager',
          onClick: () => {
            triggerExternalAction('manual_sku');
            skuImportSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
          },
        };
      case 'suppliers':
        return {
          label: '+ Tambah Supplier',
          disabled: !canManageSuppliers,
          disabledTip: 'Khusus Owner / Purchasing (Procurement Create/Edit)',
          onClick: openCreateSupplierModal,
        };
      case 'b2b_customers':
        return {
          label: '+ Tambah Pelanggan B2B',
          disabled: !canCreateB2BCustomer,
          disabledTip: 'Khusus Owner / Finance Manager / Head Accounting',
          onClick: openCreateB2BModal,
        };
      case 'accounting_tax':
        return {
          label: '+ Tambah Akun COA',
          disabled: !canMutateCoa,
          disabledTip: 'Khusus Owner / Accounting & GL Tax (Create/Edit)',
          onClick: () => triggerExternalAction('coa'),
        };
      case 'users_pos':
        return {
          label: '+ Tambah User Baru',
          disabled: !isOwner,
          disabledTip: 'Khusus Owner / Super Admin',
          onClick: () => triggerExternalAction('user'),
        };
      default:
        return null;
    }
  })();

  return (
    <div className="space-y-5 animate-fadeIn" data-testid="master-data-hub">
      {/* Executive Header Card */}
      <div className={`${cardSurface} p-5 sm:p-6 space-y-5`}>
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider bg-emerald-50 text-emerald-700 border border-emerald-200 dark:bg-emerald-950/50 dark:text-emerald-300 dark:border-emerald-800/60">
                <Layers className="w-3 h-3" />
                Pusat Master Data Terpadu
              </span>
              <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                {tabs.length} dari 7 Domain Master Data Tersedia
              </span>
            </div>
            <h1 className="text-lg sm:text-xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
              Master Data Hub
            </h1>
            <p className="text-xs text-slate-500 dark:text-slate-400 max-w-3xl">
              Kelola profil perusahaan, cabang/outlet, rak gudang, katalog SKU, supplier, pelanggan wholesale B2B, COA &amp; pajak Indonesia, serta hak akses kasir dan perangkat POS dalam satu kendali terpusat.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={handleRefreshAll}
              disabled={isLoadingHub}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold border transition-all cursor-pointer ${
                isLight
                  ? 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
                  : 'bg-[#06100D] border-[#1A312A] text-slate-200 hover:bg-[#132822]'
              }`}
            >
              <RefreshCw className={`w-3.5 h-3.5 ${isLoadingHub ? 'animate-spin' : ''}`} />
              <span>Muat Ulang</span>
            </button>

            {primaryActionMeta?.secondaryLabel && primaryActionMeta.onSecondaryClick && (
              <button
                type="button"
                disabled={primaryActionMeta.disabled}
                title={primaryActionMeta.disabled ? primaryActionMeta.disabledTip : undefined}
                onClick={primaryActionMeta.onSecondaryClick}
                className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold border transition-all cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed ${
                  isLight
                    ? 'bg-white border-emerald-200 text-emerald-700 hover:bg-emerald-50'
                    : 'bg-[#06100D] border-emerald-800/60 text-emerald-300 hover:bg-emerald-950/40'
                }`}
              >
                <Plus className="w-3.5 h-3.5" />
                <span>{primaryActionMeta.secondaryLabel.replace(/^\+\s*/, '')}</span>
              </button>
            )}

            {primaryActionMeta && (
              <button
                type="button"
                data-testid="master-data-primary-action"
                disabled={primaryActionMeta.disabled}
                title={primaryActionMeta.disabled ? primaryActionMeta.disabledTip : undefined}
                onClick={primaryActionMeta.onClick}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold bg-emerald-600 hover:bg-emerald-700 text-white shadow-xs transition-all cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>{primaryActionMeta.label.replace(/^\+\s*/, '')}</span>
              </button>
            )}
          </div>
        </div>

        {/* Master Data Readiness Strip (Scoped by caller module permissions) */}
        {visibleReadinessCardsCount > 0 && (
          <div className="grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-6 gap-3">
            {canViewCompaniesBranches && (
              <button
                type="button"
                onClick={() => setActiveTab('companies_branches')}
                className={`text-left p-3.5 rounded-xl border transition-all cursor-pointer ${
                  resolvedActiveTab === 'companies_branches'
                    ? 'bg-emerald-50/70 border-emerald-300 dark:bg-emerald-950/30 dark:border-emerald-700/70'
                    : isLight
                    ? 'bg-slate-50/60 border-slate-200 hover:border-emerald-300 hover:bg-white'
                    : 'bg-[#06100D]/70 border-[#1A312A]/80 hover:border-emerald-700/60'
                }`}
              >
                <div className="flex items-center justify-between text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                  <span>Cabang / Toko</span>
                  <Store className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                </div>
                <div className="mt-1.5 text-lg font-bold font-mono tabular-nums text-slate-900 dark:text-slate-100">
                  {storeOutlets.length}
                </div>
                <div className="text-[10px] font-medium text-emerald-700 dark:text-emerald-400 mt-0.5">
                  {activeBranchesCount} cabang aktif
                </div>
              </button>
            )}

            {canViewProductsSku && (
              <button
                type="button"
                onClick={() => setActiveTab('products_sku')}
                className={`text-left p-3.5 rounded-xl border transition-all cursor-pointer ${
                  resolvedActiveTab === 'products_sku'
                    ? 'bg-emerald-50/70 border-emerald-300 dark:bg-emerald-950/30 dark:border-emerald-700/70'
                    : isLight
                    ? 'bg-slate-50/60 border-slate-200 hover:border-emerald-300 hover:bg-white'
                    : 'bg-[#06100D]/70 border-[#1A312A]/80 hover:border-emerald-700/60'
                }`}
              >
                <div className="flex items-center justify-between text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                  <span>Katalog SKU</span>
                  <Package className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                </div>
                <div className="mt-1.5 text-lg font-bold font-mono tabular-nums text-slate-900 dark:text-slate-100">
                  {inventory.length}
                </div>
                <div className="text-[10px] font-medium text-slate-500 dark:text-slate-400 mt-0.5">
                  {inventory.filter((i) => i.currentStock > 0).length} SKU ber-stok
                </div>
              </button>
            )}

            {canViewSuppliers && (
              <button
                type="button"
                onClick={() => setActiveTab('suppliers')}
                className={`text-left p-3.5 rounded-xl border transition-all cursor-pointer ${
                  resolvedActiveTab === 'suppliers'
                    ? 'bg-emerald-50/70 border-emerald-300 dark:bg-emerald-950/30 dark:border-emerald-700/70'
                    : isLight
                    ? 'bg-slate-50/60 border-slate-200 hover:border-emerald-300 hover:bg-white'
                    : 'bg-[#06100D]/70 border-[#1A312A]/80 hover:border-emerald-700/60'
                }`}
              >
                <div className="flex items-center justify-between text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                  <span>Supplier / Vendor</span>
                  <Truck className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                </div>
                <div className="mt-1.5 text-lg font-bold font-mono tabular-nums text-slate-900 dark:text-slate-100">
                  {suppliers.length}
                </div>
                <div className="text-[10px] font-medium text-emerald-700 dark:text-emerald-400 mt-0.5">
                  {activeSuppliersCount} vendor aktif
                </div>
              </button>
            )}

            {canViewB2BCustomers && (
              <button
                type="button"
                onClick={() => setActiveTab('b2b_customers')}
                className={`text-left p-3.5 rounded-xl border transition-all cursor-pointer ${
                  resolvedActiveTab === 'b2b_customers'
                    ? 'bg-emerald-50/70 border-emerald-300 dark:bg-emerald-950/30 dark:border-emerald-700/70'
                    : isLight
                    ? 'bg-slate-50/60 border-slate-200 hover:border-emerald-300 hover:bg-white'
                    : 'bg-[#06100D]/70 border-[#1A312A]/80 hover:border-emerald-700/60'
                }`}
              >
                <div className="flex items-center justify-between text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                  <span>Pelanggan B2B</span>
                  <Briefcase className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                </div>
                <div className="mt-1.5 text-lg font-bold font-mono tabular-nums text-slate-900 dark:text-slate-100">
                  {b2bCustomers.length}
                </div>
                <div className="text-[10px] font-medium text-emerald-700 dark:text-emerald-400 mt-0.5">
                  {activeB2BCount} akun aktif
                </div>
              </button>
            )}

            {showUserReadinessCard && (
              <button
                type="button"
                onClick={() => setActiveTab('users_pos')}
                className={`text-left p-3.5 rounded-xl border transition-all cursor-pointer ${
                  resolvedActiveTab === 'users_pos'
                    ? 'bg-emerald-50/70 border-emerald-300 dark:bg-emerald-950/30 dark:border-emerald-700/70'
                    : isLight
                    ? 'bg-slate-50/60 border-slate-200 hover:border-emerald-300 hover:bg-white'
                    : 'bg-[#06100D]/70 border-[#1A312A]/80 hover:border-emerald-700/60'
                }`}
              >
                <div className="flex items-center justify-between text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                  <span>User Aktif</span>
                  <Users className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                </div>
                <div className="mt-1.5 text-lg font-bold font-mono tabular-nums text-slate-900 dark:text-slate-100">
                  {activeUsersCount !== null ? activeUsersCount : '—'}
                </div>
                <div className="text-[10px] font-medium text-slate-500 dark:text-slate-400 mt-0.5">
                  {totalUsersCount !== null ? `dari ${totalUsersCount} total akun` : 'Khusus Owner / Admin'}
                </div>
              </button>
            )}

            {canViewUsersPos && (
              <button
                type="button"
                onClick={() => setActiveTab('users_pos')}
                className={`text-left p-3.5 rounded-xl border transition-all cursor-pointer ${
                  resolvedActiveTab === 'users_pos'
                    ? 'bg-emerald-50/70 border-emerald-300 dark:bg-emerald-950/30 dark:border-emerald-700/70'
                    : isLight
                    ? 'bg-slate-50/60 border-slate-200 hover:border-emerald-300 hover:bg-white'
                    : 'bg-[#06100D]/70 border-[#1A312A]/80 hover:border-emerald-700/60'
                }`}
              >
                <div className="flex items-center justify-between text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                  <span>POS &amp; QRIS NMID</span>
                  <MonitorSmartphone className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                </div>
                <div className="mt-1.5 text-lg font-bold font-mono tabular-nums text-slate-900 dark:text-slate-100">
                  {posDevices.length}
                </div>
                <div className="text-[10px] font-medium text-emerald-700 dark:text-emerald-400 mt-0.5">
                  {configuredQrisDevicesCount} QRIS NMID terpasang
                </div>
              </button>
            )}
          </div>
        )}

        {/* Permitted Domains Horizontal Segmented Pill Bar */}
        {tabs.length > 0 ? (
          <div
            role="tablist"
            aria-label="Navigasi Master Data"
            className={`p-1.5 rounded-2xl border flex items-center gap-1.5 overflow-x-auto no-scrollbar ${
              isLight
                ? 'bg-slate-100/90 border-slate-200'
                : 'bg-[#06100D] border-[#1A312A]/80'
            }`}
          >
            {tabs.map((tab) => {
              const Icon = tab.icon;
              const isActive = resolvedActiveTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={isActive}
                  data-testid={`master-data-tab-${tab.id}`}
                  onClick={() => setActiveTab(tab.id)}
                  className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs whitespace-nowrap shrink-0 transition-all cursor-pointer ${
                    isActive
                      ? 'bg-emerald-700 text-white font-bold shadow-xs'
                      : isLight
                      ? 'text-slate-600 hover:bg-white hover:text-slate-900 font-medium'
                      : 'text-slate-300 hover:bg-[#0F1F1B] hover:text-white font-medium'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5 shrink-0" />
                  <span>{tab.label}</span>
                  {tab.badge !== undefined && (
                    <span
                      className={`px-1.5 py-0.2 rounded-full text-[10px] font-mono font-bold tabular-nums ${
                        isActive
                          ? 'bg-white/20 text-white'
                          : isLight
                          ? 'bg-slate-200/80 text-slate-700'
                          : 'bg-[#132822] text-slate-300'
                      }`}
                    >
                      {tab.badge}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        ) : (
          <div className="p-4 rounded-xl border border-amber-200 bg-amber-50 text-amber-900 dark:border-amber-800/50 dark:bg-amber-950/30 dark:text-amber-200 text-xs flex items-center gap-2">
            <Lock className="w-4 h-4 shrink-0 text-amber-600" />
            <span>Akun Anda tidak memiliki izin View pada domain Master Data mana pun. Hubungi Owner / Super Admin untuk penyesuaian hak akses.</span>
          </div>
        )}
      </div>

      {/* =================================================================== */}
      {/* TAB 1: PERUSAHAAN & CABANG */}
      {/* =================================================================== */}
      {resolvedActiveTab === 'companies_branches' && (
        <SettingsModule
          theme={theme}
          activeStaffSession={activeStaffSession}
          chartOfAccounts={chartOfAccounts}
          storeOutlets={storeOutlets}
          warehouseZones={warehouseZones}
          inventoryTiers={inventoryTiers}
          standaloneMode="master_data"
          masterDataSection="companies_branches"
          externalActionTrigger={settingsActionTrigger}
          activeModules={activeModules}
          onShowToast={onShowToast}
          onRefreshData={handleRefreshAll}
          onTrialGovernanceUpdated={onTrialGovernanceUpdated}
          onErpSettingsUpdated={onErpSettingsUpdated}
        />
      )}

      {/* =================================================================== */}
      {/* TAB 2: GUDANG & RAK */}
      {/* =================================================================== */}
      {resolvedActiveTab === 'warehouses_racks' && (
        <div className="space-y-4">
          <div className={`${cardSurface} px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3`}>
            <div>
              <h2 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                Setup Gudang, Zona Penyimpanan &amp; Struktur Rak (FEFO)
              </h2>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                Konfigurasi rak fisik per cabang/zona suhu serta aturan routing put-away &amp; bin lokasi.
              </p>
            </div>
            <div className="inline-flex items-center gap-1 p-1 rounded-xl bg-slate-100 dark:bg-[#06100D] border border-slate-200 dark:border-[#1A312A]/80 shrink-0">
              <button
                type="button"
                onClick={() => setWarehouseSubView('racks')}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
                  warehouseSubView === 'racks'
                    ? 'bg-emerald-700 text-white shadow-2xs'
                    : 'text-slate-600 dark:text-slate-300 hover:text-slate-900'
                }`}
              >
                Denah &amp; Rak Cabang
              </button>
              <button
                type="button"
                onClick={() => setWarehouseSubView('routing')}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
                  warehouseSubView === 'routing'
                    ? 'bg-emerald-700 text-white shadow-2xs'
                    : 'text-slate-600 dark:text-slate-300 hover:text-slate-900'
                }`}
              >
                Routing &amp; Lokasi Bin ({warehouseBinsState.length})
              </button>
            </div>
          </div>

          {warehouseSubView === 'racks' ? (
            <WarehouseRackSetupPanel
              theme={theme}
              activeStaffSession={activeStaffSession}
              storeOutlets={storeOutlets}
              selectedOutletFilter={selectedOutletFilter}
              inventory={inventory}
              batches={batches}
              readOnly={!canMutateRacks}
              onRefreshAll={handleRefreshAll}
              onShowToast={onShowToast}
            />
          ) : (
            <WarehouseRoutingSettingsTab
              theme={theme}
              settings={enterpriseSettingsState}
              bins={warehouseBinsState}
              routes={warehouseRoutesState}
              inventoryTiers={inventoryTiers}
              isReadOnly={!canMutateRacks}
              onUpdateSettings={handleUpdateEnterpriseSettings}
              onRefreshBins={handleRefreshBins}
              onRefreshRoutes={handleRefreshRoutes}
              onShowToast={onShowToast}
            />
          )}
        </div>
      )}

      {/* =================================================================== */}
      {/* TAB 3: PRODUK & SKU */}
      {/* =================================================================== */}
      {resolvedActiveTab === 'products_sku' && (
        <div className="space-y-5">
          {/* Katalog SKU Master Table */}
          <div className={`${cardSurface} p-5 sm:p-6 space-y-4`}>
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
              <div>
                <h2 className="text-sm font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
                  <Package className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                  <span>Direktori Katalog Produk &amp; SKU ({inventory.length} SKU)</span>
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  Daftar produk aktif toko, harga jual, kategori pajak, konversi UOM, dan zona simpan. Tambahkan SKU baru secara manual atau impor massal CSV/XLSX di panel bawah.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <div className="relative">
                  <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={skuSearch}
                    onChange={(e) => setSkuSearch(e.target.value)}
                    placeholder="Cari SKU, nama produk, atau barcode..."
                    className={`pl-8 pr-3 py-1.5 text-xs rounded-xl border w-60 ${inputSurface}`}
                  />
                </div>
                <select
                  value={skuCategoryFilter}
                  onChange={(e) => setSkuCategoryFilter(e.target.value)}
                  className={`px-3 py-1.5 text-xs rounded-xl border cursor-pointer ${inputSurface}`}
                >
                  <option value="ALL">Semua Kategori ({uniqueCategories.length})</option>
                  {uniqueCategories.map((cat) => (
                    <option key={cat} value={cat}>
                      {cat}
                    </option>
                  ))}
                </select>
                <select
                  value={skuChannelFilter}
                  onChange={(e) => setSkuChannelFilter(e.target.value as 'ALL' | 'B2C' | 'B2B' | 'BOTH')}
                  className={`px-3 py-1.5 text-xs rounded-xl border cursor-pointer ${inputSurface}`}
                >
                  <option value="ALL">Semua Kanal</option>
                  <option value="BOTH">B2C + B2B</option>
                  <option value="B2C">Retail (B2C)</option>
                  <option value="B2B">Wholesale (B2B)</option>
                </select>
              </div>
            </div>

            <div className="overflow-x-auto rounded-xl border border-slate-200 dark:border-[#1A312A]/80">
              <table className="w-full text-left text-xs min-w-[780px]">
                <thead>
                  <tr
                    className={`border-b text-[10px] font-bold uppercase tracking-wider ${
                      isLight
                        ? 'bg-slate-50 text-slate-500 border-slate-200'
                        : 'bg-[#06100D] text-slate-400 border-[#1A312A]/80'
                    }`}
                  >
                    <th className="py-3 px-3.5">SKU &amp; Barcode</th>
                    <th className="py-3 px-3">Nama Produk &amp; UOM</th>
                    <th className="py-3 px-3">Kategori &amp; Zona</th>
                    <th className="py-3 px-3 text-center">Kanal</th>
                    <th className="py-3 px-3 text-right">Harga Jual{canViewValuation ? ' / HPP' : ''}</th>
                    <th className="py-3 px-3 text-right">Stok Total</th>
                    <th className="py-3 px-3.5 text-center">Status</th>
                  </tr>
                </thead>
                <tbody className={`divide-y ${isLight ? 'divide-slate-100' : 'divide-[#1A312A]/80'}`}>
                  {filteredSkus.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="py-10 px-4 text-center text-xs text-slate-500 dark:text-slate-400">
                        {inventory.length === 0 ? (
                          <div className="space-y-2">
                            <p className="font-semibold text-slate-700 dark:text-slate-200">
                              Katalog produk masih kosong.
                            </p>
                            <p>
                              Klik tombol &quot;Tambah SKU Manual&quot; atau unggah file CSV/XLSX pada form di bawah untuk mendaftarkan produk pertama.
                            </p>
                          </div>
                        ) : (
                          'Tidak ada SKU yang cocok dengan filter pencarian saat ini.'
                        )}
                      </td>
                    </tr>
                  ) : (
                    (showAllSkus ? filteredSkus : filteredSkus.slice(0, 20)).map((item) => {
                      const hasStock = Number(item.currentStock || 0) > 0;
                      const zone = String(item.storageType || 'ambient').toUpperCase();
                      return (
                        <tr
                          key={item.sku}
                          className={isLight ? 'hover:bg-slate-50/80' : 'hover:bg-[#0B1714]/60'}
                        >
                          <td className="py-3 px-3.5">
                            <div className="font-mono font-bold text-emerald-700 dark:text-emerald-400">
                              {item.sku}
                            </div>
                            {item.barcode && (
                              <div className="font-mono text-[10px] text-slate-400">{item.barcode}</div>
                            )}
                          </td>
                          <td className="py-3 px-3">
                            <div className="font-semibold text-slate-900 dark:text-slate-100">
                              {item.productName}
                            </div>
                            <div className="text-[10px] text-slate-500 dark:text-slate-400 flex items-center gap-1.5 mt-0.5">
                              <span>Unit dasar: {item.unit}</span>
                              {item.uomConversion && (
                                <span className="px-1.5 py-0.2 rounded bg-indigo-50 text-indigo-700 dark:bg-indigo-950/40 dark:text-indigo-300 font-semibold">
                                  1 {item.uomConversion.wholesaleUnitLabel} = {item.uomConversion.unitsPerCarton} {item.unit}
                                </span>
                              )}
                            </div>
                          </td>
                          <td className="py-3 px-3">
                            <span className="px-2 py-0.5 rounded-md text-[10px] font-semibold bg-slate-100 text-slate-700 dark:bg-[#06100D] dark:text-slate-300">
                              {item.category}
                            </span>
                            <div className="font-mono text-[10px] text-slate-400 mt-0.5">{zone}</div>
                          </td>
                          <td className="py-3 px-3 text-center">
                            <span className="px-2 py-0.5 rounded-md text-[10px] font-bold bg-sky-50 text-sky-700 border border-sky-200 dark:bg-sky-950/40 dark:text-sky-300 dark:border-sky-800/50">
                              {item.salesChannel || 'BOTH'}
                            </span>
                          </td>
                          <td className="py-3 px-3 text-right font-mono tabular-nums">
                            <div className="font-bold text-slate-900 dark:text-slate-100">
                              {formatIDR(item.sellingPrice || 0)}
                            </div>
                            {canViewValuation && (
                              <div className="text-[10px] text-slate-500 dark:text-slate-400">
                                HPP {formatIDR(item.wacUnitCost ?? item.unitCost ?? 0)}
                              </div>
                            )}
                          </td>
                          <td className="py-3 px-3 text-right font-mono font-bold tabular-nums">
                            {Number(item.currentStock || 0).toLocaleString('id-ID')} {item.unit}
                          </td>
                          <td className="py-3 px-3.5 text-center whitespace-nowrap">
                            <span
                              className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold border ${
                                hasStock
                                  ? 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-300 dark:border-emerald-800/60'
                                  : 'bg-slate-100 text-slate-600 border-slate-200 dark:bg-slate-800/60 dark:text-slate-300 dark:border-slate-700'
                              }`}
                            >
                              {hasStock ? 'Aktif' : 'Stok Kosong'}
                            </span>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>

            {filteredSkus.length > 20 && (
              <div className="flex items-center justify-between pt-1 text-xs text-slate-500 dark:text-slate-400">
                <span>
                  Menampilkan {showAllSkus ? filteredSkus.length : 20} dari {filteredSkus.length} SKU
                </span>
                <button
                  type="button"
                  onClick={() => setShowAllSkus((v) => !v)}
                  className="font-semibold text-emerald-700 dark:text-emerald-400 hover:underline cursor-pointer"
                >
                  {showAllSkus ? 'Ringkas menjadi 20 baris' : `Tampilkan semua (${filteredSkus.length} SKU)`}
                </button>
              </div>
            )}
          </div>

          {/* Embedded Manual Entry & Bulk CSV/XLSX Import Workspace */}
          <div ref={skuImportSectionRef}>
            <SettingsModule
              theme={theme}
              activeStaffSession={activeStaffSession}
              chartOfAccounts={chartOfAccounts}
              storeOutlets={storeOutlets}
              warehouseZones={warehouseZones}
              inventoryTiers={inventoryTiers}
              standaloneMode="import_opname"
              opnameSectionMode="stock_adjustment"
              externalActionTrigger={settingsActionTrigger}
              activeModules={activeModules}
              onShowToast={onShowToast}
              onRefreshData={handleRefreshAll}
            />
          </div>
        </div>
      )}

      {/* =================================================================== */}
      {/* TAB 4: SUPPLIER / VENDOR */}
      {/* =================================================================== */}
      {resolvedActiveTab === 'suppliers' && (
        <div className={`${cardSurface} p-5 sm:p-6 space-y-4`} data-testid="master-suppliers-panel">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 pb-3 border-b border-slate-100 dark:border-[#1A312A]/80">
            <div>
              <h2 className="text-sm font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
                <Truck className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                <span>Master Supplier / Vendor ({suppliers.length} Vendor)</span>
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Daftar pemasok barang dagang, termin pembayaran default (COD/Net), NPWP/NIK, dan status konsinyasi yang langsung terhubung ke Purchase Order.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={supplierSearch}
                  onChange={(e) => setSupplierSearch(e.target.value)}
                  placeholder="Cari kode, nama vendor, NPWP, telepon..."
                  className={`pl-8 pr-3 py-1.5 text-xs rounded-xl border w-60 ${inputSurface}`}
                />
              </div>
              <select
                value={supplierStatusFilter}
                onChange={(e) => setSupplierStatusFilter(e.target.value as 'ALL' | 'ACTIVE' | 'INACTIVE')}
                className={`px-3 py-1.5 text-xs rounded-xl border cursor-pointer ${inputSurface}`}
              >
                <option value="ALL">Semua Status</option>
                <option value="ACTIVE">Aktif</option>
                <option value="INACTIVE">Nonaktif</option>
              </select>
              <select
                value={supplierTypeFilter}
                onChange={(e) => setSupplierTypeFilter(e.target.value as 'ALL' | 'REGULAR' | 'CONSIGNMENT')}
                className={`px-3 py-1.5 text-xs rounded-xl border cursor-pointer ${inputSurface}`}
              >
                <option value="ALL">Semua Tipe</option>
                <option value="REGULAR">Pembelian Putus (Reguler)</option>
                <option value="CONSIGNMENT">Konsinyasi</option>
              </select>
            </div>
          </div>

          {!canManageSuppliers && (
            <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-amber-900 dark:bg-amber-950/30 dark:border-amber-800/50 dark:text-amber-200 flex items-center gap-2 text-xs">
              <Lock className="w-4 h-4 shrink-0 text-amber-600" />
              <span>Mode Lihat Saja: Penambahan &amp; perubahan data supplier hanya untuk Owner atau Purchasing (Procurement Create/Edit).</span>
            </div>
          )}

          <div className="overflow-x-auto rounded-xl border border-slate-200 dark:border-[#1A312A]/80">
            <table className="w-full text-left text-xs min-w-[820px]">
              <thead>
                <tr
                  className={`border-b text-[10px] font-bold uppercase tracking-wider ${
                    isLight
                      ? 'bg-slate-50 text-slate-500 border-slate-200'
                      : 'bg-[#06100D] text-slate-400 border-[#1A312A]/80'
                  }`}
                >
                  <th className="py-3 px-3.5">Kode</th>
                  <th className="py-3 px-3">Nama Supplier &amp; NPWP/NIK</th>
                  <th className="py-3 px-3">Kontak &amp; Alamat</th>
                  <th className="py-3 px-3 text-center">Termin &amp; Tipe</th>
                  <th className="py-3 px-3 text-center">Status</th>
                  <th className="py-3 px-3.5 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className={`divide-y ${isLight ? 'divide-slate-100' : 'divide-[#1A312A]/80'}`}>
                {filteredSuppliers.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="py-12 px-4 text-center text-xs text-slate-500 dark:text-slate-400">
                      {suppliers.length === 0 ? (
                        <div className="space-y-3">
                          <p className="font-semibold text-slate-700 dark:text-slate-200">
                            Belum ada Supplier / Vendor terdaftar.
                          </p>
                          {canManageSuppliers && (
                            <button
                              type="button"
                              onClick={openCreateSupplierModal}
                              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold cursor-pointer"
                            >
                              <Plus className="w-3.5 h-3.5" />
                              <span>Tambah Supplier Pertama</span>
                            </button>
                          )}
                        </div>
                      ) : (
                        'Tidak ada supplier yang sesuai dengan filter pencarian saat ini.'
                      )}
                    </td>
                  </tr>
                ) : (
                  filteredSuppliers.map((sup) => (
                    <tr
                      key={sup.id}
                      className={isLight ? 'hover:bg-slate-50/80' : 'hover:bg-[#0B1714]/60'}
                    >
                      <td className="py-3 px-3.5 font-mono font-bold text-emerald-700 dark:text-emerald-400 whitespace-nowrap">
                        {sup.code}
                      </td>
                      <td className="py-3 px-3">
                        <div className="font-bold text-slate-900 dark:text-slate-100">{sup.name}</div>
                        <div className="font-mono text-[10px] text-slate-400 mt-0.5">
                          {sup.npwpNik ? `NPWP/NIK: ${sup.npwpNik}` : 'NPWP/NIK belum diisi'}
                        </div>
                      </td>
                      <td className="py-3 px-3">
                        <div className="text-slate-700 dark:text-slate-200 font-mono text-[11px]">
                          {sup.phone || '-'} {sup.email ? `· ${sup.email}` : ''}
                        </div>
                        <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate max-w-xs">
                          {sup.address || 'Alamat belum dilengkapi'}
                        </div>
                      </td>
                      <td className="py-3 px-3 text-center whitespace-nowrap">
                        <span className="px-2 py-0.5 rounded-md text-[10px] font-bold bg-indigo-50 text-indigo-700 border border-indigo-200 dark:bg-indigo-950/40 dark:text-indigo-300 dark:border-indigo-800/50">
                          {sup.defaultPaymentTerms}
                        </span>
                        {sup.isConsignment && (
                          <span className="ml-1.5 px-2 py-0.5 rounded-md text-[10px] font-bold bg-amber-50 text-amber-700 border border-amber-200 dark:bg-amber-950/40 dark:text-amber-300 dark:border-amber-800/50">
                            Konsinyasi
                          </span>
                        )}
                      </td>
                      <td className="py-3 px-3 text-center whitespace-nowrap">
                        <span
                          className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold border ${
                            sup.isActive !== false
                              ? 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-300 dark:border-emerald-800/60'
                              : 'bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-950/40 dark:text-rose-300 dark:border-rose-800/60'
                          }`}
                        >
                          {sup.isActive !== false ? 'Aktif' : 'Nonaktif'}
                        </span>
                      </td>
                      <td className="py-3 px-3.5 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1.5 justify-end">
                          <button
                            type="button"
                            disabled={!canManageSuppliers}
                            onClick={() => openEditSupplierModal(sup)}
                            className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-semibold border transition-all cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed ${
                              isLight
                                ? 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
                                : 'bg-[#06100D] border-[#1A312A] text-slate-200 hover:bg-[#132822]'
                            }`}
                          >
                            <Edit3 className="w-3 h-3" />
                            <span>Edit</span>
                          </button>
                          <button
                            type="button"
                            disabled={!canManageSuppliers}
                            onClick={() => void handleToggleSupplierActive(sup)}
                            className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-semibold border transition-all cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed ${
                              sup.isActive !== false
                                ? 'border-rose-200 text-rose-700 hover:bg-rose-50 dark:border-rose-800/50 dark:text-rose-300 dark:hover:bg-rose-950/40'
                                : 'border-emerald-200 text-emerald-700 hover:bg-emerald-50 dark:border-emerald-800/50 dark:text-emerald-300 dark:hover:bg-emerald-950/40'
                            }`}
                          >
                            {sup.isActive !== false ? 'Nonaktifkan' : 'Aktifkan'}
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* =================================================================== */}
      {/* TAB 5: PELANGGAN B2B WHOLESALE */}
      {/* =================================================================== */}
      {resolvedActiveTab === 'b2b_customers' && (
        <div className={`${cardSurface} p-5 sm:p-6 space-y-4`} data-testid="master-b2b-panel">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 pb-3 border-b border-slate-100 dark:border-[#1A312A]/80">
            <div>
              <h2 className="text-sm font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
                <Briefcase className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                <span>Direktori Pelanggan Wholesale B2B ({b2bCustomers.length} Akun)</span>
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Kelola pelanggan toko eceran, agen grosir, dan HORECA beserta plafon kredit (Credit Limit), termin pembayaran, dan status pembekuan piutang.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={b2bSearch}
                  onChange={(e) => setB2bSearch(e.target.value)}
                  placeholder="Cari nama toko/PT, PIC, NPWP, telepon..."
                  className={`pl-8 pr-3 py-1.5 text-xs rounded-xl border w-60 ${inputSurface}`}
                />
              </div>
              <select
                value={b2bTierFilter}
                onChange={(e) => setB2bTierFilter(e.target.value)}
                className={`px-3 py-1.5 text-xs rounded-xl border cursor-pointer ${inputSurface}`}
              >
                <option value="ALL">Semua Segmen</option>
                <option value="warung_retailer">Warung / Toko Eceran</option>
                <option value="agen_grosir">Agen Grosir</option>
                <option value="horeca">HORECA</option>
              </select>
              <select
                value={b2bStatusFilter}
                onChange={(e) => setB2bStatusFilter(e.target.value)}
                className={`px-3 py-1.5 text-xs rounded-xl border cursor-pointer ${inputSurface}`}
              >
                <option value="ALL">Semua Status</option>
                <option value="ACTIVE">Aktif</option>
                <option value="CREDIT_LOCKED">Kredit Dibekukan</option>
                <option value="SUSPENDED">Ditangguhkan</option>
              </select>
            </div>
          </div>

          {(!canCreateB2BCustomer || !canEditB2BCredit) && (
            <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-amber-900 dark:bg-amber-950/30 dark:border-amber-800/50 dark:text-amber-200 flex items-center gap-2 text-xs">
              <ShieldCheck className="w-4 h-4 shrink-0 text-amber-600" />
              <span>
                {!canCreateB2BCustomer
                  ? 'Mode Lihat Saja: Penambahan & tata kelola kredit B2B khusus Owner / Finance Manager.'
                  : 'Pembuatan pelanggan B2B aktif. Perubahan plafon kredit & pembekuan status khusus Owner / Finance Manager.'}
              </span>
            </div>
          )}

          <div className="overflow-x-auto rounded-xl border border-slate-200 dark:border-[#1A312A]/80">
            <table className="w-full text-left text-xs min-w-[920px]">
              <thead>
                <tr
                  className={`border-b text-[10px] font-bold uppercase tracking-wider ${
                    isLight
                      ? 'bg-slate-50 text-slate-500 border-slate-200'
                      : 'bg-[#06100D] text-slate-400 border-[#1A312A]/80'
                  }`}
                >
                  <th className="py-3 px-3.5">Perusahaan &amp; Kode</th>
                  <th className="py-3 px-3">Segmen &amp; PIC</th>
                  <th className="py-3 px-3 text-right">Plafon &amp; Piutang (AR)</th>
                  <th className="py-3 px-3 text-center">Termin Diizinkan</th>
                  <th className="py-3 px-3 text-center">Status Kredit</th>
                  <th className="py-3 px-3.5 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className={`divide-y ${isLight ? 'divide-slate-100' : 'divide-[#1A312A]/80'}`}>
                {filteredB2BCustomers.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="py-12 px-4 text-center text-xs text-slate-500 dark:text-slate-400">
                      {b2bCustomers.length === 0 ? (
                        <div className="space-y-3">
                          <p className="font-semibold text-slate-700 dark:text-slate-200">
                            Belum ada pelanggan B2B wholesale terdaftar.
                          </p>
                          {canCreateB2BCustomer && (
                            <button
                              type="button"
                              onClick={openCreateB2BModal}
                              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold cursor-pointer"
                            >
                              <Plus className="w-3.5 h-3.5" />
                              <span>Tambah Pelanggan B2B Pertama</span>
                            </button>
                          )}
                        </div>
                      ) : (
                        'Tidak ada pelanggan B2B yang sesuai dengan filter pencarian.'
                      )}
                    </td>
                  </tr>
                ) : (
                  filteredB2BCustomers.map((cust) => {
                    const limit = Math.max(0, Number(cust.creditLimit || 0));
                    const ar = Math.max(0, Number(cust.outstandingAR || 0));
                    const utilizationPct = limit > 0 ? Math.min(100, Math.round((ar / limit) * 100)) : 0;
                    const isActive = cust.status === 'ACTIVE';
                    return (
                      <tr
                        key={cust.id}
                        className={isLight ? 'hover:bg-slate-50/80' : 'hover:bg-[#0B1714]/60'}
                      >
                        <td className="py-3 px-3.5">
                          <div className="flex items-center gap-1.5">
                            {cust.code && (
                              <span className="font-mono text-[10px] font-bold px-1.5 py-0.5 rounded bg-slate-100 dark:bg-[#06100D] text-slate-700 dark:text-slate-300">
                                {cust.code}
                              </span>
                            )}
                            <span className="font-bold text-slate-900 dark:text-slate-100">
                              {cust.companyName || cust.name}
                            </span>
                          </div>
                          <div className="text-[10px] text-slate-400 mt-0.5 truncate max-w-xs">
                            {cust.npwp || cust.nik ? `NPWP/NIK: ${cust.npwp || cust.nik} · ` : ''}
                            {cust.address || 'Alamat belum dilengkapi'}
                          </div>
                        </td>
                        <td className="py-3 px-3">
                          <div className="font-semibold text-slate-800 dark:text-slate-200">
                            {cust.tierLabel || B2B_TIER_LABELS[cust.tier] || cust.tier}
                          </div>
                          <div className="text-[11px] text-slate-500 dark:text-slate-400">
                            {cust.contactPerson || '-'} {cust.phone ? `· ${cust.phone}` : ''}
                          </div>
                        </td>
                        <td className="py-3 px-3 text-right font-mono tabular-nums">
                          <div className="font-bold text-slate-900 dark:text-slate-100">
                            Limit {formatIDR(limit)}
                          </div>
                          <div className="text-[10px] text-slate-500 dark:text-slate-400">
                            Terpakai {formatIDR(ar)} · Sisa {formatIDR(cust.availableCredit ?? Math.max(0, limit - ar))}
                          </div>
                          <div className="w-full h-1.5 rounded-full bg-slate-100 dark:bg-[#06100D] overflow-hidden mt-1">
                            <div
                              className={`h-full rounded-full ${
                                utilizationPct >= 90
                                  ? 'bg-rose-500'
                                  : utilizationPct >= 70
                                  ? 'bg-amber-500'
                                  : 'bg-emerald-600'
                              }`}
                              style={{ width: `${utilizationPct}%` }}
                            />
                          </div>
                        </td>
                        <td className="py-3 px-3 text-center">
                          <div className="inline-flex flex-wrap justify-center gap-1 max-w-[160px]">
                            {(cust.paymentTermsAllowed || ['cash']).map((term) => (
                              <span
                                key={term}
                                className="px-1.5 py-0.5 rounded text-[10px] font-mono font-bold uppercase bg-slate-100 text-slate-700 dark:bg-[#06100D] dark:text-slate-300"
                              >
                                {term}
                              </span>
                            ))}
                          </div>
                        </td>
                        <td className="py-3 px-3 text-center whitespace-nowrap">
                          <span
                            className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold border ${
                              isActive
                                ? 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-300 dark:border-emerald-800/60'
                                : cust.status === 'CREDIT_LOCKED'
                                ? 'bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-950/40 dark:text-rose-300 dark:border-rose-800/60'
                                : 'bg-slate-100 text-slate-600 border-slate-200 dark:bg-slate-800/60 dark:text-slate-300 dark:border-slate-700'
                            }`}
                          >
                            {isActive ? 'Aktif' : cust.status === 'CREDIT_LOCKED' ? 'Kredit Dibekukan' : 'Nonaktif'}
                          </span>
                        </td>
                        <td className="py-3 px-3.5 text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-1.5 justify-end">
                            <button
                              type="button"
                              disabled={!canEditB2BCredit}
                              onClick={() => openEditB2BModal(cust)}
                              className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-semibold border transition-all cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed ${
                                isLight
                                  ? 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
                                  : 'bg-[#06100D] border-[#1A312A] text-slate-200 hover:bg-[#132822]'
                              }`}
                            >
                              <Edit3 className="w-3 h-3" />
                              <span>Plafon</span>
                            </button>
                            <button
                              type="button"
                              disabled={!canEditB2BCredit || togglingB2BId === cust.id}
                              onClick={() => void handleToggleB2BFreeze(cust)}
                              className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-semibold border transition-all cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed ${
                                isActive
                                  ? 'border-rose-200 text-rose-700 hover:bg-rose-50 dark:border-rose-800/50 dark:text-rose-300 dark:hover:bg-rose-950/40'
                                  : 'border-emerald-200 text-emerald-700 hover:bg-emerald-50 dark:border-emerald-800/50 dark:text-emerald-300 dark:hover:bg-emerald-950/40'
                              }`}
                            >
                              {isActive ? (
                                <>
                                  <XCircle className="w-3 h-3" />
                                  <span>Bekukan</span>
                                </>
                              ) : (
                                <>
                                  <CheckCircle2 className="w-3 h-3" />
                                  <span>Aktifkan</span>
                                </>
                              )}
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* =================================================================== */}
      {/* TAB 6: AKUNTANSI & PAJAK */}
      {/* =================================================================== */}
      {resolvedActiveTab === 'accounting_tax' && (
        <div className="space-y-5">
          <SettingsModule
            theme={theme}
            activeStaffSession={activeStaffSession}
            chartOfAccounts={chartOfAccounts}
            storeOutlets={storeOutlets}
            warehouseZones={warehouseZones}
            inventoryTiers={inventoryTiers}
            standaloneMode="master_data"
            masterDataSection="coa"
            externalActionTrigger={settingsActionTrigger}
            activeModules={activeModules}
            onShowToast={onShowToast}
            onRefreshData={handleRefreshAll}
          />
          <IndonesianTaxRulesPanel
            theme={theme}
            canEdit={isOwner}
            enableB2BFeatures={enterpriseSettingsState.erpSettings?.enableB2BFeatures === true}
            onShowToast={onShowToast}
          />
        </div>
      )}

      {/* =================================================================== */}
      {/* TAB 7: USER, RBAC & POS */}
      {/* =================================================================== */}
      {resolvedActiveTab === 'users_pos' && (
        <SettingsModule
          theme={theme}
          activeStaffSession={activeStaffSession}
          chartOfAccounts={chartOfAccounts}
          storeOutlets={storeOutlets}
          warehouseZones={warehouseZones}
          inventoryTiers={inventoryTiers}
          standaloneMode="master_data"
          masterDataSection="users_pos"
          externalActionTrigger={settingsActionTrigger}
          activeModules={activeModules}
          onShowToast={onShowToast}
          onRefreshData={handleRefreshAll}
        />
      )}

      {/* =================================================================== */}
      {/* MODAL: CREATE / EDIT SUPPLIER */}
      {/* =================================================================== */}
      {isSupplierModalOpen &&
        createPortal(
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4">
            <div
              data-testid="supplier-create-modal"
              className={`w-full max-w-xl rounded-2xl border shadow-2xl overflow-hidden flex flex-col max-h-[90vh] ${
                isLight ? 'bg-white border-slate-200 text-slate-900' : 'bg-[#0B1714] border-[#1A312A] text-slate-100'
              }`}
            >
              <div className="px-5 py-4 border-b border-slate-200 dark:border-[#1A312A] flex items-center justify-between gap-3">
                <div>
                  <h3 className="text-sm font-bold flex items-center gap-2">
                    <Truck className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                    <span>{editingSupplier ? `Edit Supplier — ${editingSupplier.name}` : 'Tambah Supplier Baru'}</span>
                  </h3>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                    Lengkapi data vendor untuk kebutuhan Purchase Order &amp; pelunasan hutang usaha.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setIsSupplierModalOpen(false)}
                  className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <form onSubmit={handleSaveSupplier} className="p-5 overflow-y-auto space-y-4">
                {supError && (
                  <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 dark:bg-rose-950/40 dark:border-rose-800/50 dark:text-rose-200 text-xs">
                    {supError}
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
                  <div>
                    <label className={labelClass}>Kode Supplier</label>
                    <input
                      type="text"
                      value={supCode}
                      onChange={(e) => setSupCode(e.target.value.toUpperCase())}
                      placeholder="Auto (mis. SUP-001)"
                      className={`w-full px-3 py-2 text-xs rounded-xl border font-mono uppercase ${inputSurface}`}
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label className={labelClass}>Nama Supplier / Perusahaan *</label>
                    <input
                      type="text"
                      required
                      value={supName}
                      onChange={(e) => setSupName(e.target.value)}
                      placeholder="e.g. PT Agro Segar Nusantara"
                      className={`w-full px-3 py-2 text-xs rounded-xl border ${inputSurface}`}
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
                  <div>
                    <label className={labelClass}>No. NPWP / NIK</label>
                    <input
                      type="text"
                      value={supNpwpNik}
                      onChange={(e) => setSupNpwpNik(e.target.value)}
                      placeholder="15-16 digit NPWP/NIK"
                      className={`w-full px-3 py-2 text-xs rounded-xl border font-mono ${inputSurface}`}
                    />
                  </div>
                  <div>
                    <label className={labelClass}>No. Telepon / WA</label>
                    <input
                      type="text"
                      value={supPhone}
                      onChange={(e) => setSupPhone(e.target.value)}
                      placeholder="08xx / +62 21..."
                      className={`w-full px-3 py-2 text-xs rounded-xl border font-mono ${inputSurface}`}
                    />
                  </div>
                  <div>
                    <label className={labelClass}>Email</label>
                    <input
                      type="email"
                      value={supEmail}
                      onChange={(e) => setSupEmail(e.target.value)}
                      placeholder="order@vendor.co.id"
                      className={`w-full px-3 py-2 text-xs rounded-xl border ${inputSurface}`}
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  <div>
                    <label className={labelClass}>Default Payment Terms</label>
                    <select
                      value={supPaymentTerms}
                      onChange={(e) =>
                        setSupPaymentTerms(e.target.value as SupplierMasterRecord['defaultPaymentTerms'])
                      }
                      className={`w-full px-3 py-2 text-xs rounded-xl border cursor-pointer ${inputSurface}`}
                    >
                      {SUPPLIER_PAYMENT_TERMS.map((term) => (
                        <option key={term} value={term}>
                          {term}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="flex flex-col justify-end gap-2 pb-1">
                    <label className="inline-flex items-center gap-2 text-xs font-semibold cursor-pointer">
                      <input
                        type="checkbox"
                        checked={supIsConsignment}
                        onChange={(e) => setSupIsConsignment(e.target.checked)}
                        className="w-4 h-4 rounded text-emerald-600"
                      />
                      <span>Vendor Konsinyasi (Bayar sesuai terjual)</span>
                    </label>
                    <label className="inline-flex items-center gap-2 text-xs font-semibold cursor-pointer">
                      <input
                        type="checkbox"
                        checked={supIsActive}
                        onChange={(e) => setSupIsActive(e.target.checked)}
                        className="w-4 h-4 rounded text-emerald-600"
                      />
                      <span>Status Supplier Aktif</span>
                    </label>
                  </div>
                </div>

                <div>
                  <label className={labelClass}>Alamat Lengkap</label>
                  <textarea
                    rows={2}
                    value={supAddress}
                    onChange={(e) => setSupAddress(e.target.value)}
                    placeholder="Jalan, Kecamatan, Kota, Provinsi"
                    className={`w-full px-3 py-2 text-xs rounded-xl border ${inputSurface}`}
                  />
                </div>

                <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-200 dark:border-[#1A312A]">
                  <button
                    type="button"
                    onClick={() => setIsSupplierModalOpen(false)}
                    className={`px-4 py-2 rounded-xl text-xs font-semibold border cursor-pointer ${
                      isLight
                        ? 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
                        : 'bg-[#06100D] border-[#1A312A] text-slate-300 hover:bg-[#132822]'
                    }`}
                  >
                    Batal
                  </button>
                  <button
                    type="submit"
                    disabled={isSavingSupplier}
                    className="px-4 py-2 rounded-xl text-xs font-bold bg-emerald-600 hover:bg-emerald-700 text-white shadow-xs disabled:opacity-50 cursor-pointer"
                  >
                    {isSavingSupplier ? 'Menyimpan...' : editingSupplier ? 'Simpan Perubahan' : 'Simpan Supplier'}
                  </button>
                </div>
              </form>
            </div>
          </div>,
          document.body
        )}

      {/* =================================================================== */}
      {/* MODAL: CREATE / EDIT PELANGGAN B2B */}
      {/* =================================================================== */}
      {isB2BModalOpen &&
        createPortal(
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4">
            <div
              data-testid="b2b-customer-create-modal"
              className={`w-full max-w-2xl rounded-2xl border shadow-2xl overflow-hidden flex flex-col max-h-[90vh] ${
                isLight ? 'bg-white border-slate-200 text-slate-900' : 'bg-[#0B1714] border-[#1A312A] text-slate-100'
              }`}
            >
              <div className="px-5 py-4 border-b border-slate-200 dark:border-[#1A312A] flex items-center justify-between gap-3">
                <div>
                  <h3 className="text-sm font-bold flex items-center gap-2">
                    <Briefcase className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                    <span>
                      {editingB2BCustomer
                        ? `Kelola Pelanggan B2B — ${editingB2BCustomer.companyName}`
                        : 'Tambah Pelanggan Wholesale B2B'}
                    </span>
                  </h3>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                    Atur identitas badan usaha/toko grosir, plafon kredit, dan termin pembayaran diizinkan.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setIsB2BModalOpen(false)}
                  className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <form onSubmit={handleSaveB2BCustomer} className="p-5 overflow-y-auto space-y-4">
                {b2bError && (
                  <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 dark:bg-rose-950/40 dark:border-rose-800/50 dark:text-rose-200 text-xs">
                    {b2bError}
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
                  <div>
                    <label className={labelClass}>Kode Pelanggan</label>
                    <input
                      type="text"
                      disabled={Boolean(editingB2BCustomer)}
                      value={b2bCode}
                      onChange={(e) => setB2bCode(e.target.value.toUpperCase())}
                      placeholder="Auto (B2B-xxx)"
                      className={`w-full px-3 py-2 text-xs rounded-xl border font-mono uppercase disabled:opacity-60 ${inputSurface}`}
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label className={labelClass}>Nama Perusahaan / Toko B2B *</label>
                    <input
                      type="text"
                      required
                      value={b2bCompanyName}
                      onChange={(e) => setB2bCompanyName(e.target.value)}
                      placeholder="e.g. Toko Sembako Berkah Jaya"
                      className={`w-full px-3 py-2 text-xs rounded-xl border ${inputSurface}`}
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
                  <div>
                    <label className={labelClass}>Segmen / Tier</label>
                    <select
                      value={b2bTier}
                      onChange={(e) => setB2bTier(e.target.value as B2BCustomerTier)}
                      className={`w-full px-3 py-2 text-xs rounded-xl border cursor-pointer ${inputSurface}`}
                    >
                      <option value="warung_retailer">Warung / Toko Eceran</option>
                      <option value="agen_grosir">Agen Grosir</option>
                      <option value="horeca">HORECA</option>
                    </select>
                  </div>
                  <div>
                    <label className={labelClass}>Cakupan Cabang</label>
                    <select
                      value={b2bBranchId}
                      onChange={(e) => setB2bBranchId(e.target.value)}
                      className={`w-full px-3 py-2 text-xs rounded-xl border cursor-pointer ${inputSurface}`}
                    >
                      <option value="ALL">Semua Cabang</option>
                      {storeOutlets.map((o) => (
                        <option key={o.storeId} value={o.storeId}>
                          {o.storeName}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className={labelClass}>Plafon Kredit (IDR)</label>
                    <CurrencyIdrInput
                      min={0}
                      max={1000000000}
                      value={b2bCreditLimit}
                      onChange={setB2bCreditLimit}
                      className={`w-full px-3 py-2 text-xs rounded-xl border font-mono ${inputSurface}`}
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
                  <div>
                    <label className={labelClass}>Nama PIC / Kontak</label>
                    <input
                      type="text"
                      value={b2bContactPerson}
                      onChange={(e) => setB2bContactPerson(e.target.value)}
                      placeholder="e.g. Bapak Hendra"
                      className={`w-full px-3 py-2 text-xs rounded-xl border ${inputSurface}`}
                    />
                  </div>
                  <div>
                    <label className={labelClass}>No. Telepon / WA</label>
                    <input
                      type="text"
                      value={b2bPhone}
                      onChange={(e) => setB2bPhone(e.target.value)}
                      placeholder="0812..."
                      className={`w-full px-3 py-2 text-xs rounded-xl border font-mono ${inputSurface}`}
                    />
                  </div>
                  <div>
                    <label className={labelClass}>NPWP / NIK</label>
                    <input
                      type="text"
                      value={b2bNpwp}
                      onChange={(e) => setB2bNpwp(e.target.value)}
                      placeholder="15-16 digit NPWP/NIK"
                      className={`w-full px-3 py-2 text-xs rounded-xl border font-mono ${inputSurface}`}
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  <div>
                    <label className={labelClass}>Email Tagihan</label>
                    <input
                      type="email"
                      value={b2bEmail}
                      onChange={(e) => setB2bEmail(e.target.value)}
                      placeholder="finance@mitra.co.id"
                      className={`w-full px-3 py-2 text-xs rounded-xl border ${inputSurface}`}
                    />
                  </div>
                  <div>
                    <label className={labelClass}>Nama Singkat / Alias Struk</label>
                    <input
                      type="text"
                      value={b2bName}
                      onChange={(e) => setB2bName(e.target.value)}
                      placeholder="Opsional (otomatis ikut nama perusahaan)"
                      className={`w-full px-3 py-2 text-xs rounded-xl border ${inputSurface}`}
                    />
                  </div>
                </div>

                <div>
                  <label className={labelClass}>Alamat Pengiriman &amp; Penagihan</label>
                  <textarea
                    rows={2}
                    value={b2bAddress}
                    onChange={(e) => setB2bAddress(e.target.value)}
                    placeholder="Alamat lengkap gudang atau toko pelanggan"
                    className={`w-full px-3 py-2 text-xs rounded-xl border ${inputSurface}`}
                  />
                </div>

                <div>
                  <label className={labelClass}>Termin Pembayaran Diizinkan</label>
                  <div className="flex flex-wrap gap-2">
                    {B2B_PAYMENT_TERM_OPTIONS.map((opt) => {
                      const selected = b2bTermsAllowed.includes(opt.id);
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => handleToggleB2BTerm(opt.id)}
                          className={`px-3 py-1.5 rounded-xl text-xs font-semibold border transition-all cursor-pointer ${
                            selected
                              ? 'bg-emerald-700 text-white border-emerald-700'
                              : isLight
                              ? 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50'
                              : 'bg-[#06100D] border-[#1A312A] text-slate-300 hover:bg-[#132822]'
                          }`}
                        >
                          {opt.label}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {editingB2BCustomer && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 pt-2 border-t border-slate-100 dark:border-[#1A312A]">
                    <div>
                      <label className={labelClass}>Status Kredit Pelanggan</label>
                      <select
                        value={b2bStatus}
                        onChange={(e) =>
                          setB2bStatus(e.target.value as 'ACTIVE' | 'CREDIT_LOCKED' | 'SUSPENDED')
                        }
                        className={`w-full px-3 py-2 text-xs rounded-xl border cursor-pointer ${inputSurface}`}
                      >
                        <option value="ACTIVE">Aktif</option>
                        <option value="CREDIT_LOCKED">Kredit Dibekukan</option>
                        <option value="SUSPENDED">Ditangguhkan</option>
                      </select>
                    </div>
                    {b2bStatus === 'CREDIT_LOCKED' && (
                      <div>
                        <label className={labelClass}>Alasan Pembekuan</label>
                        <input
                          type="text"
                          value={b2bLockReason}
                          onChange={(e) => setB2bLockReason(e.target.value)}
                          placeholder="e.g. Melebihi tempo faktur"
                          className={`w-full px-3 py-2 text-xs rounded-xl border ${inputSurface}`}
                        />
                      </div>
                    )}
                  </div>
                )}

                <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-200 dark:border-[#1A312A]">
                  <button
                    type="button"
                    onClick={() => setIsB2BModalOpen(false)}
                    className={`px-4 py-2 rounded-xl text-xs font-semibold border cursor-pointer ${
                      isLight
                        ? 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
                        : 'bg-[#06100D] border-[#1A312A] text-slate-300 hover:bg-[#132822]'
                    }`}
                  >
                    Batal
                  </button>
                  <button
                    type="submit"
                    disabled={isSavingB2B}
                    className="px-4 py-2 rounded-xl text-xs font-bold bg-emerald-600 hover:bg-emerald-700 text-white shadow-xs disabled:opacity-50 cursor-pointer"
                  >
                    {isSavingB2B
                      ? 'Menyimpan...'
                      : editingB2BCustomer
                      ? 'Simpan Perubahan B2B'
                      : 'Simpan Pelanggan B2B'}
                  </button>
                </div>
              </form>
            </div>
          </div>,
          document.body
        )}
    </div>
  );
};
