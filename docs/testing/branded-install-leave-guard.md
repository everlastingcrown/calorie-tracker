# Branded install leave guard

The guard remains required until FIT-1729 verifies transaction isolation. It uses
React Navigation's `usePreventRemove` for removal actions and tab ancestor
`tabPress` listeners for switches that preserve the screen. Confirming cancellation
waits for the existing service's rollback, temporary-file cleanup, and mutation
lock release before dispatching the original destination action.

The issue's outcome and acceptance bullets disagree about keeping an install
running after leaving. This implementation follows the outcome: **Stay** keeps the
install running; **Cancel install and leave** cancels and waits for cleanup. There
is no option to continue an install on another screen.

Automatic and manual installs publish the same transient service state. Data
Sources displays automatic progress and uses the same Cancel function for the
button and confirmation. This device-only state is never persisted or backed up.

## Platform limits

AppState reports backgrounding after it happens; it cannot prevent Home, app
switching, or opening an external app. Backgrounding cancels immediately, as do
unpreventable blur/unmount events. Browser close/reload uses the browser's standard
before-unload confirmation. A force-killed process cannot display a prompt or wait
for asynchronous cleanup. These limits must not be mistaken for verified OS-level
navigation interception.

## Device acceptance checklist

Board verification on both Android and iOS is still required. Use a large US
release and an isolated test profile. Do not use production diary data to test the
known shared-transaction hazard.

1. Start a manual branded download. Press the screen Back button and then hardware
   Back (Android) or swipe Back (iOS). Expect **Are you sure?**, with text explaining
   cancellation. Choose **Stay**; progress continues and the screen remains open.
2. Try again and choose **Cancel install and leave**. The destination opens only
   after cancellation finishes. Return to Data Sources: no active install, no new
   installed version, and no staged foods left behind. Repeat during row ingestion,
   not just downloading, to verify transaction rollback with a database inspection.
3. Repeat with a verified automatic branded update while Data Sources is open.
   Check progress, the in-app Cancel button, Stay, and Cancel install and leave.
4. If tabs are exposed by the navigation container, switch tabs during installation.
   Confirm the same prompt and cleanup-before-navigation behavior.
5. Background during download and row ingestion, then return. Expect cancellation
   and clean state; OS backgrounding cannot be held by the confirmation.
6. With no install active, navigate back and switch tabs. Expect no confirmation.
7. Repeat one navigation cancellation in dark theme. Native alerts use the system
   theme; progress and Cancel controls retain the app's theme.

`.maestro/flows/branded-install-leave-guard.yaml` automates the Android back/Stay/
Cancel flow on a profile with no US dataset installed. Jest verifies original
navigation action replay after cleanup, tab interception, background/blur fallback,
and service cancellation at each install stage. Playwright covers Stay and leave,
clean re-entry, and a successful retry in dark theme. Mock repository tests do not
replace physical-device SQLite rollback verification.
