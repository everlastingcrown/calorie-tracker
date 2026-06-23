import {
  buildFoodSourceAttributions,
  foodSourceAttributions,
  formatFoodCount,
  parseFoodManifest,
} from '../foodAttribution';

describe('food attribution manifest', () => {
  it('parses source license metadata from the bundled manifest', () => {
    expect(foodSourceAttributions).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          name: 'USDA FoodData Central',
          licenseType: 'CC0 1.0 Universal (public domain)',
          foodCountLabel: '107 foods',
        }),
        expect.objectContaining({
          name: 'Australian Food Composition Database',
          licenseType: 'Creative Commons Attribution 4.0 Australia (CC BY 4.0)',
          foodCountLabel: '1,585 foods',
        }),
        expect.objectContaining({
          name: 'Open Food Facts',
          licenseType: 'Open Database License (ODbL) 1.0; Database Contents License (DbCL) 1.0',
          foodCountLabel: '0 foods bundled; fetched on demand',
        }),
      ])
    );
  });

  it('rejects malformed manifests', () => {
    expect(() => parseFoodManifest({ schemaVersion: 2, generatedAt: '', sources: [] })).toThrow(
      'schema version'
    );
    expect(() =>
      parseFoodManifest({
        schemaVersion: 1,
        generatedAt: '2026-06-09T00:00:00.000Z',
        sources: [{ id: 'usda', foodCount: -1 }],
      })
    ).toThrow('sources');
  });

  it('derives attribution metadata from generated food seed manifests', () => {
    const parsed = parseFoodManifest(
      {
        generatedAt: '2026-06-11T06:08:16.588Z',
        stagingSchemaVersion: 2,
        sources: [
          {
            sourceId: 'usda-foundation',
            provider: 'usda',
            releaseDate: '2019-04-01',
            license: 'public-domain',
            stagingRecordCount: 135,
          },
          {
            sourceId: 'afcd-release-3',
            provider: 'afcd',
            releaseDate: '2025-12-23',
            license: 'CC BY 4.0',
            stagingRecordCount: 1588,
          },
        ],
      },
      [{ source: 'usda' }, { source: 'afcd' }, { source: 'afcd' }]
    );

    expect(parsed.sources).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ id: 'usda', foodCount: 1, usage: 'bundled' }),
        expect.objectContaining({ id: 'afcd', foodCount: 2, usage: 'bundled' }),
        expect.objectContaining({ id: 'openfoodfacts', foodCount: 0, usage: 'on_demand' }),
      ])
    );
  });

  it('formats bundled and on-demand food counts', () => {
    expect(formatFoodCount(1, 'bundled')).toBe('1 food');
    expect(formatFoodCount(12, 'bundled')).toBe('12 foods');
    expect(formatFoodCount(0, 'on_demand')).toBe('0 foods bundled; fetched on demand');
  });

  it('builds accessible link labels for each source', () => {
    const attributions = buildFoodSourceAttributions({
      schemaVersion: 1,
      generatedAt: '2026-06-09T00:00:00.000Z',
      sources: [
        {
          id: 'off',
          name: 'Open Food Facts',
          licenseType: 'ODbL 1.0',
          licenseUrl: 'https://opendatacommons.org/licenses/odbl/1-0/',
          originalSourceUrl: 'https://world.openfoodfacts.org/',
          derivedDatabaseUrl: 'https://github.com/example/app',
          foodCount: 0,
          usage: 'on_demand',
          attribution: 'Product data from Open Food Facts.',
        },
      ],
    });

    expect(attributions[0]).toMatchObject({
      sourceLinkLabel: 'Open Open Food Facts source',
      derivedLinkLabel: 'Open Open Food Facts derived database',
    });
  });
});
