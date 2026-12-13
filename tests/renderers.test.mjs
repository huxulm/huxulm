import test from 'node:test';
import assert from 'node:assert/strict';
import { escapeXml, formatCompactNumber, THEMES } from '../scripts/svg-primitives.mjs';
import { renderProfileCard } from '../scripts/render-profile.mjs';
import { renderLanguagesCard } from '../scripts/render-languages.mjs';
import { renderActivityCard } from '../scripts/render-activity.mjs';

const sampleStats = {
  username: 'huxulm',
  generatedAt: '2026-12-13',
  timezone: '+08:00',
  totalStars: 888,
  totalCommits: 642,
  totalPRs: 37,
  totalIssues: 19,
  currentStreak: 12,
  longestStreak: 28,
  publicRepos: 48,
  weeklyTotals: [4, 12, 8, 22, 15, 30, 10, 5, 19, 25, 11, 14],
  languages: [
    { name: 'Rust', color: '#dea584', bytes: 42000, percent: 42.0 },
    { name: 'TypeScript', color: '#3178c6', bytes: 31000, percent: 31.0 },
    { name: 'C++ & C#', color: '#f34b7d', bytes: 15000, percent: 15.0 },
    { name: 'Python', color: '#3572A5', bytes: 12000, percent: 12.0 },
  ],
  activity: {
    matrix: Array.from({ length: 7 }, (_, d) =>
      Array.from({ length: 24 }, (_, h) => (d === 2 && h === 22 ? 14 : (d + h) % 5)),
    ),
    maxCount: 14,
    totalCommits: 312,
    peakHour: 22,
    peakDayIndex: 2,
  },
};

const emptyStats = {
  username: 'huxulm',
  generatedAt: '2026-12-13',
  timezone: '+08:00',
  totalStars: 0,
  totalCommits: 0,
  totalPRs: 0,
  totalIssues: 0,
  currentStreak: 0,
  longestStreak: 0,
  publicRepos: 0,
  weeklyTotals: [],
  languages: [],
  activity: {
    matrix: Array.from({ length: 7 }, () => Array(24).fill(0)),
    maxCount: 0,
    totalCommits: 0,
    peakHour: 0,
    peakDayIndex: 0,
  },
};

test('escapeXml escapes XML special characters and formatCompactNumber formats counts', () => {
  assert.equal(escapeXml('C++ & C# <script>"x"</script>'), 'C++ &amp; C# &lt;script&gt;&quot;x&quot;&lt;/script&gt;');
  assert.equal(formatCompactNumber(875), '875');
  assert.equal(formatCompactNumber(1240), '1.2k');
  assert.equal(formatCompactNumber(10000), '10k');
});

test('Meridian Telemetry theme tokens match spec', () => {
  assert.equal(THEMES.light.bg, '#FFFFFF');
  assert.equal(THEMES.light.accent, '#0284C7');
  assert.equal(THEMES.light.peak, '#D97706');
  assert.equal(THEMES.dark.bg, '#0D1117');
  assert.equal(THEMES.dark.accent, '#38BDF8');
  assert.equal(THEMES.dark.peak, '#F59E0B');
});

test('renderProfileCard renders valid 440x230 SVG in light and dark themes', () => {
  for (const theme of ['light', 'dark']) {
    const svg = renderProfileCard(sampleStats, theme);
    assert.match(svg, /^<svg\s/);
    assert.match(svg, /viewBox="0 0 440 230"/);
    assert.match(svg, new RegExp(THEMES[theme].bg, 'i'));
    assert.match(svg, new RegExp(THEMES[theme].accent, 'i'));
    assert.match(svg, /888/);
    assert.match(svg, /642/);
    assert.doesNotMatch(svg, /\bNaN\b|\bInfinity\b|\bundefined\b/);
  }
});

test('renderLanguagesCard renders 840x175 SVG and escapes XML characters', () => {
  for (const theme of ['light', 'dark']) {
    const svg = renderLanguagesCard(sampleStats, theme);
    assert.match(svg, /viewBox="0 0 840 175"/);
    assert.match(svg, /C\+\+ &amp; C#/);
    assert.match(svg, /42\.0%/);
    assert.doesNotMatch(svg, /\bNaN\b|\bInfinity\b|\bundefined\b/);
  }
});

test('renderActivityCard renders 840x220 SVG with peak highlight and UTC+08 label', () => {
  for (const theme of ['light', 'dark']) {
    const svg = renderActivityCard(sampleStats, theme);
    assert.match(svg, /viewBox="0 0 840 220"/);
    assert.match(svg, /UTC\+08/);
    assert.match(svg, new RegExp(THEMES[theme].peak, 'i'));
    assert.match(svg, /22:00/);
    assert.doesNotMatch(svg, /\bNaN\b|\bInfinity\b|\bundefined\b/);
  }
});

test('renderActivityCard preserves multi-tier contrast when a single peak outlier dominates', () => {
  const outlierMatrix = Array.from({ length: 7 }, () => Array(24).fill(0));
  outlierMatrix[0][9] = 1;
  outlierMatrix[1][10] = 3;
  outlierMatrix[2][14] = 8;
  outlierMatrix[3][18] = 69; // huge outlier peak

  const outlierStats = {
    ...sampleStats,
    activity: {
      matrix: outlierMatrix,
      maxCount: 69,
      totalCommits: 81,
      peakHour: 18,
      peakDayIndex: 3,
    },
  };

  const svg = renderActivityCard(outlierStats, 'dark');
  const ramp = THEMES.dark.ramp;
  // Heatmap cells use rx="2.5" (legend swatches use rx="2")
  assert.match(svg, new RegExp(`rx="2\\.5" fill="${ramp[1]}"`, 'i'));
  assert.match(svg, new RegExp(`rx="2\\.5" fill="${ramp[2]}"`, 'i'));
  assert.match(svg, new RegExp(`rx="2\\.5" fill="${ramp[3]}"`, 'i'));
  assert.match(svg, new RegExp(`rx="2\\.5" fill="${ramp[4]}"`, 'i'));
});

test('renderLanguagesCard clamps to at most 8 languages so rows never overflow the 175px frame', () => {
  const tenLangs = Array.from({ length: 10 }, (_, i) => ({
    name: `Lang${i + 1}`,
    color: '#0284C7',
    bytes: (10 - i) * 1000,
    percent: 10,
  }));
  const svg = renderLanguagesCard({ ...sampleStats, languages: tenLangs }, 'light');
  assert.match(svg, /Lang8/);
  assert.doesNotMatch(svg, /Lang9/);
  assert.doesNotMatch(svg, /Lang10/);
});

test('all renderers handle zero-data stats gracefully without NaN or Infinity', () => {
  for (const theme of ['light', 'dark']) {
    const profileSvg = renderProfileCard(emptyStats, theme);
    const langSvg = renderLanguagesCard(emptyStats, theme);
    const actSvg = renderActivityCard(emptyStats, theme);

    for (const svg of [profileSvg, langSvg, actSvg]) {
      assert.match(svg, /^<svg\s/);
      assert.match(svg, /<\/svg>\s*$/);
      assert.doesNotMatch(svg, /\bNaN\b|\bInfinity\b|\bundefined\b/);
    }
    assert.match(langSvg, /No language data/i);
    assert.match(actSvg, /No recent commits/i);
  }
});
