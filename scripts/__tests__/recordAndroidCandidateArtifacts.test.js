const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { describe, expect, it } = require('@jest/globals');

const {
  collectCandidateArtifacts,
  findReleaseAab,
  isR8Enabled,
} = require('../recordAndroidCandidateArtifacts');

function fixtureR8Config({ r8 = true } = {}) {
  return {
    expo: {
      plugins: [
        'expo-splash-screen',
        [
          'expo-build-properties',
          {
            android: {
              minSdkVersion: 26,
              enableMinifyInReleaseBuilds: r8,
              enableShrinkResourcesInReleaseBuilds: r8,
            },
          },
        ],
      ],
    },
  };
}

function makeFixture({ mapping = true, r8 = true } = {}) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'android-candidate-'));
  fs.mkdirSync(path.join(root, 'android/app/build/outputs/mapping/release'), { recursive: true });
  fs.mkdirSync(path.join(root, 'android/app/build/outputs/bundle/release'), { recursive: true });
  fs.writeFileSync(path.join(root, 'app.json'), JSON.stringify(fixtureR8Config({ r8 })));
  fs.writeFileSync(
    path.join(root, 'android/app/build/outputs/bundle/release/app-release.aab'),
    'fake-aab'
  );
  if (mapping) {
    fs.writeFileSync(
      path.join(root, 'android/app/build/outputs/mapping/release/mapping.txt'),
      'fake-mapping'
    );
  }
  return root;
}

describe('recordAndroidCandidateArtifacts', () => {
  it('detects R8 enablement from expo-build-properties', () => {
    const root = makeFixture();
    expect(isR8Enabled(root)).toBe(true);
    fs.rmSync(root, { recursive: true, force: true });

    const noR8 = makeFixture({ r8: false });
    expect(isR8Enabled(noR8)).toBe(false);
    fs.rmSync(noR8, { recursive: true, force: true });
  });

  it('finds the release AAB under android/app/build', () => {
    const root = makeFixture();
    expect(findReleaseAab(root)).toBe(
      path.join(root, 'android/app/build/outputs/bundle/release/app-release.aab')
    );
    fs.rmSync(root, { recursive: true, force: true });
  });

  it('archives the mapping checksum when R8 is enabled and mapping exists', () => {
    const root = makeFixture();
    const candidate = collectCandidateArtifacts({ projectRoot: root });
    expect(candidate.mappingSha256).toMatch(/^[a-f0-9]{64}$/);
    expect(candidate.aabSha256).toMatch(/^[a-f0-9]{64}$/);
    expect(candidate.r8Enabled).toBe(true);
    fs.rmSync(root, { recursive: true, force: true });
  });

  it('fails when R8 is enabled but the mapping is absent', () => {
    const root = makeFixture({ mapping: false });
    expect(() => collectCandidateArtifacts({ projectRoot: root })).toThrow(
      /R8 is enabled but the release mapping is missing/
    );
    fs.rmSync(root, { recursive: true, force: true });
  });

  it('passes without a mapping when R8 is disabled', () => {
    const root = makeFixture({ mapping: false, r8: false });
    const candidate = collectCandidateArtifacts({ projectRoot: root });
    expect(candidate.mappingSha256).toBeNull();
    expect(candidate.r8Enabled).toBe(false);
    fs.rmSync(root, { recursive: true, force: true });
  });

  it('rejects the candidate when no release AAB is produced', () => {
    const root = makeFixture();
    fs.rmSync(path.join(root, 'android/app/build/outputs/bundle/release'), {
      recursive: true,
      force: true,
    });
    expect(() => collectCandidateArtifacts({ projectRoot: root })).toThrow(
      /No release AAB was produced/
    );
    fs.rmSync(root, { recursive: true, force: true });
  });
});
