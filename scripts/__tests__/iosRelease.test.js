const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { describe, expect, it } = require('@jest/globals');
const { buildCandidateMetadata, buildNotes, nextVersion } = require('../release/releaseCommon');
const { resolveIosReleaseTag } = require('../resolveIosReleaseTag');

describe('shared iOS release helpers', () => {
  it('resolves a canonical tag to a stable iOS build number', () => {
    expect(resolveIosReleaseTag('ios-v1.2.3')).toEqual({ version: '1.2.3', buildNumber: '1.2.3' });
    expect(() => resolveIosReleaseTag('android-v1.2.3')).toThrow('Expected ios-v');
    expect(() => resolveIosReleaseTag('ios-v1.2.3-beta.1')).toThrow('canonical SemVer');
  });

  it('shares semantic version bumps and renders GitHub release links', () => {
    expect(nextVersion('ios-v1.2.3', 'minor', 'ios')).toBe('1.3.0');
    const notes = buildNotes(
      [{ hash: 'a'.repeat(40), type: 'feat', subject: 'ship iOS (#42)', breaking: false }],
      {
        pullRequest: (number) => `https://github.com/example/app/pull/${number}`,
        commit: (hash) => `https://github.com/example/app/commit/${hash}`,
      }
    );
    expect(notes).toContain('[#42](https://github.com/example/app/pull/42)');
    expect(notes).toContain('https://github.com/example/app/commit/');
  });

  it('records platform-neutral artifact identity and checksum fields', () => {
    const artifactPath = path.join(os.tmpdir(), `candidate-${process.pid}.ipa`);
    fs.writeFileSync(artifactPath, 'signed candidate');
    const metadata = buildCandidateMetadata({
      artifactPath,
      platform: 'ios',
      version: '1.2.3',
      buildNumber: '1.2.3',
      commitSha: 'b'.repeat(40),
    });
    fs.unlinkSync(artifactPath);
    expect(metadata).toMatchObject({
      platform: 'ios',
      version: '1.2.3',
      buildNumber: '1.2.3',
      commitSha: 'b'.repeat(40),
      artifact: path.basename(artifactPath),
    });
    expect(metadata.sha256).toMatch(/^[a-f0-9]{64}$/);
  });
});
