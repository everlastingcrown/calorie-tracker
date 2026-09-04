const { parseCanonicalReleaseTag } = require('./release/releaseCommon');

function resolveIosReleaseTag(tag) {
  const { parsedVersion, version } = parseCanonicalReleaseTag(tag, 'ios');
  if (parsedVersion.major > 9999 || parsedVersion.minor > 99 || parsedVersion.patch > 99) {
    throw new Error('Release version exceeds the iOS build-number encoding limits.');
  }
  return {
    version,
    buildNumber: version,
  };
}

if (require.main === module) {
  try {
    const release = resolveIosReleaseTag(process.argv[2] ?? '');
    process.stdout.write(
      `RELEASE_VERSION=${release.version}\nIOS_BUILD_NUMBER=${release.buildNumber}\n`
    );
  } catch (error) {
    process.stderr.write(`${error.message}\n`);
    process.exitCode = 1;
  }
}

module.exports = { resolveIosReleaseTag };
