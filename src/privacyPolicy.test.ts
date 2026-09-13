import fs from 'node:fs';
import path from 'node:path';
import { PRIVACY_POLICY_URL, SUPPORT_URL } from './components/settings/settingsOptions';

describe('store policy and support pages', () => {
  const policy = fs.readFileSync(path.join(process.cwd(), 'docs/privacy-policy.html'), 'utf8');
  const support = fs.readFileSync(path.join(process.cwd(), 'docs/support.html'), 'utf8');
  const publishingWorkflow = fs.readFileSync(
    path.join(process.cwd(), '.github/workflows/deploy-privacy-policy.yml'),
    'utf8'
  );

  it('uses the stable GitHub Pages URL exposed by Settings', () => {
    expect(PRIVACY_POLICY_URL).toBe('https://everlastingcrown.github.io/calorie-tracker/privacy/');
  });

  it('publishes the board-approved privacy mailbox instead of a profile contact', () => {
    expect(policy).toContain('mailto:everlasting.crown.developer@gmail.com');
    expect(policy).not.toContain('href="https://github.com/everlastingcrown"');
  });

  it('publishes a support page with real contact information at the Settings URL', () => {
    expect(SUPPORT_URL).toBe('https://everlastingcrown.github.io/calorie-tracker/support/');
    expect(support).toContain('mailto:everlasting.crown.developer@gmail.com');
    expect(support).toContain('href="../privacy/"');
    expect(publishingWorkflow).toContain('cp docs/support.html _site/support/index.html');
  });

  it.each([
    'Active Calories Burned',
    'Total Calories Burned',
    'Google Drive',
    'Garmin',
    'Open Food Facts',
    'app-specific device identifier',
    'does not sell',
    'Retention, deletion, and your controls',
  ])('covers the required disclosure: %s', (disclosure) => {
    expect(policy).toContain(disclosure);
  });

  it('describes Garmin only as part of the Health Connect data flow', () => {
    const healthSection = policy.slice(
      policy.indexOf('<h2>Health and fitness data</h2>'),
      policy.indexOf('<h2>Backups, exports, and connected providers</h2>')
    );

    expect(policy.match(/Garmin/g)).toEqual(healthSection.match(/Garmin/g));
    expect(healthSection).toContain('Garmin Connect app has delivered to\n        Health Connect');
    expect(policy).not.toContain('Garmin OAuth');
    expect(policy).not.toContain("Garmin's APIs");
  });

  it('covers only integrations enabled in current builds', () => {
    expect(policy).not.toContain('Microsoft OneDrive');
    expect(policy).toContain('when you connect or request a sync from Settings');
  });

  it('states that the iOS app does not back up health information to iCloud', () => {
    expect(policy).toContain('iOS app does not store this health information in iCloud');
    expect(policy).toContain('iOS v1 does not provide iCloud backup');
    expect(policy).not.toContain('Apple iCloud container');
  });

  it('explains the user-directed Open Food Facts product link', () => {
    expect(policy).toContain('does <strong>not</strong> automatically send');
    expect(policy).toContain('the food barcode in the URL');
  });
});
