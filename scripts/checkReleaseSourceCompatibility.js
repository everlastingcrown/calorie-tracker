const fs = require('node:fs');
const path = require('node:path');

function checkCompatibility(platform, root = process.cwd()) {
  const required =
    platform === 'android'
      ? ['scripts/withAndroidReleaseSigning.js']
      : [
          'scripts/manageIosBundleVersion.sh',
          'scripts/verifyIosICloudExclusion.sh',
          'scripts/runWithInactivityTimeout.sh',
          'scripts/runXcodebuildQuiet.sh',
          'scripts/summarizeXcodebuildFailure.sh',
        ];
  for (const file of ['package.json', 'package-lock.json', 'app.json', ...required]) {
    if (!fs.existsSync(path.join(root, file)))
      throw new Error(
        `Selected source lacks ${file}. Cherry-pick the required build integration onto the maintenance branch and create a new patch; main app files are never overlaid.`
      );
  }
  const manifest = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'));
  const dependencies = { ...manifest.dependencies, ...manifest.devDependencies };
  for (const dependency of [
    'semver',
    'conventional-commits-parser',
    ...(platform === 'android' ? ['googleapis'] : []),
  ]) {
    if (!dependencies[dependency])
      throw new Error(
        `Selected source lacks release helper dependency ${dependency}. Cherry-pick the required build integration onto the maintenance branch.`
      );
  }
  if (platform === 'android') {
    const config = JSON.parse(fs.readFileSync(path.join(root, 'app.json'), 'utf8'));
    if (!JSON.stringify(config.expo?.plugins).includes('withAndroidReleaseSigning'))
      throw new Error(
        'Selected source must configure withAndroidReleaseSigning; cherry-pick the build integration.'
      );
  }
}
if (require.main === module) checkCompatibility(process.argv[2]);
module.exports = { checkCompatibility };
