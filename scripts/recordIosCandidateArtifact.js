const fs = require('node:fs');
const { buildCandidateMetadata, sha256File } = require('./release/releaseCommon');

function recordIosCandidateArtifact({ artifactPath, version, buildNumber, commitSha }) {
  if (!fs.existsSync(artifactPath))
    throw new Error(`No release IPA was produced at ${artifactPath}.`);
  const metadata = buildCandidateMetadata({
    artifactPath,
    platform: 'ios',
    version,
    buildNumber,
    commitSha,
  });
  const symbols = artifactPath.replace(/\.ipa$/, '-dSYMs.zip');
  if (fs.existsSync(symbols)) metadata.symbolsSha256 = sha256File(symbols);
  const archive = process.env.ARCHIVE_ARTIFACT_PATH;
  if (archive && fs.existsSync(archive)) metadata.archiveSha256 = sha256File(archive);
  fs.writeFileSync('ios-candidate.json', `${JSON.stringify(metadata, null, 2)}\n`);
  return metadata;
}

if (require.main === module) {
  try {
    const metadata = recordIosCandidateArtifact({
      artifactPath: process.env.IPA_PATH ?? '',
      version: process.env.RELEASE_VERSION ?? '',
      buildNumber: process.env.IOS_BUILD_NUMBER ?? '',
      commitSha: process.env.SOURCE_SHA || process.env.GITHUB_SHA || '',
    });
    process.stdout.write(`IPA_SHA256=${metadata.sha256}\n`);
  } catch (error) {
    process.stderr.write(`${error.message}\n`);
    process.exitCode = 1;
  }
}

module.exports = { recordIosCandidateArtifact };
