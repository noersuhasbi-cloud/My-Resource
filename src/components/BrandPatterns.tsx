import React, { useId } from 'react';

/**
 * GroceMart ERP — "Botanical Precision" Signature SVG Design System
 * Pure inline SVG motifs (zero external image requests, zero layout shift, print:hidden).
 * Adapts seamlessly between Light Mode ("Botanical Porcelain & Deep Forest")
 * and Dark Mode ("Nocturnal Pine & Luminous Emerald").
 */

interface GroceBrandEmblemProps {
  size?: 'xs' | 'sm' | 'md' | 'lg';
  className?: string;
}

const EMBLEM_SIZE_CLASS: Record<NonNullable<GroceBrandEmblemProps['size']>, string> = {
  xs: 'w-7 h-7 rounded-lg',
  sm: 'w-8 h-8 rounded-lg',
  md: 'w-9 h-9 rounded-xl',
  lg: 'w-11 h-11 rounded-xl',
};

/**
 * 1. <GroceBrandEmblem />
 * Iconic 3-pillar layered folded emerald ribbon / fresh leaf mark inside a sleek rounded emblem container.
 */
export const GroceBrandEmblem: React.FC<GroceBrandEmblemProps> = ({
  size = 'md',
  className = '',
}) => {
  const uid = useId().replace(/:/g, '');
  const bgGrad = `gm-emb-bg-${uid}`;
  const ribbonBack = `gm-emb-back-${uid}`;
  const ribbonMid = `gm-emb-mid-${uid}`;
  const ribbonFront = `gm-emb-front-${uid}`;

  return (
    <div
      data-testid="groce-brand-emblem"
      aria-hidden="true"
      className={`relative inline-flex items-center justify-center shrink-0 overflow-hidden select-none shadow-[0_4px_14px_-2px_rgba(10,77,60,0.34)] dark:shadow-[0_4px_16px_-2px_rgba(16,185,129,0.28)] ring-1 ring-inset ring-white/20 dark:ring-emerald-300/25 ${EMBLEM_SIZE_CLASS[size]} ${className}`}
    >
      <svg
        viewBox="0 0 48 48"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        className="w-full h-full block"
        aria-hidden="true"
      >
        <defs>
          <linearGradient id={bgGrad} x1="4" y1="2" x2="44" y2="46" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#083B2E" />
            <stop offset="52%" stopColor="#0A4D3C" />
            <stop offset="100%" stopColor="#0F6B54" />
          </linearGradient>
          <linearGradient id={ribbonBack} x1="10" y1="10" x2="26" y2="39" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#149673" />
            <stop offset="100%" stopColor="#0C5D48" />
          </linearGradient>
          <linearGradient id={ribbonMid} x1="18" y1="8" x2="36" y2="38" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#34D399" />
            <stop offset="55%" stopColor="#10B981" />
            <stop offset="100%" stopColor="#0D9488" />
          </linearGradient>
          <linearGradient id={ribbonFront} x1="25" y1="12" x2="39" y2="36" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#D1FAE5" />
            <stop offset="45%" stopColor="#6EE7B7" />
            <stop offset="100%" stopColor="#10B981" />
          </linearGradient>
        </defs>

        {/* Deep Forest Base Container */}
        <rect width="48" height="48" rx="11" fill={`url(#${bgGrad})`} />

        {/* Subtle luminous botanical radial sheen */}
        <circle cx="38" cy="10" r="14" fill="#34D399" fillOpacity="0.14" />

        {/* Pillar 1 (Left Folded Deep-Jade Ribbon) */}
        <path
          d="M11 33.5V19.5C11 14.2 15.2 10.5 20.4 10.5H22.2C18.8 13.1 17.2 16.5 17.2 21.1V33.5C17.2 35.6 15.5 37.2 13.4 37.2H11.8C11.35 37.2 11 36.85 11 36.4V33.5Z"
          fill={`url(#${ribbonBack})`}
          fillOpacity="0.94"
        />

        {/* Pillar 2 (Center Sweeping Leaf-Ribbon Fold) */}
        <path
          d="M19.2 34.4V20.6C19.2 13.9 24.4 9.5 31.1 9.5H32.6C28.4 12.6 26.2 16.6 26.2 21.9V32.4C26.2 35.5 23.7 38 20.6 38H19.8C19.47 38 19.2 37.73 19.2 37.4V34.4Z"
          fill={`url(#${ribbonMid})`}
        />

        {/* Pillar 3 (Front Luminous Mint-Emerald Leaf Crest) */}
        <path
          d="M27.6 31.8V22.4C27.6 16.7 31.8 12.6 37.3 12.6H38.2C38.64 12.6 39 12.96 39 13.4V21.8C39 29.4 33.6 35.5 26.2 36.8C27.1 35.4 27.6 33.7 27.6 31.8Z"
          fill={`url(#${ribbonFront})`}
          fillOpacity="0.96"
        />

        {/* Crisp Precision Specular Fold Line */}
        <path
          d="M27.9 22.8C27.9 17.8 31.4 14 36.2 13.2"
          stroke="#ECFDF5"
          strokeOpacity="0.55"
          strokeWidth="1.2"
          strokeLinecap="round"
        />
      </svg>
    </div>
  );
};

