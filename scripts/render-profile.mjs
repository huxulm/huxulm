import {
  FONT_MONO,
  FONT_SANS,
  escapeXml,
  formatCompactNumber,
  formatTzShort,
  getTheme,
  renderCardFrame,
} from './svg-primitives.mjs';

export function renderProfileCard(stats, themeName = 'light') {
  const theme = getTheme(themeName);
  const width = 440;
  const height = 230;
  const padX = 20;

  const metrics = [
    {
      label: 'STARS',
      value: formatCompactNumber(stats.totalStars),
      color: theme.peak,
      sub: '',
    },
    {
      label: 'COMMITS (1Y)',
      value: formatCompactNumber(stats.totalCommits),
      color: theme.accent,
      sub: '',
    },
    {
      label: 'PULL REQUESTS',
      value: formatCompactNumber(stats.totalPRs),
      color: theme.ink,
      sub: '',
    },
    {
      label: 'ISSUES',
      value: formatCompactNumber(stats.totalIssues),
      color: theme.ink,
      sub: '',
    },
    {
      label: 'STREAK',
      value: `${stats.currentStreak || 0}d`,
      color: stats.currentStreak > 0 ? theme.accent : theme.ink,
      sub: `max ${stats.longestStreak || 0}d`,
    },
    {
      label: 'REPOSITORIES',
      value: formatCompactNumber(stats.publicRepos),
      color: theme.ink,
      sub: '',
    },
  ];

  const colGap = 10;
  const rowGap = 8;
  const tileW = (width - padX * 2 - colGap * 2) / 3;
  const tileH = 48;
  const startY = 48;

  const tilesSvg = metrics
    .map((m, idx) => {
      const col = idx % 3;
      const row = Math.floor(idx / 3);
      const x = padX + col * (tileW + colGap);
      const y = startY + row * (tileH + rowGap);
      const subSvg = m.sub
        ? `<text x="${(x + tileW - 10).toFixed(1)}" y="${y + 38}" text-anchor="end" font-family="${FONT_MONO}" font-size="9" fill="${theme.muted}">${escapeXml(m.sub)}</text>`
        : '';
      return `
    <g>
      <rect x="${x.toFixed(1)}" y="${y}" width="${tileW.toFixed(1)}" height="${tileH}" rx="6" fill="${theme.surface}" stroke="${theme.tileBorder}" stroke-width="1" />
      <text x="${(x + 11).toFixed(1)}" y="${y + 16}" font-family="${FONT_SANS}" font-size="9" font-weight="600" letter-spacing="0.7" fill="${theme.muted}">${escapeXml(m.label)}</text>
      <text x="${(x + 11).toFixed(1)}" y="${y + 38}" font-family="${FONT_MONO}" font-size="18" font-weight="700" fill="${m.color}">${escapeXml(m.value)}</text>
      ${subSvg}
    </g>`;
    })
    .join('');

  // 52-week contribution cadence sparkline
  const weekly = Array.isArray(stats.weeklyTotals) ? stats.weeklyTotals : [];
  const sparkX = padX;
  const sparkW = width - padX * 2;
  const sparkTop = 183;
  const sparkBottom = 215;
  const sparkH = sparkBottom - sparkTop;
  const maxWeek = weekly.length > 0 ? Math.max(...weekly) : 0;

  let sparkContent = `<line x1="${sparkX}" y1="${sparkBottom - 2}" x2="${sparkX + sparkW}" y2="${sparkBottom - 2}" stroke="${theme.hairline}" stroke-width="1" stroke-dasharray="3 3" />`;

  if (weekly.length >= 2 && maxWeek > 0) {
    const stepX = sparkW / (weekly.length - 1);
    const points = weekly.map((val, i) => {
      const px = sparkX + i * stepX;
      const ratio = Math.max(0, Math.min(1, val / maxWeek));
      const py = sparkBottom - ratio * (sparkH - 4) - 2;
      return { px, py, val };
    });

    const polylineStr = points.map((p) => `${p.px.toFixed(1)},${p.py.toFixed(1)}`).join(' ');
    const areaPath = [
      `M ${points[0].px.toFixed(1)} ${sparkBottom}`,
      ...points.map((p) => `L ${p.px.toFixed(1)} ${p.py.toFixed(1)}`),
      `L ${points[points.length - 1].px.toFixed(1)} ${sparkBottom}`,
      'Z',
    ].join(' ');

    const peakPoint = points.reduce((best, p) => (p.val >= best.val ? p : best), points[0]);

    sparkContent = `
      <line x1="${sparkX}" y1="${sparkBottom}" x2="${sparkX + sparkW}" y2="${sparkBottom}" stroke="${theme.hairline}" stroke-width="1" />
      <path d="${areaPath}" fill="url(#meridian-spark-${theme.name})" />
      <polyline points="${polylineStr}" fill="none" stroke="${theme.accent}" stroke-width="1.6" stroke-linejoin="round" stroke-linecap="round" />
      <circle cx="${peakPoint.px.toFixed(1)}" cy="${peakPoint.py.toFixed(1)}" r="5" fill="${theme.peak}" fill-opacity="0.22" />
      <circle cx="${peakPoint.px.toFixed(1)}" cy="${peakPoint.py.toFixed(1)}" r="2.4" fill="${theme.peak}" />`;
  }

  const sparkSvg = `
  <g>
    <text x="${padX}" y="172" font-family="${FONT_SANS}" font-size="9" font-weight="600" letter-spacing="0.8" fill="${theme.muted}">52W CADENCE</text>
    <text x="${width - padX}" y="172" text-anchor="end" font-family="${FONT_MONO}" font-size="9" fill="${theme.muted}">peak ${maxWeek}/wk</text>
    ${sparkContent}
  </g>`;

  const defs = `
    <linearGradient id="meridian-spark-${theme.name}" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stop-color="${theme.accent}" stop-opacity="0.24" />
      <stop offset="100%" stop-color="${theme.accent}" stop-opacity="0.01" />
    </linearGradient>`;

  const meta = `${formatTzShort(stats.timezone)} · ${stats.generatedAt || ''}`;
  return renderCardFrame({
    width,
    height,
    title: 'TELEMETRY',
    meta,
    theme,
    defs,
    body: `${tilesSvg}${sparkSvg}`,
  });
}
