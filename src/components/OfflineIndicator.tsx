import { useEffect, useState } from 'react';
import { WifiOff } from 'lucide-react';

export function OfflineIndicator() {
  const [isOnline, setIsOnline] = useState(
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );

  useEffect(() => {
    const handleOnline = () => setIsOnline(true);
    const handleOffline = () => setIsOnline(false);

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  if (isOnline) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed bottom-4 right-4 z-[110] px-3.5 py-2 rounded-lg bg-[#1A0D10] border border-[#DC2626]/60 text-red-200 text-xs font-medium flex items-center gap-2 shadow-xl"
    >
      <WifiOff className="w-3.5 h-3.5 text-[#F87171]" />
      <span>لا يوجد اتصال بالإنترنت — يتم عرض النسخة المحفوظة مؤقتاً</span>
    </div>
  );
}
