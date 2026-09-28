#!/usr/bin/env node

/* global __dirname */

const { execFile, spawn } = require('node:child_process');
const fs = require('node:fs');
const fsp = require('node:fs/promises');
const path = require('node:path');
const readline = require('node:readline/promises');
const { setTimeout } = require('node:timers');
const { promisify } = require('node:util');
const { assembleScreenshots } = require('./assemble');
const { CAPTIONS, SCREENSHOT_HEIGHT, SCREENSHOT_WIDTH } = require('./config');
const {
  BRANDED_DEMO_FILENAME,
  createBrandedFixture,
  createFixture,
  DEMO_DATE,
  DEMO_FILENAME,
  DEMO_TIME_ZONE,
} = require('./fixture');

const execFileAsync = promisify(execFile);
const projectRoot = path.resolve(__dirname, '../..');
const appId = 'com.github.everlastingcrown.calorietracker';

function parseArgs(argv) {
  const options = {
    apk: null,
    keepEmulatorRunning: false,
    manual: false,
    useRunningEmulator: false,
  };
  for (let index = 0; index < argv.length; index += 1) {
    const argument = argv[index];
    if (argument === '--use-running-emulator') options.useRunningEmulator = true;
    else if (argument === '--keep-emulator-running') options.keepEmulatorRunning = true;
    else if (argument === '--manual') options.manual = true;
    else if (argument === '--apk') {
      options.apk = argv[index + 1] ? path.resolve(argv[++index]) : null;
      if (!options.apk) throw new Error('--apk requires a file path');
    } else throw new Error(`Unknown option: ${argument}`);
  }
  return options;
}

