import { useEffect, useState, type ReactNode } from 'react';
import { BatteryFull, Home, Maximize2, Smartphone, Tablet, Wifi } from 'lucide-react';

export type DeviceMode = 'ipad' | 'iphone' | 'full';

interface DeviceShellProps {
  mode: DeviceMode;
  onModeChange: (mode: DeviceMode) => void;
  onHomeClick?: () => void;
  showHomeButton?: boolean;
  activeAppLabel?: string;
  brightness?: number;
  children: ReactNode;
}

export function DeviceShell({
  mode,
  onModeChange,
  onHomeClick,
  showHomeButton = false,
  activeAppLabel,
  brightness = 100,
  children,
}: DeviceShellProps) {
  const [timeText, setTimeText] = useState('');

  useEffect(() => {
    const update = () => {
      const now = new Date();
      setTimeText(
        new Intl.DateTimeFormat('en-US', {
          hour: '2-digit',
          minute: '2-digit',
          hour12: false,
        }).format(now)
      );
    };
    update();
    const timer = window.setInterval(update, 30000);
    return () => window.clearInterval(timer);
  }, []);

  const dimOpacity = Math.max(0, Math.min(0.5, (100 - brightness) / 100));

  if (mode === 'full') {
    return (
      <div className="relative min-h-screen w-full bg-[#050505]">
        <div className="fixed bottom-4 left-4 z-[90] flex items-center gap-1 p-1 rounded-xl bg-[#0E0E12]/92 border border-[#26262B] backdrop-blur-md shadow-2xl">
          {showHomeButton && onHomeClick && (
            <button
              type="button"
              onClick={onHomeClick}
              className="px-2.5 py-1.5 rounded-lg text-[11px] font-medium text-red-200 hover:text-white bg-[#1B1113] hover:bg-[#DC2626] inline-flex items-center gap-1.5 transition-colors"
            >
              <Home className="w-3.5 h-3.5" />
              <span>شاشة الآيباد</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => onModeChange('ipad')}
            className="hidden sm:inline-flex px-2.5 py-1.5 rounded-lg text-[11px] font-medium text-[#A1A1AA] hover:text-white hover:bg-[#181012] items-center gap-1.5 transition-colors"
          >
            <Tablet className="w-3.5 h-3.5" />
            <span>آيباد</span>
          </button>
          <button
            type="button"
            onClick={() => onModeChange('iphone')}
            className="hidden sm:inline-flex px-2.5 py-1.5 rounded-lg text-[11px] font-medium text-[#A1A1AA] hover:text-white hover:bg-[#181012] items-center gap-1.5 transition-colors"
          >
            <Smartphone className="w-3.5 h-3.5" />
            <span>آيفون</span>
          </button>
        </div>
        {children}
        {dimOpacity > 0 && (
          <div
            aria-hidden="true"
            className="pointer-events-none fixed inset-0 z-[120] bg-black"
            style={{ opacity: dimOpacity }}
          />
        )}
      </div>
    );
  }

  const isIPhone = mode === 'iphone';

  return (
    <div
      className="min-h-screen w-full flex flex-col items-center justify-center sm:p-5 lg:p-7 select-none"
      style={{
        backgroundColor: '#040405',
        backgroundImage:
          'radial-gradient(ellipse 70% 55% at 50% 45%, rgba(185, 28, 28, 0.16) 0%, rgba(10, 10, 12, 0.96) 62%, #040405 100%)',
      }}
    >
      {/* Top Device Switcher Bar */}
      <div className="hidden sm:flex items-center justify-between w-full max-w-[1260px] mb-4 px-1">
        <div className="flex items-center gap-2.5">
          <span className="font-display font-extrabold text-sm tracking-wide">
            <span className="text-[#EF4444]">L</span>
            <span className="text-white">D</span>
          </span>
          <span aria-hidden="true" className="text-[#3F3F46]">·</span>
          <span className="text-xs text-[#A1A1AA]">
            {isIPhone ? 'جهاز آيفون المحمول — قطاع LSPD' : 'جهاز الآيباد العسكري (MDT) — قطاع LSPD'}
          </span>
          {activeAppLabel && (
            <>
              <span aria-hidden="true" className="text-[#3F3F46]">·</span>
              <span className="text-xs font-semibold text-[#F87171]">{activeAppLabel}</span>
            </>
          )}
        </div>

        <div className="flex items-center gap-1 p-1 rounded-xl bg-[#0E0E12] border border-[#26262B] shadow-lg">
          <button
            type="button"
            onClick={() => onModeChange('ipad')}
            className={`px-3 py-1.5 rounded-lg text-xs font-medium inline-flex items-center gap-1.5 transition-colors ${
              mode === 'ipad'
                ? 'bg-[#DC2626] text-white'
                : 'text-[#A1A1AA] hover:text-white'
            }`}
          >
            <Tablet className="w-3.5 h-3.5" />
            <span>آيباد</span>
          </button>
          <button
            type="button"
            onClick={() => onModeChange('iphone')}
            className={`px-3 py-1.5 rounded-lg text-xs font-medium inline-flex items-center gap-1.5 transition-colors ${
              mode === 'iphone'
                ? 'bg-[#DC2626] text-white'
                : 'text-[#A1A1AA] hover:text-white'
            }`}
          >
            <Smartphone className="w-3.5 h-3.5" />
            <span>آيفون</span>
          </button>
          <button
            type="button"
            onClick={() => onModeChange('full')}
            className="px-3 py-1.5 rounded-lg text-xs font-medium inline-flex items-center gap-1.5 text-[#A1A1AA] hover:text-white transition-colors"
            title="ملء الشاشة"
          >
            <Maximize2 className="w-3.5 h-3.5" />
            <span>ملء الشاشة</span>
          </button>
        </div>
      </div>

      {/* Realistic iPad / iPhone Hardware Frame */}
      <div
        className={`relative w-full transition-all duration-300 ${
          isIPhone
            ? 'sm:w-[412px] sm:h-[844px] sm:max-h-[calc(100vh-92px)] sm:rounded-[48px] sm:p-[13px] sm:bg-gradient-to-b sm:from-[#26262a] sm:via-[#141416] sm:to-[#222226] sm:border sm:border-white/15 sm:shadow-[0_32px_90px_rgba(0,0,0,0.92),0_0_55px_rgba(220,38,38,0.12)]'
            : 'sm:max-w-[1260px] sm:h-[min(820px,calc(100vh-92px))] sm:rounded-[34px] sm:p-[16px] sm:bg-gradient-to-b sm:from-[#26262a] sm:via-[#141416] sm:to-[#1f1f23] sm:border sm:border-white/15 sm:shadow-[0_36px_100px_rgba(0,0,0,0.92),0_0_65px_rgba(220,38,38,0.14)]'
        }`}
      >
        {/* Subtle physical side buttons (desktop frame only) */}
        <span className="hidden sm:block absolute -left-[3px] top-28 w-[3px] h-10 rounded-l bg-[#3a3a40]" aria-hidden="true" />
        <span className="hidden sm:block absolute -left-[3px] top-42 w-[3px] h-10 rounded-l bg-[#3a3a40]" aria-hidden="true" />
        <span className="hidden sm:block absolute -right-[3px] top-32 w-[3px] h-14 rounded-r bg-[#3a3a40]" aria-hidden="true" />

        {/* Inner Black Bezel & Screen Viewport */}
        <div
          className={`relative w-full h-screen sm:h-full bg-[#050505] overflow-hidden flex flex-col select-text ${
            isIPhone
              ? 'sm:rounded-[36px] sm:border sm:border-black'
              : 'sm:rounded-[20px] sm:border sm:border-black'
          }`}
          style={{ transform: 'translateZ(0)' }}
        >
          {/* Tablet / Phone OS Status Bar */}
          <div
            className={`hidden sm:flex shrink-0 items-center justify-between px-5 bg-[#070709] border-b border-[#1c1c20] text-[11px] font-medium text-white/85 z-[80] ${
              isIPhone ? 'h-9 pt-1' : 'h-7'
            }`}
            dir="ltr"
          >
            <div className="flex items-center gap-2.5 min-w-0">
              <span className="font-mono tabular-nums font-semibold tracking-tight">{timeText || '12:00'}</span>
              {showHomeButton && onHomeClick && (
                <button
                  type="button"
                  onClick={onHomeClick}
                  dir="rtl"
                  title="العودة لشاشة الآيباد الرئيسية"
                  className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-[#1B1113] hover:bg-[#DC2626] border border-[#DC2626]/40 text-[10px] font-medium text-red-200 hover:text-white transition-colors"
                >
                  <Home className="w-2.5 h-2.5" />
                  {!isIPhone && <span>الشاشة الرئيسية</span>}
                </button>
              )}
            </div>

            {isIPhone ? (
              <div
                className="w-20 h-5 rounded-full bg-black border border-white/10 flex items-center justify-end pr-2 shrink-0"
                aria-hidden="true"
              >
                <span className="w-2 h-2 rounded-full bg-[#1a1a22] ring-1 ring-[#303040]" />
              </div>
            ) : (
              <div className="flex items-center gap-2 text-[10px] text-white/60">
                <span className="w-2 h-2 rounded-full bg-[#1a1a22] ring-1 ring-white/15" aria-hidden="true" />
                <span className="font-mono tracking-wider">
                  {activeAppLabel ? `LSPD-LD OS · ${activeAppLabel}` : 'LSPD-LD MDT'}
                </span>
              </div>
            )}

            <div className="flex items-center gap-1.5 text-white/85 shrink-0">
              <Wifi className="w-3.5 h-3.5" />
              <span className="font-mono text-[10px] tabular-nums">100%</span>
              <BatteryFull className="w-4 h-4 text-emerald-400" />
            </div>
          </div>

          {/* Contained App Viewport (transforms scope position:fixed inside the device!) */}
          <div
            className="relative flex-1 min-h-0 w-full overflow-y-auto overflow-x-hidden bg-[#050505]"
            style={{ transform: 'translateZ(0)' }}
          >
            {children}
          </div>

          {/* Screen Brightness Dim Overlay */}
          {dimOpacity > 0 && (
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 z-[95] bg-black transition-opacity duration-150"
              style={{ opacity: dimOpacity }}
            />
          )}

          {/* Clickable Home Indicator Bar */}
          {onHomeClick && showHomeButton ? (
            <button
              type="button"
              onClick={onHomeClick}
              aria-label="العودة للشاشة الرئيسية للآيباد"
              title="العودة للشاشة الرئيسية للآيباد"
              className="hidden sm:flex shrink-0 h-6 w-full items-center justify-center bg-[#070709] border-t border-[#161619] z-[80] group hover:bg-[#110B0C] transition-colors cursor-pointer"
            >
              <span
                className={`h-1 rounded-full bg-white/40 group-hover:bg-[#EF4444] group-hover:scale-x-110 transition-all ${
                  isIPhone ? 'w-32' : 'w-36'
                }`}
              />
            </button>
          ) : (
            <div
              className="hidden sm:flex shrink-0 h-5 items-center justify-center bg-[#070709] border-t border-[#161619] z-[80]"
              aria-hidden="true"
            >
              <span className={`h-1 rounded-full bg-white/25 ${isIPhone ? 'w-32' : 'w-36'}`} />
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

