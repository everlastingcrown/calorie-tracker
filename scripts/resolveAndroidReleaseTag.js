const semver = require('semver');

const TAG_PATTERN = /^android-(beta|production)-v(.+)$/;
const TRACKS = {
  beta: { playTrack: 'beta', versionCodeSuffix: 1 },
  production: { playTrack: 'production', versionCodeSuffix: 2 },
};

function resolveAndroidReleaseTag(tag) {
  const match = TAG_PATTERN.exec(tag);

  if (!match) {
    throw new Error(
      `Invalid Android release tag "${tag}". Expected android-<beta|production>-v<major>.<minor>.<patch>.`
    );
  }

  const [, channel, version] = match;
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

  if (parsedVersion.major > 210 || parsedVersion.minor > 999 || parsedVersion.patch > 999) {
    throw new Error('Release version exceeds the Android version-code encoding limits.');
  }

  const track = TRACKS[channel];
  const versionCode =
    parsedVersion.major * 10_000_000 +
    parsedVersion.minor * 10_000 +
    parsedVersion.patch * 10 +
    track.versionCodeSuffix;

  if (versionCode > 2_147_483_647) {
    throw new Error('Release version produces an Android version code above 2147483647.');
  }

  return {
    channel,
    playTrack: track.playTrack,
    version: parsedVersion.version,
    versionCode,
  };
}

if (require.main === module) {
  try {
    const release = resolveAndroidReleaseTag(process.argv[2] ?? '');

    process.stdout.write(
      [
        `channel=${release.channel}`,
        `play_track=${release.playTrack}`,
        `version=${release.version}`,
        `version_code=${release.versionCode}`,
      ].join('\n') + '\n'
    );
  } catch (error) {
    process.stderr.write(`${error.message}\n`);
    process.exitCode = 1;
  }
}

module.exports = { resolveAndroidReleaseTag };