interface FluidSilkWavePatternProps {
  variant?: 'hero' | 'workspace' | 'pos';
  className?: string;
}

/**
 * 2. <FluidSilkWavePattern />
 * Translucent mint-emerald organic Bezier silk ribbons for Login hero, Workspace canvas edges, and POS Shift margins.
 */
export const FluidSilkWavePattern: React.FC<FluidSilkWavePatternProps> = ({
  variant = 'workspace',
  className = '',
}) => {
  const uid = useId().replace(/:/g, '');
  const g1 = `gm-silk-1-${uid}`;
  const g2 = `gm-silk-2-${uid}`;
  const g3 = `gm-silk-3-${uid}`;

  const opacityClasses =
    variant === 'hero'
      ? 'opacity-[0.20] dark:opacity-[0.24]'
      : variant === 'pos'
      ? 'opacity-[0.12] dark:opacity-[0.15]'
      : 'opacity-[0.06] dark:opacity-[0.075]';

  return (
    <div
      data-brand-pattern="fluid-silk-wave"
      aria-hidden="true"
      className={`pointer-events-none select-none print:hidden overflow-hidden ${opacityClasses} ${className}`}
    >
      <svg
        viewBox="0 0 1440 760"
        fill="none"
        preserveAspectRatio="xMidYMid slice"
        xmlns="http://www.w3.org/2000/svg"
        className="w-full h-full block"
        aria-hidden="true"
      >
        <defs>
          <linearGradient id={g1} x1="0" y1="680" x2="1440" y2="80" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#0A4D3C" stopOpacity="0.65" />
            <stop offset="45%" stopColor="#10B981" stopOpacity="0.45" />
            <stop offset="100%" stopColor="#6EE7B7" stopOpacity="0.18" />
          </linearGradient>
          <linearGradient id={g2} x1="80" y1="760" x2="1380" y2="0" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#0D9488" stopOpacity="0.52" />
            <stop offset="50%" stopColor="#34D399" stopOpacity="0.38" />
            <stop offset="100%" stopColor="#A7F3D0" stopOpacity="0.12" />
          </linearGradient>
          <linearGradient id={g3} x1="0" y1="540" x2="1440" y2="220" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#10B981" stopOpacity="0.18" />
            <stop offset="55%" stopColor="#0F766E" stopOpacity="0.48" />
            <stop offset="100%" stopColor="#0A4D3C" stopOpacity="0.24" />
          </linearGradient>
        </defs>

        {/* Primary Flowing Translucent Silk Ribbon */}
        <path
          d="M-120 690 C 160 540, 390 610, 690 420 C 980 235, 1180 270, 1560 40 L 1560 195 C 1220 390, 990 365, 710 535 C 420 710, 170 670, -120 800 Z"
          fill={`url(#${g1})`}
        />

        {/* Secondary Overlapping Organic Silk Ribbon */}
        <path
          d="M-140 595 C 210 475, 450 560, 770 355 C 1075 160, 1265 185, 1560 -25 L 1560 72 C 1255 255, 1065 250, 765 440 C 455 635, 200 570, -140 685 Z"
          fill={`url(#${g2})`}
        />

        {/* Delicate Counter-Weave Highlight Ribbon */}
        <path
          d="M-80 760 C 260 640, 560 515, 860 390 C 1135 275, 1320 290, 1540 160"
          stroke={`url(#${g3})`}
          strokeWidth="36"
          strokeLinecap="round"
        />

        {/* Whisper-Fine Botanical Filigree Stroke */}
        <path
          d="M-60 635 C 240 500, 485 570, 790 380 C 1080 200, 1270 215, 1540 20"
          stroke="#34D399"
          strokeOpacity="0.42"
          strokeWidth="1.5"
        />
      </svg>
    </div>
  );
};

interface ModularEcosystemPatternProps {
  variant?: 'corner-cluster' | 'kpi-micro' | 'header-watermark';
  withAmberAccent?: boolean;
  className?: string;
}

/**
 * 3. <ModularEcosystemPattern />
 * Swiss/Bauhaus mathematical quarter-circle, concentric ring & node grid symbolizing outlets, FEFO lots & racks.
 */
