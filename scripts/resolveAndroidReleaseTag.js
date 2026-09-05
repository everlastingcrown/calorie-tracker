const { parseCanonicalReleaseTag } = require('./release/releaseCommon');
const VERSION_CODE_SUFFIX = 1;

function resolveAndroidReleaseTag(tag) {
  const { parsedVersion, version } = parseCanonicalReleaseTag(tag, 'android');

  if (parsedVersion.minor > 999 || parsedVersion.patch > 999) {
    throw new Error('Release version exceeds the Android version-code encoding limits.');
  }

  const versionCode =
    parsedVersion.major * 10_000_000 +
    parsedVersion.minor * 10_000 +
    parsedVersion.patch * 10 +
    VERSION_CODE_SUFFIX;

  if (versionCode > 2_147_483_647) {
    throw new Error('Release version produces an Android version code above 2147483647.');
  }

  return {
    version: parsedVersion.version,
    versionCode,
  };
}

if (require.main === module) {
  try {
    const release = resolveAndroidReleaseTag(process.argv[2] ?? '');

    process.stdout.write(
      [`version=${release.version}`, `version_code=${release.versionCode}`].join('\n') + '\n'
    );
  } catch (error) {
    process.stderr.write(`${error.message}\n`);
    process.exitCode = 1;
  }
}

module.exports = { resolveAndroidReleaseTag };
