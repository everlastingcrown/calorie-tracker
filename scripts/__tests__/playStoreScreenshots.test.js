const { spawnSync } = require('node:child_process');
const crypto = require('node:crypto');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const sharp = require('sharp');
const { afterEach, beforeEach, describe, expect, it, jest } = require('@jest/globals');
const { ImportService } = require('../../src/services/import/ImportService');
const { assembleScreenshots } = require('../play-store-screenshots/assemble');
const {
  CAPTIONS,
  SCREENSHOT_HEIGHT,
  SCREENSHOT_WIDTH,
} = require('../play-store-screenshots/config');
const {
  BRANDED_DEMO_FILENAME,
  createBrandedFixture,
  createFixture,
  dateOffset,
  DEMO_DATE,
  DEMO_FILENAME,
} = require('../play-store-screenshots/fixture');
const {
  demoDateAtNoonMillis,
  freezeClock,
  maestro,
  parseArgs,
} = require('../play-store-screenshots/run');

describe('Play Store screenshot runner options', () => {
  it('keeps a started emulator running only when requested', () => {
    expect(parseArgs([])).toEqual({
      apk: null,
      keepEmulatorRunning: false,
      manual: false,
      useRunningEmulator: false,
    });
    expect(parseArgs(['--keep-emulator-running'])).toEqual({
      apk: null,
      keepEmulatorRunning: true,
      manual: false,
      useRunningEmulator: false,
    });
    expect(parseArgs(['--manual', '--use-running-emulator', '--apk', './demo.apk'])).toEqual({
      apk: path.resolve('./demo.apk'),
      keepEmulatorRunning: false,
      manual: true,
      useRunningEmulator: true,
    });
  });

  it('requires a terminal for manual mode before preparing any capture output', () => {
    const result = spawnSync(
      process.execPath,
      [path.join(process.cwd(), 'scripts/play-store-screenshots/run.js'), '--manual'],
      { encoding: 'utf8' }
    );

    expect(result.status).not.toBe(0);
    expect(result.stderr).toContain('--manual requires an interactive terminal');
  });

  it('sets the demo clock through AlarmManager shell commands', async () => {
    const adb = jest.fn(async (_serial, args) => (args.at(-1) === '+%Y-%m-%d' ? DEMO_DATE : ''));

    await freezeClock('emulator-5554', adb);

    expect(adb).toHaveBeenCalledWith('emulator-5554', [
      'shell',
      'cmd',
      'alarm',
      'set-timezone',
      'Australia/Brisbane',
    ]);
    expect(adb).toHaveBeenCalledWith('emulator-5554', [
      'shell',
      'cmd',
      'alarm',
      'set-time',
      String(demoDateAtNoonMillis(DEMO_DATE)),
    ]);
    expect(adb).not.toHaveBeenCalledWith('emulator-5554', expect.arrayContaining(['setprop']));
  });

  it('uses Brisbane noon for the fixed demo date', () => {
    expect(demoDateAtNoonMillis('2026-08-20')).toBe(Date.parse('2026-08-20T02:00:00Z'));
  });

  it('streams each Maestro flow while recording its completion', async () => {
    const logsDir = await fs.mkdtemp(path.join(os.tmpdir(), 'play-store-screenshots-logs-'));
    const run = jest.fn().mockResolvedValue('');

    try {
      await maestro(run, logsDir, '01-diary.yaml');

      expect(run).toHaveBeenCalledWith(
        'maestro',
        ['test', path.join('.maestro', 'play-store-screenshots', '01-diary.yaml')],
        { streamOutput: true }
      );
      await expect(fs.readFile(path.join(logsDir, 'completed-flows.log'), 'utf8')).resolves.toBe(
        '01-diary.yaml\n'
      );
    } finally {
      await fs.rm(logsDir, { recursive: true, force: true });
    }
  });
});

