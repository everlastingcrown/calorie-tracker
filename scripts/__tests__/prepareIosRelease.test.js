const { describe, expect, it } = require('@jest/globals');
const { analyzeCommits, buildNotes } = require('../release/releaseCommon');
const { buildSummary, resolveVersion } = require('../prepareIosRelease');

const repository = 'everlastingcrown/calorie-tracker';

describe('iOS release preparation', () => {
  it('derives the next iOS tag from conventional commits', () => {
    const commits = analyzeCommits([
      { hash: 'a'.repeat(40), message: 'fix: repair import' },
      { hash: 'b'.repeat(40), message: 'feat(settings): add export' },
    ]);

    expect(resolveVersion('ios-v1.2.3', commits)).toEqual({
      bump: 'minor',
      tag: 'ios-v1.3.0',
      version: '1.3.0',
    });
    expect(resolveVersion(null, commits)).toEqual({
      bump: 'major',
      tag: 'ios-v1.0.0',
      version: '1.0.0',
    });
  });

  it('does not release when only notes-only commits follow an existing tag', () => {
    const commits = analyzeCommits([
      { hash: 'a'.repeat(40), message: 'docs: update release guide' },
    ]);

    expect(() => resolveVersion('ios-v1.2.3', commits)).toThrow('no release is due');
  });

  it('shows the automatically selected tag and bump evidence in the preview', () => {
    const commits = analyzeCommits([
      { hash: 'a'.repeat(40), message: 'feat: add export (#41)' },
      { hash: 'b'.repeat(40), message: 'fix: repair import' },
    ]);
    const result = {
      ...resolveVersion('ios-v1.2.3', commits),
      commits,
      notes: buildNotes(commits, {
        pullRequest: (number) => `https://github.com/${repository}/pull/${number}`,
        commit: (hash) => `https://github.com/${repository}/commit/${hash}`,
      }),
      previousTag: 'ios-v1.2.3',
      targetSha: 'c'.repeat(40),
    };

    const summary = buildSummary(result, repository);
    expect(summary).toContain('**ios-v1.3.0**');
    expect(summary).toContain('**minor** — add export');
    expect(summary).toContain('**patch** — repair import');
    expect(summary).toContain('[#41](https://github.com/everlastingcrown/calorie-tracker/pull/41)');
  });
});
