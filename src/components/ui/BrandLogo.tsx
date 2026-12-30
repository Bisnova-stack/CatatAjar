import React from 'react';
import { cn } from './primitives';

export const CATATAJAR_LOGO_SRC = '/assets/aistudio/Blue_Graduation_Cap_and_Open_Book_Icon_b42eed84.png';

type BrandLogoSize = 'xs' | 'sm' | 'md' | 'lg' | 'hero';
type BrandLogoVariant = 'badge' | 'bare';

interface BrandLogoProps {
  size?: BrandLogoSize;
  variant?: BrandLogoVariant;
  className?: string;
  alt?: string;
}

const BADGE_SIZE_MAP: Record<BrandLogoSize, string> = {
  xs: 'h-6 w-6 rounded-md p-[2px]',
  sm: 'h-7 w-7 rounded-lg p-[2.5px]',
  md: 'h-8 w-8 rounded-lg p-[3px]',
  lg: 'h-12 w-12 rounded-2xl p-1.5',
  hero: 'h-24 w-24 sm:h-28 sm:w-28 rounded-[26px] p-3',
};

const BARE_SIZE_MAP: Record<BrandLogoSize, string> = {
  xs: 'h-5 w-5',
  sm: 'h-6 w-6',
  md: 'h-8 w-8',
  lg: 'h-12 w-12',
  hero: 'h-24 w-24 sm:h-28 sm:w-28',
};

export const BrandLogo: React.FC<BrandLogoProps> = ({
  size = 'md',
  variant = 'badge',
  className,
  alt = 'Logo CatatAjar',
}) => {
  if (variant === 'bare') {
    return (
      <img
        src={CATATAJAR_LOGO_SRC}
        alt={alt}
        draggable={false}
        className={cn(
          'object-contain select-none mix-blend-multiply shrink-0',
          BARE_SIZE_MAP[size],
          className,
        )}
      />
    );
  }

  return (
    <span
      className={cn(
        'inline-flex items-center justify-center shrink-0 overflow-hidden border border-[#93B8EA]/80 bg-[#EBF2FB] shadow-xs',
        BADGE_SIZE_MAP[size],
        className,
      )}
    >
      <img
        src={CATATAJAR_LOGO_SRC}
        alt={alt}
        draggable={false}
        className="h-full w-full object-contain select-none mix-blend-multiply"
      />
    </span>
  );
};
