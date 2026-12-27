import { useState } from 'react';
import { Download, PlusSquare, Share, Smartphone, X } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';

interface PWAInstallButtonProps {
  compact?: boolean;
}

export function PWAInstallButton({ compact = false }: PWAInstallButtonProps) {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showGuide, setShowGuide] = useState(false);

  // Already running as an installed Home Screen app
  if (isInstalled) return null;

  async function handleClick() {
    if (isInstallable) {
      await install();
      return;
    }
    setShowGuide(true);
  }

  return (
    <>
      <button
        type="button"
        onClick={() => void handleClick()}
        className={
          compact
            ? 'h-9 px-3 rounded-lg bg-[#181012] hover:bg-[#DC2626] border border-[#DC2626]/40 text-[#FAFAFA] text-xs font-semibold inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0'
            : 'w-full flex items-center justify-center gap-2 px-3.5 py-2.5 rounded-lg bg-[#181012] hover:bg-[#DC2626]/90 border border-[#DC2626]/35 text-xs font-semibold text-[#FAFAFA] transition-colors whitespace-nowrap'
        }
        title="تثبيت البرنامج على الآيفون أو الآيباد"
      >
        {isInstallable ? <Download className="w-3.5 h-3.5 shrink-0" /> : <Smartphone className="w-3.5 h-3.5 shrink-0" />}
        <span>{compact ? 'تثبيت التطبيق' : 'تثبيت على آيفون / آيباد'}</span>
      </button>

      {showGuide && (
        <div
          className="fixed inset-0 z-[120] flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm"
          onClick={() => setShowGuide(false)}
        >
          <div
            className="w-full max-w-sm rounded-2xl bg-[#0E0E12] border border-[#DC2626]/40 p-6 shadow-2xl animate-fade-in"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3 mb-4">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-lg bg-[#DC2626]/20 border border-[#DC2626]/40 flex items-center justify-center shrink-0">
                  <Smartphone className="w-4 h-4 text-[#F87171]" />
                </div>
                <div>
                  <h3 className="font-display font-bold text-base text-white">تثبيت LSPD-LD كتطبيق</h3>
                  <p className="text-[11px] text-[#A1A1AA]">على iPhone و iPad</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowGuide(false)}
                className="text-[#A1A1AA] hover:text-white p-1"
                aria-label="إغلاق"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-3 text-sm text-[#E4E4E7]">
              <div className="flex items-start gap-3 p-3 rounded-xl bg-[#09090B] border border-[#26262B]">
                <Share className="w-5 h-5 text-[#F87171] shrink-0 mt-0.5" />
                <div>
                  <p className="font-semibold text-white text-xs">1. افتح الرابط في متصفح Safari</p>
                  <p className="text-xs text-[#A1A1AA] mt-0.5">
                    {isIOS
                      ? 'اضغط على زر المشاركة أسفل الشاشة (أو أعلى الشاشة في الآيباد).'
                      : 'من الآيفون أو الآيباد افتح هذا الرابط عبر Safari ثم اضغط زر المشاركة.'}
                  </p>
                </div>
              </div>

              <div className="flex items-start gap-3 p-3 rounded-xl bg-[#09090B] border border-[#26262B]">
                <PlusSquare className="w-5 h-5 text-[#F87171] shrink-0 mt-0.5" />
                <div>
                  <p className="font-semibold text-white text-xs">2. إضافة إلى الشاشة الرئيسية</p>
                  <p className="text-xs text-[#A1A1AA] mt-0.5">
                    مرر للأسفل واختر <strong className="text-white">«إضافة إلى الشاشة الرئيسية»</strong> ثم اضغط <strong className="text-white">إضافة</strong>.
                  </p>
                </div>
              </div>
            </div>

            <p className="mt-4 text-[11px] text-[#A1A1AA] text-center">
              سيظهر التطبيق بأيقونة LSPD-LD الرسمية ويعمل بملء الشاشة بدون شريط المتصفح.
            </p>

            <button
              type="button"
              onClick={() => setShowGuide(false)}
              className="mt-4 w-full h-10 rounded-lg bg-[#DC2626] hover:bg-[#B91C1C] text-white text-sm font-semibold transition-colors"
            >
              تم، فهمت
            </button>
          </div>
        </div>
      )}
    </>
  );
}
