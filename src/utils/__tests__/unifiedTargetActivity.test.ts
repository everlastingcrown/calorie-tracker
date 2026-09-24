import { rebaseTargetForActivity } from '../unifiedTargetActivity';

describe('unified target activity', () => {
  it('changes the target by the ratio of activity levels without compounding', () => {
    expect(rebaseTargetForActivity(2000, 'moderate', 'active')).toBe(2226);
    expect(rebaseTargetForActivity(2226, 'active', 'moderate')).toBe(2000);
  });
});
