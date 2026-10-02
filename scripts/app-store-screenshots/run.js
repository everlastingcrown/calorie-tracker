#!/usr/bin/env node
/* global __dirname */
const { execFile } = require('node:child_process');
const fs = require('node:fs/promises');
const http = require('node:http');
const path = require('node:path');
const readline = require('node:readline/promises');
const { setTimeout: delay } = require('node:timers/promises');
const { promisify } = require('node:util');
const sharp = require('sharp');
const { assembleScreenshots } = require('../store-screenshots/assemble');
const { currentDemoDate } = require('../store-screenshots/fixture');
const { CAPTIONS, DEFAULT_SIMULATOR } = require('./config');
const {
  createIosFixture,
  createBrandedFixture,
  DEMO_FILENAME,
  BRANDED_DEMO_FILENAME,
} = require('./fixture');

const exec = promisify(execFile);
const projectRoot = path.resolve(__dirname, '../..');
const appId = require('../../app.json').expo.ios.bundleIdentifier;

function parseArgs(argv) {
  const options = {
    manual: false,
    simulator: DEFAULT_SIMULATOR,
    app: null,
    keepSimulatorRunning: false,
    help: false,
  };
  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index];
    if (arg === '--manual') options.manual = true;
    else if (arg === '--keep-simulator-running') options.keepSimulatorRunning = true;
    else if (arg === '--help') options.help = true;
    else if (arg === '--simulator' || arg === '--app') {
      const value = argv[++index];
      if (!value || value.startsWith('--')) throw new Error(`${arg} requires a value`);
      if (arg === '--app') options.app = path.resolve(value);
      else options.simulator = value;
    } else throw new Error(`Unknown option: ${arg}`);
  }
  if (!options.manual && !options.help) throw new Error('Only --manual capture is supported.');
  return options;
}

function selectSimulator(list, selector) {
  const candidates = Object.entries(list.devices).flatMap(([runtime, devices]) =>
    runtime.includes('.iOS-')
      ? devices
          .filter(
            (device) => device.isAvailable && (device.udid === selector || device.name === selector)
          )
          .map((device) => ({ ...device, runtime }))
      : []
  );
  if (candidates.length !== 1) {
    throw new Error(
      `Expected one available iOS simulator matching "${selector}"; found ${candidates.length}. Use --simulator <UDID> from xcrun simctl list devices available.`
    );
  }
  return candidates[0];
}

// Serve only the two fictional backups; no directory browsing or other project files.
async function serveFixtures(fixtures, createServer = http.createServer) {
  const server = createServer((request, response) => {
    const filename = request.url?.slice(1);
    if (request.method !== 'GET' || !Object.hasOwn(fixtures, filename)) {
      response.writeHead(404).end();
      return;
    }
    response.writeHead(200, {
      'Content-Type': 'application/json',
      'Content-Disposition': `attachment; filename="${filename}"`,
      'Cache-Control': 'no-store',
    });
    response.end(fixtures[filename]);
  });
  await new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(0, '127.0.0.1', resolve);
  });
  return { server, baseUrl: `http://127.0.0.1:${server.address().port}` };
}

async function capture(simctl, udid, file, expected) {
  await simctl(['io', udid, 'screenshot', '--type=png', file]);
  const image = await sharp(file).metadata();
  if (!image.width || !image.height || image.width >= image.height)
    throw new Error('Set the simulator to portrait before capturing.');
  if (expected && (image.width !== expected.width || image.height !== expected.height)) {
    throw new Error(
      `Screenshot dimensions changed: ${image.width}x${image.height}; expected ${expected.width}x${expected.height}.`
    );
  }
  return { width: image.width, height: image.height };
}

