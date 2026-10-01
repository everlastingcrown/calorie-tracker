import { DIARY_TUTORIAL_STEPS, getMeasuredSpotlightFrame } from '../DiaryTutorialOverlay';

describe('DiaryTutorialOverlay', () => {
  it('splits summary and radial-menu guidance into focused sub-steps', () => {
    expect(DIARY_TUTORIAL_STEPS.map(({ id }) => id)).toEqual([
      'add-food',
      'daily-summary-target',
      'daily-summary-remaining',
      'daily-summary-macros',
      'daily-summary-weekly',
      'radial-menu',
      'radial-quick-add',
      'radial-quick-add-meal',
      'radial-templates',
      'radial-scan',
      'radial-exercise',
      'navigation',
    ]);

    expect(DIARY_TUTORIAL_STEPS.filter((step) => step.target === 'summary')).toMatchObject([
      { summaryPage: 'calories', summaryMode: 'target' },
      { summaryPage: 'calories', summaryMode: 'remaining' },
      { summaryPage: 'macros', summaryMode: 'target' },
      { summaryPage: 'weekly', summaryMode: 'target' },
    ]);
    const radialMenuIndex = DIARY_TUTORIAL_STEPS.findIndex((step) => step.id === 'radial-menu');
    expect(DIARY_TUTORIAL_STEPS[radialMenuIndex]).toMatchObject({
      target: 'add',
      description: expect.stringMatching(/long-press the Add Food button to open the radial menu/i),
    });
    expect(DIARY_TUTORIAL_STEPS.slice(0, radialMenuIndex).every((step) => !step.radialAction)).toBe(
      true
    );
    expect(
      DIARY_TUTORIAL_STEPS.filter((step) => step.radialAction).map((step) => step.radialAction)
    ).toEqual(['quick_add', 'quick_add_meal', 'templates', 'scan', 'exercise']);
  });

  it.each([
    ['add food near the bottom', 702],
    ['radial action near the top', 186],
    ['radial action in the middle', 443],
  ])('centers the %s across Android window origins', (_, screenY) => {
    const statusBarHeight = 24;
    const targetY = screenY - statusBarHeight;
    const frame = getMeasuredSpotlightFrame(318, targetY, 56, 56, 0, 0, statusBarHeight);

    expect(frame).toEqual({ left: 318, top: screenY, width: 56, height: 56, radius: 28 });
    expect(getMeasuredSpotlightFrame(318, screenY, 56, 56, 0, 0)).toEqual(frame);
  });
});
