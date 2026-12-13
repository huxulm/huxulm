export const FONT_SANS =
  "-apple-system, BlinkMacSystemFont, 'Segoe UI', 'Inter', Helvetica, Arial, sans-serif";
export const FONT_MONO =
  "'JetBrains Mono', ui-monospace, SFMono-Regular, 'SF Mono', Menlo, Consolas, monospace";

export const THEMES = {
  light: {
    name: 'light',
    bg: '#FFFFFF',
    surface: '#F8FAFC',
    border: '#D0D7DE',
    hairline: '#E2E8F0',
    tileBorder: '#E2E8F0',
    cellStroke: '#E2E8F0',
    ink: '#0F172A',
    muted: '#64748B',
    subtle: '#94A3B8',
    accent: '#0284C7',
    peak: '#D97706',
    ramp: ['#F1F5F9', '#BAE6FD', '#38BDF8', '#0284C7', '#D97706'],
  },
  dark: {
    name: 'dark',
    bg: '#0D1117',
    surface: '#161B22',
    border: '#30363D',
    hairline: '#21262D',
    tileBorder: '#262C36',
    cellStroke: '#21262D',
    ink: '#E6EDF3',
    muted: '#8B949E',
    subtle: '#6E7681',
    accent: '#38BDF8',
    peak: '#F59E0B',
    ramp: ['#161B22', '#0C4A6E', '#0284C7', '#38BDF8', '#F59E0B'],
  },
};

export function getTheme(themeName = 'light') {
  return THEMES[themeName] || THEMES.light;
}

export function escapeXml(value) {
  return String(value ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&apos;');
}

export function formatCompactNumber(n) {
  const num = Number(n) || 0;
  if (num >= 1_000_000) {
    const v = num / 1_000_000;
    return `${v >= 10 ? Math.round(v) : v.toFixed(1).replace(/\.0$/, '')}m`;
  }
  if (num >= 1_000) {
    const v = num / 1_000;
    return `${v >= 10 ? Math.round(v) : v.toFixed(1).replace(/\.0$/, '')}k`;
  }
  return String(Math.round(num));
}

export function formatTzShort(timezone = '+08:00') {
  const tz = String(timezone).trim();
  if (tz === 'Z' || tz === 'UTC' || tz === '+00:00') return 'UTC';
  if (tz.endsWith(':00')) return `UTC${tz.slice(0, -3)}`;
  return `UTC${tz}`;
}

export function renderStarGlyph(x, y, size, color) {
  const half = size / 2;
  return `<path transform="translate(${x}, ${y})" d="M ${half} 0 Q ${half} ${half} ${size} ${half} Q ${half} ${half} ${half} ${size} Q ${half} ${half} 0 ${half} Q ${half} ${half} ${half} 0 Z" fill="${color}" />`;
}

export function renderCardFrame({ width, height, title, meta, theme, defs = '', body }) {
  const padX = width >= 600 ? 24 : 20;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" role="img" aria-label="${escapeXml(title)}">
  <defs>${defs}</defs>
  <rect x="0.5" y="0.5" width="${width - 1}" height="${height - 1}" rx="8" fill="${theme.bg}" stroke="${theme.border}" stroke-width="1" />
  <g>
    ${renderStarGlyph(padX, 13, 12, theme.peak)}
    <text x="${padX + 18}" y="22.5" font-family="${FONT_SANS}" font-size="11" font-weight="600" letter-spacing="1.2" fill="${theme.ink}">${escapeXml(title)}</text>
    <text x="${width - padX}" y="22.5" text-anchor="end" font-family="${FONT_MONO}" font-size="10" fill="${theme.muted}">${escapeXml(meta)}</text>
    <line x1="${padX}" y1="36" x2="${width - padX}" y2="36" stroke="${theme.hairline}" stroke-width="1" />
  </g>
  ${body}
</svg>
`;
}
