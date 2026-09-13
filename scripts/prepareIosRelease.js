const fs = require('node:fs');
const { execFileSync } = require('node:child_process');
const {
  buildNotes,
  bumpRank,
  commitBump,
  nextVersion,
  parseCanonicalReleaseTag,
  parseGitLog,
  releaseCommits,
} = require('./release/releaseCommon');

function git(args) {
  return execFileSync('git', args, { encoding: 'utf8' }).trim();
}

function prepareIosRelease({ tag, target = tag, repository }) {
  const { version } = parseCanonicalReleaseTag(tag, 'ios');
  const targetSha = git(['rev-parse', `${target}^{commit}`]);
  const tags = git([
    'tag',
    '--merged',
    targetSha,
    '--list',
    'ios-v*.*.*',
    '--sort=-version:refname',
  ])
    .split('\n')
    .filter(Boolean);
  const previousTag = tags.find((candidate) => candidate !== tag) ?? null;
  const range = previousTag ? `${previousTag}..${targetSha}` : targetSha;
  const commits = releaseCommits(
    parseGitLog(execFileSync('git', ['log', '--format=%H%x00%B%x00', range], { encoding: 'utf8' }))
  );
  if (commits.length === 0) throw new Error(`No conventional commits found in ${range}.`);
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
  const expectedVersion = nextVersion(previousTag, bump, 'ios');
  if (version !== expectedVersion) {
    throw new Error(
      `Expected ios-v${expectedVersion} from ${previousTag ?? 'the initial release'}, received ${tag}.`
    );
  }
  const links = {
    pullRequest: (number) => `https://github.com/${repository}/pull/${number}`,
    commit: (hash) => `https://github.com/${repository}/commit/${hash}`,
  };
  return { bump, notes: buildNotes(commits, links), previousTag, targetSha, version };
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
    for (const required of ['tag', 'repository', 'notes-file']) {
      if (!options[required]) throw new Error(`Missing --${required}.`);
    }
    const result = prepareIosRelease({
      tag: options.tag,
      target: options.target ?? options.tag,
      repository: options['repository'],
    });
    fs.writeFileSync(options['notes-file'], result.notes);
    if (options['summary-file']) {
      fs.writeFileSync(
        options['summary-file'],
        `## iOS release preview\n\n| Previous tag | Next tag | Target commit | Resolved bump |\n| --- | --- | --- | --- |\n| ${result.previousTag ?? 'none (initial release)'} | **${options.tag}** | \`${result.targetSha.slice(0, 12)}\` | **${result.bump}** |\n\n${result.notes}`
      );
    }
    process.stdout.write(
      `version=${result.version}\nbump=${result.bump}\ntarget_sha=${result.targetSha}\nprevious_tag=${result.previousTag ?? ''}\nnotes_file=${options['notes-file']}\nsummary_file=${options['summary-file'] ?? ''}\n`
    );
  } catch (error) {
    process.stderr.write(`${error.message}\n`);
    process.exitCode = 1;
  }
}

module.exports = { prepareIosRelease };
