jest.mock('../GoogleDriveE2EConfig', () => ({
  getGoogleDriveE2EConfig: jest.fn(),
}));

const { getGoogleDriveE2EConfig } = require('../GoogleDriveE2EConfig') as {
  getGoogleDriveE2EConfig: jest.Mock;
};
const { GoogleDriveStorageProvider } =
  require('../GoogleDriveStorageProvider') as typeof import('../GoogleDriveStorageProvider');

describe('GoogleDriveStorageProvider E2E routing', () => {
  const originalFetch = global.fetch;

  beforeEach(() => {
    getGoogleDriveE2EConfig.mockReturnValue({
      accessToken: 'maestro-loopback-token',
      apiUrl: 'http://10.0.2.2:8787/drive/v3',
      uploadUrl: 'http://10.0.2.2:8787/upload/drive/v3',
    });
    global.fetch = jest.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ files: [] }),
    });
  });

  afterEach(() => {
    global.fetch = originalFetch;
  });

  it('uses the loopback API selected for the instrumented build', async () => {
    const provider = new GoogleDriveStorageProvider();

    await expect(provider.findBackup('maestro-loopback-token')).resolves.toBeNull();

    expect(global.fetch).toHaveBeenCalledWith(
      expect.stringMatching(/^http:\/\/10\.0\.2\.2:8787\/drive\/v3\/files\?/),
      expect.objectContaining({
        headers: { Authorization: 'Bearer maestro-loopback-token' },
      })
    );
  });
});
