module.exports = {
  preset: 'jest-expo',
  roots: ['<rootDir>/app', '<rootDir>/src', '<rootDir>/scripts'],
  setupFilesAfterEnv: ['./jest-setup.ts'],
  testPathIgnorePatterns: ['/node_modules/', '/e2e/', '/\\.paperclip/'],
  transformIgnorePatterns: [
    'node_modules/(?!((jest-)?react-native|@react-native(-community)?)|expo(nent)?|@expo(nent)?/.*|@expo-google-fonts/.*|react-navigation|@react-navigation/.*|@unimodules/.*|unimodules|sentry-expo|native-base|react-native-svg)',
  ],
  moduleNameMapper: {
    '^@/(.*)$': '<rootDir>/src/$1',
  },
};
