const fs = require('node:fs');
const path = require('node:path');
const { describe, expect, it } = require('@jest/globals');

const root = process.cwd();
const creation = fs.readFileSync(
  path.join(root, '.github/workflows/create-ios-release.yml'),
  'utf8'
);
const release = fs.readFileSync(path.join(root, '.github/workflows/release-ios.yml'), 'utf8');
const docs = fs.readFileSync(path.join(root, 'docs/ios-release.md'), 'utf8');

describe('iOS staged release workflow contracts', () => {
  it('creates tags only through an explicit previewable manual workflow', () => {
    expect(creation).toContain('workflow_dispatch:');
    expect(creation).toContain('dry_run:');
    expect(creation).not.toContain('version_bump:');
    expect(creation).not.toContain('tag_name:');
    expect(creation).toContain('node scripts/prepareIosRelease.js');
    expect(creation).toContain('RELEASE_TAG: ${{ steps.release.outputs.tag }}');
    expect(creation).toContain('if: inputs.dry_run == false');
    expect(creation).toContain('IOS_RELEASE_TOKEN');
    expect(creation).toContain('git push origin "refs/tags/$RELEASE_TAG"');
    expect(creation).not.toMatch(/\n  (push|pull_request|schedule):/);
  });

  it('uses one immutable internal upload and explicit external and production promotions', () => {
    expect(release).toContain(
      'options: [validate, publish_hotfix, promote_external, promote_production]'
    );
    expect(release).toContain('environment: app-store-connect-internal');
    expect(release).toContain('environment: app-store-connect-external');
    expect(release).toContain('environment: app-store-connect-production');
    expect(release.match(/xcrun altool --upload-app/g)).toHaveLength(1);
    expect(release).toContain('appStoreConnectPublisher.js promote-external');
    expect(release).toContain('appStoreConnectPublisher.js promote-production');
    const promotions = release.slice(release.indexOf('  promote-external:'));
    expect(promotions).not.toContain('expo prebuild');
    expect(promotions).not.toContain('xcodebuild');
    expect(promotions).not.toContain('download-artifact');
  });

  it('documents every operator stage and local-only simulator builds', () => {
    for (const value of [
      'Create iOS release',
      'app-store-connect-internal',
      'app-store-connect-external',
      'app-store-connect-production',
      'promote_external',
      'promote_production',
      'performed locally on macOS',
    ]) {
      expect(docs).toContain(value);
    }
    const workflowNames = fs.readdirSync(path.join(root, '.github/workflows'));
    expect(workflowNames.some((name) => name.includes('ios-simulator'))).toBe(false);
  });
});
