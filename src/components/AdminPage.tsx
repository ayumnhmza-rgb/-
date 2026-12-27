import { useCallback, useEffect, useState, type FormEvent } from 'react';
import {
  KeyRound,
  Lock,
  LogOut,
  Plus,
  Settings,
  Shield,
  ShieldCheck,
  Trash2,
  UserCog,
  X,
} from 'lucide-react';
import { apiFetch, ApiError, getAuthToken, setAuthToken } from '../lib/api';
import { formatDateTimeAr, PERSONNEL_ACTION_LABELS } from '../lib/format';
import {
  PERMISSION_LABELS,
  REPORT_TYPE_META,
  type AuditLog,
  type AuthSession,
  type DispatchReport,
  type Officer,
  type PersonnelLog,
  type Rank,
  type RankPermissions,
  type SystemSettings,
} from '../types/lspd';

interface AdminPageProps {
  isAdmin: boolean;
  standalone?: boolean;
  onAdminStateChanged: (isAdmin: boolean, session?: AuthSession) => void;
  onNotify: (msg: string, tone?: 'success' | 'error') => void;
  refreshTrigger: number;
}

type AdminTab = 'officers' | 'ranks' | 'reports' | 'settings' | 'logs';

export function AdminPage({ isAdmin, standalone = false, onAdminStateChanged, onNotify, refreshTrigger }: AdminPageProps) {
  const [pin, setPin] = useState('');
  const [unlocking, setUnlocking] = useState(false);
  const [unlockError, setUnlockError] = useState<string | null>(null);

  const [tab, setTab] = useState<AdminTab>('officers');
  const [loading, setLoading] = useState(false);
  const [officers, setOfficers] = useState<Officer[]>([]);
  const [ranks, setRanks] = useState<Rank[]>([]);
  const [reports, setReports] = useState<DispatchReport[]>([]);
  const [settings, setSettings] = useState<SystemSettings | null>(null);
  const [personnelLogs, setPersonnelLogs] = useState<PersonnelLog[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditLog[]>([]);
  const [activeSessionsCount, setActiveSessionsCount] = useState(0);

  // Edit officer permissions modal
  const [permTarget, setPermTarget] = useState<Officer | null>(null);
  const [permDraft, setPermDraft] = useState<Partial<RankPermissions>>({});

  // Quick Edit officer modal (name/code/rank)
  const [editOfficer, setEditOfficer] = useState<Officer | null>(null);
  const [editName, setEditName] = useState('');
  const [editCode, setEditCode] = useState('');
  const [editRankId, setEditRankId] = useState(0);

  // New Rank modal
  const [newRankOpen, setNewRankOpen] = useState(false);
  const [newRankName, setNewRankName] = useState('');
  const [newRankLevel, setNewRankLevel] = useState(17);
  const [newRankColor, setNewRankColor] = useState('#3B82F6');

  // Hire Officer form inside admin
  const [hireOpen, setHireOpen] = useState(false);
  const [hireName, setHireName] = useState('');
  const [hireCode, setHireCode] = useState('');
  const [hireRankId, setHireRankId] = useState(0);

  // Settings draft
  const [newAdminPin, setNewAdminPin] = useState('');
  const [savingSettings, setSavingSettings] = useState(false);

  const loadOverview = useCallback(async () => {
    if (!isAdmin) return;
    setLoading(true);
    try {
      const data = await apiFetch<{
        officers: Officer[];
        ranks: Rank[];
        reports: DispatchReport[];
        settings: SystemSettings;
        personnelLogs: PersonnelLog[];
        auditLogs: AuditLog[];
        activeSessionsCount: number;
      }>('/api/admin/overview');
      setOfficers(data.officers);
      setRanks(data.ranks);
      setReports(data.reports);
      setSettings(data.settings);
      setPersonnelLogs(data.personnelLogs);
      setAuditLogs(data.auditLogs);
      setActiveSessionsCount(data.activeSessionsCount);
      if (data.ranks.length > 0 && hireRankId === 0) {
        setHireRankId(data.ranks[0].id);
      }
    } catch (err) {
      if (err instanceof ApiError && err.status === 403) {
        onAdminStateChanged(false);
      } else {
        onNotify(err instanceof Error ? err.message : 'تعذر تحميل لوحة المسؤول', 'error');
      }
    } finally {
      setLoading(false);
    }
  }, [isAdmin, hireRankId, onAdminStateChanged, onNotify]);

  useEffect(() => {
    void loadOverview();
  }, [loadOverview, refreshTrigger]);

  async function handleUnlock(e: FormEvent) {
    e.preventDefault();
    setUnlockError(null);
    if (!pin.trim()) {
      setUnlockError('يرجى إدخال الرمز السري للمسؤول.');
      return;
    }
    setUnlocking(true);
    try {
      if (standalone && !getAuthToken()) {
        const res = await apiFetch<{ token: string; session: AuthSession }>('/api/admin/standalone-unlock', {
          method: 'POST',
          body: JSON.stringify({ pin: pin.trim() }),
        });
        setAuthToken(res.token);
        setPin('');
        onAdminStateChanged(true, res.session);
        onNotify('تم تفعيل صلاحية مسؤول البرنامج بنجاح.');
      } else {
        await apiFetch('/api/admin/unlock', {
          method: 'POST',
          body: JSON.stringify({ pin: pin.trim() }),
        });
        setPin('');
        onAdminStateChanged(true);
        onNotify('تم تفعيل صلاحية مسؤول البرنامج بنجاح.');
      }
    } catch (err) {
      setUnlockError(err instanceof Error ? err.message : 'الرمز السري غير صحيح.');
    } finally {
      setUnlocking(false);
    }
  }

  async function handleLock() {
    try {
      await apiFetch('/api/admin/lock', {
        method: 'POST',
        body: JSON.stringify({ revoke: standalone }),
      });
    } catch {
      // Clear local state cleanly even if session already expired
    }
    if (standalone) {
      setAuthToken(null);
    }
    onAdminStateChanged(false);
    onNotify('تم قفل لوحة مسؤول البرنامج.');
  }

  async function handleHire(e: FormEvent) {
    e.preventDefault();
    try {
      await apiFetch('/api/recruitment/hire', {
        method: 'POST',
        body: JSON.stringify({
          name: hireName.trim(),
          code: hireCode.trim(),
          rankId: hireRankId,
          notes: 'توظيف مباشر من مسؤول البرنامج',
        }),
      });
      setHireName('');
      setHireCode('');
      setHireOpen(false);
      onNotify('تم توظيف العسكري بنجاح.');
      await loadOverview();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'فشل التوظيف', 'error');
    }
  }

  async function handleSaveOfficerEdit(e: FormEvent) {
    e.preventDefault();
    if (!editOfficer) return;
    try {
      await apiFetch(`/api/recruitment/${editOfficer.id}`, {
        method: 'PATCH',
        body: JSON.stringify({
          name: editName.trim(),
          code: editCode.trim(),
          rankId: editRankId,
        }),
      });
      setEditOfficer(null);
      onNotify('تم تحديث بيانات وكود ورتبة العسكري.');
      await loadOverview();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'فشل التعديل', 'error');
    }
  }

  async function handleSavePermissions(e: FormEvent) {
    e.preventDefault();
    if (!permTarget) return;
    try {
      await apiFetch(`/api/admin/officers/${permTarget.id}/permissions`, {
        method: 'PATCH',
        body: JSON.stringify({ overrides: Object.keys(permDraft).length > 0 ? permDraft : null }),
      });
      setPermTarget(null);
      onNotify('تم حفظ صلاحيات المستخدم المخصصة.');
      await loadOverview();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'فشل حفظ الصلاحيات', 'error');
    }
  }

  async function handleForceLogout(officer: Officer) {
    try {
      await apiFetch(`/api/admin/officers/${officer.id}/force-logout`, { method: 'POST' });
      onNotify(`تم إنهاء جلسة ${officer.name} قسرياً.`);
      await loadOverview();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'تعذر إنهاء الجلسة', 'error');
    }
  }

  async function handleDismissToggle(officer: Officer) {
    try {
      if (officer.isActive) {
        await apiFetch(`/api/recruitment/${officer.id}/dismiss`, {
          method: 'POST',
          body: JSON.stringify({ reason: 'فصل من مسؤول البرنامج' }),
        });
        onNotify(`تم فصل ${officer.name}.`);
      } else {
        await apiFetch(`/api/recruitment/${officer.id}/restore`, { method: 'POST' });
        onNotify(`تمت إعادة ${officer.name} للخدمة.`);
      }
      await loadOverview();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'تعذر تنفيذ الإجراء', 'error');
    }
  }

  async function handleDeleteOfficer(officer: Officer) {
    try {
      await apiFetch(`/api/admin/officers/${officer.id}`, { method: 'DELETE' });
      onNotify(`تم حذف حساب ${officer.name} نهائياً.`);
      await loadOverview();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'تعذر حذف الحساب', 'error');
    }
  }

  async function handleToggleRankPermission(rank: Rank, key: keyof RankPermissions) {
    const updatedPerms: RankPermissions = { ...rank.permissions, [key]: !rank.permissions[key] };
    try {
      await apiFetch(`/api/admin/ranks/${rank.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ permissions: updatedPerms }),
      });
      await loadOverview();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'تعذر تعديل صلاحية الرتبة', 'error');
    }
  }

  async function handleCreateRank(e: FormEvent) {
    e.preventDefault();
    try {
      await apiFetch('/api/admin/ranks', {
        method: 'POST',
        body: JSON.stringify({
          name: newRankName.trim(),
          level: Number(newRankLevel),
          badgeColor: newRankColor,
          permissions: {
            canViewDashboard: true,
            canViewOfficers: true,
            canToggleDuty: true,
            canToggleOtherDuty: newRankLevel >= 7,
            canViewMap: true,
            canCreateReport: true,
            canClaimReport: true,
            canCloseReport: newRankLevel >= 5,
            canAccessRecruitment: newRankLevel >= 12,
            canHire: newRankLevel >= 12,
            canPromote: newRankLevel >= 12,
            canDemote: newRankLevel >= 12,
            canEditOfficer: newRankLevel >= 12,
            canDismiss: newRankLevel >= 12,
          },
        }),
      });
      setNewRankName('');
      setNewRankOpen(false);
      onNotify('تمت إضافة الرتبة الجديدة بنجاح.');
      await loadOverview();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'تعذر إضافة الرتبة', 'error');
    }
  }

  async function handleDeleteRank(rank: Rank) {
    try {
      await apiFetch(`/api/admin/ranks/${rank.id}`, { method: 'DELETE' });
      onNotify(`تم حذف رتبة ${rank.name}.`);
      await loadOverview();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'تعذر حذف الرتبة', 'error');
    }
  }

  async function handleSaveSettings(e: FormEvent) {
    e.preventDefault();
    if (!settings) return;
    setSavingSettings(true);
    try {
      const payload: Partial<SystemSettings> & { newAdminPin?: string } = { ...settings };
      if (newAdminPin.trim()) {
        payload.newAdminPin = newAdminPin.trim();
      }
      const data = await apiFetch<{ settings: SystemSettings }>('/api/admin/settings', {
        method: 'PATCH',
        body: JSON.stringify(payload),
      });
      setSettings(data.settings);
      setNewAdminPin('');
      onNotify('تم حفظ إعدادات البرنامج بنجاح.');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'فشل حفظ الإعدادات', 'error');
    } finally {
      setSavingSettings(false);
    }
  }

  async function handleCloseReportAdmin(id: number) {
    await apiFetch(`/api/reports/${id}/close`, { method: 'POST' });
    onNotify(`تم إغلاق البلاغ #${id}.`);
    await loadOverview();
  }

  async function handleDeleteReportAdmin(id: number) {
    await apiFetch(`/api/reports/${id}`, { method: 'DELETE' });
    onNotify(`تم حذف البلاغ #${id} نهائياً.`);
    await loadOverview();
  }

  if (!isAdmin) {
    return (
      <div className="max-w-md mx-auto mt-10 rounded-xl bg-[#0E0E12] border border-[#26262B] p-8 animate-fade-in">
        <div className="w-14 h-14 mx-auto rounded-full bg-[#1A1A1F] border border-[#DC2626]/40 flex items-center justify-center mb-5">
          <Lock className="w-6 h-6 text-[#F87171]" />
        </div>
        <h2 className="font-display font-bold text-2xl text-white text-center">مسؤول البرنامج</h2>
        <p className="mt-2 text-sm text-[#A1A1AA] text-center leading-relaxed">
          هذا القسم محمي بالكامل من جهة الخادم. أدخل الرمز السري المخصص للمسؤول لفتح لوحة التحكم الكاملة.
        </p>

        {unlockError && (
          <div className="mt-5 p-3 rounded-lg bg-red-950/50 border border-red-500/40 text-red-200 text-xs text-center">
            {unlockError}
          </div>
        )}

        <form onSubmit={handleUnlock} className="mt-6 space-y-4">
          <div>
            <label htmlFor="admin-secret-pin" className="block text-xs font-medium text-[#E4E4E7] mb-2">
              الرمز السري للمسؤول
            </label>
            <div className="relative">
              <KeyRound className="w-4 h-4 text-[#71717A] absolute right-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                id="admin-secret-pin"
                type="password"
                dir="ltr"
                value={pin}
                onChange={(e) => setPin(e.target.value)}
                placeholder="•••••"
                className="w-full h-11 pr-10 pl-4 rounded-lg bg-[#050505] border border-[#2E2427] text-white font-mono text-center tracking-[0.35em] focus:outline-none focus:border-[#DC2626]"
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={unlocking}
            className="w-full h-11 rounded-lg bg-[#DC2626] hover:bg-[#B91C1C] text-white font-semibold text-sm flex items-center justify-center gap-2 transition-colors"
          >
            <ShieldCheck className="w-4 h-4" />
            <span>{unlocking ? 'جاري التحقق...' : 'دخول لوحة المسؤول'}</span>
          </button>
        </form>
      </div>
    );
  }

  return (
    <div className="space-y-6 animate-fade-in">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <p className="text-xs font-medium text-[#E0C068] mb-1">صلاحية عليا مفعلة</p>
          <h2 className="font-display font-bold text-2xl text-white">لوحة تحكم مسؤول البرنامج</h2>
          <p className="mt-1 text-sm text-[#A1A1AA]">
            التحكم الكامل بالعساكر، الرتب، الأكواد، الصلاحيات، البلاغات، الإعدادات وسجل العمليات.
          </p>
        </div>

        <button
          type="button"
          onClick={() => void handleLock()}
          className="h-9 px-4 rounded-lg bg-[#1A1A1F] hover:bg-red-950/70 text-[#E4E4E7] hover:text-red-300 border border-[#3A2226] text-xs font-semibold inline-flex items-center gap-1.5 self-start transition-colors"
        >
          <Lock className="w-3.5 h-3.5" />
          <span>قفل وضع المسؤول</span>
        </button>
      </div>

      {/* Overview Stats */}
      <div className="grid grid-cols-2 lg:grid-cols-4 rounded-xl bg-[#0E0E12] border border-[#26262B] divide-y lg:divide-y-0 lg:divide-x lg:divide-x-reverse divide-[#26262B]">
        <div className="p-5">
          <p className="text-xs text-[#A1A1AA]">إجمالي الحسابات</p>
          <p className="font-mono text-2xl font-semibold text-white mt-1 tabular-nums">{officers.length}</p>
        </div>
        <div className="p-5">
          <p className="text-xs text-[#A1A1AA]">الجلسات النشطة</p>
          <p className="font-mono text-2xl font-semibold text-emerald-400 mt-1 tabular-nums">{activeSessionsCount}</p>
        </div>
        <div className="p-5">
          <p className="text-xs text-[#A1A1AA]">عدد الرتب</p>
          <p className="font-mono text-2xl font-semibold text-[#E0C068] mt-1 tabular-nums">{ranks.length}</p>
        </div>
        <div className="p-5">
          <p className="text-xs text-[#A1A1AA]">إجمالي البلاغات</p>
          <p className="font-mono text-2xl font-semibold text-red-400 mt-1 tabular-nums">{reports.length}</p>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex flex-wrap items-center gap-1 p-1 rounded-lg bg-[#0E0E12] border border-[#26262B] w-fit">
        {([
          ['officers', 'العساكر والحسابات'],
          ['ranks', 'الرتب والصلاحيات'],
          ['reports', 'إدارة البلاغات'],
          ['settings', 'إعدادات البرنامج'],
          ['logs', 'سجل العمليات'],
        ] as const).map(([key, label]) => (
          <button
            key={key}
            type="button"
            onClick={() => setTab(key)}
            className={`px-3.5 py-1.5 rounded-md text-xs font-medium whitespace-nowrap shrink-0 transition-colors ${
              tab === key ? 'bg-[#DC2626] text-white' : 'text-[#A1A1AA] hover:text-white'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {loading && officers.length === 0 ? (
        <div className="rounded-xl bg-[#0E0E12] border border-[#26262B] p-10 text-center text-sm text-[#A1A1AA]">
          جاري تحميل بيانات لوحة المسؤول...
        </div>
      ) : null}

      {/* TAB 1: Officers & User Permissions */}
      {tab === 'officers' && (
        <section className="rounded-xl bg-[#0E0E12] border border-[#26262B] overflow-hidden">
          <div className="px-6 py-4 border-b border-[#26262B] flex items-center justify-between gap-4">
            <h3 className="font-display font-bold text-base text-white">إدارة جميع الحسابات والأكواد والصلاحيات</h3>
            <button
              type="button"
              onClick={() => setHireOpen((v) => !v)}
              className="h-9 px-3.5 rounded-lg bg-[#DC2626] hover:bg-[#B91C1C] text-white text-xs font-semibold inline-flex items-center gap-1.5"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>توظيف عسكري</span>
            </button>
          </div>

          {hireOpen && (
            <form onSubmit={handleHire} className="p-5 bg-[#09090B] border-b border-[#26262B] grid grid-cols-1 md:grid-cols-4 gap-3 items-end">
              <div>
                <label className="block text-xs text-[#A1A1AA] mb-1">الاسم العسكري</label>
                <input
                  type="text"
                  required
                  value={hireName}
                  onChange={(e) => setHireName(e.target.value)}
                  className="w-full h-9 px-3 rounded-lg bg-[#050505] border border-[#2E2427] text-sm text-white"
                />
              </div>
              <div>
                <label className="block text-xs text-[#A1A1AA] mb-1">الكود العسكري</label>
                <input
                  type="text"
                  required
                  dir="ltr"
                  value={hireCode}
                  onChange={(e) => setHireCode(e.target.value)}
                  className="w-full h-9 px-3 rounded-lg bg-[#050505] border border-[#2E2427] text-sm font-mono text-white text-right"
                />
              </div>
              <div>
                <label className="block text-xs text-[#A1A1AA] mb-1">الرتبة</label>
                <select
                  value={hireRankId}
                  onChange={(e) => setHireRankId(Number(e.target.value))}
                  className="w-full h-9 px-3 rounded-lg bg-[#050505] border border-[#2E2427] text-sm text-white"
                >
                  {ranks.map((r) => (
                    <option key={r.id} value={r.id}>{r.name}</option>
                  ))}
                </select>
              </div>
              <button type="submit" className="h-9 px-4 rounded-lg bg-[#DC2626] hover:bg-[#B91C1C] text-white text-xs font-semibold">
                حفظ وتوظيف
              </button>
            </form>
          )}

          <div className="overflow-x-auto">
            <table className="w-full text-sm text-right">
              <thead>
                <tr className="border-b border-[#26262B] text-xs text-[#A1A1AA]">
                  <th className="py-3 px-6 font-medium">العسكري</th>
                  <th className="py-3 px-4 font-medium">الكود</th>
                  <th className="py-3 px-4 font-medium">الرتبة</th>
                  <th className="py-3 px-4 font-medium">الحالة</th>
                  <th className="py-3 px-6 font-medium text-left">أدوات المسؤول</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#26262B]/80">
                {officers.map((o) => (
                  <tr key={o.id} className="hover:bg-[#181012]">
                    <td className="py-3.5 px-6 font-medium text-white whitespace-nowrap">{o.name}</td>
                    <td className="py-3.5 px-4 font-mono text-[#F87171] tabular-nums whitespace-nowrap">{o.code}</td>
                    <td className="py-3.5 px-4 whitespace-nowrap" style={{ color: o.rankBadgeColor }}>{o.rankName}</td>
                    <td className="py-3.5 px-4 whitespace-nowrap text-xs">
                      <span className={!o.isActive ? 'text-red-400' : o.isOnline ? 'text-emerald-400' : 'text-[#A1A1AA]'}>
                        {!o.isActive ? 'مفصول' : o.isOnline ? 'متصل' : 'غير متصل'}
                      </span>
                    </td>
                    <td className="py-3.5 px-6 text-left whitespace-nowrap">
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => {
                            setEditOfficer(o);
                            setEditName(o.name);
                            setEditCode(o.code);
                            setEditRankId(o.rankId);
                          }}
                          className="px-2.5 py-1.5 rounded-md bg-[#1A1A1F] hover:bg-[#27181B] text-white text-xs inline-flex items-center gap-1"
                        >
                          <UserCog className="w-3.5 h-3.5" />
                          <span>تعديل</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setPermTarget(o);
                            setPermDraft(o.permissionOverrides ? { ...o.permissionOverrides } : {});
                          }}
                          className="px-2.5 py-1.5 rounded-md bg-red-600/20 hover:bg-red-600/35 text-red-300 text-xs inline-flex items-center gap-1"
                        >
                          <Shield className="w-3.5 h-3.5" />
                          <span>صلاحيات</span>
                        </button>
                        {o.isOnline && (
                          <button
                            type="button"
                            onClick={() => void handleForceLogout(o)}
                            className="px-2.5 py-1.5 rounded-md bg-amber-600/20 hover:bg-amber-600/35 text-amber-300 text-xs inline-flex items-center gap-1"
                            title="إخراج قسري"
                          >
                            <LogOut className="w-3.5 h-3.5" />
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => void handleDismissToggle(o)}
                          className={`px-2.5 py-1.5 rounded-md text-xs ${
                            o.isActive ? 'bg-red-600/20 text-red-300 hover:bg-red-600/35' : 'bg-emerald-600/20 text-emerald-300'
                          }`}
                        >
                          {o.isActive ? 'فصل' : 'إعادة'}
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleDeleteOfficer(o)}
                          className="p-1.5 rounded-md bg-red-950/60 hover:bg-red-900/70 text-red-300"
                          title="حذف نهائي"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* TAB 2: Ranks & Permission Matrix */}
      {tab === 'ranks' && (
        <section className="space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="font-display font-bold text-base text-white">تعديل جميع الرتب العسكرية وصلاحياتها</h3>
            <button
              type="button"
              onClick={() => setNewRankOpen((v) => !v)}
              className="h-9 px-3.5 rounded-lg bg-[#DC2626] hover:bg-[#B91C1C] text-white text-xs font-semibold inline-flex items-center gap-1.5"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>إضافة رتبة</span>
            </button>
          </div>

          {newRankOpen && (
            <form onSubmit={handleCreateRank} className="rounded-xl bg-[#0E0E12] border border-[#26262B] p-5 grid grid-cols-1 md:grid-cols-4 gap-3 items-end">
              <div>
                <label className="block text-xs text-[#A1A1AA] mb-1">اسم الرتبة</label>
                <input
                  type="text"
                  required
                  value={newRankName}
                  onChange={(e) => setNewRankName(e.target.value)}
                  className="w-full h-9 px-3 rounded-lg bg-[#050505] border border-[#2E2427] text-sm text-white"
                />
              </div>
              <div>
                <label className="block text-xs text-[#A1A1AA] mb-1">المستوى الرقمي</label>
                <input
                  type="number"
                  min={1}
                  max={99}
                  required
                  value={newRankLevel}
                  onChange={(e) => setNewRankLevel(Number(e.target.value))}
                  className="w-full h-9 px-3 rounded-lg bg-[#050505] border border-[#2E2427] text-sm font-mono text-white"
                />
              </div>
              <div>
                <label className="block text-xs text-[#A1A1AA] mb-1">اللون</label>
                <input
                  type="color"
                  value={newRankColor}
                  onChange={(e) => setNewRankColor(e.target.value)}
                  className="w-full h-9 rounded-lg bg-[#050505] border border-[#2E2427] p-1"
                />
              </div>
              <button type="submit" className="h-9 px-4 rounded-lg bg-[#DC2626] text-white text-xs font-semibold">
                إضافة
              </button>
            </form>
          )}

          <div className="space-y-3">
            {ranks.map((rank) => (
              <div key={rank.id} className="rounded-xl bg-[#0E0E12] border border-[#26262B] p-5">
                <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
                  <div className="flex items-center gap-3">
                    <span className="font-mono text-xs text-[#A1A1AA] tabular-nums">مستوى {rank.level}</span>
                    <h4 className="font-display font-bold text-base" style={{ color: rank.badgeColor }}>
                      {rank.name}
                    </h4>
                    <span className="text-xs text-[#71717A] tabular-nums">({rank.officerCount ?? 0} عسكري)</span>
                  </div>
                  {(rank.officerCount ?? 0) === 0 && (
                    <button
                      type="button"
                      onClick={() => void handleDeleteRank(rank)}
                      className="text-xs text-red-400 hover:text-red-300 inline-flex items-center gap-1"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>حذف</span>
                    </button>
                  )}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-2">
                  {PERMISSION_LABELS.map(({ key, label }) => {
                    const enabled = rank.permissions[key];
                    return (
                      <button
                        key={key}
                        type="button"
                        onClick={() => void handleToggleRankPermission(rank, key)}
                        className={`text-right px-3 py-2 rounded-lg border text-xs transition-colors flex items-center justify-between gap-2 ${
                          enabled
                            ? 'bg-red-600/15 border-red-500/40 text-red-200'
                            : 'bg-[#050505] border-[#26262B] text-[#71717A] hover:text-[#E4E4E7]'
                        }`}
                      >
                        <span className="truncate">{label}</span>
                        <span className="font-medium shrink-0">{enabled ? 'مسموح' : 'مقفل'}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* TAB 3: Reports Management */}
      {tab === 'reports' && (
        <section className="rounded-xl bg-[#0E0E12] border border-[#26262B] overflow-hidden">
          <div className="px-6 py-4 border-b border-[#26262B]">
            <h3 className="font-display font-bold text-base text-white">إدارة جميع البلاغات (إغلاق / حذف)</h3>
          </div>
          {reports.length === 0 ? (
            <div className="p-8 text-center text-sm text-[#A1A1AA]">لا توجد بلاغات في قاعدة البيانات.</div>
          ) : (
            <div className="divide-y divide-[#26262B]">
              {reports.map((r) => (
                <div key={r.id} className="px-6 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <div className="flex flex-wrap items-center gap-2 text-sm">
                      <span className={`font-semibold ${REPORT_TYPE_META[r.type].textClass}`}>
                        {REPORT_TYPE_META[r.type].label} #{r.id}
                      </span>
                      <span aria-hidden="true" className="text-[#3F3F46]">·</span>
                      <span className="text-white">{r.locationName}</span>
                    </div>
                    <p className="text-xs text-[#A1A1AA] mt-1 tabular-nums">
                      {formatDateTimeAr(r.createdAt)} · المرسل: {r.createdByName} · الحالة:{' '}
                      {r.status === 'open' ? 'مفتوح' : r.status === 'claimed' ? `مستلم (${r.claimedByName})` : 'مغلق'}
                    </p>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    {r.status !== 'closed' && (
                      <button
                        type="button"
                        onClick={() => void handleCloseReportAdmin(r.id)}
                        className="px-3 py-1.5 rounded-md bg-emerald-600/20 hover:bg-emerald-600/35 text-emerald-300 text-xs font-medium"
                      >
                        إغلاق
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => void handleDeleteReportAdmin(r.id)}
                      className="px-3 py-1.5 rounded-md bg-red-600/20 hover:bg-red-600/35 text-red-300 text-xs font-medium"
                    >
                      حذف نهائي
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      )}

      {/* TAB 4: Program Settings */}
      {tab === 'settings' && settings && (
        <section className="max-w-2xl rounded-xl bg-[#0E0E12] border border-[#26262B] p-6 sm:p-8">
          <div className="flex items-center gap-2.5 mb-6">
            <Settings className="w-5 h-5 text-[#F87171]" />
            <h3 className="font-display font-bold text-lg text-white">إعدادات البرنامج العامة</h3>
          </div>
          <form onSubmit={handleSaveSettings} className="space-y-5">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-medium text-[#E4E4E7] mb-1.5">اسم القطاع</label>
                <input
                  type="text"
                  value={settings.departmentName}
                  onChange={(e) => setSettings({ ...settings, departmentName: e.target.value })}
                  className="w-full h-10 px-3 rounded-lg bg-[#050505] border border-[#2E2427] text-sm text-white"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#E4E4E7] mb-1.5">العنوان الفرعي الرسمي</label>
                <input
                  type="text"
                  dir="ltr"
                  value={settings.officialSubtitle}
                  onChange={(e) => setSettings({ ...settings, officialSubtitle: e.target.value })}
                  className="w-full h-10 px-3 rounded-lg bg-[#050505] border border-[#2E2427] text-sm font-mono text-white text-right"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-medium text-[#E4E4E7] mb-1.5">الحد الأدنى لمستوى التوظيف والفصل</label>
                <select
                  value={settings.recruitmentMinRankLevel}
                  onChange={(e) => setSettings({ ...settings, recruitmentMinRankLevel: Number(e.target.value) })}
                  className="w-full h-10 px-3 rounded-lg bg-[#050505] border border-[#2E2427] text-sm text-white"
                >
                  {ranks.map((r) => (
                    <option key={r.id} value={r.level}>
                      {r.name} فأعلى (مستوى {r.level})
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-[#E4E4E7] mb-1.5">نمط خريطة GTA V الافتراضي</label>
                <select
                  value={settings.defaultMapLayer}
                  onChange={(e) =>
                    setSettings({
                      ...settings,
                      defaultMapLayer: e.target.value as 'roadmap' | 'atlas' | 'satellite',
                    })
                  }
                  className="w-full h-10 px-3 rounded-lg bg-[#050505] border border-[#2E2427] text-sm text-white"
                >
                  <option value="roadmap">خريطة الطرق</option>
                  <option value="atlas">الأطلس</option>
                  <option value="satellite">القمر الصناعي</option>
                </select>
              </div>
            </div>

            <div className="space-y-2.5 pt-2">
              <label className="flex items-center gap-3 text-sm text-[#E4E4E7] cursor-pointer">
                <input
                  type="checkbox"
                  checked={settings.allowSelfDutyToggle}
                  onChange={(e) => setSettings({ ...settings, allowSelfDutyToggle: e.target.checked })}
                  className="w-4 h-4 accent-[#DC2626]"
                />
                <span>السماح للعساكر بتغيير حالة الاتصال الخاصة بهم</span>
              </label>
              <label className="flex items-center gap-3 text-sm text-[#E4E4E7] cursor-pointer">
                <input
                  type="checkbox"
                  checked={settings.allowAllReportCreation}
                  onChange={(e) => setSettings({ ...settings, allowAllReportCreation: e.target.checked })}
                  className="w-4 h-4 accent-[#DC2626]"
                />
                <span>السماح لجميع الرتب بإرسال بلاغات جديدة على الخريطة</span>
              </label>
            </div>

            <div className="pt-4 border-t border-[#26262B]">
              <label className="block text-xs font-medium text-[#E4E4E7] mb-1.5">
                تغيير الرمز السري لمسؤول البرنامج (اتركه فارغاً للإبقاء على الحالي)
              </label>
              <input
                type="password"
                dir="ltr"
                value={newAdminPin}
                onChange={(e) => setNewAdminPin(e.target.value)}
                placeholder="رمز سري جديد (4 أحرف على الأقل)"
                className="w-full h-10 px-3 rounded-lg bg-[#050505] border border-[#2E2427] text-sm font-mono text-white text-right"
              />
            </div>

            <button
              type="submit"
              disabled={savingSettings}
              className="h-11 px-6 rounded-lg bg-[#DC2626] hover:bg-[#B91C1C] text-white font-semibold text-sm"
            >
              {savingSettings ? 'جاري الحفظ...' : 'حفظ جميع الإعدادات'}
            </button>
          </form>
        </section>
      )}

      {/* TAB 5: Full Audit & Personnel Logs */}
      {tab === 'logs' && (
        <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
          <section className="rounded-xl bg-[#0E0E12] border border-[#26262B] overflow-hidden">
            <div className="px-6 py-4 border-b border-[#26262B]">
              <h3 className="font-display font-bold text-base text-white">سجل جميع العمليات</h3>
            </div>
            <div className="max-h-[520px] overflow-y-auto divide-y divide-[#26262B]">
              {auditLogs.map((l) => (
                <div key={l.id} className="px-5 py-3.5 text-xs space-y-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className={`font-semibold ${l.isAdminAction ? 'text-[#E0C068]' : 'text-[#F87171]'}`}>
                      {l.action}
                    </span>
                    <span className="text-[#71717A] tabular-nums">{formatDateTimeAr(l.createdAt)}</span>
                  </div>
                  <p className="text-white">{l.target} — {l.details}</p>
                  <p className="text-[#A1A1AA]">بواسطة: {l.actorName} ({l.actorCode})</p>
                </div>
              ))}
            </div>
          </section>

          <section className="rounded-xl bg-[#0E0E12] border border-[#26262B] overflow-hidden">
            <div className="px-6 py-4 border-b border-[#26262B]">
              <h3 className="font-display font-bold text-base text-white">سجل التوظيف والترقيات والفصل</h3>
            </div>
            <div className="max-h-[520px] overflow-y-auto divide-y divide-[#26262B]">
              {personnelLogs.map((l) => (
                <div key={l.id} className="px-5 py-3.5 text-xs space-y-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-red-300">
                      {PERSONNEL_ACTION_LABELS[l.action] ?? l.action}
                    </span>
                    <span className="text-[#71717A] tabular-nums">{formatDateTimeAr(l.createdAt)}</span>
                  </div>
                  <p className="text-white">
                    {l.officerName} ({l.officerCode}) · {l.details}
                  </p>
                  <p className="text-[#A1A1AA]">المنفذ: {l.performedByName}</p>
                </div>
              ))}
            </div>
          </section>
        </div>
      )}

      {/* Edit Officer Modal */}
      {editOfficer && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm">
          <div className="w-full max-w-md rounded-xl bg-[#0E0E12] border border-[#2E2427] p-6">
            <div className="flex items-center justify-between mb-4">
              <h3 className="font-display font-bold text-lg text-white">تعديل بيانات وكود العسكري</h3>
              <button type="button" onClick={() => setEditOfficer(null)} className="text-[#A1A1AA] hover:text-white">
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleSaveOfficerEdit} className="space-y-4">
              <div>
                <label className="block text-xs text-[#E4E4E7] mb-1">الاسم العسكري</label>
                <input
                  type="text"
                  required
                  value={editName}
                  onChange={(e) => setEditName(e.target.value)}
                  className="w-full h-10 px-3 rounded-lg bg-[#050505] border border-[#2E2427] text-sm text-white"
                />
              </div>
              <div>
                <label className="block text-xs text-[#E4E4E7] mb-1">الكود العسكري</label>
                <input
                  type="text"
                  required
                  dir="ltr"
                  value={editCode}
                  onChange={(e) => setEditCode(e.target.value)}
                  className="w-full h-10 px-3 rounded-lg bg-[#050505] border border-[#2E2427] text-sm font-mono text-white text-right"
                />
              </div>
              <div>
                <label className="block text-xs text-[#E4E4E7] mb-1">الرتبة</label>
                <select
                  value={editRankId}
                  onChange={(e) => setEditRankId(Number(e.target.value))}
                  className="w-full h-10 px-3 rounded-lg bg-[#050505] border border-[#2E2427] text-sm text-white"
                >
                  {ranks.map((r) => (
                    <option key={r.id} value={r.id}>{r.name}</option>
                  ))}
                </select>
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setEditOfficer(null)} className="px-4 py-2 text-sm text-[#E4E4E7]">
                  إلغاء
                </button>
                <button type="submit" className="px-5 py-2 rounded-lg bg-[#DC2626] text-white text-sm font-semibold">
                  حفظ
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* User Permission Overrides Modal */}
      {permTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm">
          <div className="w-full max-w-lg rounded-xl bg-[#0E0E12] border border-[#2E2427] p-6 max-h-[85vh] overflow-y-auto">
            <div className="flex items-center justify-between mb-4">
              <div>
                <h3 className="font-display font-bold text-lg text-white">صلاحيات {permTarget.name}</h3>
                <p className="text-xs text-[#A1A1AA]">تخصيص الصلاحيات فوق الصلاحيات الافتراضية لرتبة {permTarget.rankName}</p>
              </div>
              <button type="button" onClick={() => setPermTarget(null)} className="text-[#A1A1AA] hover:text-white">
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleSavePermissions} className="space-y-2.5">
              {PERMISSION_LABELS.map(({ key, label }) => {
                const val = permDraft[key];
                return (
                  <div key={key} className="flex items-center justify-between gap-3 py-2 border-b border-[#26262B]/60 text-xs">
                    <span className="text-[#E4E4E7]">{label}</span>
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => {
                          const next = { ...permDraft };
                          delete next[key];
                          setPermDraft(next);
                        }}
                        className={`px-2 py-1 rounded ${val === undefined ? 'bg-[#1A1A1F] text-white' : 'text-[#71717A]'}`}
                      >
                        افتراضي
                      </button>
                      <button
                        type="button"
                        onClick={() => setPermDraft({ ...permDraft, [key]: true })}
                        className={`px-2 py-1 rounded ${val === true ? 'bg-emerald-600/30 text-emerald-300' : 'text-[#71717A]'}`}
                      >
                        سماح
                      </button>
                      <button
                        type="button"
                        onClick={() => setPermDraft({ ...permDraft, [key]: false })}
                        className={`px-2 py-1 rounded ${val === false ? 'bg-red-600/30 text-red-300' : 'text-[#71717A]'}`}
                      >
                        منع
                      </button>
                    </div>
                  </div>
                );
              })}
              <div className="flex justify-end gap-2 pt-4">
                <button type="button" onClick={() => setPermTarget(null)} className="px-4 py-2 text-sm text-[#E4E4E7]">
                  إلغاء
                </button>
                <button type="submit" className="px-5 py-2 rounded-lg bg-[#DC2626] text-white text-sm font-semibold">
                  حفظ الصلاحيات
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
