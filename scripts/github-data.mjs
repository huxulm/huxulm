const GITHUB_GRAPHQL_URL = 'https://api.github.com/graphql';

export function parseOffsetMinutes(offsetStr = '+08:00') {
  const trimmed = String(offsetStr).trim().toUpperCase();
  if (trimmed === 'Z' || trimmed === 'UTC' || trimmed === '+00:00' || trimmed === '-00:00') {
    return 0;
  }
  const match = /^([+-])(\d{2}):?(\d{2})$/.exec(trimmed);
  if (!match) {
    throw new Error(`Invalid timezone offset: "${offsetStr}"`);
  }
  const sign = match[1] === '-' ? -1 : 1;
  const hours = Number(match[2]);
  const minutes = Number(match[3]);
  return sign * (hours * 60 + minutes);
}

export function formatLocalDate(date, offsetMinutes) {
  const shifted = new Date(date.getTime() + offsetMinutes * 60_000);
  const y = shifted.getUTCFullYear();
  const m = String(shifted.getUTCMonth() + 1).padStart(2, '0');
  const d = String(shifted.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function computeStreaks(calendarDays, todayIso) {
  if (!Array.isArray(calendarDays) || calendarDays.length === 0) {
    return { currentStreak: 0, longestStreak: 0, weeklyTotals: [] };
  }

  const sorted = [...calendarDays].sort((a, b) => a.date.localeCompare(b.date));
  const cutoff = todayIso || sorted[sorted.length - 1].date;
  const upToToday = sorted.filter((d) => d.date <= cutoff);

  let longestStreak = 0;
  let run = 0;
  for (const day of upToToday) {
    if (day.contributionCount > 0) {
      run += 1;
      if (run > longestStreak) longestStreak = run;
    } else {
      run = 0;
    }
  }

  let currentStreak = 0;
  let idx = upToToday.length - 1;
  if (idx >= 0 && upToToday[idx].date === cutoff && upToToday[idx].contributionCount === 0) {
    idx -= 1;
  }
  while (idx >= 0 && upToToday[idx].contributionCount > 0) {
    currentStreak += 1;
    idx -= 1;
  }

  const weeklyTotals = [];
  if (sorted.length < 7) {
    weeklyTotals.push(sorted.reduce((sum, d) => sum + (d.contributionCount || 0), 0));
  } else {
    // Slice full 7-day blocks backward from the trailing edge so the latest week is never a 1-2 day cliff
    const fullWeeks = Math.min(52, Math.floor(sorted.length / 7));
    const startIdx = sorted.length - fullWeeks * 7;
    for (let i = startIdx; i < sorted.length; i += 7) {
      const slice = sorted.slice(i, i + 7);
      weeklyTotals.push(slice.reduce((sum, d) => sum + (d.contributionCount || 0), 0));
    }
  }

  return { currentStreak, longestStreak, weeklyTotals };
}

export function dedupeRepos(ownedRepos = [], extraRepos = []) {
  const seen = new Set();
  const result = [];

  for (const repo of ownedRepos) {
    if (!repo || repo.isFork) continue;
    const key = String(repo.nameWithOwner || '').toLowerCase();
    if (!key || seen.has(key)) continue;
    seen.add(key);
    result.push(repo);
  }

  for (const repo of extraRepos) {
    if (!repo) continue;
    const key = String(repo.nameWithOwner || '').toLowerCase();
    if (!key || seen.has(key)) continue;
    seen.add(key);
    result.push(repo);
  }

  return result;
}

export function aggregateLanguages(repos = [], options = {}) {
  const exclude = new Set((options.exclude || []).map((l) => l.toLowerCase()));
  const topN = options.topN ?? 8;
  const totals = new Map();

  for (const repo of repos) {
    for (const lang of repo.languages || []) {
      if (!lang?.name || !lang.size || lang.size <= 0) continue;
      if (exclude.has(lang.name.toLowerCase())) continue;
      const existing = totals.get(lang.name);
      if (existing) {
        existing.bytes += lang.size;
      } else {
        totals.set(lang.name, {
          name: lang.name,
          color: lang.color || '#64748B',
          bytes: lang.size,
        });
      }
    }
  }

  const sorted = [...totals.values()].sort((a, b) => b.bytes - a.bytes);
  const grandTotal = sorted.reduce((sum, l) => sum + l.bytes, 0);
  if (grandTotal <= 0) return [];

  return sorted.slice(0, topN).map((l) => ({
    name: l.name,
    color: l.color,
    bytes: l.bytes,
    percent: Math.round((l.bytes / grandTotal) * 1000) / 10,
  }));
}

export function aggregateActivityMatrix(commitTimestamps = [], offsetMinutes = 480) {
  const matrix = Array.from({ length: 7 }, () => Array(24).fill(0));
  let totalCommits = 0;

  for (const ts of commitTimestamps) {
    const ms = Date.parse(ts);
    if (Number.isNaN(ms)) continue;
    const shifted = new Date(ms + offsetMinutes * 60_000);
    const dayIndex = (shifted.getUTCDay() + 6) % 7; // Mon=0 .. Sun=6
    const hour = shifted.getUTCHours();
    matrix[dayIndex][hour] += 1;
    totalCommits += 1;
  }

  let maxCount = 0;
  let peakDayIndex = 0;
  let peakHour = 0;
  for (let d = 0; d < 7; d += 1) {
    for (let h = 0; h < 24; h += 1) {
      if (matrix[d][h] > maxCount) {
        maxCount = matrix[d][h];
        peakDayIndex = d;
        peakHour = h;
      }
    }
  }

  return { matrix, maxCount, totalCommits, peakHour, peakDayIndex };
}

async function graphqlRequest(query, variables, token, fetchImpl) {
  const res = await fetchImpl(GITHUB_GRAPHQL_URL, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
      'User-Agent': 'huxulm-meridian-profile-generator',
    },
    body: JSON.stringify({ query, variables }),
  });

  if (!res.ok) {
    throw new Error(`GitHub GraphQL HTTP ${res.status}`);
  }
  return res.json();
}

