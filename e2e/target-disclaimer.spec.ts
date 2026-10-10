import { test, expect } from '@playwright/test';

for (const version of [null, '0']) {
  test(`gates target prefills for acceptance version ${version ?? 'missing'}`, async ({ page }) => {
    if (version === null) {
      await page.goto('/settings/display');
      await page.getByRole('button', { name: 'Use Dark theme', exact: true }).click();
    }
    await page.goto('/settings/goals');
    await page.evaluate((version) => {
      const key = 'calorie-tracker:calorieTargetCalculatorDisclaimerVersion';
      if (version === null) localStorage.removeItem(key);
      else localStorage.setItem(key, version);
    }, version);
    await page.reload();
    const link = page.getByRole('link', { name: 'Disclaimer', exact: true });
    await expect(link).toBeVisible();
    await expect(page.getByText(/estimate, not medical advice/)).not.toBeVisible();
    const persistedTargets = () =>
      page.evaluate(() => localStorage.getItem('calorie-tracker:targets'));
    const original = await persistedTargets();
    await link.focus();
    await page.keyboard.press('Enter');
    const readingPopup = page.getByTestId('calorie-targets-disclaimer-prompt');
    await expect(readingPopup).toContainText('estimate, not medical advice');
    await expect(
      page.getByRole('button', { name: 'Accept calorie targets disclaimer and save' })
    ).toHaveCount(0);
    await page.getByRole('button', { name: 'Close calorie targets disclaimer' }).click();
    await expect(readingPopup).not.toBeVisible();
    expect(await persistedTargets()).toBe(original);
    expect(
      await page.evaluate(() =>
        localStorage.getItem('calorie-tracker:calorieTargetCalculatorDisclaimerVersion')
      )
    ).toBe(version);
    await page.getByRole('button', { name: 'Save', exact: true }).click();
    const prompt = page.getByTestId('calorie-targets-disclaimer-prompt');
    await expect(prompt).toBeVisible();
    expect(await persistedTargets()).toBe(original);
    await page.getByRole('button', { name: 'Cancel target save' }).click();
    await expect(prompt).not.toBeVisible();
    expect(await persistedTargets()).toBe(original);
    await page.reload();
    expect(await persistedTargets()).toBe(original);

    await page.getByRole('textbox', { name: /daily calorie target input/i }).fill('2300');
    await page.getByRole('button', { name: 'Save', exact: true }).click();
    const accept = page.getByRole('button', { name: 'Accept calorie targets disclaimer and save' });
    await accept.focus();
    await expect(accept).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(prompt).not.toBeVisible();
    await expect
      .poll(async () => JSON.parse((await persistedTargets()) ?? '[]').at(-1)?.calories)
      .toBe(2300);
    await page.reload();
    await page.getByRole('link', { name: 'Disclaimer', exact: true }).click();
    await expect(page.getByText('Disclaimer accepted', { exact: true })).toBeVisible();
    await page.getByRole('button', { name: 'Close calorie targets disclaimer' }).click();
    await page.getByRole('textbox', { name: /daily calorie target input/i }).fill('2400');
    await page.getByRole('button', { name: 'Save', exact: true }).click();
    await expect(prompt).not.toBeVisible();
    await expect
      .poll(async () => JSON.parse((await persistedTargets()) ?? '[]').at(-1)?.calories)
      .toBe(2400);
  });
}

test.describe('Onboarding target disclaimer', () => {
  test.use({ storageState: { cookies: [], origins: [] } });

  test('gates onboarding target save independently of the onboarding health notice', async ({
    page,
  }) => {
    await page.goto('/');
    await expect(page).toHaveURL(/\/setup$/);
    await expect(page.getByLabel('Welcome screen')).toBeVisible();
    await page.getByRole('button', { name: /get started/i }).click();
    await expect(page.getByLabel('Daily calorie target screen')).toBeVisible();
    await page.getByRole('button', { name: 'Save', exact: true }).click();
    await expect(page.getByTestId('calorie-targets-disclaimer-prompt')).toBeVisible();
    expect(await page.evaluate(() => localStorage.getItem('calorie-tracker:targets'))).toBeNull();
    expect(
      await page.evaluate(() =>
        localStorage.getItem('calorie-tracker:health-disclaimer-accepted-version')
      )
    ).toBeNull();
    await page.getByRole('button', { name: 'Cancel target save' }).click();
    expect(await page.evaluate(() => localStorage.getItem('calorie-tracker:targets'))).toBeNull();
  });
});
