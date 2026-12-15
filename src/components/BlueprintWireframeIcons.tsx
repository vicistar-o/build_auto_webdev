import type { BlueprintIconKey, BlueprintPaletteId } from '../types';

export interface BlueprintThemeTokens {
  primary: string;
  primaryMid: string;
  primaryDark: string;
  primarySoft: string;
  accent: string;
  accentDark: string;
  accentSoft: string;
  green: string;
  greenDark: string;
  greenSoft: string;
  greenText: string;
  heroBg: string;
  heroSlash: string;
}

export const BLUEPRINT_PALETTES: Record<BlueprintPaletteId, BlueprintThemeTokens> = {
  navy_gold: {
    primary: '#10327a',
    primaryMid: '#164096',
    primaryDark: '#0c2661',
    primarySoft: '#e8eef9',
    accent: '#c69135',
    accentDark: '#a87620',
    accentSoft: '#fbf3e1',
    green: '#169557',
    greenDark: '#107d47',
    greenSoft: '#dcf5e7',
    greenText: '#0d5c35',
    heroBg: 'linear-gradient(125deg, #164096 0%, #0c2661 100%)',
    heroSlash: '#c69135',
  },
  orange_charcoal: {
    primary: '#ff5603',
    primaryMid: '#ff7024',
    primaryDark: '#df4500',
    primarySoft: '#fff0e8',
    accent: '#111827',
    accentDark: '#090d16',
    accentSoft: '#eef1f6',
    green: '#18a344',
    greenDark: '#128536',
    greenSoft: '#ddf6e5',
    greenText: '#0e6029',
    heroBg: 'linear-gradient(118deg, #ff6b1f 0%, #ff5603 58%, #111827 58.2%, #111827 100%)',
    heroSlash: '#ff5603',
  },
  forest_emerald: {
    primary: '#052617',
    primaryMid: '#0b3d26',
    primaryDark: '#031a10',
    primarySoft: '#e7f5ee',
    accent: '#0f766e',
    accentDark: '#115e59',
    accentSoft: '#e6f7f5',
    green: '#00a859',
    greenDark: '#008747',
    greenSoft: '#dff8ec',
    greenText: '#05512d',
    heroBg: 'linear-gradient(125deg, #0b3d26 0%, #052617 100%)',
    heroSlash: '#00c46a',
  },
  royal_amber: {
    primary: '#1d4ed8',
    primaryMid: '#2563eb',
    primaryDark: '#1e3a8a',
    primarySoft: '#e8f0fe',
    accent: '#d97706',
    accentDark: '#b45309',
    accentSoft: '#fef3c7',
    green: '#059669',
    greenDark: '#047857',
    greenSoft: '#d1fae5',
    greenText: '#065f46',
    heroBg: 'linear-gradient(125deg, #2563eb 0%, #1e3a8a 100%)',
    heroSlash: '#f59e0b',
  },
  crimson_slate: {
    primary: '#be123c',
    primaryMid: '#e11d48',
    primaryDark: '#9f1239',
    primarySoft: '#ffe9ef',
    accent: '#1e293b',
    accentDark: '#0f172a',
    accentSoft: '#edf2f7',
    green: '#16a34a',
    greenDark: '#15803d',
    greenSoft: '#dcfce7',
    greenText: '#166534',
    heroBg: 'linear-gradient(120deg, #e11d48 0%, #be123c 60%, #1e293b 60.2%, #0f172a 100%)',
    heroSlash: '#e11d48',
  },
};

/**
 * Custom geometric precision-drafting motion emblem (zero sparkle clichés).
 */
export function EngineeringMotionMark({ size = 44 }: { size?: number }) {
  return (
    <div
      className="brief-motion-emblem"
      style={{ width: size + 8, height: size + 8 }}
      aria-hidden="true"
    >
      <svg width={size} height={size} viewBox="0 0 44 44" fill="none">
        <circle cx="22" cy="22" r="18" stroke="#d1e7dd" strokeWidth="1.5" />
        <circle
          cx="22"
          cy="22"
          r="18"
          stroke="#052617"
          strokeWidth="1.75"
          strokeLinecap="round"
          strokeDasharray="16 14 6 14"
          className="brief-orbit-outer"
        />
        <circle
          cx="22"
          cy="22"
          r="11.5"
          stroke="#00c46a"
          strokeWidth="2.2"
          strokeLinecap="round"
          strokeDasharray="24 48"
          className="brief-orbit-inner"
        />
        <circle cx="22" cy="22" r="4" fill="#052617" className="brief-orbit-core" />
        <circle cx="22" cy="22" r="1.6" fill="#00e07a" />
      </svg>
    </div>
  );
}

/**
 * Geometric architectural brand mark built from the client's initials and palette.
 */
