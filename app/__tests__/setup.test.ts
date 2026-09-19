import { Alert } from 'react-native';
import { findSuggestedBrandedDatabase, finishSetup, formatSetupDatabaseSize } from '../setup';
import type { BrandedFoodDatabaseManifestItem } from '@/services/food-database';
import type { Target } from '@/types';

const databases: BrandedFoodDatabaseManifestItem[] = [
  {
    id: 'off-us',
    countryCode: 'US',
    countryName: 'United States',
    version: '2026-06',
    foodCount: 1250,
    url: 'https://example.com/us.json',
    sha256: 'a'.repeat(64),
    sizeBytes: 4096,
    source: 'Open Food Facts',
    license: 'ODbL 1.0',
  },
  {
    id: 'off-au',
    countryCode: 'AU',
    countryName: 'Australia',
    version: '2026-06',
    foodCount: 900,
    url: 'https://example.com/au.json',
    sha256: 'b'.repeat(64),
    sizeBytes: 2 * 1024 * 1024,
    source: 'Open Food Facts',
    license: 'ODbL 1.0',
  },
  {
    id: 'off-kr',
    countryCode: 'KR',
    countryName: 'South Korea',
    version: '2026-06',
    foodCount: 1100,
    url: 'https://example.com/kr.json',
    sha256: 'c'.repeat(64),
    sizeBytes: 1024 * 1024,
    source: 'Open Food Facts',
    license: 'ODbL 1.0',
  },
];

describe('setup branded database suggestion helpers', () => {
  it('finds the recommended branded database for the user country', () => {
    expect(findSuggestedBrandedDatabase(databases, ' au ')?.id).toBe('off-au');
    expect(findSuggestedBrandedDatabase(databases, 'kr')?.id).toBe('off-kr');
  });

  it('returns null when no recommended country database is available', () => {
    expect(findSuggestedBrandedDatabase(databases, 'GB')).toBeNull();
    expect(findSuggestedBrandedDatabase(databases, null)).toBeNull();
  });

  it('formats database download sizes for setup copy', () => {
    expect(formatSetupDatabaseSize(512)).toBe('512 B');
    expect(formatSetupDatabaseSize(4096)).toBe('4.0 KB');
    expect(formatSetupDatabaseSize(2 * 1024 * 1024)).toBe('2.0 MB');
    expect(formatSetupDatabaseSize(null)).toBeNull();
  });
});

describe('finishSetup', () => {
  it('navigates without showing an alert when setup persistence succeeds', async () => {
    const target: Target = {
      id: 'target-1',
      calories: 2000,
      proteinG: null,
      carbsG: null,
      fatG: null,
      maintenanceCalories: null,
      effectiveFrom: '2026-09-06',
    };
    const saveTarget = jest.fn();
    const completeOnboarding = jest.fn().mockResolvedValue(undefined);
    const replace = jest.fn();
    const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => undefined);

    await finishSetup({ target, saveTarget, completeOnboarding, replace });

    expect(saveTarget).toHaveBeenCalledWith(target);
    expect(completeOnboarding).toHaveBeenCalledTimes(1);
    expect(alert).not.toHaveBeenCalled();
    expect(replace).toHaveBeenCalledWith('/(tabs)');
  });
});

describe('finishSetup without a target', () => {
  it('completes onboarding without saving a target when the optional step was skipped', async () => {
    const saveTarget = jest.fn();
    const completeOnboarding = jest.fn().mockResolvedValue(undefined);
    const replace = jest.fn();

    await finishSetup({ target: null, saveTarget, completeOnboarding, replace });

    expect(saveTarget).not.toHaveBeenCalled();
    expect(completeOnboarding).toHaveBeenCalledTimes(1);
    expect(replace).toHaveBeenCalledWith('/(tabs)');
  });
});
