const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const { describe, expect, it } = require('@jest/globals');
const { checkCompatibility } = require('../checkReleaseSourceCompatibility');
const root = process.cwd();
describe('candidate app-source identity', () => {
  it.each(['ios', 'android'])(
    'records %s source separately from orchestration and checksums the actual artifact',
    (platform) => {
      const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'candidate-metadata-'));
      try {
        fs.writeFileSync(path.join(dir, 'app.json'), JSON.stringify({ expo: { plugins: [] } }));
        const ipa = path.join(dir, 'app.ipa');
        fs.writeFileSync(ipa, 'selected-source-ipa');
        const aabDir = path.join(dir, 'android/app/build/outputs/bundle/release');
        fs.mkdirSync(aabDir, { recursive: true });
        fs.writeFileSync(path.join(aabDir, 'app-release.aab'), 'selected-source-aab');
        const script =
          platform === 'ios'
            ? 'recordIosCandidateArtifact.js'
            : 'recordAndroidCandidateArtifacts.js';
        const source = 'a'.repeat(40),
          orchestration = 'b'.repeat(40);
        const result = spawnSync(process.execPath, [path.join(root, 'scripts', script)], {
          cwd: dir,
          encoding: 'utf8',
          env: {
            ...process.env,
            SOURCE_SHA: source,
            GITHUB_SHA: orchestration,
            ORCHESTRATION_SHA: orchestration,
            BASE_TAG: `${platform}-v1.2.3`,
            RELEASE_TAG: `${platform}-v1.2.4`,
            RELEASE_VERSION: '1.2.4',
            VERSION: '1.2.4',
            VERSION_CODE: '10020041',
            IOS_BUILD_NUMBER: '1.2.4',
            IPA_PATH: ipa,
          },
        });
        expect(result.status).toBe(0);
        const metadata = JSON.parse(
          fs.readFileSync(path.join(dir, `${platform}-candidate.json`), 'utf8')
        );
        expect(metadata).toMatchObject({
          sourceSha: source,
          orchestrationSha: orchestration,
          baseTag: `${platform}-v1.2.3`,
          releaseTag: `${platform}-v1.2.4`,
        });
        expect(metadata.sha256).toMatch(/^[a-f0-9]{64}$/);
      } finally {
        fs.rmSync(dir, { recursive: true, force: true });
      }
    }
  );
  it('fails historical sources missing required native integration with a compatibility requirement', () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'source-compatibility-'));
    try {
      for (const platform of ['android', 'ios'])
        expect(() => checkCompatibility(platform, dir)).toThrow(
          'Cherry-pick the required build integration'
        );
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });
});
