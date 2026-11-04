const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const yaml = require('js-yaml');
const { execFileSync } = require('node:child_process');
const { prepareHotfix, resolveRef } = require('./release/hotfixRelease');
const { buildSummary } = require('./prepareAndroidRelease');

function run(command, args, env = process.env) {
  return execFileSync(command, args, {
    encoding: 'utf8',
    env,
    stdio: ['ignore', 'pipe', 'pipe'],
  }).trim();
}

function main(env = process.env) {
  const platform = env.RELEASE_PLATFORM;
  if (!['android', 'ios'].includes(platform)) throw new Error('Invalid platform.');
  const publish = env.DRY_RUN === 'false';
  if (publish && (!/^[a-f0-9]{40}$/.test(env.EXPECTED_SOURCE_SHA || '') || !env.RELEASE_VERSION)) {
    throw new Error(
      'Publishing requires expected_source_sha and release_version from the preview.'
    );
  }
  // Validate before passing to git fetch; no ref is interpreted as a command/option.
  if (!/^[A-Za-z0-9][A-Za-z0-9._/-]*$/.test(env.SOURCE_REF || '') || env.SOURCE_REF.includes('..'))
    throw new Error('Invalid source ref.');
  run('git', ['fetch', 'origin', env.SOURCE_REF]);
  const source = resolveRef('FETCH_HEAD');
  const result = prepareHotfix(platform, {
    'base-tag': env.BASE_TAG,
    'source-ref': source,
    'expected-source-sha': env.EXPECTED_SOURCE_SHA,
    'release-version': env.RELEASE_VERSION,
    repository: env.GITHUB_REPOSITORY,
  });
  fs.writeFileSync(env.NOTES_FILE, result.notes);
  fs.appendFileSync(
    env.GITHUB_STEP_SUMMARY,
    buildSummary(result, env.GITHUB_REPOSITORY).replace(
      'Android release preview',
      `${platform} hotfix preview`
    )
  );
  if (!publish) return result;
  if (!env.RELEASE_TAG_TOKEN)
    throw new Error('Publishing requires RELEASE_TAG_TOKEN for protected tag creation.');
  // A PAT tag push can execute workflows from the historical source. Refuse
  // publication until that source disables automatic candidate orchestration.
  const workflowPath = `.github/workflows/release-${platform}.yml`;
  let sourceWorkflow;
  try {
    sourceWorkflow = yaml.load(run('git', ['show', `${result.targetSha}:${workflowPath}`]));
  } catch {
    throw new Error(
      `Cannot inspect ${workflowPath} at the selected source; preview again after fixing the maintenance workflow.`
    );
  }
  const triggers = sourceWorkflow?.on;
  if (!triggers || typeof triggers !== 'object' || Array.isArray(triggers) || 'push' in triggers) {
    throw new Error(
      `Remove the push trigger from ${workflowPath} on the maintenance branch before publishing a hotfix. Keep workflow_dispatch, commit the change, then preview again and confirm the new source SHA. No tag was created.`
    );
  }
  let policy;
  if (platform === 'android') {
    try {
      policy = execFileSync('git', ['show', `${result.targetSha}:docs/privacy-policy.html`], {
        stdio: ['ignore', 'pipe', 'pipe'],
      });
    } catch {
      throw new Error(
        `Android hotfix source ${result.targetSha} lacks docs/privacy-policy.html; add the policy before publishing.`
      );
    }
  }
  run('git', ['config', 'user.name', 'github-actions[bot]']);
  run('git', ['config', 'user.email', '41898282+github-actions[bot]@users.noreply.github.com']);
  run('git', [
    'tag',
    '--annotate',
    result.tag,
    result.targetSha,
    '--message',
    `${platform} ${result.version}\n\nHotfix base: ${result.baseTag}`,
  ]);
  // Only tag creation needs the admin-backed token. Keep release creation and
  // main dispatch on GITHUB_TOKEN; the PAT needs no Actions permission.
  run('git', ['push', 'origin', `refs/tags/${result.tag}`], {
    ...env,
    GH_TOKEN: env.RELEASE_TAG_TOKEN,
  });
  // Never delete the tag on partial failure. Recovery dispatch uses this exact identity.
  let assetDir;
  try {
    const assets = [];
    if (policy !== undefined) {
      assetDir = fs.mkdtempSync(path.join(os.tmpdir(), 'hotfix-policy-'));
      const policyAsset = path.join(assetDir, `privacy-policy-${result.tag}.html`);
      fs.writeFileSync(policyAsset, policy);
      assets.push(policyAsset);
    }
    run('gh', [
      'release',
      'create',
      result.tag,
      '--repo',
      env.GITHUB_REPOSITORY,
      '--title',
      `${platform} ${result.version}`,
      '--notes-file',
      env.NOTES_FILE,
      '--prerelease',
      '--verify-tag',
      ...assets,
    ]);
    run('gh', [
      'workflow',
      'run',
      `release-${platform}.yml`,
      '--repo',
      env.GITHUB_REPOSITORY,
      '--ref',
      'main',
      '-f',
      'action=publish_hotfix',
      '-f',
      `release_tag=${result.tag}`,
      '-f',
      `expected_source_sha=${result.targetSha}`,
      '-f',
      `base_tag=${result.baseTag}`,
    ]);
  } catch (error) {
    const recovery = `Tag ${result.tag} is retained. Recover on main: gh workflow run release-${platform}.yml --ref main -f action=publish_hotfix -f release_tag=${result.tag} -f expected_source_sha=${result.targetSha} -f base_tag=${result.baseTag}. Check existing runs/store consumption first; never retag.`;
    fs.appendFileSync(env.GITHUB_STEP_SUMMARY, `\n${recovery}\n`);
    throw new Error(`${recovery}\n${error.message}`);
  } finally {
    if (assetDir) fs.rmSync(assetDir, { recursive: true, force: true });
  }
  return result;
}
if (require.main === module) {
  try {
    main();
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}
module.exports = { main };