async function captureSession({ simctl, udid, rawDir, step }) {
  const instructions = [
    'Open Diary for the demo date. Position the totals (1425 kcal intake), fictional breakfast and lunch, and Evening walk manual exercise. Scroll as needed on the SE.',
    'On Diary, press Enter, switch to Simulator, then press and hold Add food until the radial menu appears. Keep holding through the eight-second countdown.',
    'Release the menu. Open Food Library (or Add food to diary > Search food databases), search gran, and show the local fictional granola results.',
    'Select Granola berry almond. Show the serving sheet with 438 kcal per 100g, a 45 g / 197 kcal serving, and macros.',
    'Open History. Show the seven fictional days and trend; position the relevant chart on the small screen.',
    'Open Settings > Connected Services > Connect Apple Health. Leave the pre-permission disclosure open with Active Energy Burned and Basal Energy Burned visible. Do not continue to Apple Health.',
    'Dismiss the disclosure. Open Settings > Data sources and databases. Position the bundled seed and optional Australia database with its download size visible.',
    'Open Settings > Sync & backup. Show File backup, Export data as JSON, and Import from JSON backup.',
  ];
  let dimensions;
  for (const [index, shot] of CAPTIONS.entries()) {
    await step(shot.id, instructions[index], index === 1 ? 8000 : 0);
    dimensions = await capture(simctl, udid, path.join(rawDir, `${shot.id}.png`), dimensions);
  }
  return dimensions;
}

function validateEnvironment({ stdin, stdout, platform }) {
  if (!stdin.isTTY || !stdout.isTTY) throw new Error('--manual requires an interactive terminal');
  if (platform !== 'darwin')
    throw new Error('iOS screenshot capture requires macOS with Xcode installed.');
}

