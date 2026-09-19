import { DIARY_TUTORIAL_STEPS } from '../DiaryTutorialOverlay';

describe('DiaryTutorialOverlay', () => {
  it('covers the diary controls in a coherent order', () => {
    expect(DIARY_TUTORIAL_STEPS.map(({ id }) => id)).toEqual([
      'add-food',
      'daily-summary',
      'radial-menu',
      'navigation',
    ]);

    const copy = DIARY_TUTORIAL_STEPS.flatMap((step) => [step.description, ...step.points]).join(
      ' '
    );
    expect(copy).toContain('date');
    expect(copy).toContain('calorie target');
    expect(copy).toContain('Target or Remaining');
    expect(copy).toContain('weekly average and macro views');
    expect(copy).toContain('Press and hold the green +');
    expect(copy).toContain('Quick add calories');
    expect(copy).toContain('Quick add meal');
    expect(copy).toContain('Templates');
    expect(copy).toContain('Exercise');
    expect(copy).toContain('Scan');
    expect(copy).toContain('History');
    expect(copy).toContain('Settings');
  });
});
