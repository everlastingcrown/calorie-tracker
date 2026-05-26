import type { Target } from '@/types';
import { installMockLocalStorage } from '../testUtils/webStorageTestUtils';
import { clearWebTargetsForTests, saveWebTarget } from '../webTargets';

function target(id: string, effectiveFrom: string, calories = 2100): Target {
  return {
    id,
    calories,
    proteinG: null,
    carbsG: null,
    fatG: null,
    effectiveFrom,
  };
}

describe('targetsStore web persistence', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    installMockLocalStorage();
    globalThis.localStorage.clear();
  });

  it('loads the current persisted web target after the store module is reloaded', () => {
    clearWebTargetsForTests();
    saveWebTarget(target('old', '2026-04-01', 1900));
    saveWebTarget(target('current', '2026-04-14', 2200));
    saveWebTarget(target('future', '2026-05-01', 2400));

    jest.resetModules();
    const reloaded = require('../webTargets') as typeof import('../webTargets');

    expect(reloaded.findCurrentWebTarget('2026-04-20')).toEqual(
      target('current', '2026-04-14', 2200)
    );
  });
});
