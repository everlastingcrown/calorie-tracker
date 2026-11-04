const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { execFileSync, spawnSync } = require('node:child_process');
const { beforeEach, afterEach, describe, expect, it } = require('@jest/globals');
const root = process.cwd();
let dir;

// Keep runner release inputs and output files out of temporary repository fixtures.
function releaseEnv(overrides = {}, inherited = process.env) {
  const env = { ...inherited };
  for (const key of [
    'BASE_TAG',
    'SOURCE_REF',
    'EXPECTED_SOURCE_SHA',
    'RELEASE_VERSION',
    'RELEASE_PLATFORM',
    'RELEASE_TAG',
    'RELEASE_TAG_TOKEN',
    'RELEASE_ACTION',
    'DRY_RUN',
    'NOTES_FILE',
    'GITHUB_OUTPUT',
    'GITHUB_STEP_SUMMARY',
    'FAIL_DISPATCH',
    'GH_LOG',
  ]) {
    delete env[key];
  }
  return { ...env, ...overrides };
}
function git(...args) {
  return execFileSync('git', args, {
    cwd: dir,
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'pipe'],
  }).trim();
}
function commit(message) {
  fs.writeFileSync(path.join(dir, 'file'), message);
  git('add', '.');
  git('commit', '-m', message);
  return git('rev-parse', 'HEAD');
}
function prepare(platform, extra = []) {
  return spawnSync(
    process.execPath,
    [
      path.join(root, `scripts/prepare${platform === 'android' ? 'Android' : 'Ios'}Release.js`),
      '--target',
      'fix-branch',
      '--mode',
      'hotfix',
      '--base-tag',
      `${platform}-v1.2.3`,
      '--repository',
      'example/app',
      '--notes-file',
      path.join(dir, 'notes.md'),
      '--summary-file',
      path.join(dir, 'summary.md'),
      ...extra,
    ],
    { cwd: dir, encoding: 'utf8', env: releaseEnv() }
  );
}
beforeEach(() => {
  dir = fs.mkdtempSync(path.join(os.tmpdir(), 'hotfix-release-'));
  git('init', '-b', 'main');
  git('config', 'user.name', 'Test');
  git('config', 'user.email', 'test@example.com');
  fs.mkdirSync(path.join(dir, 'docs'));
  fs.writeFileSync(path.join(dir, 'docs/privacy-policy.html'), '<p>Released policy</p>\n\n');
  fs.mkdirSync(path.join(dir, '.github/workflows'), { recursive: true });
  for (const platform of ['android', 'ios']) {
    fs.writeFileSync(
      path.join(dir, `.github/workflows/release-${platform}.yml`),
      'on:\n  workflow_dispatch:\n'
    );
  }
  commit('feat: released app');
  git('tag', 'android-v1.2.3');
  git('tag', 'ios-v1.2.3');
  commit('feat: unrelated main feature');
  git('update-ref', 'refs/remotes/origin/main', 'HEAD');
  git('checkout', '-b', 'fix-branch', 'android-v1.2.3');
  commit('fix: isolated patch');
});
afterEach(() => fs.rmSync(dir, { recursive: true, force: true }));
describe.each(['android', 'ios'])('%s isolated hotfix policy', (platform) => {
  it('selects only the off-main fix and shows immutable preview evidence', () => {
    const result = prepare(platform);
    expect(result.status).toBe(0);
    expect(result.stdout).toContain(`tag=${platform}-v1.2.4`);
    expect(result.stdout).toContain(`target_sha=${git('rev-parse', 'fix-branch')}`);
    const notes = fs.readFileSync(path.join(dir, 'notes.md'), 'utf8');
    expect(notes).toContain('isolated patch');
    expect(notes).not.toContain('unrelated');
    expect(fs.readFileSync(path.join(dir, 'summary.md'), 'utf8')).toContain(
      git('rev-parse', 'fix-branch')
    );
    expect(git('tag', '--list', `${platform}-v1.2.4`)).toBe('');
  });
  it.each([
    ['--base-tag', 'missing-v1.2.3'],
    ['--base-tag', 'android-v01.2.3'],
    ['--source-ref', '--upload-pack=evil'],
    ['--source-ref', 'absent'],
    ['--source-ref', 'main..fix-branch'],
    ['--source-ref', 'android-v1.2.3'],
    ['--expected-source-sha', 'a'.repeat(40)],
    ['--release-version', '1.2.4-beta.1'],
    ['--release-version', '1.2.2'],
  ])('rejects invalid or unsafe selection %s %s', (key, value) => {
    expect(prepare(platform, [key, value]).status).not.toBe(0);
  });
  it('rejects wrong-platform, absent base and non-descendant source', () => {
    const other = platform === 'ios' ? 'android' : 'ios';
    expect(prepare(platform, ['--base-tag', `${other}-v1.2.3`]).status).not.toBe(0);
    expect(prepare(platform, ['--base-tag', `${platform}-v9.9.9`]).status).not.toBe(0);
    git('checkout', '--orphan', 'unrelated');
    commit('fix: unrelated tree');
    expect(prepare(platform, ['--source-ref', 'unrelated']).status).not.toBe(0);
  });
  it('allocates consecutive patches, rejects collisions and permits a higher label for old source', () => {
    git('tag', `${platform}-v1.2.4`);
    expect(prepare(platform).stdout).toContain(`tag=${platform}-v1.2.5`);
    expect(prepare(platform, ['--release-version', '1.2.4']).stderr).toContain('already exists');
    git('tag', `${platform}-v2.0.0`, 'main');
    expect(prepare(platform).stderr).toContain('does not advance');
    expect(prepare(platform, ['--release-version', '2.0.1']).stdout).toContain(
      `tag=${platform}-v2.0.1`
    );
  });
  it('validates exactly the selected hotfix tag for publication and promotion', () => {
    const sha = git('rev-parse', 'fix-branch');
    git('tag', '-a', `${platform}-v1.2.4`, '-m', `Hotfix base: ${platform}-v1.2.3`);
    function resolve(extra = {}) {
      return spawnSync(process.execPath, [path.join(root, 'scripts/resolveReleaseSource.js')], {
        cwd: dir,
        encoding: 'utf8',
        env: releaseEnv({
          RELEASE_PLATFORM: platform,
          RELEASE_TAG: `${platform}-v1.2.4`,
          GITHUB_EVENT_NAME: 'workflow_dispatch',
          GITHUB_REF: 'refs/heads/main',
          EXPECTED_SOURCE_SHA: sha,
          RELEASE_ACTION: 'publish_hotfix',
          GITHUB_OUTPUT: path.join(dir, 'outputs'),
          ...extra,
        }),
      });
    }
    expect(resolve().status).toBe(0);
    expect(fs.readFileSync(path.join(dir, 'outputs'), 'utf8')).toContain(`source_sha=${sha}`);
    expect(resolve({ EXPECTED_SOURCE_SHA: 'b'.repeat(40) }).status).not.toBe(0);
    expect(resolve({ EXPECTED_SOURCE_SHA: '' }).status).not.toBe(0);
    expect(resolve({ GITHUB_REF: 'refs/heads/fix-branch' }).status).not.toBe(0);
    expect(resolve({ GITHUB_EVENT_NAME: 'push' }).status).not.toBe(0);
    expect(resolve({ RELEASE_ACTION: 'promote_production', EXPECTED_SOURCE_SHA: '' }).status).toBe(
      0
    );
  });
  it('previews without writes, publishes exactly one immutable candidate, and retains tags on dispatch failure', () => {
    const remote = path.join(dir, 'remote.git');
    git('clone', '--bare', dir, remote);
    git('remote', 'add', 'origin', remote);
    fs.writeFileSync(
      path.join(remote, 'hooks/pre-receive'),
      `#!${process.execPath}\nrequire('node:fs').writeFileSync(${JSON.stringify(path.join(dir, 'push-token'))}, process.env.GH_TOKEN);\n`,
      { mode: 0o755 }
    );
    const bin = path.join(dir, 'bin');
    fs.mkdirSync(bin);
    const log = path.join(dir, 'gh.log');
    fs.writeFileSync(
      path.join(bin, 'gh'),
      `#!${process.execPath}\nconst fs=require('node:fs');const args=process.argv.slice(2);fs.appendFileSync(process.env.GH_LOG+'.tokens',process.env.GH_TOKEN+'\\n');fs.appendFileSync(process.env.GH_LOG,JSON.stringify(args)+'\\n');if(args[0]==='release' && args.at(-1).endsWith('.html'))fs.copyFileSync(args.at(-1),process.env.GH_LOG+'.policy');if(process.env.FAIL_DISPATCH==='true' && args[0]==='workflow')process.exit(1);\n`,
      { mode: 0o755 }
    );
    const sha = git('rev-parse', 'fix-branch');
    // The orchestration checkout can carry a different policy from the app source.
    fs.writeFileSync(path.join(dir, 'docs/privacy-policy.html'), '<p>Unrelated main policy</p>');
    function create(extra = {}) {
      return spawnSync(process.execPath, [path.join(root, 'scripts/createHotfixRelease.js')], {
        cwd: dir,
        encoding: 'utf8',
        env: releaseEnv({
          PATH: bin + path.delimiter + process.env.PATH,
          RELEASE_PLATFORM: platform,
          DRY_RUN: 'true',
          RELEASE_TAG_TOKEN: 'test-tag-token',
          BASE_TAG: `${platform}-v1.2.3`,
          SOURCE_REF: 'fix-branch',
          GITHUB_REPOSITORY: 'example/app',
          NOTES_FILE: path.join(dir, 'notes.md'),
          GITHUB_STEP_SUMMARY: path.join(dir, 'summary.md'),
          GH_LOG: log,
          GH_TOKEN: 'test-workflow-token',
          ...extra,
        }),
      });
    }
    expect(create().status).toBe(0);
    expect(git('tag', '--list', `${platform}-v1.2.4`)).toBe('');
    expect(fs.existsSync(log)).toBe(false);
    expect(create({ DRY_RUN: 'false' }).status).not.toBe(0);
    expect(
      create({
        DRY_RUN: 'false',
        EXPECTED_SOURCE_SHA: sha,
        RELEASE_VERSION: '1.2.4',
        RELEASE_TAG_TOKEN: '',
      }).stderr
    ).toContain('requires RELEASE_TAG_TOKEN');
    const result = create({
      DRY_RUN: 'false',
      RELEASE_TAG_TOKEN: 'test-tag-token',
      EXPECTED_SOURCE_SHA: sha,
      RELEASE_VERSION: '1.2.4',
      FAIL_DISPATCH: 'true',
    });
    expect(result.status).not.toBe(0);
    expect(result.stderr).toContain('is retained');
    expect(git('rev-parse', `${platform}-v1.2.4^{commit}`)).toBe(sha);
    const calls = fs
      .readFileSync(log, 'utf8')
      .trim()
      .split('\n')
      .map((line) => JSON.parse(line));
    expect(calls.filter((args) => args[0] === 'workflow')).toHaveLength(1);
    const policyAsset = calls[0].find((arg) => arg.endsWith('.html'));
    if (platform === 'android') {
      expect(path.basename(policyAsset)).toBe('privacy-policy-android-v1.2.4.html');
      expect(fs.readFileSync(`${log}.policy`, 'utf8')).toBe('<p>Released policy</p>\n\n');
      expect(fs.existsSync(policyAsset)).toBe(false);
    } else {
      expect(policyAsset).toBeUndefined();
      expect(fs.existsSync(`${log}.policy`)).toBe(false);
    }
    expect(fs.readFileSync(path.join(dir, 'push-token'), 'utf8')).toBe('test-tag-token');
    expect(fs.readFileSync(`${log}.tokens`, 'utf8').trim().split('\n')).toEqual([
      'test-workflow-token',
      'test-workflow-token',
    ]);
    expect(calls[1]).toContain('action=publish_hotfix');
    expect(calls[1]).toContain(`expected_source_sha=${sha}`);
    expect(
      create({ DRY_RUN: 'false', EXPECTED_SOURCE_SHA: sha, RELEASE_VERSION: '1.2.4' }).stderr
    ).toContain('already exists');
    expect(fs.readFileSync(log, 'utf8').trim().split('\n')).toHaveLength(2);
  });

  it.each([
    'on:\n  push:\n    tags: ["*"]\n',
    'on: [push, workflow_dispatch]\n',
    'on: push\n',
    'on: [\n',
    '',
  ])('rejects unsafe historical workflow %s before creating any tag', (workflow) => {
    fs.writeFileSync(path.join(dir, `.github/workflows/release-${platform}.yml`), workflow);
    const sha = commit('fix: unsafe historical workflow');
    const remote = path.join(dir, 'remote.git');
    git('clone', '--bare', dir, remote);
    git('remote', 'add', 'origin', remote);
    const result = spawnSync(
      process.execPath,
      [path.join(root, 'scripts/createHotfixRelease.js')],
      {
        cwd: dir,
        encoding: 'utf8',
        env: releaseEnv({
          RELEASE_PLATFORM: platform,
          DRY_RUN: 'false',
          RELEASE_TAG_TOKEN: 'test-tag-token',
          BASE_TAG: `${platform}-v1.2.3`,
          SOURCE_REF: 'fix-branch',
          EXPECTED_SOURCE_SHA: sha,
          RELEASE_VERSION: '1.2.4',
          GITHUB_REPOSITORY: 'example/app',
          NOTES_FILE: path.join(dir, 'notes.md'),
          GITHUB_STEP_SUMMARY: path.join(dir, 'summary.md'),
        }),
      }
    );
    expect(result.status).not.toBe(0);
    expect(result.stderr).toMatch(/Remove the push trigger|Cannot inspect/);
    expect(git('tag', '--list', `${platform}-v1.2.4`)).toBe('');
    expect(git('ls-remote', '--tags', 'origin', `${platform}-v1.2.4`)).toBe('');
  });

  it('normal preparation still resolves main conventional bumps and rejects off-main fixes', () => {
    const result = prepare(platform, ['--mode', 'normal', '--target', 'main']);
    expect(result.status).toBe(0);
    expect(result.stdout).toContain(`tag=${platform}-v1.3.0`);
    expect(prepare(platform, ['--mode', 'normal']).stderr).toContain('not reachable from main');
  });
});

