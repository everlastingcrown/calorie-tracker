const { describe, expect, it, jest } = require('@jest/globals');

const { createPlayPublisher, resolveVersion, rolloutRelease } = require('../playPublisher');

function mockApi(
  tracks,
  uploadVersionCode = 10020031,
  { appStatus = 'published', draftErrorPhase = 'commit' } = {}
) {
  let editNumber = 0;
  let lastUpdatedTrack;
  const draftAppError = () => ({
    response: {
      status: 400,
      data: {
        error: {
          message: 'Only releases with status draft may be created on draft app.',
        },
      },
    },
  });
  const api = {
    edits: {
      insert: jest.fn(async () => ({ data: { id: `edit-${++editNumber}` } })),
      commit: jest.fn(async () => {
        if (
          appStatus === 'draft' &&
          draftErrorPhase === 'commit' &&
          tracks[lastUpdatedTrack]?.releases.some((candidate) => candidate.status !== 'draft')
        ) {
          throw draftAppError();
        }
        return { data: {} };
      }),
      delete: jest.fn(async () => ({ data: {} })),
      apks: { list: jest.fn(async () => ({ data: { apks: [] } })) },
      bundles: {
        list: jest.fn(async () => ({ data: { bundles: [] } })),
        upload: jest.fn(async () => ({ data: { versionCode: uploadVersionCode } })),
      },
      tracks: {
        list: jest.fn(async () => ({ data: { tracks: [] } })),
        get: jest.fn(async ({ track }) => ({ data: tracks[track] ?? { track, releases: [] } })),
        update: jest.fn(async ({ track, requestBody }) => {
          if (
            appStatus === 'draft' &&
            draftErrorPhase === 'update' &&
            requestBody.releases.some((candidate) => candidate.status !== 'draft')
          ) {
            throw draftAppError();
          }
          tracks[track] = requestBody;
          lastUpdatedTrack = track;
          return { data: requestBody };
        }),
      },
    },
  };
  return api;
}

const versionCode = 10020031;
const bundlePath = 'package.json';
const release = {
  name: '1.2.3 candidate',
  status: 'completed',
  versionCodes: [String(versionCode)],
  releaseNotes: [{ language: 'en-US', text: 'Faster diary logging.' }],
};

