const { Buffer } = require('node:buffer');
const crypto = require('node:crypto');
const fs = require('node:fs');
const { URLSearchParams } = require('node:url');
const { parseCanonicalReleaseTag } = require('./release/releaseCommon');

const semver = require('semver');

const API_BASE = 'https://api.appstoreconnect.apple.com/v1';

function base64url(value) {
  return Buffer.from(value).toString('base64url');
}

function createToken({ issuerId, keyId, privateKey, now = Math.floor(Date.now() / 1000) }) {
  const header = base64url(JSON.stringify({ alg: 'ES256', kid: keyId, typ: 'JWT' }));
  const payload = base64url(
    JSON.stringify({ iss: issuerId, iat: now, exp: now + 15 * 60, aud: 'appstoreconnect-v1' })
  );
  const signature = crypto.sign('sha256', Buffer.from(`${header}.${payload}`), {
    key: privateKey,
    dsaEncoding: 'ieee-p1363',
  });
  return `${header}.${payload}.${signature.toString('base64url')}`;
}

function requiredEnvironment(name, environment = process.env) {
  const value = environment[name];
  if (!value) throw new Error(`${name} is required.`);
  return value;
}

function parseArguments(args) {
  const [action, ...rest] = args;
  const options = { action };
  for (let index = 0; index < rest.length; index += 2) {
    if (!rest[index]?.startsWith('--') || rest[index + 1] === undefined) {
      throw new Error(`Invalid argument ${rest[index] ?? ''}`.trim());
    }
    options[rest[index].slice(2)] = rest[index + 1];
  }
  if (!['check-upload', 'promote-external', 'promote-production'].includes(action)) {
    throw new Error('Action must be promote-external or promote-production.');
  }
  parseCanonicalReleaseTag(`ios-v${options.version ?? ''}`, 'ios');
  return options;
}

function createClient({ token, fetchImpl = fetch }) {
  return async function request(path, { method = 'GET', body } = {}) {
    const response = await fetchImpl(`${API_BASE}${path}`, {
      method,
      headers: {
        Authorization: `Bearer ${token}`,
        ...(body ? { 'Content-Type': 'application/json' } : {}),
      },
      ...(body ? { body: JSON.stringify(body) } : {}),
    });
    const text = await response.text();
    const payload = text ? JSON.parse(text) : null;
    if (!response.ok) {
      const details = payload?.errors
        ?.map((error) => `${error.code ?? response.status}: ${error.detail ?? error.title}`)
        .join('; ');
      throw new Error(`App Store Connect ${method} ${path} failed: ${details ?? response.status}`);
    }
    return payload;
  };
}

async function listAll(request, endpoint) {
  const data = [];
  let next = endpoint;
  while (next) {
    const page = await request(next.startsWith(API_BASE) ? next.slice(API_BASE.length) : next);
    data.push(...page.data);
    next = page.links?.next;
  }
  return data;
}

async function checkEligibility(request, { appId, version, upload = false }) {
  const versions = await listAll(
    request,
    `/apps/${appId}/appStoreVersions?filter%5Bplatform%5D=IOS&limit=200`
  );
  const editable = new Set([
    'PREPARE_FOR_SUBMISSION',
    'DEVELOPER_REJECTED',
    'REJECTED',
    'METADATA_REJECTED',
  ]);
  for (const item of versions) {
    const current = item.attributes.versionString;
    if (semver.valid(current) && semver.gt(current, version))
      throw new Error(
        `iOS ${version} is below existing App Store version ${current}; choose a higher release label.`
      );
    if (current === version && !editable.has(item.attributes.appStoreState))
      throw new Error(
        `App Store version ${version} is not editable; create a higher release version.`
      );
  }
  if (upload) {
    const builds = await listAll(
      request,
      `/builds?filter%5Bapp%5D=${encodeURIComponent(appId)}&limit=200`
    );
    if (
      builds.some(
        (build) =>
          semver.valid(build.attributes.version) && semver.gte(build.attributes.version, version)
      )
    )
      throw new Error(
        `iOS build identity ${version} is consumed or does not advance build history. Promote the existing build or create a higher release version.`
      );
  }
}

async function findBuild(request, { appId, version }) {
  const query = new URLSearchParams({
    'filter[app]': appId,
    'filter[version]': version,
    'fields[builds]': 'version,processingState,expired',
    limit: '2',
  });
  const response = await request(`/builds?${query}`);
  if (response.data.length !== 1) {
    throw new Error(
      `Expected exactly one App Store Connect build ${version}; found ${response.data.length}.`
    );
  }
  const build = response.data[0];
  if (build.attributes.processingState !== 'VALID' || build.attributes.expired) {
    throw new Error(`Build ${version} is not ready (state ${build.attributes.processingState}).`);
  }
  return build.id;
}

