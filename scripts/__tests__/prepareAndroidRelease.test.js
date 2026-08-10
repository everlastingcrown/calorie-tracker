const { describe, expect, it } = require('@jest/globals');
const {
  analyzeCommits,
  buildNotes,
  buildSummary,
  commitBump,
  nextVersion,
  parseGitLog,
} = require('../prepareAndroidRelease');

const repository = 'everlastingcrown/calorie-tracker';

describe('Android release preparation', () => {
  it('parses NUL-delimited git history without losing multiline breaking changes', () => {
    expect(
      parseGitLog(
        'abc123\0feat: add meals\n\nBREAKING CHANGE: old meals are removed\0def456\0fix: sync\0'
      )
    ).toEqual([
      { hash: 'abc123', message: 'feat: add meals\n\nBREAKING CHANGE: old meals are removed' },
      { hash: 'def456', message: 'fix: sync' },
    ]);
  });

  it('maps conventional commits to semantic version bumps', async () => {
    const commits = await analyzeCommits([
      { hash: 'a'.repeat(40), message: 'fix: repair import' },
      { hash: 'b'.repeat(40), message: 'feat(settings): add export' },
      { hash: 'c'.repeat(40), message: 'feat!: replace diary model' },
      { hash: 'd'.repeat(40), message: 'chore: update tooling' },
      {
        hash: 'e'.repeat(40),
        message: 'fix: migrate storage\n\nBREAKING CHANGE: backups now use version 2',
      },
    ]);

    expect(commits.map(commitBump)).toEqual(['patch', 'minor', 'major', 'none', 'major']);
  });

  it('computes initial, patch, minor, and major versions', () => {
    expect(nextVersion(null, 'major')).toBe('1.0.0');
    expect(nextVersion('android-v1.2.3', 'patch')).toBe('1.2.4');
    expect(nextVersion('android-v1.2.3', 'minor')).toBe('1.3.0');
    expect(nextVersion('android-v1.2.3', 'major')).toBe('2.0.0');
  });

  it('puts breaking changes first and links pull requests', async () => {
    const commits = await analyzeCommits([
      { hash: 'a'.repeat(40), message: 'fix!: remove legacy sync (#42)' },
      { hash: 'b'.repeat(40), message: 'feat: add export (#41)' },
      { hash: 'c'.repeat(40), message: 'ci: cache dependencies (#40)' },
    ]);
    const notes = buildNotes(commits, repository);

    expect(notes.indexOf('## Breaking changes')).toBeLessThan(notes.indexOf('## Features'));
    expect(notes).toContain('[#42](https://github.com/everlastingcrown/calorie-tracker/pull/42)');
    expect(notes).toContain('## Chores');
  });

  it('summarizes the selected version and every bump driver', async () => {
    const commits = await analyzeCommits([
      { hash: 'a'.repeat(40), message: 'feat: add export' },
      { hash: 'b'.repeat(40), message: 'fix: repair import' },
    ]);
    const result = {
      bump: 'minor',
      commits,
      notes: buildNotes(commits, repository),
      previousTag: 'android-v1.2.3',
      tag: 'android-v1.3.0',
      targetSha: 'c'.repeat(40),
    };

    const summary = buildSummary(result, repository);
    expect(summary).toContain('**android-v1.3.0**');
    expect(summary).toContain('**minor** — add export');
    expect(summary).toContain('**patch** — repair import');
  });
});
