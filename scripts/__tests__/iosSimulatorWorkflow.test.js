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
    expect(workflow).toContain('Build unsigned simulator archive');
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

  it('invalidates old caches and keeps the downloadable app unsigned', () => {
    expect(workflow).toContain('ios-prebuild-v2-');
    expect(workflow).toContain('ios-sim-archive-v4-');
    expect(workflow).toContain('Verify generated HealthKit entitlement');
    expect(workflow).toContain('CODE_SIGNING_ALLOWED=NO');
    expect(workflow).not.toContain('codesign --force --sign -');
    expect(workflow).not.toContain('codesign -d --entitlements');
  });
});