describe('Play Publisher', () => {
  it('rejects consumed bundles, APKs and non-advancing track identities before uploading', async () => {
    for (const source of ['bundles', 'apks', 'tracks']) {
      const api = mockApi({});
      const data =
        source === 'tracks'
          ? { tracks: [{ releases: [{ versionCodes: [String(versionCode + 1)] }] }] }
          : { [source]: [{ versionCode }] };
      api.edits[source].list.mockResolvedValue({ data });
      await expect(
        createPlayPublisher(api).uploadCandidate({ bundlePath, version: '1.2.3', versionCode })
      ).rejects.toThrow('consumed or does not advance');
      expect(api.edits.bundles.upload).not.toHaveBeenCalled();
      expect(api.edits.commit).not.toHaveBeenCalled();
      expect(api.edits.delete).toHaveBeenCalledTimes(1);
    }
  });

  it('uploads one bundle to internal and verifies its embedded version code', async () => {
    const tracks = { internal: { track: 'internal', releases: [] } };
    const api = mockApi(tracks);
    const publisher = createPlayPublisher(api);

    await publisher.uploadCandidate({ bundlePath, version: '1.2.3', versionCode });

    expect(api.edits.bundles.upload).toHaveBeenCalledTimes(1);
    expect(tracks.internal.releases[0]).toMatchObject({
      name: '1.2.3',
      status: 'completed',
      versionCodes: [String(versionCode)],
    });
    expect(api.edits.commit).toHaveBeenCalledTimes(1);
  });

  it('completes an existing internal draft without discarding its notes', async () => {
    const draft = { ...release, status: 'draft' };
    const tracks = { internal: { track: 'internal', releases: [draft] } };
    const publisher = createPlayPublisher(mockApi(tracks));

    await publisher.uploadCandidate({ bundlePath, version: '1.2.3', versionCode });

    expect(tracks.internal.releases[0]).toEqual(release);
  });

  it.each(['update', 'commit'])(
    'uploads internal and promotes closed when a draft app rejects during %s',
    async (draftErrorPhase) => {
      const tracks = { internal: { track: 'internal', releases: [] } };
      const api = mockApi(tracks, versionCode, { appStatus: 'draft', draftErrorPhase });
      const publisher = createPlayPublisher(api);

      const uploaded = await publisher.uploadCandidate({
        bundlePath,
        version: '1.2.3',
        versionCode,
      });
      const promoted = await publisher.promote({ action: 'promote_closed', versionCode });

      expect(uploaded.releaseStatus).toBe('draft');
      expect(promoted.releaseStatus).toBe('draft');
      expect(tracks.internal.releases[0]).toMatchObject({
        status: 'draft',
        versionCodes: [String(versionCode)],
      });
      expect(tracks.alpha.releases[0]).toMatchObject({
        status: 'draft',
        versionCodes: [String(versionCode)],
      });
      expect(api.edits.commit).toHaveBeenCalledTimes(draftErrorPhase === 'commit' ? 4 : 2);
    }
  );

  it.each([
    ['promote_open', 'alpha', 'beta'],
    ['promote_production_full', 'beta', 'production'],
  ])('rejects %s with an actionable error for a draft app', async (action, source, destination) => {
    const api = mockApi(
      { [source]: { track: source, releases: [{ ...release, status: 'draft' }] } },
      versionCode,
      { appStatus: 'draft' }
    );
    const publisher = createPlayPublisher(api);

    await expect(publisher.promote({ action, versionCode })).rejects.toThrow(
      `Cannot publish to ${destination} while the app is in draft status; graduate the app out of draft before retrying.`
    );
    expect(api.edits.commit).toHaveBeenCalledTimes(1);
    expect(api.edits.delete).toHaveBeenCalledTimes(1);
  });

  it('replaces a previous internal release with a newer candidate', async () => {
    const previousRelease = {
      name: '1.0.0',
      status: 'completed',
      versionCodes: ['107'],
    };
    const tracks = { internal: { track: 'internal', releases: [previousRelease] } };
    const publisher = createPlayPublisher(mockApi(tracks));

    await publisher.uploadCandidate({ bundlePath, version: '1.2.3', versionCode });

    expect(tracks.internal.releases).toEqual([
      { name: '1.2.3', status: 'completed', versionCodes: [String(versionCode)] },
    ]);
  });

  it('rejects an uploaded bundle whose code differs from the tag', async () => {
    const api = mockApi({}, versionCode + 1);
    const publisher = createPlayPublisher(api);

    await expect(
      publisher.uploadCandidate({ bundlePath, version: '1.2.3', versionCode })
    ).rejects.toThrow('does not match expected');
    expect(api.edits.commit).not.toHaveBeenCalled();
    expect(api.edits.delete).toHaveBeenCalledTimes(1);
  });

  it('promotes sequentially and preserves release name and notes', async () => {
    const tracks = { internal: { track: 'internal', releases: [release] } };
    const publisher = createPlayPublisher(mockApi(tracks));

    await publisher.promote({ action: 'promote_closed', versionCode });
    await publisher.promote({ action: 'promote_open', versionCode });
    await publisher.promote({ action: 'promote_production_staged', versionCode });

    expect(tracks.alpha.releases[0]).toEqual(release);
    expect(tracks.beta.releases[0]).toEqual(release);
    expect(tracks.production.releases[0]).toEqual({
      ...release,
      status: 'inProgress',
      userFraction: 0.1,
    });
  });

  it('supports the approved immediate-production override', async () => {
    const tracks = { beta: { track: 'beta', releases: [release] } };
    const publisher = createPlayPublisher(mockApi(tracks));

    await publisher.promote({ action: 'promote_production_full', versionCode });

    expect(tracks.production.releases[0]).toEqual(release);
  });

  it('rejects skipped tracks, missing versions, and ambiguous source releases', async () => {
    const missing = createPlayPublisher(mockApi({ internal: { track: 'internal', releases: [] } }));
    await expect(missing.promote({ action: 'promote_closed', versionCode })).rejects.toThrow(
      'not present on required track internal'
    );

    const conflict = createPlayPublisher(
      mockApi({
        internal: {
          track: 'internal',
          releases: [release, { status: 'completed', versionCodes: [String(versionCode + 10)] }],
        },
      })
    );
    await expect(conflict.promote({ action: 'promote_closed', versionCode })).rejects.toThrow(
      'conflicting active release'
    );
  });

  it('replaces a completed production release but protects an active rollout', async () => {
    const beta = { track: 'beta', releases: [release] };
    const completed = {
      track: 'production',
      releases: [{ status: 'completed', versionCodes: [String(versionCode - 10)] }],
    };
    const completedTracks = { beta, production: completed };

    await createPlayPublisher(mockApi(completedTracks)).promote({
      action: 'promote_production_staged',
      versionCode,
    });
    expect(completedTracks.production.releases).toEqual([
      { ...release, status: 'inProgress', userFraction: 0.1 },
    ]);

    const active = createPlayPublisher(
      mockApi({
        beta,
        production: {
          track: 'production',
          releases: [{ status: 'inProgress', versionCodes: [String(versionCode - 10)] }],
        },
      })
    );
    await expect(
      active.promote({ action: 'promote_production_staged', versionCode })
    ).rejects.toThrow('Production has an active rollout');
  });

  it('enforces 10% to 25% to 50% to 100%', () => {
    const ten = { ...release, status: 'inProgress', userFraction: 0.1 };
    const twentyFive = rolloutRelease(ten, 'advance_25');
    const fifty = rolloutRelease(twentyFive, 'advance_50');

    expect(twentyFive.userFraction).toBe(0.25);
    expect(fifty.userFraction).toBe(0.5);
    expect(rolloutRelease(fifty, 'complete_100')).toEqual({ ...release, status: 'completed' });
    expect(() => rolloutRelease(ten, 'advance_50')).toThrow('requires production at 25%');
  });

  it('halts and resumes while preserving the rollout fraction', () => {
    const active = { ...release, status: 'inProgress', userFraction: 0.25 };
    const halted = rolloutRelease(active, 'halt');

    expect(halted).toMatchObject({ status: 'halted', userFraction: 0.25 });
    expect(rolloutRelease(halted, 'resume')).toEqual(active);
  });

  it('reports a stale edit and never retries it', async () => {
    const tracks = { internal: { track: 'internal', releases: [] } };
    const api = mockApi(tracks);
    api.edits.commit.mockRejectedValueOnce({ code: 409 });
    const publisher = createPlayPublisher(api);

    await expect(
      publisher.uploadCandidate({ bundlePath, version: '1.2.3', versionCode })
    ).rejects.toThrow('stale edit');
    expect(api.edits.commit).toHaveBeenCalledTimes(1);
  });

  it('uses the same tag-derived code for every track action', () => {
    expect(resolveVersion('1.2.3')).toEqual({ version: '1.2.3', versionCode });
  });
});
