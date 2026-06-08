import { test, expect, type Locator, type Page } from '@playwright/test';

async function swipe(page: Page, target: Locator, direction: 'left' | 'right') {
  const box = await target.boundingBox();
  if (!box) throw new Error('Diary swipe area was not measurable');

  const startX = direction === 'left' ? box.x + box.width * 0.78 : box.x + box.width * 0.22;
  const endX = direction === 'left' ? box.x + box.width * 0.22 : box.x + box.width * 0.78;
  const y = box.y + Math.min(box.height * 0.35, 180);

  await page.mouse.move(startX, y);
  await page.mouse.down();
  await page.mouse.move(endX, y, { steps: 8 });
  await page.mouse.up();
}

test.describe('Diary swipe navigation', () => {
  test('switches adjacent days with horizontal swipes and stops at today', async ({ page }) => {
    await page.goto('/');
    await page.getByRole('button', { name: /skip onboarding/i }).click();

    const swipeArea = page.getByTestId('diary-day-swipe-area');
    const dateLabel = page.getByTestId('diary-date-label');

    await expect(dateLabel).toHaveText('Today');

    await swipe(page, swipeArea, 'right');
    await expect(dateLabel).toHaveText('Yesterday');

    await swipe(page, swipeArea, 'left');
    await expect(dateLabel).toHaveText('Today');

    await swipe(page, swipeArea, 'left');
    await expect(dateLabel).toHaveText('Today');
  });
});
