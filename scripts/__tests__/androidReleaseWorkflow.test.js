const fs = require('node:fs');
const path = require('node:path');
const { describe, expect, it } = require('@jest/globals');

const candidatePath = path.join(process.cwd(), '.github/workflows/release-android.yml');
const promotionPath = path.join(process.cwd(), '.github/workflows/promote-android.yml');

describe('Android release workflow contracts', () => {
  const candidate = fs.readFileSync(candidatePath, 'utf8');
  const promotion = fs.readFileSync(promotionPath, 'utf8');
  const releaseWorkflows = `${candidate}\n${promotion}`;

  it('creates candidates only from canonical tags whose commits belong to main', () => {
    expect(candidate).toContain("- 'android-v*.*.*'");
    expect(candidate).toContain('git merge-base --is-ancestor "$GITHUB_SHA" origin/main');
    expect(candidate).toContain('node scripts/resolveAndroidReleaseTag.js');
  });

  it('runs every release check before the candidate build', () => {
    expect(candidate).toContain('npm run lint');
    expect(candidate).toContain('npm run format:check');
    expect(candidate).toContain('npm run type-check');
    expect(candidate).toContain('npm test');
    expect(candidate).toContain('npx expo export --platform web');
    expect(candidate).toContain('needs: [resolve, verify]');
  });

  it('builds one signed release bundle and uploads it only to internal', () => {
    expect(candidate.match(/Build signed candidate AAB/g)).toHaveLength(1);
    expect(candidate).toContain('node scripts/playPublisher.js upload');
    expect(candidate).toContain('environment: play-internal');
    expect(candidate).toContain('AAB_SHA256');
    expect(candidate).not.toContain('track: beta');
    expect(candidate).not.toContain('track: production');
  });

  it('isolates dry builds from publishing environments and credentials', () => {
    const dryJob = candidate.slice(
      candidate.indexOf('  dry-build:'),
      candidate.indexOf('  build-and-upload:')
    );
    expect(dryJob).toContain("if: needs.resolve.outputs.dry_run == 'true'");
    expect(dryJob).toContain('Create temporary signing key');
    expect(dryJob).not.toContain('environment: play-internal');
    expect(dryJob).not.toContain('google-github-actions/auth');
    expect(dryJob).not.toContain('ANDROID_UPLOAD_KEYSTORE_BASE64');
  });

  it('uses OIDC and one application-wide mutation lock', () => {
    for (const workflow of [candidate, promotion]) {
      expect(workflow).toContain('id-token: write');
      expect(workflow).toContain('google-github-actions/auth@v3');
      expect(workflow).toContain('group: google-play-com.github.everlastingcrown.calorietracker');
    }
    expect(releaseWorkflows).not.toContain('GOOGLE_PLAY_SERVICE_ACCOUNT_JSON');
    expect(releaseWorkflows).not.toContain('credentials_json');
  });

  it('routes manual actions through the required approval environments', () => {
    expect(promotion).toContain('environment: play-closed');
    expect(promotion).toContain('environment: play-open');
    expect(promotion).toContain('environment: play-production');
    for (const action of [
      'promote_closed',
      'promote_open',
      'promote_production_staged',
      'promote_production_full',
      'advance_25',
      'advance_50',
      'complete_100',
      'halt',
      'resume',
    ]) {
      expect(promotion).toContain(`- ${action}`);
    }
  });

  it('cannot introduce Expo Cloud or third-party Play publishing', () => {
    expect(releaseWorkflows).not.toMatch(/\beas\s+(build|submit)\b/i);
    expect(releaseWorkflows).not.toContain('expo.dev');
    expect(releaseWorkflows).not.toContain('download-artifact');
    expect(releaseWorkflows).not.toContain('r0adkll/upload-google-play');
    expect(releaseWorkflows).not.toContain('projectId');
    expect(promotion).not.toContain('expo prebuild');
    expect(promotion).not.toContain('gradlew');
    expect(promotion).not.toContain('playPublisher.js upload');
  });
});