describe('Play Store screenshot fixture', () => {
  it('imports both generated files through the current backup service', () => {
    const db = {
      getAllSync: jest.fn(() => []),
      getFirstSync: jest.fn(() => null),
      runSync: jest.fn(),
      withTransactionSync: jest.fn((callback) => callback()),
    };
    const service = new ImportService(db);
    const main = service.parse(JSON.stringify(createFixture('2026-08-20')));
    const branded = service.parse(JSON.stringify(createBrandedFixture('2026-08-20')));

    expect(service.importData(main, 'overwrite')).toEqual(
      expect.objectContaining({
        foodsImported: 6,
        diaryEntriesImported: 20,
        burnEntriesImported: 7,
        targetsImported: 1,
      })
    );
    expect(service.importData(branded, 'merge')).toEqual(
      expect.objectContaining({ foodsImported: 3 })
    );
  });

  it('creates a version-8 backup through the supplied current day with no identity data', () => {
    const demoDate = '2026-08-20';
    const fixture = createFixture(demoDate);
    const dates = [...new Set(fixture.diaryEntries.map((entry) => entry.date))];
    const demoEntries = fixture.diaryEntries.filter((entry) => entry.date === demoDate);
    const foodsById = new Map(fixture.foods.map((food) => [food.id, food]));
    const demoCalories = demoEntries.reduce(
      (total, entry) =>
        total + (foodsById.get(entry.foodId).caloriesPer100g * entry.quantityG) / 100,
      0
    );

    expect(fixture.version).toBe(8);
    expect(DEMO_FILENAME).toBe('calorie-tracker-play-store-demo-v8.json');
    expect(dates).toEqual(Array.from({ length: 7 }, (_, index) => dateOffset(demoDate, index - 6)));
    expect(demoEntries.map((entry) => entry.mealType)).toEqual(['breakfast', 'lunch']);
    expect(demoCalories).toBe(1425);
    const historicalCalories = dates
      .slice(0, -1)
      .map((date) =>
        fixture.diaryEntries
          .filter((entry) => entry.date === date)
          .reduce(
            (total, entry) =>
              total + (foodsById.get(entry.foodId).caloriesPer100g * entry.quantityG) / 100,
            0
          )
      );
    expect(historicalCalories.every((calories) => calories >= 2000 && calories <= 2200)).toBe(true);
    expect(fixture.targets).toEqual([
      expect.objectContaining({ calories: 2100, effectiveFrom: dateOffset(demoDate, -6) }),
    ]);
    expect(fixture.foods.every((food) => food.createdAt === '2026-08-14T06:00:00+10:00')).toBe(
      true
    );
    expect(fixture.burnEntries.find((entry) => entry.date === demoDate)).toEqual(
      expect.objectContaining({
        caloriesBurned: 320,
        sourceType: 'synced_active_calories',
        sourceName: 'Health Connect',
      })
    );
    expect(fixture.foods.every((food) => food.proteinPer100g >= 0)).toBe(true);
    expect(fixture.foods.every((food) => food.carbsPer100g >= 0)).toBe(true);
    expect(fixture.foods.every((food) => food.fatPer100g >= 0)).toBe(true);
    expect(fixture.appPreferences).toEqual(
      expect.objectContaining({ theme: 'light', countryCode: 'AU', units: 'imperial' })
    );
    expect(fixture.userProfile).toBeNull();
    expect(fixture.foodReferences).toEqual([]);
    const serialized = JSON.stringify(fixture);
    expect(serialized).not.toMatch(/[\w.+-]+@[\w.-]+\.[A-Za-z]{2,}/);
    expect(serialized).not.toMatch(/account|anonymousId|device identifier/i);
  });

  it('defaults to the current Brisbane calendar day', () => {
    const fixture = createFixture();
    expect(fixture.diaryEntries.some((entry) => entry.date === DEMO_DATE)).toBe(true);
  });

  it('creates a small fictional branded search fixture without real trademarks', () => {
    const fixture = createBrandedFixture('2026-08-20');

    expect(BRANDED_DEMO_FILENAME).toBe('calorie-tracker-play-store-branded-demo-v8.json');
    expect(fixture.version).toBe(8);
    expect(fixture.foodReferences).toEqual([]);
    expect(fixture.deletedHealthBurnEntries).toEqual([]);
    expect(fixture.appPreferences).toEqual({});
    expect(fixture.foods).toHaveLength(3);
    expect(fixture.foods.every((food) => food.source === 'user')).toBe(true);
    expect(fixture.foods.every((food) => food.countryCode === 'AU' && food.brandName)).toBe(true);
    expect(fixture.foods.map((food) => food.name)).toEqual(
      expect.arrayContaining(['Granola berry almond', 'Granola honey oat', 'Granola coconut seed'])
    );
    expect(JSON.stringify(fixture)).not.toMatch(/[\w.+-]+@[\w.-]+\.[A-Za-z]{2,}/);
  });
});

