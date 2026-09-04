const fs = require('node:fs');
const path = require('node:path');
const { describe, expect, it } = require('@jest/globals');

const workflow = fs.readFileSync(path.join(process.cwd(), '.gitlab-ci.yml'), 'utf8');

describe('iOS GitLab release workflow contract', () => {
  it('runs only for canonical iOS tags or manually requested dry-runs', () => {
    expect(workflow).toContain('$CI_COMMIT_TAG =~ /^ios-v\\d+\\.\\d+\\.\\d+$/');
    expect(workflow).toContain('$CI_PIPELINE_SOURCE == "web"');
    expect(workflow).toContain('Manual release dry-runs must run on $CI_DEFAULT_BRANCH.');
    expect(workflow).toContain('git merge-base --is-ancestor');
  });

  it('mirrors verification, build, sign, upload, and notes responsibilities', () => {
    for (const stage of ['resolve', 'verify', 'build', 'sign', 'upload', 'release_notes']) {
      expect(workflow).toContain(`  - ${stage}`);
    }
    for (const check of [
      'npm run lint',
      'npm run format:check',
      'npm run type-check',
      'npm test',
    ]) {
      expect(workflow).toContain(check);
    }
    expect(workflow).toContain('npx expo prebuild --platform ios --clean');
    expect(workflow).toContain('xcodebuild -exportArchive');
  });

  it('signs once, records immutable metadata, and uploads that IPA to TestFlight', () => {
    expect(workflow.match(/xcodebuild -exportArchive/g)).toHaveLength(1);
    expect(workflow).toContain('calorie-tracker-ios-$RELEASE_VERSION.ipa');
    expect(workflow).toContain('recordIosCandidateArtifact.js');
    expect(workflow).toContain('xcrun altool --validate-app');
    expect(workflow).toContain('xcrun altool --upload-app');
    expect(workflow).toContain('resource_group: app-store-connect-$IOS_BUNDLE_IDENTIFIER');
  });

  it('uses shared release policy and keeps dry-runs non-publishing', () => {
    expect(workflow).toContain('resolveIosReleaseTag.js');
    expect(workflow).toContain('prepareIosReleaseNotes.js');
    expect(workflow).toContain('if [ "$IOS_DRY_RUN" = true ]');
    expect(workflow).toContain('upload skipped');
    expect(workflow).toContain("description: './release-notes.md'");
  });
});
