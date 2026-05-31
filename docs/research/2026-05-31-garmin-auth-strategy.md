# Garmin Auth Strategy Research

**Date**: 2026-05-31
**Status**: Research complete, awaiting implementation decision

## Summary

The current `GarminHealthService.ts` uses the **official Garmin Health API** (`apis.garmin.com`), which requires a `clientId` obtained through Garmin's [Connect Developer Program](https://developer.garmin.com/gc-developer-program/). This program is **enterprise-only** — individual developers and personal apps are rejected. Garmin provides **no public API** for individuals to access their own data.

The only viable path is to use Garmin Connect's **internal/unofficial API** (`connect.garmin.com/gc-api/*`), which is what the Garmin Connect web and mobile apps themselves use. A robust community ecosystem exists around this.

## The March 2026 Breakage

In March 2026, Garmin deployed aggressive Cloudflare protections that broke **every community library**:

- Cloudflare TLS fingerprinting now blocks all non-browser HTTP clients (Node.js `fetch`, Python `requests`, `curl`) from their SSO and API endpoints
- A simple `User-Agent` header override works for some users but not reliably (Cloudflare can escalate to full TLS fingerprint checks)
- `cf_clearance` cookies are IP-bound — changing IPs invalidates sessions

## Community Projects Researched

### 1. garth (DEPRECATED) — `matin/garth`

- **Status**: Officially deprecated March 27, 2026
- **Architecture**: Python library using Garmin mobile SSO to obtain OAuth1/OAuth2 tokens, then calling Garmin Connect REST endpoints
- **Scale**: 350k+ monthly PyPI downloads, 814 stars, translated to multiple languages
- **Why it broke**: Garmin changed SSO flow + added Cloudflare TLS fingerprinting
- **Relevance**: The token exchange pattern (CAS ticket → OAuth1 → OAuth2) is still useful for understanding Garmin's auth internals

### 2. garmin-connect-mcp — `etweisberg/garmin-connect-mcp` ← **Key Reference**

- **Status**: Active, maintained (31 stars, 2026)
- **Language**: TypeScript (Node.js)
- **Auth approach**: Playwright headless Chromium browser
  - Manual login in Playwright browser to capture cookies + CSRF token
  - Session saved to `~/.garmin-connect-mcp/session.json`
  - All subsequent API calls routed through `page.evaluate(fetch(...))` — inherits real Chrome TLS fingerprint
- **API endpoints**: 27 tools covering activities, daily health, sleep, HRV, body battery, weight, FIT files
- **Token lifetime**: Session cookies expire after a few hours; re-login needed
- **License**: AGPL-3.0

### 3. garmin-givemydata — `nrvim/garmin-givemydata` ← **Key Reference**

- **Status**: Active, maintained (109 stars, May 2026)
- **Language**: Python
- **Auth approach**: SeleniumBase UC mode (undetected Chrome)
  - Headless Chrome browser with Cloudflare bypass
  - Session persists ~1 year when on stable IP
  - Prompts for credentials, launches browser for SSO login
  - SSO/MFA flow fully automated (including OTP)
- **Data**: 48 tables in SQLite, FIT file downloads, 45 MCP tools
- **Token lifetime**: Browser profile persists ~1 year; access token ~18h with auto-refresh
- **Endpoints documented**: Full catalog in `endpoints.py` (see appendix below)
- **License**: AGPL-3.0

### 4. garmin-health-data — `diegoscarabelli/garmin-health-data` ← **Key Reference**

- **Status**: Active, maintained (61 stars, 2026)
- **Language**: Python
- **Auth approach**: `curl_cffi` for TLS fingerprint impersonation (no browser needed)
  - Five SSO fallback strategies tried in order
  - 30-45s randomized delay before credential POST to avoid Cloudflare WAF rate limit
  - DI OAuth2 Bearer tokens; no garth/Playwright/Selenium dependency
- **Data**: 38 tables in SQLite, FIT/TCX activity files
- **Token lifetime**: Access ~18h, refresh ~30 days (auto-refreshes transparently)
- **Strategy**: TLS browser fingerprint impersonation at the `curl`/TLS layer, not the HTTP layer
- **License**: Apache-2.0

### 5. eufy-sync — `sturimcode/eufy-sync`

- **Status**: Active (3 stars, 2026)
- **Language**: Python
- **Auth approach**: Playwright for initial browser login → capture OAuth2 tokens → auto-refresh
- **Garmin interaction**: Uploads body composition as FIT files to Garmin Connect upload endpoint
- **Token lifetime**: OAuth2 tokens refresh automatically for ~1 year
- **Relevance**: Demonstrates the "login once via browser, then use tokens" pattern for Garmin

### 6. GarminDB — `tcgoetz/GarminDB`

