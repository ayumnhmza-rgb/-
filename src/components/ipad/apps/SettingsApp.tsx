import { Check, Image, Maximize2, Smartphone, Sun, Tablet } from 'lucide-react';
import { PWAInstallButton } from '../../PWAInstallButton';
import type { DeviceMode } from '../../DeviceShell';

export type IPadWallpaperId = 'crimson' | 'ld_fivem' | 'los_santos' | 'carbon';

export const IPAD_WALLPAPERS: Array<{ id: IPadWallpaperId; label: string; image?: string; css: string }> = [
  {
    id: 'crimson',
    label: 'أحمر وأسود ملكي',
    css: 'radial-gradient(ellipse 90% 70% at 25% 15%, rgba(220, 38, 38, 0.55), transparent 58%), radial-gradient(ellipse 75% 75% at 85% 90%, rgba(127, 29, 29, 0.55), transparent 60%), linear-gradient(155deg, #070709 0%, #160609 48%, #050505 100%)',
  },
  {
    id: 'ld_fivem',
    label: 'خلفية سيرفر LD',
    image: '/src/assets/images/fivem_ld_intro_1798405543544.jpg',
    css: '#050505',
  },
  {
    id: 'los_santos',
    label: 'لوس سانتوس ليلاً',
    image: '/src/assets/images/los_santos_night_bg_1798404093747.jpg',
    css: '#050505',
  },
  {
    id: 'carbon',
    label: 'أسود كربوني',
    css: 'radial-gradient(circle at 50% 0%, rgba(255, 255, 255, 0.08), transparent 45%), linear-gradient(180deg, #121215 0%, #050505 100%)',
  },
];

interface SettingsAppProps {
  wallpaper: IPadWallpaperId;
  onWallpaperChange: (id: IPadWallpaperId) => void;
  deviceMode: DeviceMode;
  onDeviceModeChange: (mode: DeviceMode) => void;
  brightness: number;
  onBrightnessChange: (value: number) => void;
  onOpenLspd: () => void;
  onReplayIntro: () => void;
}

export function SettingsApp({
  wallpaper,
  onWallpaperChange,
  deviceMode,
  onDeviceModeChange,
  brightness,
  onBrightnessChange,
  onOpenLspd,
  onReplayIntro,
}: SettingsAppProps) {
  return (
    <div className="min-h-full w-full bg-[#070709] p-5 sm:p-8 animate-fade-in">
      <div className="max-w-3xl mx-auto space-y-6">
        <div>
          <h2 className="font-display font-bold text-2xl text-white">إعدادات الآيباد</h2>
          <p className="text-xs text-[#A1A1AA] mt-1">تخصيص الخلفية والسطوع ونمط العرض لجهاز LSPD-LD.</p>
        </div>

        {/* Install App Card */}
        <section className="rounded-2xl bg-[#0E0E12] border border-[#DC2626]/35 p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <p className="text-sm font-semibold text-white">تحميل وتثبيت البرنامج</p>
            <p className="text-xs text-[#A1A1AA] mt-0.5">ثبّت LSPD-LD على جهازك (آيباد، آيفون، أندرويد أو كمبيوتر) بشعار LD الرسمي.</p>
          </div>
          <div className="shrink-0">
            <PWAInstallButton compact />
          </div>
        </section>

        {/* Wallpaper Picker */}
        <section className="rounded-2xl bg-[#0E0E12] border border-[#26262B] p-5 space-y-4">
          <div className="flex items-center gap-2 text-sm font-semibold text-white">
            <Image className="w-4 h-4 text-[#F87171]" />
            <span>خلفية الشاشة الرئيسية</span>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            {IPAD_WALLPAPERS.map((wp) => {
              const active = wallpaper === wp.id;
              return (
                <button
                  key={wp.id}
                  type="button"
                  onClick={() => onWallpaperChange(wp.id)}
                  className={`relative aspect-[4/3] rounded-xl overflow-hidden border-2 transition-all text-right ${
                    active ? 'border-[#DC2626] scale-[1.02]' : 'border-[#26262B] hover:border-white/30'
                  }`}
                  style={{ background: wp.css }}
                >
                  {wp.image && (
                    <img src={wp.image} alt={wp.label} referrerPolicy="no-referrer" className="w-full h-full object-cover opacity-85" />
                  )}
                  <div className="absolute inset-x-0 bottom-0 p-2 bg-gradient-to-t from-black/85 to-transparent flex items-center justify-between">
                    <span className="text-[11px] font-medium text-white truncate">{wp.label}</span>
                    {active && <Check className="w-3.5 h-3.5 text-[#F87171] shrink-0" />}
                  </div>
                </button>
              );
            })}
          </div>
        </section>

        {/* Brightness Control */}
        <section className="rounded-2xl bg-[#0E0E12] border border-[#26262B] p-5 space-y-3">
          <div className="flex items-center justify-between text-sm">
            <span className="font-semibold text-white flex items-center gap-2">
              <Sun className="w-4 h-4 text-[#F87171]" />
              <span>سطوع الشاشة</span>
            </span>
            <span className="font-mono text-xs text-[#A1A1AA] tabular-nums">{brightness}%</span>
          </div>
          <input
            type="range"
            min={50}
            max={100}
            value={brightness}
            onChange={(e) => onBrightnessChange(Number(e.target.value))}
            className="w-full accent-[#DC2626]"
          />
        </section>

        {/* Device Frame Mode */}
        <section className="rounded-2xl bg-[#0E0E12] border border-[#26262B] p-5 space-y-3">
          <p className="text-sm font-semibold text-white">وضع عرض الجهاز</p>
          <div className="grid grid-cols-3 gap-2.5">
            {([
              ['ipad', 'آيباد MDT', Tablet],
              ['iphone', 'آيفون', Smartphone],
              ['full', 'ملء الشاشة', Maximize2],
            ] as const).map(([key, label, Icon]) => (
              <button
                key={key}
                type="button"
                onClick={() => onDeviceModeChange(key)}
                className={`h-11 px-3 rounded-xl border text-xs font-semibold flex items-center justify-center gap-2 transition-colors ${
                  deviceMode === key
                    ? 'bg-[#DC2626] border-[#DC2626] text-white'
                    : 'bg-[#141418] border-[#26262B] text-[#E4E4E7] hover:bg-[#1D1114]'
                }`}
              >
                <Icon className="w-4 h-4" />
                <span>{label}</span>
              </button>
            ))}
          </div>
        </section>

        {/* Shortcuts */}
        <section className="rounded-2xl bg-[#0E0E12] border border-[#26262B] divide-y divide-[#26262B] overflow-hidden text-sm">
          <button
            type="button"
            onClick={onOpenLspd}
            className="w-full px-5 py-4 flex items-center justify-between text-right hover:bg-[#161012] transition-colors"
          >
            <span className="text-white font-medium">فتح النظام العسكري LSPD-LD</span>
            <span className="text-xs text-[#F87171]">فتح</span>
          </button>
          <button
            type="button"
            onClick={onReplayIntro}
            className="w-full px-5 py-4 flex items-center justify-between text-right hover:bg-[#161012] transition-colors"
          >
            <span className="text-white font-medium">إعادة تشغيل مقدمة سيرفر LD (10 ثوانٍ)</span>
            <span className="text-xs text-[#F87171]">تشغيل</span>
          </button>
          <div className="px-5 py-4 flex items-center justify-between text-xs text-[#A1A1AA]">
            <span>النظام</span>
            <span className="font-mono">LSPD-LD Tablet OS</span>
          </div>
        </section>
      </div>
    </div>
  );
}
