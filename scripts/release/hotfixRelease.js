const { execFileSync } = require('node:child_process');
const semver = require('semver');
const common = require('./releaseCommon');

function git(args) {
  return execFileSync('git', args, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim();
}

function resolveRef(ref) {
  if (!ref || !/^[A-Za-z0-9][A-Za-z0-9._/-]*$/.test(ref) || ref.includes('..')) {
    throw new Error('Invalid source ref. Use a branch name or full commit SHA.');
  }
  return git(['rev-parse', '--verify', '--end-of-options', `${ref}^{commit}`]);
}

function requireAncestor(base, source) {
  try {
    git(['merge-base', '--is-ancestor', base, source]);
  } catch {
    throw new Error(`${source} is not a descendant of ${base}.`);
  }
}

function storeIdentity(platform, tag) {
  return platform === 'android'
    ? require('../resolveAndroidReleaseTag').resolveAndroidReleaseTag(tag).versionCode
    : require('../resolveIosReleaseTag').resolveIosReleaseTag(tag).buildNumber;
}

function platformTags(platform) {
  return git(['tag', '--list', `${platform}-v*`])
    .split('\n')
    .filter(Boolean)
    .filter((tag) => {
      try {
        common.parseCanonicalReleaseTag(tag, platform);
        return true;
      } catch {
        return false;
      }
    });
}

function assertAdvancingVersion(platform, version, tags) {
  storeIdentity(platform, `${platform}-v${version}`);
  for (const tag of tags) {
    if (!semver.gt(version, common.parseCanonicalReleaseTag(tag, platform).version)) {
      throw new Error(
        `Version ${version} does not advance ${tag}. Choose a higher store-compatible release_version for this source.`
      );
    }
  }
}

function prepareHotfix(platform, options) {
  const baseTag = options['base-tag'];
  const base = common.parseCanonicalReleaseTag(baseTag ?? '', platform).version;
  const baseSha = resolveRef(`refs/tags/${baseTag}`);
  const targetSha = resolveRef(options['source-ref'] || options.target);
  requireAncestor(baseSha, targetSha);
  if (baseSha === targetSha) throw new Error('Hotfix source is unchanged from base tag.');
  const expected = options['expected-source-sha'];
  if (expected && (!/^[a-f0-9]{40}$/.test(expected) || expected !== targetSha)) {
    throw new Error('Source moved since preview; preview again and confirm the full source SHA.');
  }
  const tags = platformTags(platform);
  const line = tags
    .map((tag) => common.parseCanonicalReleaseTag(tag, platform).version)
    .filter(
      (version) =>
        semver.major(version) === semver.major(base) && semver.minor(version) === semver.minor(base)
    )
    .sort(semver.rcompare);
  const version = options['release-version'] || semver.inc(line[0] || base, 'patch');
  common.parseCanonicalReleaseTag(`${platform}-v${version}`, platform);
  if (options.tag && options.tag !== `${platform}-v${version}`)
    throw new Error('Hotfix release tag does not match release version.');
  const tag = `${platform}-v${version}`;
  if (!options.tag && tags.includes(tag)) throw new Error(`Release tag ${tag} already exists.`);
  assertAdvancingVersion(
    platform,
    version,
    tags.filter((candidate) => candidate !== options.tag)
  );
  const commits = common.analyzeCommits(
    common.parseGitLog(git(['log', '--format=%H%x00%B%x00', `${baseSha}..${targetSha}`]))
  );
  // Every patch commit is included, even when its message is not conventional.
  const notesCommits = commits.map((commit) => ({
    ...commit,
    type:
      common.RELEASE_TYPES.has(commit.type) || common.CHORE_TYPES.has(commit.type)
        ? commit.type
        : 'fix',
  }));
  const notes = common.buildNotes(notesCommits, {
    pullRequest: (number) => `https://github.com/${options.repository}/pull/${number}`,
    commit: (sha) => `https://github.com/${options.repository}/commit/${sha}`,
  });
  return {
    bump: 'patch',
    commits,
    notes,
    previousTag: baseTag,
    baseTag,
    targetSha,
    version,
    tag,
    storeIdentity: storeIdentity(platform, tag),
  };
}

module.exports = {
  git,
  resolveRef,
  requireAncestor,
  prepareHotfix,
  platformTags,
  assertAdvancingVersion,
  storeIdentity,
};
