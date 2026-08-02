import { findSuggestedBrandedDatabase, formatSetupDatabaseSize } from '../setup';
import type { BrandedFoodDatabaseManifestItem } from '@/services/food-database';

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