describe('Play Store screenshot assembler', () => {
  let tempRoot;

  beforeEach(async () => {
    tempRoot = await fs.mkdtemp(path.join(os.tmpdir(), 'play-store-screenshots-'));
  });

  afterEach(async () => {
    await fs.rm(tempRoot, { recursive: true, force: true });
  });

  it('uses the exact approved caption order and emits verified RGB creatives', async () => {
    expect(CAPTIONS).toEqual([
      { id: '01-diary', caption: 'Your calories, clear at a glance' },
      { id: '02-add-menu', caption: 'Log food in seconds' },
      { id: '03-food-search', caption: 'Search foods offline' },
      { id: '04-serving', caption: 'Amounts that match your meal' },
      { id: '05-history', caption: 'See the pattern, not just the day' },
      { id: '06-health-connect', caption: 'Bring in calories burned' },
      { id: '07-data-sources', caption: 'Food data you control' },
      { id: '08-backup', caption: 'Back up only when you choose' },
    ]);
    const rawDir = path.join(tempRoot, 'raw');
    const finalDir = path.join(tempRoot, 'final');
    await fs.mkdir(rawDir);
    for (const [index, shot] of CAPTIONS.entries()) {
      await sharp({
        create: {
          width: SCREENSHOT_WIDTH,
          height: SCREENSHOT_HEIGHT,
          channels: 3,
          background: { r: 20 + index, g: 80, b: 140 },
        },
      })
        .png()
        .toFile(path.join(rawDir, `${shot.id}.png`));
    }

    const result = await assembleScreenshots({
      rawDir,
      finalDir,
      metadata: {
        generatedAt: '2026-08-20T10:00:00.000Z',
        appVersion: '1.0.0',
        commit: 'a'.repeat(40),
        capture: { width: SCREENSHOT_WIDTH, height: SCREENSHOT_HEIGHT },
      },
    });

    expect(result.entries).toHaveLength(8);
    expect(result.entries.map((entry) => entry.caption)).toEqual(
      CAPTIONS.map((shot) => shot.caption)
    );
    for (const entry of result.entries) {
      expect(entry.rawSha256).toMatch(/^[a-f0-9]{64}$/);
      expect(entry.finalSha256).toMatch(/^[a-f0-9]{64}$/);
      const finalPath = path.join(tempRoot, entry.final);
      const image = await sharp(finalPath).metadata();
      expect(image).toEqual(
        expect.objectContaining({
          width: SCREENSHOT_WIDTH,
          height: SCREENSHOT_HEIGHT,
          format: 'png',
          channels: 3,
          hasAlpha: false,
          space: 'srgb',
        })
      );
      const digest = crypto
        .createHash('sha256')
        .update(await fs.readFile(finalPath))
        .digest('hex');
      expect(digest).toBe(entry.finalSha256);
    }
    const contact = await sharp(result.contactSheet).metadata();
    expect(contact).toEqual(expect.objectContaining({ width: 864, height: 872, format: 'png' }));
    const manifest = JSON.parse(await fs.readFile(result.manifestPath, 'utf8'));
    expect(manifest).toEqual(
      expect.objectContaining({
        schemaVersion: 1,
        appVersion: '1.0.0',
        commit: 'a'.repeat(40),
        output: expect.objectContaining({
          width: 1080,
          height: 1920,
          alpha: false,
        }),
        screenshots: expect.arrayContaining([
          expect.objectContaining({ order: 1, final: 'final/01-diary.png' }),
          expect.objectContaining({ order: 8, final: 'final/08-backup.png' }),
        ]),
      })
    );
    expect(manifest.contactSheet.sha256).toMatch(/^[a-f0-9]{64}$/);
  }, 15_000);
});
