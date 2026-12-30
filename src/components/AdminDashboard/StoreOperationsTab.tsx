import React from 'react';
import { createPortal } from 'react-dom';
import type {
  StoreOperationalStatus,
  StoreOutletSchedule,
} from '../../types/index.ts';
import {
  Store,
  AlertTriangle,
  Edit3,
  X,
} from 'lucide-react';

interface StoreOperationsTabProps {
  storeStatus: StoreOperationalStatus | null;
  storeOutlets: StoreOutletSchedule[];
  bannerInput: string;
  setBannerInput: (val: string) => void;
  reopenInput: string;
  setReopenInput: (val: string) => void;
  isUpdatingStatus: boolean;
  handleToggleStoreOpen: () => void;
  handleSaveBanner: () => void;
  handleToggleOutletEmergency: (outlet: StoreOutletSchedule, forceClosure?: boolean) => void;
  editingOutlet: StoreOutletSchedule | null;
  setEditingOutlet: (outlet: StoreOutletSchedule | null) => void;
  handleSaveOutletHours: () => void;
}

export const StoreOperationsTab: React.FC<StoreOperationsTabProps> = ({
  storeStatus,
  storeOutlets,
  bannerInput,
  setBannerInput,
  reopenInput,
  setReopenInput,
  isUpdatingStatus,
  handleToggleStoreOpen,
  handleSaveBanner,
  handleToggleOutletEmergency,
  editingOutlet,
  setEditingOutlet,
  handleSaveOutletHours,
}) => {
  const cardClass =
    'gm-theme-card border shadow-[0_4px_12px_rgba(0,0,0,0.03)] rounded-2xl';
  const subCardClass =
    'gm-theme-subcard border rounded-xl shadow-xs';
  const textTitle = 'text-[var(--theme-text-primary)]';
  const textMuted = 'text-[var(--theme-text-muted)]';
  const inputClass =
    'gm-input border focus:outline-none';
  const modalClass =
    'gm-theme-card border shadow-2xl rounded-2xl';

  return (
    <div className="space-y-6">
      {/* Network Master Switch & Announcement Banner */}
      <div className={`${cardClass} p-4 sm:p-6`}>
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 pb-5 border-b border-[var(--theme-border)]">
          <div>
            <h2 className={`text-base font-bold ${textTitle} flex items-center gap-2`}>
              <Store className="w-5 h-5 gm-icon-accent" />
              Company-Wide Storefront Network Status
            </h2>
            <p className={`text-xs ${textMuted} mt-0.5`}>
              Control all 34 outlets simultaneously or override specific store hubs.
            </p>
          </div>

          <div className="flex items-center gap-3">
            <div className="flex items-center gap-2">
              <span className={`text-xs font-medium ${textTitle}`}>
                {storeStatus?.isOpen ? 'Network Online' : 'Network Closed'}
              </span>
              <button
                onClick={handleToggleStoreOpen}
                disabled={isUpdatingStatus}
                className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors focus:outline-none cursor-pointer ${
                  storeStatus?.isOpen ? 'gm-switch-on' : 'bg-red-600'
                }`}
              >
                <span
                  className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform ${
                    storeStatus?.isOpen ? 'translate-x-6' : 'translate-x-1'
                  }`}
                />
              </button>
            </div>
          </div>
        </div>

        {/* Custom Banner Editor */}
        <div className="mt-5 space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="sm:col-span-2">
              <label className={`block text-xs font-semibold mb-1 ${textTitle}`}>
                Customer Notice Banner (Displayed on Storefront Header)
              </label>
              <input
                type="text"
                value={bannerInput}
                onChange={(e) => setBannerInput(e.target.value)}
                placeholder="e.g. Fresh harvest arrives daily from Lembang! Open 07:00 - 22:00 WIB."
                className={`w-full px-3.5 py-2 text-xs rounded-xl ${inputClass}`}
              />
            </div>

            <div>
              <label className={`block text-xs font-semibold mb-1 ${textTitle}`}>
                Estimated Operating Window
              </label>
              <input
                type="text"
                value={reopenInput}
                onChange={(e) => setReopenInput(e.target.value)}
                placeholder="Open 07:00 - 22:00 Daily"
                className={`w-full px-3.5 py-2 text-xs rounded-xl ${inputClass}`}
              />
            </div>
          </div>

          <div className="flex justify-end">
            <button
              onClick={handleSaveBanner}
              disabled={isUpdatingStatus}
              className="gm-btn-primary px-4 py-2 text-xs font-semibold rounded-xl border shadow-sm disabled:opacity-50 cursor-pointer"
            >
              Save &amp; Broadcast Banner
            </button>
          </div>
        </div>
      </div>

      {/* Granular Outlets Grid */}
      <div>
        <div className="flex items-center justify-between mb-4">
          <div>
            <h2 className={`text-base font-bold ${textTitle}`}>Store Outlets Schedule &amp; Closure Control</h2>
            <p className={`text-xs ${textMuted}`}>Configure operating hours, local timezone, and emergency closure per location</p>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {storeOutlets.map((outlet) => {
            const isClosed = outlet.isEmergencyClosed || !storeStatus?.isOpen;
            return (
              <div
                key={outlet.storeId}
                className={`border rounded-2xl p-5 transition-all space-y-4 ${
                  isClosed
                    ? 'border-rose-200 dark:border-red-900/50 bg-rose-50/40 dark:bg-red-950/10 text-slate-900 dark:text-white'
                    : cardClass
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className={`font-bold ${textTitle} text-sm`}>{outlet.storeName}</span>
                      <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-slate-100 dark:bg-[#06100D] text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-[#1A312A]/80">
                        {outlet.timezone}
                      </span>
                    </div>
                    <p className={`text-xs ${textMuted} mt-0.5`}>{outlet.district}, {outlet.city}</p>
                  </div>

                  <span
                    className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${
                      isClosed
                        ? 'bg-rose-500/10 text-rose-700 dark:text-rose-300 border-rose-500/30'
                        : 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border-emerald-500/30'
                    }`}
                  >
                    {isClosed ? 'CLOSED' : 'OPEN'}
                  </span>
                </div>

                <div className={`p-3 ${subCardClass} space-y-1.5 text-xs`}>
                  <div className="flex justify-between">
                    <span className={textMuted}>Operating Hours:</span>
                    <span className={`font-semibold ${textTitle}`}>{outlet.openTime} - {outlet.closeTime} {outlet.timezone}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className={textMuted}>Days Active:</span>
                    <span className="text-slate-700 dark:text-slate-300">{outlet.daysOpen}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className={textMuted}>Contact:</span>
                    <span className="font-mono text-slate-700 dark:text-slate-300">{outlet.contactPhone}</span>
                  </div>
                </div>

                {outlet.isEmergencyClosed && outlet.closureReason && (
                  <div className="p-2.5 bg-rose-50 dark:bg-red-950/40 border border-rose-200 dark:border-red-800/40 rounded-xl text-xs text-rose-700 dark:text-rose-300 flex items-start gap-2">
                    <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-rose-600" />
                    <span>Emergency Note: {outlet.closureReason}</span>
                  </div>
                )}

                {/* Action buttons */}
                <div className="flex items-center justify-between pt-2 border-t border-slate-200 dark:border-[#1A312A]/80 flex-wrap gap-2">
                  <button
                    onClick={() => handleToggleOutletEmergency(outlet)}
                    className={`text-xs font-semibold px-3 py-1.5 rounded-lg border transition-all cursor-pointer ${
                      outlet.isEmergencyClosed
                        ? 'bg-emerald-600/10 text-emerald-700 dark:text-emerald-300 border-emerald-500/40 hover:bg-emerald-600/20'
                        : 'bg-rose-600/10 text-rose-700 dark:text-rose-300 border-rose-500/40 hover:bg-rose-600/20'
                    }`}
                  >
                    {outlet.isEmergencyClosed ? 'Restore Open' : 'Emergency Close'}
                  </button>

                  <button
                    onClick={() => setEditingOutlet(outlet)}
                    className="gm-btn-secondary text-xs font-semibold px-3 py-1.5 rounded-lg flex items-center gap-1.5 border cursor-pointer"
                  >
                    <Edit3 className="w-3.5 h-3.5" />
                    Edit Schedule
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Edit Outlet Modal */}
      {editingOutlet && typeof document !== 'undefined' && createPortal(
        <div className="fixed inset-0 z-[100] bg-black/75 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4 overflow-y-auto">
          <div className={`${modalClass} w-full max-w-[95vw] sm:max-w-lg p-4 sm:p-6 space-y-4 my-auto max-h-[90vh] overflow-y-auto`}>
            <div className="flex items-center justify-between border-b pb-3 border-slate-200 dark:border-[#1A312A]/80">
              <h3 className={`text-base font-bold ${textTitle}`}>Edit Schedule: {editingOutlet.storeName}</h3>
              <button
                onClick={() => setEditingOutlet(null)}
                className="p-1.5 rounded-lg transition-colors hover:bg-slate-100 dark:hover:bg-[#132822]/80 text-slate-500 dark:text-slate-300 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 sm:gap-4">
              <div>
                <label className="block text-xs font-semibold mb-1 text-slate-700 dark:text-slate-300">Open Time</label>
                <input
                  type="time"
                  value={editingOutlet.openTime}
                  onChange={(e) => setEditingOutlet({ ...editingOutlet, openTime: e.target.value })}
                  className={`w-full px-3 py-2 text-xs rounded-xl ${inputClass}`}
                />
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1 text-slate-700 dark:text-slate-300">Close Time</label>
                <input
                  type="time"
                  value={editingOutlet.closeTime}
                  onChange={(e) => setEditingOutlet({ ...editingOutlet, closeTime: e.target.value })}
                  className={`w-full px-3 py-2 text-xs rounded-xl ${inputClass}`}
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold mb-1 text-slate-700 dark:text-slate-300">Days Open</label>
              <input
                type="text"
                value={editingOutlet.daysOpen}
                onChange={(e) => setEditingOutlet({ ...editingOutlet, daysOpen: e.target.value })}
                className={`w-full px-3 py-2 text-xs rounded-xl ${inputClass}`}
              />
            </div>

            <div>
              <label className="block text-xs font-semibold mb-1 text-slate-700 dark:text-slate-300">Emergency Closure Reason (Optional)</label>
              <input
                type="text"
                value={editingOutlet.closureReason || ''}
                onChange={(e) => setEditingOutlet({ ...editingOutlet, closureReason: e.target.value })}
                placeholder="e.g. Sub-zero walk-in chiller routine servicing"
                className={`w-full px-3 py-2 text-xs rounded-xl ${inputClass}`}
              />
            </div>

            <div className="flex justify-end gap-2 pt-3 border-t border-[var(--theme-border)]">
              <button
                onClick={() => setEditingOutlet(null)}
                className="gm-btn-secondary px-4 py-2 text-xs font-semibold rounded-xl border cursor-pointer"
              >
                Cancel
              </button>
              <button
                onClick={handleSaveOutletHours}
                className="gm-btn-primary px-4 py-2 text-xs font-semibold rounded-xl border shadow-sm cursor-pointer"
              >
                Save Operating Hours
              </button>
            </div>
          </div>
        </div>,
        document.body
      )}
    </div>
  );
};
