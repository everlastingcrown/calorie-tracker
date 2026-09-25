import { DIARY_TUTORIAL_STEPS } from '../DiaryTutorialOverlay';

describe('DiaryTutorialOverlay', () => {
  it('splits summary and radial-menu guidance into focused sub-steps', () => {
    expect(DIARY_TUTORIAL_STEPS.map(({ id }) => id)).toEqual([
      'add-food',
      'daily-summary-target',
      'daily-summary-remaining',
      'daily-summary-weekly',
      'daily-summary-macros',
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
      { summaryPage: 'weekly', summaryMode: 'target' },
      { summaryPage: 'macros', summaryMode: 'target' },
    ]);
    expect(
      DIARY_TUTORIAL_STEPS.filter((step) => step.radialAction).map((step) => step.radialAction)
    ).toEqual(['quick_add', 'quick_add_meal', 'templates', 'scan', 'exercise']);
  });
});
