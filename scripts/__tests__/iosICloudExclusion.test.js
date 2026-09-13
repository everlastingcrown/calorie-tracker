const fs = require('node:fs');
const path = require('node:path');
const { describe, expect, it } = require('@jest/globals');

const appConfig = require('../../app.json');
const root = process.cwd();
const verifier = fs.readFileSync(path.join(root, 'scripts/verifyIosICloudExclusion.sh'), 'utf8');
const releaseWorkflow = fs.readFileSync(
  path.join(root, '.github/workflows/release-ios.yml'),
  'utf8'
);
const simulatorWorkflow = fs.readFileSync(
  path.join(root, '.github/workflows/build-ios-simulator.yml'),
  'utf8'
);

describe('iOS iCloud capability exclusion', () => {
  it('has no app config, native module, service, or Settings surface for iCloud backup', () => {
    expect(appConfig.expo.plugins).not.toContain('./scripts/withICloudBackup');
    expect(appConfig.expo.extra).not.toHaveProperty('iCloud');
    for (const removedPath of [
      'modules/icloud-backup',
      'scripts/withICloudBackup.js',
      'src/services/icloud',
      'src/components/settings/ICloudBackupSection.tsx',
    ]) {
      expect(fs.existsSync(path.join(root, removedPath))).toBe(false);
    }
  });

  it('rejects every iCloud entitlement and native backup artifact', () => {
    for (const prohibitedValue of [
      'com.apple.developer.icloud-container-identifiers',
      'com.apple.developer.ubiquity-container-identifiers',
      'com.apple.developer.icloud-services',
      'com.apple.developer.ubiquity-kvstore-identifier',
      'NSUbiquitousContainers',
      '*icloudbackup*',
    ]) {
      expect(verifier).toContain(prohibitedValue);
    }
  });

  it('checks generated and built artifacts in dry, signed, and simulator workflows', () => {
    expect(releaseWorkflow.match(/verifyIosICloudExclusion.sh/g)).toHaveLength(4);
    expect(simulatorWorkflow.match(/verifyIosICloudExclusion.sh/g)).toHaveLength(2);
  });
});