function normalizeRepoNode(node) {
  if (!node) return null;
  return {
    nameWithOwner: node.nameWithOwner,
    stargazerCount: node.stargazerCount ?? 0,
    isFork: Boolean(node.isFork),
    languages: (node.languages?.edges || []).map((e) => ({
      name: e.node?.name,
      color: e.node?.color || '#64748B',
      size: e.size || 0,
    })),
  };
}

const USER_OVERVIEW_QUERY = `
query UserOverview($login: String!, $from: DateTime!, $to: DateTime!, $after: String) {
  user(login: $login) {
    id
    repositories(first: 100, after: $after, ownerAffiliations: OWNER, isFork: false, orderBy: { field: UPDATED_AT, direction: DESC }) {
      totalCount
      pageInfo { hasNextPage endCursor }
      nodes {
        nameWithOwner
        stargazerCount
        isFork
        languages(first: 10, orderBy: { field: SIZE, direction: DESC }) {
          edges {
            size
            node { name color }
          }
        }
      }
    }
    contributionsCollection(from: $from, to: $to) {
      totalCommitContributions
      restrictedContributionsCount
      totalPullRequestContributions
      totalIssueContributions
      contributionCalendar {
        weeks {
          contributionDays {
            date
            contributionCount
          }
        }
      }
      commitContributionsByRepository(maxRepositories: 40) {
        repository {
          nameWithOwner
          isPrivate
        }
        contributions {
          totalCount
        }
      }
    }
  }
}
`;

const USER_REPOS_PAGE_QUERY = `
query UserReposPage($login: String!, $after: String!) {
  user(login: $login) {
    repositories(first: 100, after: $after, ownerAffiliations: OWNER, isFork: false, orderBy: { field: UPDATED_AT, direction: DESC }) {
      pageInfo { hasNextPage endCursor }
      nodes {
        nameWithOwner
        stargazerCount
        isFork
        languages(first: 10, orderBy: { field: SIZE, direction: DESC }) {
          edges {
            size
            node { name color }
          }
        }
      }
    }
  }
}
`;

const REPO_DETAIL_AND_COMMITS_QUERY = `
query RepoDetailAndCommits($owner: String!, $name: String!, $authorId: ID!, $since: GitTimestamp!) {
  repository(owner: $owner, name: $name) {
    nameWithOwner
    stargazerCount
    isFork
    languages(first: 10, orderBy: { field: SIZE, direction: DESC }) {
      edges {
        size
        node { name color }
      }
    }
    defaultBranchRef {
      target {
        ... on Commit {
          history(first: 100, author: { id: $authorId }, since: $since) {
            nodes {
              committedDate
            }
          }
        }
      }
    }
  }
}
`;

