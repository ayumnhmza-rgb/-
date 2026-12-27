import { useEffect, useState } from 'react';
import {
  ArrowUpLeft,
  Lock,
  NotebookPen,
  Settings,
  ShieldAlert,
} from 'lucide-react';
import { IPAD_WALLPAPERS, type IPadWallpaperId } from './apps/SettingsApp';
import type { Officer } from '../../types/lspd';

export type IPadApp = 'home' | 'lspd' | 'notes' | 'settings' | 'admin' | 'calculator';

const LSPD_ICON_SRC = '/assets/aistudio/Screenshot_________________Discord_79fbb8d2.jpg';

interface IPadHomeScreenProps {
  wallpaper: IPadWallpaperId;
  officer: Officer | null;
  isAdmin: boolean;
  activeReports: number;
  onlineOfficers: number;
  compact?: boolean;
  onOpenApp: (app: Exclude<IPadApp, 'home'>) => void;
}

interface HomeIconProps {
  label: string;
  onClick: () => void;
  badgeCount?: number;
  showLock?: boolean;
  size?: 'grid' | 'dock';
  children: React.ReactNode;
}

function AppIcon({
  label,
  onClick,
  badgeCount,
  showLock,
  size = 'grid',
  children,
}: HomeIconProps) {
  const isDock = size === 'dock';
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={label}
      title={label}
      className="group flex flex-col items-center gap-2 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#EF4444] rounded-2xl p-1"
    >
      <div
        className={`relative rounded-[23%] shadow-[0_12px_28px_rgba(0,0,0,0.62)] ring-1 ring-white/15 transition-all duration-150 group-hover:-translate-y-0.5 group-hover:scale-[1.04] group-active:scale-95 overflow-visible ${
          isDock ? 'w-12 h-12 sm:w-14 sm:h-14' : 'w-[68px] h-[68px] sm:w-[82px] sm:h-[82px]'
        }`}
      >
        <div className="w-full h-full rounded-[23%] overflow-hidden relative flex items-center justify-center">
          {children}
          {/* Subtle top specular glass sheen */}
          <span
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-0 top-0 h-[46%] bg-gradient-to-b from-white/18 to-transparent"
          />
        </div>

        {typeof badgeCount === 'number' && badgeCount > 0 && (
          <span className="absolute -top-1.5 -left-1.5 min-w-[22px] h-[22px] px-1.5 rounded-full bg-[#DC2626] text-white text-[11px] font-mono font-bold tabular-nums flex items-center justify-center border-2 border-[#09090B] shadow-lg">
            {badgeCount > 99 ? '99+' : badgeCount}
          </span>
        )}

        {showLock && (
          <span className="absolute -bottom-1 -left-1 w-5 h-5 rounded-full bg-[#0E0E12] border border-[#C8A84E]/60 text-[#E0C068] flex items-center justify-center shadow">
            <Lock className="w-2.5 h-2.5" />
          </span>
        )}
      </div>

      {!isDock && (
        <span className="text-[12px] sm:text-[13px] font-medium text-white/95 drop-shadow-[0_1px_4px_rgba(0,0,0,0.9)] truncate max-w-[92px]">
          {label}
        </span>
      )}
    </button>
  );
}

function renderIconArtwork(app: Exclude<IPadApp, 'home'>, compactIcon = false) {
  switch (app) {
    case 'lspd':
      return (
        <div className="w-full h-full bg-[#222327] flex items-center justify-center overflow-hidden">
          <img
            src={LSPD_ICON_SRC}
            alt="LSPD_LD"
            referrerPolicy="no-referrer"
            className="w-full h-full object-cover select-none"
          />
        </div>
      );
    case 'notes':
      return (
        <div className="w-full h-full bg-[#1C1A17] flex flex-col">
          <div className="h-[28%] w-full bg-gradient-to-b from-[#D97706] to-[#B45309] border-b border-black/30" />
          <div className="flex-1 flex items-center justify-center bg-[#23201C] px-2">
            <NotebookPen className={compactIcon ? 'w-5 h-5 text-[#FDE68A]' : 'w-7 h-7 text-[#FDE68A]'} strokeWidth={2} />
          </div>
        </div>
      );
    case 'settings':
      return (
        <div className="w-full h-full bg-gradient-to-br from-[#3F3F46] via-[#27272A] to-[#111114] flex items-center justify-center">
          <Settings
            className={compactIcon ? 'w-6 h-6 text-[#E4E4E7]' : 'w-8 h-8 sm:w-9 sm:h-9 text-[#E4E4E7]'}
            strokeWidth={1.9}
          />
        </div>
      );
    case 'admin':
      return (
        <div className="w-full h-full bg-gradient-to-br from-[#1B1308] via-[#131114] to-[#2B0C0F] flex items-center justify-center">
          <ShieldAlert
            className={compactIcon ? 'w-6 h-6 text-[#E0C068]' : 'w-8 h-8 sm:w-9 sm:h-9 text-[#E0C068]'}
            strokeWidth={2.1}
          />
        </div>
      );
    case 'calculator':
      return (
        <div className="w-full h-full bg-[#101014] p-[16%] grid grid-cols-2 grid-rows-2 gap-[10%]">
          <span className="rounded-[26%] bg-[#27272A] text-white font-mono font-bold text-[11px] sm:text-xs flex items-center justify-center leading-none">
            +
          </span>
          <span className="rounded-[26%] bg-[#27272A] text-white font-mono font-bold text-[11px] sm:text-xs flex items-center justify-center leading-none">
            −
          </span>
          <span className="rounded-[26%] bg-[#27272A] text-white font-mono font-bold text-[11px] sm:text-xs flex items-center justify-center leading-none">
            ×
          </span>
          <span className="rounded-[26%] bg-[#DC2626] text-white font-mono font-bold text-[11px] sm:text-xs flex items-center justify-center leading-none">
            =
          </span>
        </div>
      );
  }
}

