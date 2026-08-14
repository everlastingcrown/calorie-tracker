import fs from 'node:fs';
import path from 'node:path';
import { PRIVACY_POLICY_URL } from './components/settings/settingsOptions';

describe('Play Store privacy policy', () => {
  const policy = fs.readFileSync(path.join(process.cwd(), 'docs/privacy-policy.html'), 'utf8');

  it('uses the stable GitHub Pages URL exposed by Settings', () => {
    expect(PRIVACY_POLICY_URL).toBe('https://everlastingcrown.github.io/calorie-tracker/privacy/');
  });

  it.each([
    'Active Calories Burned',
    'Total Calories Burned',
    'Google Drive',
    'Garmin',
    'Microsoft OneDrive',
    'Open Food Facts',
    'app-specific device identifier',
    'does not sell',
    'Retention, deletion, and your controls',
    'Calorie Tracker no longer connects directly to the Google Fit API',
  ])('covers the required disclosure: %s', (disclosure) => {
    expect(policy).toContain(disclosure);
  });
});
