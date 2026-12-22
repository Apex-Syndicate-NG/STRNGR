import { useState } from 'react';
import { STRNGR_LOGO_PATH } from '../lib/constants';

interface BrandLogoProps {
  size?: 'sm' | 'md' | 'lg' | 'xl';
  showWordmark?: boolean;
  className?: string;
}

const SIZE_MAP = {
  sm: 'h-8 w-8',
  md: 'h-10 w-10',
  lg: 'h-14 w-14',
  xl: 'h-20 w-20',
};

export function BrandLogo({ size = 'md', showWordmark = false, className = '' }: BrandLogoProps) {
  const [imgFailed, setImgFailed] = useState(false);

  return (
    <span className={`inline-flex items-center gap-2.5 shrink-0 ${className}`}>
      <span
        className={`relative inline-flex items-center justify-center overflow-hidden rounded-xl bg-[#080812] ${SIZE_MAP[size]}`}
      >
        {!imgFailed ? (
          <img
            src={STRNGR_LOGO_PATH}
            alt="STRNGR logo"
            referrerPolicy="no-referrer"
            onError={() => setImgFailed(true)}
            className="h-full w-full object-cover scale-[1.55] strngr-logo-mask select-none pointer-events-none"
          />
        ) : (
          <span className="font-display font-extrabold text-sm strngr-gradient-text">S</span>
        )}
      </span>
      {showWordmark && (
        <span className="font-display font-extrabold tracking-[0.06em] text-white text-lg whitespace-nowrap shrink-0">
          STRNGR
        </span>
      )}
    </span>
  );
}