export function BlueprintBrandBadge({
  brandName,
  palette,
  size = 44,
}: {
  brandName: string;
  palette: BlueprintThemeTokens;
  size?: number;
}) {
  const monogram =
    brandName
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((w) => w[0]?.toUpperCase() || '')
      .join('') || 'AX';

  return (
    <div
      className="bpa-brand-emblem"
      style={{
        width: size,
        height: size,
        background: `linear-gradient(135deg, ${palette.primaryMid} 0%, ${palette.primaryDark} 100%)`,
        borderColor: palette.accent,
      }}
      aria-hidden="true"
    >
      <span className="bpa-brand-emblem-ring" style={{ borderColor: `${palette.accent}66` }} />
      <span className="bpa-brand-emblem-text">{monogram}</span>
    </div>
  );
}

/**
 * Architectural wireframe line-art SVG icon set matching CAD blueprint aesthetics.
 */
export function WireframeIcon({
  icon,
  size = 34,
  stroke = '#1e293b',
}: {
  icon: BlueprintIconKey;
  size?: number;
  stroke?: string;
}) {
  const common = {
    width: size,
    height: size,
    viewBox: '0 0 40 40',
    fill: 'none',
    stroke,
    strokeWidth: 1.75,
    strokeLinecap: 'round' as const,
    strokeLinejoin: 'round' as const,
  };

  switch (icon) {
    case 'phone':
      return (
        <svg {...common}>
          <rect x="12" y="5" width="16" height="30" rx="3.2" />
          <line x1="17" y1="8.5" x2="23" y2="8.5" />
          <circle cx="20" cy="31" r="1.2" fill={stroke} stroke="none" />
          <rect x="15" y="12" width="10" height="14" rx="1.2" strokeOpacity="0.45" />
        </svg>
      );
    case 'bag':
      return (
        <svg {...common}>
          <path d="M9 15h22l-2 19H11L9 15z" />
          <path d="M15 15v-3a5 5 0 0 1 10 0v3" />
          <line x1="15" y1="21" x2="25" y2="21" strokeOpacity="0.5" />
        </svg>
      );
    case 'tv':
      return (
        <svg {...common}>
          <rect x="5" y="9" width="30" height="19" rx="2.5" />
          <line x1="15" y1="32" x2="25" y2="32" />
          <line x1="20" y1="28" x2="20" y2="32" />
          <rect x="8.5" y="12.5" width="23" height="12" rx="1" strokeOpacity="0.4" />
        </svg>
      );
    case 'shoe':
      return (
        <svg {...common}>
          <path d="M7 25c0-4 2-7 5-9l4 4c3 1 6 1 9 0l2 3c4 1 6 3 6 5v2H7v-5z" />
          <line x1="7" y1="27" x2="33" y2="27" strokeOpacity="0.55" />
          <line x1="17" y1="19" x2="20" y2="17" />
        </svg>
      );
    case 'calc':
      return (
        <svg {...common}>
          <rect x="10" y="6" width="20" height="28" rx="3" />
          <rect x="13.5" y="9.5" width="13" height="6" rx="1" />
          <circle cx="15" cy="20" r="1.1" fill={stroke} stroke="none" />
          <circle cx="20" cy="20" r="1.1" fill={stroke} stroke="none" />
          <circle cx="25" cy="20" r="1.1" fill={stroke} stroke="none" />
          <circle cx="15" cy="25" r="1.1" fill={stroke} stroke="none" />
          <circle cx="20" cy="25" r="1.1" fill={stroke} stroke="none" />
          <circle cx="25" cy="25" r="1.1" fill={stroke} stroke="none" />
          <line x1="14" y1="30" x2="26" y2="30" />
        </svg>
      );
    case 'book':
      return (
        <svg {...common}>
          <path d="M8 9h10a3 3 0 0 1 3 3v20a2.5 2.5 0 0 0-2.5-2.5H8V9z" />
          <path d="M32 9H22a3 3 0 0 0-3 3v20a2.5 2.5 0 0 1 2.5-2.5H32V9z" />
          <line x1="12" y1="15" x2="16" y2="15" strokeOpacity="0.55" />
          <line x1="24" y1="15" x2="28" y2="15" strokeOpacity="0.55" />
        </svg>
      );
    case 'flask':
      return (
        <svg {...common}>
          <path d="M16 7h8" />
          <path d="M17.5 7v8.5L10 29a3 3 0 0 0 2.6 4.5h14.8A3 3 0 0 0 30 29l-7.5-13.5V7" />
          <line x1="13.5" y1="24" x2="26.5" y2="24" strokeOpacity="0.55" />
        </svg>
      );
    case 'chart':
      return (
        <svg {...common}>
          <path d="M8 31h24" />
          <rect x="10" y="21" width="4.5" height="10" rx="1" />
          <rect x="17.8" y="15" width="4.5" height="16" rx="1" />
          <rect x="25.5" y="10" width="4.5" height="21" rx="1" />
        </svg>
      );
    case 'calendar':
      return (
        <svg {...common}>
          <rect x="7" y="10" width="26" height="23" rx="3" />
          <line x1="7" y1="17" x2="33" y2="17" />
          <line x1="14" y1="7" x2="14" y2="12" />
          <line x1="26" y1="7" x2="26" y2="12" />
          <rect x="12" y="21" width="5" height="4" rx="0.8" />
          <line x1="21" y1="23" x2="28" y2="23" strokeOpacity="0.55" />
        </svg>
      );
    case 'wallet':
      return (
        <svg {...common}>
          <rect x="6" y="11" width="28" height="20" rx="3" />
          <path d="M25 18h9v6h-9a3 3 0 0 1 0-6z" />
          <circle cx="25.5" cy="21" r="1.1" fill={stroke} stroke="none" />
          <path d="M9 11l16-4v4" strokeOpacity="0.55" />
        </svg>
      );
    case 'shield':
      return (
        <svg {...common}>
          <path d="M20 6l12 4.5v8.5c0 7.2-5 12.2-12 15-7-2.8-12-7.8-12-15v-8.5L20 6z" />
          <path d="M15 20l3.3 3.3L25.5 16" />
        </svg>
      );
    case 'truck':
      return (
        <svg {...common}>
          <rect x="6" y="12" width="18" height="14" rx="2" />
          <path d="M24 16h6l4 5v5h-10V16z" />
          <circle cx="12.5" cy="28.5" r="2.8" />
          <circle cx="28.5" cy="28.5" r="2.8" />
        </svg>
      );
    case 'home':
      return (
        <svg {...common}>
          <path d="M7 19L20 8l13 11" />
          <path d="M10.5 16.5V31h19V16.5" />
          <rect x="17" y="23" width="6" height="8" rx="0.8" />
        </svg>
      );
    case 'building':
      return (
        <svg {...common}>
          <rect x="9" y="8" width="22" height="24" rx="2" />
          <line x1="6" y1="32" x2="34" y2="32" />
          <rect x="13" y="13" width="4" height="4" rx="0.5" />
          <rect x="23" y="13" width="4" height="4" rx="0.5" />
          <rect x="13" y="20" width="4" height="4" rx="0.5" />
          <rect x="23" y="20" width="4" height="4" rx="0.5" />
        </svg>
      );
    case 'heart':
      return (
        <svg {...common}>
          <path d="M20 32S8 24.4 8 15.5a6.5 6.5 0 0 1 12-3.4 6.5 6.5 0 0 1 12 3.4C32 24.4 20 32 20 32z" />
          <path d="M15 19h3l1.8-3 2.2 6 1.5-3H26" strokeOpacity="0.6" />
        </svg>
      );
    case 'users':
      return (
        <svg {...common}>
          <circle cx="16" cy="14" r="4.2" />
          <path d="M8.5 30c0-4.2 3.4-7.2 7.5-7.2s7.5 3 7.5 7.2" />
          <circle cx="26.5" cy="15.5" r="3.2" strokeOpacity="0.65" />
          <path d="M25.5 23.2c3.2.5 6 2.8 6 6.8" strokeOpacity="0.65" />
        </svg>
      );
    case 'file':
      return (
        <svg {...common}>
          <path d="M11 7h12l6 6v20H11V7z" />
          <path d="M23 7v6h6" />
          <line x1="15" y1="19" x2="25" y2="19" />
          <line x1="15" y1="24" x2="22" y2="24" strokeOpacity="0.6" />
        </svg>
      );
    case 'cart':
      return (
        <svg {...common}>
          <path d="M6 10h4l3.2 14h15.6l3-10H11.5" />
          <circle cx="15.5" cy="29.5" r="2" />
          <circle cx="26.5" cy="29.5" r="2" />
        </svg>
      );
    case 'bolt':
      return (
        <svg {...common}>
          <path d="M22 6L10 22h9l-1 12 12-16h-9l1-12z" />
        </svg>
      );
    case 'check':
      return (
        <svg {...common}>
          <circle cx="20" cy="20" r="13" />
          <path d="M14.5 20.5l3.6 3.6 7.5-8.2" />
        </svg>
      );
    case 'globe':
      return (
        <svg {...common}>
          <circle cx="20" cy="20" r="13" />
          <ellipse cx="20" cy="20" rx="6" ry="13" />
          <line x1="7" y1="20" x2="33" y2="20" />
        </svg>
      );
    case 'grid':
    default:
      return (
        <svg {...common}>
          <rect x="8" y="8" width="10" height="10" rx="2" />
          <rect x="22" y="8" width="10" height="10" rx="2" />
          <rect x="8" y="22" width="10" height="10" rx="2" />
          <rect x="22" y="22" width="10" height="10" rx="2" />
        </svg>
      );
  }
}
