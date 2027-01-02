import React, { useState, useEffect } from 'react';
import { createPortal } from 'react-dom';
import type {
  EnterpriseSettingsConfig,
  WarehouseBinLocation,
  WarehouseMultiStepRoute,
  StoreInventoryStock,
} from '../../types/index.ts';
import { apiClient } from '../../services/apiClient';
import { useTranslation } from '../../i18n/I18nContext';
import {
  Boxes,
  Layers,
  MapPin,
  Plus,
  Save,
  CheckCircle2,
  RefreshCw,
  Search,
  ArrowRight,
  ShieldCheck,
  Thermometer,
  PackageCheck,
  Warehouse,
} from 'lucide-react';

interface WarehouseRoutingSettingsTabProps {
  theme: 'light' | 'dark';
  settings: EnterpriseSettingsConfig;
  bins: WarehouseBinLocation[];
  routes: WarehouseMultiStepRoute[];
  inventoryTiers: StoreInventoryStock[];
  isReadOnly?: boolean;
  onUpdateSettings: (updated: Partial<EnterpriseSettingsConfig>) => Promise<void>;
  onRefreshBins: () => void;
  onRefreshRoutes?: () => void;
  onShowToast: (title: string, message: string) => void;
}

export const WarehouseRoutingSettingsTab: React.FC<WarehouseRoutingSettingsTabProps> = ({
  theme,
  settings,
  bins,
  routes,
  inventoryTiers,
  isReadOnly = false,
  onUpdateSettings,
  onRefreshBins,
  onRefreshRoutes,
  onShowToast,
}) => {
  const { dict } = useTranslation();
  const wr = dict.warehouseRouting;
  const isLight = theme === 'light';

  // Config state
  const [config, setConfig] = useState(settings.warehouseRouting);
  const [isSavingConfig, setIsSavingConfig] = useState(false);

  useEffect(() => {
    setConfig(settings.warehouseRouting);
  }, [settings]);

  // Filter state
  const [zoneFilter, setZoneFilter] = useState<string>('ALL');
  const [statusFilter, setStatusFilter] = useState<string>('ALL');
  const [searchQuery, setSearchQuery] = useState<string>('');

  // Add Bin Modal
  const [isAddBinModalOpen, setIsAddBinModalOpen] = useState(false);
  const [isSubmittingBin, setIsSubmittingBin] = useState(false);
  const [newBinCode, setNewBinCode] = useState('');
  const [newRack, setNewRack] = useState('Chilled Rack A');
  const [newShelf, setNewShelf] = useState('Tier 1');
  const [newZoneId, setNewZoneId] = useState('WH-JKT-SEN-COLD');
  const [newBinType, setNewBinType] = useState<'COLD_CHUTE' | 'AMBIENT_SHELF' | 'SECURE_CAGE' | 'RECEIVING_DOCK'>('COLD_CHUTE');
  const [newCapacity, setNewCapacity] = useState<number>(60);
  const [newSku, setNewSku] = useState<string>('');

  const cardClass = `rounded-xl border transition-all ${
    isLight
      ? 'bg-white border-slate-200 shadow-xs hover:border-slate-300 text-slate-900'
      : 'bg-[#0B1714] border-[#1A312A]/80 shadow-xs hover:border-slate-700/80 text-slate-100'
  }`;

  const inputClass = `w-full px-3.5 py-2 text-xs rounded-xl border font-medium transition-all ${
    isLight
      ? 'bg-white border-slate-300 text-slate-900 placeholder:text-slate-400 focus:border-emerald-600 focus:ring-1 focus:ring-emerald-600'
      : 'bg-[#06100D] border-[#1A312A]/80 text-slate-100 placeholder:text-slate-500 focus:border-emerald-500 focus:ring-1 focus:ring-emerald-500'
  } focus:outline-hidden`;

  const labelClass = `block text-xs font-bold mb-1.5 ${isLight ? 'text-slate-800' : 'text-slate-200'} dark:text-slate-200`;

  const handleSaveSettings = async () => {
    setIsSavingConfig(true);
    try {
      await onUpdateSettings({ warehouseRouting: config });
      onShowToast(wr.toastSettingsSavedTitle, wr.toastSettingsSavedDesc);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      onShowToast(dict.common.error, msg);
    } finally {
      setIsSavingConfig(false);
    }
  };

  const handleCreateBin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isReadOnly) {
      onShowToast(wr.readOnlyTitle, wr.readOnlyDesc);
      return;
    }
    if (!newBinCode.trim()) {
      onShowToast(wr.toastValidationTitle, wr.toastBinRequiredDesc);
      return;
    }
    setIsSubmittingBin(true);
    try {
      const matchedTier = newSku ? inventoryTiers.find((t) => t.sku === newSku) : undefined;
      const res = await apiClient.createWarehouseBin({
        binCode: newBinCode.trim().toUpperCase(),
        rack: newRack,
        shelf: newShelf,
        zoneId: newZoneId,
        type: newBinType,
        capacityUnits: Number(newCapacity) || 60,
        currentSku: newSku || undefined,
        storeId: matchedTier?.storeId || 'store-jkt-senopati',
        storeName: matchedTier?.storeName || 'GroceMart Senopati Flagship',
      });
      if (res.success) {
        onShowToast(wr.toastBinRegisteredTitle, res.message);
        setIsAddBinModalOpen(false);
        setNewBinCode('');
        setNewSku('');
        onRefreshBins();
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      onShowToast(dict.common.error, msg);
    } finally {
      setIsSubmittingBin(false);
    }
  };

  const handleToggleRouteActive = async (rt: WarehouseMultiStepRoute) => {
    const nextActive = !(rt.active !== false);
    try {
      await apiClient.updateWarehouseRoute(rt.id, { active: nextActive });
      onShowToast(
        wr.toastRouteUpdatedTitle,
        `${rt.name} ${wr.toastRouteStatusMid} ${nextActive ? wr.toastRouteActive : wr.toastRoutePaused}.`
      );
      onRefreshRoutes?.();
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      onShowToast(dict.common.error, msg);
    }
  };

  const handleUpdateBinStatus = async (bin: WarehouseBinLocation, status: WarehouseBinLocation['status']) => {
    const localizedStatus =
      status === 'AVAILABLE'
        ? wr.statusAvailable
        : status === 'OCCUPIED'
        ? wr.statusOccupied
        : wr.statusMaintenance;
    try {
      await apiClient.updateWarehouseBin(bin.id, { status });
      onShowToast(wr.toastBinStatusTitle, `${bin.binCode} ${wr.toastBinStatusMid} ${localizedStatus}.`);
      onRefreshBins();
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      onShowToast(dict.common.error, msg);
    }
  };

  const filteredBins = bins.filter((b) => {
    if (zoneFilter !== 'ALL' && b.zoneId !== zoneFilter) return false;
    if (statusFilter !== 'ALL' && b.status !== statusFilter) return false;
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase();
      return (
        b.binCode.toLowerCase().includes(q) ||
        b.rack.toLowerCase().includes(q) ||
        (b.currentSku && b.currentSku.toLowerCase().includes(q)) ||
        (b.productName && b.productName.toLowerCase().includes(q))
      );
    }
    return true;
  });

  return (
    <div className="space-y-6 animate-fadeIn">
      {/* Overview Banner */}
      <div className={`${cardClass} p-5 sm:p-6`}>
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-start gap-3.5">
            <div className="p-3 rounded-xl gm-icon-badge shadow-xs shrink-0">
              <Warehouse className="w-5 h-5 sm:w-6 sm:h-6" />
            </div>
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <span className="text-[10px] font-bold px-2 py-0.5 rounded-md gm-theme-pill border uppercase tracking-wider">
                  {wr.headerBadge}
                </span>
                <span className="text-xs text-gray-500 dark:text-slate-400 font-medium">
                  {wr.headerSubBadge}
                </span>
              </div>
              <h2 className="text-base sm:text-lg font-bold mt-1 text-gray-900 dark:text-slate-100">
                {wr.title}
              </h2>
              <p className="text-xs mt-0.5 max-w-2xl text-gray-500 dark:text-slate-300 leading-relaxed">
                {wr.subtitle}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2.5 shrink-0 flex-wrap">
            <button
              onClick={() => setIsAddBinModalOpen(true)}
              disabled={isReadOnly}
              className="gm-btn-secondary inline-flex items-center gap-1.5 px-3.5 py-2 border text-xs font-semibold rounded-xl shadow-xs transition-all cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed whitespace-nowrap"
            >
              <Plus className="w-4 h-4 gm-icon-accent shrink-0" />
              <span>{wr.addBinBtn}</span>
            </button>
            <button
              onClick={handleSaveSettings}
              disabled={isSavingConfig || isReadOnly}
              className="gm-btn-primary inline-flex items-center gap-1.5 px-3.5 py-2 border text-xs font-semibold rounded-xl shadow-xs transition-all cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed whitespace-nowrap"
            >
              {isSavingConfig ? <RefreshCw className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
              <span>{isReadOnly ? wr.readOnlyBtn : wr.saveRulesBtn}</span>
            </button>
          </div>
        </div>
      </div>

      {/* Multi-Step Route Configurations */}
      <div className={`${cardClass} p-5 sm:p-6 space-y-4`}>
        <div className="flex items-center justify-between pb-3.5 border-b border-gray-100 dark:border-[#1A312A]/80">
          <div className="flex items-center gap-2.5">
            <div className="p-1.5 rounded-lg gm-theme-pill border">
              <Layers className="w-4 h-4 gm-icon-accent" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-gray-900 dark:text-slate-100">
                {wr.routesTitle}
              </h3>
              <p className="text-[11px] text-gray-500 dark:text-slate-300">
                {wr.routesSubtitle}
              </p>
            </div>
          </div>

          <label className="relative inline-flex items-center cursor-pointer shrink-0">
            <input
              type="checkbox"
              disabled={isReadOnly}
              checked={config.multiStepRoutingEnabled}
              onChange={(e) => setConfig({ ...config, multiStepRoutingEnabled: e.target.checked })}
              className="sr-only peer"
            />
            <div className="w-10 h-5.5 bg-gray-200 dark:bg-[#0F1F1B] peer-focus:outline-hidden rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[3px] after:left-[3px] after:bg-white after:rounded-full after:h-4 after:w-4 after:transition-all after:shadow-xs peer-checked:bg-[#0F4C3A] dark:peer-checked:bg-emerald-600 peer-disabled:opacity-50"></div>
          </label>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {routes.map((rt) => {
            const isActive = rt.active !== false;
            return (
            <div
              key={rt.id}
              className={`p-4 rounded-xl border space-y-3 transition-all ${
                isActive
                  ? isLight
                    ? 'bg-gray-50/70 border-emerald-300/80 hover:border-emerald-400'
                    : 'bg-[#06100D] border-emerald-800/50 hover:border-emerald-700/70'
                  : isLight
                  ? 'bg-gray-50/40 border-gray-200 opacity-75'
                  : 'bg-[#0F1F1B]/60 border-[#1A312A]/80 opacity-75'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <span className="px-2 py-0.5 rounded font-mono text-[10px] font-bold bg-[#0F4C3A]/10 text-[#0F4C3A] dark:bg-emerald-500/15 dark:text-emerald-400 border border-[#0F4C3A]/20 dark:border-emerald-500/30">
                    {rt.routeType}
                  </span>
                  <h4 className="text-xs font-bold text-gray-900 dark:text-slate-100 truncate">{rt.name}</h4>
                </div>
                <button
                  type="button"
                  disabled={isReadOnly}
                  onClick={() => handleToggleRouteActive(rt)}
                  className={`px-2 py-0.5 rounded-full text-[10px] font-bold border shrink-0 transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed ${
                    isActive
                      ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/30 hover:bg-emerald-500/25'
                      : 'bg-slate-500/15 text-slate-600 dark:text-slate-300 border-slate-500/30 hover:bg-slate-500/25'
                  }`}
                >
                  {isActive ? `${rt.steps.length} ${wr.routeActiveStepsSuffix}` : wr.routePaused}
                </button>
              </div>

              <p className="text-[11px] text-gray-500 dark:text-slate-300 leading-relaxed">{rt.description}</p>

              <div className="space-y-1.5 pt-1">
                {rt.steps.map((st) => (
                  <div
                    key={st.stepNumber}
                    className="flex items-center gap-2 text-[11px] p-2 rounded-lg bg-white dark:bg-[#0B1714] border border-gray-200/80 dark:border-[#1A312A]/80"
                  >
                    <span className="w-4.5 h-4.5 rounded-full bg-emerald-600 dark:bg-emerald-500 text-white flex items-center justify-center font-bold text-[10px] shrink-0">
                      {st.stepNumber}
                    </span>
                    <div className="flex-1 truncate">
                      <strong className="text-gray-900 dark:text-slate-100">{st.stepName}:</strong>{' '}
                      <span className="text-gray-500 dark:text-slate-300 font-mono text-[10px]">
                        {st.locationSource} &rarr; {st.locationDestination}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
            );
          })}
        </div>
      </div>

      {/* Storage Bins & Racks Management */}
      <div className={`${cardClass} p-5 sm:p-6 space-y-4`}>
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-3.5 border-b border-gray-100 dark:border-[#1A312A]/80">
          <div>
            <h3 className="text-sm font-bold flex items-center gap-2 text-gray-900 dark:text-slate-100">
              <MapPin className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
              <span>{wr.binsTitlePrefix} ({filteredBins.length} {wr.binsUnit})</span>
            </h3>
            <p className="text-xs mt-0.5 text-gray-500 dark:text-slate-300">
              {wr.binsSubtitle}
            </p>
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            <div className="relative">
              <Search className="w-3.5 h-3.5 absolute left-3 top-2.5 text-gray-400 dark:text-slate-400" />
              <input
                type="text"
                placeholder={wr.searchPlaceholder}
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className={`pl-8.5 py-1.5 text-xs rounded-xl ${inputClass}`}
              />
            </div>

            <select
              value={zoneFilter}
              onChange={(e) => setZoneFilter(e.target.value)}
              className={`py-1.5 px-3 text-xs rounded-xl ${inputClass} w-auto`}
            >
              <option value="ALL" className="bg-white dark:bg-[#0B1714] text-gray-900 dark:text-slate-100">{wr.allZones}</option>
              <option value="WH-JKT-SEN-COLD" className="bg-white dark:bg-[#0B1714] text-gray-900 dark:text-slate-100">{wr.zoneCold}</option>
              <option value="WH-JKT-SEN-DRY" className="bg-white dark:bg-[#0B1714] text-gray-900 dark:text-slate-100">{wr.zoneDry}</option>
              <option value="WH-JKT-SEN-MEZZ" className="bg-white dark:bg-[#0B1714] text-gray-900 dark:text-slate-100">{wr.zoneMezz}</option>
            </select>

            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className={`py-1.5 px-3 text-xs rounded-xl ${inputClass} w-auto`}
            >
              <option value="ALL" className="bg-white dark:bg-[#0B1714] text-gray-900 dark:text-slate-100">{wr.allStatuses}</option>
              <option value="AVAILABLE" className="bg-white dark:bg-[#0B1714] text-gray-900 dark:text-slate-100">{wr.statusAvailable}</option>
              <option value="OCCUPIED" className="bg-white dark:bg-[#0B1714] text-gray-900 dark:text-slate-100">{wr.statusOccupied}</option>
              <option value="MAINTENANCE" className="bg-white dark:bg-[#0B1714] text-gray-900 dark:text-slate-100">{wr.statusMaintenance}</option>
            </select>
          </div>
        </div>

        {filteredBins.length === 0 ? (
          <div className="py-12 text-center text-xs text-gray-500 dark:text-slate-400">
            {wr.emptyBins}
          </div>
        ) : (
          <div className="overflow-x-auto rounded-xl border border-gray-100 dark:border-[#1A312A]/80">
            <table className="w-full text-left text-xs">
              <thead className="bg-gray-50/70 dark:bg-[#06100D] border-b border-gray-200 dark:border-[#1A312A]/80 text-gray-600 dark:text-slate-400 uppercase text-[10px] font-bold">
                <tr>
                  <th className="py-3 px-3.5">{wr.colBinCode}</th>
                  <th className="py-3 px-3.5">{wr.colZoneType}</th>
                  <th className="py-3 px-3.5">{wr.colRackShelf}</th>
                  <th className="py-3 px-3.5">{wr.colAssignedSku}</th>
                  <th className="py-3 px-3.5">{wr.colCapacity}</th>
                  <th className="py-3 px-3.5">{wr.colStatus}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100 dark:divide-[#1A312A]/80 font-medium">
                {filteredBins.map((bin) => {
                  const pct = bin.capacityUnits > 0 ? Math.round((bin.occupancyUnits / bin.capacityUnits) * 100) : 0;
                  const typeLabel =
                    bin.type === 'COLD_CHUTE'
                      ? wr.typeColdChute
                      : bin.type === 'AMBIENT_SHELF'
                      ? wr.typeAmbientShelf
                      : bin.type === 'RECEIVING_DOCK'
                      ? wr.typeReceivingDock
                      : bin.type === 'SECURE_CAGE'
                      ? wr.typeSecureCage
                      : String(bin.type).replace(/_/g, ' ');
                  return (
                    <tr key={bin.id} className="hover:bg-gray-50/60 dark:hover:bg-[#0B1714]/60 transition-colors">
                      <td className="py-3.5 px-3.5 whitespace-nowrap">
                        <span className="inline-flex items-center whitespace-nowrap font-mono font-bold text-xs text-[#0F4C3A] dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-950/40 px-2 py-0.5 rounded-md border border-emerald-200 dark:border-emerald-800/60">
                          {bin.binCode}
                        </span>
                      </td>
                      <td className="py-3.5 px-3.5">
                        <div className="font-semibold text-gray-900 dark:text-slate-100">{bin.zoneId}</div>
                        <div className="text-[10px] text-gray-500 dark:text-slate-400 mt-0.5">{typeLabel}</div>
                      </td>
                      <td className="py-3.5 px-3.5">
                        <div className="font-semibold text-gray-900 dark:text-slate-100">{bin.rack}</div>
                        <div className="text-[10px] text-gray-500 dark:text-slate-400 mt-0.5">{bin.shelf}</div>
                      </td>
                      <td className="py-3.5 px-3.5">
                        {bin.currentSku ? (
                          <div>
                            <span className="font-mono font-bold text-[#0F4C3A] dark:text-emerald-400">{bin.currentSku}</span>
                            <div className="text-[11px] text-gray-600 dark:text-slate-300 truncate max-w-xs">{bin.productName}</div>
                          </div>
                        ) : (
                          <span className="text-gray-400 dark:text-slate-400 italic text-[11px]">{wr.unassignedEmpty}</span>
                        )}
                      </td>
                      <td className="py-3.5 px-3.5">
                        <div className="w-36 space-y-1">
                          <div className="flex justify-between text-[10px] font-mono text-gray-600 dark:text-slate-300">
                            <span>{bin.occupancyUnits} / {bin.capacityUnits} u</span>
                            <span className="font-bold">{pct}%</span>
                          </div>
                          <div className="w-full bg-gray-200 dark:bg-[#0F1F1B] h-1.5 rounded-full overflow-hidden">
                            <div
                              className={`h-full rounded-full transition-all ${
                                pct > 85 ? 'bg-amber-500' : 'bg-emerald-600 dark:bg-emerald-500'
                              }`}
                              style={{ width: `${Math.min(100, pct)}%` }}
                            />
                          </div>
                        </div>
                      </td>
                      <td className="py-3.5 px-3.5">
                        <select
                          disabled={isReadOnly}
                          value={bin.status}
                          onChange={(e) => handleUpdateBinStatus(bin, e.target.value as WarehouseBinLocation['status'])}
                          className={`px-2.5 py-1 rounded-full text-[10px] font-bold border cursor-pointer focus:outline-none disabled:opacity-60 disabled:cursor-not-allowed ${
                            bin.status === 'OCCUPIED'
                              ? 'bg-blue-500/15 text-blue-700 dark:text-blue-300 border-blue-500/20'
                              : bin.status === 'AVAILABLE'
                              ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/20'
                              : 'bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-500/20'
                          }`}
                        >
                          <option value="AVAILABLE" className="bg-white dark:bg-[#0B1714] text-gray-900 dark:text-slate-100">{wr.statusAvailable}</option>
                          <option value="OCCUPIED" className="bg-white dark:bg-[#0B1714] text-gray-900 dark:text-slate-100">{wr.statusOccupied}</option>
                          <option value="MAINTENANCE" className="bg-white dark:bg-[#0B1714] text-gray-900 dark:text-slate-100">{wr.statusMaintenance}</option>
                        </select>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Add Bin Modal */}
      {isAddBinModalOpen && typeof document !== 'undefined' && createPortal(
        <div 
          className="fixed inset-0 z-50 bg-black/75 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4 overflow-y-auto"
          onClick={() => setIsAddBinModalOpen(false)}
        >
          <div 
            className={`w-full max-w-md p-5 sm:p-6 rounded-2xl border shadow-2xl space-y-4 my-auto relative max-h-[calc(100vh-2rem)] overflow-y-auto ${
              isLight ? 'bg-white border-gray-300 text-gray-900' : 'bg-[#0B1714] border-[#1A312A]/80 text-slate-100'
            }`}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between pb-3.5 border-b border-gray-100 dark:border-[#1A312A]/80">
              <div className="flex items-center gap-2.5">
                <div className="p-2 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 text-emerald-600 dark:text-emerald-400">
                  <Plus className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-base font-bold text-gray-900 dark:text-slate-100">{wr.modalTitle}</h3>
                  <p className="text-xs text-gray-500 dark:text-slate-300">{wr.modalSubtitle}</p>
                </div>
              </div>
              <button
                onClick={() => setIsAddBinModalOpen(false)}
                className="w-8 h-8 rounded-lg flex items-center justify-center text-gray-400 hover:text-gray-600 dark:hover:text-slate-200 hover:bg-gray-100 dark:hover:bg-[#0B1714]/90 text-sm font-bold transition-all"
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleCreateBin} className="space-y-3.5">
              <div>
                <label className={labelClass}>{wr.modalBinCodeLabel}</label>
                <input
                  type="text"
                  required
                  value={newBinCode}
                  onChange={(e) => setNewBinCode(e.target.value)}
                  className={`font-mono uppercase ${inputClass}`}
                  placeholder="COLD-C-01"
                />
              </div>

              <div className="grid grid-cols-2 gap-3.5">
                <div>
                  <label className={labelClass}>{wr.modalZoneLabel}</label>
                  <select
                    value={newZoneId}
                    onChange={(e) => setNewZoneId(e.target.value)}
                    className={inputClass}
                  >
                    <option value="WH-JKT-SEN-COLD" className="bg-white dark:bg-[#0B1714] text-gray-900 dark:text-slate-100">{wr.zoneCold}</option>
                    <option value="WH-JKT-SEN-DRY" className="bg-white dark:bg-[#0B1714] text-gray-900 dark:text-slate-100">{wr.modalZoneDryOpt}</option>
                    <option value="WH-JKT-SEN-MEZZ" className="bg-white dark:bg-[#0B1714] text-gray-900 dark:text-slate-100">{wr.zoneMezz}</option>
                  </select>
                </div>
                <div>
                  <label className={labelClass}>{wr.modalTypeLabel}</label>
                  <select
                    value={newBinType}
                    onChange={(e) => setNewBinType(e.target.value as any)}
                    className={inputClass}
                  >
                    <option value="COLD_CHUTE" className="bg-white dark:bg-[#0B1714] text-gray-900 dark:text-slate-100">{wr.typeColdChute}</option>
                    <option value="AMBIENT_SHELF" className="bg-white dark:bg-[#0B1714] text-gray-900 dark:text-slate-100">{wr.typeAmbientShelf}</option>
                    <option value="RECEIVING_DOCK" className="bg-white dark:bg-[#0B1714] text-gray-900 dark:text-slate-100">{wr.typeReceivingDock}</option>
                    <option value="SECURE_CAGE" className="bg-white dark:bg-[#0B1714] text-gray-900 dark:text-slate-100">{wr.typeSecureCage}</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3.5">
                <div>
                  <label className={labelClass}>{wr.modalRackLabel}</label>
                  <input
                    type="text"
                    value={newRack}
                    onChange={(e) => setNewRack(e.target.value)}
                    className={inputClass}
                    placeholder={wr.modalRackPlaceholder}
                  />
                </div>
                <div>
                  <label className={labelClass}>{wr.modalShelfLabel}</label>
                  <input
                    type="text"
                    value={newShelf}
                    onChange={(e) => setNewShelf(e.target.value)}
                    className={inputClass}
                    placeholder={wr.modalShelfPlaceholder}
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3.5">
                <div>
                  <label className={labelClass}>{wr.modalCapLabel}</label>
                  <input
                    type="number"
                    min="1"
                    value={newCapacity}
                    onChange={(e) => setNewCapacity(Number(e.target.value))}
                    className={`font-mono ${inputClass}`}
                  />
                </div>
                <div>
                  <label className={labelClass}>{wr.modalInitSkuLabel}</label>
                  <select
                    value={newSku}
                    onChange={(e) => setNewSku(e.target.value)}
                    className={`font-mono ${inputClass}`}
                  >
                    <option value="" className="bg-white dark:bg-[#0B1714] text-gray-900 dark:text-slate-100">{wr.modalInitSkuNone}</option>
                    {Array.from(new Map(inventoryTiers.map((t) => [t.sku, t])).values()).map((t) => (
                      <option key={t.sku} value={t.sku} className="bg-white dark:bg-[#0B1714] text-gray-900 dark:text-slate-100">
                        {t.sku} ({t.productName.slice(0, 24)})
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="flex justify-end gap-2.5 pt-3.5 border-t border-gray-100 dark:border-[#1A312A]/80">
                <button
                  type="button"
                  onClick={() => setIsAddBinModalOpen(false)}
                  className="px-4 py-2 rounded-xl text-xs font-semibold text-gray-600 hover:bg-gray-100 dark:text-slate-300 dark:hover:bg-[#0B1714]/90 transition-all"
                >
                  {wr.modalCancelBtn}
                </button>
                <button
                  type="submit"
                  disabled={isReadOnly || isSubmittingBin}
                  title={isReadOnly ? wr.readOnlyTitle : undefined}
                  className="px-5 py-2 rounded-xl text-xs font-bold bg-[#0F4C3A] hover:bg-[#0b382b] text-white shadow-xs disabled:opacity-50 disabled:cursor-not-allowed flex items-center gap-1.5 transition-all"
                >
                  {isSubmittingBin ? <RefreshCw className="w-4 h-4 animate-spin" /> : <CheckCircle2 className="w-4 h-4" />}
                  <span>{wr.modalSubmitBtn}</span>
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