async function main() {
  const options = parseArgs(process.argv.slice(2));
  if (options.manual && (!process.stdin.isTTY || !process.stdout.isTTY)) {
    throw new Error('--manual requires an interactive terminal');
  }
  const terminal = options.manual
    ? readline.createInterface({ input: process.stdin, output: process.stdout })
    : null;
  const packageJson = require(path.join(projectRoot, 'package.json'));
  const outputRoot = path.join(projectRoot, 'build', 'play-store-screenshots', packageJson.version);
  const rawDir = path.join(outputRoot, 'raw');
  const finalDir = path.join(outputRoot, 'final');
  const logsDir = path.join(outputRoot, 'logs');
  await fsp.rm(outputRoot, { recursive: true, force: true });
  await Promise.all([
    fsp.mkdir(rawDir, { recursive: true }),
    fsp.mkdir(finalDir, { recursive: true }),
    fsp.mkdir(logsDir, { recursive: true }),
  ]);
  const logFile = path.join(logsDir, 'capture.log');
  const log = (message) => {
    const line = `[${new Date().toISOString()}] ${message}\n`;
    process.stdout.write(line);
    fs.appendFileSync(logFile, line);
  };
  const run = async (command, args, { tolerateFailure = false, streamOutput = false } = {}) => {
    log(`$ ${command} ${args.join(' ')}`);
    if (streamOutput) {
      return runStreaming(command, args, { cwd: projectRoot, logFile, tolerateFailure });
    }
    try {
      const result = await execFileAsync(command, args, {
        cwd: projectRoot,
        encoding: 'utf8',
        env: process.env,
        maxBuffer: 50 * 1024 * 1024,
      });
      if (result.stdout) fs.appendFileSync(logFile, result.stdout);
      if (result.stderr) fs.appendFileSync(logFile, result.stderr);
      return result.stdout.trim();
    } catch (error) {
      if (error.stdout) fs.appendFileSync(logFile, error.stdout);
      if (error.stderr) fs.appendFileSync(logFile, error.stderr);
      if (tolerateFailure) return '';
      throw error;
    }
  };
  const adb = (serial, args, settings) => run('adb', ['-s', serial, ...args], settings);
  const emulatorBinary = path.join(
    process.env.ANDROID_SDK_ROOT || process.env.ANDROID_HOME || '',
    'emulator',
    'emulator'
  );
  let startedEmulator = false;
  let emulatorProcess = null;
  let serial;
  const manualStep = async (title, instructions, captureDelayMs = 0) => {
    log(`Manual stage: ${title}. ${instructions}`);
    const answer = await terminal.question(
      `\n${title}\n${instructions}\nPress Enter to continue (or type q to stop): `
    );
    if (answer.trim().toLowerCase() === 'q') throw new Error(`Manual capture stopped at ${title}`);
    if (captureDelayMs) {
      log(`Capturing ${title} in ${captureDelayMs / 1000} seconds. Switch to the emulator now.`);
      await new Promise((resolve) => setTimeout(resolve, captureDelayMs));
    }
    log(`Manual stage ready: ${title}.`);
  };
  const prepareStage = async (title, instructions, flow) => {
    if (options.manual) await manualStep(title, instructions);
    else await maestro(run, logsDir, flow);
  };
  const captureStage = async (id, instructions) => {
    await prepareStage(id, instructions, `${id}.yaml`);
    await capture(serial, adb, path.join(rawDir, `${id}.png`));
  };

  try {
    const devicesBefore = await emulatorSerials(run);
    if (options.useRunningEmulator) {
      if (devicesBefore.length !== 1) {
        throw new Error(
          `--use-running-emulator requires exactly one running emulator; found ${devicesBefore.length}`
        );
      }
      serial = devicesBefore[0];
      log(`Using running emulator ${serial}; it will be left running.`);
    } else {
      if (devicesBefore.length > 0) {
        throw new Error('An emulator is already running. Pass --use-running-emulator to reuse it.');
      }
      if (!fs.existsSync(emulatorBinary)) {
        throw new Error('Android emulator not found. Set ANDROID_SDK_ROOT or ANDROID_HOME.');
      }
      const emulatorLog = fs.openSync(path.join(logsDir, 'emulator.log'), 'a');
      emulatorProcess = spawn(
        emulatorBinary,
        [
          '-avd',
          'Pixel_API_34',
          '-wipe-data',
          '-no-snapshot',
          '-no-boot-anim',
          '-gpu',
          'swiftshader_indirect',
          '-prop',
          'persist.sys.locale=en-US',
        ],
        { cwd: projectRoot, detached: true, stdio: ['ignore', emulatorLog, emulatorLog] }
      );
      startedEmulator = true;
      serial = await waitForEmulator(run, devicesBefore, 300_000);
      await waitForBoot(serial, adb, 300_000);
      log(`Started wiped Pixel_API_34 as ${serial}.`);
    }

    await configureDevice(serial, adb);
    if (options.apk) {
      if (!fs.existsSync(options.apk)) throw new Error(`APK not found: ${options.apk}`);
      await adb(serial, ['install', '-r', '-t', options.apk]);
    } else {
      process.env.ANDROID_SERIAL = serial;
      await run('npm', ['run', 'android', '--', '--variant', 'release', '--no-bundler']);
    }
    await adb(serial, ['shell', 'cmd', 'locale', 'set-app-locales', appId, 'en-US'], {
      tolerateFailure: true,
    });

    const fixturePath = path.join(outputRoot, DEMO_FILENAME);
    await fsp.writeFile(fixturePath, `${JSON.stringify(createFixture(), null, 2)}\n`);
    await adb(serial, ['push', fixturePath, `/sdcard/Download/${DEMO_FILENAME}`]);
    const brandedFixturePath = path.join(outputRoot, BRANDED_DEMO_FILENAME);
    await fsp.writeFile(brandedFixturePath, `${JSON.stringify(createBrandedFixture(), null, 2)}\n`);
    await adb(serial, ['push', brandedFixturePath, `/sdcard/Download/${BRANDED_DEMO_FILENAME}`]);

    await prepareStage(
      'Set up demo data',
      `Open the app and finish onboarding (skip the branded database download). In Settings > Sync & backup, import ${DEMO_FILENAME} from Downloads with Overwrite all data, then import ${BRANDED_DEMO_FILENAME} with Add missing only. Return to the app.`,
      '00-bootstrap-import.yaml'
    );
    await captureStage(
      '07-data-sources',
      'Open Settings > Data sources and databases. Scroll until Bundled food seed, Branded food databases, Australia, and Download database are visible.'
    );

    await freezeClock(serial, adb);
    await captureStage(
      '01-diary',
      'Reopen the app after the clock changes, select Diary, and position the page so Today, the 1425 kcal intake, breakfast, lunch, and Health Connect active calories are visible.'
    );

    if (options.manual) {
      await manualStep(
        '02-add-menu',
        'On Diary, press Enter, switch to the emulator, then press and hold Add food until the radial actions appear. Keep holding through the screenshot countdown.',
        8000
      );
      await capture(serial, adb, path.join(rawDir, '02-add-menu.png'));
    } else {
      await captureHeldRadialMenu({ serial, adb, run, logsDir, rawDir, log });
    }

    await captureStage(
      '03-food-search',
      'Release the add menu, tap Add food to diary > Search food databases, and search for gran. Wait for Granola berry almond and the three fictional brands to appear.'
    );
    await captureStage(
      '04-serving',
      'Select Granola berry almond. Show its add-food sheet with 438 kcal per 100g, the 197 kcal serving, and the macro details.'
    );

    await captureStage(
      '05-history',
      'Open History and scroll until the Trend, Weekly nutrition, and Macro averages sections are visible.'
    );
    await captureStage(
      '06-health-connect',
      'Open Settings > Connected Services and position Health Connect, its availability text, Connect Health Connect, and Sync health data now on screen.'
    );
    await captureStage(
      '08-backup',
      'In Settings, scroll to Sync & backup. Show File backup, Export data as JSON, Import from JSON backup, Cloud backup — Google Drive, and Sign in with Google.'
    );

    const rawFiles = (await fsp.readdir(rawDir)).filter((file) => file.endsWith('.png'));
    if (rawFiles.length !== CAPTIONS.length) {
      throw new Error(`Expected ${CAPTIONS.length} raw screenshots; found ${rawFiles.length}`);
    }
    const commit = await run('git', ['rev-parse', 'HEAD']);
    await assembleScreenshots({
      rawDir,
      finalDir,
      metadata: {
        generatedAt: new Date().toISOString(),
        appVersion: packageJson.version,
        commit,
        capture: {
          emulator: 'Pixel_API_34',
          apiLevel: 34,
          locale: 'en-US',
          theme: 'light',
          orientation: 'portrait',
          width: SCREENSHOT_WIDTH,
          height: SCREENSHOT_HEIGHT,
          density: 420,
          fictionalDate: DEMO_DATE,
          apk: options.apk ? path.basename(options.apk) : null,
          manual: options.manual,
          usedRunningEmulator: options.useRunningEmulator,
        },
      },
    });
    log(`Complete: ${outputRoot}`);
  } catch (error) {
    log(`FAILED: ${error instanceof Error ? error.stack : String(error)}`);
    log(`Partial screenshots and diagnostics are preserved in ${outputRoot}`);
    process.exitCode = 1;
  } finally {
    terminal?.close();
    if (startedEmulator && serial && !options.keepEmulatorRunning) {
      await adb(serial, ['emu', 'kill'], { tolerateFailure: true });
      log(`Stopped emulator ${serial}.`);
    } else if (startedEmulator && serial) {
      log(`Leaving emulator ${serial} running (--keep-emulator-running).`);
    } else if (emulatorProcess && !emulatorProcess.killed) {
      emulatorProcess.kill();
    }
  }
}

