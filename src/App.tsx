import { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowRight,
  CheckCircle2,
  Home,
  Lock,
  LogOut,
  MapPin,
  Menu,
  ShieldAlert,
  UserCheck,
  Users,
  X,
} from 'lucide-react';
import { BadgeEmblem } from './components/BadgeEmblem';
import { LoginScreen } from './components/LoginScreen';
import { WelcomeScreen } from './components/WelcomeScreen';
import { DashboardPage } from './components/DashboardPage';
import { OfficersPage } from './components/OfficersPage';
import { RecruitmentPage } from './components/RecruitmentPage';
import { ReportsMapPage } from './components/ReportsMapPage';
import { AdminPage } from './components/AdminPage';
import { PWAInstallButton } from './components/PWAInstallButton';
import { OfflineIndicator } from './components/OfflineIndicator';
import { DeviceShell, type DeviceMode } from './components/DeviceShell';
import { IPadHomeScreen, type IPadApp } from './components/ipad/IPadHomeScreen';
import { CalculatorApp } from './components/ipad/apps/CalculatorApp';
import { NotesApp } from './components/ipad/apps/NotesApp';
import { SettingsApp, type IPadWallpaperId } from './components/ipad/apps/SettingsApp';
import { apiFetch, getAuthToken, setAuthToken } from './lib/api';
import type {
  AuthSession,
  DispatchReport,
  Officer,
  Rank,
  ReportType,
  SystemSettings,
  WsMessage,
} from './types/lspd';

type AppPage = 'dashboard' | 'officers' | 'recruitment' | 'map' | 'admin';
type Stage = 'login' | 'welcome' | 'app';

const IPAD_APP_LABELS: Record<Exclude<IPadApp, 'home'>, string> = {
  lspd: 'LSPD_LD',
  notes: 'الملاحظات',
  settings: 'الإعدادات',
  admin: 'المسؤول',
  calculator: 'الحاسبة',
};

const WALLPAPER_STORAGE_KEY = 'lspd_ld_ipad_wallpaper_v1';
const BRIGHTNESS_STORAGE_KEY = 'lspd_ld_ipad_brightness_v1';

function loadInitialWallpaper(): IPadWallpaperId {
  try {
    const saved = window.localStorage.getItem(WALLPAPER_STORAGE_KEY);
    if (saved === 'crimson' || saved === 'ld_fivem' || saved === 'los_santos' || saved === 'carbon') {
      return saved;
    }
  } catch {
    // Ignore storage errors
  }
  return 'crimson';
}

function loadInitialBrightness(): number {
  try {
    const saved = Number(window.localStorage.getItem(BRIGHTNESS_STORAGE_KEY));
    if (Number.isFinite(saved) && saved >= 50 && saved <= 100) {
      return saved;
    }
  } catch {
    // Ignore storage errors
  }
  return 100;
}

const DEFAULT_SETTINGS: SystemSettings = {
  departmentName: 'LSPD-LD',
  officialSubtitle: 'MILITARY MANAGEMENT SYSTEM',
  recruitmentMinRankLevel: 12,
  allowSelfDutyToggle: true,
  allowAllReportCreation: true,
  welcomeDurationMs: 2800,
  defaultMapLayer: 'roadmap',
};

const PAGE_TITLES: Record<AppPage, string> = {
  dashboard: 'الصفحة الرئيسية',
  officers: 'قسم العساكر',
  map: 'قسم البلاغات والخريطة',
  recruitment: 'التحكم بالتوظيف والفصل',
  admin: 'مسؤول البرنامج',
};

