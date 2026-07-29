import { test, expect } from '@playwright/test';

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

test.describe('Diary date navigation', () => {
  test('ignores horizontal drags and keeps vertical scrolling available', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 640 });
    await page.goto('/');

    const diaryContent = page.getByTestId('diary-day-content');
    const diaryScrollView = page.getByTestId('diary-scroll-view');
    const dateLabel = page.getByTestId('diary-date-label');
    const box = await diaryContent.boundingBox();
    if (!box) throw new Error('Diary content was not measurable');

    const startX = box.x + box.width * 0.78;
    const endX = box.x + box.width * 0.22;
    const y = box.y + Math.min(box.height * 0.35, 180);
    const initialTransform = await diaryContent.evaluate(
      (element) => window.getComputedStyle(element).transform
    );

    await expect(dateLabel).toHaveText('Today');
    await page.mouse.move(startX, y);
    await page.mouse.down();
    await page.mouse.move(endX, y, { steps: 8 });
    await page.mouse.up();

    await expect(dateLabel).toHaveText('Today');
    await expect
      .poll(async () =>
        diaryContent.evaluate((element) => window.getComputedStyle(element).transform)
      )
      .toBe(initialTransform);

    await expect(diaryScrollView).toHaveCSS('overflow-y', 'auto');
    await diaryScrollView.hover();
    await page.mouse.wheel(0, 500);
    await expect(dateLabel).toHaveText('Today');
  });

  test('jumps to a picked date and keeps it after tab navigation', async ({ page }) => {
    await page.goto('/');

    const pickedDate = dateOffset(3);
    const pickedDateString = formatDate(pickedDate);
    const pickedDateLabel = diaryDateLabel(pickedDate);

    await page.getByRole('button', { name: /open diary date picker/i }).click();
    if (pickedDate.getMonth() !== new Date().getMonth()) {
      await page.getByRole('button', { name: /next month/i }).click();
    }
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
