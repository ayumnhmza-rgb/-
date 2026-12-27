import { useState } from 'react';
import { Shield } from 'lucide-react';

interface BadgeEmblemProps {
  size?: 'sm' | 'md' | 'lg' | 'xl';
  className?: string;
}

const SIZE_CLASSES = {
  sm: 'w-9 h-9',
  md: 'w-14 h-14',
  lg: 'w-24 h-24',
  xl: 'w-36 h-36 sm:w-44 sm:h-44',
};

const EMBLEM_SRC = '/assets/aistudio/Screenshot_________________Discord_79fbb8d2.jpg';

export function BadgeEmblem({ size = 'md', className = '' }: BadgeEmblemProps) {
  const [failed, setFailed] = useState(false);

  if (failed) {
    return (
      <div
        className={`${SIZE_CLASSES[size]} rounded-xl bg-gradient-to-b from-[#1A0D10] to-[#0e0e12] border border-[#c8a84e]/50 flex items-center justify-center shrink-0 ${className}`}
        aria-label="شعار LSPD-LD"
      >
        <Shield className="w-1/2 h-1/2 text-[#f87171]" />
      </div>
    );
  }

  return (
    <img
      src={EMBLEM_SRC}
      alt="شعار قطاع شرطة لوس سانتوس LSPD-LD"
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={`${SIZE_CLASSES[size]} object-cover bg-[#222327] rounded-xl shrink-0 select-none ${className}`}
    />
  );
}
