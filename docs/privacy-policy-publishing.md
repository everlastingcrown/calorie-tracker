# Privacy policy publishing

The source of truth is [`docs/privacy-policy.html`](privacy-policy.html). It is a
static, non-editable HTML page; do not replace it with a PDF or an authenticated
document. The expected stable Play Console and in-app URL is:

`https://everlastingcrown.github.io/calorie-tracker/privacy/`

## Board setup for GitHub Pages

The repository owner is responsible for the one-time setup and for confirming the
public URL before any Play submission:

1. In the repository, open **Settings → Pages**.
2. Under **Build and deployment**, set **Source** to **GitHub Actions**.
3. Open **Settings → Actions → General → Workflow permissions** and allow GitHub
   Actions to create and approve Pages deployments if the organization policy
   requires it.
4. In **Settings → Environments → github-pages**, retain the Pages deployment
   branch rule for `main`. Add required reviewers only if they will not prevent
   timely policy publication.
5. Run **Deploy privacy policy** once, or merge a policy change to `main`, then
   verify the expected URL in a signed-out/private browser session and from a
   different region or network. It must load without authentication or geographic
   restriction.
6. Record that URL in Play Console's privacy-policy field and use the same policy
   for the Health Connect declaration.

GitHub plan and organization policy determine whether Pages from this private
repository can be exposed publicly. If the Pages settings do not permit a public
site, the repository owner must publish `docs/privacy-policy.html` unchanged on a
public static host with a stable HTTPS URL (for example Cloudflare Pages or a
public documentation repository), update `PRIVACY_POLICY_URL`, and rerun the link
tests before Play submission. A private release asset is not a valid substitute
for the public URL.

## Android release copies

`.github/workflows/create-android-release.yml` reads the policy from the exact
release target commit and attaches it to the GitHub pre-release as
`privacy-policy-android-vX.Y.Z.html`. That asset is immutable release evidence;
the stable Pages URL remains the current user-facing policy. The release tag and
commit also identify the exact source policy even while the repository is private.

## Publication checklist

The repository owner and Product Owner must complete these before publication:

- approve the policy text and ensure it matches the Play Console Data safety and
  Health apps declarations;
- use `everlasting.crown.developer@gmail.com` as the public privacy contact in the
  policy, Play Console, and Health Connect / Health apps declaration;
- verify the dedicated privacy mailbox forwards to or is monitored by an active
  responder before every Play submission;
- confirm GitHub Pages can serve this private repository publicly, or select the
  alternative public host described above; and
- verify the live page after deployment and before each Play submission.

This draft describes the implementation audited for FIT-1105. It is product
documentation, not legal advice; the repository owner should obtain legal review
appropriate to the countries where the app is offered.
