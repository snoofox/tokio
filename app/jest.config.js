/** @type {import('jest').Config} */
module.exports = {
  preset: "jest-expo",
  testTimeout: 30000,
  setupFilesAfterEnv: ["<rootDir>/src/__tests__/setup.ts"],
  testPathIgnorePatterns: ["/node_modules/", "/e2e/", "setup.ts", "test-utils.tsx", "svgMock.tsx"],
  moduleNameMapper: {
    "\\.svg$": "<rootDir>/src/__tests__/svgMock.tsx",
    "^@/(.*)$": "<rootDir>/src/$1",
  },
  transformIgnorePatterns: [
    "node_modules/(?!(.pnpm|(jest-)?react-native|@react-native(-community)?|expo(nent)?|@expo(nent)?/.*|@expo-google-fonts/.*|react-navigation|@react-navigation/.*|@sentry/react-native|native-base|react-native-svg))",
  ],
};
