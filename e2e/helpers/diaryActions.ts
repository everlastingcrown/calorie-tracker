import type { Page } from '@playwright/test';

export async function releaseAddRadialAction(
  page: Page,
  actionName: RegExp | string
): Promise<void> {
  const addButton = page.getByRole('button', { name: /add food to diary/i });
  await addButton.scrollIntoViewIfNeeded();
  const addBox = await addButton.boundingBox();
  if (!addBox) throw new Error('Add food button was not measurable');

  await page.mouse.move(addBox.x + addBox.width / 2, addBox.y + addBox.height / 2);
  await page.mouse.down();
  await page.waitForTimeout(450);

  const actionButton = page.getByRole('button', { name: actionName });
  await actionButton.waitFor({ state: 'visible' });
  const actionBox = await actionButton.boundingBox();
  if (!actionBox) throw new Error('Add radial action was not measurable');

  await page.mouse.move(actionBox.x + actionBox.width / 2, actionBox.y + actionBox.height / 2, {
    steps: 6,
  });
  await page.mouse.up();
}

export async function openQuickAddFromRadial(page: Page): Promise<void> {
  await releaseAddRadialAction(page, /^quick add calories$/i);
}

export async function openQuickAddMealFromRadial(page: Page): Promise<void> {
  await releaseAddRadialAction(page, /^recent meals$/i);
}

export async function openTemplatesFromRadial(page: Page): Promise<void> {
  await releaseAddRadialAction(page, /^saved meals$/i);
}

export async function openScanFromRadial(page: Page): Promise<void> {
  await releaseAddRadialAction(page, /scan product barcode/i);
}

export async function openExerciseFromRadial(page: Page): Promise<void> {
  await releaseAddRadialAction(page, /add exercise burn/i);
}
