const fs = require('node:fs');
const path = require('node:path');

const { resolveAndroidReleaseTag } = require('./resolveAndroidReleaseTag');

const PACKAGE_NAME = 'com.github.everlastingcrown.calorietracker';
const DRAFT_APP_TRACKS = new Set(['internal', 'alpha']);
const DRAFT_APP_ERROR = /only releases with status draft may be created on draft app/i;
const PROMOTIONS = {
  promote_closed: { source: 'internal', destination: 'alpha', status: 'completed' },
  promote_open: { source: 'alpha', destination: 'beta', status: 'completed' },
  promote_production_staged: {
    source: 'beta',
    destination: 'production',
    status: 'inProgress',
    userFraction: 0.1,
  },
  promote_production_full: {
    source: 'beta',
    destination: 'production',
    status: 'completed',
  },
};
const ROLLOUTS = {
  advance_25: {
    fromStatus: 'inProgress',
    fromFraction: 0.1,
    status: 'inProgress',
    userFraction: 0.25,
  },
  advance_50: {
    fromStatus: 'inProgress',
    fromFraction: 0.25,
    status: 'inProgress',
    userFraction: 0.5,
  },
  complete_100: { fromStatus: 'inProgress', fromFraction: 0.5, status: 'completed' },
  halt: { fromStatus: 'inProgress', status: 'halted', preserveFraction: true },
  resume: { fromStatus: 'halted', status: 'inProgress', preserveFraction: true },
};
const SUPPORTED_ROLLOUT_FRACTIONS = new Set([0.1, 0.25, 0.5]);

function resolveVersion(version) {
  return resolveAndroidReleaseTag(`android-v${version}`);
}

function cloneRelease(release) {
  return JSON.parse(JSON.stringify(release));
}

function releaseVersionCodes(release) {
  return (release.versionCodes ?? []).map((code) => Number(code));
}

function findVersionRelease(track, versionCode) {
  return (track.releases ?? []).find((release) =>
    releaseVersionCodes(release).includes(versionCode)
  );
}

function assertNoConflictingRelease(track, versionCode) {
  const conflict = (track.releases ?? []).find((release) => {
    const codes = releaseVersionCodes(release);
    return codes.some((code) => code !== versionCode);
  });

  if (conflict) {
    throw new Error(
      `Track ${track.track} has a conflicting active release with version code(s) ${releaseVersionCodes(conflict).join(', ')}.`
    );
  }
}

function assertNoActiveProductionRollout(track, versionCode) {
  const conflict = (track.releases ?? []).find((release) => {
    const codes = releaseVersionCodes(release);
    return !codes.includes(versionCode) && ['inProgress', 'halted'].includes(release.status);
  });

  if (conflict) {
    throw new Error(
      `Production has an active rollout with version code(s) ${releaseVersionCodes(conflict).join(', ')}. Resolve it in Play Console before promoting a different version.`
    );
  }
}

function requireVersionOnTrack(track, versionCode) {
  const release = findVersionRelease(track, versionCode);

  if (!release) {
    throw new Error(`Version code ${versionCode} is not present on required track ${track.track}.`);
  }

  assertNoConflictingRelease(track, versionCode);
  return release;
}

function releaseForDestination(sourceRelease, rule) {
  const release = cloneRelease(sourceRelease);
  release.status = rule.status;

  if (rule.userFraction === undefined) {
    delete release.userFraction;
  } else {
    release.userFraction = rule.userFraction;
  }

  return release;
}

function errorMessages(error) {
  return [
    error?.message,
    error?.response?.data?.error?.message,
    ...(error?.response?.data?.error?.errors ?? []).map((item) => item?.message),
  ].filter(Boolean);
}

function isDraftAppReleaseError(error) {
  return errorMessages(error).some((message) => DRAFT_APP_ERROR.test(message));
}

function draftRelease(release) {
  const next = cloneRelease(release);
  next.status = 'draft';
  delete next.userFraction;
  return next;
}

function draftAppTrackError(track, cause) {
  return new Error(
    `Cannot publish to ${track} while the app is in draft status; graduate the app out of draft before retrying.`,
    { cause }
  );
}

