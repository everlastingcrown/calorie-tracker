// Tests use fixed UTC instants for calendar-day boundaries and formatted timestamps.
// Pin the process timezone so their results do not depend on the developer's machine.
process.env.TZ = 'UTC';
// Timing behavior is covered with an injected clock; unrelated tests should not sleep.
process.env.EXPO_PUBLIC_GITHUB_ARTIFACT_MIN_INTERVAL_MS = '0';

module.exports = {
  preset: 'jest-expo',
  roots: ['<rootDir>/app', '<rootDir>/src', '<rootDir>/scripts'],
  setupFilesAfterEnv: ['./jest-setup.ts'],
  testPathIgnorePatterns: ['/node_modules/', '/e2e/'],
  transformIgnorePatterns: [
    'node_modules/(?!((jest-)?react-native|@react-native(-community)?)|expo(nent)?|@expo(nent)?/.*|@expo-google-fonts/.*|react-navigation|@react-navigation/.*|@unimodules/.*|unimodules|sentry-expo|native-base|react-native-svg)',
  ],
  moduleNameMapper: {
    '^@/(.*)$': '<rootDir>/src/$1',
  },
};
