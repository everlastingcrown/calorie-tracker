const fs = require('node:fs');
const path = require('node:path');
const { describe, expect, it } = require('@jest/globals');

const workflow = fs.readFileSync(
  path.join(process.cwd(), '.github/workflows/release-ios.yml'),
  'utf8'
);
const appConfig = require('../../app.json');

describe('iOS GitHub Actions release workflow contract', () => {
  it('supports canonical tags, protected manual dry-runs, and PR smoke builds', () => {
    expect(workflow).toContain("'ios-v*.*.*'");
    expect(workflow).toContain('workflow_dispatch:');
    expect(workflow).toMatch(/^  pull_request:\n    paths:/m);
    expect(workflow).toContain('Manual iOS release dry-runs must be dispatched from main.');
    expect(workflow).toContain('git merge-base --is-ancestor');
  });

  it('mirrors resolve, verify, dry-build, and build-and-upload responsibilities', () => {
    for (const job of ['resolve:', 'verify:', 'dry-build:', 'build-and-upload:']) {
      expect(workflow).toContain(`  ${job}`);
    }
    for (const check of [
      'npm run lint',
      'npm run format:check',
      'npm run type-check',
      'npm test',
      'npx expo export --platform web',
    ]) {
      expect(workflow).toContain(check);
    }
    expect(workflow).toContain('runs-on: macos-latest');
    expect(workflow).toContain('npx expo prebuild --platform ios --clean');
  });

  it('keeps PR signing credential-free and release signing protected', () => {
    expect(workflow).toContain('Ad-hoc sign and package dry-run IPA');
    expect(workflow).toContain('codesign --force --sign - "$nested_code"');
    expect(workflow).toContain('codesign --force --sign - "$app"');
    expect(workflow).toContain('codesign --verify --deep --strict --verbose=2');
    expect(workflow).not.toContain('dry-run.p12');
    expect(workflow).not.toContain('DRY_RUN_KEYCHAIN');
    expect(workflow).not.toContain('DRY_RUN_IDENTITY');
    expect(workflow).toContain('environment: app-store-connect');
    for (const secret of [
      'IOS_SIGNING_CERTIFICATE_BASE64',
      'IOS_SIGNING_CERTIFICATE_PASSWORD',
      'IOS_PROVISIONING_PROFILE_BASE64',
      'IOS_TEAM_ID',
      'APP_STORE_CONNECT_API_KEY_ID',
      'APP_STORE_CONNECT_API_ISSUER_ID',
      'APP_STORE_CONNECT_API_KEY_BASE64',
    ]) {
      expect(workflow).toContain(secret);
    }
  });

  it('generates modular headers for AppCheckCore transitive dependencies', () => {
    const buildProperties = appConfig.expo.plugins.find(
      (plugin) => Array.isArray(plugin) && plugin[0] === 'expo-build-properties'
    );

    expect(buildProperties[1].ios.extraPods).toEqual(
      expect.arrayContaining([
        { name: 'GoogleUtilities', modular_headers: true },
        { name: 'RecaptchaInterop', modular_headers: true },
      ])
    );
  });

  it('records and uploads one immutable candidate only for tag releases', () => {
    expect(workflow.match(/xcodebuild -exportArchive/g)).toHaveLength(1);
    expect(workflow).toContain('recordIosCandidateArtifact.js');
    expect(workflow).toContain('xcrun altool --validate-app');
    expect(workflow).toContain('xcrun altool --upload-app');
    expect(workflow).toContain("if: needs.resolve.outputs.dry_run == 'false'");
    expect(workflow).toContain('softprops/action-gh-release@v2');
  });

  it('uses the shared release policy for notes and metadata', () => {
    expect(workflow).toContain('prepareIosRelease.js');
    expect(workflow).toContain('resolveIosReleaseTag.js');
    expect(workflow).toContain('ios-candidate.json');
  });
});
