const { describe, expect, it, jest } = require('@jest/globals');
const {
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
      .mockResolvedValueOnce({ data: [{ id: 'version-1' }] })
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

  it('surfaces structured API errors without exposing credentials', async () => {
    const fetchImpl = jest
      .fn()
      .mockResolvedValue(response(409, { errors: [{ code: 'STATE_ERROR', detail: 'Not ready' }] }));
    const request = createClient({ token: 'secret-token', fetchImpl });
    await expect(request('/builds')).rejects.toThrow('STATE_ERROR: Not ready');
    await expect(request('/builds')).rejects.not.toThrow('secret-token');
  });
});