export const ModularEcosystemPattern: React.FC<ModularEcosystemPatternProps> = ({
  variant = 'kpi-micro',
  withAmberAccent = false,
  className = '',
}) => {
  if (variant === 'kpi-micro') {
    return (
      <div
        data-brand-pattern="modular-ecosystem-kpi"
        aria-hidden="true"
        className={`pointer-events-none select-none print:hidden opacity-[0.08] dark:opacity-[0.11] ${className}`}
      >
        <svg
          viewBox="0 0 120 120"
          fill="none"
          xmlns="http://www.w3.org/2000/svg"
          className="w-full h-full block"
          aria-hidden="true"
        >
          {/* Quarter-Circle Architectural Tile */}
          <path d="M120 0H60C60 33.1371 86.8629 60 120 60V0Z" fill="#0A4D3C" className="dark:fill-emerald-400" />
          {/* Concentric Precision Rings */}
          <circle cx="120" cy="0" r="82" stroke="#0D9488" className="dark:stroke-emerald-400" strokeWidth="1.5" strokeDasharray="3 4" />
          <circle cx="120" cy="0" r="46" stroke="#10B981" className="dark:stroke-emerald-300" strokeWidth="1.5" />
          {/* Secondary Semi-Circle & Node Dot */}
          <path d="M24 0A24 24 0 0 0 72 0H24Z" fill="#10B981" fillOpacity="0.45" className="dark:fill-teal-400" />
          <circle cx="38" cy="48" r="5" fill="#0D9488" fillOpacity="0.65" className="dark:fill-emerald-300" />
          <circle cx="86" cy="84" r="3.5" fill="#0A4D3C" fillOpacity="0.55" className="dark:fill-emerald-400" />
          <path d="M60 60H120V120C86.8629 120 60 93.1371 60 60Z" stroke="#0A4D3C" strokeOpacity="0.45" className="dark:stroke-emerald-400/60" strokeWidth="1.2" />
        </svg>
      </div>
    );
  }

  if (variant === 'header-watermark') {
    return (
      <div
        data-brand-pattern="modular-ecosystem-header"
        aria-hidden="true"
        className={`pointer-events-none select-none print:hidden opacity-[0.07] dark:opacity-[0.10] ${className}`}
      >
        <svg
          viewBox="0 0 180 96"
          fill="none"
          xmlns="http://www.w3.org/2000/svg"
          className="w-full h-full block"
          aria-hidden="true"
        >
          <path d="M180 0H124C124 30.9279 149.072 56 180 56V0Z" fill="#0A4D3C" className="dark:fill-emerald-400" />
          <circle cx="124" cy="56" r="24" stroke="#10B981" strokeWidth="1.5" />
          <circle cx="124" cy="56" r="10" fill="#0D9488" fillOpacity="0.55" />
          <path d="M68 0A28 28 0 0 0 124 0H68Z" fill="#10B981" fillOpacity="0.38" />
          <circle cx="52" cy="42" r="4" fill="#0A4D3C" className="dark:fill-emerald-300" />
          <circle cx="82" cy="70" r="3" fill="#0D9488" className="dark:fill-teal-300" />
        </svg>
      </div>
    );
  }

  // Default: 'corner-cluster' (Login Hero showcase corners)
  return (
    <div
      data-brand-pattern="modular-ecosystem-cluster"
      aria-hidden="true"
      className={`pointer-events-none select-none print:hidden opacity-[0.15] dark:opacity-[0.18] ${className}`}
    >
      <svg
        viewBox="0 0 280 280"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        className="w-full h-full block"
        aria-hidden="true"
      >
        {/* Row 1 */}
        <path d="M0 0H70C70 38.6599 38.6599 70 0 70V0Z" fill="#0A4D3C" className="dark:fill-emerald-500" />
        <circle cx="105" cy="35" r="30" stroke="#0D9488" className="dark:stroke-emerald-400" strokeWidth="1.75" />
        <circle cx="105" cy="35" r="14" fill="#10B981" fillOpacity="0.45" />
        <path d="M140 70A70 70 0 0 1 210 0V70H140Z" fill="#10B981" fillOpacity="0.28" />
        <circle cx="245" cy="35" r="6" fill={withAmberAccent ? '#F59E0B' : '#0D9488'} fillOpacity={withAmberAccent ? '0.85' : '0.55'} />

        {/* Row 2 */}
        <circle cx="35" cy="105" r="24" stroke="#0A4D3C" strokeOpacity="0.5" className="dark:stroke-emerald-400/60" strokeWidth="1.5" strokeDasharray="3 4" />
        <path d="M70 70H140V140C101.34 140 70 108.66 70 70Z" fill="#0D9488" fillOpacity="0.34" />
        <rect x="154" y="84" width="42" height="42" rx="10" stroke="#10B981" strokeWidth="1.5" strokeOpacity="0.65" />
        <circle cx="175" cy="105" r="6" fill="#0A4D3C" className="dark:fill-emerald-300" />

        {/* Row 3 */}
        <path d="M0 140A70 70 0 0 1 70 210H0V140Z" fill="#10B981" fillOpacity="0.38" />
        <circle cx="105" cy="175" r="32" stroke="#0A4D3C" strokeOpacity="0.4" className="dark:stroke-teal-400/60" strokeWidth="1.5" />
        <circle cx="105" cy="175" r="18" stroke="#10B981" strokeWidth="1.5" />
        <circle cx="105" cy="175" r="5" fill={withAmberAccent ? '#F59E0B' : '#0A4D3C'} fillOpacity={withAmberAccent ? '0.85' : '0.65'} />

        {/* Row 4 */}
        <path d="M0 210H70C70 248.66 38.6599 280 0 280V210Z" fill="#0A4D3C" fillOpacity="0.55" className="dark:fill-emerald-400/70" />
        <path d="M70 280A35 35 0 0 1 140 280H70Z" fill="#0D9488" fillOpacity="0.4" />
        <circle cx="175" cy="245" r="4.5" fill="#10B981" fillOpacity="0.65" />
      </svg>
    </div>
  );
};

