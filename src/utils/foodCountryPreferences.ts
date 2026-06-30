import { SUPPORTED_BRANDED_FOOD_COUNTRIES } from '@/services/food-database/supportedCountries';
import type { CountryCodePreference } from '@/stores/preferencesStore';

export const FOOD_COUNTRY_OPTIONS: Array<{ value: CountryCodePreference; label: string }> = [
  { value: null, label: 'None' },
  ...SUPPORTED_BRANDED_FOOD_COUNTRIES.map((country) => ({
    value: country.code,
    label: country.name,
  })),
];

export function getFoodCountryPreferenceLabel(countryCode: CountryCodePreference): string {
  return FOOD_COUNTRY_OPTIONS.find((option) => option.value === countryCode)?.label ?? 'None';
}
