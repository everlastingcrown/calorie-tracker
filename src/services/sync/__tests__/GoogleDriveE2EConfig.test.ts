import { getGoogleDriveE2EConfig } from '../GoogleDriveE2EConfig';

describe('GoogleDriveE2EConfig', () => {
  it('is absent from normal builds', () => {
    expect(getGoogleDriveE2EConfig({})).toBeNull();
  });

  it('resolves the emulator loopback Drive endpoints', () => {
    expect(getGoogleDriveE2EConfig({ enabled: '1', baseUrl: 'http://10.0.2.2:8787/' })).toEqual({
      accessToken: 'maestro-loopback-token',
      apiUrl: 'http://10.0.2.2:8787/drive/v3',
      uploadUrl: 'http://10.0.2.2:8787/upload/drive/v3',
    });
  });

  it('rejects non-loopback hosts', () => {
    expect(() => getGoogleDriveE2EConfig({ enabled: '1', baseUrl: 'https://example.com' })).toThrow(
      'only permits'
    );
  });
});