async function main() {
  const options = parseArgs(process.argv.slice(2));
  if (options.help) {
    console.log(
      'Usage: npm run screenshots:app-store -- --manual [--simulator <name-or-UDID>] [--app /path/to/simulator.app] [--keep-simulator-running]'
    );
    return;
  }
  validateEnvironment(process);
  // Every run gets its own directory so retries preserve previous and partial captures.
  const outputRoot = path.join(
    projectRoot,
    'build',
    'app-store-screenshots',
    require('../../package.json').version,
    new Date().toISOString().replaceAll(':', '-')
  );
  const rawDir = path.join(outputRoot, 'raw');
  const finalDir = path.join(outputRoot, 'final');
  const logsDir = path.join(outputRoot, 'logs');
  await fs.mkdir(rawDir, { recursive: true });
  await fs.mkdir(logsDir, { recursive: true });
  const terminal = readline.createInterface({ input: process.stdin, output: process.stdout });
  const log = async (message) => {
    console.log(message);
    await fs.appendFile(
      path.join(logsDir, 'capture.log'),
      `${new Date().toISOString()} ${message}\n`
    );
  };
  const run = async (command, args) => {
    await log(`$ ${command} ${args.join(' ')}`);
    try {
      const result = await exec(command, args, { cwd: projectRoot, maxBuffer: 50 * 1024 * 1024 });
      await fs.appendFile(
        path.join(logsDir, 'commands.log'),
        `${result.stdout}\n${result.stderr}\n`
      );
      return result.stdout.trim();
    } catch (error) {
      await fs.appendFile(
        path.join(logsDir, 'commands.log'),
        `${error.stdout || ''}\n${error.stderr || ''}\n`
      );
      throw error;
    }
  };
  const simctl = (args) => run('xcrun', ['simctl', ...args]);
  const step = async (title, instructions, wait = 0) => {
    await log(`Manual stage: ${title}. ${instructions}`);
    const answer = await terminal.question(
      `\n${instructions}\nPress Enter to continue (or q to stop): `
    );
    if (answer.trim().toLowerCase() === 'q') throw new Error(`Stopped at ${title}`);
    if (wait) {
      await log(`Capture in ${wait / 1000} seconds. Switch to Simulator now.`);
      await delay(wait);
    }
  };
  let device;
  let started = false;
  let fixtureServer;
  let statusOverridden = false;
  try {
    device = selectSimulator(
      JSON.parse(await simctl(['list', 'devices', 'available', '--json'])),
      options.simulator
    );
    if (device.state !== 'Booted') {
      await simctl(['boot', device.udid]);
      started = true;
    }
    await simctl(['bootstatus', device.udid, '-b']);
    await run('open', ['-a', 'Simulator', '--args', '-CurrentDeviceUDID', device.udid]);
    await simctl(['ui', device.udid, 'appearance', 'light']);
    await simctl([
      'status_bar',
      device.udid,
      'override',
      '--time',
      '9:41',
      '--dataNetwork',
      'wifi',
      '--wifiMode',
      'active',
      '--wifiBars',
      '3',
      '--batteryState',
      'charged',
      '--batteryLevel',
      '100',
    ]);
    statusOverridden = true;
    if (options.app) await simctl(['install', device.udid, options.app]);
    else
      await run('npm', [
        'run',
        'ios',
        '--',
        '--device',
        device.udid,
        '--configuration',
        'Release',
        '--no-bundler',
      ]);
    const appPath = await simctl(['get_app_container', device.udid, appId, 'app']);
    const readPlist = (key) =>
      run('/usr/libexec/PlistBuddy', ['-c', `Print :${key}`, path.join(appPath, 'Info.plist')]);
    const appVersion = await readPlist('CFBundleShortVersionString');
    const buildNumber = await readPlist('CFBundleVersion');
    const demoDate = currentDemoDate();
    const fixtures = {
      [DEMO_FILENAME]: `${JSON.stringify(createIosFixture(demoDate), null, 2)}\n`,
      [BRANDED_DEMO_FILENAME]: `${JSON.stringify(createBrandedFixture(demoDate), null, 2)}\n`,
    };
    for (const [filename, contents] of Object.entries(fixtures))
      await fs.writeFile(path.join(outputRoot, filename), contents);
    fixtureServer = await serveFixtures(fixtures);
    await step(
      'Prepare Simulator',
      `Use English, portrait orientation, and the Brisbane time zone in Simulator Settings. The status-bar time override does not change the actual date (${demoDate}). In Safari settings, choose Downloads > On My iPhone to keep fictional files local. Finish onboarding in Calorie Tracker, skip the optional database download and health connection. Existing data will be replaced when you import the demo backup.`
    );
    for (const filename of Object.keys(fixtures)) {
      await simctl(['openurl', device.udid, `${fixtureServer.baseUrl}/${filename}`]);
      await step(
        'Download demo backup',
        `In Safari, download ${filename}. Find it in Files > On My iPhone > Downloads. Keep it available for the app import.`
      );
    }
    await simctl(['launch', device.udid, appId]);
    await step(
      'Import fictional data',
      `In Settings > Sync & backup import ${DEMO_FILENAME} with Overwrite all data, then ${BRANDED_DEMO_FILENAME} with Add missing only. Select Light theme. Check Diary date ${demoDate}. For dark-theme QA, select Settings > Theme > Dark, review Diary and a serving sheet, then return to Light before capturing.`
    );
    const dimensions = await captureSession({ simctl, udid: device.udid, rawDir, step });
    const runtime = JSON.parse(await simctl(['list', 'runtimes', '--json'])).runtimes.find(
      (item) => item.identifier === device.runtime
    );
    const captureMetadata = {
      platform: 'ios',
      simulator: device.name,
      udid: device.udid,
      runtime: device.runtime,
      iosVersion: runtime?.version || device.runtime,
      buildNumber,
      ...dimensions,
      locale: 'en-US',
      theme: 'light',
      orientation: 'portrait',
      fictionalDate: demoDate,
      manual: true,
      artifactType: 'simulator-app',
      suppliedApp: options.app,
      finalSignedCandidate: false,
      ipaSha256: null,
    };
    await assembleScreenshots({
      rawDir,
      finalDir,
      captions: CAPTIONS,
      ...dimensions,
      headerHeight: Math.round((dimensions.width * 280) / 1080),
      metadata: {
        generatedAt: new Date().toISOString(),
        appVersion,
        commit: await run('git', ['rev-parse', 'HEAD']),
        capture: captureMetadata,
      },
    });
    await log(
      `Complete: ${outputRoot}. Review all raw images and the contact sheet. Simulator captures are local preparation; final signed candidate evidence is still required by screenshot-plan.md.`
    );
  } catch (error) {
    await log(`FAILED: ${error.stack || error}. Partial output preserved in ${outputRoot}`);
    process.exitCode = 1;
  } finally {
    terminal.close();
    if (fixtureServer) await new Promise((resolve) => fixtureServer.server.close(resolve));
    if (device && statusOverridden)
      await simctl(['status_bar', device.udid, 'clear']).catch(() => {});
    if (started && !options.keepSimulatorRunning)
      await simctl(['shutdown', device.udid]).catch(() => {});
  }
}

if (require.main === module)
  main().catch((error) => {
    console.error(error.message);
    process.exitCode = 1;
  });
module.exports = {
  parseArgs,
  selectSimulator,
  serveFixtures,
  capture,
  captureSession,
  validateEnvironment,
};
