import { expect, test } from '@playwright/test';

test.describe('Country detection', () => {
  test.use({ locale: 'en-AU' });

  test('stores the food country from the browser locale on first load', async ({ page }) => {
    await page.goto('/');

    await expect
      .poll(async () => {
        const stored = await page.evaluate(() =>
          window.localStorage.getItem('calorie-tracker:app-preferences')
        );
        return stored ? JSON.parse(stored).countryCode : null;
      })
      .toBe('AU');
  });
});
