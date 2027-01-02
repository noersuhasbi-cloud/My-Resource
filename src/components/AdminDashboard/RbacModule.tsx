import React, { useState, useEffect } from 'react';
import { createPortal } from 'react-dom';
import type { DivisionRoleCode, StaffShiftSession, StorageZoneType, SystemUserAccount, UserRole } from '../../types/index.ts';
import { apiClient } from '../../services/apiClient';
import {
  DIVISION_ROLE_PRESETS,
  MODULE_PERMISSION_META,
  RBAC_DEPARTMENT_GROUPS,
  isOwnerRoleCode,
  isSuperAdminSession,
  stripParenthesizedRoleSuffix,
} from '../../utils/rbac';
import { useTranslation } from '../../i18n/I18nContext';
import { InfoTooltip } from '../InfoTooltip';
import {
  Shield,
  ShieldCheck,
  ShieldAlert,
  Users,
  Clock,
  Building2,
  Lock,
  Unlock,
  CheckCircle2,
  XCircle,
  AlertTriangle,
  RefreshCw,
  Key,
  BadgeCheck,
  Layers,
  Thermometer,
  FileCheck2,
  Sliders,
  ChevronRight,
  UserCheck,
  X,
  Edit3,
  Save,
} from 'lucide-react';

interface RbacModuleProps {
  theme: 'light' | 'dark';
  activeStaffSession?: StaffShiftSession | null;
  onShowToast: (title: string, message: string) => void;
  onSessionUpdated?: (session: StaffShiftSession) => void;
}

