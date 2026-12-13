import test from 'node:test';
import assert from 'node:assert/strict';
import {
  parseOffsetMinutes,
  computeStreaks,
  aggregateLanguages,
  aggregateActivityMatrix,
  dedupeRepos,
  fetchGitHubStats,
} from '../scripts/github-data.mjs';

test('parseOffsetMinutes parses positive, negative, and half-hour offsets', () => {
  assert.equal(parseOffsetMinutes('+08:00'), 480);
  assert.equal(parseOffsetMinutes('-05:00'), -300);
  assert.equal(parseOffsetMinutes('+05:30'), 330);
  assert.equal(parseOffsetMinutes('Z'), 0);
});

test('computeStreaks calculates current streak with today grace, longest streak, and weekly totals', () => {
  const days = [
    { date: '2026-12-01', contributionCount: 2 },
    { date: '2026-12-02', contributionCount: 3 },
    { date: '2026-12-03', contributionCount: 1 },
    { date: '2026-12-04', contributionCount: 0 },
    { date: '2026-12-05', contributionCount: 4 },
    { date: '2026-12-06', contributionCount: 2 },
    { date: '2026-12-07', contributionCount: 0 },
  ];
  const res = computeStreaks(days, '2026-12-07');
  assert.equal(res.longestStreak, 3);
  assert.equal(res.currentStreak, 2);
  assert.deepEqual(res.weeklyTotals, [12]);
});

test('computeStreaks slices 7-day weeks from the trailing end so 366 days yield 52 full weeks without partial cliff', () => {
  const days = Array.from({ length: 366 }, (_, i) => {
    const d = new Date(Date.UTC(2025, 11, 13 + i));
    const iso = d.toISOString().slice(0, 10);
    return { date: iso, contributionCount: i >= 359 ? 5 : 1 };
  });
  const res = computeStreaks(days, days[days.length - 1].date);
  assert.equal(res.weeklyTotals.length, 52);
  // Last 7 days (indices 359..365) each have 5 commits => trailing full week = 35
  assert.equal(res.weeklyTotals[51], 35);
});

test('computeStreaks only applies today-grace when the last calendar entry equals cutoff date', () => {
  // Simulates 18:00Z (+08:00 local is 2026-12-13, while UTC calendar ends at 2026-12-12 with 0 commits)
  const days = [
    { date: '2026-12-10', contributionCount: 3 },
    { date: '2026-12-11', contributionCount: 2 },
    { date: '2026-12-12', contributionCount: 0 },
  ];
  const res = computeStreaks(days, '2026-12-13');
  assert.equal(res.currentStreak, 0);
});

test('fetchGitHubStats does not re-query contributionsCollection on subsequent repository pages', async () => {
  let overviewCalls = 0;
  let repoPageCalls = 0;
  const mockFetch = async (_url, init) => {
    const body = JSON.parse(init.body);
    if (body.query.includes('contributionsCollection')) {
      overviewCalls += 1;
      return {
        ok: true,
        json: async () => ({
          data: {
            user: {
              id: 'U_1',
              repositories: {
                totalCount: 2,
                pageInfo: { hasNextPage: true, endCursor: 'CUR_1' },
                nodes: [
                  { nameWithOwner: 'huxulm/a', stargazerCount: 1, isFork: false, languages: { edges: [] } },
                ],
              },
              contributionsCollection: {
                totalCommitContributions: 1,
                restrictedContributionsCount: 0,
                totalPullRequestContributions: 0,
                totalIssueContributions: 0,
                contributionCalendar: { weeks: [] },
                commitContributionsByRepository: [],
              },
            },
          },
        }),
      };
    }
    if (body.query.includes('UserReposPage')) {
      repoPageCalls += 1;
      return {
        ok: true,
        json: async () => ({
          data: {
            user: {
              repositories: {
                pageInfo: { hasNextPage: false, endCursor: null },
                nodes: [
                  { nameWithOwner: 'huxulm/b', stargazerCount: 2, isFork: false, languages: { edges: [] } },
                ],
              },
            },
          },
        }),
      };
    }
    return { ok: true, json: async () => ({ data: { repository: null } }) };
  };

  const stats = await fetchGitHubStats(
    { username: 'huxulm', timezone: '+08:00', includeRepos: [], excludeLanguages: [], topLanguages: 8 },
    'fake-token',
    mockFetch,
  );
  assert.equal(overviewCalls, 1);
  assert.equal(repoPageCalls, 1);
  assert.equal(stats.totalStars, 3);
});

test('computeStreaks returns zero streaks for empty calendar', () => {
  const res = computeStreaks([], '2026-12-07');
  assert.equal(res.currentStreak, 0);
  assert.equal(res.longestStreak, 0);
  assert.deepEqual(res.weeklyTotals, []);
});