async function promoteExternal(request, { buildId, betaGroupId }) {
  const existingGroups = await request(`/builds/${buildId}/relationships/betaGroups`);
  if (!existingGroups.data.some((group) => group.id === betaGroupId)) {
    await request(`/builds/${buildId}/relationships/betaGroups`, {
      method: 'POST',
      body: { data: [{ type: 'betaGroups', id: betaGroupId }] },
    });
  }
  const query = new URLSearchParams({ 'filter[build]': buildId, limit: '1' });
  const submissions = await request(`/betaAppReviewSubmissions?${query}`);
  if (submissions.data.length === 0) {
    await request('/betaAppReviewSubmissions', {
      method: 'POST',
      body: {
        data: {
          type: 'betaAppReviewSubmissions',
          relationships: { build: { data: { type: 'builds', id: buildId } } },
        },
      },
    });
  }
}

async function promoteProduction(request, { appId, buildId, betaGroupId, version }) {
  const betaReview = await request(`/builds/${buildId}/betaAppReviewSubmission`);
  if (betaReview.data?.attributes?.betaReviewState !== 'APPROVED') {
    throw new Error(`Build ${version} has not passed external beta review.`);
  }
  const betaGroups = await request(`/builds/${buildId}/relationships/betaGroups`);
  if (!betaGroups.data.some((group) => group.id === betaGroupId)) {
    throw new Error(`Build ${version} is not assigned to the configured external beta group.`);
  }
  const query = new URLSearchParams({
    'filter[platform]': 'IOS',
    'filter[versionString]': version,
    limit: '2',
  });
  const versions = await request(`/apps/${appId}/appStoreVersions?${query}`);
  if (versions.data.length !== 1) {
    throw new Error(
      `Expected exactly one editable App Store version ${version}; found ${versions.data.length}.`
    );
  }
  if (
    !['PREPARE_FOR_SUBMISSION', 'DEVELOPER_REJECTED', 'REJECTED', 'METADATA_REJECTED'].includes(
      versions.data[0].attributes?.appStoreState
    )
  )
    throw new Error(`App Store version ${version} is not editable.`);
  const appStoreVersionId = versions.data[0].id;
  await request(`/appStoreVersions/${appStoreVersionId}/relationships/build`, {
    method: 'PATCH',
    body: { data: { type: 'builds', id: buildId } },
  });
  const submission = await request('/reviewSubmissions', {
    method: 'POST',
    body: {
      data: {
        type: 'reviewSubmissions',
        relationships: { app: { data: { type: 'apps', id: appId } } },
      },
    },
  });
  await request('/reviewSubmissionItems', {
    method: 'POST',
    body: {
      data: {
        type: 'reviewSubmissionItems',
        relationships: {
          reviewSubmission: {
            data: { type: 'reviewSubmissions', id: submission.data.id },
          },
          appStoreVersion: { data: { type: 'appStoreVersions', id: appStoreVersionId } },
        },
      },
    },
  });
  await request(`/reviewSubmissions/${submission.data.id}`, {
    method: 'PATCH',
    body: {
      data: {
        type: 'reviewSubmissions',
        id: submission.data.id,
        attributes: { submitted: true },
      },
    },
  });
}

async function main() {
  const options = parseArguments(process.argv.slice(2));
  const appId = requiredEnvironment('APP_STORE_CONNECT_APP_ID');
  const privateKey = fs.readFileSync(requiredEnvironment('APP_STORE_CONNECT_API_KEY_PATH'), 'utf8');
  const token = createToken({
    issuerId: requiredEnvironment('APP_STORE_CONNECT_API_ISSUER_ID'),
    keyId: requiredEnvironment('APP_STORE_CONNECT_API_KEY_ID'),
    privateKey,
  });
  const request = createClient({ token });
  await checkEligibility(request, {
    appId,
    version: options.version,
    upload: options.action === 'check-upload',
  });
  if (options.action === 'check-upload') {
    process.stdout.write(`iOS ${options.version} is eligible for upload.\n`);
    return;
  }
  const buildId = await findBuild(request, { appId, version: options.version });
  if (options.action === 'promote-external') {
    await promoteExternal(request, {
      buildId,
      betaGroupId: requiredEnvironment('APP_STORE_CONNECT_EXTERNAL_GROUP_ID'),
    });
    process.stdout.write(`Promoted iOS ${options.version} to external TestFlight review.\n`);
  } else {
    await promoteProduction(request, {
      appId,
      buildId,
      betaGroupId: requiredEnvironment('APP_STORE_CONNECT_EXTERNAL_GROUP_ID'),
      version: options.version,
    });
    process.stdout.write(`Submitted iOS ${options.version} to App Review.\n`);
  }
}

if (require.main === module) {
  main().catch((error) => {
    console.error(`::error::${error.message}`);
    process.exitCode = 1;
  });
}

module.exports = {
  checkEligibility,
  createClient,
  createToken,
  findBuild,
  parseArguments,
  promoteExternal,
  promoteProduction,
};
