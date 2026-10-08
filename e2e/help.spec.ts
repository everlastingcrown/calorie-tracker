import { expect, test } from '@playwright/test';

const helpCoverage = [
  {
    id: 'diary',
    category: 'Diary',
    features: [
      'Log food and drinks',
      'Quick Add shortcuts',
      'Saved Meals',
      'Eat Again',
      'Exercise and remaining calories',
      'Dates and diary sections',
    ],
  },
  {
    id: 'foods',
    category: 'Foods',
    features: ['Search, servings, and favourites', 'Create custom foods', 'Branded food databases'],
  },
  {
    id: 'goals',
    category: 'Goals & insights',
    features: [
      'Calorie and macro targets',
      'Daily and weekly nutrition',
      'History, trends, and planning',
    ],
  },
  {
    id: 'sync-data',
    category: 'Sync & data',
    features: [
      'Apple Health and Health Connect',
      'Health sync frequency and refresh',
      'Cloud sync',
      'Manual backup and restore',
      'Review backup foods',
      'History CSV export',
    ],
  },
  {
    id: 'settings-privacy',
    category: 'Settings & privacy',
    features: [
      'Units, theme, and food country',
      'Diary category controls',
      'Meal times and reminders',
      'Android home-screen widget',
      'Local-first privacy',
    ],
  },
];

test.describe('In-app help', () => {
  test('opens the health refresh guide from integrations and help in both themes', async ({
    page,
  }) => {
    await page.goto('/');
    await page
      .getByRole('tab', { name: /settings/i })
      .first()
      .click();
    for (const theme of ['light', 'dark']) {
      await page.getByRole('button', { name: 'Open Display & food settings' }).click();
      await page.getByRole('button', { name: new RegExp(`use ${theme} theme`, 'i') }).click();
      await page.getByRole('button', { name: /back to settings/i }).click();
      await page.getByRole('button', { name: 'Open Integrations settings' }).click();
      await expect(page.getByRole('button', { name: 'Sync health data now' })).toBeVisible();
      await page.getByRole('link', { name: 'Read the health sync guide' }).click();
      const guide = page.getByTestId('health-sync-help-screen');
      await expect(guide).toHaveCSS(
        'background-color',
        theme === 'dark' ? 'rgb(17, 24, 39)' : 'rgb(249, 250, 251)'
      );
      for (const text of [
        'Follow the calories',
        'When calories refresh',
        'Google Fit, Garmin, and other source apps',
        'What Sync Now refreshes',
        'Why a recent sync can show old data',
        'Refresh Health Connect: start at the source',
        'Find where the update stopped',
        'If calorie totals differ',
      ]) {
        await expect(guide.getByText(text, { exact: true })).toBeVisible();
      }
      await expect(guide.getByText(/every 10 minutes/)).toBeVisible();
      await expect(guide.getByText(/previous 29 days/)).toBeVisible();
      await expect(guide.getByText(/complete the watch sync/)).toBeVisible();
      await expect(guide.getByText(/not steps or weight/)).toBeVisible();
      await page.getByRole('button', { name: 'Back to previous screen' }).click();
      await expect(page).toHaveURL(/\/settings\/integrations$/);
      await page.getByRole('button', { name: /back to settings/i }).click();
    }
    await page.getByRole('button', { name: 'Open Help & guides settings' }).click();
    await page.getByRole('link', { name: 'Jump to Sync & data', exact: true }).click();
    await page.getByRole('link', { name: 'Read the health sync guide' }).click();
    await expect(page.getByTestId('health-sync-help-screen')).toBeVisible();
    await page.getByRole('link', { name: 'Open health integrations' }).click();
    await expect(page.getByRole('button', { name: 'Sync health data now' })).toBeVisible();
    await page.getByRole('button', { name: /back to settings/i }).click();
    await expect(page.getByTestId('health-sync-help-screen')).toBeVisible();
  });
  test('opens the offline backup foods guide before restore in both themes', async ({ page }) => {
    await page.goto('/');
    await page
      .getByRole('tab', { name: /settings/i })
      .first()
      .click();
    for (const theme of ['light', 'dark']) {
      await page.getByRole('button', { name: 'Open Display & food settings' }).click();
      await page.getByRole('button', { name: new RegExp(`use ${theme} theme`, 'i') }).click();
      await page.getByRole('button', { name: /back to settings/i }).click();
      await page.getByRole('button', { name: 'Open Sync & backup settings' }).click();
      await page.getByRole('link', { name: 'Read the backup foods guide' }).click();
      const guide = page.getByTestId('backup-foods-help-screen');
      await expect(guide).toHaveCSS(
        'background-color',
        theme === 'dark' ? 'rgb(17, 24, 39)' : 'rgb(249, 250, 251)'
      );
      for (const title of [
        'Review backup foods',
        'Before restoring',
        'Abort restore',
        'Skip affected foods',
        'Use installed nutrition',
        'Keep a separate backup',
      ]) {
        await expect(guide.getByText(title, { exact: true })).toBeVisible();
      }
      await expect(guide.getByText(/Saved meals remain, but may be empty/)).toBeVisible();
      await expect(guide.getByText(/only prevents silent substitution/)).toBeVisible();
      await page.getByRole('button', { name: 'Back to previous screen' }).click();
      await expect(page).toHaveURL(/\/settings\/sync$/);
      await page.getByRole('button', { name: /back to settings/i }).click();
    }
    await page.getByRole('button', { name: 'Open Help & guides settings' }).click();
    await page.getByRole('link', { name: 'Jump to Sync & data', exact: true }).click();
    await page.getByRole('link', { name: 'Read the backup foods guide' }).click();
    await expect(page.getByTestId('backup-foods-help-screen')).toBeVisible();
    await page.getByRole('link', { name: 'Manage food databases' }).click();
    await expect(page.getByTestId('data-sources-screen')).toBeVisible();
    await page.getByRole('button', { name: /back to settings/i }).click();
    await expect(page.getByTestId('backup-foods-help-screen')).toBeVisible();
    await page.getByRole('button', { name: 'Back to previous screen' }).click();
    await expect(page).toHaveURL(/\/settings\/help$/);
  });
  test('organises every documented feature into jump-linked sections', async ({ page }) => {
    await page.goto('/');
    await page
      .getByRole('tab', { name: /settings/i })
      .first()
      .click();
    await page.getByRole('button', { name: 'Open Display & food settings' }).click();
    await page.getByRole('button', { name: /use dark theme/i }).click();
    await page.getByRole('button', { name: /back to settings/i }).click();
    await page.getByRole('button', { name: 'Open Help & guides settings' }).click();

    const helpScreen = page.getByTestId('help-screen');
    await expect(helpScreen).toBeVisible();
    await expect(helpScreen).toHaveCSS('background-color', 'rgb(17, 24, 39)');

    for (const { id, category, features } of helpCoverage) {
      await helpScreen.getByRole('link', { name: `Jump to ${category}`, exact: true }).click();
      const section = helpScreen.getByTestId(`help-category-${id}`);
      for (const feature of features) {
        await expect(section.getByText(feature, { exact: true })).toBeVisible();
      }
    }

    await page.getByRole('link', { name: /manage food databases/i }).click();
    await expect(
      page.getByTestId('data-sources-screen').getByText('Branded food databases', { exact: true })
    ).toBeVisible();
  });
});