export const RbacModule: React.FC<RbacModuleProps> = ({
  theme,
  activeStaffSession,
  onShowToast,
}) => {
  const { language, dict } = useTranslation();
  const isId = language === 'id';

  const [currentSession, setCurrentSession] = useState<StaffShiftSession | null>(activeStaffSession || null);
  const [availableProfiles, setAvailableProfiles] = useState<StaffShiftSession[]>([]);
  const [systemUsers, setSystemUsers] = useState<SystemUserAccount[]>([]);
  const [branchOptions, setBranchOptions] = useState<Array<{ id: string; name: string }>>([]);
  const [isLoading, setIsLoading] = useState<boolean>(true);

  // Slide-Over Staff Profile Editor Drawer (Platform Owner / Client Owner ONLY)
  const [editingUser, setEditingUser] = useState<SystemUserAccount | null>(null);
  const [editFullName, setEditFullName] = useState('');
  const [editUsername, setEditUsername] = useState('');
  const [editEmail, setEditEmail] = useState('');
  const [editRoleCode, setEditRoleCode] = useState<DivisionRoleCode>('STORE_MANAGER');
  const [editBranchId, setEditBranchId] = useState('ALL');
  const [editIsActive, setEditIsActive] = useState(true);
  const [isSavingUser, setIsSavingUser] = useState(false);

  // Live Zone Access Guard Tester
  const [testedZone, setTestedZone] = useState<StorageZoneType>('ambient');
  const [zoneTestResult, setZoneTestResult] = useState<{
    tested: boolean;
    authorized: boolean;
    message: string;
  } | null>(null);
  const [isTestingZone, setIsTestingZone] = useState<boolean>(false);

  // Shift handover sign-off modal
  const [isHandoverModalOpen, setIsHandoverModalOpen] = useState<boolean>(false);
  const [handoverNotes, setHandoverNotes] = useState<string>('');
  const [handoverNextShift, setHandoverNextShift] = useState<string>('Afternoon Shift');
  const [isSubmittingHandover, setIsSubmittingHandover] = useState<boolean>(false);

  const isLight = theme === 'light';
  const canEditStaffProfiles = isSuperAdminSession(currentSession || activeStaffSession);

  const loadRbacData = async () => {
    setIsLoading(true);
    try {
      const [res, sysRes] = await Promise.all([
        apiClient.getRbacSession(),
        apiClient.getSystemUsers().catch(() => null),
      ]);
      setCurrentSession(activeStaffSession || res.currentSession);
      setAvailableProfiles(res.availableProfiles || []);
      if (sysRes?.users) {
        setSystemUsers(sysRes.users);
      }
      if (Array.isArray(sysRes?.branchOptions)) {
        setBranchOptions(
          sysRes.branchOptions.map((b) => ({
            id: b.storeId,
            name: b.storeName,
          }))
        );
      }
    } catch (e) {
      console.error('Failed to load RBAC session:', e);
      onShowToast('Error', 'Failed to retrieve RBAC staff session');
    } finally {
      setIsLoading(false);
    }
  };

  const openEditDrawer = (user: SystemUserAccount) => {
    setEditingUser(user);
    setEditFullName(stripParenthesizedRoleSuffix(user.fullName));
    setEditUsername(user.username || user.email.split('@')[0] || '');
    setEditEmail(user.email || '');
    setEditRoleCode(user.roleCode);
    setEditBranchId(user.branchId || 'ALL');
    setEditIsActive(user.isActive !== false);
  };

  const handleSaveStaffProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingUser) return;
    setIsSavingUser(true);
    try {
      const cleanName = stripParenthesizedRoleSuffix(editFullName);
      const res = await apiClient.updateSystemUser(editingUser.id, {
        fullName: cleanName,
        username: editUsername.trim(),
        email: editEmail.trim(),
        roleCode: editRoleCode,
        branchId: editBranchId,
        isActive: editIsActive,
      });
      if (res?.user) {
        setSystemUsers((prev) => prev.map((u) => (u.id === res.user.id ? res.user : u)));
      } else {
        await loadRbacData();
      }
      setEditingUser(null);
      onShowToast(
        isId ? 'Profil Staf Diperbarui' : 'Staff Profile Updated',
        isId
          ? `Perubahan akses untuk ${cleanName} berhasil disimpan.`
          : `Profile & access changes for ${cleanName} have been saved.`
      );
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      onShowToast(isId ? 'Gagal Menyimpan' : 'Save Failed', msg);
    } finally {
      setIsSavingUser(false);
    }
  };

  useEffect(() => {
    if (activeStaffSession) {
      setCurrentSession(activeStaffSession);
    }
  }, [activeStaffSession]);

  useEffect(() => {
    loadRbacData();
  }, []);

  const handleTestZoneAccess = async (zone: StorageZoneType) => {
    setIsTestingZone(true);
    setTestedZone(zone);
    try {
      const res = await apiClient.checkZoneAccess(zone);
      setZoneTestResult({
        tested: true,
        authorized: res.authorized,
        message: res.authorized
          ? `Authorization Verified: Access granted to ${zone.replace(/_/g, ' ').toUpperCase()} zone for active session.`
          : res.error || 'Access Denied: Zone restricted.',
      });
      if (res.authorized) {
        onShowToast('Zone Access Granted', `Authorized to enter & pick in ${zone} storage.`);
      } else {
        onShowToast('Zone Access Blocked', `Permission Denied: Zone restricted by active shift policy.`);
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      setZoneTestResult({
        tested: true,
        authorized: false,
        message: msg,
      });
      onShowToast('Access Denied', 'Zone restricted by active shift policy.');
    } finally {
      setIsTestingZone(false);
    }
  };

  const divisionBadgeColor = (roleCode: DivisionRoleCode) => {
    if (isOwnerRoleCode(roleCode)) {
      return 'bg-rose-500/15 text-rose-700 dark:text-rose-300 border-rose-500/30';
    }
    if (roleCode.includes('WAREHOUSE') || roleCode === 'QC_INSPECTOR') {
      return 'bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-500/30';
    }
    if (roleCode.includes('PURCHASING')) {
      return 'bg-teal-500/15 text-teal-700 dark:text-teal-300 border-teal-500/30';
    }
    if (roleCode.includes('POS') || roleCode === 'STORE_MANAGER') {
      return 'bg-sky-500/15 text-sky-700 dark:text-sky-300 border-sky-500/30';
    }
    return 'bg-indigo-500/15 text-indigo-700 dark:text-indigo-300 border-indigo-500/30';
  };

  const roleBadgeColor = (role: UserRole) => {
    switch (role) {
      case 'super_admin':
        return 'bg-rose-500/15 text-rose-700 dark:text-rose-300 border-rose-500/30';
      case 'coo':
      case 'executive':
        return 'bg-purple-500/15 text-purple-700 dark:text-purple-300 border-purple-500/30';
      case 'admin':
        return 'bg-indigo-500/15 text-indigo-700 dark:text-indigo-300 border-indigo-500/30';
      case 'store_manager':
        return 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/30';
      case 'purchasing':
        return 'bg-teal-500/15 text-teal-700 dark:text-teal-300 border-teal-500/30';
      case 'warehouse':
      case 'warehouse_picker':
        return 'bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-500/30';
      case 'receiving_clerk':
        return 'bg-blue-500/15 text-blue-700 dark:text-blue-300 border-blue-500/30';
      case 'cashier':
        return 'bg-sky-500/15 text-sky-700 dark:text-sky-300 border-sky-500/30';
      default:
        return 'bg-gray-500/15 text-gray-700 dark:text-gray-300 border-gray-500/30';
    }
  };

  return (
    <div className="space-y-6">
      {/* Header Banner */}
      <div
        className={`p-5 sm:p-6 rounded-2xl border transition-colors ${
          isLight
            ? 'bg-gradient-to-r from-emerald-50 via-white to-slate-50 border-emerald-900/10 shadow-[0_4px_20px_rgba(0,0,0,0.03)]'
            : 'bg-emerald-950/80 border-emerald-800/50'
        }`}
      >
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2">
              <h2 className={`text-xl sm:text-2xl font-bold tracking-tight ${isLight ? 'text-slate-900' : 'text-slate-100'}`}>
                Peran &amp; Shift Kerja
              </h2>
              <InfoTooltip text="Kontrol akses zona gudang, cabang, dan serah terima shift operasional staf." />
            </div>
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            <button
              onClick={() => setIsHandoverModalOpen(true)}
              className="flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs sm:text-sm font-semibold bg-[#0F4C3A] hover:bg-[#0F4C3A]/90 text-white shadow-sm transition-all"
            >
              <BadgeCheck className="w-4 h-4" />
              Serah Terima Shift
            </button>
            <button
              onClick={loadRbacData}
              disabled={isLoading}
              className={`flex items-center gap-2 px-3 py-2 rounded-xl text-xs font-medium border transition-all ${
                isLight
                  ? 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50 shadow-sm'
                  : 'bg-[#0B1714]/90 border-[#1A312A]/80 text-slate-200 hover:bg-[#132822]'
              }`}
            >
              <RefreshCw className={`w-3.5 h-3.5 ${isLoading ? 'animate-spin' : ''}`} />
              Muat Ulang
            </button>
          </div>
        </div>
      </div>

      {/* Active Session & Operator Switcher */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        {/* Current Active Staff Session Card */}
        <div
          className={`lg:col-span-1 p-5 rounded-2xl border flex flex-col justify-between ${
            isLight
              ? 'bg-white border-gray-200/90 shadow-[0_4px_16px_rgba(0,0,0,0.02)]'
              : 'bg-[#0B1714] border-[#1A312A]/80'
          }`}
        >
          <div>
            <div className="flex items-center justify-between mb-3">
              <span className={`text-[11px] font-bold uppercase tracking-wider ${isLight ? 'text-gray-400' : 'text-slate-400'}`}>
                Active Signed-In Operator
              </span>
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-500/30">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
                Live Session
              </span>
            </div>

            {currentSession ? (
              <div className="space-y-3">
                <div className="flex items-center gap-3">
                  <div className="w-12 h-12 rounded-xl bg-gradient-to-br from-[#0F4C3A] to-emerald-700 flex items-center justify-center text-white font-black text-lg shadow-md">
                    {currentSession.userName.slice(0, 2).toUpperCase()}
                  </div>
                  <div>
                    <h3 className={`text-base font-bold ${isLight ? 'text-gray-900' : 'text-slate-100'}`}>
                      {stripParenthesizedRoleSuffix(currentSession.userName)}
                    </h3>
                    <div className="flex items-center gap-1.5 mt-0.5">
                      <span className={`px-2 py-0.5 rounded-md text-[10px] font-extrabold border ${roleBadgeColor(currentSession.userRole)}`}>
                        {currentSession.userRole.replace(/_/g, ' ').toUpperCase()}
                      </span>
                      <span className="text-[11px] text-gray-400 dark:text-slate-400 font-mono">
                        #{currentSession.userId}
                      </span>
                    </div>
                  </div>
                </div>

                <div className={`p-3 rounded-xl border space-y-1.5 text-xs ${isLight ? 'bg-gray-50/70 border-gray-200' : 'bg-[#06100D] border-[#1A312A]/80'}`}>
                  <div className="flex items-center justify-between">
                    <span className="text-gray-400 dark:text-slate-400 flex items-center gap-1.5">
                      <Building2 className="w-3.5 h-3.5" /> Outlet Scope:
                    </span>
                    <span className="font-semibold text-right truncate max-w-[170px] dark:text-slate-100">
                      {currentSession.storeName}
                    </span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-gray-400 dark:text-slate-400 flex items-center gap-1.5">
                      <Clock className="w-3.5 h-3.5" /> Active Shift:
                    </span>
                    <span className="font-semibold font-mono dark:text-slate-100">
                      {currentSession.shiftName} ({currentSession.activeShiftId})
                    </span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-gray-400 dark:text-slate-400 flex items-center gap-1.5">
                      <Layers className="w-3.5 h-3.5" /> Storage Zones:
                    </span>
                    <div className="flex items-center gap-1 flex-wrap justify-end">
                      {currentSession.assignedZones.map((z) => (
                        <span key={z} className="px-1.5 py-0.2 rounded text-[10px] font-bold bg-[#0F4C3A]/10 text-[#0F4C3A] dark:text-emerald-400">
                          {z.replace(/_/g, ' ')}
                        </span>
                      ))}
                    </div>
                  </div>
                </div>
              </div>
            ) : (
              <div className="py-6 text-center text-sm text-gray-400 dark:text-slate-400">Loading operator session...</div>
            )}
          </div>

          <div className="mt-4 pt-3 border-t border-gray-200 dark:border-[#1A312A]/80 text-[11px] text-gray-400 dark:text-slate-400">
            🔒 All mutations are digitally watermarked with this operator ID and timestamp.
          </div>
        </div>

        {/* Read-Only Authorized Personnel Roster */}
        <div
          className={`lg:col-span-2 p-5 rounded-2xl border flex flex-col justify-between ${
            isLight
              ? 'bg-white border-gray-200/90 shadow-[0_4px_16px_rgba(0,0,0,0.02)]'
              : 'bg-[#0B1714] border-[#1A312A]/80'
          }`}
        >
          <div>
            <div className="flex items-center justify-between gap-2 flex-wrap mb-3">
              <div>
                <h3 className={`text-sm font-bold ${isLight ? 'text-gray-900' : 'text-slate-100'}`}>
                  {isId ? 'Daftar Personel Perusahaan Terotorisasi' : 'Authorized Enterprise Personnel Roster'}
                </h3>
                <p className="text-xs text-gray-400 dark:text-slate-400">
                  {isId
                    ? `Tersinkronisasi langsung dengan Manajemen Staf (${systemUsers.length > 0 ? systemUsers.length : availableProfiles.length} akun aktif). Gunakan Keluar untuk ganti operator.`
                    : `Synced live with Enterprise User Management (${systemUsers.length > 0 ? systemUsers.length : availableProfiles.length} active database users). Use Lock / Sign Out to switch accounts.`}
                </p>
              </div>
              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-bold bg-amber-500/10 text-amber-700 dark:text-amber-300 border border-amber-500/25">
                <Lock className="w-3 h-3" />
                {isId ? 'Sesi Terkunci' : 'Session Locked'} • {systemUsers.length > 0 ? systemUsers.length : availableProfiles.length} {isId ? 'Staf' : 'Users'}
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 max-h-[420px] overflow-y-auto pr-1">
              {systemUsers.length > 0
                ? systemUsers.map((user) => {
                    const isActiveSession =
                      currentSession?.userId === user.id || currentSession?.email === user.email;
                    const activeModulesCount = MODULE_PERMISSION_META.filter(
                      (m) => user.modulePermissions?.[m.key]?.view === true
                    ).length;
                    const cleanName = stripParenthesizedRoleSuffix(user.fullName);
                    return (
                      <div
                        key={user.id}
                        data-testid={`staff-card-${user.roleCode}`}
                        className={`p-3 rounded-xl border text-left relative flex flex-col justify-between transition-colors ${
                          isActiveSession
                            ? 'border-[#0F4C3A] bg-[#0F4C3A]/5 shadow-xs ring-1 ring-[#0F4C3A]'
                            : isLight
                            ? 'border-gray-200 bg-gray-50/40 hover:border-emerald-300/70'
                            : 'border-[#1A312A]/80 bg-[#06100D] hover:border-emerald-700/50'
                        }`}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0 flex-1">
                            <div
                              className="font-bold text-xs sm:text-sm text-gray-900 dark:text-slate-100 flex items-center gap-1.5"
                              title={cleanName}
                            >
                              <span className="truncate">{cleanName}</span>
                              {isActiveSession && (
                                <span className="w-2 h-2 rounded-full bg-emerald-500 shrink-0" />
                              )}
                            </div>
                            <div className="text-[11px] font-mono text-gray-500 dark:text-slate-400 mt-0.5 truncate">
                              @{user.username || user.email.split('@')[0]} · {user.email}
                            </div>
                            <div className="text-[11px] text-gray-500 dark:text-slate-400 truncate">
                              {user.branchName || user.branchId}
                            </div>
                          </div>
                          <span className={`px-2 py-0.5 rounded text-[10px] font-bold border shrink-0 whitespace-nowrap ${divisionBadgeColor(user.roleCode)}`}>
                            {user.divisionLabel}
                          </span>
                        </div>

                        <div className="mt-2.5 pt-2 border-t border-gray-100 dark:border-[#1A312A]/80 flex items-center justify-between gap-2 text-[10px] text-gray-400 dark:text-slate-400">
                          <span className="font-mono truncate">{user.roleCode}</span>
                          <div className="flex items-center gap-2 shrink-0">
                            <span className={`font-mono font-semibold whitespace-nowrap ${user.isActive ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-500'}`}>
                              {user.isActive
                                ? `${activeModulesCount} / ${MODULE_PERMISSION_META.length} ${isId ? 'Modul' : 'Modules'}`
                                : isId
                                  ? 'NONAKTIF'
                                  : 'INACTIVE'}
                            </span>
                            {canEditStaffProfiles && (
                              <button
                                type="button"
                                data-testid={`edit-staff-btn-${user.id}`}
                                onClick={() => openEditDrawer(user)}
                                className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md border border-emerald-500/30 bg-emerald-500/10 text-[#0A4D3C] dark:text-emerald-300 hover:bg-emerald-500/20 font-semibold text-[10px] transition-colors cursor-pointer"
                              >
                                <Edit3 className="w-2.5 h-2.5" />
                                <span>{isId ? 'Ubah' : 'Edit'}</span>
                              </button>
                            )}
                          </div>
                        </div>
                      </div>
                    );
                  })
                : availableProfiles.map((profile) => {
                    const isActive = currentSession?.userId === profile.userId;
                    return (
                      <div
                        key={profile.userId}
                        className={`p-3 rounded-xl border text-left relative flex flex-col justify-between ${
                          isActive
                            ? 'border-[#0F4C3A] bg-[#0F4C3A]/5 shadow-xs ring-1 ring-[#0F4C3A]'
                            : isLight
                            ? 'border-gray-200 bg-gray-50/40'
                            : 'border-[#1A312A]/80 bg-[#06100D]'
                        }`}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <div className="font-bold text-xs sm:text-sm text-gray-900 dark:text-slate-100 flex items-center gap-1.5">
                              {profile.userName}
                              {isActive && (
                                <span className="w-2 h-2 rounded-full bg-emerald-500" />
                              )}
                            </div>
                            <div className="text-[11px] text-gray-500 dark:text-slate-400 mt-0.5">
                              {profile.storeName}
                            </div>
                          </div>
                          <span className={`px-2 py-0.5 rounded text-[10px] font-bold border ${roleBadgeColor(profile.userRole)}`}>
                            {profile.userRole.replace(/_/g, ' ')}
                          </span>
                        </div>

                        <div className="mt-2.5 pt-2 border-t border-gray-100 dark:border-[#1A312A]/80 flex items-center justify-between text-[10px] text-gray-400 dark:text-slate-400">
                          <span>Shift: {profile.shiftName}</span>
                          <span className="font-mono">
                            {profile.isActive === false ? 'SUSPENDED' : `Zones: [${profile.assignedZones?.length ? profile.assignedZones.join(', ') : 'ALL'}]`}
                          </span>
                        </div>
                      </div>
                    );
                  })}
            </div>
          </div>

          <div className="mt-3 text-[11px] text-gray-400 dark:text-slate-400">
            🔒 Post-login session switching is disabled to enforce strict zero-trust privilege isolation. Click <strong>Lock / Sign Out</strong> to authenticate as another operator.
          </div>
        </div>
      </div>

      {/* Permissions Matrix & Zone Guard Verification */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        {/* Granular Permissions Inspection */}
        <div
          className={`lg:col-span-2 p-5 rounded-2xl border ${
            isLight
              ? 'bg-white border-gray-200/90 shadow-[0_4px_16px_rgba(0,0,0,0.02)]'
              : 'bg-[#0B1714] border-[#1A312A]/80'
          }`}
        >
          <div className="flex items-center justify-between mb-4">
            <div>
              <h3 className={`text-sm sm:text-base font-bold ${isLight ? 'text-gray-900' : 'text-slate-100'}`}>
                Granular Permissions Evaluated for Active Session
              </h3>
              <p className="text-xs text-gray-400 dark:text-slate-400">
                Rule engine evaluation based on role ({currentSession?.userRole}), active shift ({currentSession?.activeShiftId}), and outlet tag.
              </p>
            </div>
          </div>

          {currentSession && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <div className={`p-3 rounded-xl border flex items-center justify-between ${isLight ? 'bg-gray-50 border-gray-200' : 'bg-[#06100D] border-[#1A312A]/80'}`}>
                <div>
                  <span className="font-semibold block dark:text-slate-100">Store Point-of-Sale (POS) Terminal</span>
                  <span className="text-[11px] text-gray-400 dark:text-slate-400">Process checkout &amp; QRIS settlements</span>
                </div>
                {currentSession.permissions.canViewPos ? (
                  <span className="inline-flex items-center gap-1 whitespace-nowrap text-emerald-700 dark:text-emerald-400 font-bold text-[11px] bg-emerald-500/10 border border-emerald-500/25 px-2 py-0.5 rounded-full">
                    <CheckCircle2 className="w-3.5 h-3.5" /> Allowed
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1 whitespace-nowrap text-rose-600 dark:text-rose-400 font-bold text-[11px] bg-rose-500/10 border border-rose-500/25 px-2 py-0.5 rounded-full">
                    <XCircle className="w-3.5 h-3.5" /> Restricted
                  </span>
                )}
              </div>

              <div className={`p-3 rounded-xl border flex items-center justify-between ${isLight ? 'bg-gray-50 border-gray-200' : 'bg-[#06100D] border-[#1A312A]/80'}`}>
                <div>
                  <span className="font-semibold block dark:text-slate-100">Goods Receipt (GR) &amp; Dock Inwarding</span>
                  <span className="text-[11px] text-gray-400 dark:text-slate-400">Perform partial receipt &amp; lot logging</span>
                </div>
                {currentSession.permissions.canReceiveGoods ? (
                  <span className="inline-flex items-center gap-1 whitespace-nowrap text-emerald-700 dark:text-emerald-400 font-bold text-[11px] bg-emerald-500/10 border border-emerald-500/25 px-2 py-0.5 rounded-full">
                    <CheckCircle2 className="w-3.5 h-3.5" /> Allowed
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1 whitespace-nowrap text-rose-600 dark:text-rose-400 font-bold text-[11px] bg-rose-500/10 border border-rose-500/25 px-2 py-0.5 rounded-full">
                    <XCircle className="w-3.5 h-3.5" /> Restricted
                  </span>
                )}
              </div>

              <div className={`p-3 rounded-xl border flex items-center justify-between ${isLight ? 'bg-gray-50 border-gray-200' : 'bg-[#06100D] border-[#1A312A]/80'}`}>
                <div>
                  <span className="font-semibold block dark:text-slate-100">Purchase Order (PO) Final Approval</span>
                  <span className="text-[11px] text-gray-400 dark:text-slate-400">Authorize binding vendor orders &amp; AP balance</span>
                </div>
                {currentSession.permissions.canApprovePurchaseOrder ? (
                  <span className="inline-flex items-center gap-1 whitespace-nowrap text-emerald-700 dark:text-emerald-400 font-bold text-[11px] bg-emerald-500/10 border border-emerald-500/25 px-2 py-0.5 rounded-full">
                    <CheckCircle2 className="w-3.5 h-3.5" /> Allowed
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1 whitespace-nowrap text-rose-600 dark:text-rose-400 font-bold text-[11px] bg-rose-500/10 border border-rose-500/25 px-2 py-0.5 rounded-full">
                    <XCircle className="w-3.5 h-3.5" /> Restricted
                  </span>
                )}
              </div>

              <div className={`p-3 rounded-xl border flex items-center justify-between ${isLight ? 'bg-gray-50 border-gray-200' : 'bg-[#06100D] border-[#1A312A]/80'}`}>
                <div>
                  <span className="font-semibold block dark:text-slate-100">Financial P&amp;L &amp; Balance Sheet Access</span>
                  <span className="text-[11px] text-gray-400 dark:text-slate-400">Inspect gross margins &amp; net profitability</span>
                </div>
                {currentSession.permissions.canViewFinancePnL ? (
                  <span className="inline-flex items-center gap-1 whitespace-nowrap text-emerald-700 dark:text-emerald-400 font-bold text-[11px] bg-emerald-500/10 border border-emerald-500/25 px-2 py-0.5 rounded-full">
                    <CheckCircle2 className="w-3.5 h-3.5" /> Allowed
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1 whitespace-nowrap text-rose-600 dark:text-rose-400 font-bold text-[11px] bg-rose-500/10 border border-rose-500/25 px-2 py-0.5 rounded-full">
                    <XCircle className="w-3.5 h-3.5" /> Restricted
                  </span>
                )}
              </div>

              <div className={`p-3 rounded-xl border flex items-center justify-between ${isLight ? 'bg-gray-50 border-gray-200' : 'bg-[#06100D] border-[#1A312A]/80'}`}>
                <div>
                  <span className="font-semibold block dark:text-slate-100">Inventory Adjustments &amp; Stocktake</span>
                  <span className="text-[11px] text-gray-400 dark:text-slate-400">Modify physical stock count without GR</span>
                </div>
                {currentSession.permissions.canAdjustInventory ? (
                  <span className="inline-flex items-center gap-1 whitespace-nowrap text-emerald-700 dark:text-emerald-400 font-bold text-[11px] bg-emerald-500/10 border border-emerald-500/25 px-2 py-0.5 rounded-full">
                    <CheckCircle2 className="w-3.5 h-3.5" /> Allowed
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1 whitespace-nowrap text-rose-600 dark:text-rose-400 font-bold text-[11px] bg-rose-500/10 border border-rose-500/25 px-2 py-0.5 rounded-full">
                    <XCircle className="w-3.5 h-3.5" /> Restricted
                  </span>
                )}
              </div>

              <div className={`p-3 rounded-xl border flex items-center justify-between ${isLight ? 'bg-gray-50 border-gray-200' : 'bg-[#06100D] border-[#1A312A]/80'}`}>
                <div>
                  <span className="font-semibold block dark:text-slate-100">Store Emergency Closure Override</span>
                  <span className="text-[11px] text-gray-400 dark:text-slate-400">Halt online routing &amp; trigger customer broadcast</span>
                </div>
                {currentSession.permissions.canOverrideStoreClosure ? (
                  <span className="inline-flex items-center gap-1 whitespace-nowrap text-emerald-700 dark:text-emerald-400 font-bold text-[11px] bg-emerald-500/10 border border-emerald-500/25 px-2 py-0.5 rounded-full">
                    <CheckCircle2 className="w-3.5 h-3.5" /> Allowed
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1 whitespace-nowrap text-rose-600 dark:text-rose-400 font-bold text-[11px] bg-rose-500/10 border border-rose-500/25 px-2 py-0.5 rounded-full">
                    <XCircle className="w-3.5 h-3.5" /> Restricted
                  </span>
                )}
              </div>
            </div>
          )}
        </div>

        {/* Live Warehouse Physical Zone Access Guard */}
        <div
          className={`p-5 rounded-2xl border flex flex-col justify-between ${
            isLight
              ? 'bg-white border-gray-200/90 shadow-[0_4px_16px_rgba(0,0,0,0.02)]'
              : 'bg-[#0B1714] border-[#1A312A]/80'
          }`}
        >
          <div>
            <div className="flex items-center gap-2 mb-2">
              <div className="p-1.5 rounded-lg bg-indigo-500/10 text-indigo-600 dark:text-indigo-400">
                <Thermometer className="w-4 h-4" />
              </div>
              <div>
                <h3 className={`text-sm font-bold ${isLight ? 'text-gray-900' : 'text-slate-100'}`}>
                  Zone Access Guard (IoT)
                </h3>
                <p className="text-[11px] text-gray-400 dark:text-slate-400">
                  Backend check for physical warehouse security turnstiles &amp; picking bays.
                </p>
              </div>
            </div>

            <div className="space-y-2 mt-3">
              {(['ambient', 'cold_chilled', 'freezer'] as StorageZoneType[]).map((zone) => {
                const isAssigned = currentSession?.assignedZones.includes(zone) || currentSession?.assignedZones.includes('all' as any);
                return (
                  <button
                    key={zone}
                    onClick={() => handleTestZoneAccess(zone)}
                    disabled={isTestingZone}
                    className={`w-full p-2.5 rounded-xl border text-xs flex items-center justify-between transition-all ${
                      testedZone === zone && zoneTestResult
                        ? zoneTestResult.authorized
                          ? 'border-emerald-500 bg-emerald-500/10'
                          : 'border-rose-500 bg-rose-500/10'
                        : isLight
                        ? 'border-gray-200 hover:bg-gray-50'
                        : 'border-[#1A312A]/80 bg-[#06100D] hover:bg-[#0B1714]/60'
                    }`}
                  >
                    <div className="text-left">
                      <span className="font-bold capitalize block dark:text-slate-100">
                        {zone.replace(/_/g, ' ')} Storage Zone
                      </span>
                      <span className="text-[10px] text-gray-400 dark:text-slate-400">
                        {zone === 'ambient' ? '20°C - 25°C Ambient' : zone === 'cold_chilled' ? '0°C - 4°C Fresh' : '-18°C Deep Frozen'}
                      </span>
                    </div>

                    <div className="flex items-center gap-1.5">
                      {isAssigned ? (
                        <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-emerald-500/20 text-emerald-700 dark:text-emerald-300">
                          Assigned
                        </span>
                      ) : (
                        <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-slate-500/20 text-slate-600 dark:text-slate-300">
                          Restricted
                        </span>
                      )}
                      <ChevronRight className="w-3.5 h-3.5 text-gray-400 dark:text-slate-400" />
                    </div>
                  </button>
                );
              })}
            </div>

            {/* Test Feedback Box */}
            {zoneTestResult && (
              <div
                className={`mt-4 p-3 rounded-xl border text-xs ${
                  zoneTestResult.authorized
                    ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-800 dark:text-emerald-200'
                    : 'bg-rose-500/10 border-rose-500/30 text-rose-800 dark:text-rose-200'
                }`}
              >
                <div className="flex items-start gap-2">
                  {zoneTestResult.authorized ? (
                    <ShieldCheck className="w-4 h-4 text-emerald-600 flex-shrink-0 mt-0.5" />
                  ) : (
                    <ShieldAlert className="w-4 h-4 text-rose-600 flex-shrink-0 mt-0.5" />
                  )}
                  <div>
                    <span className="font-bold">
                      {zoneTestResult.authorized ? 'ACCESS GRANTED' : 'ACCESS RESTRICTED'}
                    </span>
                    <p className="text-[11px] mt-0.5">{zoneTestResult.message}</p>
                  </div>
                </div>
              </div>
            )}
          </div>

          <div className="mt-3 text-[11px] text-gray-400 dark:text-slate-400">
            Turnstile logs are recorded to the central Security Audit Trail.
          </div>
        </div>
      </div>

      {/* Shift Handover Sign-Off Modal */}
      {isHandoverModalOpen && typeof document !== 'undefined' && createPortal(
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-3 sm:p-4 bg-black/75 backdrop-blur-xs overflow-y-auto">
          <div
            className={`w-full max-w-[95vw] sm:max-w-md rounded-2xl border shadow-2xl p-4 sm:p-5 my-auto ${
              isLight ? 'bg-white border-gray-200 text-gray-900' : 'bg-[#0B1714] border-[#1A312A]/80 text-slate-100'
            }`}
          >
            <div className="flex items-center justify-between pb-3 border-b border-gray-100 dark:border-[#1A312A]/80 mb-4">
              <div className="flex items-center gap-2">
                <div className="p-2 rounded-xl bg-[#0F4C3A] text-white">
                  <BadgeCheck className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="font-bold text-sm">Shift Handover Sign-Off</h3>
                  <p className="text-[11px] text-gray-400 dark:text-slate-400">Seal shift logs &amp; transfer custody</p>
                </div>
              </div>
              <button
                onClick={() => setIsHandoverModalOpen(false)}
                className={`p-1.5 rounded-lg transition-colors cursor-pointer ${
                  isLight ? 'hover:bg-gray-100 text-gray-500' : 'hover:bg-[#132822] text-slate-400'
                }`}
                aria-label="Close modal"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="space-y-3 text-xs">
              <div>
                <label className="font-semibold block mb-1 text-slate-800 dark:text-slate-200">Outgoing Shift Leader</label>
                <div className="p-2.5 rounded-xl border bg-gray-50 dark:bg-[#06100D] border-gray-200 dark:border-[#1A312A]/80 font-bold">
                  {currentSession?.userName} ({currentSession?.shiftName} - {currentSession?.activeShiftId})
                </div>
              </div>

              <div>
                <label className="font-semibold block mb-1 text-slate-800 dark:text-slate-200">Receiving Shift</label>
                <select
                  value={handoverNextShift}
                  onChange={(e) => setHandoverNextShift(e.target.value)}
                  className={`w-full p-2.5 rounded-xl border ${
                    isLight ? "bg-white border-slate-300 text-slate-900" : "bg-[#06100D] border-[#1A312A]/80 text-slate-100"
                  }`}
                >
                  <option value="Afternoon Shift">Afternoon Shift (14:00 - 22:00)</option>
                  <option value="Night Restock Shift">Night Restock Shift (22:00 - 06:00)</option>
                  <option value="Morning Opening Shift">Morning Opening Shift (06:00 - 14:00)</option>
                </select>
              </div>

              <div>
                <label className="font-semibold block mb-1 text-slate-800 dark:text-slate-200">Handover Observations &amp; Chiller Status</label>
                <textarea
                  rows={3}
                  value={handoverNotes}
                  onChange={(e) => setHandoverNotes(e.target.value)}
                  placeholder="e.g. All cold-chain chillers within 1.5°C tolerance. 2 pending express fulfillment orders handed over to incoming team."
                  className={`w-full p-2.5 rounded-xl border ${
                    isLight ? "bg-white border-slate-300 text-slate-900" : "bg-[#06100D] border-[#1A312A]/80 text-slate-100 placeholder:text-slate-500"
                  }`}
                />
              </div>

              <div className="p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/20 text-[11px] text-emerald-800 dark:text-emerald-300">
                🔒 Cryptographic digital signature will be stamped to the Security Audit Log with timestamp and shift balance records.
              </div>

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setIsHandoverModalOpen(false)}
                  className="px-3 py-1.5 rounded-xl border border-gray-200 dark:border-[#1A312A]/80 text-xs font-semibold text-gray-500 dark:text-slate-300 hover:text-gray-700 dark:hover:text-slate-100"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={isSubmittingHandover}
                  onClick={async () => {
                    setIsSubmittingHandover(true);
                    try {
                      const res = await apiClient.submitRbacHandover({
                        nextShift: handoverNextShift,
                        notes: handoverNotes || 'Standard shift custody sign-off.',
                        outgoingUserId: currentSession?.userId,
                        outgoingUserName: currentSession?.userName,
                      });
                      setIsHandoverModalOpen(false);
                      setHandoverNotes('');
                      onShowToast(
                        'Shift Handover Certified',
                        res.message || `Handover to ${handoverNextShift} signed off by ${currentSession?.userName}. Audit ID: ${res.auditRecord?.id}`
                      );
                    } catch (err: any) {
                      onShowToast('Handover Failed', err?.message || 'Failed to stamp handover');
                    } finally {
                      setIsSubmittingHandover(false);
                    }
                  }}
                  className="px-4 py-2 rounded-xl text-xs font-semibold bg-[#0F4C3A] hover:bg-[#0F4C3A]/90 text-white disabled:opacity-50"
                >
                  {isSubmittingHandover ? 'Stamping...' : 'Confirm & Stamp Handover'}
                </button>
              </div>
            </div>
          </div>
        </div>,
        document.body
      )}
      {/* Slide-Over Staff Profile & Access Editor Drawer (Owner Only) */}
      {editingUser && typeof document !== 'undefined' && createPortal(
        <div
          data-testid="staff-profile-edit-drawer"
          className="fixed inset-0 z-[100] flex justify-end bg-[#06100D]/60 backdrop-blur-xs"
          onClick={() => !isSavingUser && setEditingUser(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className={`w-full max-w-md h-full flex flex-col border-l shadow-2xl overflow-hidden ${
              isLight
                ? 'bg-white border-[#D8E8E0] text-[#0F241D]'
                : 'dark bg-[#0B1714] border-emerald-400/20 text-emerald-50'
            }`}
          >
            <div className="px-5 py-4 border-b border-[#DCEBE3] dark:border-emerald-400/15 bg-[#F2F7F5] dark:bg-[#06100D] flex items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-bold text-[#0F241D] dark:text-emerald-50">
                  {isId ? 'Ubah Profil & Akses Staf' : 'Edit Staff Profile & Access'}
                </h3>
                <p className="text-[11px] font-mono text-[#4B635B] dark:text-emerald-100/60">
                  ID: {editingUser.id}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setEditingUser(null)}
                disabled={isSavingUser}
                className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-200/70 dark:hover:bg-[#132822] cursor-pointer"
                aria-label="Close"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveStaffProfile} className="flex-1 overflow-y-auto p-5 space-y-4">
              <div>
                <label className="block text-xs font-semibold mb-1 text-[#0F241D] dark:text-emerald-100">
                  {isId ? 'Nama Lengkap' : 'Full Name'}
                </label>
                <input
                  type="text"
                  required
                  value={editFullName}
                  onChange={(e) => setEditFullName(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-[#D8E8E0] dark:border-emerald-400/20 bg-white dark:bg-[#06100D] text-xs font-medium focus:outline-none focus:ring-2 focus:ring-[#0A4D3C]"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold mb-1 text-[#0F241D] dark:text-emerald-100">
                    Username
                  </label>
                  <input
                    type="text"
                    required
                    value={editUsername}
                    onChange={(e) => setEditUsername(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border border-[#D8E8E0] dark:border-emerald-400/20 bg-white dark:bg-[#06100D] text-xs font-mono focus:outline-none focus:ring-2 focus:ring-[#0A4D3C]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1 text-[#0F241D] dark:text-emerald-100">
                    Email
                  </label>
                  <input
                    type="email"
                    required
                    value={editEmail}
                    onChange={(e) => setEditEmail(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border border-[#D8E8E0] dark:border-emerald-400/20 bg-white dark:bg-[#06100D] text-xs font-mono focus:outline-none focus:ring-2 focus:ring-[#0A4D3C]"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold mb-1 text-[#0F241D] dark:text-emerald-100">
                  {isId ? 'Peran / Divisi (15 Peran ERP)' : 'Assigned Role (15 ERP Roles)'}
                </label>
                <select
                  value={editRoleCode}
                  onChange={(e) => setEditRoleCode(e.target.value as DivisionRoleCode)}
                  className="w-full px-3 py-2 rounded-lg border border-[#D8E8E0] dark:border-emerald-400/20 bg-white dark:bg-[#06100D] text-xs font-semibold focus:outline-none focus:ring-2 focus:ring-[#0A4D3C]"
                >
                  {RBAC_DEPARTMENT_GROUPS.map((grp) => (
                    <optgroup key={grp.id} label={isId ? grp.labelId : grp.labelEn}>
                      {grp.roles.map((rc) => (
                        <option key={rc} value={rc}>
                          {DIVISION_ROLE_PRESETS[rc] ? (dict.rbacMeta.presets[rc]?.divisionLabel || DIVISION_ROLE_PRESETS[rc].divisionLabel) : rc} ({rc})
                        </option>
                      ))}
                    </optgroup>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold mb-1 text-[#0F241D] dark:text-emerald-100">
                  {isId ? 'Cabang / Cakupan Outlet' : 'Assigned Branch / Scope'}
                </label>
                <select
                  value={editBranchId}
                  onChange={(e) => setEditBranchId(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-[#D8E8E0] dark:border-emerald-400/20 bg-white dark:bg-[#06100D] text-xs font-semibold focus:outline-none focus:ring-2 focus:ring-[#0A4D3C]"
                >
                  <option value="ALL">
                    {isId ? 'Semua Cabang (Consolidated / HQ)' : 'All Branches (Consolidated / HQ)'}
                  </option>
                  {branchOptions
                    .filter((b) => b.id !== 'ALL')
                    .map((b) => (
                      <option key={b.id} value={b.id}>
                        {b.name}
                      </option>
                    ))}
                </select>
              </div>

              <div className="flex items-center justify-between p-3 rounded-xl border border-[#DCEBE3] dark:border-emerald-400/15 bg-[#F7FAF8] dark:bg-[#06100D]">
                <div>
                  <div className="text-xs font-bold text-[#0F241D] dark:text-emerald-50">
                    {isId ? 'Status Akun Aktif' : 'Active Account Status'}
                  </div>
                  <div className="text-[11px] text-[#4B635B] dark:text-emerald-100/60">
                    {isId
                      ? 'Nonaktifkan untuk menangguhkan akses masuk staf ini.'
                      : 'Disable to temporarily suspend sign-in access for this operator.'}
                  </div>
                </div>
                <input
                  type="checkbox"
                  checked={editIsActive}
                  disabled={isOwnerRoleCode(editingUser.roleCode)}
                  onChange={(e) => setEditIsActive(e.target.checked)}
                  className="h-4 w-4 rounded border-[#C6DCD1] text-[#0A4D3C] focus:ring-[#0A4D3C] cursor-pointer disabled:opacity-50"
                />
              </div>

              <div className="pt-3 border-t border-[#DCEBE3] dark:border-emerald-400/15 flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setEditingUser(null)}
                  disabled={isSavingUser}
                  className="px-3.5 py-2 rounded-lg text-xs font-semibold border border-slate-300 dark:border-[#1A312A] hover:bg-slate-100 dark:hover:bg-[#132822] cursor-pointer"
                >
                  {isId ? 'Batal' : 'Cancel'}
                </button>
                <button
                  type="submit"
                  disabled={isSavingUser}
                  data-testid="save-staff-profile-btn"
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-bold bg-[#0A4D3C] hover:bg-[#083B2E] text-white shadow-xs disabled:opacity-60 cursor-pointer"
                >
                  <Save className="w-3.5 h-3.5" />
                  <span>{isSavingUser ? (isId ? 'Menyimpan...' : 'Saving...') : (isId ? 'Simpan Perubahan' : 'Save Changes')}</span>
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