it('requires an Android source policy before creating a tag or release', () => {
  fs.unlinkSync(path.join(dir, 'docs/privacy-policy.html'));
  const sha = commit('fix: historical source without a policy');
  fs.writeFileSync(path.join(dir, 'docs/privacy-policy.html'), '<p>Checkout policy</p>');
  const remote = path.join(dir, 'remote.git');
  git('clone', '--bare', dir, remote);
  git('remote', 'add', 'origin', remote);
  const result = spawnSync(process.execPath, [path.join(root, 'scripts/createHotfixRelease.js')], {
    cwd: dir,
    encoding: 'utf8',
    env: releaseEnv({
      RELEASE_PLATFORM: 'android',
      DRY_RUN: 'false',
      RELEASE_TAG_TOKEN: 'test-tag-token',
      BASE_TAG: 'android-v1.2.3',
      SOURCE_REF: 'fix-branch',
      EXPECTED_SOURCE_SHA: sha,
      RELEASE_VERSION: '1.2.4',
      GITHUB_REPOSITORY: 'example/app',
      NOTES_FILE: path.join(dir, 'notes.md'),
      GITHUB_STEP_SUMMARY: path.join(dir, 'summary.md'),
    }),
  });
  expect(result.status).not.toBe(0);
  expect(result.stderr).toContain(`source ${sha} lacks docs/privacy-policy.html`);
  expect(git('tag', '--list', 'android-v1.2.4')).toBe('');
  expect(git('ls-remote', '--tags', 'origin', 'android-v1.2.4')).toBe('');
});

it('isolates fixture inputs and output files from the publishing environment', () => {
  const inherited = {
    PATH: '/test/bin',
    NODE_PATH: '/test/node_modules',
    BASE_TAG: 'android-v9.9.9',
    EXPECTED_SOURCE_SHA: 'a'.repeat(40),
    RELEASE_VERSION: '9.9.10',
    GITHUB_OUTPUT: '/runner/output',
    GITHUB_STEP_SUMMARY: '/runner/summary',
  };
  expect(releaseEnv({}, inherited)).toEqual({
    PATH: '/test/bin',
    NODE_PATH: '/test/node_modules',
  });
  expect(releaseEnv({ BASE_TAG: 'ios-v1.2.3' }, inherited).BASE_TAG).toBe('ios-v1.2.3');
  expect(inherited.BASE_TAG).toBe('android-v9.9.9');
});
