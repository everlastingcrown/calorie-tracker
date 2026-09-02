import { test, expect } from '@playwright/test';

test.describe('App shell', () => {
  test('loads without error', async ({ page }) => {
    await page.goto('/');
    await expect(page).not.toHaveTitle('Error');
    await expect(page.locator('#root')).toBeVisible();
  });

  test('shows primary tab buttons', async ({ page }) => {
    await page.goto('/');

    await expect(page.getByRole('tab')).toHaveCount(3);
    await expect(page.getByRole('tab', { name: /Diary/i }).first()).toBeVisible();
    await expect(page.getByRole('tab', { name: /Search/i })).toHaveCount(0);
    await expect(page.getByRole('tab', { name: /History/i }).first()).toBeVisible();
    await expect(page.getByRole('tab', { name: /Settings/i }).first()).toBeVisible();
    await expect(page.getByRole('tab', { name: /tabIcon/i })).toHaveCount(0);
  });

  test('keeps tab labels accessible when icons are rendered', async ({ page }) => {
    await page.goto('/');
    await expect(page.getByRole('tab', { name: /Diary/i }).first()).toHaveAttribute(
      'aria-selected',
      'true'
    );
    await expect(page.getByRole('tab', { name: /History/i }).first()).toHaveAttribute(
      'aria-selected',
      'false'
    );
    await expect(page.getByRole('tab', { name: /Settings/i }).first()).toHaveAttribute(
      'aria-selected',
      'false'
    );
  });
});

test.describe('Tab navigation', () => {
  test('Diary tab is active by default', async ({ page }) => {
    await page.goto('/');
    await expect(page.getByText('Diary').first()).toBeVisible();
  });

  test('navigates to Settings tab', async ({ page }) => {
    await page.goto('/');
    await page
      .getByRole('tab', { name: /Settings/i })
      .first()
      .click();
    await expect(page.getByText('Settings').first()).toBeVisible();
  });

  test('scrolls through Settings sections on short screens', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 520 });
    await page.goto('/');
    await page
      .getByRole('tab', { name: /Settings/i })
      .first()
      .click();

    const aboutSection = page.getByRole('button', {
      name: 'Open About, privacy & data settings',
    });
    await expect(aboutSection).not.toBeInViewport();
    await aboutSection.scrollIntoViewIfNeeded();
    await expect(aboutSection).toBeInViewport();
  });

  test('navigates to History tab', async ({ page }) => {
    await page.goto('/');
    await page
      .getByRole('tab', { name: /History/i })
      .first()
      .click();
    await expect(page.getByText('History').first()).toBeVisible();
    await expect(page.getByText('Trend').first()).toBeVisible();
    await expect(page.getByRole('button', { name: /Export history as CSV/i })).toBeVisible();
  });

  test('navigates back to Diary tab from Settings', async ({ page }) => {
    await page.goto('/');
    await page
      .getByRole('tab', { name: /Settings/i })
      .first()
      .click();
    await page.getByRole('tab', { name: /Diary/i }).first().click();
    await expect(page.getByText('Diary').first()).toBeVisible();
  });
});