function rolloutRelease(release, action) {
  const rule = ROLLOUTS[action];

  if (!rule) {
    throw new Error(`Unsupported rollout action "${action}".`);
  }
  if (release.status !== rule.fromStatus) {
    throw new Error(`Action ${action} requires a ${rule.fromStatus} production release.`);
  }

  const fraction = Number(release.userFraction);
  if (rule.preserveFraction) {
    if (!SUPPORTED_ROLLOUT_FRACTIONS.has(fraction)) {
      throw new Error(`Action ${action} requires a production rollout at 10%, 25%, or 50%.`);
    }
  } else if (fraction !== rule.fromFraction) {
    throw new Error(
      `Action ${action} requires production at ${Math.round(rule.fromFraction * 100)}%; current rollout is ${Math.round(fraction * 100)}%.`
    );
  }

  const next = cloneRelease(release);
  next.status = rule.status;
  if (rule.preserveFraction) {
    next.userFraction = fraction;
  } else if (rule.userFraction === undefined) {
    delete next.userFraction;
  } else {
    next.userFraction = rule.userFraction;
  }
  return next;
}

function createPlayPublisher(androidPublisher, packageName = PACKAGE_NAME) {
  const pendingTrackUpdates = new Map();

  async function createEdit() {
    const response = await androidPublisher.edits.insert({ packageName });
    const editId = response.data.id;
    if (!editId) throw new Error('Google Play did not return an edit ID.');
    return editId;
  }

  async function discardEdit(editId) {
    try {
      await androidPublisher.edits.delete({ packageName, editId });
    } catch {
      // Preserve the original failure. Uncommitted edits expire in Google Play.
    }
  }

  async function commitEdit(editId) {
    try {
      await androidPublisher.edits.commit({ packageName, editId });
    } catch (error) {
      if (error?.code === 409 || error?.response?.status === 409) {
        throw new Error(
          'Google Play rejected a stale edit; rerun the workflow against current track state.'
        );
      }
      throw error;
    }
  }

  async function getTrack(editId, track) {
    const response = await androidPublisher.edits.tracks.get({ packageName, editId, track });
    return { track, releases: response.data.releases ?? [] };
  }

  async function applyTrackUpdate(editId, track, releases) {
    await androidPublisher.edits.tracks.update({
      packageName,
      editId,
      track,
      requestBody: { track, releases },
    });
    pendingTrackUpdates.set(editId, { track, releases });
  }

  async function retryDraftAppTrackUpdate(editId, track, releases, error) {
    if (!DRAFT_APP_TRACKS.has(track)) throw draftAppTrackError(track, error);

    const draftReleases = releases.map(draftRelease);
    await applyTrackUpdate(editId, track, draftReleases);
    return 'draft';
  }

  async function updateTrack(editId, track, releases) {
    try {
      await applyTrackUpdate(editId, track, releases);
      return releases[0]?.status;
    } catch (error) {
      if (!isDraftAppReleaseError(error)) throw error;
      return retryDraftAppTrackUpdate(editId, track, releases, error);
    }
  }

  async function inEdit(operation) {
    const editId = await createEdit();
    try {
      const result = await operation(editId);
      try {
        await commitEdit(editId);
      } catch (error) {
        if (!isDraftAppReleaseError(error)) throw error;

        const pending = pendingTrackUpdates.get(editId);
        if (!pending) throw error;
        result.releaseStatus = await retryDraftAppTrackUpdate(
          editId,
          pending.track,
          pending.releases,
          error
        );
        await commitEdit(editId);
      }
      return result;
    } catch (error) {
      await discardEdit(editId);
      throw error;
    } finally {
      pendingTrackUpdates.delete(editId);
    }
  }

  return {
    async uploadCandidate({ bundlePath, version, versionCode }) {
      return inEdit(async (editId) => {
        const params = { packageName, editId };
        const [bundles, apks, tracks] = await Promise.all([
          androidPublisher.edits.bundles.list(params),
          androidPublisher.edits.apks.list(params),
          androidPublisher.edits.tracks.list(params),
        ]);
        const codes = [
          ...(bundles.data.bundles || []).map((item) => Number(item.versionCode)),
          ...(apks.data.apks || []).map((item) => Number(item.versionCode)),
          ...(tracks.data.tracks || []).flatMap((track) =>
            (track.releases || []).flatMap(releaseVersionCodes)
          ),
        ];
        if (codes.some((code) => code >= versionCode))
          throw new Error(
            `Version code ${versionCode} is consumed or does not advance Play history. Promote the existing artifact or create a higher release version; never re-upload it.`
          );
        const upload = await androidPublisher.edits.bundles.upload({
          packageName,
          editId,
          media: {
            mimeType: 'application/octet-stream',
            body: fs.createReadStream(bundlePath),
          },
        });
        const uploadedCode = Number(upload.data.versionCode);
        if (uploadedCode !== versionCode) {
          throw new Error(
            `Uploaded bundle version code ${uploadedCode} does not match expected code ${versionCode}.`
          );
        }

        const internal = await getTrack(editId, 'internal');
        const existing = findVersionRelease(internal, versionCode);
        const releaseStatus = await updateTrack(editId, 'internal', [
          existing
            ? releaseForDestination(existing, { status: 'completed' })
            : { name: version, status: 'completed', versionCodes: [String(versionCode)] },
        ]);
        return { track: 'internal', version, versionCode, releaseStatus };
      });
    },

    async promote({ action, versionCode }) {
      const rule = PROMOTIONS[action];
      if (!rule) throw new Error(`Unsupported promotion action "${action}".`);

      return inEdit(async (editId) => {
        const source = await getTrack(editId, rule.source);
        const sourceRelease = requireVersionOnTrack(source, versionCode);
        const destination = await getTrack(editId, rule.destination);
        if (
          (destination.releases || [])
            .flatMap(releaseVersionCodes)
            .some((code) => code > versionCode)
        )
          throw new Error('Cannot promote a lower version code over a newer store release.');
        if (rule.destination === 'production') {
          assertNoActiveProductionRollout(destination, versionCode);
        }
        const releaseStatus = await updateTrack(editId, rule.destination, [
          releaseForDestination(sourceRelease, rule),
        ]);
        return { source: rule.source, destination: rule.destination, versionCode, releaseStatus };
      });
    },

    async changeRollout({ action, versionCode }) {
      if (!ROLLOUTS[action]) throw new Error(`Unsupported rollout action "${action}".`);

      return inEdit(async (editId) => {
        const production = await getTrack(editId, 'production');
        const release = requireVersionOnTrack(production, versionCode);
        await updateTrack(editId, 'production', [rolloutRelease(release, action)]);
        return { track: 'production', versionCode };
      });
    },
  };
}

