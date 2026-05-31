# Garmin Auth Implementation Plan

**Goal:** Replace the current official Garmin OAuth integration with a working Garmin Connect sync path that preserves the app's low-friction calorie tracking UX while acknowledging Garmin's unofficial auth constraints.

**Source research:** `docs/research/2026-05-31-garmin-auth-strategy.md`

**Decision:** Do not continue investing in `apis.garmin.com` official OAuth for normal users. Garmin's developer program is enterprise-only, and current community evidence says Android-only auth against Garmin Connect is not reliable after the March 2026 Cloudflare changes. Build the app around a small local bridge contract, but keep the bridge optional and make the lowest-friction paths explicit.

**Low-friction priority order:**

1. **Native health aggregation first:** Prefer Health Connect / HealthKit ingestion wherever Garmin data is already available there. This avoids Garmin auth entirely and fits the existing app architecture.
2. **Bridge on demand:** Let users run a local bridge on a desktop, Raspberry Pi, NAS, or homelab. The app only needs a URL and bridge pairing token.
3. **Token import for diagnostics only:** Allow temporary imported tokens for development/support, but do not present this as a durable consumer flow because access tokens expire in about 18 hours and refresh still requires a compatible TLS/browser context.
4. **Android-only Garmin auth as a gated spike:** Test it before rejecting forever, but do not make the product plan depend on it.

---

## File Map

| Action | Path                                                        | Responsibility                                                      |
| ------ | ----------------------------------------------------------- | ------------------------------------------------------------------- |
| Modify | `src/services/health/GarminHealthService.ts`                | Replace official Garmin API assumptions with bridge-backed sync     |
| Modify | `src/services/health/__tests__/GarminHealthService.test.ts` | Cover bridge config, calorie mapping, activity mapping, auth errors |
| Modify | `app/(tabs)/settings.tsx`                                   | Replace OAuth button flow with bridge URL/pairing UX                |
| Modify | `e2e/garmin-sync.spec.ts`                                   | Cover visible bridge setup flow                                     |
| Create | `tools/garmin-bridge/`                                      | Optional companion bridge implementation and docs                   |
| Create | `tools/garmin-bridge/README.md`                             | End-user setup for Docker, desktop CLI, and homelab/Tailscale       |
| Create | `docs/research/<date>-garmin-android-auth-spike.md`         | Evidence from any Android-only auth spike                           |

---

## Target Architecture

```text
Calorie Tracker app
  Stores only:
    - bridge URL
    - bridge pairing token/API key
    - last sync status
  Calls:
    - GET /health
    - GET /api/garmin/calories?date=YYYY-MM-DD
    - GET /api/garmin/activities?date=YYYY-MM-DD

Garmin bridge
  Stores locally:
    - Garmin browser/session/token state
    - bridge pairing token/API key
  Performs:
    - Garmin login bootstrap
    - access token refresh
    - Garmin Connect internal API calls
```

The app must not store Garmin credentials. The app should not store Garmin refresh tokens unless a later spike proves refresh can happen reliably on-device.

---

## Bridge API Contract

Use a deliberately small contract so different bridge implementations can exist.

```http
GET /health
Authorization: Bearer <bridgeToken>

200 {
  "ok": true,
  "provider": "garmin",
  "authenticated": true,
  "displayName": "optional-garmin-display-name",
  "version": "0.1.0"
}
```

```http
GET /api/garmin/calories?date=2026-05-31
Authorization: Bearer <bridgeToken>

200 {
  "date": "2026-05-31",
  "totalKilocalories": 2380,
  "activeKilocalories": 610,
  "bmrKilocalories": 1770
}
```

```http
GET /api/garmin/activities?date=2026-05-31
Authorization: Bearer <bridgeToken>

200 {
  "activities": [
    {
      "id": "123456789",
      "name": "Morning run",
      "date": "2026-05-31",
      "durationSeconds": 1800,
      "activeKilocalories": 320
    }
  ]
}
```

Bridge errors should be simple and app-actionable:

```json
{
  "error": "garmin_auth_required",
  "message": "Open the bridge setup page and sign in to Garmin again."
}
```

Recommended error codes:

- `bridge_unauthorized`
- `garmin_auth_required`
- `garmin_rate_limited`
- `garmin_unavailable`
- `date_not_available`

---

## Task 1: Confirm the Product Path

- [ ] **Step 1: Verify Health Connect as the lowest-friction path**
  - Confirm whether Garmin Connect on Android can write calorie/activity data to Health Connect directly.
  - If not, document whether a common third-party sync tool can bridge Garmin to Health Connect with less user burden than a custom Garmin bridge.
  - Update Settings copy so Garmin users are steered to native health sync first when it works.

- [ ] **Step 2: Run a short Android auth spike**
  - Test Garmin login in Android Custom Tabs and WebView.
  - Determine whether app-side fetches to `connect.garmin.com/gc-api/*` succeed after browser login.
  - Determine whether refresh can happen after app restart and after network/IP change.
  - Record evidence in `docs/research/<date>-garmin-android-auth-spike.md`.

- [ ] **Step 3: Keep or remove official OAuth**
  - If no enterprise client ID is available, remove user-facing official OAuth setup.
  - Preserve only test fixtures or types that are still useful for mapping Garmin responses.

