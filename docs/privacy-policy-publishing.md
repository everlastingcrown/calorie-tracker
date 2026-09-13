# Privacy policy publishing

The source of truth is [`docs/privacy-policy.html`](privacy-policy.html). It is a
static, non-editable HTML page; do not replace it with a PDF or an authenticated
document. The expected stable Play Console, App Store Connect, and in-app URL is:

`https://everlastingcrown.github.io/calorie-tracker/privacy/`

## Board setup for GitHub Pages

The repository owner is responsible for the one-time setup and for confirming the
public URL before any store submission:

1. In the repository, open **Settings → Pages**.
2. Under **Build and deployment**, set **Source** to **GitHub Actions**.
3. Open **Settings → Actions → General → Workflow permissions** and allow GitHub
   Actions to create and approve Pages deployments if the organization policy
   requires it.
4. In **Settings → Environments → github-pages**, retain the Pages deployment
   branch rule for `main`. Add required reviewers only if they will not prevent
   timely policy publication.
5. Run **Deploy policy and support pages** once, or merge a policy/support change to `main`, then
   verify both URLs in a signed-out/private browser session and from a different region or network.
   They must load without authentication or geographic restriction.
6. Record the privacy URL in Play Console and App Store Connect, and use the same policy for the
   Health Connect declaration.
7. Record `https://everlastingcrown.github.io/calorie-tracker/support/` as the App Store Connect
   Support URL. It is published from [`docs/support.html`](support.html) and contains the monitored
   public support email for app issues, feedback, and feature requests.

GitHub plan and organization policy determine whether Pages from this private
repository can be exposed publicly. If the Pages settings do not permit a public
site, the repository owner must publish `docs/privacy-policy.html` and `docs/support.html` unchanged
on a public static host with stable HTTPS URLs (for example Cloudflare Pages or a public documentation
repository), update `PRIVACY_POLICY_URL` and `SUPPORT_URL`, and rerun the link tests before submission.
A private release asset is not a valid substitute for a public URL.

## Android release copies

`.github/workflows/create-android-release.yml` reads the policy from the exact
release target commit and attaches it to the GitHub pre-release as
`privacy-policy-android-vX.Y.Z.html`. That asset is immutable release evidence;
the stable Pages URL remains the current user-facing policy. The release tag and
commit also identify the exact source policy even while the repository is private.

## Publication checklist

The repository owner and Product Owner must complete these before publication:

- approve the policy text and ensure it matches the Play Console Data safety, Health apps, and App
  Store Connect App Privacy declarations;
- use `everlasting.crown.developer@gmail.com` as the public privacy/support contact in the policy,
  support page, store consoles, and Health Connect / Health apps declaration;
- verify the dedicated mailbox forwards to or is monitored by an active responder before every
  store submission;
- confirm GitHub Pages can serve this private repository publicly, or select the alternative public
  host described above; and
- verify the live pages after deployment and before each store submission.

The policy was last audited against the implementation for FIT-1368 on September 7, 2026. That review covered on-device storage, Apple Health, Health Connect (including Garmin data
delivered through Health Connect), Google Drive and JSON backups, food-database
downloads, Open Food Facts links, camera barcode scanning, notifications, exports,
retention, deletion, and sharing. Disabled OneDrive code and the unconfigured legacy
direct Garmin client are not described as current product data flows.

The repository evidence remains consistent with the existing Data safety guidance:
Apple Health and Health Connect processing is local unless the user includes imported entries in a
JSON export or Google Drive backup; Google Drive uses its private application-data
folder; and there is no sale, advertising use, or automatic Open Food Facts upload.
The repository owner must still compare these statements with the live store-console answers and the
final release artifact before submission because agents cannot inspect private console state from this
repository.

This is product documentation, not legal advice; the repository owner should obtain
legal review appropriate to the countries where the app is offered.
