const { describe, expect, it, jest } = require('@jest/globals');
const {
  checkEligibility,
  createClient,
  findBuild,
  parseArguments,
  promoteExternal,
  promoteProduction,
} = require('../appStoreConnectPublisher');

function response(status, body) {
  return {
    ok: status >= 200 && status < 300,
    status,
    text: async () => (body === undefined ? '' : JSON.stringify(body)),
  };
}

describe('App Store Connect publisher', () => {
  it('accepts only canonical versions and explicit promotions', () => {
    expect(parseArguments(['promote-external', '--version', '1.2.3'])).toMatchObject({
      action: 'promote-external',
      version: '1.2.3',
    });
    expect(() => parseArguments(['upload', '--version', '1.2.3'])).toThrow('Action must');
    expect(() => parseArguments(['promote-production', '--version', '1.2.3-beta.1'])).toThrow(
      'canonical SemVer'
    );
  });

  it('resolves one processed, unexpired build', async () => {
    const request = jest.fn().mockResolvedValue({
      data: [{ id: 'build-1', attributes: { processingState: 'VALID', expired: false } }],
    });
    await expect(findBuild(request, { appId: 'app-1', version: '1.2.3' })).resolves.toBe('build-1');
    expect(request.mock.calls[0][0]).toContain('filter%5Bversion%5D=1.2.3');
  });

  it('adds a build to the external group and submits beta review once', async () => {
    const request = jest
      .fn()
      .mockResolvedValueOnce({ data: [] })
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce({ data: [] })
      .mockResolvedValueOnce({ data: { id: 'review-1' } });
    await promoteExternal(request, { buildId: 'build-1', betaGroupId: 'group-1' });
    expect(request).toHaveBeenNthCalledWith(
      2,
      '/builds/build-1/relationships/betaGroups',
      expect.objectContaining({ method: 'POST' })
    );
    expect(request).toHaveBeenNthCalledWith(
      4,
      '/betaAppReviewSubmissions',
      expect.objectContaining({ method: 'POST' })
    );
  });

  it('attaches the same build and submits its App Store version for review', async () => {
    const request = jest
      .fn()
      .mockResolvedValueOnce({ data: { attributes: { betaReviewState: 'APPROVED' } } })
      .mockResolvedValueOnce({ data: [{ id: 'external-group' }] })
      .mockResolvedValueOnce({
        data: [{ id: 'version-1', attributes: { appStoreState: 'PREPARE_FOR_SUBMISSION' } }],
      })
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce({ data: { id: 'submission-1' } })
      .mockResolvedValueOnce({ data: { id: 'item-1' } })
      .mockResolvedValueOnce(null);
    await promoteProduction(request, {
      appId: 'app-1',
      buildId: 'build-1',
      betaGroupId: 'external-group',
      version: '1.2.3',
    });
    expect(request).toHaveBeenNthCalledWith(
      4,
      '/appStoreVersions/version-1/relationships/build',
      expect.objectContaining({ method: 'PATCH' })
    );
    expect(request).toHaveBeenLastCalledWith(
      '/reviewSubmissions/submission-1',
      expect.objectContaining({ method: 'PATCH' })
    );
  });

  it('rejects consumed builds, newer store versions and non-editable versions before upload', async () => {
    const consumed = jest
      .fn()
      .mockResolvedValueOnce({ data: [] })
      .mockResolvedValueOnce({ data: [{ attributes: { version: '1.2.3' } }] });
    await expect(
      checkEligibility(consumed, { appId: 'app', version: '1.2.3', upload: true })
    ).rejects.toThrow('consumed');
    for (const attributes of [
      { versionString: '2.0.0', appStoreState: 'READY_FOR_SALE' },
      { versionString: '1.2.3', appStoreState: 'WAITING_FOR_REVIEW' },
    ]) {
      const request = jest.fn().mockResolvedValue({ data: [{ attributes }] });
      await expect(checkEligibility(request, { appId: 'app', version: '1.2.3' })).rejects.toThrow();
      expect(request).toHaveBeenCalledTimes(1);
    }
  });

  it('follows pagination when checking build consumption', async () => {
    const request = jest
      .fn()
      .mockResolvedValueOnce({ data: [] })
      .mockResolvedValueOnce({
        data: [],
        links: { next: 'https://api.appstoreconnect.apple.com/v1/builds?cursor=next' },
      })
      .mockResolvedValueOnce({ data: [{ attributes: { version: '2.0.0' } }] });
    await expect(
      checkEligibility(request, { appId: 'app', version: '1.2.3', upload: true })
    ).rejects.toThrow('does not advance');
    expect(request).toHaveBeenLastCalledWith('/builds?cursor=next');
  });

  it('surfaces structured API errors without exposing credentials', async () => {
    const fetchImpl = jest
      .fn()
      .mockResolvedValue(response(409, { errors: [{ code: 'STATE_ERROR', detail: 'Not ready' }] }));
    const request = createClient({ token: 'secret-token', fetchImpl });
    await expect(request('/builds')).rejects.toThrow('STATE_ERROR: Not ready');
    await expect(request('/builds')).rejects.not.toThrow('secret-token');
  });
});
