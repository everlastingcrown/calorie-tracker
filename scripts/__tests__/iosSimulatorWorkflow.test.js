const fs = require('node:fs');
const path = require('node:path');
const { describe, expect, it } = require('@jest/globals');
const { readInstalledContract } = require('../checkExpoIosBuildOnlyContract');

const workflow = fs.readFileSync(
  path.join(process.cwd(), '.github/workflows/build-ios-simulator.yml'),
  'utf8'
);

describe('iOS simulator workflow contract', () => {
  it('keeps the direct-Xcode fallback while the pinned Expo CLI lacks --output', () => {
    const contract = readInstalledContract();

    expect(contract.expoVersion).toBe(require('../../package.json').dependencies.expo.slice(1));
    expect(contract).toMatchObject({ supportsDevice: true, supportsOutput: false });
    expect(workflow).toContain('npx expo prebuild --platform ios --clean');
    expect(workflow).toContain('Build locally signed simulator archive');
    expect(workflow).not.toContain('npx expo run:ios');
  });

  it('supports every simulator architecture and explicit cache bypass', () => {
    expect(workflow).toContain('options: [x86_64, arm64, universal]');
    expect(workflow).toContain('bypass_simulator_cache:');
    expect(workflow).toContain("universal) arch_value='x86_64 arm64'");
  });

  it('keeps archive logs concise and summarizes compiler failures', () => {
    expect(workflow).toContain('scripts/runXcodebuildQuiet.sh');
    expect(workflow).toContain('scripts/summarizeXcodebuildFailure.sh');
    expect(workflow).toContain("if: steps.simulator-archive.outcome == 'failure'");
  });

  it('keeps automatic pull request builds disabled', () => {
    expect(workflow).toContain('  # pull_request:');
    expect(workflow).not.toMatch(/^  pull_request:/m);
  });

  it('uses Xcode local signing and does not force restricted entitlements into the signature', () => {
    expect(workflow).toContain('ios-prebuild-v2-');
    expect(workflow).toContain('ios-sim-archive-v5-');
    expect(workflow).toContain('Verify generated HealthKit entitlement');
    expect(workflow).toContain(
      'CODE_SIGNING_ALLOWED=YES CODE_SIGNING_REQUIRED=YES CODE_SIGN_IDENTITY=-'
    );
    expect(workflow).not.toContain('CODE_SIGNING_ALLOWED=NO');
    expect(workflow).not.toContain('codesign --force --sign -');
    expect(workflow).toContain('codesign -d --entitlements - "$app"');
    expect(workflow).toContain('The ad-hoc simulator signature does not include HealthKit');
    expect(workflow).not.toContain('Built app is missing com.apple.developer.healthkit=true');
  });

  it('uploads the app and signing diagnostics before verification without a smoke test', () => {
    expect(workflow).not.toContain('Smoke-test signed simulator app launch');
    expect(workflow).not.toContain('xcrun simctl');
    expect(workflow).toContain('generated-entitlements.plist');
    expect(workflow).toContain('embedded-entitlements.plist');
    expect(workflow).toContain('codesign-details.txt');
    expect(workflow.indexOf('Upload simulator app')).toBeLessThan(
      workflow.indexOf('Verify simulator archive')
    );
  });
});
