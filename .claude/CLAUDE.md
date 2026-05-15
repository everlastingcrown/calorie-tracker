# CLAUDE.md

Refer to @../AGENTS.md

## CI — Android build path filter

`.github/workflows/build-android-debug.yml` has a `paths:` filter that controls when the debug APK is rebuilt. If you add a new directory or config file that affects the Android build, add it to that list too. See [FIT-88](/FIT/issues/FIT-88) for a known gap (`eas.json`).
