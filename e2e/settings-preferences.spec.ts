import { expect, test } from '@playwright/test';
import { openQuickAddFromRadial } from './helpers/diaryActions';

test.describe('Settings preferences', () => {
  test('groups settings into clear sections without duplicate data source links', async ({
    page,
  }) => {
    await page.goto('/');
    await page
      .getByRole('tab', { name: /settings/i })
      .first()
      .click();

    await expect(page.getByText('Goals', { exact: true })).toBeVisible();
    await expect(page.getByText('Legal', { exact: true })).toBeVisible();
    await expect(page.getByLabel('Health disclaimer', { exact: true })).toBeVisible();
    await expect(page.getByText(/Using the app.*may affect your health/)).toBeVisible();
    await expect(page.getByText('Display and food data', { exact: true })).toBeVisible();
    await expect(page.getByText('Sync & backup', { exact: true })).toBeVisible();
    await expect(page.getByText('Connected services', { exact: true })).toBeVisible();
    await expect(page.getByText('About', { exact: true })).toBeVisible();
    await expect(page.getByText('AI-assisted development', { exact: true })).toBeVisible();
    await expect(page.getByText(/AI tools were used to help develop this app/)).toBeVisible();
    const repositoryLink = page.getByRole('link', { name: /open source repository/i });
    await expect(repositoryLink).toBeVisible();
    await expect(repositoryLink).toBeDisabled();
    await expect(
      page.getByText('The repository will be available when the app is released to production.')
    ).toBeVisible();
    await expect(page.getByRole('button', { name: /open data sources/i })).toHaveCount(1);
  });

  test('persists unit and theme preferences after reload', async ({ page }) => {
    await page.goto('/');
    await page
      .getByRole('tab', { name: /settings/i })
      .first()
      .click();

    await page.getByRole('textbox', { name: /daily calorie target input/i }).fill('2000');
    await page.getByRole('button', { name: /save daily calorie target/i }).click();
    await expect(page.getByText('Current goal: 2000 kcal/day')).toBeVisible();

    page.on('dialog', async (dialog) => {
      await dialog.accept();
    });
    await page.getByRole('button', { name: /use kJ units/i }).click();
    await page.getByRole('button', { name: /use dark theme/i }).click();
    await page.getByRole('button', { name: /^food country dropdown$/i }).click();
    await page.getByRole('button', { name: /use Australia food country/i }).click();
    await expect(page.getByRole('textbox', { name: /usda api key input/i })).toHaveCount(0);
    await expect(page.getByText('Current goal: 8368 kJ/day')).toBeVisible();
    await expect(page.getByTestId('settings-screen')).toHaveCSS(
      'background-color',
      'rgb(17, 24, 39)'
    );
    await expect(page.getByTestId('settings-target-card')).toHaveCSS(
      'background-color',
      'rgb(31, 41, 55)'
    );
    await expect(page.getByTestId('settings-health-disclaimer-card')).toHaveCSS(
      'background-color',
      'rgb(31, 41, 55)'
    );

    await page.getByRole('tab', { name: /diary/i }).first().click();
    await expect(page.getByTestId('diary-screen')).toHaveCSS('background-color', 'rgb(17, 24, 39)');
    await page.getByRole('button', { name: /show weekly diary summary/i }).click();
    await expect(page.getByTestId('diary-weekly-details')).toHaveCSS(
      'background-color',
      'rgb(31, 41, 55)'
    );
    await page.getByRole('button', { name: /show macros diary summary/i }).click();
    await expect(page.getByTestId('diary-macro-details')).toHaveCSS(
      'background-color',
      'rgb(31, 41, 55)'
    );

    await openQuickAddFromRadial(page);
    await expect(page.getByTestId('quick-add-modal-sheet')).toHaveCSS(
      'background-color',
      'rgb(31, 41, 55)'
    );
    await expect(page.getByText('Energy (kJ)')).toBeVisible();
    await page.getByRole('textbox', { name: /calories input/i }).fill('4184');
    await page.getByRole('textbox', { name: /label input/i }).fill('metric unit snack');
    await page.getByRole('button', { name: /add to diary/i }).click();
    await expect(page.getByText('metric unit snack')).toBeVisible();
    await expect(page.getByText('4184 kJ').first()).toBeVisible();

    await page
      .getByRole('tab', { name: /history/i })
      .first()
      .click();
    await expect(page.getByTestId('history-screen')).toHaveCSS(
      'background-color',
      'rgb(17, 24, 39)'
    );
    await expect(page.getByTestId('history-trend-card')).toHaveCSS(
      'background-color',
      'rgb(31, 41, 55)'
    );

    await page.reload();
    await page
      .getByRole('tab', { name: /settings/i })
      .first()
      .click();

    await expect(page.getByRole('button', { name: /^food country dropdown$/i })).toContainText(
      'Australia'
    );
    await expect(page.getByText('Current goal: 8368 kJ/day')).toBeVisible();
    const stored = await page.evaluate(() =>
      window.localStorage.getItem('calorie-tracker:app-preferences')
    );
    expect(JSON.parse(stored ?? '{}')).toEqual({
      units: 'metric',
      measurementSystem: 'metric',
      theme: 'dark',
      countryCode: 'AU',
      foodSeedVersionId: null,
      collapsedDiarySections: ['saved_meals'],
      mealReminderEnabled: false,
      mealReminderTime: '20:00',
      preferredHealthSource: null,
    });
    expect(
      await page.evaluate(() => window.localStorage.getItem('calorie-tracker:usda-api-key'))
    ).toBeNull();
  });

  test('shows all supported food countries by name', async ({ page }) => {
    await page.goto('/');
    await page
      .getByRole('tab', { name: /settings/i })
      .first()
      .click();

    await page.getByRole('button', { name: /^food country dropdown$/i }).click();
    await page.getByRole('button', { name: /use Japan food country/i }).click();

    const stored = await page.evaluate(() =>
      window.localStorage.getItem('calorie-tracker:app-preferences')
    );
    expect(JSON.parse(stored ?? '{}').countryCode).toBe('JP');
    await expect(page.getByRole('button', { name: /^food country dropdown$/i })).toContainText(
      'Japan'
    );

    await page.getByRole('button', { name: /^food country dropdown$/i }).click();
    await expect(
      page.getByRole('button', { name: /use United Kingdom food country/i })
    ).toBeVisible();
  });

  test('confirms before clearing diary data', async ({ page }) => {
    await page.goto('/');
    await openQuickAddFromRadial(page);
    await page.getByRole('textbox', { name: /calories input/i }).fill('350');
    await page.getByRole('textbox', { name: /label input/i }).fill('clearing test snack');
    await page.getByRole('button', { name: /add to diary/i }).click();
    await expect(page.getByText('clearing test snack')).toBeVisible();
    await expect(page.getByText('350 kcal').first()).toBeVisible();

    await page
      .getByRole('tab', { name: /settings/i })
      .first()
      .click();

    page.on('dialog', async (dialog) => {
      await dialog.accept();
    });
    await page.getByRole('button', { name: /clear all diary data/i }).click();

    await page.getByRole('tab', { name: /diary/i }).first().click();
    await expect(page.getByText('clearing test snack')).toHaveCount(0);
    await expect(page.getByText(/No entries yet/).first()).toBeVisible();
  });

  test('uses the device dark theme when System theme is selected', async ({ page }) => {
    await page.emulateMedia({ colorScheme: 'dark' });
    await page.goto('/');
    await page
      .getByRole('tab', { name: /settings/i })
      .first()
      .click();

    await page.getByRole('button', { name: /use light theme/i }).click();
    await page.getByRole('button', { name: /use system theme/i }).click();
    await expect(page.getByRole('button', { name: /use system theme/i })).toContainText(
      'System (Dark)'
    );

    await page.emulateMedia({ colorScheme: 'light' });
    await page.reload();
    await expect(page.getByRole('button', { name: /use system theme/i })).toContainText(
      'System (Light)'
    );
    await page.emulateMedia({ colorScheme: 'dark' });
    await page.reload();
    await expect(page.getByRole('button', { name: /use system theme/i })).toContainText(
      'System (Dark)'
    );

    await page.getByRole('button', { name: /open data sources/i }).click();
    await expect(page.getByTestId('data-sources-screen')).toHaveCSS(
      'background-color',
      'rgb(17, 24, 39)'
    );
    await page.getByRole('button', { name: /back to settings/i }).click();

    await page.getByRole('tab', { name: /diary/i }).first().click();
    await expect(page.getByTestId('diary-screen')).toHaveCSS('background-color', 'rgb(17, 24, 39)');
    await page.getByRole('button', { name: /show weekly diary summary/i }).click();
    await expect(page.getByTestId('diary-weekly-details')).toHaveCSS(
      'background-color',
      'rgb(31, 41, 55)'
    );
    await page.getByRole('button', { name: /show macros diary summary/i }).click();
    await expect(page.getByTestId('diary-macro-details')).toHaveCSS(
      'background-color',
      'rgb(31, 41, 55)'
    );
  });
});
