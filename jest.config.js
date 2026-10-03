// Tests use fixed UTC instants for calendar-day boundaries and formatted timestamps.
// Pin the process timezone so their results do not depend on the developer's machine.
process.env.TZ = 'UTC';
// Timing behavior is covered with an injected clock; unrelated tests should not sleep.
process.env.EXPO_PUBLIC_GITHUB_ARTIFACT_MIN_INTERVAL_MS = '0';

module.exports = {
  preset: 'jest-expo',
  roots: ['<rootDir>/app', '<rootDir>/src', '<rootDir>/scripts'],
  setupFilesAfterEnv: ['./jest-setup.ts'],
  // React's production build omits act(), which component and hook tests need.
  // Use test-capable React builds without changing the application's NODE_ENV.
  transform: {
    '/node_modules/(react|react-test-renderer)/cjs/.*\\.development\\.js$':
      '<rootDir>/scripts/jestReactTransformer.js',
    ...require('jest-expo/jest-preset').transform,
  },
  testPathIgnorePatterns: ['/node_modules/', '/e2e/'],
  transformIgnorePatterns: [
    'node_modules/(?!(react|react-test-renderer)/cjs/|((jest-)?react-native|@react-native(-community)?)|expo(nent)?|@expo(nent)?/.*|@expo-google-fonts/.*|react-navigation|@react-navigation/.*|@unimodules/.*|unimodules|sentry-expo|native-base|react-native-svg)',
  ],
  moduleNameMapper: {
    '^react$': '<rootDir>/node_modules/react/cjs/react.development.js',
    '^react-test-renderer$':
      '<rootDir>/node_modules/react-test-renderer/cjs/react-test-renderer.development.js',
    '^@/(.*)$': '<rootDir>/src/$1',
  },
};