interface BauhausMosaicAccentProps {
  variant?: 'sidebar' | 'margin';
  className?: string;
}

/**
 * 4. <BauhausMosaicAccent />
 * Minimalist vertical geometric collage (clean triangles, half-circles, arcs, squares)
 * tailored for vertical empty zones (Sidebar bottom watermark & POS Open Shift margins).
 */
export const BauhausMosaicAccent: React.FC<BauhausMosaicAccentProps> = ({
  variant = 'sidebar',
  className = '',
}) => {
  const toneClass =
    variant === 'sidebar'
      ? 'opacity-[0.06] dark:opacity-[0.085]'
      : 'opacity-[0.085] dark:opacity-[0.11]';

  return (
    <div
      data-brand-pattern="bauhaus-mosaic-accent"
      aria-hidden="true"
      className={`pointer-events-none select-none print:hidden [mask-image:linear-gradient(to_bottom,transparent_0%,rgba(0,0,0,0.85)_38%,black_100%)] ${toneClass} ${className}`}
    >
      <svg
        viewBox="0 0 220 260"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        className="w-full h-full block"
        aria-hidden="true"
      >
        {/* Top Sparse Geometric Nodes */}
        <circle cx="42" cy="34" r="14" stroke="#0A4D3C" className="dark:stroke-emerald-400" strokeWidth="1.5" />
        <path d="M126 18L164 56H126V18Z" fill="#0D9488" fillOpacity="0.65" className="dark:fill-teal-400" />
        <circle cx="186" cy="40" r="4.5" fill="#10B981" />

        {/* Mid Minimalist Half-Circle & Square Balance */}
        <path d="M18 96A34 34 0 0 1 86 96H18Z" fill="#0A4D3C" className="dark:fill-emerald-400" />
        <rect x="104" y="76" width="38" height="38" rx="6" stroke="#10B981" strokeWidth="1.5" />
        <path d="M158 76H202V120C177.7 120 158 100.3 158 76Z" fill="#10B981" fillOpacity="0.45" />

        {/* Lower Architectural Arcs & Triangles */}
        <path d="M22 142H78L22 198V142Z" fill="#0D9488" fillOpacity="0.55" className="dark:fill-teal-400" />
        <circle cx="118" cy="170" r="26" stroke="#0A4D3C" className="dark:stroke-emerald-300" strokeWidth="1.5" strokeDasharray="4 4" />
        <circle cx="118" cy="170" r="10" fill="#10B981" fillOpacity="0.7" />
        <path d="M164 146A28 28 0 0 0 164 202V146Z" fill="#0A4D3C" fillOpacity="0.75" className="dark:fill-emerald-500" />

        {/* Grounding Bottom Row */}
        <rect x="18" y="214" width="32" height="32" rx="6" fill="#0A4D3C" fillOpacity="0.6" className="dark:fill-emerald-400" />
        <path d="M68 246A32 32 0 0 1 132 246H68Z" fill="#10B981" fillOpacity="0.55" />
        <path d="M152 246L194 204V246H152Z" fill="#0D9488" fillOpacity="0.7" className="dark:fill-teal-400" />
      </svg>
    </div>
  );
};
