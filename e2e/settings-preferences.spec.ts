import { expect, test } from '@playwright/test';

test.describe('Settings preferences', () => {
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
    await page.getByRole('button', { name: /use Australia food country/i }).click();
    await page.getByRole('textbox', { name: /usda api key input/i }).fill('E2E-USDA-KEY');
    await page.getByRole('button', { name: /save usda api key/i }).click();
    await expect(page.getByText('A USDA API key is saved on this device.')).toBeVisible();
    await expect(page.getByText('Current goal: 8368 kJ/day')).toBeVisible();
    await expect(page.getByTestId('settings-screen')).toHaveCSS(
      'background-color',
      'rgb(17, 24, 39)'
    );
    await expect(page.getByTestId('settings-target-card')).toHaveCSS(
      'background-color',
      'rgb(31, 41, 55)'
    );

    await page.getByRole('tab', { name: /diary/i }).first().click();
    await expect(page.getByTestId('diary-screen')).toHaveCSS('background-color', 'rgb(17, 24, 39)');
    await page.getByRole('button', { name: /show diary details/i }).click();
    await expect(page.getByTestId('diary-weekly-details')).toHaveCSS(
      'background-color',
      'rgb(31, 41, 55)'
    );
    await expect(page.getByTestId('diary-macro-details')).toHaveCSS(
      'background-color',
      'rgb(31, 41, 55)'
    );

    await page.getByRole('button', { name: /^quick add calories$/i }).click();
    await expect(page.getByTestId('quick-add-modal-sheet')).toHaveCSS(
      'background-color',
      'rgb(31, 41, 55)'
    );
    await page.getByText('Cancel').click();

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

    await expect(page.getByText('Current goal: 8368 kJ/day')).toBeVisible();
    const stored = await page.evaluate(() =>
      window.localStorage.getItem('calorie-tracker:app-preferences')
    );
    expect(JSON.parse(stored ?? '{}')).toEqual({
      units: 'metric',
      measurementSystem: 'metric',
      theme: 'dark',
      countryCode: 'AU',
    });
    expect(
      await page.evaluate(() => window.localStorage.getItem('calorie-tracker:usda-api-key'))
    ).toBe('E2E-USDA-KEY');

    await page.getByRole('button', { name: /clear usda api key/i }).click();
    await expect(
      page.getByText('No USDA API key saved. USDA searches use the default demo key.')
    ).toBeVisible();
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

    await page.getByRole('button', { name: /use Japan food country/i }).click();

    const stored = await page.evaluate(() =>
      window.localStorage.getItem('calorie-tracker:app-preferences')
    );
    expect(JSON.parse(stored ?? '{}').countryCode).toBe('JP');
    await expect(
      page.getByRole('button', { name: /use United Kingdom food country/i })
    ).toBeVisible();
  });

  test('confirms before clearing diary data', async ({ page }) => {
    await page.goto('/');
    await page.getByRole('button', { name: /^quick add calories$/i }).click();
    await page.getByRole('textbox', { name: /calories input/i }).fill('350');
    await page.getByRole('textbox', { name: /label input/i }).fill('clearing test snack');
    await page.getByRole('button', { name: /add to diary/i }).click();
    await page.getByRole('button', { name: /show diary details/i }).click();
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

    await page.getByRole('tab', { name: /diary/i }).first().click();
    await expect(page.getByTestId('diary-screen')).toHaveCSS('background-color', 'rgb(17, 24, 39)');
    await page.getByRole('button', { name: /show diary details/i }).click();
    await expect(page.getByTestId('diary-weekly-details')).toHaveCSS(
      'background-color',
      'rgb(31, 41, 55)'
    );
    await expect(page.getByTestId('diary-macro-details')).toHaveCSS(
      'background-color',
      'rgb(31, 41, 55)'
    );
  });
});
