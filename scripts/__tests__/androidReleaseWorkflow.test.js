const fs = require('node:fs');
const path = require('node:path');
const { describe, expect, it } = require('@jest/globals');

const workflowPath = path.join(process.cwd(), '.github/workflows/release-android.yml');

describe('Android release workflow', () => {
  const workflow = fs.readFileSync(workflowPath, 'utf8');

  it('publishes beta tags and uses a sample beta tag for pull-request dry runs', () => {
    expect(workflow).toContain("- 'android-beta-v*.*.*'");
    expect(workflow).toContain('pull_request:');
    expect(workflow).toContain("|| 'android-beta-v1.0.0'");
    expect(workflow).toContain('track: ${{ needs.resolve-release.outputs.play_track }}');
  });

  it('never publishes or reads release secrets during a dry run', () => {
    expect(workflow).toContain("if: needs.resolve-release.outputs.dry_run != 'true'");
    expect(workflow).toContain("if: needs.resolve-release.outputs.dry_run == 'true'");
  });
});
