import React from 'react';
import { cn } from './primitives';

export const CATATAJAR_LOGO_SRC = '/assets/aistudio/Blue_Graduation_Cap_and_Open_Book_Icon-removebg_ffd9c81e.png';

type BrandLogoSize = 'xs' | 'sm' | 'md' | 'lg' | 'hero';
type BrandLogoTone = 'default' | 'onDark';

interface BrandLogoProps {
  size?: BrandLogoSize;
  tone?: BrandLogoTone;
  className?: string;
  alt?: string;
}

const SIZE_MAP: Record<BrandLogoSize, string> = {
  xs: 'h-8 w-8',
  sm: 'h-10 w-10',
  md: 'h-12 w-12',
  lg: 'h-16 w-16',
  hero: 'h-36 w-36 sm:h-44 sm:w-44',
};

const ON_DARK_FILTER =
  '[filter:drop-shadow(0_0_1px_rgba(235,242,251,0.95))_drop-shadow(0_0_1px_rgba(235,242,251,0.95))_drop-shadow(0_0_6px_rgba(96,165,250,0.45))]';

export const BrandLogo: React.FC<BrandLogoProps> = ({
  size = 'md',
  tone = 'default',
  className,
  alt = 'Logo CatatAjar',
}) => {
  return (
    <span
      className={cn(
        'relative inline-flex items-center justify-center shrink-0 select-none',
        SIZE_MAP[size],
        className,
      )}
    >
      <img
        src={CATATAJAR_LOGO_SRC}
        alt={alt}
        draggable={false}
        className={cn(
          'pointer-events-none h-full w-full object-contain select-none scale-[1.35] translate-y-[3%]',
          tone === 'onDark' && ON_DARK_FILTER,
        )}
      />
    </span>
  );
};