function parseArguments(argv) {
  const [command, ...args] = argv;
  const options = {};
  for (let index = 0; index < args.length; index += 2) {
    const key = args[index];
    if (!key?.startsWith('--') || args[index + 1] === undefined) {
      throw new Error(`Invalid argument near "${key ?? ''}".`);
    }
    options[key.slice(2)] = args[index + 1];
  }
  return { command, options };
}

async function main(argv) {
  const { command, options } = parseArguments(argv);
  const { version, versionCode } = resolveVersion(options.version ?? '');
  const { google } = require('googleapis');
  const auth = new google.auth.GoogleAuth({
    scopes: ['https://www.googleapis.com/auth/androidpublisher'],
  });
  const publisher = createPlayPublisher(google.androidpublisher({ version: 'v3', auth }));

  let result;
  if (command === 'upload') {
    if (!options.bundle) throw new Error('The upload command requires --bundle.');
    result = await publisher.uploadCandidate({
      bundlePath: path.resolve(options.bundle),
      version,
      versionCode,
    });
  } else if (PROMOTIONS[command]) {
    result = await publisher.promote({ action: command, versionCode });
  } else if (ROLLOUTS[command]) {
    result = await publisher.changeRollout({ action: command, versionCode });
  } else {
    throw new Error(`Unsupported Play action "${command ?? ''}".`);
  }

  process.stdout.write(`${JSON.stringify(result)}\n`);
}

if (require.main === module) {
  main(process.argv.slice(2)).catch((error) => {
    process.stderr.write(`${error.message}\n`);
    process.exitCode = 1;
  });
}

module.exports = {
  PACKAGE_NAME,
  PROMOTIONS,
  ROLLOUTS,
  createPlayPublisher,
  findVersionRelease,
  releaseForDestination,
  resolveVersion,
  rolloutRelease,
};
