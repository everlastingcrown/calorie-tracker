import { FOOD_COUNTRY_OPTIONS, getFoodCountryPreferenceLabel } from '../foodCountryPreferences';

describe('food country preferences', () => {
  it('includes a clear option before supported branded food countries', () => {
    expect(FOOD_COUNTRY_OPTIONS[0]).toEqual({ value: null, label: 'None' });
    expect(FOOD_COUNTRY_OPTIONS).toEqual(
      expect.arrayContaining([
        { value: 'AU', label: 'Australia' },
        { value: 'JP', label: 'Japan' },
        { value: 'KR', label: 'South Korea' },
        { value: 'GB', label: 'United Kingdom' },
      ])
    );
  });

  it('returns the displayed dropdown label for the selected country', () => {
    expect(getFoodCountryPreferenceLabel('JP')).toBe('Japan');
    expect(getFoodCountryPreferenceLabel('KR')).toBe('South Korea');
    expect(getFoodCountryPreferenceLabel(null)).toBe('None');
    expect(getFoodCountryPreferenceLabel('ZZ')).toBe('None');
  });
});