function runStreaming(command, args, { cwd, logFile, tolerateFailure }) {
  return new Promise((resolve, reject) => {
    const child = spawn(command, args, {
      cwd,
      env: process.env,
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    let stdout = '';
    let stderr = '';
    const forward = (stream, output, destination) => {
      stream.on('data', (chunk) => {
        const text = chunk.toString();
        output(text);
        destination.write(chunk);
        fs.appendFileSync(logFile, chunk);
      });
    };

    forward(
      child.stdout,
      (chunk) => {
        stdout += chunk;
      },
      process.stdout
    );
    forward(
      child.stderr,
      (chunk) => {
        stderr += chunk;
      },
      process.stderr
    );
    child.on('error', reject);
    child.on('close', (code, signal) => {
      if (code === 0) {
        resolve(stdout.trim());
        return;
      }
      if (tolerateFailure) {
        resolve('');
        return;
      }
      const error = new Error(
        `${command} exited with ${signal ? `signal ${signal}` : `code ${code}`}`
      );
      error.stdout = stdout;
      error.stderr = stderr;
      reject(error);
    });
  });
}

async function emulatorSerials(run) {
  const output = await run('adb', ['devices']);
  return output
    .split('\n')
    .map((line) => line.match(/^(emulator-\d+)\s+device$/)?.[1])
    .filter(Boolean);
}

async function waitForEmulator(run, existing, timeoutMs) {
  const startedAt = Date.now();
  while (Date.now() - startedAt < timeoutMs) {
    const devices = await emulatorSerials(run);
    const serial = devices.find((device) => !existing.includes(device));
    if (serial) return serial;
    await new Promise((resolve) => setTimeout(resolve, 2000));
  }
  throw new Error('Timed out waiting for Pixel_API_34 to appear in adb.');
}

async function waitForBoot(serial, adb, timeoutMs) {
  const startedAt = Date.now();
  while (Date.now() - startedAt < timeoutMs) {
    const booted = await adb(serial, ['shell', 'getprop', 'sys.boot_completed'], {
      tolerateFailure: true,
    });
    if (booted === '1') return;
    await new Promise((resolve) => setTimeout(resolve, 2000));
  }
  throw new Error('Timed out waiting for Android boot completion.');
}

async function configureDevice(serial, adb) {
  await adb(serial, ['shell', 'wm', 'size', `${SCREENSHOT_WIDTH}x${SCREENSHOT_HEIGHT}`]);
  await adb(serial, ['shell', 'wm', 'density', '420']);
  await adb(serial, ['shell', 'settings', 'put', 'system', 'accelerometer_rotation', '0']);
  await adb(serial, ['shell', 'settings', 'put', 'system', 'user_rotation', '0']);
  for (const key of [
    'window_animation_scale',
    'transition_animation_scale',
    'animator_duration_scale',
  ]) {
    await adb(serial, ['shell', 'settings', 'put', 'global', key, '0']);
  }
  await adb(serial, ['shell', 'settings', 'put', 'secure', 'show_ime_with_hard_keyboard', '0']);
  await adb(serial, ['shell', 'settings', 'put', 'secure', 'ui_night_mode', '1']);
  await adb(serial, ['shell', 'settings', 'put', 'global', 'sysui_demo_allowed', '1'], {
    tolerateFailure: true,
  });
  const demo = (args) =>
    adb(serial, ['shell', 'am', 'broadcast', '-a', 'com.android.systemui.demo', ...args], {
      tolerateFailure: true,
    });
  await demo(['-e', 'command', 'enter']);
  await demo(['-e', 'command', 'clock', '-e', 'hhmm', '1200']);
  await demo(['-e', 'command', 'battery', '-e', 'level', '100', '-e', 'plugged', 'false']);
  await demo(['-e', 'command', 'network', '-e', 'wifi', 'show', '-e', 'level', '4']);
  await demo(['-e', 'command', 'notifications', '-e', 'visible', 'false']);
}

async function freezeClock(serial, adb) {
  await adb(serial, ['shell', 'settings', 'put', 'global', 'auto_time', '0']);
  await adb(serial, ['shell', 'settings', 'put', 'global', 'auto_time_zone', '0']);
  // `persist.sys.timezone` is a protected property on current emulator images.
  // The AlarmManager shell command is the supported adb interface for both values.
  await adb(serial, ['shell', 'cmd', 'alarm', 'set-timezone', DEMO_TIME_ZONE]);
  await adb(serial, ['shell', 'cmd', 'alarm', 'set-time', String(demoDateAtNoonMillis(DEMO_DATE))]);
  const date = await adb(serial, ['shell', 'date', '+%Y-%m-%d']);
  if (date !== DEMO_DATE) throw new Error(`Emulator date freeze failed; received ${date}`);
  await adb(serial, ['shell', 'am', 'force-stop', appId]);
}

function demoDateAtNoonMillis(date) {
  // Brisbane has a fixed UTC+10 offset, so noon also avoids a date boundary when
  // validating the clock after the timezone change.
  return Date.parse(`${date}T12:00:00+10:00`);
}

async function maestro(run, logsDir, filename) {
  const flow = path.join('.maestro', 'play-store-screenshots', filename);
  await run('maestro', ['test', flow], { streamOutput: true });
  await fsp.appendFile(path.join(logsDir, 'completed-flows.log'), `${filename}\n`);
}

async function capture(serial, adb, outputPath) {
  const result = await execFileAsyncBuffer('adb', ['-s', serial, 'exec-out', 'screencap', '-p']);
  await fsp.writeFile(outputPath, result);
  const metadata = await require('sharp')(outputPath).metadata();
  if (metadata.width !== SCREENSHOT_WIDTH || metadata.height !== SCREENSHOT_HEIGHT) {
    throw new Error(
      `${path.basename(outputPath)} is ${metadata.width}x${metadata.height}, expected ${SCREENSHOT_WIDTH}x${SCREENSHOT_HEIGHT}`
    );
  }
}

function execFileAsyncBuffer(command, args) {
  return new Promise((resolve, reject) => {
    execFile(
      command,
      args,
      { encoding: 'buffer', maxBuffer: 30 * 1024 * 1024 },
      (error, stdout) => {
        if (error) reject(error);
        else resolve(stdout);
      }
    );
  });
}

async function captureHeldRadialMenu({ serial, adb, run, logsDir, rawDir, log }) {
  await maestro(run, logsDir, '01-diary.yaml');
  await adb(serial, ['shell', 'uiautomator', 'dump', '/sdcard/window.xml']);
  const xml = await adb(serial, ['shell', 'cat', '/sdcard/window.xml']);
  const match = xml.match(
    /content-desc="Add food to diary"[^>]*bounds="\[(\d+),(\d+)\]\[(\d+),(\d+)\]"/
  );
  if (!match)
    throw new Error('Could not resolve Add food to diary bounds for held radial capture.');
  const x = Math.round((Number(match[1]) + Number(match[3])) / 2);
  const y = Math.round((Number(match[2]) + Number(match[4])) / 2);
  log(`Holding diary FAB at ${x},${y}.`);
  const hold = spawn('adb', [
    '-s',
    serial,
    'shell',
    'input',
    'swipe',
    String(x),
    String(y),
    String(x),
    String(y),
    '30000',
  ]);
  await new Promise((resolve) => setTimeout(resolve, 1000));
  try {
    await maestro(run, logsDir, '02-add-menu-held.yaml');
    await capture(serial, adb, path.join(rawDir, '02-add-menu.png'));
  } finally {
    hold.kill('SIGTERM');
  }
}

if (require.main === module) void main();

module.exports = { demoDateAtNoonMillis, freezeClock, maestro, parseArgs };
