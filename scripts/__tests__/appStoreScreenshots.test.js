const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const sharp = require('sharp');
const { describe, expect, it, jest } = require('@jest/globals');
const { ImportService } = require('../../src/services/import/ImportService');
const { assembleScreenshots } = require('../store-screenshots/assemble');
const { CAPTIONS, DEFAULT_SIMULATOR } = require('../app-store-screenshots/config');
const {
  createIosFixture,
  createBrandedFixture,
  DEMO_FILENAME,
} = require('../app-store-screenshots/fixture');
const {
  parseArgs,
  selectSimulator,
  uploadFixtures,
  captureSession,
  validateEnvironment,
  capture,
} = require('../app-store-screenshots/run');

const device = { name: DEFAULT_SIMULATOR, udid: 'se-udid', isAvailable: true, state: 'Shutdown' };
const ios = 'com.apple.CoreSimulator.SimRuntime.iOS-18-5';

it('requires manual capture and accepts explicit simulator/app options', () => {
  expect(() => parseArgs([])).toThrow('Only --manual');
  expect(parseArgs(['--manual'])).toEqual({
    manual: true,
    simulator: DEFAULT_SIMULATOR,
    app: null,
    keepSimulatorRunning: false,
    help: false,
  });
  expect(
    parseArgs([
      '--manual',
      '--simulator',
      'my-udid',
      '--app',
      'demo.app',
      '--keep-simulator-running',
    ])
  ).toEqual(
    expect.objectContaining({
      simulator: 'my-udid',
      app: path.resolve('demo.app'),
      keepSimulatorRunning: true,
    })
  );
  expect(() => parseArgs(['--manual', '--simulator', '--app'])).toThrow('requires a value');
  expect(() => parseArgs(['--manual', '--apk', 'demo.apk'])).toThrow('Unknown option');
  expect(parseArgs(['--help']).help).toBe(true);
});

it('requires an interactive macOS terminal before creating output', () => {
  expect(() =>
    validateEnvironment({ stdin: { isTTY: false }, stdout: { isTTY: true }, platform: 'darwin' })
  ).toThrow('interactive terminal');
  expect(() =>
    validateEnvironment({ stdin: { isTTY: true }, stdout: { isTTY: false }, platform: 'darwin' })
  ).toThrow('interactive terminal');
  expect(() =>
    validateEnvironment({ stdin: { isTTY: true }, stdout: { isTTY: true }, platform: 'linux' })
  ).toThrow('macOS');
  expect(() =>
    validateEnvironment({ stdin: { isTTY: true }, stdout: { isTTY: true }, platform: 'darwin' })
  ).not.toThrow();
});

it('selects the SE, rejects ambiguous/unavailable matches, and supports UDIDs', () => {
  expect(selectSimulator({ devices: { [ios]: [device] } }, DEFAULT_SIMULATOR)).toEqual({
    ...device,
    runtime: ios,
  });
  const list = {
    devices: {
      [ios]: [device, { ...device, udid: 'other' }],
      'com.apple.CoreSimulator.SimRuntime.tvOS-18-5': [device],
    },
  };
  expect(() => selectSimulator(list, DEFAULT_SIMULATOR)).toThrow('found 2');
  expect(selectSimulator(list, 'se-udid').udid).toBe('se-udid');
  expect(() =>
    selectSimulator({ devices: { [ios]: [{ ...device, isAvailable: false }] } }, DEFAULT_SIMULATOR)
  ).toThrow('found 0');
});

it('imports seven days of manual exercise without provider claims', () => {
  const service = new ImportService({
    getAllSync: jest.fn(() => []),
    getFirstSync: jest.fn(() => null),
    runSync: jest.fn(),
    withTransactionSync: (fn) => fn(),
  });
  const fixture = createIosFixture('2026-10-02');
  expect(fixture.burnEntries).toHaveLength(7);
  expect(
    fixture.burnEntries.every(
      (entry) =>
        entry.sourceType === 'manual' &&
        entry.sourceName === null &&
        entry.syncedAt === null &&
        entry.syncDetails.length === 0
    )
  ).toBe(true);
  expect(JSON.stringify(fixture)).not.toMatch(/Health Connect|Apple Health|@/);
  expect(service.importData(service.parse(JSON.stringify(fixture)), 'overwrite')).toEqual(
    expect.objectContaining({ diaryEntriesImported: 20, burnEntriesImported: 7 })
  );
  expect(
    service.importData(service.parse(JSON.stringify(createBrandedFixture('2026-10-02'))), 'merge')
      .foodsImported
  ).toBe(3);
});

