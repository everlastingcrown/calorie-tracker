import { test, expect } from '@playwright/test';

test('notification opt-out defaults on and persists in light and dark themes', async ({ page }) => {
  await page.goto('/settings/display');
  const toggle = page.getByRole('switch', { name: 'In-app notifications', exact: true });
  await expect(toggle).toBeChecked();
  await toggle.click();
  await expect(toggle).not.toBeChecked();
  await page.reload();
  await expect(toggle).not.toBeChecked();
  await page.getByRole('button', { name: /use dark theme/i }).click();
  await expect(toggle).not.toBeChecked();
  await toggle.click();
  await page.reload();
  await expect(toggle).toBeChecked();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
});
