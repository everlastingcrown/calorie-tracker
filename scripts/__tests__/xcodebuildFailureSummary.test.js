const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { execFileSync } = require('node:child_process');
const { afterEach, describe, expect, it } = require('@jest/globals');

const temporaryDirectories = [];

afterEach(() => {
  for (const directory of temporaryDirectories.splice(0)) {
    fs.rmSync(directory, { recursive: true, force: true });
  }
});

describe('Xcode build failure summary', () => {
  it('surfaces the first compiler error with nearby context', () => {
    const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'xcode-summary-'));
    temporaryDirectories.push(directory);
    const logPath = path.join(directory, 'xcodebuild.log');
    const summaryPath = path.join(directory, 'summary.md');
    fs.writeFileSync(
      logPath,
      [
        "SwiftCompile normal x86_64 (in target 'ExampleNativeModule' from project 'Pods')",
        'ExampleNativeModule.swift:63:65: note: opening brace is here',
        "ExampleNativeModule.swift:67:1: error: expected '}' in class",
        '** ARCHIVE FAILED **',
      ].join('\n')
    );

    execFileSync('bash', ['scripts/summarizeXcodebuildFailure.sh', logPath], {
      cwd: process.cwd(),
      env: { ...process.env, GITHUB_STEP_SUMMARY: summaryPath },
    });

    const summary = fs.readFileSync(summaryPath, 'utf8');
    expect(summary).toContain('Failing target or source: `ExampleNativeModule`');
    expect(summary).toContain(
      "First compiler error: `ExampleNativeModule.swift:67:1: error: expected '}' in class`"
    );
    expect(summary).toContain('ExampleNativeModule.swift:63:65: note: opening brace is here');
  });

  it('falls back to the Swift source name when Xcode omits the target', () => {
    const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'xcode-summary-'));
    temporaryDirectories.push(directory);
    const logPath = path.join(directory, 'xcodebuild.log');
    const summaryPath = path.join(directory, 'summary.md');
    fs.writeFileSync(
      logPath,
      [
        '/tmp/project/ExampleNativeModule.swift:67:1: error: expected closing brace',
        '** ARCHIVE FAILED **',
      ].join('\n')
    );

    execFileSync('bash', ['scripts/summarizeXcodebuildFailure.sh', logPath], {
      cwd: process.cwd(),
      env: { ...process.env, GITHUB_STEP_SUMMARY: summaryPath },
    });

    const summary = fs.readFileSync(summaryPath, 'utf8');
    expect(summary).toContain('Failing target or source: `ExampleNativeModule.swift`');
  });
});
