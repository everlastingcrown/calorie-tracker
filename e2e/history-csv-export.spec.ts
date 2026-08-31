import { expect, test } from '@playwright/test';
import { readFile } from 'node:fs/promises';

test.describe('History CSV export', () => {
  test('exports all daily totals or a selected date range from History', async ({ page }) => {
    await page.addInitScript(() => {
      window.localStorage.setItem(
        'calorie-tracker:app-preferences',
        JSON.stringify({ theme: 'dark' })
      );
      window.localStorage.setItem(
        'calorie-tracker:foods',
        JSON.stringify([
          {
            id: 'csv-food',
            name: 'CSV oats',
            caloriesPer100g: 200,
            proteinPer100g: 10,
            carbsPer100g: 30,
            fatPer100g: 5,
            servingSizeG: 100,
            barcode: null,
            source: 'user',
            createdAt: '2026-08-20T08:00:00.000Z',
          },
        ])
      );
      window.localStorage.setItem(
        'calorie-tracker:diary-entries',
        JSON.stringify([
          {
            id: 'csv-entry',
            foodId: 'csv-food',
            date: '2026-08-20',
            mealType: 'breakfast',
            quantityG: 150,
            createdAt: '2026-08-20T08:30:00.000Z',
          },
          {
            id: 'csv-entry-outside-range',
            foodId: 'csv-food',
            date: '2026-08-19',
            mealType: 'snack',
            quantityG: 50,
            createdAt: '2026-08-19T15:00:00.000Z',
          },
        ])
      );
    });
    await page.goto('/');
    await page
      .getByRole('tab', { name: /history/i })
      .first()
      .click();

    await expect(page.getByTestId('history-screen')).toHaveCSS(
      'background-color',
      'rgb(17, 24, 39)'
    );
    await page.getByRole('button', { name: /export history as csv/i }).click();
    await expect(page.getByText('All data', { exact: true })).toBeVisible();

    let downloadPromise = page.waitForEvent('download');
    await page.getByRole('button', { name: /download calorie history csv/i }).click();
    let download = await downloadPromise;
    let csvPath = await download.path();
    expect(csvPath).not.toBeNull();
    let csv = await readFile(csvPath!, 'utf8');

    expect(csv).toContain('Date,Consumed Calories,Exercise Calories Burned,Net Calories');
    expect(csv).toContain('2026-08-19,100,0,100');
    expect(csv).toContain('2026-08-20,300,0,300');

    await page.getByRole('button', { name: /export history as csv/i }).click();
    await page.getByRole('button', { name: /date range/i }).click();
    await page.getByRole('textbox', { name: /csv export start date/i }).fill('2026-08-20');
    await page.getByRole('textbox', { name: /csv export end date/i }).fill('2026-08-20');

    downloadPromise = page.waitForEvent('download');
    await page.getByRole('button', { name: /download calorie history csv/i }).click();
    download = await downloadPromise;
    csvPath = await download.path();
    expect(csvPath).not.toBeNull();
    csv = await readFile(csvPath!, 'utf8');

    expect(csv).not.toContain('2026-08-19');
    expect(csv).toContain('2026-08-20,300,0,300');
  });
});