test('aggregateActivityMatrix wraps UTC timestamps across midnight into +08:00 next weekday', () => {
  // 2026-12-12 is Saturday UTC; +08:00 makes 17:30Z -> Sunday 2026-12-13 01:30 (+08:00)
  // Mon=0 .. Sat=5, Sun=6
  const timestamps = [
    '2026-12-12T17:30:00Z',
    '2026-12-12T17:45:00Z',
    '2026-12-07T02:15:00Z', // Monday 10:15 +08:00
  ];
  const res = aggregateActivityMatrix(timestamps, 480);
  assert.equal(res.totalCommits, 3);
  assert.equal(res.matrix.length, 7);
  assert.equal(res.matrix[0].length, 24);
  assert.equal(res.matrix[6][1], 2);
  assert.equal(res.matrix[0][10], 1);
  assert.equal(res.maxCount, 2);
  assert.equal(res.peakDayIndex, 6);
  assert.equal(res.peakHour, 1);
});

test('dedupeRepos and aggregateLanguages skip forks, deduplicate case-insensitively, and exclude noise languages', () => {
  const owned = [
    {
      nameWithOwner: 'huxulm/lc-rating',
      stargazerCount: 875,
      isFork: false,
      languages: [
        { name: 'TypeScript', color: '#3178c6', size: 6000 },
        { name: 'HTML', color: '#e34c26', size: 3000 },
      ],
    },
    {
      nameWithOwner: 'huxulm/some-fork',
      stargazerCount: 100,
      isFork: true,
      languages: [{ name: 'Java', color: '#b07219', size: 9000 }],
    },
  ];
  const extra = [
    {
      nameWithOwner: 'HUXULM/LC-RATING',
      stargazerCount: 875,
      isFork: false,
      languages: [{ name: 'TypeScript', color: '#3178c6', size: 6000 }],
    },
    {
      nameWithOwner: 'meridian-astro/sofars',
      stargazerCount: 13,
      isFork: false,
      languages: [{ name: 'Rust', color: '#dea584', size: 4000 }],
    },
  ];

  const merged = dedupeRepos(owned, extra);
  assert.equal(merged.length, 2);
  const totalStars = merged.reduce((sum, r) => sum + r.stargazerCount, 0);
  assert.equal(totalStars, 888);

  const langs = aggregateLanguages(merged, { exclude: ['HTML', 'CSS', 'SVG'], topN: 8 });
  assert.equal(langs.length, 2);
  assert.equal(langs[0].name, 'TypeScript');
  assert.equal(langs[0].percent, 60);
  assert.equal(langs[1].name, 'Rust');
  assert.equal(langs[1].percent, 40);
});

test('fetchGitHubStats gracefully skips inaccessible includeRepos without failing', async () => {
  const mockFetch = async (_url, init) => {
    const body = JSON.parse(init.body);
    if (body.query.includes('contributionsCollection')) {
      return {
        ok: true,
        json: async () => ({
          data: {
            user: {
              id: 'U_123',
              repositories: {
                totalCount: 2,
                nodes: [
                  {
                    nameWithOwner: 'huxulm/lc-rating',
                    stargazerCount: 875,
                    isFork: false,
                    languages: {
                      edges: [{ size: 5000, node: { name: 'TypeScript', color: '#3178c6' } }],
                    },
                  },
                ],
              },
              contributionsCollection: {
                totalCommitContributions: 120,
                restrictedContributionsCount: 5,
                totalPullRequestContributions: 14,
                totalIssueContributions: 6,
                contributionCalendar: {
                  weeks: [
                    {
                      contributionDays: [
                        { date: '2026-12-11', contributionCount: 3 },
                        { date: '2026-12-12', contributionCount: 4 },
                      ],
                    },
                  ],
                },
                commitContributionsByRepository: [
                  {
                    repository: { nameWithOwner: 'huxulm/lc-rating', isPrivate: false },
                    contributions: { totalCount: 10 },
                  },
                ],
              },
            },
          },
        }),
      };
    }
    if (body.variables?.owner === 'private-org') {
      return {
        ok: true,
        json: async () => ({
          data: { repository: null },
          errors: [{ type: 'FORBIDDEN', message: 'Resource not accessible' }],
        }),
      };
    }
    return {
      ok: true,
      json: async () => ({
        data: {
          repository: {
            nameWithOwner: `${body.variables.owner}/${body.variables.name}`,
            stargazerCount: 13,
            isFork: false,
            languages: {
              edges: [{ size: 5000, node: { name: 'Rust', color: '#dea584' } }],
            },
            defaultBranchRef: {
              target: {
                history: {
                  nodes: [{ committedDate: '2026-12-12T17:30:00Z' }],
                },
              },
            },
          },
        },
      }),
    };
  };

  const stats = await fetchGitHubStats(
    {
      username: 'huxulm',
      timezone: '+08:00',
      includeRepos: ['private-org/secret', 'meridian-astro/sofars'],
      excludeLanguages: ['HTML', 'CSS', 'SVG'],
      topLanguages: 8,
    },
    'fake-token',
    mockFetch,
  );

  assert.equal(stats.totalStars, 888);
  assert.equal(stats.totalCommits, 125);
  assert.equal(stats.totalPRs, 14);
  assert.equal(stats.totalIssues, 6);
  assert.equal(stats.currentStreak, 2);
  assert.equal(stats.languages.length, 2);
  assert.equal(stats.activity.totalCommits, 2);
});
