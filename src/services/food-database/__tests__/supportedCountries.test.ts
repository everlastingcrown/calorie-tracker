import {
  SUPPORTED_BRANDED_FOOD_COUNTRIES,
  SUPPORTED_BRANDED_FOOD_COUNTRY_CODES,
  countryNameForCode,
} from '../supportedCountries';

describe('supported branded food countries', () => {
  it('includes every country with a branded database manifest asset', () => {
    expect(SUPPORTED_BRANDED_FOOD_COUNTRY_CODES).toEqual([
      'AT',
      'AU',
      'BE',
      'BR',
      'CA',
      'CH',
      'DE',
      'DK',
      'EN',
      'ES',
      'FR',
      'GB',
      'HK',
      'IE',
      'IN',
      'IT',
      'JP',
      'KR',
      'MX',
      'NL',
      'NZ',
      'SE',
      'US',
    ]);
  });

  it('exposes sorted country names for Settings', () => {
    expect(SUPPORTED_BRANDED_FOOD_COUNTRIES.map((country) => country.name)).toEqual([
      'Australia',
      'Austria',
      'Belgium',
      'Brazil',
      'Canada',
      'Denmark',
      'English',
      'France',
      'Germany',
      'Hong Kong',
      'India',
      'Ireland',
      'Italy',
      'Japan',
      'Mexico',
      'Netherlands',
      'New Zealand',
      'South Korea',
      'Spain',
      'Sweden',
      'Switzerland',
      'United Kingdom',
      'United States',
    ]);
  });

  it('maps country codes to names with an uppercase fallback', () => {
    expect(countryNameForCode('jp')).toBe('Japan');
    expect(countryNameForCode('kr')).toBe('South Korea');
    expect(countryNameForCode('zz')).toBe('ZZ');
  });
});