it('uploads both backups into Files shared storage without changing existing files', async () => {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), 'simulator-files-'));
  const container = path.join(root, 'Shared AppGroup');
  const directory = path.join(container, 'File Provider Storage', 'Calorie Tracker Screenshots');
  const simctl = jest.fn(
    async () =>
      `group.other.provider\t/other/container\ngroup.com.apple.FileProvider.LocalStorage\t${container}\n`
  );
  const fixtures = {
    [DEMO_FILENAME]: JSON.stringify(createIosFixture('2026-10-02')),
    'branded-demo.json': JSON.stringify(createBrandedFixture('2026-10-02')),
  };
  try {
    await fs.mkdir(directory, { recursive: true });
    await fs.writeFile(path.join(directory, 'existing.json'), 'preserve');
    await fs.writeFile(path.join(directory, DEMO_FILENAME), 'old fixture');
    expect(await uploadFixtures(simctl, device.udid, fixtures)).toBe(directory);
    expect(simctl).toHaveBeenCalledTimes(1);
    expect(simctl).toHaveBeenCalledWith([
      'get_app_container',
      device.udid,
      'com.apple.DocumentsApp',
      'groups',
    ]);
    for (const [filename, contents] of Object.entries(fixtures)) {
      expect(await fs.readFile(path.join(directory, filename), 'utf8')).toBe(contents);
    }
    expect(await fs.readFile(path.join(directory, 'existing.json'), 'utf8')).toBe('preserve');
  } finally {
    await fs.rm(root, { recursive: true, force: true });
  }
});

it.each([
  '',
  'group.other.provider\t/other/container',
  'group.com.apple.FileProvider.LocalStorage\trelative/path',
])('rejects missing or invalid Files storage: %s', async (groups) => {
  await expect(
    uploadFixtures(
      jest.fn(async () => groups),
      device.udid,
      {}
    )
  ).rejects.toThrow('Cannot locate the Files app local storage container');
});

describe.each([
  [750, 1334],
  [1320, 2868],
])('iPhone captures at %i x %i', (width, height) => {
  it('captures all eight planned states and assembles opaque assets at the native dimensions', async () => {
    const root = await fs.mkdtemp(path.join(os.tmpdir(), 'app-store-shots-'));
    const rawDir = path.join(root, 'raw');
    await fs.mkdir(rawDir);
    const image = await sharp({ create: { width, height, channels: 3, background: '#123456' } })
      .png()
      .toBuffer();
    const simctl = jest.fn(async (args) => {
      await fs.writeFile(args.at(-1), image);
    });
    const step = jest.fn(async () => {});
    try {
      const dimensions = await captureSession({ simctl, udid: device.udid, rawDir, step });
      expect(dimensions).toEqual({ width, height });
      expect(step.mock.calls.map((call) => call[0])).toEqual(CAPTIONS.map((shot) => shot.id));
      expect(step.mock.calls[1][2]).toBe(8000);
      expect(step.mock.calls[5][1]).toContain('pre-permission disclosure');
      expect(step.mock.calls[7][1]).not.toMatch(/Google|iCloud/);
      expect(simctl.mock.calls[0][0]).toEqual([
        'io',
        device.udid,
        'screenshot',
        '--type=png',
        path.join(rawDir, '01-diary.png'),
      ]);
      const result = await assembleScreenshots({
        rawDir,
        finalDir: path.join(root, 'final'),
        captions: CAPTIONS,
        width,
        height,
        headerHeight: Math.round((width * 280) / 1080),
        metadata: {
          appVersion: '1.0.0',
          capture: { finalSignedCandidate: false, ipaSha256: null },
        },
      });
      expect(result.entries).toHaveLength(8);
      expect(result.entries[5].id).toBe('06-apple-health');
      expect(result.manifest.output).toEqual(
        expect.objectContaining({ width, height, alpha: false })
      );
      for (const entry of result.entries) {
        expect(entry.rawSha256).toMatch(/^[a-f0-9]{64}$/);
        expect(entry.finalSha256).toMatch(/^[a-f0-9]{64}$/);
        expect(await sharp(path.join(root, entry.final)).metadata()).toEqual(
          expect.objectContaining({ width, height, channels: 3, hasAlpha: false })
        );
        expect(await fs.readFile(path.join(root, entry.raw))).toEqual(image);
      }
      await expect(
        capture(simctl, device.udid, path.join(rawDir, 'wrong.png'), { width: 1, height: 2 })
      ).rejects.toThrow('dimensions changed');
    } finally {
      await fs.rm(root, { recursive: true, force: true });
    }
  }, 20000);
});

it('stops before taking more screenshots when a manual prompt is cancelled', async () => {
  const simctl = jest.fn();
  await expect(
    captureSession({
      simctl,
      udid: device.udid,
      rawDir: '/unused',
      step: async () => {
        throw new Error('Stopped');
      },
    })
  ).rejects.toThrow('Stopped');
  expect(simctl).not.toHaveBeenCalled();
});
