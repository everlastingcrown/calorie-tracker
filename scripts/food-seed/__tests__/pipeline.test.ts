import os from 'node:os';
import path from 'node:path';
import { promises as fs } from 'node:fs';
import * as XLSX from 'xlsx';
import {
  buildFoodSeedArtifacts,
  parseBuildArgs,
  testExports,
  type SeedStagingRecord,
} from '../pipeline';

async function makeTempDir(prefix: string): Promise<string> {
  return fs.mkdtemp(path.join(os.tmpdir(), prefix));
}

async function writeAusnutWorkbook(
  dirPath: string,
  fileName: string,
  sheetName: string,
  headerRow: (string | number)[],
  rows: (string | number)[][]
): Promise<string> {
  const workbook = XLSX.utils.book_new();
  const sheet = XLSX.utils.aoa_to_sheet([['AUSNUT 2023'], [], headerRow, ...rows]);
  XLSX.utils.book_append_sheet(workbook, sheet, sheetName);
  const target = path.join(dirPath, fileName);
  XLSX.writeFile(workbook, target);
  return target;
}

function makeRecord(
  input: Partial<SeedStagingRecord> & Pick<SeedStagingRecord, 'provider' | 'providerId' | 'name'>
): SeedStagingRecord {
  return testExports.createStagingRecord({
    provider: input.provider,
    providerId: input.providerId,
    name: input.name,
    brandName: input.brandName ?? null,
    region: input.region ?? 'us',
    caloriesPer100g: input.caloriesPer100g ?? 100,
    proteinPer100g: input.proteinPer100g ?? 1,
    carbsPer100g: input.carbsPer100g ?? 2,
    fatPer100g: input.fatPer100g ?? 3,
    servingSizeG: input.servingSizeG ?? null,
    servingDescription: input.servingDescription ?? null,
    barcode: input.barcode ?? null,
    sourceUpdatedAt: input.sourceUpdatedAt ?? null,
    warnings: input.warnings ?? [],
  });
}

describe('food seed pipeline helpers', () => {
  it('parses quoted csv values', () => {
    const rows = testExports.parseCsv('fdc_id,description\n1,"Chicken, roasted"\n');
    expect(rows).toEqual([{ fdc_id: '1', description: 'Chicken, roasted' }]);
  });

  it('keeps quoted fields and CRLF rows intact across parser chunks', () => {
    const parser = testExports.createCsvRowParser();
    const rows = [
      ...parser.push('fdc_id,description\r\n1,"Chicken'),
      ...parser.push('"" breast,'),
      ...parser.push('raw"\r'),
      ...parser.push('\n2,Water\r\n'),
      ...parser.finish(),
    ];

    expect(rows).toEqual([
      ['fdc_id', 'description'],
      ['1', 'Chicken" breast,raw'],
      ['2', 'Water'],
    ]);
  });

  it('normalizes display names and dedupe keys', () => {
    expect(testExports.normalizeDisplayName('  CHICKEN__BREAST  ')).toBe('Chicken Breast');
    expect(testExports.normalizedNameKey('Chicken, Breast!')).toBe('chicken breast');
  });

  it('keeps the strongest duplicate candidate', () => {
    const weak = makeRecord({
      provider: 'usda_sr_legacy',
      providerId: '2',
      name: 'Chicken Breast',
      servingSizeG: null,
    });
    const strong = makeRecord({
      provider: 'usda_foundation',
      providerId: '1',
      name: 'Chicken  Breast',
      servingSizeG: 85,
    });

    const result = testExports.dedupeSeedRecords([weak, strong]);
    expect(result.records).toHaveLength(1);
    expect(result.records[0].providerId).toBe('1');
    expect(result.duplicateGroups).toEqual([
      {
        normalizedName: 'chicken breast',
        keptId: '1',
        droppedIds: ['2'],
      },
    ]);
  });

  it('reuses manifest file metadata for duplicate paths', async () => {
    const readFileInfo = jest.fn(async (filePath: string) => ({
      path: path.basename(filePath),
      sha256: `hash:${filePath}`,
      sizeBytes: 123,
    }));
    const collectFileInfo = testExports.createManifestFileCollector(readFileInfo);

    const [first, second] = await Promise.all([
      collectFileInfo('/tmp/usda/food.csv'),
      collectFileInfo('/tmp/usda/food.csv'),
    ]);

    expect(readFileInfo).toHaveBeenCalledTimes(1);
    expect(first).toBe(second);
  });

  it('reads manifest file size from file metadata', async () => {
    const rootDir = await makeTempDir('food-seed-manifest-');
    const filePath = path.join(rootDir, 'sample.csv');
    const contents = 'fdc_id,description\n1,Chicken Breast\n';

    await fs.writeFile(filePath, contents, 'utf8');

    await expect(testExports.readManifestFileInfo(filePath)).resolves.toEqual({
      path: 'sample.csv',
      sha256: testExports.sha256(contents),
      sizeBytes: Buffer.byteLength(contents),
    });
  });

  it('reads the AUSNUT data sheet instead of the contents sheet', async () => {
    const rootDir = await makeTempDir('food-seed-workbook-');
    const filePath = path.join(rootDir, 'food nutrient profiles.xlsx');
    const workbook = XLSX.utils.book_new();

    XLSX.utils.book_append_sheet(workbook, XLSX.utils.aoa_to_sheet([['Contents']]), 'Contents');
    XLSX.utils.book_append_sheet(
      workbook,
      XLSX.utils.aoa_to_sheet([
        ['AUSNUT 2023 - Food nutrient profiles (per 100 g)'],
        [],
        [
          'Survey ID',
          'Public food key',
          'Derivation',
          'Food name',
          'Energy with dietary fibre (kJ)',
          'Protein (g)',
          'Total fat (g)',
          'Available carbohydrate, without sugar alcohols (g)',
        ],
        [123, 'F000123', 'Analysed', 'Test Food', 100, 1.5, 2, 3],
      ]),
      'Food nutrient profiles'
    );
    XLSX.writeFile(workbook, filePath);

    expect(testExports.readWorkbookRows(filePath)).toEqual([
      {
        'Survey ID': 123,
        'Public food key': 'F000123',
        Derivation: 'Analysed',
        'Food name': 'Test Food',
        'Energy with dietary fibre (kJ)': 100,
        'Protein (g)': 1.5,
        'Total fat (g)': 2,
        'Available carbohydrate, without sugar alcohols (g)': 3,
      },
    ]);
  });
});