export function IPadHomeScreen({
  wallpaper,
  officer,
  isAdmin,
  activeReports,
  onlineOfficers,
  compact = false,
  onOpenApp,
}: IPadHomeScreenProps) {
  const [now, setNow] = useState(() => new Date());

  useEffect(() => {
    const timer = window.setInterval(() => setNow(new Date()), 15000);
    return () => window.clearInterval(timer);
  }, []);

  const wp = IPAD_WALLPAPERS.find((w) => w.id === wallpaper) ?? IPAD_WALLPAPERS[0];

  const timeText = new Intl.DateTimeFormat('en-US', {
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).format(now);

  const dayText = new Intl.DateTimeFormat('ar-SA', { weekday: 'long' }).format(now);
  const dateText = new Intl.DateTimeFormat('ar-SA', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  }).format(now);

  return (
    <div
      className="relative min-h-full w-full flex flex-col justify-between overflow-hidden select-none animate-fade-in"
      style={{ background: wp.css }}
    >
      {/* Wallpaper Image Layer (if chosen) */}
      {wp.image && (
        <>
          <img
            src={wp.image}
            alt=""
            aria-hidden="true"
            referrerPolicy="no-referrer"
            className="pointer-events-none absolute inset-0 w-full h-full object-cover opacity-55"
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 bg-gradient-to-b from-black/65 via-black/50 to-black/78"
          />
        </>
      )}

      {/* Subtle Ambient Crimson Vignette */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0"
        style={{
          backgroundImage:
            'radial-gradient(ellipse 65% 45% at 50% 0%, rgba(220, 38, 38, 0.18), transparent 62%)',
        }}
      />

      {/* Home Screen Main Content */}
      <div
        className={`relative z-10 flex-1 w-full mx-auto flex flex-col justify-center ${
          compact ? 'max-w-[380px] px-4 pt-5 pb-4 gap-6' : 'max-w-[980px] px-6 sm:px-10 pt-8 pb-5 gap-9'
        }`}
      >
        {/* Top Widgets Row */}
        <div className={`grid gap-4 ${compact ? 'grid-cols-1' : 'grid-cols-1 md:grid-cols-12'}`}>
          {/* Live Arabic Clock & Date Widget */}
          <div
            className={`${
              compact ? '' : 'md:col-span-5'
            } rounded-[24px] bg-black/48 backdrop-blur-2xl border border-white/12 px-6 py-5 flex flex-col justify-between shadow-[0_18px_45px_rgba(0,0,0,0.45)]`}
          >
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-mono tracking-widest text-white/55">LSPD-LD OS</span>
              <span className="font-display font-extrabold text-xs tracking-wider" dir="ltr">
                <span className="text-[#EF4444]">L</span>
                <span className="text-white">D</span>
              </span>
            </div>

            <div className="my-2">
              <p
                className={`font-mono font-semibold text-white tracking-tight tabular-nums leading-none ${
                  compact ? 'text-4xl' : 'text-5xl'
                }`}
                dir="ltr"
              >
                {timeText}
              </p>
            </div>

            <div className="flex items-center justify-between gap-2 text-xs">
              <span className="text-[#F87171] font-semibold">{dayText}</span>
              <span className="text-white/75 truncate">{dateText}</span>
            </div>
          </div>

          {/* Interactive LSPD-LD Live Status Widget */}
          <button
            type="button"
            onClick={() => onOpenApp('lspd')}
            className={`${
              compact ? '' : 'md:col-span-7'
            } group text-right rounded-[24px] bg-gradient-to-br from-[#19080A]/88 via-black/62 to-black/72 backdrop-blur-2xl border border-[#DC2626]/32 hover:border-[#EF4444]/65 px-6 py-5 flex items-center justify-between gap-4 shadow-[0_18px_45px_rgba(0,0,0,0.5)] transition-all duration-150 hover:scale-[1.01] active:scale-[0.99]`}
          >
            <div className="flex items-center gap-4 min-w-0">
              <div className="w-14 h-14 sm:w-16 sm:h-16 rounded-2xl overflow-hidden shrink-0 border border-[#DC2626]/45 bg-[#222327] shadow-lg">
                <img
                  src={LSPD_ICON_SRC}
                  alt="LSPD_LD"
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover"
                />
              </div>
              <div className="min-w-0 space-y-1">
                <p className="text-[11px] font-mono text-[#F87171] tracking-wider">LSPD-LD COMMAND</p>
                {officer ? (
                  <>
                    <h2 className="font-display font-bold text-lg sm:text-xl text-white truncate">
                      {officer.name}
                    </h2>
                    <p className="text-xs text-white/75 truncate">
                      {officer.rankName} ·{' '}
                      <span className="font-mono text-[#F87171] tabular-nums">{officer.code}</span>
                    </p>
                    <p className="text-[11px] text-white/65">
                      <span className={officer.isOnline ? 'text-emerald-400 font-semibold' : 'text-[#A1A1AA]'}>
                        {officer.isOnline ? 'متصل في الخدمة' : 'خارج الخدمة'}
                      </span>
                      {' · '}
                      <span className="font-mono tabular-nums">{activeReports}</span> بلاغ نشط
                      {' · '}
                      <span className="font-mono tabular-nums">{onlineOfficers}</span> متصل
                    </p>
                  </>
                ) : (
                  <>
                    <h2 className="font-display font-bold text-lg sm:text-xl text-white truncate">
                      البرنامج العسكري LSPD-LD
                    </h2>
                    <p className="text-xs text-white/70 truncate">
                      اضغط لفتح النظام وتسجيل الدخول بالاسم والكود العسكري
                    </p>
                  </>
                )}
              </div>
            </div>

            <div className="shrink-0 w-9 h-9 rounded-xl bg-[#DC2626]/20 group-hover:bg-[#DC2626] border border-[#DC2626]/45 text-white flex items-center justify-center transition-colors">
              <ArrowUpLeft className="w-4 h-4" />
            </div>
          </button>
        </div>

        {/* Squircle App Icons Grid */}
        <div
          className={`grid justify-items-center ${
            compact ? 'grid-cols-3 gap-x-3 gap-y-6' : 'grid-cols-3 sm:grid-cols-5 gap-x-4 gap-y-7'
          }`}
        >
          <AppIcon
            label="LSPD_LD"
            badgeCount={officer ? activeReports : undefined}
            onClick={() => onOpenApp('lspd')}
          >
            {renderIconArtwork('lspd')}
          </AppIcon>

          <AppIcon label="الملاحظات" onClick={() => onOpenApp('notes')}>
            {renderIconArtwork('notes')}
          </AppIcon>

          <AppIcon label="الإعدادات" onClick={() => onOpenApp('settings')}>
            {renderIconArtwork('settings')}
          </AppIcon>

          <AppIcon label="المسؤول" showLock={!isAdmin} onClick={() => onOpenApp('admin')}>
            {renderIconArtwork('admin')}
          </AppIcon>

          <AppIcon label="الحاسبة" onClick={() => onOpenApp('calculator')}>
            {renderIconArtwork('calculator')}
          </AppIcon>
        </div>
      </div>

      {/* Subtle Page Dots + Translucent iPadOS Bottom Dock */}
      <div className={`relative z-10 flex flex-col items-center gap-3 ${compact ? 'pb-4 px-3' : 'pb-6 px-6'}`}>
        <div className="flex items-center gap-1.5" aria-hidden="true">
          <span className="w-1.5 h-1.5 rounded-full bg-white" />
          <span className="w-1.5 h-1.5 rounded-full bg-white/30" />
        </div>

        <nav
          aria-label="شريط التطبيقات السريع"
          className="inline-flex items-center gap-2.5 sm:gap-4 px-4 sm:px-5 py-2.5 sm:py-3 rounded-[26px] bg-black/52 backdrop-blur-2xl border border-white/14 shadow-[0_18px_50px_rgba(0,0,0,0.72)]"
        >
          <AppIcon
            label="LSPD_LD"
            size="dock"
            badgeCount={officer ? activeReports : undefined}
            onClick={() => onOpenApp('lspd')}
          >
            {renderIconArtwork('lspd', true)}
          </AppIcon>

          <AppIcon label="الملاحظات" size="dock" onClick={() => onOpenApp('notes')}>
            {renderIconArtwork('notes', true)}
          </AppIcon>

          <AppIcon label="الحاسبة" size="dock" onClick={() => onOpenApp('calculator')}>
            {renderIconArtwork('calculator', true)}
          </AppIcon>

          <AppIcon label="المسؤول" size="dock" showLock={!isAdmin} onClick={() => onOpenApp('admin')}>
            {renderIconArtwork('admin', true)}
          </AppIcon>

          <span aria-hidden="true" className="w-px h-9 sm:h-10 bg-white/15 mx-0.5" />

          <AppIcon label="الإعدادات" size="dock" onClick={() => onOpenApp('settings')}>
            {renderIconArtwork('settings', true)}
          </AppIcon>
        </nav>
      </div>
    </div>
  );
}
