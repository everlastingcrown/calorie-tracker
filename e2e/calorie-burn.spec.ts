import { test, expect } from '@playwright/test';
import { readFile } from 'node:fs/promises';

test.describe('Calorie burn manual entry', () => {
  test('logs exercise from a preset and shows net calories', async ({ page }) => {
    await page.goto('/');

    await page.getByRole('button', { name: /Add exercise burn/i }).click();
    await page.getByRole('button', { name: /Use Walking preset/i }).click();
    await page.getByLabel(/Exercise duration minutes input/i).fill('60');

    await expect(page.getByLabel(/Calories burned input/i)).toHaveValue('210');

    await page.getByRole('button', { name: /Add exercise to diary/i }).click();

    await expect(page.getByText('Walking').first()).toBeVisible();
    await expect(page.getByText('210 kcal').first()).toBeVisible();
    await expect(page.getByText('0 intake')).toBeVisible();
    await expect(page.getByText('210 burned')).toBeVisible();
    await expect(page.getByText('-210 net')).toBeVisible();

    await page.getByRole('button', { name: /Edit Walking exercise/i }).click();
    await page.getByLabel(/Exercise name input/i).fill('Evening walk');
    await page.getByLabel(/Exercise duration minutes input/i).fill('45');
    await page.getByLabel(/Calories burned input/i).fill('175');
    await page.getByRole('button', { name: /Save exercise changes/i }).click();

    await expect(page.getByText('Evening walk').first()).toBeVisible();
    await expect(page.getByText('175 kcal').first()).toBeVisible();
    await expect(page.getByText('175 burned')).toBeVisible();
    await expect(page.getByText('-175 net')).toBeVisible();

    await page
      .getByRole('tab', { name: /history/i })
      .first()
      .click();

    await expect(page.getByText('-175').first()).toBeVisible();

    const downloadPromise = page.waitForEvent('download');
    await page.getByRole('button', { name: /Export history as CSV/i }).click();
    const download = await downloadPromise;
    const csvPath = await download.path();
    expect(csvPath).not.toBeNull();

    const csv = await readFile(csvPath!, 'utf8');
    expect(csv).toContain('Date,Consumed Calories,Exercise Calories Burned,Net Calories');
    expect(csv).toContain(',0,175,-175');
  });
});
