import "react-native-reanimated";
import { jest } from "@jest/globals";
import React from "react";

jest.mock("@react-native-async-storage/async-storage", () =>
  require("@react-native-async-storage/async-storage/jest/async-storage-mock"),
);

jest.mock("expo-router", () => ({
  router: {
    push: jest.fn(),
    replace: jest.fn(),
    back: jest.fn(),
  },
  useLocalSearchParams: () => ({}),
  useRouter: () => ({
    push: jest.fn(),
    replace: jest.fn(),
    back: jest.fn(),
    canGoBack: jest.fn().mockReturnValue(true),
  }),
  useNavigation: () => ({
    setOptions: jest.fn(),
    goBack: jest.fn(),
    navigate: jest.fn(),
  }),
  Redirect: ({ href }: { href: string }) => {
    const React = require("react");
    const { Text } = require("react-native");
    return React.createElement(Text, null, `Redirect to ${href}`);
  },
}));

jest.mock("react-native-safe-area-context", () => ({
  SafeAreaProvider: ({ children }: { children: React.ReactElement }) => children,
  SafeAreaView: ({ children }: { children: React.ReactElement }) => children,
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}));

jest.mock("@gorhom/bottom-sheet", () => {
  const React = require("react");
  const { View } = require("react-native");
  return {
    __esModule: true,
    default: View,
    BottomSheetModalProvider: ({ children }: { children: React.ReactElement }) => children,
    BottomSheetModal: View,
    BottomSheetView: View,
    BottomSheetTextInput: View,
    BottomSheetScrollView: View,
  };
});

jest.mock("expo-image", () => {
  const React = require("react");
  const { View } = require("react-native");
  return {
    Image: View,
  };
});

jest.mock("@expo/vector-icons", () => {
  const React = require("react");
  const { Text } = require("react-native");
  return {
    Feather: ({ name }: { name: string }) => React.createElement(Text, null, name),
    Ionicons: ({ name }: { name: string }) => React.createElement(Text, null, name),
    MaterialIcons: ({ name }: { name: string }) => React.createElement(Text, null, name),
  };
});

// Mock MMKV
jest.mock("react-native-mmkv", () => {
  const mmkvMock = {
    set: jest.fn(),
    getString: jest.fn(),
    getNumber: jest.fn(),
    getBoolean: jest.fn(),
    delete: jest.fn(),
    clearAll: jest.fn(),
  };
  return {
    MMKV: jest.fn().mockImplementation(() => mmkvMock),
    createMMKV: jest.fn().mockImplementation(() => mmkvMock),
  };
});

jest.mock("@/libs/toast", () => ({
  toast: {
    success: jest.fn(),
    error: jest.fn(),
    info: jest.fn(),
  },
}));

jest.mock("react-native-keyboard-controller", () => {
  const React = require("react");
  const { View } = require("react-native");
  return {
    KeyboardAvoidingView: ({ children }: { children: React.ReactElement }) =>
      React.createElement(View, { style: { flex: 1 } }, children),
  };
});

jest.mock("@/ctx/auth", () => ({
  AuthProvider: ({ children }: { children: React.ReactElement }) => children,
  useAuth: () => ({
    status: "authenticated",
    user: { id: "1", email: "test@example.com" },
    authenticate: jest.fn(),
  }),
}));

jest.mock("@/ctx/theme", () => ({
  useTheme: jest.fn().mockReturnValue({ theme: "light", toggle: jest.fn() }),
  ThemeProvider: ({ children }: { children: React.ReactElement }) => children,
}));

import { notifyManager } from "@tanstack/react-query";
notifyManager.setNotifyFunction((fn) => fn());
notifyManager.setBatchNotifyFunction((fn) => fn());
notifyManager.setScheduler((cb) => cb());

jest.mock("@/ctx/paywall", () => ({
  PaywallProvider: ({ children }: { children: React.ReactElement }) => children,
  usePaywall: () => ({
    show: jest.fn(),
    isSubscribed: false,
  }),
}));
