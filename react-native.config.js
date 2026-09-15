module.exports = {
  dependencies: {
    '@react-native-google-signin/google-signin': {
      platforms: {
        // Google Drive is Android-only for iOS v1. Do not embed the unused iOS SDK or
        // its privacy declarations in App Store candidates.
        ios: null,
      },
    },
  },
};
