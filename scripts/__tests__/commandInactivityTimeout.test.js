const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const { afterEach, describe, expect, it } = require('@jest/globals');

const temporaryDirectories = [];

afterEach(() => {
  for (const directory of temporaryDirectories.splice(0)) {
    fs.rmSync(directory, { recursive: true, force: true });
  }
});

function runWatchdog(command) {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'command-watchdog-'));
  temporaryDirectories.push(directory);
  const logPath = path.join(directory, 'activity.log');
  const result = spawnSync(
    'bash',
    ['scripts/runWithInactivityTimeout.sh', '1', logPath, 'bash', '-c', command],
    {
      cwd: process.cwd(),
      encoding: 'utf8',
      env: { ...process.env, COMMAND_WATCHDOG_POLL_SECONDS: '1' },
    }
  );
  return { ...result, logPath };
}

describe('command inactivity timeout', () => {
  it('preserves a successful command status', () => {
    const result = runWatchdog('echo completed');

    expect(result.status).toBe(0);
    expect(result.stdout).toContain('completed');
  });

  it('terminates a command that stops producing output', () => {
    const startedAt = Date.now();
    const result = runWatchdog('echo started; sleep 30');

    expect(result.status).toBe(124);
    expect(result.stderr).toContain('produced no new output for 1s');
    expect(Date.now() - startedAt).toBeLessThan(10000);
  });
});
