const fs = require('node:fs');
const { execFileSync } = require('node:child_process');
const conventionalCommitsParser = require('conventional-commits-parser');
const semver = require('semver');

const ANDROID_TAG_PATTERN = /^android-v(\d+\.\d+\.\d+)$/;
const RELEASE_TYPES = new Set(['feat', 'fix']);
const CHORE_TYPES = new Set([
  'build',
  'chore',
  'ci',
  'docs',
  'perf',
  'refactor',
  'revert',
  'style',
  'test',
]);

function git(args) {
  return execFileSync('git', args, { encoding: 'utf8' }).trim();
}

function parseArguments(args) {
  const options = {};
  for (let index = 0; index < args.length; index += 2) {
    const key = args[index];
    const value = args[index + 1];
    if (!key?.startsWith('--') || value === undefined) {
      throw new Error(`Invalid argument ${key ?? ''}`.trim());
    }
    options[key.slice(2)] = value;
  }
  return options;
}

function parseGitLog(rawLog) {
  const fields = rawLog.split('\0');
  const commits = [];
  for (let index = 0; index + 1 < fields.length; index += 2) {
    const hash = fields[index].trim();
    const message = fields[index + 1].trim();
    if (hash && message) commits.push({ hash, message });
  }
  return commits;
}

function markdownSubject(subject, repository) {
  const escaped = subject.replace(/([\\`*_[\]])/g, '\\$1');
  return escaped.replace(/#(\d+)/g, `[#$1](https://github.com/${repository}/pull/$1)`);
}

function releaseLine(commit, repository) {
  const shortHash = commit.hash.slice(0, 7);
  return `- ${markdownSubject(commit.subject, repository)} ([${shortHash}](https://github.com/${repository}/commit/${commit.hash}))`;
}

function bumpRank(bump) {
  return { none: 0, patch: 1, minor: 2, major: 3 }[bump];
}

function commitBump(commit) {
  if (commit.breaking) return 'major';
  if (commit.type === 'feat') return 'minor';
  if (commit.type === 'fix') return 'patch';
  return 'none';
}

function nextVersion(previousTag, bump) {
  if (!previousTag) return '1.0.0';
  const previousVersion = previousTag.match(ANDROID_TAG_PATTERN)?.[1];
  if (!previousVersion) throw new Error(`Invalid previous Android release tag ${previousTag}.`);
  const version = semver.inc(previousVersion, bump);
  if (!version) throw new Error(`Could not apply ${bump} bump to ${previousVersion}.`);
  return version;
}

function buildNotes(commits, repository) {
  const sections = [
    ['Breaking changes', commits.filter((commit) => commit.breaking)],
    ['Features', commits.filter((commit) => commit.type === 'feat' && !commit.breaking)],
    ['Fixes', commits.filter((commit) => commit.type === 'fix' && !commit.breaking)],
    ['Chores', commits.filter((commit) => CHORE_TYPES.has(commit.type) && !commit.breaking)],
  ];

  return `${sections
    .filter(([, entries]) => entries.length > 0)
    .map(
      ([heading, entries]) =>
        `## ${heading}\n\n${entries.map((commit) => releaseLine(commit, repository)).join('\n')}`
    )
    .join('\n\n')}\n`;
}

function buildSummary(result, repository) {
  const evidence = result.commits
    .map((commit) => {
      const bump = commitBump(commit);
      return `- **${bump === 'none' ? 'notes only' : bump}** — ${markdownSubject(commit.subject, repository)} (\`${commit.hash.slice(0, 7)}\`)`;
    })
    .join('\n');

  return `## Android release preview

| Previous tag | Next tag | Target commit | Resolved bump |
| --- | --- | --- | --- |
| ${result.previousTag ?? 'none (initial release)'} | **${result.tag}** | \`${result.targetSha.slice(0, 12)}\` | **${result.bump}** |

### Bump evidence

${evidence}

${result.notes}`;
}

function analyzeCommits(rawCommits) {
  return rawCommits.map(({ hash, message }) => {
    const parsed = conventionalCommitsParser.sync(message);
    const header = parsed.header ?? message.split('\n')[0];
    const breakingHeader = /^[a-z][\w-]*(?:\([^)]*\))?!:/i.test(header);
    return {
      hash,
      type: (parsed.type ?? '').toLowerCase(),
      subject: parsed.subject ?? header,
      breaking:
        breakingHeader || parsed.notes.some((note) => /^BREAKING[ -]CHANGE$/i.test(note.title)),
    };
  });
}

async function resolveRelease({ target, repository }) {
  const targetSha = git(['rev-parse', `${target}^{commit}`]);
  try {
    execFileSync('git', ['merge-base', '--is-ancestor', targetSha, 'origin/main'], {
      stdio: 'ignore',
    });
  } catch {
    throw new Error(`Target commit ${targetSha} is not reachable from main.`);
  }

  const mergedTags = git([
    'tag',
    '--merged',
    targetSha,
    '--list',
    'android-v*.*.*',
    '--sort=-version:refname',
  ]);
  const previousTag = mergedTags
    .split('\n')
    .filter(Boolean)
    .find((tag) => ANDROID_TAG_PATTERN.test(tag));
  const range = previousTag ? `${previousTag}..${targetSha}` : targetSha;
  const rawCommits = parseGitLog(
    execFileSync('git', ['log', '--format=%H%x00%B%x00', range], { encoding: 'utf8' })
  );
  const commits = analyzeCommits(rawCommits);
  const releaseCommits = commits.filter(
    (commit) => RELEASE_TYPES.has(commit.type) || commit.breaking || CHORE_TYPES.has(commit.type)
  );

  if (releaseCommits.length === 0) {
    throw new Error(`No conventional commits found in ${range}.`);
  }

  let bump = 'none';
  for (const commit of releaseCommits) {
    const candidate = commitBump(commit);
    if (bumpRank(candidate) > bumpRank(bump)) bump = candidate;
  }
  if (!previousTag) bump = 'major';
  if (previousTag && bump === 'none') {
    throw new Error(
      `No feat, fix, or breaking commits found since ${previousTag}; no release is due.`
    );
  }

  const version = nextVersion(previousTag, bump);
  const tag = `android-v${version}`;
  if (git(['tag', '--list', tag])) throw new Error(`Release tag ${tag} already exists.`);

  return {
    bump,
    commits: releaseCommits,
    notes: buildNotes(releaseCommits, repository),
    previousTag: previousTag ?? null,
    tag,
    targetSha,
    version,
  };
}

async function main() {
  const options = parseArguments(process.argv.slice(2));
  for (const required of ['target', 'repository', 'notes-file', 'summary-file']) {
    if (!options[required]) throw new Error(`Missing --${required}.`);
  }
  const result = await resolveRelease(options);
  fs.writeFileSync(options['notes-file'], result.notes);
  fs.writeFileSync(options['summary-file'], buildSummary(result, options.repository));
  process.stdout.write(
    [
      `version=${result.version}`,
      `tag=${result.tag}`,
      `target_sha=${result.targetSha}`,
      `previous_tag=${result.previousTag ?? ''}`,
      `notes_file=${options['notes-file']}`,
      `summary_file=${options['summary-file']}`,
    ].join('\n') + '\n'
  );
}

if (require.main === module) {
  main().catch((error) => {
    console.error(`::error::${error.message}`);
    process.exitCode = 1;
  });
}

module.exports = {
  analyzeCommits,
  buildNotes,
  buildSummary,
  commitBump,
  nextVersion,
  parseGitLog,
};
