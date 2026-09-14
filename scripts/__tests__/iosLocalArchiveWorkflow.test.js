const fs = require('node:fs');
const path = require('node:path');
const { describe, expect, it } = require('@jest/globals');

const script = fs.readFileSync(
  path.join(process.cwd(), 'scripts/ios-release/build-local-archive.sh'),
  'utf8'
);

describe('local iOS archive workflow', () => {
  it('stamps the generated plist and verifies every archive before returning or exporting', () => {
    expect(script).toContain(
      'manageIosBundleVersion.sh stamp ios/CalorieTracker/Info.plist "$version" "$build_number"'
    );
    expect(script.match(/verify_archive_version/g)).toHaveLength(3);

    const unsignedVerification = script.indexOf(
      'verify_archive_version',
      script.indexOf('if [ "$mode" = unsigned ]')
    );
    const unsignedResult = script.indexOf('echo "Unsigned archive:');
    expect(unsignedVerification).toBeLessThan(unsignedResult);

    const signedVerification = script.lastIndexOf('verify_archive_version');
    const exportArchive = script.indexOf('xcodebuild -exportArchive');
    expect(signedVerification).toBeLessThan(exportArchive);
  });
});
