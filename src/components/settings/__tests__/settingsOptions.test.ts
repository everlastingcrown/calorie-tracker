import { isOneDriveSyncEnabled, ONEDRIVE_SYNC_ENABLED } from '../settingsOptions';

describe('settingsOptions', () => {
  it('keeps OneDrive sync disabled by default', () => {
    expect(ONEDRIVE_SYNC_ENABLED).toBe(false);
  });

  it('allows OneDrive sync to be restored at build time', () => {
    expect(isOneDriveSyncEnabled('true')).toBe(true);
    expect(isOneDriveSyncEnabled('false')).toBe(false);
    expect(isOneDriveSyncEnabled(undefined)).toBe(false);
  });
});