export default function App() {
  const [deviceMode, setDeviceMode] = useState<DeviceMode>('ipad');
  const [activeApp, setActiveApp] = useState<IPadApp>('home');
  const [wallpaper, setWallpaper] = useState<IPadWallpaperId>(loadInitialWallpaper);
  const [brightness, setBrightness] = useState<number>(loadInitialBrightness);
  const [stage, setStage] = useState<Stage>('login');
  const [page, setPage] = useState<AppPage>('dashboard');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [standaloneAdminUnlocked, setStandaloneAdminUnlocked] = useState(false);

  const handleWallpaperChange = useCallback((next: IPadWallpaperId) => {
    setWallpaper(next);
    try {
      window.localStorage.setItem(WALLPAPER_STORAGE_KEY, next);
    } catch {
      // Ignore storage errors
    }
  }, []);

  const handleBrightnessChange = useCallback((next: number) => {
    const clamped = Math.max(50, Math.min(100, next));
    setBrightness(clamped);
    try {
      window.localStorage.setItem(BRIGHTNESS_STORAGE_KEY, String(clamped));
    } catch {
      // Ignore storage errors
    }
  }, []);

  const [session, setSession] = useState<AuthSession | null>(null);
  const [settings, setSettings] = useState<SystemSettings>(DEFAULT_SETTINGS);
  const [officers, setOfficers] = useState<Officer[]>([]);
  const [ranks, setRanks] = useState<Rank[]>([]);
  const [reports, setReports] = useState<DispatchReport[]>([]);
  const [selectedReportId, setSelectedReportId] = useState<number | null>(null);
  const [dutyLoading, setDutyLoading] = useState(false);
  const [refreshTrigger, setRefreshTrigger] = useState(0);

  const [toast, setToast] = useState<{ msg: string; tone: 'success' | 'error' } | null>(null);
  const toastTimerRef = useRef<number | null>(null);
  const wsRef = useRef<WebSocket | null>(null);
  const reconnectTimerRef = useRef<number | null>(null);

  const notify = useCallback((msg: string, tone: 'success' | 'error' = 'success') => {
    setToast({ msg, tone });
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setToast(null), 4200);
  }, []);

  // Load public branding config once
  useEffect(() => {
    apiFetch<{ departmentName: string; officialSubtitle: string; welcomeDurationMs: number }>(
      '/api/public-config'
    )
      .then((cfg) => {
        setSettings((prev) => ({ ...prev, ...cfg }));
      })
      .catch(() => {
        // Keep defaults gracefully
      });
  }, []);

  const loadBootstrap = useCallback(async () => {
    const token = getAuthToken();
    if (!token) return;
    try {
      const data = await apiFetch<{
        session: AuthSession;
        settings: SystemSettings;
        ranks: Rank[];
        officers: Officer[];
        reports: DispatchReport[];
      }>('/api/bootstrap');
      setSession(data.session);
      setSettings(data.settings);
      setRanks(data.ranks);
      setOfficers(data.officers);
      setReports(data.reports);
    } catch {
      // Session expired or invalidated
      setAuthToken(null);
      setSession(null);
      setStage('login');
    }
  }, []);

  const clearSessionState = useCallback(() => {
    if (wsRef.current) {
      wsRef.current.close();
      wsRef.current = null;
    }
    if (reconnectTimerRef.current) {
      window.clearTimeout(reconnectTimerRef.current);
      reconnectTimerRef.current = null;
    }
    setAuthToken(null);
    setSession(null);
    setOfficers([]);
    setReports([]);
    setSelectedReportId(null);
    setPage('dashboard');
    setStage('login');
    setMobileMenuOpen(false);
  }, []);

  // WebSocket real-time sync across all connected users
  useEffect(() => {
    if (stage === 'login' || !getAuthToken()) return;

    let unmounted = false;

    const connect = () => {
      const token = getAuthToken();
      if (!token || unmounted) return;

      const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      const ws = new WebSocket(`${protocol}//${window.location.host}/ws`);
      wsRef.current = ws;

      ws.onopen = () => {
        ws.send(JSON.stringify({ type: 'auth', token }));
      };

      ws.onmessage = (event) => {
        try {
          const msg = JSON.parse(String(event.data)) as WsMessage;
          if (msg.type === 'auth:ok') {
            return;
          }
          if (msg.type === 'session:revoked') {
            notify(msg.reason || 'تم إنهاء جلستك.', 'error');
            clearSessionState();
            return;
          }
          if (msg.type === 'officer:updated') {
            const incoming = msg.officer;
            setOfficers((prev) => {
              if (!incoming.isActive) {
                return prev.filter((o) => o.id !== incoming.id);
              }
              const exists = prev.some((o) => o.id === incoming.id);
              if (exists) {
                return prev.map((o) => (o.id === incoming.id ? incoming : o));
              }
              return [...prev, incoming].sort(
                (a, b) => b.rankLevel - a.rankLevel || Number(b.isOnline) - Number(a.isOnline)
              );
            });
            setSession((prev) => {
              if (!prev || prev.officer.id !== incoming.id) return prev;
              return {
                ...prev,
                officer: incoming,
                permissions: prev.isAdmin
                  ? prev.permissions
                  : incoming.effectivePermissions ?? prev.permissions,
              };
            });
            setRefreshTrigger((n) => n + 1);
            return;
          }
          if (msg.type === 'officer:deleted') {
            setOfficers((prev) => prev.filter((o) => o.id !== msg.officerId));
            setRefreshTrigger((n) => n + 1);
            return;
          }
          if (msg.type === 'report:created') {
            setReports((prev) => {
              if (prev.some((r) => r.id === msg.report.id)) return prev;
              return [msg.report, ...prev];
            });
            setRefreshTrigger((n) => n + 1);
            return;
          }
          if (msg.type === 'report:updated') {
            setReports((prev) => prev.map((r) => (r.id === msg.report.id ? msg.report : r)));
            setRefreshTrigger((n) => n + 1);
            return;
          }
          if (msg.type === 'report:deleted') {
            setReports((prev) => prev.filter((r) => r.id !== msg.reportId));
            setSelectedReportId((prev) => (prev === msg.reportId ? null : prev));
            setRefreshTrigger((n) => n + 1);
            return;
          }
          if (msg.type === 'ranks:updated') {
            setRanks(msg.ranks);
            setRefreshTrigger((n) => n + 1);
            return;
          }
          if (msg.type === 'settings:updated') {
            setSettings(msg.settings);
            void loadBootstrap();
            return;
          }
          if (msg.type === 'logs:personnel' || msg.type === 'logs:audit') {
            setRefreshTrigger((n) => n + 1);
          }
        } catch {
          // Ignore malformed payloads
        }
      };

      ws.onclose = () => {
        if (unmounted || !getAuthToken()) return;
        reconnectTimerRef.current = window.setTimeout(() => {
          void loadBootstrap();
          connect();
        }, 2500);
      };
    };

    connect();

    return () => {
      unmounted = true;
      if (wsRef.current) {
        wsRef.current.close();
        wsRef.current = null;
      }
      if (reconnectTimerRef.current) {
        window.clearTimeout(reconnectTimerRef.current);
        reconnectTimerRef.current = null;
      }
    };
  }, [stage, clearSessionState, loadBootstrap, notify]);

  const handleLoginSuccess = useCallback(
    async (newSession: AuthSession) => {
      setStandaloneAdminUnlocked(false);
      setSession(newSession);
      setStage('welcome');
      await loadBootstrap();
    },
    [loadBootstrap]
  );

  const handleLogout = useCallback(async () => {
    try {
      await apiFetch('/api/auth/logout', { method: 'POST' });
    } catch {
      // Proceed cleanly
    }
    clearSessionState();
    notify('تم تسجيل الخروج بأمان من النظام.');
  }, [clearSessionState, notify]);

  const handleToggleDuty = useCallback(
    async (officerId: number, isOnline: boolean) => {
      try {
        await apiFetch(`/api/officers/${officerId}/duty`, {
          method: 'POST',
          body: JSON.stringify({ isOnline }),
        });
        notify(isOnline ? 'تم تحديث الحالة إلى متصل.' : 'تم تحديث الحالة إلى غير متصل.');
      } catch (err) {
        notify(err instanceof Error ? err.message : 'تعذر تحديث حالة العسكري', 'error');
      }
    },
    [notify]
  );

  const handleToggleOwnDuty = useCallback(async () => {
    if (!session) return;
    setDutyLoading(true);
    try {
      await handleToggleDuty(session.officer.id, !session.officer.isOnline);
    } finally {
      setDutyLoading(false);
    }
  }, [handleToggleDuty, session]);

  const handleCreateReport = useCallback(
    async (payload: {
      type: ReportType;
      locationName: string;
      description: string;
      x: number;
      y: number;
    }) => {
      try {
        const res = await apiFetch<{ report: DispatchReport }>('/api/reports', {
          method: 'POST',
          body: JSON.stringify(payload),
        });
        setReports((prev) => (prev.some((r) => r.id === res.report.id) ? prev : [res.report, ...prev]));
        setSelectedReportId(res.report.id);
        notify('تم إرسال البلاغ وظهوره فوراً على خريطة جميع المستخدمين.');
      } catch (err) {
        notify(err instanceof Error ? err.message : 'تعذر إرسال البلاغ', 'error');
        throw err;
      }
    },
    [notify]
  );

  const handleClaimReport = useCallback(
    async (id: number) => {
      try {
        const res = await apiFetch<{ report: DispatchReport }>(`/api/reports/${id}/claim`, {
          method: 'POST',
        });
        setReports((prev) => prev.map((r) => (r.id === res.report.id ? res.report : r)));
        notify(`تم استلام البلاغ #${id} باسمك بنجاح.`);
      } catch (err) {
        notify(err instanceof Error ? err.message : 'تعذر استلام البلاغ', 'error');
      }
    },
    [notify]
  );

  const handleCloseReport = useCallback(
    async (id: number) => {
      try {
        const res = await apiFetch<{ report: DispatchReport }>(`/api/reports/${id}/close`, {
          method: 'POST',
        });
        setReports((prev) => prev.map((r) => (r.id === res.report.id ? res.report : r)));
        notify(`تم إغلاق البلاغ #${id}.`);
      } catch (err) {
        notify(err instanceof Error ? err.message : 'تعذر إغلاق البلاغ', 'error');
      }
    },
    [notify]
  );

  const handleDeleteReport = useCallback(
    async (id: number) => {
      try {
        await apiFetch(`/api/reports/${id}`, { method: 'DELETE' });
        setReports((prev) => prev.filter((r) => r.id !== id));
        notify(`تم حذف البلاغ #${id}.`);
      } catch (err) {
        notify(err instanceof Error ? err.message : 'تعذر حذف البلاغ', 'error');
      }
    },
    [notify]
  );

  const handleAdminStateChanged = useCallback(
    async (isAdmin: boolean) => {
      await loadBootstrap();
      setSession((prev) => (prev ? { ...prev, isAdmin } : prev));
    },
    [loadBootstrap]
  );

  const handleStandaloneAdminStateChanged = useCallback((isAdmin: boolean) => {
    setStandaloneAdminUnlocked(isAdmin);
  }, []);

  const navigate = (nextPage: AppPage) => {
    setPage(nextPage);
    setMobileMenuOpen(false);
  };

  const isPhone = deviceMode === 'iphone';
  const activeReportCount = reports.filter((r) => r.status !== 'closed').length;
  const onlineOfficerCount = officers.filter((o) => o.isOnline).length;
  const goHome = () => {
    setMobileMenuOpen(false);
    setActiveApp('home');
  };

  const renderToast = () =>
    toast ? (
      <div
        role="status"
        aria-live="polite"
        className={`fixed bottom-5 left-5 z-[100] max-w-sm px-4 py-3 rounded-lg border text-sm flex items-center gap-2.5 shadow-2xl animate-fade-in ${
          toast.tone === 'error'
            ? 'bg-red-950/95 border-red-500/50 text-red-100'
            : 'bg-[#0E0E12]/95 border-[#DC2626]/60 text-white'
        }`}
      >
        {toast.tone === 'error' ? (
          <AlertCircle className="w-4 h-4 text-red-400 shrink-0" />
        ) : (
          <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
        )}
        <span>{toast.msg}</span>
      </div>
    ) : null;

  const renderStandaloneHeader = (title: string) => (
    <header className="sticky top-0 z-30 h-13 px-4 sm:px-6 bg-[#09090B]/95 backdrop-blur-md border-b border-[#DC2626]/25 flex items-center justify-between gap-3 shrink-0">
      <div className="flex items-center gap-2.5 min-w-0">
        <button
          type="button"
          onClick={goHome}
          className="h-8 px-2.5 rounded-lg bg-[#1B1113] hover:bg-[#DC2626] border border-[#DC2626]/40 text-red-200 hover:text-white inline-flex items-center gap-1.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0"
        >
          <ArrowRight className="w-3.5 h-3.5" />
          <span>شاشة الآيباد</span>
        </button>
        <h1 className="font-display font-bold text-base text-white truncate">{title}</h1>
      </div>
      <span className="font-display font-extrabold text-xs tracking-wider shrink-0" dir="ltr">
        <span className="text-[#EF4444]">L</span>
        <span className="text-white">D</span>
      </span>
    </header>
  );

  // iPadOS Home Screen (Primary Landing Experience)
  if (activeApp === 'home') {
    return (
      <DeviceShell
        mode={deviceMode}
        onModeChange={setDeviceMode}
        brightness={brightness}
      >
        <IPadHomeScreen
          wallpaper={wallpaper}
          officer={session?.officer ?? null}
          isAdmin={Boolean(session?.isAdmin || standaloneAdminUnlocked)}
          activeReports={activeReportCount}
          onlineOfficers={onlineOfficerCount}
          compact={isPhone}
          onOpenApp={(app) => setActiveApp(app)}
        />
        {renderToast()}
        <OfflineIndicator />
      </DeviceShell>
    );
  }

  // Standalone iPad App: Calculator
  if (activeApp === 'calculator') {
    return (
      <DeviceShell
        mode={deviceMode}
        onModeChange={setDeviceMode}
        onHomeClick={goHome}
        showHomeButton
        activeAppLabel={IPAD_APP_LABELS.calculator}
        brightness={brightness}
      >
        <div className="min-h-full w-full flex flex-col bg-[#050505]">
          {renderStandaloneHeader('الحاسبة')}
          <div className="flex-1 min-h-0">
            <CalculatorApp />
          </div>
        </div>
        {renderToast()}
        <OfflineIndicator />
      </DeviceShell>
    );
  }

  // Standalone iPad App: Notes
  if (activeApp === 'notes') {
    return (
      <DeviceShell
        mode={deviceMode}
        onModeChange={setDeviceMode}
        onHomeClick={goHome}
        showHomeButton
        activeAppLabel={IPAD_APP_LABELS.notes}
        brightness={brightness}
      >
        <div className="min-h-full w-full flex flex-col bg-[#050505]">
          {renderStandaloneHeader('الملاحظات')}
          <div className="flex-1 min-h-0">
            <NotesApp />
          </div>
        </div>
        {renderToast()}
        <OfflineIndicator />
      </DeviceShell>
    );
  }

  // Standalone iPad App: Settings
  if (activeApp === 'settings') {
    return (
      <DeviceShell
        mode={deviceMode}
        onModeChange={setDeviceMode}
        onHomeClick={goHome}
        showHomeButton
        activeAppLabel={IPAD_APP_LABELS.settings}
        brightness={brightness}
      >
        <div className="min-h-full w-full flex flex-col bg-[#070709]">
          {renderStandaloneHeader('الإعدادات')}
          <div className="flex-1 min-h-0">
            <SettingsApp
              wallpaper={wallpaper}
              onWallpaperChange={handleWallpaperChange}
              deviceMode={deviceMode}
              onDeviceModeChange={setDeviceMode}
              brightness={brightness}
              onBrightnessChange={handleBrightnessChange}
              onOpenLspd={() => setActiveApp('lspd')}
              onReplayIntro={() => {
                if (session) {
                  setActiveApp('lspd');
                  setStage('welcome');
                } else {
                  setActiveApp('lspd');
                  notify('سجّل دخولك داخل LSPD_LD لمشاهدة مقدمة سيرفر LD.');
                }
              }}
            />
          </div>
        </div>
        {renderToast()}
        <OfflineIndicator />
      </DeviceShell>
    );
  }

  // Standalone iPad App: Admin (Direct PIN entry without requiring LSPD_LD login)
  if (activeApp === 'admin') {
    return (
      <DeviceShell
        mode={deviceMode}
        onModeChange={setDeviceMode}
        onHomeClick={goHome}
        showHomeButton
        activeAppLabel={IPAD_APP_LABELS.admin}
        brightness={brightness}
      >
        <div className="min-h-full w-full flex flex-col bg-[#050505]">
          {renderStandaloneHeader('مسؤول البرنامج')}
          <div className="flex-1 min-h-0 p-4 sm:p-6 lg:p-8 max-w-[1440px] w-full mx-auto">
            {session ? (
              <AdminPage
                isAdmin={session.isAdmin}
                onAdminStateChanged={(val) => void handleAdminStateChanged(val)}
                onNotify={notify}
                refreshTrigger={refreshTrigger}
              />
            ) : (
              <AdminPage
                isAdmin={standaloneAdminUnlocked}
                standalone
                onAdminStateChanged={handleStandaloneAdminStateChanged}
                onNotify={notify}
                refreshTrigger={refreshTrigger}
              />
            )}
          </div>
        </div>
        {renderToast()}
        <OfflineIndicator />
      </DeviceShell>
    );
  }

  // LSPD_LD App: Login Stage
  if (stage === 'login' || !session) {
    return (
      <DeviceShell
        mode={deviceMode}
        onModeChange={setDeviceMode}
        onHomeClick={goHome}
        showHomeButton
        activeAppLabel={IPAD_APP_LABELS.lspd}
        brightness={brightness}
      >
        <div className="relative min-h-full w-full">
          <button
            type="button"
            onClick={goHome}
            className="sm:hidden fixed top-3 right-3 z-[60] h-9 px-3 rounded-lg bg-[#141418]/90 border border-[#DC2626]/40 text-red-200 inline-flex items-center gap-1.5 text-xs font-semibold backdrop-blur-md"
          >
            <ArrowRight className="w-3.5 h-3.5" />
            <span>شاشة الآيباد</span>
          </button>
          <LoginScreen
            departmentName={settings.departmentName}
            officialSubtitle={settings.officialSubtitle}
            compact={isPhone}
            onSuccess={(s) => void handleLoginSuccess(s)}
          />
        </div>
        <OfflineIndicator />
        {renderToast()}
      </DeviceShell>
    );
  }

  // LSPD_LD App: 10-Second FiveM LD Intro Stage
  if (stage === 'welcome') {
    return (
      <DeviceShell
        mode={deviceMode}
        onModeChange={setDeviceMode}
        onHomeClick={goHome}
        showHomeButton
        activeAppLabel={IPAD_APP_LABELS.lspd}
        brightness={brightness}
      >
        <WelcomeScreen
          officer={session.officer}
          totalOfficers={officers.length || 1}
          onlineOfficers={onlineOfficerCount || (session.officer.isOnline ? 1 : 0)}
          activeReports={activeReportCount}
          ranksCount={ranks.length || 16}
          durationMs={settings.welcomeDurationMs}
          onComplete={() => setStage('app')}
        />
      </DeviceShell>
    );
  }
  const canRecruitment =
    session.isAdmin ||
    (session.officer.rankLevel >= session.recruitmentMinRankLevel && session.permissions.canAccessRecruitment) ||
    session.officer.permissionOverrides?.canAccessRecruitment === true;

  const sidebarContent = (
    <div className="flex flex-col h-full bg-[#09090B] border-l border-[#26262B]">
      {/* Brand Lockup */}
      <div className="px-5 py-5 border-b border-[#26262B] flex items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <BadgeEmblem size="sm" className="border border-[#26262B] bg-[#080809]" />
          <div className="min-w-0">
            <p className="font-display font-bold text-base text-white truncate">{settings.departmentName}</p>
            <p className="text-[10px] text-[#A1A1AA] font-mono truncate">MILITARY SYSTEM</p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => setMobileMenuOpen(false)}
          className="lg:hidden text-[#A1A1AA] hover:text-white p-1"
          aria-label="إغلاق القائمة"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      {/* Main Navigation Links */}
      <nav className="flex-1 p-3 space-y-1 overflow-y-auto">
        <button
          type="button"
          onClick={() => navigate('dashboard')}
          className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-lg text-sm font-medium transition-colors whitespace-nowrap ${
            page === 'dashboard'
              ? 'bg-[#DC2626] text-white shadow-[0_4px_18px_rgba(220,38,38,0.32)]'
              : 'text-[#E4E4E7] hover:bg-[#181012] hover:text-white'
          }`}
        >
          <Home className="w-4 h-4 shrink-0" />
          <span>الصفحة الرئيسية</span>
        </button>

        <button
          type="button"
          onClick={() => navigate('officers')}
          className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-lg text-sm font-medium transition-colors whitespace-nowrap ${
            page === 'officers'
              ? 'bg-[#DC2626] text-white shadow-[0_4px_18px_rgba(220,38,38,0.32)]'
              : 'text-[#E4E4E7] hover:bg-[#181012] hover:text-white'
          }`}
        >
          <Users className="w-4 h-4 shrink-0" />
          <span>قسم العساكر</span>
        </button>

        <button
          type="button"
          onClick={() => navigate('map')}
          className={`w-full flex items-center justify-between gap-2 px-3.5 py-2.5 rounded-lg text-sm font-medium transition-colors whitespace-nowrap ${
            page === 'map'
              ? 'bg-[#DC2626] text-white shadow-[0_4px_18px_rgba(220,38,38,0.32)]'
              : 'text-[#E4E4E7] hover:bg-[#181012] hover:text-white'
          }`}
        >
          <span className="flex items-center gap-3 min-w-0">
            <MapPin className="w-4 h-4 shrink-0" />
            <span>البلاغات والخريطة</span>
          </span>
          {activeReportCount > 0 && (
            <span
              className={`font-mono text-xs tabular-nums ${
                page === 'map' ? 'text-red-100' : 'text-red-400'
              }`}
            >
              {activeReportCount}
            </span>
          )}
        </button>

        <button
          type="button"
          onClick={() => navigate('recruitment')}
          className={`w-full flex items-center justify-between gap-2 px-3.5 py-2.5 rounded-lg text-sm font-medium transition-colors whitespace-nowrap ${
            page === 'recruitment'
              ? 'bg-[#DC2626] text-white shadow-[0_4px_18px_rgba(220,38,38,0.32)]'
              : canRecruitment
              ? 'text-[#E4E4E7] hover:bg-[#181012] hover:text-white'
              : 'text-[#71717A] hover:bg-[#181012]/60 hover:text-[#A1A1AA]'
          }`}
        >
          <span className="flex items-center gap-3 min-w-0">
            <UserCheck className="w-4 h-4 shrink-0" />
            <span>التوظيف والفصل</span>
          </span>
          {!canRecruitment && <Lock className="w-3.5 h-3.5 shrink-0 text-[#52525B]" />}
        </button>
      </nav>

      {/* Bottom Section: Admin Entry + Officer Summary + Logout */}
      <div className="p-3 border-t border-[#26262B] space-y-1.5">
        <button
          type="button"
          onClick={() => navigate('admin')}
          className={`w-full flex items-center justify-between gap-2 px-3.5 py-2.5 rounded-lg text-sm font-medium transition-colors whitespace-nowrap ${
            page === 'admin'
              ? 'bg-[#1A1A1F] text-[#E0C068] border border-[#C8A84E]/40'
              : session.isAdmin
              ? 'text-[#E0C068] hover:bg-[#181012]'
              : 'text-[#E4E4E7] hover:bg-[#181012] hover:text-white'
          }`}
        >
          <span className="flex items-center gap-3">
            <ShieldAlert className="w-4 h-4 shrink-0" />
            <span>مسؤول البرنامج</span>
          </span>
          {!session.isAdmin && <Lock className="w-3.5 h-3.5 shrink-0 text-[#71717A]" />}
        </button>

        <div className="px-3.5 py-3 rounded-lg bg-[#050505] border border-[#26262B]/80 text-xs space-y-0.5">
          <p className="font-semibold text-white truncate">{session.officer.name}</p>
          <p className="text-[#A1A1AA] truncate">
            {session.officer.rankName} · <span className="font-mono text-[#F87171] tabular-nums">{session.officer.code}</span>
          </p>
        </div>

        <PWAInstallButton />

        <button
          type="button"
          onClick={goHome}
          className="w-full flex items-center justify-center gap-2 px-3.5 py-2 rounded-lg text-xs font-medium text-[#E4E4E7] hover:text-white bg-[#141418] hover:bg-[#1E1416] border border-[#26262B] transition-colors"
        >
          <ArrowRight className="w-3.5 h-3.5 text-[#F87171]" />
          <span>العودة لشاشة الآيباد</span>
        </button>

        <button
          type="button"
          onClick={() => void handleLogout()}
          className="w-full flex items-center justify-center gap-2 px-3.5 py-2.5 rounded-lg text-xs font-semibold text-red-300 hover:bg-red-950/60 border border-transparent hover:border-red-500/30 transition-colors"
        >
          <LogOut className="w-4 h-4" />
          <span>تسجيل الخروج الآمن</span>
        </button>
      </div>
    </div>
  );

  return (
    <DeviceShell
      mode={deviceMode}
      onModeChange={setDeviceMode}
      onHomeClick={goHome}
      showHomeButton
      activeAppLabel={IPAD_APP_LABELS.lspd}
      brightness={brightness}
    >
    <div className="min-h-full w-full bg-[#050505] text-[#FAFAFA] flex">
      {/* Desktop / iPad Fixed Right Sidebar (RTL) */}
      {!isPhone && (
        <aside className="hidden lg:block fixed top-0 right-0 bottom-0 w-[248px] z-30">
          {sidebarContent}
        </aside>
      )}

      {/* Mobile / iPhone Drawer Sidebar */}
      {mobileMenuOpen && (
        <div className={`fixed inset-0 z-50 flex justify-start ${isPhone ? '' : 'lg:hidden'}`}>
          <div
            className="fixed inset-0 bg-black/70 backdrop-blur-sm"
            onClick={() => setMobileMenuOpen(false)}
          />
          <aside className="relative z-10 w-[260px] max-w-[85%] h-full animate-fade-in">
            {sidebarContent}
          </aside>
        </div>
      )}

      {/* Main Content Area (shifted left of right sidebar on iPad/desktop) */}
      <div className={`flex-1 min-w-0 flex flex-col min-h-full ${isPhone ? '' : 'lg:mr-[248px]'}`}>
        {/* Clean Single-Row Top Bar */}
        <header className="sticky top-0 z-20 h-14 px-4 sm:px-6 bg-[#09090B]/95 backdrop-blur-md border-b border-[#DC2626]/25 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              className={`${isPhone ? '' : 'lg:hidden'} p-2 -mr-2 rounded-lg text-[#E4E4E7] hover:text-white hover:bg-[#181012]`}
              aria-label="فتح القائمة الجانبية"
            >
              <Menu className="w-5 h-5" />
            </button>
            {page !== 'dashboard' && (
              <button
                type="button"
                onClick={() => navigate('dashboard')}
                aria-label="العودة للصفحة الرئيسية"
                title="العودة للصفحة الرئيسية"
                className="h-9 px-3 rounded-lg bg-[#1B1113] hover:bg-[#DC2626] border border-[#DC2626]/40 text-red-200 hover:text-white inline-flex items-center gap-1.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0"
              >
                <ArrowRight className="w-4 h-4" />
                <span>الرئيسية</span>
              </button>
            )}
            <h1 className="font-display font-bold text-lg text-white truncate">{PAGE_TITLES[page]}</h1>
          </div>

          <div className="flex items-center gap-4 text-xs shrink-0">
            <span className="hidden sm:inline text-[#A1A1AA]">
              {session.officer.rankName} · <span className="text-white font-medium">{session.officer.name}</span>
            </span>
            <button
              type="button"
              onClick={() => void handleToggleOwnDuty()}
              disabled={dutyLoading}
              className={`px-3 py-1.5 rounded-lg font-medium whitespace-nowrap shrink-0 transition-colors border ${
                session.officer.isOnline
                  ? 'bg-emerald-950/50 border-emerald-500/35 text-emerald-300 hover:bg-emerald-900/60'
                  : 'bg-[#151113] border-[#2E2427] text-[#E4E4E7] hover:text-white'
              }`}
            >
              {session.officer.isOnline ? 'متصل' : 'غير متصل'}
            </button>
          </div>
        </header>

        {/* Active View */}
        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-[1440px] w-full mx-auto">
          {page === 'dashboard' && (
            <DashboardPage
              currentOfficer={session.officer}
              officers={officers}
              reports={reports}
              permissions={session.permissions}
              isAdmin={session.isAdmin}
              recruitmentMinRankLevel={session.recruitmentMinRankLevel}
              onToggleOwnDuty={() => void handleToggleOwnDuty()}
              dutyLoading={dutyLoading}
              onNavigate={navigate}
              onSelectReport={setSelectedReportId}
            />
          )}

          {page === 'officers' && (
            <OfficersPage
              currentOfficer={session.officer}
              officers={officers}
              permissions={session.permissions}
              isAdmin={session.isAdmin}
              onToggleDuty={handleToggleDuty}
            />
          )}

          {page === 'map' && (
            <ReportsMapPage
              reports={reports}
              permissions={session.permissions}
              isAdmin={session.isAdmin}
              defaultLayer={settings.defaultMapLayer}
              selectedReportId={selectedReportId}
              onSelectReport={setSelectedReportId}
              onCreateReport={handleCreateReport}
              onClaimReport={handleClaimReport}
              onCloseReport={handleCloseReport}
              onDeleteReport={handleDeleteReport}
            />
          )}

          {page === 'recruitment' && (
            <RecruitmentPage
              currentOfficer={session.officer}
              isAdmin={session.isAdmin}
              onNotify={notify}
              refreshTrigger={refreshTrigger}
            />
          )}

          {page === 'admin' && (
            <AdminPage
              isAdmin={session.isAdmin}
              onAdminStateChanged={(val) => void handleAdminStateChanged(val)}
              onNotify={notify}
              refreshTrigger={refreshTrigger}
            />
          )}
        </main>
      </div>

      {/* Live Toast Feedback */}
      {toast && (
        <div
          role="status"
          aria-live="polite"
          className={`fixed bottom-5 left-5 z-[100] max-w-sm px-4 py-3 rounded-lg border text-sm flex items-center gap-2.5 shadow-2xl animate-fade-in ${
            toast.tone === 'error'
              ? 'bg-red-950/95 border-red-500/50 text-red-100'
              : 'bg-[#0E0E12]/95 border-[#DC2626]/60 text-white'
          }`}
        >
          {toast.tone === 'error' ? (
            <AlertCircle className="w-4 h-4 text-red-400 shrink-0" />
          ) : (
            <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
          )}
          <span>{toast.msg}</span>
        </div>
      )}
      <OfflineIndicator />
    </div>
    </DeviceShell>
  );
}
