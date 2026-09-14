const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const { afterEach, beforeEach, describe, expect, it } = require('@jest/globals');

const script = path.join(process.cwd(), 'scripts/manageIosBundleVersion.sh');
let testDirectory;
let plistPath;
let plistBuddyPath;

beforeEach(() => {
  testDirectory = fs.mkdtempSync(path.join(os.tmpdir(), 'ios-bundle-version-'));
  plistPath = path.join(testDirectory, 'Info.plist');
  plistBuddyPath = path.join(testDirectory, 'PlistBuddy');
  fs.writeFileSync(
    plistPath,
    JSON.stringify({ CFBundleShortVersionString: '1.0.0', CFBundleVersion: '1' })
  );
  fs.writeFileSync(
    plistBuddyPath,
    `#!/usr/bin/env node
const fs = require('node:fs');
const command = process.argv[3];
const plistPath = process.argv[4];
const plist = JSON.parse(fs.readFileSync(plistPath, 'utf8'));
const match = command.match(/^(Set|Print) :(CFBundleShortVersionString|CFBundleVersion)(?: (.+))?$/);
if (!match) process.exit(2);
if (match[1] === 'Set') {
  plist[match[2]] = match[3];
  fs.writeFileSync(plistPath, JSON.stringify(plist));
} else {
  process.stdout.write(plist[match[2]]);
}
`
  );
  fs.chmodSync(plistBuddyPath, 0o755);
});

afterEach(() => {
  fs.rmSync(testDirectory, { recursive: true, force: true });
});

function run(action, version = '1.0.4', buildNumber = '1.0.4') {
  return spawnSync('bash', [script, action, plistPath, version, buildNumber], {
    encoding: 'utf8',
    env: { ...process.env, IOS_PLIST_BUDDY: plistBuddyPath },
  });
}

describe('manageIosBundleVersion.sh', () => {
  it('stamps and verifies both bundle version fields', () => {
    const result = run('stamp');

    expect(result.status).toBe(0);
    expect(JSON.parse(fs.readFileSync(plistPath, 'utf8'))).toEqual({
      CFBundleShortVersionString: '1.0.4',
      CFBundleVersion: '1.0.4',
    });
    expect(result.stdout).toContain('Verified iOS bundle version 1.0.4 (1.0.4)');
  });

  it('fails when an archived plist does not contain the expected values', () => {
    const result = run('verify');

    expect(result.status).toBe(1);
    expect(result.stdout).toContain('Expected CFBundleShortVersionString 1.0.4, found 1.0.0');
  });
});