---

## Task 2: Replace App-Side Garmin OAuth With Bridge Config

- [ ] **Step 1: Rename or refactor `GarminHealthService`**
  - Replace `GarminOAuthConfig` with bridge configuration:

```typescript
export interface GarminBridgeConfig {
  bridgeUrl?: string;
  bridgeToken?: string;
}
```

- Store the bridge config in `expo-secure-store`.
- Keep sync status storage separate from bridge config.
- Remove `clientId`, OAuth endpoints, scopes, authorization endpoint helpers, and token exchange helpers from app code.

- [ ] **Step 2: Implement bridge-backed reads**
  - `getCaloriesBurned(date)` calls `/api/garmin/calories`.
  - `getActivityBurnEntries(date)` calls `/api/garmin/activities`.
  - Reuse existing `HealthReading` and `BurnEntry` mapping behavior.
  - Preserve stable Garmin activity IDs with a `garmin-activity-` prefix.

- [ ] **Step 3: Add service tests**
  - Saves, reads, and clears bridge config.
  - Sends `Authorization: Bearer <bridgeToken>` when configured.
  - Maps total calorie responses to `total_calories`.
  - Falls back to `active_calories` when total calories are absent.
  - Maps bridge activities to `BurnEntry`.
  - Converts bridge auth errors into clear app errors.

---

## Task 3: Update Settings UX

- [ ] **Step 1: Replace Connect Garmin OAuth button**
  - Show fields for bridge URL and pairing token/API key.
  - Add a `Test connection` action that calls `/health`.
  - Add `Sync Garmin calories` once the bridge test succeeds.
  - Keep `Disconnect Garmin` to clear bridge config and status.

- [ ] **Step 2: Make low-friction guidance concise**
  - Settings should avoid long technical explanations.
  - Link or point to bridge setup docs for advanced setup.
  - Recommended wording: "Use Health Connect if Garmin data is already available there. Otherwise connect a local Garmin bridge."

- [ ] **Step 3: Update E2E coverage**
  - Existing `e2e/garmin-sync.spec.ts` should assert the bridge setup controls are visible.
  - Add a mocked successful connection path if the current test harness supports network mocking for the settings screen.

---

## Task 4: Build the Optional Garmin Bridge

Default to the lowest-maintenance, lowest-license-risk implementation.

- [ ] **Step 1: Start with a Python bridge using `curl_cffi`**
  - Create `tools/garmin-bridge/`.
  - Prefer Apache-2.0-compatible implementation patterns from `garmin-health-data`.
  - Avoid copying AGPL code from Playwright/Selenium projects into the repo.
  - Provide a small HTTP server with the bridge API contract above.

- [ ] **Step 2: Provide low-friction run modes**
  - `docker run` / `docker compose` for homelab, NAS, Raspberry Pi, and Tailscale users.
  - Local desktop command for people who only need to sync while their computer is on.
  - Persistent data directory for session/token state.
  - Generated bridge API key printed once during setup.

- [ ] **Step 3: Add bridge tests**
  - Unit-test Garmin response mapping without real Garmin calls.
  - Unit-test token/session state rotation using fixture data.
  - Contract-test `/health`, `/api/garmin/calories`, and `/api/garmin/activities`.
  - Do not require real Garmin credentials in CI.

- [ ] **Step 4: Document deployment choices**
  - Desktop one-command setup: lowest infrastructure burden.
  - Docker Compose: best for homelab and Tailscale.
  - Android-only: unavailable unless the spike proves otherwise.
  - Token paste: diagnostic/developer use only.

---

## Task 5: Security and Network Defaults

- [ ] Bind to `127.0.0.1` by default for desktop mode.
- [ ] Require an explicit flag or config to bind to LAN/Tailscale interfaces.
- [ ] Require a bridge API key for every app request.
- [ ] Store bridge session files with user-only permissions where the OS supports it.
- [ ] Never log Garmin passwords, session cookies, OAuth tokens, or bridge API keys.
- [ ] Add docs warning that Garmin Connect internal APIs are unofficial and may break.

---

## Task 6: Validation Before Merge

- [ ] Run unit tests for changed app files:

```sh
npm test -- --runTestsByPath src/services/health/__tests__/GarminHealthService.test.ts
```

- [ ] Run Settings E2E if the settings screen changes:

```sh
npm run test:e2e -- e2e/garmin-sync.spec.ts
```

- [ ] Run the required type check:

```sh
npm run type-check
```

- [ ] If bridge tooling is added, run its local unit/contract test command and document it in `tools/garmin-bridge/README.md`.

---

## Open Decisions

- Should the bridge be part of this repo, or should it live as a separate companion project to reduce app repo complexity?
- Should app Settings support multiple bridge profiles, or only one Garmin bridge URL?
- Should the first bridge implementation support browser fallback, or should browser automation stay out of scope until `curl_cffi` proves insufficient?
- Should we include mDNS discovery, or keep manual URL entry for the first version?

Recommended defaults: keep the bridge in `tools/garmin-bridge/` for now, support one bridge URL, defer browser automation, and defer mDNS until manual URL entry is proven too painful.
