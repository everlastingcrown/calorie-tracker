const { withEntitlementsPlist, withInfoPlist } = require('expo/config-plugins');

const CONTAINER_PATTERN = /^iCloud\.[A-Za-z0-9.-]+$/;

function configuredContainer(_config, options = {}) {
  const candidate = options.containerIdentifier || process.env.ICLOUD_CONTAINER_ID || '';
  return CONTAINER_PATTERN.test(candidate) ? candidate : null;
}

function withICloudBackup(config, options = {}) {
  const containerIdentifier = configuredContainer(config, options);
  config.extra = {
    ...config.extra,
    iCloud: { containerIdentifier: containerIdentifier || '' },
  };

  if (!containerIdentifier) return config;

  const entitledConfig = withEntitlementsPlist(config, (entitlementsConfig) => {
    entitlementsConfig.modResults['com.apple.developer.icloud-container-identifiers'] = [
      containerIdentifier,
    ];
    entitlementsConfig.modResults['com.apple.developer.ubiquity-container-identifiers'] = [
      containerIdentifier,
    ];
    entitlementsConfig.modResults['com.apple.developer.icloud-services'] = ['CloudDocuments'];
    return entitlementsConfig;
  });

  return withInfoPlist(entitledConfig, (infoConfig) => {
    const existingContainers = infoConfig.modResults.NSUbiquitousContainers || {};
    infoConfig.modResults.NSUbiquitousContainers = {
      ...existingContainers,
      [containerIdentifier]: {
        NSUbiquitousContainerName: 'Calorie Tracker',
        NSUbiquitousContainerIsDocumentScopePublic: false,
        NSUbiquitousContainerSupportedFolderLevels: 'One',
      },
    };
    return infoConfig;
  });
}

module.exports = withICloudBackup;
module.exports.configuredContainer = configuredContainer;
