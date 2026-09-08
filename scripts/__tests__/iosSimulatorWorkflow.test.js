const fs = require('node:fs');
const path = require('node:path');
const { describe, expect, it } = require('@jest/globals');

const workflow = fs.readFileSync(
  path.join(process.cwd(), '.github/workflows/build-ios-simulator.yml'),
  'utf8'
);

describe('iOS simulator workflow contract', () => {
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

  it('invalidates old caches and verifies HealthKit entitlements before upload', () => {
    expect(workflow).toContain('ios-prebuild-v2-');
    expect(workflow).toContain('ios-sim-archive-v3-');
    expect(workflow).toContain('Verify generated HealthKit entitlement');
    expect(workflow).toContain(
      'codesign --force --sign - --entitlements "ios/$IOS_SCHEME/$IOS_SCHEME.entitlements"'
    );
    expect(workflow).toContain('codesign -d --entitlements :- "$app"');
    expect(workflow).toContain('Built app is missing com.apple.developer.healthkit=true');
    expect(
      workflow.indexOf('Built app is missing com.apple.developer.healthkit=true')
    ).toBeLessThan(workflow.indexOf('Upload simulator app'));
  });
});