export async function fetchGitHubStats(config, token, fetchImpl = fetch) {
  if (!token) {
    throw new Error('GitHub token is required (set GITHUB_TOKEN or GHT)');
  }

  const now = new Date();
  const oneYearAgo = new Date(now.getTime() - 365 * 24 * 60 * 60 * 1000);
  const offsetMinutes = parseOffsetMinutes(config.timezone || '+08:00');
  const fromIso = oneYearAgo.toISOString();
  const toIso = now.toISOString();

  const ownedRepos = [];
  const overviewPayload = await graphqlRequest(
    USER_OVERVIEW_QUERY,
    { login: config.username, from: fromIso, to: toIso, after: null },
    token,
    fetchImpl,
  );
  if (overviewPayload.errors?.length && !overviewPayload.data?.user) {
    throw new Error(
      `GitHub GraphQL error: ${overviewPayload.errors.map((e) => e.message).join('; ')}`,
    );
  }
  const user = overviewPayload.data?.user;
  if (!user) {
    throw new Error(`GitHub user "${config.username}" not found`);
  }
  for (const node of user.repositories?.nodes || []) {
    const normalized = normalizeRepoNode(node);
    if (normalized) ownedRepos.push(normalized);
  }

  let hasNextPage = Boolean(user.repositories?.pageInfo?.hasNextPage);
  let after = user.repositories?.pageInfo?.endCursor || null;
  for (let page = 1; page < 5 && hasNextPage && after; page += 1) {
    const pagePayload = await graphqlRequest(
      USER_REPOS_PAGE_QUERY,
      { login: config.username, after },
      token,
      fetchImpl,
    );
    const repoConn = pagePayload.data?.user?.repositories;
    if (!repoConn) break;
    for (const node of repoConn.nodes || []) {
      const normalized = normalizeRepoNode(node);
      if (normalized) ownedRepos.push(normalized);
    }
    hasNextPage = Boolean(repoConn.pageInfo?.hasNextPage);
    after = repoConn.pageInfo?.endCursor || null;
  }

  const cc = user.contributionsCollection || {};
  const calendarDays = (cc.contributionCalendar?.weeks || []).flatMap(
    (w) => w.contributionDays || [],
  );
  const todayLocal = formatLocalDate(now, offsetMinutes);
  const { currentStreak, longestStreak, weeklyTotals } = computeStreaks(calendarDays, todayLocal);

  const includeSet = new Set((config.includeRepos || []).map((r) => r.toLowerCase()));
  const activeContributed = (cc.commitContributionsByRepository || [])
    .filter((entry) => entry?.repository?.nameWithOwner)
    .sort((a, b) => (b.contributions?.totalCount || 0) - (a.contributions?.totalCount || 0))
    .slice(0, 20)
    .map((entry) => entry.repository.nameWithOwner);

  const repoTargetsToQuery = [];
  const targetSeen = new Set();
  for (const fullName of [...(config.includeRepos || []), ...activeContributed]) {
    const key = fullName.toLowerCase();
    if (!key || targetSeen.has(key)) continue;
    targetSeen.add(key);
    repoTargetsToQuery.push(fullName);
  }

  const extraRepos = [];
  const commitTimestamps = [];

  for (const fullName of repoTargetsToQuery) {
    const [owner, name] = fullName.split('/');
    if (!owner || !name) continue;
    try {
      const payload = await graphqlRequest(
        REPO_DETAIL_AND_COMMITS_QUERY,
        { owner, name, authorId: user.id, since: fromIso },
        token,
        fetchImpl,
      );
      if (payload.errors?.length && !payload.data?.repository) {
        console.warn(`[warn] Skipping ${fullName}: ${payload.errors[0].message}`);
        continue;
      }
      const repo = payload.data?.repository;
      if (!repo) {
        console.warn(`[warn] Skipping ${fullName}: repository not accessible`);
        continue;
      }
      if (includeSet.has(fullName.toLowerCase())) {
        extraRepos.push(normalizeRepoNode(repo));
      }
      const historyNodes = repo.defaultBranchRef?.target?.history?.nodes || [];
      for (const commit of historyNodes) {
        if (commit?.committedDate) commitTimestamps.push(commit.committedDate);
      }
    } catch (err) {
      console.warn(`[warn] Failed to query ${fullName}: ${err.message}`);
    }
  }

  const mergedRepos = dedupeRepos(ownedRepos, extraRepos);
  const totalStars = mergedRepos.reduce((sum, r) => sum + (r.stargazerCount || 0), 0);
  const languages = aggregateLanguages(mergedRepos, {
    exclude: config.excludeLanguages || ['HTML', 'CSS', 'SVG'],
    topN: config.topLanguages ?? 8,
  });
  const activity = aggregateActivityMatrix(commitTimestamps, offsetMinutes);

  return {
    username: config.username,
    generatedAt: todayLocal,
    timezone: config.timezone || '+08:00',
    totalStars,
    totalCommits: (cc.totalCommitContributions || 0) + (cc.restrictedContributionsCount || 0),
    totalPRs: cc.totalPullRequestContributions || 0,
    totalIssues: cc.totalIssueContributions || 0,
    currentStreak,
    longestStreak,
    publicRepos: user.repositories?.totalCount ?? mergedRepos.length,
    weeklyTotals,
    languages,
    activity,
  };
}
