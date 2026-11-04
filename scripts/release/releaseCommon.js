const fs = require('node:fs');
const path = require('node:path');
const { createHash } = require('node:crypto');
const conventionalCommitsParser = require('conventional-commits-parser');
const semver = require('semver');

const RELEASE_TYPES = new Set(['feat', 'fix']);
const CHORE_TYPES = new Set([
  'build',
  'chore',
  'ci',
  'docs',
  'perf',
  'refactor',
  'revert',
  'style',
  'test',
]);

function parseCanonicalReleaseTag(tag, platform) {
  const match = new RegExp(`^${platform}-v(.+)$`).exec(tag);
  if (!match) {
    const displayPlatform = platform === 'android' ? 'Android' : platform;
    throw new Error(
      `Invalid ${displayPlatform} release tag "${tag}". Expected ${platform}-v<major>.<minor>.<patch>.`
    );
  }
  const version = match[1];
  const parsedVersion = semver.parse(version, { loose: false });
  if (
    !parsedVersion ||
    parsedVersion.version !== version ||
    parsedVersion.prerelease.length > 0 ||
    parsedVersion.build.length > 0
  ) {
    throw new Error(
      `Invalid release version "${version}". Use a canonical SemVer version such as 1.2.3.`
    );
  }
  return { parsedVersion, version };
}

function parseGitLog(rawLog) {
  const fields = rawLog.split('\0');
  const commits = [];
  for (let index = 0; index + 1 < fields.length; index += 2) {
    const hash = fields[index].trim();
    const message = fields[index + 1].trim();
    if (hash && message) commits.push({ hash, message });
  }
  return commits;
}

function analyzeCommits(rawCommits) {
  return rawCommits.map(({ hash, message }) => {
    const parsed = conventionalCommitsParser.sync(message);
    const header = parsed.header ?? message.split('\n')[0];
    return {
      hash,
      type: (parsed.type ?? '').toLowerCase(),
      subject: parsed.subject ?? header,
      breaking:
        /^[a-z][\w-]*(?:\([^)]*\))?!:/i.test(header) ||
        parsed.notes.some((note) => /^BREAKING[ -]CHANGE$/i.test(note.title)),
    };
  });
}

function markdownSubject(subject, links) {
  const escaped = subject.replace(/([\\`*_[\]])/g, '\\$1');
  return escaped.replace(/#(\d+)/g, (_, number) => `[#${number}](${links.pullRequest(number)})`);
}

function buildNotes(commits, links) {
  const sections = [
    ['Breaking changes', commits.filter((commit) => commit.breaking)],
    ['Features', commits.filter((commit) => commit.type === 'feat' && !commit.breaking)],
    ['Fixes', commits.filter((commit) => commit.type === 'fix' && !commit.breaking)],
    ['Chores', commits.filter((commit) => CHORE_TYPES.has(commit.type) && !commit.breaking)],
  ];
  return `${sections
    .filter(([, entries]) => entries.length > 0)
    .map(
      ([heading, entries]) =>
        `## ${heading}\n\n${entries
          .map(
            (commit) =>
              `- ${markdownSubject(commit.subject, links)} ([${commit.hash.slice(0, 7)}](${links.commit(commit.hash)}))`
          )
          .join('\n')}`
    )
    .join('\n\n')}\n`;
}

function commitBump(commit) {
  if (commit.breaking) return 'major';
  if (commit.type === 'feat') return 'minor';
  if (commit.type === 'fix') return 'patch';
  return 'none';
}

function bumpRank(bump) {
  return { none: 0, patch: 1, minor: 2, major: 3 }[bump];
}

function nextVersion(previousTag, bump, platform) {
  if (!previousTag) return '1.0.0';
  const previousVersion = parseCanonicalReleaseTag(previousTag, platform).version;
  const version = semver.inc(previousVersion, bump);
  if (!version) throw new Error(`Could not apply ${bump} bump to ${previousVersion}.`);
  return version;
}

function releaseCommits(rawCommits) {
  return analyzeCommits(rawCommits).filter(
    (commit) => RELEASE_TYPES.has(commit.type) || commit.breaking || CHORE_TYPES.has(commit.type)
  );
}

function sha256File(filePath) {
  return createHash('sha256').update(fs.readFileSync(filePath)).digest('hex');
}

function buildCandidateMetadata({ artifactPath, platform, version, buildNumber, commitSha }) {
  return {
    platform,
    version,
    buildNumber: String(buildNumber),
    commitSha,
    sourceSha: commitSha,
    baseTag: process.env.BASE_TAG || null,
    releaseTag: process.env.RELEASE_TAG || `${platform}-v${version}`,
    orchestrationSha: process.env.ORCHESTRATION_SHA || process.env.GITHUB_SHA || null,
    workflowRun: process.env.GITHUB_RUN_ID || null,
    artifact: path.basename(artifactPath),
    sha256: sha256File(artifactPath),
  };
}

module.exports = {
  CHORE_TYPES,
  RELEASE_TYPES,
  analyzeCommits,
  buildCandidateMetadata,
  buildNotes,
  bumpRank,
  commitBump,
  nextVersion,
  parseCanonicalReleaseTag,
  parseGitLog,
  releaseCommits,
  sha256File,
};