- **Status**: Active (3.1k stars, May 2026), but affected by auth breakage
- Uses `garth` under the hood; author applied User-Agent workaround but reports it may have stopped working (per garth discussion #222)
- **Relevance**: Legacy reference — the SQLite schema design is well-established but auth is broken

## Garmin Connect Internal API Endpoints

The following are the key endpoints discovered by the community. These are what the Garmin Connect web app itself calls.

**Base URL**: `https://connect.garmin.com`

### Calories / Daily Summary (what this app needs)

```
# Daily summary with calorie data
GET /gc-api/usersummary-service/usersummary/daily/{displayName}?calendarDate={date}

# Calorie breakdown (via GraphQL)
POST /gc-api
query {
  calorieSummaryDailyStats(startDate: "...", endDate: "...") {
    calendarDate totalKilocalories activeKilocalories bmrKilocalories
    consumedKilocalories remainingKilocalories
  }
}
```

### Activities (what this app needs)

```
# Activity list
GET /gc-api/activitylist-service/activities/search/activities?limit=100&start={offset}&startDate={date}&endDate={date}

# Activity detail (includes calorie data)
GET /gc-api/activity-service/activity/{activityId}
```

### Auth Flow

The SSO login flow (used by all working tools) is:

1. Navigate to `https://sso.garmin.com/sso/signin?...` in a real browser (or headless with proper TLS fingerprint)
2. Submit credentials + handle MFA (OTP)
3. Extract CAS service ticket from redirect URL (`?ticket=ST-...`)
4. Exchange CAS ticket for OAuth1 token
5. Exchange OAuth1 token for OAuth2 (DI) token
6. Use OAuth2 Bearer token for all API calls

## Android Feasibility Analysis

### Direct On-Device: NOT FEASIBLE

- Android's HTTP stack (OkHttp/Cronet) cannot produce the TLS fingerprints needed to bypass Cloudflare
- `curl_cffi` is a Python library requiring a patched `curl` — impossible to use directly from React Native
- WebView can render the login page, but the cookies/tokens from WebView have a different fingerprint than the API domain's Cloudflare requirements
- Android Play Store policy may flag apps that impersonate browser fingerprints

### Companion Service: FEASIBLE ★ RECOMMENDED

A small Python or Node.js service runs on a user's computer (or Raspberry Pi, home server) that:

1. Handles the browser-based Garmin login (one-time, via Playwright or SeleniumBase)
2. Maintains OAuth2 token lifecycle (auto-refresh every ~18h)
3. Exposes a simple REST API consumed by the Android app
4. The Android app stores a "Garmin bridge URL" instead of a `clientId`

```
┌─────────────────┐     HTTP      ┌──────────────────────┐     Browser TLS    ┌──────────────┐
│  Calorie Tracker │  ◄────────►  │  Garmin Bridge        │  ◄──────────────►  │  Garmin      │
│  (Android App)   │    (LAN)     │  (Python/Node.js)     │   (TLS fingerprint)│  Connect     │
│                  │              │  Playwright/Selenium  │                    │  API         │
└─────────────────┘              └──────────────────────┘                    └──────────────┘
```

**Bridge could be**:

- A standalone CLI tool the user installs on their computer
- A pre-built Docker container
- A Python script using `garmin-health-data`'s `curl_cffi` approach (lighter weight than browser)
- A Node.js script using Playwright (more robust, handles MFA natively)

### Token Import: PARTIALLY FEASIBLE

User generates tokens externally and pastes them into the app. However:

- DI OAuth2 access tokens expire in ~18 hours
- Refresh tokens last ~30 days but require the same TLS fingerprint for refresh calls
- This means the refresh must also be proxied through the bridge service
- Pure "paste once and forget" doesn't work

## Recommended Path Forward

### Phase 1: Build `GarminBridgeService` (replaces `GarminHealthService`)

The current `GarminHealthService.ts` calls the official Garmin Health API (`apis.garmin.com/wellness-api/rest/*`). This should be replaced with a new service that:

1. **Calls Garmin Connect's internal API** (`connect.garmin.com/gc-api/*`) — the endpoints documented above
2. **Accepts tokens from an external bridge** — no direct browser auth on Android
3. **Uses the same data interfaces** (`HealthReading`, `BurnEntry`) already defined

```typescript
// Proposed: GarminConnectService (replaces GarminHealthService)
class GarminConnectService {
  constructor(config: {
    bridgeUrl?: string; // URL of the bridge service (e.g. "http://192.168.1.100:8765")
    accessToken?: string; // DI OAuth2 access token (from bridge)
    refreshToken?: string; // DI OAuth2 refresh token
  });

  // Uses the same interface as current service:
  async getCaloriesBurned(date: string): Promise<HealthReading[]>;
  async getActivityBurnEntries(date: string): Promise<BurnEntry[]>;
}
```

The bridge service would expose:

```
GET  /api/health/token          → { accessToken, refreshToken, expiresAt }
POST /api/health/refresh        → { accessToken, refreshToken, expiresAt }
GET  /api/health/calories?date= → { totalCalories, activeCalories }
GET  /api/health/activities?date= → Activity[]
```

### Phase 2: Provide Bridge Tools for Users

Ship a companion tool (Python script or Docker image) in the repo's `tools/` directory that users can run to set up the bridge. Options:

**Option A: `curl_cffi`-based (lightest weight)** — based on `garmin-health-data`

- No browser installation needed
- Just `pip install curl_cffi` + the script
- Handles SSO + MFA
- License compatible (Apache-2.0)

**Option B: Playwright-based (most robust)** — based on `garmin-connect-mcp` / `eufy-sync`

- Requires Node.js + Chromium
- Better at handling MFA and edge cases
- License: AGPL-3.0 (can be tricky for commercial use)

### Phase 3: Auto-Discovery

The Android app could use MDNS/SSDP to auto-discover the bridge on the local network, so users don't need to enter an IP address.

## Token Lifecycle Summary

| Token Type                     | Lifetime      | Refresh Mechanism       | Notes                                              |
| ------------------------------ | ------------- | ----------------------- | -------------------------------------------------- |
| DI OAuth2 Access Token         | ~18 hours     | Refresh token           | Must be refreshed via same TLS fingerprint context |
| DI OAuth2 Refresh Token        | ~30 days      | Rotates on each refresh | If refreshed regularly, can last indefinitely      |
| Browser Session Cookie         | Hours to days | Re-login needed         | `cf_clearance` is IP-bound                         |
| Browser Profile (SeleniumBase) | ~1 year       | Auto-renews on use      | Only works on stable IP                            |

## Security Considerations

- Garmin credentials should **never** be stored in the Android app
- The bridge service stores credentials locally (keychain on macOS, `600` permissions on Linux)
- All bridge-to-app communication should be local-network only (0.0.0.0:port is acceptable but not ideal)
- Consider adding a simple auth token for bridge-to-app communication
- This approach does use Garmin's unofficial API, which may violate their ToS

## Appendix A: Key Garmin Connect API Endpoints (from garmin-givemydata)

```
# Daily health
GET /gc-api/usersummary-service/usersummary/daily/{displayName}?calendarDate={date}
GET /gc-api/wellness-service/wellness/dailyHeartRate/{displayName}?date={date}
GET /gc-api/wellness-service/wellness/dailySleepData/{displayName}?date={date}
GET /gc-api/wellness-service/wellness/dailyStress/{date}
GET /gc-api/wellness-service/wellness/dailySpo2/{date}
GET /gc-api/usersummary-service/stats/steps/daily/{date}/{date}

# Activity detail
GET /gc-api/activitylist-service/activities/search/activities?limit=100&start=0&startDate={date}&endDate={date}
GET /gc-api/activity-service/activity/{activityId}
GET /gc-api/activity-service/activity/{activityId}/splits
GET /gc-api/activity-service/activity/{activityId}/hrTimeInZones

# Weight / Body composition
GET /gc-api/weight-service/weight/dateRange?startDate={start}&endDate={end}
GET /gc-api/weight-service/weight/latest?date={date}

# Auth
SSO login: https://sso.garmin.com/sso/signin?...
CAS ticket exchange → OAuth1 → OAuth2 DI token
```

## Appendix B: curl_cffi Approach (from garmin-health-data)

`curl_cffi` impersonates browser TLS fingerprints at the `libcurl` level, bypassing Cloudflare without a full browser. This is the lightest-weight approach for a bridge service:

```python
from curl_cffi import requests as curl_requests

session = curl_requests.Session(impersonate="chrome124")
# Now all requests through this session use Chrome's TLS fingerprint
```

The `garmin-health-data` project uses this with a 30-45s delay before credential submission as a WAF countermeasure.

## References

- Garth deprecation discussion: https://github.com/matin/garth/discussions/222
- garmin-connect-mcp: https://github.com/etweisberg/garmin-connect-mcp
- garmin-givemydata: https://github.com/nrvim/garmin-givemydata
- garmin-health-data: https://github.com/diegoscarabelli/garmin-health-data
- eufy-sync: https://github.com/sturimcode/eufy-sync
- GarminDB: https://github.com/tcgoetz/GarminDB
- Garmin Connect Developer Program: https://developer.garmin.com/gc-developer-program/
- Garmin EU data practices forum thread: https://forums.garmin.com/apps-software/mobile-apps-web/f/garmin-connect-web/433892/tls-fingerprinting-blocks-third-party-clients
