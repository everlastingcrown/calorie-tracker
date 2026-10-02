import { expect, test } from '@playwright/test';

test.describe('Diary tutorial', () => {
  test('walks forward and backward through interactive diary guidance', async ({ page }) => {
    await page.goto('/');
    await page.evaluate(() => {
      window.localStorage.setItem('calorie-tracker:onboarding-completed', '1');
      window.localStorage.setItem('calorie-tracker:health-disclaimer-accepted-version', '1');
      window.localStorage.setItem('calorie-tracker:add-food-hold-tooltip-dismissed', '1');
      window.localStorage.setItem(
        'calorie-tracker:targets',
        JSON.stringify([
          {
            id: 'tutorial-target',
            calories: 2000,
            proteinG: 120,
            carbsG: 220,
            fatG: 70,
            effectiveFrom: '2000-01-01',
          },
        ])
      );
      window.localStorage.removeItem('calorie-tracker:diary-tutorial-completed');
    });
    await page.reload();

    const overlay = page.getByTestId('diary-tutorial-overlay');
    const next = page.getByRole('button', { name: 'Next diary tutorial step' });
    await expect(overlay).toBeVisible();
    await expect(page.getByText('Add a food', { exact: true })).toBeVisible();
    await expect(page.getByText(/tap the Add Food \(\+\) button to search/i)).toBeVisible();

    const spotlightBox = await page.getByTestId('diary-tutorial-spotlight').boundingBox();
    expect(spotlightBox).toBeTruthy();
    await page.mouse.click(
      spotlightBox!.x + spotlightBox!.width / 2,
      spotlightBox!.y + spotlightBox!.height / 2
    );
    await expect(page.getByText('Add a food', { exact: true })).toBeVisible();
    await page.getByText('Add a food', { exact: true }).click();
    await expect(page.getByText('Add a food', { exact: true })).toBeVisible();
    await page.mouse.move(2, 400);
    await page.mouse.down();
    await page.waitForTimeout(550);
    await page.mouse.up();
    await expect(page.getByText('Add a food', { exact: true })).toBeVisible();
    await page.mouse.down();
    await page.mouse.move(90, 400, { steps: 5 });
    await page.mouse.move(2, 400, { steps: 5 });
    await page.mouse.up();
    await expect(page.getByText('Add a food', { exact: true })).toBeVisible();

    const session = await page.context().newCDPSession(page);
    await session.send('Input.dispatchTouchEvent', {
      type: 'touchStart',
      touchPoints: [
        { x: 2, y: 400, id: 1 },
        { x: 80, y: 400, id: 2 },
      ],
    });
    await session.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    await expect(page.getByText('Add a food', { exact: true })).toBeVisible();
    await session.send('Input.dispatchTouchEvent', {
      type: 'touchStart',
      touchPoints: [{ x: 2, y: 2, id: 1 }],
    });
    await session.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    await session.detach();
    await expect(page.getByText('Your calorie target', { exact: true })).toBeVisible();
    await expect(page.getByTestId('diary-calorie-summary-mode-label')).toHaveText('Target');

    await next.click();
    await expect(page.getByText('See what remains', { exact: true })).toBeVisible();
    await expect(page.getByTestId('diary-calorie-summary-mode-label')).toHaveText('Remaining');

    await page.getByRole('button', { name: 'Previous diary tutorial step' }).click();
    await expect(page.getByText('Your calorie target', { exact: true })).toBeVisible();
    await expect(page.getByTestId('diary-calorie-summary-mode-label')).toHaveText('Target');

    await next.click();
    await next.click();
    await expect(page.getByText('Review your macros', { exact: true })).toBeVisible();
    await expect(page.getByTestId('diary-macro-details')).toBeVisible();

    await next.click();
    await expect(page.getByText('See your weekly average', { exact: true })).toBeVisible();
    await expect(page.getByTestId('diary-weekly-details')).toBeVisible();

    await next.click();
    await expect(page.getByText('Open the radial menu', { exact: true })).toBeVisible();
    await expect(
      page.getByText(/long-press the Add Food button to open the radial menu/i)
    ).toBeVisible();
    await expect(page.getByTestId('diary-add-food-button')).toBeVisible();

    const radialSteps = [
      ['Quick: add calories', 'add-radial-quick-add'],
      ['Recent: repeat a meal', 'add-radial-quick-add-meal'],
      ['Meals: use a template', 'add-radial-templates'],
      ['Scan a barcode', 'add-radial-scan'],
      ['Log exercise', 'add-radial-exercise'],
    ] as const;
    for (const [title, testId] of radialSteps) {
      await next.click();
      await expect(page.getByText(title, { exact: true })).toBeVisible();
      await expect(page.getByTestId(testId)).toBeVisible();
    }

    await next.click();
    await expect(page.getByText('History and settings', { exact: true })).toBeVisible();
    await page.getByRole('button', { name: 'Done with diary tutorial' }).click();
    await expect(overlay).toHaveCount(0);
    await expect
      .poll(() =>
        page.evaluate(() => window.localStorage.getItem('calorie-tracker:diary-tutorial-completed'))
      )
      .toBe('1');
  });

  for (const viewport of [
    { width: 375, height: 667 },
    { width: 768, height: 1024 },
    { width: 1440, height: 900 },
  ]) {
    test(`outlines the rendered buttons at ${viewport.width}x${viewport.height}`, async ({
      page,
    }) => {
      await page.setViewportSize(viewport);
      await page.goto('/');
      await page.evaluate(() => {
        window.localStorage.setItem('calorie-tracker:onboarding-completed', '1');
        window.localStorage.setItem('calorie-tracker:health-disclaimer-accepted-version', '1');
        window.localStorage.setItem('calorie-tracker:add-food-hold-tooltip-dismissed', '1');
        window.localStorage.removeItem('calorie-tracker:diary-tutorial-completed');
      });
      await page.reload();

      const next = page.getByRole('button', { name: 'Next diary tutorial step' });
      const spotlight = page.getByTestId('diary-tutorial-spotlight');
      async function expectAligned(testId: string) {
        const target = page.getByTestId(testId);
        await expect(target).toBeVisible();
        await expect(spotlight).toBeVisible();
        await expect
          .poll(async () => {
            const [targetBox, outlineBox] = await Promise.all([
              target.boundingBox(),
              spotlight.boundingBox(),
            ]);
            if (!targetBox || !outlineBox) return 'missing box';
            const aligned = (['x', 'y', 'width', 'height'] as const).every(
              (key) => Math.abs(targetBox[key] - outlineBox[key]) <= 1
            );
            return aligned ? 'aligned' : JSON.stringify({ targetBox, outlineBox });
          })
          .toBe('aligned');
      }

      await expectAligned('diary-add-food-button');
      for (let index = 0; index < 5; index++) await next.click();
      await expectAligned('diary-add-food-button');
      for (const testId of [
        'add-radial-quick-add',
        'add-radial-quick-add-meal',
        'add-radial-templates',
        'add-radial-scan',
        'add-radial-exercise',
      ]) {
        await next.click();
        await expectAligned(testId);
      }

      await page.getByRole('button', { name: 'Close diary tutorial' }).click();
      await page.getByTestId('diary-add-food-button').click();
      await expect(page.getByPlaceholder('Search foods')).toBeVisible();
    });
  }

  test('replays from Help and can be explicitly closed', async ({ page }) => {
    await page.goto('/');
    await page.evaluate(() => {
      window.localStorage.setItem('calorie-tracker:onboarding-completed', '1');
      window.localStorage.setItem('calorie-tracker:health-disclaimer-accepted-version', '1');
      window.localStorage.setItem('calorie-tracker:diary-tutorial-completed', '1');
    });
    await page.reload();
    await page
      .getByRole('tab', { name: /settings/i })
      .first()
      .click();
    await page.getByRole('button', { name: 'Open Display & food settings' }).click();
    await page.getByRole('button', { name: 'Use Dark theme' }).click();
    await page.getByRole('button', { name: /back to settings/i }).click();
    await page.getByRole('button', { name: 'Open Help & guides settings' }).click();
    await page.getByRole('button', { name: 'Replay diary tutorial' }).click();
    await expect(page.getByText('Add a food', { exact: true })).toBeVisible();
    const spotlight = page.getByTestId('diary-tutorial-spotlight');
    await expect(spotlight).toBeVisible();
    async function expectVerticalAlignment(testId: string) {
      const target = page.getByTestId(testId).filter({ visible: true });
      await expect
        .poll(async () => {
          const [targetBox, outline] = await Promise.all([
            target.boundingBox(),
            spotlight.boundingBox(),
          ]);
          return targetBox && outline ? Math.abs(targetBox.y - outline.y) : null;
        })
        .toBeLessThanOrEqual(1);
    }
    await expectVerticalAlignment('diary-add-food-button');
    const background = page.getByTestId('diary-tutorial-background');
    async function tapOpenArea() {
      const outline = await spotlight.boundingBox();
      expect(outline).toBeTruthy();
      const guide = await page.getByText(/Diary guide ·/).textContent();
      await page.mouse.click(outline!.x + outline!.width / 2, outline!.y + outline!.height / 2);
      await expect(page.getByText(guide!, { exact: true })).toBeVisible();
      await background.click({ position: { x: 2, y: 400 } });
    }

    for (let index = 0; index < 5; index++) {
      await tapOpenArea();
      await expect(page.getByText(`Diary guide · ${index + 2} of 12`)).toBeVisible();
    }
    await expectVerticalAlignment('diary-add-food-button');
    for (const testId of [
      'add-radial-quick-add',
      'add-radial-quick-add-meal',
      'add-radial-templates',
      'add-radial-scan',
      'add-radial-exercise',
    ]) {
      await tapOpenArea();
      await expectVerticalAlignment(testId);
    }
    await tapOpenArea();
    await expect(page.getByText('History and settings', { exact: true })).toBeVisible();
    await tapOpenArea();
    await expect(page.getByTestId('diary-tutorial-overlay')).toHaveCount(0);
  });
});
