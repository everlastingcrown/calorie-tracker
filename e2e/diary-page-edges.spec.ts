import { test, expect } from '@playwright/test';

for (const theme of ['light', 'dark'] as const) {
  test(`Diary has no side borders in ${theme} mode`, async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/');
    await page
      .getByRole('tab', { name: /settings/i })
      .first()
      .click();
    await page.getByRole('button', { name: 'Open Display & food settings' }).click();
    await page.getByRole('button', { name: new RegExp(`^use ${theme} theme$`, 'i') }).click();
    await page.goto('/');

    const screen = page.getByTestId('diary-screen');
    const header = page.getByTestId('diary-selected-day-header');
    const content = page.getByTestId('diary-day-content');
    await expect(screen).toHaveCSS(
      'background-color',
      theme === 'dark' ? 'rgb(17, 24, 39)' : 'rgb(249, 250, 251)'
    );
    for (const surface of [screen, header, content]) {
      await expect(surface).toHaveCSS('border-left-width', '0px');
      await expect(surface).toHaveCSS('border-right-width', '0px');
    }
    await expect(header).toHaveCSS('border-bottom-width', '1px');
    await expect(header).toHaveCSS('padding-left', '16px');
    await expect(header).toHaveCSS('padding-right', '16px');
    await expect(header).toHaveCSS(
      'background-color',
      theme === 'dark' ? 'rgb(31, 41, 55)' : 'rgb(255, 255, 255)'
    );
    await expect(page.getByTestId('meal-section-breakfast')).toBeVisible();
    await expect(page.getByTestId('diary-current-energy-value')).toHaveText('0');
  });
}
