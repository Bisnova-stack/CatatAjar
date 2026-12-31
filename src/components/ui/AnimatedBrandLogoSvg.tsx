import React from 'react';

export type AnimatedLogoMode = 'static' | 'intro' | 'spinner';

interface AnimatedBrandLogoSvgProps {
  className?: string;
  ariaLabel?: string;
  /** Mode animasi: static (diam), intro (4 fase 3.5s), spinner (Fase 2 berulang) */
  mode?: AnimatedLogoMode;
  /** Default persis mengikuti warna resmi PNG (#00358a & #0172ef) */
  navyColor?: string;
  accentColor?: string;
}

/**
 * Vektor SVG presisi tinggi hasil trace langsung dari PNG resmi CatatAjar.
 * Warna & siluet identik dengan PNG asli:
 * - Biru tua: #00358a
 * - Biru cerah: #0172ef
 * Terbagi menjadi grup & path terpisah untuk animasi 4 fase (3.5 detik)
 * maupun mode spinner (looping Fase 2: pena mencatat).
 */
export const AnimatedBrandLogoSvg: React.FC<AnimatedBrandLogoSvgProps> = ({
  className,
  ariaLabel = 'Logo CatatAjar',
  mode = 'static',
  navyColor = '#00358a',
  accentColor = '#0172ef',
}) => {
  const modeClass =
    mode === 'intro' ? 'ca-logo-intro' : mode === 'spinner' ? 'ca-logo-spinner' : '';

  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 934 790"
      fill="none"
      role="img"
      aria-label={ariaLabel}
      className={['overflow-visible', modeClass, className].filter(Boolean).join(' ')}
    >
      <defs>
        <linearGradient id="caShimmerGrad" x1="0%" y1="0%" x2="100%" y2="0%">
          <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0" />
          <stop offset="50%" stopColor="#FFFFFF" stopOpacity="0.95" />
          <stop offset="100%" stopColor="#FFFFFF" stopOpacity="0" />
        </linearGradient>
      </defs>

      {/* Fase 1: Buku Terbuka (0.0s – 0.8s) */}
      <g id="book" data-part="book">
        <path
          id="book-cover"
          data-part="book-cover"
          fill={navyColor}
          fillRule="evenodd"
          d="M903.9 689.9 L899.7 696.7 L892.1 697.9 L841.9 682.1 L809.9 676.1 L771 672 L724 672 L683.1 676.1 L631.1 687.1 L582.3 704.3 L562.3 714.3 L543.3 726.3 L532.8 734.8 L514.2 755.2 L508.9 758.9 L426 759 L421.8 757.2 L400.2 733.8 L389.7 725.3 L360.7 708.3 L316.9 691.1 L262.9 678.1 L212 672 L163.1 672.1 L124.1 676.1 L92.1 682.1 L42 698 L33.8 696.2 L30 687 L57.3 604.3 L60.3 601.3 L67.1 599.1 L97.1 594.1 L148 589 L192.9 590.1 L246.9 596.1 L291.9 605.1 L316.9 612.1 L358.7 627.3 L381.7 638.3 L410.7 655.3 L444.2 681.8 L467 705.9 L490.8 680.8 L523.3 655.3 L567.3 631.3 L598.3 618.3 L638.1 606.1 L693.1 595.1 L743 590 L802 590 L846.9 595.1 L874.2 601.8 L878.7 608.3 L901.9 678.1 Z"
        />
        <path
          id="book-left-page"
          data-part="book-left-page"
          fill={accentColor}
          fillRule="evenodd"
          d="M399.7 616.7 L395.3 618.7 L353.7 596.3 L313.7 580.3 L266.9 567.1 L239.9 562.1 L203 558 L165 558 L140.1 561.1 L127.8 565.6 L128.3 563.3 L133.6 561.3 L122.1 562.1 L78.4 572.2 L132.8 432.8 L136.1 430.1 L150 428 L180.9 429.1 L206.9 432.1 L246.9 442.1 L286.7 457.3 L315.7 473.3 L346.2 496.8 L365.7 518.3 L380.7 542.3 L389.9 568.1 Z"
        />
        <path
          id="book-right-page"
          data-part="book-right-page"
          fill={accentColor}
          fillRule="evenodd"
          d="M853.6 572.2 L851.9 573.9 L847.1 573.9 L820.9 568.1 L781.9 564.1 L731 564 L689.1 568.1 L641.1 577.1 L579.3 596.3 L532.3 618.3 L499.3 639.3 L465.2 668.2 L462.4 668.6 L462.3 664.3 L475.3 639.3 L500.3 603.3 L518.8 582.8 L549.8 555.8 L587.3 530.3 L622.3 512.3 L652.3 500.3 L690.1 489.1 L721.1 483.1 L763 479 L800.9 480.1 L815.7 483.3 L819.7 489.3 Z"
        />
      </g>

      {/* Fase 3: Topi Toga & Penyatuan (1.8s – 2.5s) — berada di belakang pena */}
      <g id="cap" data-part="cap">
        <path
          id="cap-base"
          data-part="cap-base"
          fill={navyColor}
          fillRule="evenodd"
          d="M221.4 280.4 L224.7 280.3 L252.7 291.3 L434.3 365.7 L449.1 368.9 L472.6 369.4 L469.7 376.7 L403.2 479.2 L401.1 479.9 L396.3 477.7 L347.7 449.3 L298.7 426.3 L272.7 416.3 L220.8 400.2 L220 285 Z"
        />
        <path
          id="cap-top"
          data-part="cap-top"
          fill={navyColor}
          fillRule="evenodd"
          d="M840.7 198.7 L834.7 206.7 L822.4 212.4 L820.9 230.9 L797.1 230.9 L795.9 223.1 L794.1 222.1 L730 244 L728.1 242.9 L721.7 225.3 L712.2 211.8 L700.7 201.3 L683.7 191.3 L659 185 L638.1 185.1 L617.3 190.3 L598.3 200.3 L588.8 207.8 L578.8 218.8 L491.2 341.2 L473.9 347.9 L454 349 L434.3 343.7 L109.3 210.7 L103.3 207.7 L96.3 200.7 L94 190 L97.8 180.8 L103.3 175.3 L112.3 170.3 L447.3 33.3 L462.1 29.1 L475 29 L492.7 34.3 L828.7 175.3 L838.7 183.3 L841.9 190.1 Z"
        />
        <path
          id="cap-tassel"
          data-part="cap-tassel"
          fill={navyColor}
          fillRule="evenodd"
          d="M781.1 220.1 L821.9 221.1 L821.4 275.7 L829.7 280.3 L835.2 285.8 L841 299 L840.9 307.9 L836.7 318.7 L824.1 331 L841.9 377.1 L855.9 434.1 L855.9 438.9 L853.2 442.2 L841.9 446.9 L818 451 L801.1 450.9 L780.1 446.9 L780.1 367.1 L794.9 331 L780.3 316.7 L780.1 292.1 L783.8 285.8 L795.2 276.2 L797 272 L795.9 223.1 L794.1 222.1 L781 226.9 Z"
        />
      </g>

      {/* Fase 2: Pena Mencatat (0.8s – 1.8s) */}
      <g id="pen" data-part="pen">
        <path
          id="pen-cap-clip"
          data-part="pen-cap-clip"
          fill={navyColor}
          fillRule="evenodd"
          d="M657.9 211.1 L669.7 214.3 L683.7 222.3 L695.7 236.3 L701 253 L699.9 265.9 L696.1 275 L705.2 281.8 L714.7 292.3 L719.9 306.1 L719.9 316.9 L715.7 329.7 L641.7 437.7 L635.7 443.7 L627.2 445.6 L621.3 443.7 L618.3 440.7 L616.1 435.9 L616.3 429.3 L692.7 318.7 L693.9 310.1 L689.2 300.8 L682 296.1 L667.2 315.2 L664.3 316.7 L652.2 304.8 L633.7 290.3 L620.7 282.3 L583.1 265 L607.8 231.8 L619.3 220.3 L630.3 214.3 L641.1 211.1 Z"
        />
        <path
          id="pen-body"
          data-part="pen-body"
          fill={navyColor}
          fillRule="evenodd"
          d="M573.9 282.1 L588.7 287.3 L615.7 301.3 L638.2 317.8 L653.6 332.8 L577.3 445.3 L515 541.9 L503.2 528.8 L480.7 512.3 L455.9 502.1 L429.4 497.2 L456.3 451.3 L527.3 342.3 L565.3 288.3 L570.3 282.3 Z"
        />
        <path
          id="pen-nib"
          data-part="pen-nib"
          fill={navyColor}
          fillRule="evenodd"
          d="M444.9 518.1 L463.7 524.3 L474.7 530.3 L490.2 541.8 L501.9 555.9 L427.2 630.2 L418.1 631.9 L414.3 628.7 L413.4 625.2 L425.1 520.1 L426.3 516.4 L429.1 516.1 Z"
        />

        {/* Subtle white shimmer tepat di celah aksen putih badan pena saat menulis */}
        {mode !== 'static' ? (
          <g className="ca-pen-shimmer" aria-hidden="true">
            <path
              d="M578 273 Q618 292 661 325"
              stroke="url(#caShimmerGrad)"
              strokeWidth="12"
              strokeLinecap="round"
              pathLength="100"
            />
            <path
              d="M427 506 Q468 518 509 550"
              stroke="url(#caShimmerGrad)"
              strokeWidth="11"
              strokeLinecap="round"
              pathLength="100"
            />
          </g>
        ) : null}
      </g>

      {/* Subtle white shimmer tepat di tepi halaman buku saat ujung pena menyentuh */}
      {mode !== 'static' ? (
        <g className="ca-book-shimmer" aria-hidden="true">
          <path
            d="M84 574 Q240 538 395 616"
            stroke="url(#caShimmerGrad)"
            strokeWidth="11"
            strokeLinecap="round"
            pathLength="100"
          />
          <path
            d="M466 664 Q620 546 848 574"
            stroke="url(#caShimmerGrad)"
            strokeWidth="11"
            strokeLinecap="round"
            pathLength="100"
          />
        </g>
      ) : null}
    </svg>
  );
};
