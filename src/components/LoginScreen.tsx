import { useState, type FormEvent } from 'react';
import { AlertCircle, ChevronDown, ChevronUp, KeyRound, LogIn, ShieldCheck, User } from 'lucide-react';
import { BadgeEmblem } from './BadgeEmblem';
import { PWAInstallButton } from './PWAInstallButton';
import { apiFetch, ApiError, setAuthToken } from '../lib/api';
import type { AuthSession } from '../types/lspd';

interface LoginScreenProps {
  departmentName: string;
  officialSubtitle: string;
  compact?: boolean;
  onSuccess: (session: AuthSession) => void;
}

const SAMPLE_ACCOUNTS = [
  { name: 'ايمن الحربي', code: 'LD-101', rank: 'رئيس قطاع LSPD (كامل الصلاحيات)' },
];

export function LoginScreen({ departmentName, officialSubtitle, compact = false, onSuccess }: LoginScreenProps) {
  const [name, setName] = useState('');
  const [code, setCode] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [showHint, setShowHint] = useState(false);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    if (!name.trim() || !code.trim()) {
      setError('يرجى إدخال الاسم العسكري والكود العسكري للمتابعة.');
      return;
    }

    setLoading(true);
    try {
      const data = await apiFetch<{ token: string; session: AuthSession }>('/api/auth/login', {
        method: 'POST',
        body: JSON.stringify({ name: name.trim(), code: code.trim() }),
      });
      setAuthToken(data.token);
      onSuccess(data.session);
    } catch (err) {
      if (err instanceof ApiError) {
        setError(err.message);
      } else {
        setError('تعذر الاتصال بالخادم، يرجى المحاولة مرة أخرى.');
      }
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className={`relative min-h-full w-full flex flex-col bg-[#050505] overflow-hidden ${compact ? '' : 'lg:flex-row'}`}>
      {/* Cinematic night skyline backdrop tinted black & crimson */}
      <div className="absolute inset-0 pointer-events-none">
        <img
          src="/src/assets/images/los_santos_night_bg_1798404093747.jpg"
          alt="سماء مدينة لوس سانتوس ليلاً"
          referrerPolicy="no-referrer"
          className="w-full h-full object-cover opacity-32 grayscale-[55%] contrast-115"
        />
        <div className="absolute inset-0 bg-gradient-to-l from-[#050505] via-[#050505]/88 to-[#160609]/76" />
        <div className="absolute inset-0 bg-gradient-to-t from-[#050505] via-transparent to-[#050505]/70" />
      </div>

      {/* Right column: Official Identity */}
      <div className="relative z-10 flex-1 flex flex-col justify-between p-8 sm:p-12 lg:p-16">
        <div className="flex items-center gap-4">
          <BadgeEmblem size="md" className="border border-[#26262B] bg-[#080809]" />
          <div>
            <p className="font-display font-bold text-xl tracking-wide text-white">{departmentName}</p>
            <p className="text-xs text-[#A1A1AA] font-mono tracking-wider">{officialSubtitle}</p>
          </div>
        </div>

        <div className="my-10 lg:my-0 max-w-xl">
          <p className="text-sm font-medium text-[#F87171] mb-3">
            قطاع شرطة لوس سانتوس · البوابة العسكرية الموحدة
          </p>
          <h1 className="font-display font-extrabold text-3xl sm:text-5xl text-white leading-tight text-balance">
            النظام العسكري لإدارة العمليات والبلاغات الميدانية
          </h1>
          <p className="mt-5 text-[#E4E4E7] text-base leading-relaxed max-w-lg">
            منصة عمليات موحدة لمتابعة حضور العساكر، إدارة التوظيف والترقيات وفق التسلسل العسكري،
            وتنسيق بلاغات الاستغاثة والسرقة وإطلاق النار مباشرة على خريطة GTA V الأصلية.
          </p>

          <div className="mt-8 pt-6 border-t border-[#26262B]/80 flex flex-wrap items-center gap-x-8 gap-y-3 text-sm text-[#A1A1AA]">
            <span className="flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 text-[#F87171]" />
              حماية صلاحيات من جهة الخادم
            </span>
            <span aria-hidden="true" className="text-[#3F3F46]">·</span>
            <span>مزامنة فورية لجميع الوحدات</span>
            <span aria-hidden="true" className="text-[#3F3F46]">·</span>
            <span>خريطة GTA V الكاملة</span>
          </div>
        </div>

        <div className="text-xs text-[#71717A]">
          Los Santos Police Department · قطاع العمليات الداخلية
        </div>
      </div>

      {/* Left column: Login Card */}
      <div className={`relative z-10 w-full flex items-center justify-center p-6 sm:p-8 bg-[#09090B]/92 backdrop-blur-md border-t border-[#DC2626]/30 shadow-[-16px_0_48px_rgba(0,0,0,0.75)] ${compact ? '' : 'lg:w-[430px] lg:border-t-0 lg:border-r lg:p-10'}`}>
        <div className="w-full max-w-sm animate-fade-in">
          <div className={`flex justify-center mb-6 ${compact ? '' : 'lg:hidden'}`}>
            <BadgeEmblem size="lg" className="border border-[#26262B] bg-[#080809]" />
          </div>

          <div className="mb-8">
            <h2 className="font-display font-bold text-2xl text-white">تسجيل دخول العسكري</h2>
            <p className="mt-1.5 text-sm text-[#A1A1AA]">
              أدخل الاسم العسكري والكود المعتمد للدخول إلى غرفة العمليات.
            </p>
          </div>

          {error && (
            <div
              role="alert"
              className="mb-5 p-3.5 rounded-lg bg-red-950/50 border border-red-500/40 text-red-200 text-sm flex items-start gap-2.5"
            >
              <AlertCircle className="w-4 h-4 mt-0.5 shrink-0 text-red-400" />
              <span>{error}</span>
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-5">
            <div>
              <label htmlFor="military-name" className="block text-sm font-medium text-[#E4E4E7] mb-2">
                الاسم العسكري
              </label>
              <div className="relative">
                <User className="w-4 h-4 text-[#71717A] absolute right-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  id="military-name"
                  type="text"
                  autoComplete="username"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="مثال: ايمن الحربي"
                  className="w-full h-11 pr-10 pl-4 rounded-lg bg-[#0E0E12] border border-[#2E2427] text-white placeholder-[#52525B] text-sm focus:outline-none focus:border-[#DC2626] focus:ring-2 focus:ring-[#DC2626]/25 transition-colors"
                />
              </div>
            </div>

            <div>
              <label htmlFor="military-code" className="block text-sm font-medium text-[#E4E4E7] mb-2">
                الكود العسكري
              </label>
              <div className="relative">
                <KeyRound className="w-4 h-4 text-[#71717A] absolute right-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  id="military-code"
                  type="password"
                  autoComplete="current-password"
                  dir="ltr"
                  value={code}
                  onChange={(e) => setCode(e.target.value)}
                  placeholder="LD-101"
                  className="w-full h-11 pr-10 pl-4 rounded-lg bg-[#0E0E12] border border-[#2E2427] text-white placeholder-[#52525B] text-sm font-mono tracking-wider text-right focus:outline-none focus:border-[#DC2626] focus:ring-2 focus:ring-[#DC2626]/25 transition-colors"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={loading}
              className="w-full h-11 px-5 rounded-lg bg-[#DC2626] hover:bg-[#B91C1C] disabled:bg-[#7F1D1D] disabled:cursor-not-allowed text-white font-semibold text-sm flex items-center justify-center gap-2 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F87171]"
            >
              <LogIn className="w-4 h-4" />
              <span>{loading ? 'جاري التحقق من البيانات...' : 'تسجيل الدخول'}</span>
            </button>
          </form>

          {/* Expandable quick-test reference */}
          <div className="mt-8 pt-6 border-t border-[#26262B]">
            <button
              type="button"
              onClick={() => setShowHint((v) => !v)}
              className="w-full flex items-center justify-between text-xs text-[#A1A1AA] hover:text-white transition-colors py-1"
            >
              <span>بيانات الحساب الرئيسي</span>
              {showHint ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
            </button>

            {showHint && (
              <div className="mt-3 space-y-2 animate-fade-in">
                {SAMPLE_ACCOUNTS.map((acc) => (
                  <button
                    key={acc.code}
                    type="button"
                    onClick={() => {
                      setName(acc.name);
                      setCode(acc.code);
                      setError(null);
                    }}
                    className="w-full text-right p-2.5 rounded-lg bg-[#0E0E12] hover:bg-[#1A1113] border border-[#26262B] hover:border-[#DC2626]/50 transition-colors flex items-center justify-between gap-3"
                  >
                    <div className="min-w-0">
                      <p className="text-xs font-semibold text-white truncate">{acc.name}</p>
                      <p className="text-[11px] text-[#A1A1AA] truncate">{acc.rank}</p>
                    </div>
                    <span className="font-mono text-xs text-[#F87171] shrink-0 tabular-nums">{acc.code}</span>
                  </button>
                ))}
              </div>
            )}
          </div>

          <div className="mt-5">
            <PWAInstallButton />
          </div>
        </div>
      </div>
    </div>
  );
}
