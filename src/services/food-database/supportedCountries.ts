export const SUPPORTED_BRANDED_FOOD_COUNTRY_CODES = [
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
] as const;

export type SupportedBrandedFoodCountryCode = (typeof SUPPORTED_BRANDED_FOOD_COUNTRY_CODES)[number];

export const SUPPORTED_BRANDED_FOOD_COUNTRY_NAMES: Record<SupportedBrandedFoodCountryCode, string> =
  {
    AT: 'Austria',
    AU: 'Australia',
    BE: 'Belgium',
    BR: 'Brazil',
    CA: 'Canada',
    CH: 'Switzerland',
    DE: 'Germany',
    DK: 'Denmark',
    EN: 'English',
    ES: 'Spain',
    FR: 'France',
    GB: 'United Kingdom',
    HK: 'Hong Kong',
    IE: 'Ireland',
    IN: 'India',
    IT: 'Italy',
    JP: 'Japan',
    KR: 'South Korea',
    MX: 'Mexico',
    NL: 'Netherlands',
    NZ: 'New Zealand',
    SE: 'Sweden',
    US: 'United States',
  };

export const SUPPORTED_BRANDED_FOOD_COUNTRIES = SUPPORTED_BRANDED_FOOD_COUNTRY_CODES.map(
  (code) => ({
    code,
    name: SUPPORTED_BRANDED_FOOD_COUNTRY_NAMES[code],
  })
).sort((a, b) => a.name.localeCompare(b.name));

export function countryNameForCode(countryCode: string): string {
  const code = countryCode.toUpperCase() as SupportedBrandedFoodCountryCode;
  return SUPPORTED_BRANDED_FOOD_COUNTRY_NAMES[code] ?? countryCode.toUpperCase();
}
