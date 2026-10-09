import { test, expect } from '@playwright/test';

for (const [action, label] of [
  ['scan', 'Scan barcode'],
  ['add', 'Food Library'],
  ['quick-add', 'Log calories without a food item'],
]) {
  test(`widget ${action} route opens its flow after diary startup`, async ({ page }) => {
    await page.goto(`/?widgetAction=${action}`);
    await expect(page.getByText(label, { exact: true })).toBeVisible();
    await expect(page).not.toHaveURL(/widgetAction=/);
  });
}
