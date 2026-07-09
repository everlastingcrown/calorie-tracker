import { test, expect, type Locator, type Page } from '@playwright/test';

const DAY_SWITCH_TIMEOUT_MS = 500;

function formatDate(date: Date): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}

function dateOffset(days: number): Date {
  const next = new Date();
  next.setDate(next.getDate() + days);
  return next;
}

function diaryDateLabel(date: Date): string {
  return date.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' });
}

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
  test('moves the diary page with the pointer before changing days', async ({ page }) => {
    await page.goto('/');

    const swipeArea = page.getByTestId('diary-day-swipe-area');
    const dateLabel = page.getByTestId('diary-date-label');
    const box = await swipeArea.boundingBox();
    if (!box) throw new Error('Diary swipe area was not measurable');

    const startX = box.x + box.width * 0.78;
    const midX = box.x + box.width * 0.5;
    const y = box.y + Math.min(box.height * 0.35, 180);

    await expect(dateLabel).toHaveText('Today');
    await page.mouse.move(startX, y);
    await page.mouse.down();
    await page.mouse.move(midX, y, { steps: 4 });

    await expect
      .poll(async () => swipeArea.evaluate((element) => window.getComputedStyle(element).transform))
      .not.toBe('none');
    await expect(dateLabel).toHaveText('Today');

    await page.mouse.up();
    await expect(dateLabel).toHaveText(diaryDateLabel(dateOffset(1)), {
      timeout: DAY_SWITCH_TIMEOUT_MS,
    });
  });

  test('switches adjacent days with horizontal swipes, including future days', async ({ page }) => {
    await page.goto('/');

    const swipeArea = page.getByTestId('diary-day-swipe-area');
    const dateLabel = page.getByTestId('diary-date-label');
    const tomorrowLabel = diaryDateLabel(dateOffset(1));

    await expect(dateLabel).toHaveText('Today');

    await swipe(page, swipeArea, 'right');
    await expect(dateLabel).toHaveText('Yesterday', { timeout: DAY_SWITCH_TIMEOUT_MS });

    await swipe(page, swipeArea, 'left');
    await expect(dateLabel).toHaveText('Today', { timeout: DAY_SWITCH_TIMEOUT_MS });

    await swipe(page, swipeArea, 'left');
    await expect(dateLabel).toHaveText(tomorrowLabel, { timeout: DAY_SWITCH_TIMEOUT_MS });
  });

  test('jumps to a picked date and keeps it after tab navigation', async ({ page }) => {
    await page.goto('/');

    const pickedDate = dateOffset(3);
    const pickedDateString = formatDate(pickedDate);
    const pickedDateLabel = diaryDateLabel(pickedDate);

    await page.getByRole('button', { name: /open diary date picker/i }).click();
    await page.getByTestId(`diary-calendar-day-${pickedDateString}`).click();

    await expect(page.getByTestId('diary-date-label')).toHaveText(pickedDateLabel, {
      timeout: DAY_SWITCH_TIMEOUT_MS,
    });

    await page.getByRole('tab', { name: /settings/i }).click();
    await page.getByRole('tab', { name: /diary/i }).click();

    await expect(page.getByTestId('diary-date-label')).toHaveText(pickedDateLabel);
  });

  test('browses calendar months and dismisses without changing the diary date', async ({
    page,
  }) => {
    await page.goto('/');

    await page.getByRole('button', { name: /open diary date picker/i }).click();
    const currentMonth = await page.getByTestId('diary-calendar-month').textContent();
    await page.getByRole('button', { name: /next month/i }).click();
    await expect(page.getByTestId('diary-calendar-month')).not.toHaveText(currentMonth ?? '');
    await page.getByRole('button', { name: /cancel date picker/i }).click();

    await expect(page.getByTestId('diary-date-label')).toHaveText('Today');
    await expect(page.getByTestId('diary-date-picker')).not.toBeVisible();
  });
});
