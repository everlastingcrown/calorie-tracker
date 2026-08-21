import { expect, test } from '@playwright/test';
import { readFile } from 'node:fs/promises';

test.describe('Food diary CSV export', () => {
  test('exports all diary rows through Settings', async ({ page }) => {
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
      .getByRole('tab', { name: /settings/i })
      .first()
      .click();
    await page.getByRole('button', { name: /open food diary csv export/i }).click();

    await expect(page.getByTestId('diary-csv-export-screen')).toBeVisible();
    await expect(page.getByTestId('diary-csv-export-screen')).toHaveCSS(
      'background-color',
      'rgb(17, 24, 39)'
    );
    await expect(page.getByText('All data', { exact: true })).toBeVisible();

    let downloadPromise = page.waitForEvent('download');
    await page.getByRole('button', { name: /download food diary csv/i }).click();
    let download = await downloadPromise;
    let csvPath = await download.path();
    expect(csvPath).not.toBeNull();
    let csv = await readFile(csvPath!, 'utf8');

    expect(csv).toContain('Date,Meal Name,Food,Quantity,Calories,Protein,Carbs,Fat');
    expect(csv).toContain('2026-08-19,Snacks,CSV oats,50,100,5,15,2.5');
    expect(csv).toContain('2026-08-20,Breakfast,CSV oats,150,300,15,45,7.5');

    await page.getByRole('button', { name: /date range/i }).click();
    await page.getByRole('textbox', { name: /csv export start date/i }).fill('2026-08-20');
    await page.getByRole('textbox', { name: /csv export end date/i }).fill('2026-08-20');

    downloadPromise = page.waitForEvent('download');
    await page.getByRole('button', { name: /download food diary csv/i }).click();
    download = await downloadPromise;
    csvPath = await download.path();
    expect(csvPath).not.toBeNull();
    csv = await readFile(csvPath!, 'utf8');

    expect(csv).not.toContain('2026-08-19');
    expect(csv).toContain('2026-08-20,Breakfast,CSV oats,150,300,15,45,7.5');
  });
});
