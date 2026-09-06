const { describe, expect, it, jest } = require('@jest/globals');

jest.mock('expo/config-plugins', () => ({
  withEntitlementsPlist: (config, action) =>
    action({ ...config, modResults: config.modResults || {} }),
  withInfoPlist: (config, action) => action({ ...config, modResults: config.modResults || {} }),
}));

const withICloudBackup = require('../withICloudBackup');

describe('withICloudBackup', () => {
  it('stays disabled and adds no entitlement without a valid container', () => {
    const result = withICloudBackup({ extra: {}, modResults: {} }, { containerIdentifier: '' });

    expect(result.extra.iCloud.containerIdentifier).toBe('');
    expect(result.modResults).toEqual({});
  });

  it('adds Cloud Documents entitlements for the configured container', () => {
    const containerIdentifier = 'iCloud.com.example.calorietracker';
    const result = withICloudBackup({ extra: {}, modResults: {} }, { containerIdentifier });

    expect(result.extra.iCloud.containerIdentifier).toBe(containerIdentifier);
    expect(result.modResults).toMatchObject({
      'com.apple.developer.icloud-container-identifiers': [containerIdentifier],
      'com.apple.developer.ubiquity-container-identifiers': [containerIdentifier],
      'com.apple.developer.icloud-services': ['CloudDocuments'],
      NSUbiquitousContainers: {
        [containerIdentifier]: {
          NSUbiquitousContainerName: 'Calorie Tracker',
          NSUbiquitousContainerIsDocumentScopePublic: false,
          NSUbiquitousContainerSupportedFolderLevels: 'One',
        },
      },
    });
  });

  it('rejects placeholder and malformed identifiers', () => {
    expect(
      withICloudBackup.configuredContainer({}, { containerIdentifier: 'YOUR_CONTAINER' })
    ).toBeNull();
  });
});
