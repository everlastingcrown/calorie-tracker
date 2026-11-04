const fs = require('node:fs');
const path = require('node:path');
const { describe, expect, it } = require('@jest/globals');

const workflow = fs.readFileSync(
  path.join(process.cwd(), '.github/workflows/release-ios.yml'),
  'utf8'
);
const appConfig = require('../../app.json');
const yaml = require('js-yaml');

describe('iOS GitHub Actions release workflow contract', () => {
  it('disables historical tag builds on the maintenance branch and retains protected manual dry-runs', () => {
    const triggers = yaml.load(workflow).on;
    expect(triggers).not.toHaveProperty('push');
    expect(triggers).toHaveProperty('workflow_dispatch');
    expect(workflow).toContain('workflow_dispatch:');
    expect(workflow).toContain('Manual iOS release actions must be dispatched from main.');
    expect(workflow).toContain('git merge-base --is-ancestor');
    expect(workflow).toContain('bypass_archive_cache:');
    expect(workflow).toMatch(/bypass_archive_cache:\n(?:.*\n){0,4}\s+default: false/);
    expect(workflow).toContain('verbose_build_logging:');
    expect(workflow).toMatch(/verbose_build_logging:\n(?:.*\n){0,4}\s+default: true/);
  });

  it('mirrors resolve, verify, dry-build, and build-and-upload responsibilities', () => {
    for (const job of ['resolve:', 'verify:', 'dry-build:', 'build-and-upload:']) {
      expect(workflow).toContain(`  ${job}`);
    }
    for (const check of [
      'npm run lint',
      'npm run format:check',
      'npm run type-check',
      'npm test',
      'npx expo export --platform web',
    ]) {
      expect(workflow).toContain(check);
    }
    expect(workflow).toContain('runs-on: macos-latest');
    expect(workflow).toContain('npx expo prebuild --platform ios --clean');
  });

  it('defaults archive builds to normal logs and allows concise logs for manual runs', () => {
    expect(workflow.match(/scripts\/runXcodebuildQuiet\.sh/g)).toHaveLength(2);
    expect(workflow.match(/scripts\/summarizeXcodebuildFailure\.sh/g)).toHaveLength(2);
    expect(workflow.match(/IOS_VERBOSE_BUILD_LOGGING:/g)).toHaveLength(2);
    expect(workflow).toContain(
      "github.event_name != 'workflow_dispatch' || inputs.verbose_build_logging"
    );
    expect(
      workflow.match(
        /scripts\/runWithInactivityTimeout\.sh \"\$IOS_XCODEBUILD_INACTIVITY_TIMEOUT_SECONDS\"/g
      )
    ).toHaveLength(2);
    expect(workflow).toContain("if: steps.dry-archive.outcome == 'failure'");
    expect(workflow).toContain("if: steps.signed-archive.outcome == 'failure'");
  });

  it('stamps and verifies the resolved version in both archived applications', () => {
    expect(
      workflow.match(
        /manageIosBundleVersion\.sh stamp "ios\/\$IOS_SCHEME\/Info\.plist" "\$RELEASE_VERSION" "\$IOS_BUILD_NUMBER"/g
      )
    ).toHaveLength(2);
    expect(
      workflow.match(
        /manageIosBundleVersion\.sh verify "\$app\/Info\.plist" "\$RELEASE_VERSION" "\$IOS_BUILD_NUMBER"/g
      )
    ).toHaveLength(2);
    expect(workflow.match(/name: Stamp generated iOS version/g)).toHaveLength(2);
    expect(workflow).toContain('ios-dry-archive-v3-');
    expect(workflow).toContain('ios-signed-archive-v3-');
    expect(workflow.match(/'scripts\/manageIosBundleVersion\.sh'/g)).toHaveLength(2);
  });

  it('keeps the release keychain unlocked and fails fast when signing or Xcode stalls', () => {
    expect(workflow).toContain('security set-keychain-settings -lut 21600 "$keychain"');
    expect(workflow).toContain('security unlock-keychain -p "$GITHUB_RUN_ID" "$IOS_KEYCHAIN"');
    expect(workflow).toContain('security find-identity -v -p codesigning "$IOS_KEYCHAIN"');
    expect(workflow).toContain('The release keychain does not contain a usable');
    expect(workflow).toContain('runWithInactivityTimeout.sh 60');
    expect(workflow.match(/IOS_XCODEBUILD_INACTIVITY_TIMEOUT_SECONDS: 600/g)).toHaveLength(2);
  });

  it('invalidates cached npm installs and prepared assets when the vendored seed changes', () => {
    expect(workflow.match(/name: Cache npm install and food seed assets/g)).toHaveLength(4);
    expect(workflow.match(/uses: actions\/cache@v4/g)).toHaveLength(4);
    expect(workflow.match(/npm-ci-v1-node-24-/g)).toHaveLength(4);
    expect(workflow.match(/^\s+node_modules$/gm)).toHaveLength(4);
    expect(workflow.match(/^\s+generated\/food-seed$/gm)).toHaveLength(4);
    expect(workflow.match(/scripts\/sync-food-seed-assets\.ts/g)).toHaveLength(4);
    expect(workflow.match(/'assets\/food-seed\/\*\*'/g)).toHaveLength(4);
    expect(workflow.match(/steps\.cache-npm-ci\.outputs\.cache-hit != 'true'/g)).toHaveLength(4);
    expect(workflow.match(/run: npm ci --include=dev/g)).toHaveLength(4);
  });

  it('keeps PR signing credential-free and release signing protected', () => {
    expect(workflow).toContain('Ad-hoc sign and package dry-run IPA');
    expect(workflow).toContain('codesign --force --sign - "$nested_code"');
    expect(workflow).toContain('codesign --force --sign - "$app"');
    expect(workflow).toContain('codesign --verify --deep --strict --verbose=2');
    expect(workflow).not.toContain('dry-run.p12');
    expect(workflow).not.toContain('DRY_RUN_KEYCHAIN');
    expect(workflow).not.toContain('DRY_RUN_IDENTITY');
    expect(workflow).toContain('environment: app-store-connect');
    for (const secret of [
      'IOS_SIGNING_CERTIFICATE_BASE64',
      'IOS_SIGNING_CERTIFICATE_PASSWORD',
      'IOS_PROVISIONING_PROFILE_BASE64',
      'IOS_TEAM_ID',
      'APP_STORE_CONNECT_API_KEY_ID',
      'APP_STORE_CONNECT_API_ISSUER_ID',
      'APP_STORE_CONNECT_API_KEY_BASE64',
    ]) {
      expect(workflow).toContain(secret);
    }
  });

  it('generates modular headers for AppCheckCore transitive dependencies', () => {
    const buildProperties = appConfig.expo.plugins.find(
      (plugin) => Array.isArray(plugin) && plugin[0] === 'expo-build-properties'
    );

    expect(buildProperties[1].ios.extraPods).toEqual(
      expect.arrayContaining([
        { name: 'GoogleUtilities', modular_headers: true },
        { name: 'RecaptchaInterop', modular_headers: true },
      ])
    );
  });

  it('records and uploads one immutable candidate only for tag releases', () => {
    expect(workflow.match(/xcodebuild -exportArchive/g)).toHaveLength(1);
    expect(workflow).toContain('recordIosCandidateArtifact.js');
    expect(workflow).toContain('xcrun altool --validate-app');
    expect(workflow).toContain('xcrun altool --upload-app');
    expect(workflow).toContain("if: needs.resolve.outputs.dry_run == 'false'");
    expect(workflow).toContain('softprops/action-gh-release@v2');
  });

  it('uploads downloadable candidates and Xcode archives for dry and signed builds', () => {
    const dryBuild = workflow.slice(
      workflow.indexOf('  dry-build:'),
      workflow.indexOf('  build-and-upload:')
    );
    const signedBuild = workflow.slice(workflow.indexOf('  build-and-upload:'));

    expect(dryBuild).toContain('name: Upload dry-run candidate');
    expect(dryBuild).toContain('name: ios-dry-candidate-${{ needs.resolve.outputs.version }}');
    expect(dryBuild).toContain('name: Upload dry-run Xcode archive');
    expect(dryBuild).toContain('name: ios-dry-xcarchive-${{ needs.resolve.outputs.version }}');
    expect(signedBuild).toContain('name: Upload signed candidate');
    expect(signedBuild).toContain('name: Upload signed Xcode archive');
    expect(signedBuild).toContain('name: ios-xcarchive-${{ needs.resolve.outputs.version }}');
    expect(
      workflow.match(
        /ditto -c -k --keepParent "\$RUNNER_TEMP\/CalorieTracker\.xcarchive" "\$archive_artifact"/g
      )
    ).toHaveLength(2);
    expect(workflow.match(/uses: actions\/upload-artifact@v4/g)).toHaveLength(5);
  });

  it('reuses a verified signed archive when only post-archive release logic changes', () => {
    const signedBuild = workflow.slice(workflow.indexOf('  build-and-upload:'));

    expect(signedBuild).toContain('uses: actions/cache/restore@v4');
    expect(signedBuild).toContain('uses: actions/cache/save@v4');
    expect(signedBuild).toContain('id: restore-ios-archive');
    expect(signedBuild).toContain(
      "name: Install build dependencies\n        if: steps.cache-npm-ci.outputs.cache-hit != 'true'"
    );
    expect(signedBuild).toMatch(
      /name: Cache npm install and food seed assets\n        id: cache-npm-ci\n        uses: actions\/cache@v4/
    );
    for (const step of ['Prebuild iOS project', 'Archive signed application']) {
      expect(signedBuild).toMatch(
        new RegExp(
          `name: ${step}\\n(?:        id: [^\\n]+\\n)?        if: inputs\\.bypass_archive_cache == true \\|\\| steps\\.restore-ios-archive\\.outputs\\.cache-hit != 'true'`
        )
      );
    }
    expect(signedBuild).toContain('steps.restore-ios-archive.outputs.cache-primary-key');
    expect(signedBuild).toContain('codesign --verify --deep --strict --verbose=2 "$app"');
    expect(signedBuild).not.toMatch(/ios-signed-archive[^\n]*github\.sha/);
    expect(signedBuild).not.toContain("'.github/**'");

    const saveArchive = signedBuild.indexOf('uses: actions/cache/save@v4');
    const exportArchive = signedBuild.indexOf('name: Export signed IPA');
    expect(saveArchive).toBeGreaterThan(-1);
    expect(saveArchive).toBeLessThan(exportArchive);
  });

  it('caches the dry-run archive before ad-hoc signing and supports cache bypass', () => {
    const dryBuild = workflow.slice(
      workflow.indexOf('  dry-build:'),
      workflow.indexOf('  build-and-upload:')
    );

    expect(dryBuild).toContain('id: restore-ios-dry-archive');
    expect(dryBuild).toContain('ios-dry-archive-v3-');
    expect(dryBuild).toContain('uses: actions/cache/restore@v4');
    expect(dryBuild).toContain('uses: actions/cache/save@v4');
    expect(dryBuild).toContain('steps.restore-ios-dry-archive.outputs.cache-primary-key');
    expect(dryBuild).toContain('if: inputs.bypass_archive_cache != true');
    expect(dryBuild).toContain(
      "if: inputs.bypass_archive_cache != true && steps.restore-ios-dry-archive.outputs.cache-hit != 'true'"
    );
    expect(dryBuild).toContain(
      "name: Install dry-build dependencies\n        if: steps.cache-npm-ci.outputs.cache-hit != 'true'"
    );
    expect(dryBuild).toMatch(
      /name: Cache npm install and food seed assets\n        id: cache-npm-ci\n        uses: actions\/cache@v4/
    );

    const saveArchive = dryBuild.indexOf('uses: actions/cache/save@v4');
    const adHocSign = dryBuild.indexOf('name: Ad-hoc sign and package dry-run IPA');
    expect(saveArchive).toBeGreaterThan(-1);
    expect(saveArchive).toBeLessThan(adHocSign);
  });

  it('uses the shared release policy for notes and metadata', () => {
    expect(workflow).toContain('prepareIosRelease.js');
    expect(workflow).toContain('resolveIosReleaseTag.js');
    expect(workflow).toContain('ios-candidate.json');
  });
});
