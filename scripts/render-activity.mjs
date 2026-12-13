import {
  FONT_MONO,
  FONT_SANS,
  escapeXml,
  formatTzShort,
  getTheme,
  renderCardFrame,
} from './svg-primitives.mjs';

const DAY_LABELS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

function pickCellColor(count, maxCount, nonPeakMax, ramp) {
  if (!count || count <= 0 || maxCount <= 0) return ramp[0];
  if (count === maxCount) return ramp[4];
  if (nonPeakMax <= 1) return ramp[1];
  if (nonPeakMax === 2) return count === 1 ? ramp[1] : ramp[2];
  const ratio = Math.log1p(count) / Math.log1p(nonPeakMax);
  if (ratio < 0.48) return ramp[1];
  if (ratio < 0.78) return ramp[2];
  return ramp[3];
}

export function renderActivityCard(stats, themeName = 'light') {
  const theme = getTheme(themeName);
  const width = 840;
  const height = 220;
  const padX = 24;
  const tzShort = formatTzShort(stats.timezone);

  const activity = stats.activity || {
    matrix: Array.from({ length: 7 }, () => Array(24).fill(0)),
    maxCount: 0,
    totalCommits: 0,
    peakHour: 0,
    peakDayIndex: 0,
  };
  const matrix =
    Array.isArray(activity.matrix) && activity.matrix.length === 7
      ? activity.matrix
      : Array.from({ length: 7 }, () => Array(24).fill(0));
  const maxCount = Number(activity.maxCount) || 0;
  const totalCommits = Number(activity.totalCommits) || 0;
  let nonPeakMax = 0;
  for (let d = 0; d < 7; d += 1) {
    for (let h = 0; h < 24; h += 1) {
      const c = Number(matrix[d]?.[h]) || 0;
      if (c > nonPeakMax && c < maxCount) nonPeakMax = c;
    }
  }

  const gridX = 62;
  const gridY = 64;
  const cellW = 27.5;
  const cellH = 13;
  const gapX = 4;
  const gapY = 4;

  // Meridian hour ticks above matrix
  const axisHours = [0, 3, 6, 9, 12, 15, 18, 21];
  const axisSvg = axisHours
    .map((h) => {
      const tx = gridX + h * (cellW + gapX) + cellW / 2;
      const label = `${String(h).padStart(2, '0')}h`;
      return `
      <g>
        <text x="${tx.toFixed(1)}" y="53" text-anchor="middle" font-family="${FONT_MONO}" font-size="9" fill="${theme.muted}">${label}</text>
        <line x1="${tx.toFixed(1)}" y1="56" x2="${tx.toFixed(1)}" y2="60" stroke="${theme.subtle}" stroke-width="1" stroke-opacity="0.6" />
      </g>`;
    })
    .join('');

  // 7x24 heatmap cells + day labels
  const rowsSvg = DAY_LABELS.map((dayLabel, d) => {
    const ry = gridY + d * (cellH + gapY);
    const cells = Array.from({ length: 24 }, (_, h) => {
      const count = Number(matrix[d]?.[h]) || 0;
      const cx = gridX + h * (cellW + gapX);
      const fill = pickCellColor(count, maxCount, nonPeakMax, theme.ramp);
      const stroke = count === 0 ? ` stroke="${theme.cellStroke}" stroke-width="0.6"` : '';
      return `<rect x="${cx.toFixed(1)}" y="${ry}" width="${cellW}" height="${cellH}" rx="2.5" fill="${fill}"${stroke} />`;
    }).join('');

    return `
    <g>
      <text x="${padX}" y="${ry + 10}" font-family="${FONT_MONO}" font-size="9.5" fill="${theme.muted}">${dayLabel}</text>
      ${cells}
    </g>`;
  }).join('');

  // Footer summary + legend
  const footerY = 201;
  let summarySvg;
  if (totalCommits > 0 && maxCount > 0) {
    const peakDay = DAY_LABELS[activity.peakDayIndex] || 'Mon';
    const startH = String(activity.peakHour ?? 0).padStart(2, '0');
    const endH = String(((activity.peakHour ?? 0) + 1) % 24).padStart(2, '0');
    const summaryText = `Peak: ${peakDay} ${startH}:00-${endH}:00 ${tzShort} (${maxCount} commits)`;
    summarySvg = `
      <circle cx="${padX + 4}" cy="${footerY - 3.5}" r="3.5" fill="${theme.peak}" />
      <text x="${padX + 14}" y="${footerY}" font-family="${FONT_MONO}" font-size="10" fill="${theme.muted}">${escapeXml(summaryText)}</text>`;
  } else {
    summarySvg = `
      <text x="${padX}" y="${footerY}" font-family="${FONT_MONO}" font-size="10" fill="${theme.muted}">No recent commits sampled</text>`;
  }

  const legendRight = width - padX;
  const swatchSize = 10;
  const swatchGap = 4;
  const swatchesStart = legendRight - 34 - (5 * swatchSize + 4 * swatchGap);
  const swatchesSvg = theme.ramp
    .map((color, idx) => {
      const sx = swatchesStart + idx * (swatchSize + swatchGap);
      const stroke = idx === 0 ? ` stroke="${theme.cellStroke}" stroke-width="0.6"` : '';
      return `<rect x="${sx}" y="${footerY - 9}" width="${swatchSize}" height="${swatchSize}" rx="2" fill="${color}"${stroke} />`;
    })
    .join('');

  const legendSvg = `
    <g>
      <text x="${swatchesStart - 6}" y="${footerY}" text-anchor="end" font-family="${FONT_SANS}" font-size="9.5" fill="${theme.muted}">Less</text>
      ${swatchesSvg}
      <text x="${legendRight}" y="${footerY}" text-anchor="end" font-family="${FONT_SANS}" font-size="9.5" fill="${theme.muted}">Peak</text>
    </g>`;

  const meta = `${tzShort} · ${totalCommits} COMMITS SAMPLED`;
  const body = `
  <g>${axisSvg}</g>
  <g>${rowsSvg}</g>
  <g>${summarySvg}${legendSvg}</g>`;

  return renderCardFrame({
    width,
    height,
    title: 'CIRCADIAN MERIDIAN · COMMIT RHYTHM',
    meta,
    theme,
    body,
  });
}
