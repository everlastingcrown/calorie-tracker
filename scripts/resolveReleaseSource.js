const semver = require('semver');
const fs = require('node:fs');
const { git, resolveRef, requireAncestor, storeIdentity } = require('./release/hotfixRelease');
const {
  parseCanonicalReleaseTag,
  analyzeCommits,
  parseGitLog,
  buildNotes,
} = require('./release/releaseCommon');

function resolveSource(env = process.env) {
  const platform = env.RELEASE_PLATFORM;
  const tag = env.RELEASE_TAG;
  parseCanonicalReleaseTag(tag, platform);
  const buildIdentity = storeIdentity(platform, tag);
  const sourceSha = resolveRef(`refs/tags/${tag}`);
  const action = env.RELEASE_ACTION || 'validate';
  const publish = action === 'publish_hotfix';
  if (env.GITHUB_EVENT_NAME === 'workflow_dispatch' && env.GITHUB_REF !== 'refs/heads/main')
    throw new Error('Manual release actions must be dispatched from main.');
  if (!['validate', 'publish_hotfix', 'promote_external', 'promote_production'].includes(action))
    throw new Error('Invalid candidate action.');
  const annotation = git(['for-each-ref', '--format=%(contents)', `refs/tags/${tag}`]);
  const recordedBase = /^Hotfix base: (.+)$/m.exec(annotation)?.[1];
  const baseTag = env.BASE_TAG || recordedBase || '';
  if (env.EXPECTED_SOURCE_SHA && env.EXPECTED_SOURCE_SHA !== sourceSha)
    throw new Error('Tag source SHA does not match expected_source_sha.');
  if (publish && (!/^[a-f0-9]{40}$/.test(env.EXPECTED_SOURCE_SHA || '') || !baseTag))
    throw new Error('Hotfix publication requires full expected_source_sha and base_tag.');
  if (baseTag) {
    parseCanonicalReleaseTag(baseTag, platform);
    if (recordedBase && recordedBase !== baseTag)
      throw new Error('Base tag does not match immutable tag annotation.');
    if (
      !semver.gt(
        parseCanonicalReleaseTag(tag, platform).version,
        parseCanonicalReleaseTag(baseTag, platform).version
      )
    )
      throw new Error('Hotfix release version must advance the base tag.');
    const baseSha = resolveRef(`refs/tags/${baseTag}`);
    requireAncestor(baseSha, sourceSha);
    if (baseSha === sourceSha) throw new Error('Hotfix source is unchanged from base tag.');
    if (env.GITHUB_EVENT_NAME === 'push')
      throw new Error('Hotfix tags must use main orchestration dispatch.');
  } else {
    requireAncestor(sourceSha, resolveRef('origin/main'));
  }
  const orchestrationSha = resolveRef('HEAD');
  const result = {
    source_sha: sourceSha,
    base_tag: baseTag,
    release_tag: tag,
    orchestration_sha: orchestrationSha,
  };
  if (env.GITHUB_OUTPUT)
    fs.appendFileSync(
      env.GITHUB_OUTPUT,
      Object.entries(result)
        .map(([k, v]) => `${k}=${v}\n`)
        .join('')
    );
  if (env.GITHUB_STEP_SUMMARY)
    fs.appendFileSync(
      env.GITHUB_STEP_SUMMARY,
      `\nRelease: ${tag}\n\nSource SHA: ${sourceSha}\n\nBase: ${baseTag || 'main'}\n\nStore identity: ${buildIdentity}\n\nOrchestration SHA: ${orchestrationSha}; run: ${env.GITHUB_RUN_ID}\n`
    );
  if (baseTag && platform === 'ios') {
    const commits = analyzeCommits(
      parseGitLog(git(['log', '--format=%H%x00%B%x00', `${baseTag}..${sourceSha}`]))
    ).map((c) => ({ ...c, type: 'fix' }));
    fs.writeFileSync(
      'release-notes.md',
      buildNotes(commits, {
        pullRequest: (n) => `https://github.com/${env.GITHUB_REPOSITORY}/pull/${n}`,
        commit: (sha) => `https://github.com/${env.GITHUB_REPOSITORY}/commit/${sha}`,
      })
    );
  }
  return result;
}
if (require.main === module) {
  try {
    resolveSource();
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}
module.exports = { resolveSource };
