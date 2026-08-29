# R8 obfuscation spike

## Decision

Use R8 through Expo's `enableMinifyInReleaseBuilds` setting and shrink resources
in release builds. Do not add or invoke the legacy standalone ProGuard tool. R8
is integrated into the Android Gradle Plugin (AGP), consumes ProGuard-compatible
rules, and is the supported optimizer in the current Expo/React Native toolchain.
The current native build uses AGP 8.12.0, Kotlin 2.1.20, Gradle 9.0, and JDK 17;
keep these Expo SDK 55 defaults for the first production release.

References: [Expo BuildProperties](https://docs.expo.dev/versions/latest/sdk/build-properties/)
documents that `enableMinifyInReleaseBuilds` enables R8, and the
[Android optimization guide](https://developer.android.com/topic/performance/app-optimization/enable-app-optimization)
describes R8 as Android's code shrinker, optimizer, and obfuscator.

## Configuration and keep-rule audit

`expo-build-properties` generates `minifyEnabled true` and `shrinkResources
true` for the Android release variant. Debug builds remain unminified so local
development and debugging are unchanged.

No app-specific keep rules are currently required:

- React Native packages their required rules in `react-android`.
- Expo Modules Core packages rules for its reflection-driven records, modules,
  shared objects, services, and views.
- `react-native-health-connect` publishes a consumer rule that keeps
  `dev.matinzd.healthconnect.records.**`, its reflection-selected record types.
- The app uses `expo-sqlite`, not Room, and has no Room entities.
- The app has no Kotlin serialization plugin or `@Serializable` native classes.
- The app's TypeScript dynamic imports are resolved by Metro/Hermes and do not
  require JVM keep rules.

Re-audit this list whenever adding a native library. Prefer that library's
consumer rules; add narrow `extraProguardRules` only for a demonstrated missing
rule. R8's build warnings and `missing_rules.txt` should not be suppressed
globally.

## Size and runtime impact

R8 is deliberately release-only. Therefore the requested debug-build comparison
is exact: 0 bytes and 0% size change, with no R8 runtime effect, because the debug
variant does not run R8.

For a useful release comparison, the same generated project, source, production
JS bundle, debug signing key, and `arm64-v8a` ABI were built twice. The control
overrode both Expo properties to `false`; the candidate used the checked-in
configuration:

| ARM64 release APK          | Bytes      | Difference                 |
| -------------------------- | ---------- | -------------------------- |
| R8 and resource shrink off | 50,450,384 | baseline                   |
| R8 and resource shrink on  | 42,950,440 | -7,499,944 bytes (-14.87%) |

The R8 build completed `minifyReleaseWithR8`, resource optimization, and
`assembleRelease` successfully and produced a 40,453,282-byte `mapping.txt`.
Build-time numbers are intentionally omitted because the first build installed
the NDK/CMake and populated caches, while the control reused them. No runtime
performance claim is made from an APK-size test; the manual device smoke below
is the appropriate compatibility check for this spike.

## Crash reports and mappings

Obfuscated JVM stack frames require the release's
`android/app/build/outputs/mapping/release/mapping.txt`. Preserve that mapping for
every uploaded AAB and never reuse it for another build. For an Android App
Bundle built with AGP 4.1 or later, Play obtains the deobfuscation mapping from
the bundle automatically; APK releases and third-party crash reporters need the
matching mapping uploaded separately. CI should still archive the mapping beside
the signed AAB for local ReTrace and future crash-reporting integrations. Native
symbols are separate. Access to raw mappings should remain restricted because
they undo name obfuscation. See [Play Console's deobfuscation guidance](https://support.google.com/googleplay/android-developer/answer/9848633?hl=en-GB).

## Manual smoke checklist

Install a release APK/AAB-derived APK on Android and verify launch, adding/editing
a diary item, food search, Settings, notification scheduling, and Health Connect
connect/read/disconnect. The board user must perform this device smoke before the
configuration is promoted to production.

## Follow-up

Archive the version-matched R8 mapping in the immutable release artifact and
record the Android device smoke result. Play does not need a separate mapping
upload for the existing AAB/AGP release path. The follow-up issue linked from
FIT-1252 owns that release-readiness work.
