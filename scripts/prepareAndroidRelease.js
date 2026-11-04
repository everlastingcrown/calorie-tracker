const fs = require('node:fs');
const { execFileSync } = require('node:child_process');
const releaseCommon = require('./release/releaseCommon');

const ANDROID_TAG_PATTERN = /^android-v(\d+\.\d+\.\d+)$/;
const { RELEASE_TYPES, CHORE_TYPES } = releaseCommon;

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
  return releaseCommon.parseGitLog(rawLog);
}

function markdownSubject(subject, repository) {
  const escaped = subject.replace(/([\\`*_[\]])/g, '\\$1');
  return escaped.replace(/#(\d+)/g, `[#$1](https://github.com/${repository}/pull/$1)`);
}

function bumpRank(bump) {
  return releaseCommon.bumpRank(bump);
}

function commitBump(commit) {
  return releaseCommon.commitBump(commit);
}

function nextVersion(previousTag, bump) {
  return releaseCommon.nextVersion(previousTag, bump, 'android');
}

function buildNotes(commits, repository) {
  return releaseCommon.buildNotes(commits, {
    pullRequest: (number) => `https://github.com/${repository}/pull/${number}`,
    commit: (hash) => `https://github.com/${repository}/commit/${hash}`,
  });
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

Source SHA: \`${result.targetSha}\`

Base tag: ${result.baseTag ?? 'main release'}; store identity: ${result.storeIdentity ?? 'derived from version'}.

### Bump evidence

${evidence}

${result.notes}`;
}

function analyzeCommits(rawCommits) {
  return releaseCommon.analyzeCommits(rawCommits);
}

async function resolveRelease(options) {
  if (options.mode === 'hotfix')
    return require('./release/hotfixRelease').prepareHotfix('android', options);
  if (options.mode && options.mode !== 'normal') throw new Error('Invalid release mode.');
  const { target, repository } = options;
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

  require('./release/hotfixRelease').assertAdvancingVersion(
    'android',
    version,
    require('./release/hotfixRelease').platformTags('android')
  );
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
  resolveRelease,
};
