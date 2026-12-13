import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { fetchGitHubStats } from './github-data.mjs';
import { renderProfileCard } from './render-profile.mjs';
import { renderLanguagesCard } from './render-languages.mjs';
import { renderActivityCard } from './render-activity.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(__dirname, '..');

function parseArgs(argv) {
  const args = {
    config: path.join(repoRoot, 'profile.config.json'),
    out: path.join(repoRoot, 'assets'),
  };
  for (let i = 0; i < argv.length; i += 1) {
    if (argv[i] === '--config' && argv[i + 1]) {
      args.config = path.resolve(argv[++i]);
    } else if (argv[i] === '--out' && argv[i + 1]) {
      args.out = path.resolve(argv[++i]);
    }
  }
  return args;
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  const rawConfig = await readFile(args.config, 'utf8');
  const config = JSON.parse(rawConfig);

  const token = process.env.GHT || process.env.GITHUB_TOKEN;
  if (!token) {
    console.error('Missing token: set GHT or GITHUB_TOKEN environment variable.');
    process.exit(1);
  }

  const stats = await fetchGitHubStats(config, token);
  await mkdir(args.out, { recursive: true });

  const outputs = [
    ['profile-light.svg', renderProfileCard(stats, 'light')],
    ['profile-dark.svg', renderProfileCard(stats, 'dark')],
    ['languages-light.svg', renderLanguagesCard(stats, 'light')],
    ['languages-dark.svg', renderLanguagesCard(stats, 'dark')],
    ['activity-light.svg', renderActivityCard(stats, 'light')],
    ['activity-dark.svg', renderActivityCard(stats, 'dark')],
  ];

  for (const [filename, content] of outputs) {
    await writeFile(path.join(args.out, filename), content, 'utf8');
  }

  console.log(
    `Generated ${outputs.length} SVG cards for @${stats.username} (${stats.totalStars} stars, ${stats.totalCommits} commits/1y, ${stats.activity.totalCommits} sampled commits, ${stats.languages.length} languages).`,
  );
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