describe('buildFoodSeedArtifacts', () => {
  it('builds seed, manifest, and qa artifacts from USDA csv and AUSNUT workbooks', async () => {
    const rootDir = await makeTempDir('food-seed-');
    const usdaDir = path.join(rootDir, 'usda');
    const ausnutDir = path.join(rootDir, 'ausnut');
    const afcdDir = path.join(rootDir, 'afcd');
    const outputDir = path.join(rootDir, 'output');

    await fs.mkdir(usdaDir, { recursive: true });
    await fs.mkdir(ausnutDir, { recursive: true });
    await fs.mkdir(afcdDir, { recursive: true });

    await fs.writeFile(
      path.join(usdaDir, 'food.csv'),
      [
        'fdc_id,data_type,description,publication_date',
        '100,Foundation,CHICKEN BREAST,2026-04-30',
        '101,SR Legacy,Chicken breast, roasted,2026-04-30',
        '102,Foundation,Water,2026-04-30',
      ].join('\n'),
      'utf8'
    );
    await fs.writeFile(
      path.join(usdaDir, 'food_nutrient.csv'),
      [
        'fdc_id,nutrient_id,amount',
        '100,1008,165',
        '100,1003,31',
        '100,1005,0',
        '100,1004,3.6',
        '101,1008,150',
        '101,1003,29',
        '101,1005,0',
        '101,1004,4.1',
      ].join('\n'),
      'utf8'
    );
    await fs.writeFile(
      path.join(usdaDir, 'food_portion.csv'),
      [
        'fdc_id,gram_weight,portion_description,modifier',
        '100,85,1 piece,',
        '101,92,1 serving,',
      ].join('\n'),
      'utf8'
    );

    await writeAusnutWorkbook(
      ausnutDir,
      'AUSNUT 2023 - Food details.xlsx',
      'Food details',
      ['Survey ID', 'Public food key', 'Derivation', 'Food name'],
      [
        [200, 'F000200', 'Analysed', 'Flat White'],
        [201, 'F000201', 'Analysed', 'Water, tap'],
      ]
    );
    await writeAusnutWorkbook(
      ausnutDir,
      'AUSNUT 2023 - Food nutrient profiles.xlsx',
      'Food nutrient profiles',
      [
        'Survey ID',
        'Public food key',
        'Derivation',
        'Food name',
        'Energy with dietary fibre (kJ)',
        'Protein (g)',
        'Total fat (g)',
        'Available carbohydrate, without sugar alcohols (g)',
      ],
      [
        [200, 'F000200', 'Analysed', 'Flat White', 500, 4, 5, 6],
        [201, 'F000201', 'Analysed', 'Water, tap', '', '', '', ''],
      ]
    );
    await writeAusnutWorkbook(
      ausnutDir,
      'AUSNUT 2023 - Food measures.xlsx',
      'AUSNUT 2023',
      ['Survey ID', 'Public food key', 'Food name', 'Quantity', 'Descriptor 1', 'Gram amount'],
      [
        [200, 'F000200', 'Flat White', 1, 'cup', 250],
        [201, 'F000201', 'Water, tap', 1, 'cup', 250],
      ]
    );

    await writeAusnutWorkbook(
      afcdDir,
      'AFCD Release 3 - Food Details.xlsx',
      'Food details',
      ['Public Food Key', 'Classification', 'Derivation', 'Food Name'],
      [
        ['F002258', 31302, 'Borrowed', 'Cardamom seed, dried, ground'],
        ['F009999', 31302, 'Analysed', 'Incomplete AFCD Food'],
      ]
    );
    await writeAusnutWorkbook(
      afcdDir,
      'AFCD Release 3 - Nutrient profiles.xlsx',
      'All solids & liquids per 100 g',
      [
        'Public Food Key',
        'Classification',
        'Derivation',
        'Food Name',
        'Energy with dietary fibre, equated \r\n(kJ)',
        'Protein \r\n(g)',
        'Fat, total \r\n(g)',
        'Available carbohydrate, without sugar alcohols \r\n(g)',
      ],
      [['F002258', 31302, 'Borrowed', 'Cardamom seed, dried, ground', 1236, 10.8, 6.7, 34.4]]
    );

    const summary = await buildFoodSeedArtifacts({ usdaDir, ausnutDir, afcdDir, outputDir });
    expect(summary.seedCount).toBe(3);
    expect(summary.sourceCount).toBe(4);
    expect(summary.rejectedCount).toBe(3);
    expect(summary.duplicateCount).toBe(1);

    const seedFoods = JSON.parse(
      await fs.readFile(path.join(outputDir, 'foods.seed.json'), 'utf8')
    ) as {
      id: string;
      name: string;
      caloriesPer100g: number;
      servingSizeG: number | null;
      source: string;
    }[];
    expect(seedFoods.map((food) => food.id)).toEqual(['afcd-F002258', 'usda-100', 'ausnut-200']);
    expect(seedFoods[0].source).toBe('afcd');
    expect(seedFoods[0].caloriesPer100g).toBeCloseTo(295.41, 1);
    expect(seedFoods[0].name).toBe('Cardamom seed, dried, ground');
    expect(seedFoods[1].name).toBe('Chicken Breast');
    expect(seedFoods[1].source).toBe('usda');
    expect(seedFoods[2].caloriesPer100g).toBeCloseTo(119.5, 1);
    expect(seedFoods[2].servingSizeG).toBe(250);
    expect(seedFoods[2].source).toBe('ausnut');

    const manifest = JSON.parse(
      await fs.readFile(path.join(outputDir, 'foods.manifest.json'), 'utf8')
    ) as {
      totals: { seedCount: number; rejectedRowCount: number };
      sources: { provider: string; license: string; files: { sha256: string }[] }[];
    };
    expect(manifest.totals.seedCount).toBe(3);
    expect(manifest.totals.rejectedRowCount).toBe(3);
    expect(manifest.sources[0].files[0].sha256).toMatch(/^[a-f0-9]{64}$/);
    expect(manifest.sources.at(-1)).toMatchObject({
      provider: 'afcd',
      license: 'CC BY 4.0',
    });

    const qa = JSON.parse(await fs.readFile(path.join(outputDir, 'foods.qa.json'), 'utf8')) as {
      duplicateGroups: { normalizedName: string }[];
      rejectedRows: { providerId: string }[];
    };
    expect(qa.duplicateGroups).toEqual([
      { normalizedName: 'chicken breast', keptId: '100', droppedIds: ['101'] },
    ]);
    expect(qa.rejectedRows.map((row) => row.providerId).sort()).toEqual(['102', '201', 'F009999']);
  });
});

describe('parseBuildArgs', () => {
  it('requires input directories', () => {
    expect(() => parseBuildArgs([])).toThrow('Usage:');
  });

  it('parses explicit directories', () => {
    expect(
      parseBuildArgs([
        '--usda-dir',
        '/tmp/usda',
        '--ausnut-dir',
        '/tmp/ausnut',
        '--afcd-dir',
        '/tmp/afcd',
        '--output-dir',
        '/tmp/out',
      ])
    ).toEqual({
      usdaDir: '/tmp/usda',
      ausnutDir: '/tmp/ausnut',
      afcdDir: '/tmp/afcd',
      outputDir: '/tmp/out',
    });
  });
});
