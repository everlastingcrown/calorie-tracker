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
      'Cloud sync',
      'Manual backup and restore',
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
  test('organises every documented feature into jump-linked sections', async ({ page }) => {
    await page.goto('/');
    await page
      .getByRole('tab', { name: /settings/i })
      .first()
      .click();
    await page.getByRole('button', { name: 'Open Display & food settings' }).click();
    await page.getByRole('button', { name: /use dark theme/i }).click();
    await page.getByRole('button', { name: /back to settings/i }).click();
    await page.getByRole('button', { name: 'Open About, privacy & data settings' }).click();
    await page.getByRole('button', { name: /open help and guides/i }).click();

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
