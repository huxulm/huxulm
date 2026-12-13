import {
  FONT_MONO,
  FONT_SANS,
  escapeXml,
  getTheme,
  renderCardFrame,
} from './svg-primitives.mjs';

export function renderLanguagesCard(stats, themeName = 'light') {
  const theme = getTheme(themeName);
  const width = 840;
  const height = 175;
  const padX = 24;
  const barW = width - padX * 2;
  const languages = Array.isArray(stats.languages) ? stats.languages.slice(0, 8) : [];

  const meta =
    languages.length > 0
      ? `TOP ${languages.length} · PERSONAL + MERIDIAN`
      : 'NO DATA';

  if (languages.length === 0) {
    const emptyBody = `
      <rect x="${padX}" y="52" width="${barW}" height="10" rx="5" fill="${theme.surface}" stroke="${theme.tileBorder}" stroke-width="1" />
      <text x="${width / 2}" y="118" text-anchor="middle" font-family="${FONT_MONO}" font-size="11" fill="${theme.muted}">No language data available</text>`;
    return renderCardFrame({
      width,
      height,
      title: 'LANGUAGES',
      meta,
      theme,
      body: emptyBody,
    });
  }

  const totalPct = languages.reduce((sum, l) => sum + (Number(l.percent) || 0), 0) || 1;
  const barY = 50;
  const barH = 10;
  let cursorX = padX;

  const segmentsSvg = languages
    .map((lang, idx) => {
      const isLast = idx === languages.length - 1;
      const segW = isLast
        ? Math.max(0, padX + barW - cursorX)
        : Math.max(2, (barW * (Number(lang.percent) || 0)) / totalPct);
      const x = cursorX;
      cursorX += segW;
      const strokeAttr = idx > 0 ? ` stroke="${theme.bg}" stroke-width="1.2"` : '';
      return `<rect x="${x.toFixed(1)}" y="${barY}" width="${segW.toFixed(1)}" height="${barH}" fill="${escapeXml(lang.color || theme.accent)}"${strokeAttr} />`;
    })
    .join('');

  const ticksSvg = [0, 25, 50, 75, 100]
    .map((pct) => {
      const tx = padX + (barW * pct) / 100;
      return `<line x1="${tx.toFixed(1)}" y1="${barY + barH + 3}" x2="${tx.toFixed(1)}" y2="${barY + barH + 6}" stroke="${theme.subtle}" stroke-width="1" stroke-opacity="0.55" />`;
    })
    .join('');

  const half = Math.ceil(languages.length / 2);
  const maxPct = Math.max(...languages.map((l) => Number(l.percent) || 0), 1);
  const colW = 374;
  const col2X = width - padX - colW;
  const legendStartY = 86;
  const rowPitch = 20;

  const legendItemsSvg = languages
    .map((lang, idx) => {
      const isRight = idx >= half;
      const row = isRight ? idx - half : idx;
      const x = isRight ? col2X : padX;
      const y = legendStartY + row * rowPitch;
      const pct = Number(lang.percent) || 0;
      const trackX = x + 132;
      const trackW = 176;
      const fillW = Math.max(2, (trackW * pct) / maxPct);

      return `
      <g>
        <circle cx="${x + 5}" cy="${y - 4}" r="4" fill="${escapeXml(lang.color || theme.accent)}" />
        <text x="${x + 17}" y="${y}" font-family="${FONT_SANS}" font-size="12" font-weight="500" fill="${theme.ink}">${escapeXml(lang.name)}</text>
        <rect x="${trackX}" y="${y - 6.5}" width="${trackW}" height="5" rx="2.5" fill="${theme.surface}" />
        <rect x="${trackX}" y="${y - 6.5}" width="${fillW.toFixed(1)}" height="5" rx="2.5" fill="${escapeXml(lang.color || theme.accent)}" fill-opacity="0.88" />
        <text x="${x + colW}" y="${y}" text-anchor="end" font-family="${FONT_MONO}" font-size="11" fill="${theme.muted}">${pct.toFixed(1)}%</text>
      </g>`;
    })
    .join('');

  const dividerSvg =
    languages.length > 1
      ? `<line x1="${width / 2}" y1="${legendStartY - 12}" x2="${width / 2}" y2="${legendStartY + (half - 1) * rowPitch + 4}" stroke="${theme.hairline}" stroke-width="1" />`
      : '';

  const defs = `<clipPath id="lang-bar-clip-${theme.name}"><rect x="${padX}" y="${barY}" width="${barW}" height="${barH}" rx="5" /></clipPath>`;

  const body = `
  <g clip-path="url(#lang-bar-clip-${theme.name})">
    ${segmentsSvg}
  </g>
  <g>${ticksSvg}</g>
  ${dividerSvg}
  <g>${legendItemsSvg}</g>`;

  return renderCardFrame({
    width,
    height,
    title: 'LANGUAGES',
    meta,
    theme,
    defs,
    body,
  });
}
