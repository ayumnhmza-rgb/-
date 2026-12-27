import { useEffect, useState } from 'react';
import { ArrowLeft } from 'lucide-react';
import type { Officer } from '../types/lspd';

interface WelcomeScreenProps {
  officer: Officer;
  totalOfficers?: number;
  onlineOfficers?: number;
  activeReports?: number;
  ranksCount?: number;
  durationMs?: number;
  onComplete: () => void;
}

const INTRO_DURATION_MS = 10000;
const INTRO_IMAGE = '/src/assets/images/fivem_ld_intro_1798405543544.jpg';

const LOADING_MESSAGES = [
  'جاري الاتصال بسيرفر LD — قطاع شرطة لوس سانتوس...',
  'جاري تحميل خريطة لوس سانتوس الأصلية والبلاغات المباشرة...',
  'جاري التحقق من الرتبة العسكرية والصلاحيات على الخادم...',
  'اكتمل الاتصال — جاري نقلك إلى غرفة العمليات...',
];

export function WelcomeScreen({ officer, onComplete }: WelcomeScreenProps) {
  const [elapsedMs, setElapsedMs] = useState(0);
  const [leaving, setLeaving] = useState(false);

  useEffect(() => {
    const start = performance.now();
    let finished = false;

    const finish = () => {
      if (finished) return;
      finished = true;
      setLeaving(true);
      window.setTimeout(onComplete, 350);
    };

    const interval = window.setInterval(() => {
      const now = performance.now();
      const diff = Math.min(INTRO_DURATION_MS, now - start);
      setElapsedMs(diff);
      if (diff >= INTRO_DURATION_MS) {
        window.clearInterval(interval);
        finish();
      }
    }, 50);

    return () => {
      window.clearInterval(interval);
    };
  }, [onComplete]);

  const progress = Math.min(100, Math.round((elapsedMs / INTRO_DURATION_MS) * 100));
  const secondsLeft = Math.max(0, Math.ceil((INTRO_DURATION_MS - elapsedMs) / 1000));
  const messageIndex = Math.min(
    LOADING_MESSAGES.length - 1,
    Math.floor((elapsedMs / INTRO_DURATION_MS) * LOADING_MESSAGES.length)
  );

  function handleSkip() {
    setLeaving(true);
    window.setTimeout(onComplete, 200);
  }

  return (
    <div
      className={`fixed inset-0 z-50 bg-black overflow-hidden transition-opacity duration-350 ${
        leaving ? 'opacity-0' : 'opacity-100'
      }`}
    >
      {/* Fullscreen FiveM LD Server Banner Artwork with slow cinematic zoom */}
      <img
        src={INTRO_IMAGE}
        alt="سيرفر LD — قطاع شرطة لوس سانتوس"
        referrerPolicy="no-referrer"
        className="w-full h-full object-cover animate-ken-burns select-none"
      />

      {/* Subtle ambient vignette & red horizon glow for HUD legibility */}
      <div
        className="absolute inset-0 pointer-events-none"
        style={{
          background:
            'linear-gradient(180deg, rgba(0,0,0,0.62) 0%, rgba(0,0,0,0.12) 32%, rgba(0,0,0,0.18) 65%, rgba(0,0,0,0.92) 100%)',
        }}
      />
      <div
        className="absolute inset-x-0 bottom-0 h-44 pointer-events-none animate-fivem-glow"
        style={{
          background:
            'radial-gradient(ellipse at 50% 100%, rgba(220, 38, 38, 0.35) 0%, rgba(0,0,0,0) 70%)',
        }}
      />

      {/* Top Bar: Minimal FiveM Server Header & Skip */}
      <div className="absolute top-0 inset-x-0 p-5 sm:p-8 flex items-center justify-between gap-4 z-10">
        <div className="text-right">
          <p className="font-display font-extrabold text-lg sm:text-xl tracking-wide leading-none">
            <span className="text-[#EF4444]">L</span>
            <span className="text-white">D</span>
            <span className="text-white/75 text-xs sm:text-sm font-mono font-medium mr-2.5">
              LSPD-LD
            </span>
          </p>
          <p className="mt-1 text-xs text-white/80">
            {officer.rankName} · {officer.name}{' '}
            <span className="font-mono text-[#FCA5A5] tabular-nums">({officer.code})</span>
          </p>
        </div>

        <button
          type="button"
          onClick={handleSkip}
          className="h-9 px-4 rounded-lg bg-black/55 hover:bg-[#DC2626] border border-white/25 hover:border-[#DC2626] backdrop-blur-sm text-white text-xs font-semibold inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0"
        >
          <span>تخطي</span>
          <ArrowLeft className="w-3.5 h-3.5" />
        </button>
      </div>

      {/* Bottom FiveM Loading Bar HUD */}
      <div className="absolute bottom-0 inset-x-0 p-5 sm:p-10 z-10">
        <div className="max-w-5xl mx-auto">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2 mb-3">
            <div>
              <p className="font-display font-bold text-lg sm:text-2xl text-white drop-shadow">
                البرنامج العسكري لقطاع{' '}
                <span className="text-[#EF4444]">L</span>
                <span className="text-white">D</span>
              </p>
              <p className="text-xs sm:text-sm text-white/80 mt-0.5 transition-opacity">
                {LOADING_MESSAGES[messageIndex]}
              </p>
            </div>

            <div className="flex items-baseline gap-3 font-mono tabular-nums shrink-0">
              <span className="text-xs text-white/65">
                {secondsLeft > 0 ? `الدخول خلال ${secondsLeft} ث` : 'جاهز'}
              </span>
              <span className="text-2xl sm:text-3xl font-bold text-white leading-none">
                {progress}%
              </span>
            </div>
          </div>

          {/* Red & White Loading Progress Bar */}
          <div className="w-full h-2 sm:h-2.5 rounded-full bg-white/15 overflow-hidden backdrop-blur-sm border border-white/10">
            <div
              className="h-full bg-gradient-to-l from-white via-[#EF4444] to-[#B91C1C] transition-[width] duration-75 ease-linear shadow-[0_0_18px_rgba(220,38,38,0.9)]"
              style={{ width: `${progress}%` }}
            />
          </div>
        </div>
      </div>
    </div>
  );
}
