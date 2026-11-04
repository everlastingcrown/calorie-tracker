const fs = require('node:fs');
const { execFileSync } = require('node:child_process');
const {
  buildNotes,
  bumpRank,
  commitBump,
  nextVersion,
  parseGitLog,
  releaseCommits,
} = require('./release/releaseCommon');

const IOS_TAG_PATTERN = /^ios-v(\d+\.\d+\.\d+)$/;

function git(args) {
  return execFileSync('git', args, { encoding: 'utf8' }).trim();
}

function markdownSubject(subject, repository) {
  const escaped = subject.replace(/([\\`*_[\]])/g, '\\$1');
  return escaped.replace(/#(\d+)/g, `[$&](https://github.com/${repository}/pull/$1)`);
}

function buildSummary(result, repository) {
  const evidence = result.commits
    .map((commit) => {
      const bump = commitBump(commit);
      return `- **${bump === 'none' ? 'notes only' : bump}** — ${markdownSubject(commit.subject, repository)} (\`${commit.hash.slice(0, 7)}\`)`;
    })
    .join('\n');

  return `## iOS release preview

| Previous tag | Next tag | Target commit | Resolved bump |
| --- | --- | --- | --- |
| ${result.previousTag ?? 'none (initial release)'} | **${result.tag}** | \`${result.targetSha.slice(0, 12)}\` | **${result.bump}** |

Source SHA: \`${result.targetSha}\`

Base tag: ${result.baseTag ?? 'main release'}; store identity: ${result.storeIdentity ?? 'derived from version'}.

### Bump evidence

${evidence}

${result.notes}`;
}

function resolveVersion(previousTag, commits) {
  let bump = 'none';
  for (const commit of commits) {
    const candidate = commitBump(commit);
    if (bumpRank(candidate) > bumpRank(bump)) bump = candidate;
  }
  if (!previousTag) bump = 'major';
  if (previousTag && bump === 'none') {
    throw new Error(
      `No feat, fix, or breaking commits found since ${previousTag}; no release is due.`
    );
  }

  const version = nextVersion(previousTag, bump, 'ios');
  return { bump, tag: `ios-v${version}`, version };
}

function prepareIosRelease(options) {
  if (options.mode === 'hotfix')
    return require('./release/hotfixRelease').prepareHotfix('ios', options);
  if (options.mode && options.mode !== 'normal') throw new Error('Invalid release mode.');
  const { tag, target = tag ?? 'origin/main', repository } = options;
  const targetSha = git(['rev-parse', `${target}^{commit}`]);
  try {
    execFileSync('git', ['merge-base', '--is-ancestor', targetSha, 'origin/main'], {
      stdio: 'ignore',
    });
  } catch {
    throw new Error(`Target commit ${targetSha} is not reachable from main.`);
  }

  const tags = git([
    'tag',
    '--merged',
    targetSha,
    '--list',
    'ios-v*.*.*',
    '--sort=-version:refname',
  ])
    .split('\n')
    .filter((candidate) => IOS_TAG_PATTERN.test(candidate));
  const previousTag = tags.find((candidate) => candidate !== tag) ?? null;
  const range = previousTag ? `${previousTag}..${targetSha}` : targetSha;
  const commits = releaseCommits(
    parseGitLog(execFileSync('git', ['log', '--format=%H%x00%B%x00', range], { encoding: 'utf8' }))
  );
  if (commits.length === 0) throw new Error(`No conventional commits found in ${range}.`);
  const { bump, tag: resolvedTag, version } = resolveVersion(previousTag, commits);
  if (tag && tag !== resolvedTag) {
    throw new Error(
      `Expected ${resolvedTag} from ${previousTag ?? 'the initial release'}, received ${tag}.`
    );
  }
  if (!tag && git(['tag', '--list', resolvedTag])) {
    throw new Error(`Release tag ${resolvedTag} already exists.`);
  }
  if (!tag)
    require('./release/hotfixRelease').assertAdvancingVersion(
      'ios',
      version,
      require('./release/hotfixRelease')
        .platformTags('ios')
        .filter((candidate) => candidate !== tag)
    );
  const links = {
    pullRequest: (number) => `https://github.com/${repository}/pull/${number}`,
    commit: (hash) => `https://github.com/${repository}/commit/${hash}`,
  };
  return {
    bump,
    commits,
    notes: buildNotes(commits, links),
    previousTag,
    tag: resolvedTag,
    targetSha,
    version,
  };
}

function parseArguments(args) {
  const options = {};
  for (let index = 0; index < args.length; index += 2) {
    const key = args[index];
    const value = args[index + 1];
    if (!key?.startsWith('--') || value === undefined)
      throw new Error(`Invalid argument ${key ?? ''}`.trim());
    options[key.slice(2)] = value;
  }
  return options;
}

if (require.main === module) {
  try {
    const options = parseArguments(process.argv.slice(2));
    for (const required of ['repository', 'notes-file']) {
      if (!options[required]) throw new Error(`Missing --${required}.`);
    }
    const result = prepareIosRelease({
      ...options,
      tag: options.tag,
      target: options.target,
      repository: options['repository'],
    });
    fs.writeFileSync(options['notes-file'], result.notes);
    if (options['summary-file']) {
      fs.writeFileSync(options['summary-file'], buildSummary(result, options.repository));
    }
    process.stdout.write(
      `version=${result.version}\ntag=${result.tag}\nbump=${result.bump}\ntarget_sha=${result.targetSha}\nprevious_tag=${result.previousTag ?? ''}\nnotes_file=${options['notes-file']}\nsummary_file=${options['summary-file'] ?? ''}\n`
    );
  } catch (error) {
    process.stderr.write(`${error.message}\n`);
    process.exitCode = 1;
  }
}

module.exports = { buildSummary, prepareIosRelease, resolveVersion };
