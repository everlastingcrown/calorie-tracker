const fs = require('node:fs');
const { buildCandidateMetadata } = require('./release/releaseCommon');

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
  fs.writeFileSync('ios-candidate.json', `${JSON.stringify(metadata, null, 2)}\n`);
  return metadata;
}

if (require.main === module) {
  try {
    const metadata = recordIosCandidateArtifact({
      artifactPath: process.env.IPA_PATH ?? '',
      version: process.env.RELEASE_VERSION ?? '',
      buildNumber: process.env.IOS_BUILD_NUMBER ?? '',
      commitSha: process.env.CI_COMMIT_SHA ?? '',
    });
    process.stdout.write(`IPA_SHA256=${metadata.sha256}\n`);
  } catch (error) {
    process.stderr.write(`${error.message}\n`);
    process.exitCode = 1;
  }
}

module.exports = { recordIosCandidateArtifact };
