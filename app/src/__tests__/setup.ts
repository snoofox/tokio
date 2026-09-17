import React from "react";

jest.mock("@react-native-async-storage/async-storage", () =>
  require("@react-native-async-storage/async-storage/jest/async-storage-mock"),
);

jest.mock("@react-navigation/native", () => ({
  ...jest.requireActual("@react-navigation/native"),
  useIsFocused: jest.fn().mockReturnValue(true),
}));

jest.mock("expo-router", () => ({
  router: {
    push: jest.fn(),
    replace: jest.fn(),
    back: jest.fn(),
  },
  useLocalSearchParams: jest.fn().mockReturnValue({}),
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
  Link: ({ children }: { children: React.ReactNode }) => children,
}));

jest.mock("react-native-safe-area-context", () => ({
  SafeAreaProvider: ({ children }: { children: React.ReactElement }) => children,
  SafeAreaView: ({ children }: { children: React.ReactElement }) => children,
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}));

jest.mock("@gorhom/bottom-sheet", () => {
  const React = require("react");
  const { forwardRef, useImperativeHandle } = require("react");
  const MockBottomSheetModal = forwardRef(
    ({ children }: { children: React.ReactElement }, ref: React.Ref<unknown>) => {
      useImperativeHandle(ref, () => ({
        present: jest.fn(),
        dismiss: jest.fn(),
        close: jest.fn(),
        expand: jest.fn(),
        collapse: jest.fn(),
        snapToIndex: jest.fn(),
        snapToPosition: jest.fn(),
        forceClose: jest.fn(),
      }));
      return React.createElement(React.Fragment, null, children);
    },
  );
  MockBottomSheetModal.displayName = "BottomSheetModal";

  const V = ({ children }: { children: React.ReactElement }) =>
    React.createElement(React.Fragment, null, children);
  return {
    __esModule: true,
    default: V,
    BottomSheetModalProvider: ({ children }: { children: React.ReactElement }) => children,
    BottomSheetModal: MockBottomSheetModal,
    BottomSheetView: V,
    BottomSheetTextInput: require("react-native").TextInput,
    BottomSheetScrollView: V,
    BottomSheetBackdrop: V,
    BottomSheetFlatList: require("react-native").FlatList,
    TouchableOpacity: require("react-native").TouchableOpacity,
  };
});

jest.mock("expo-image", () => {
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
    FontAwesome: ({ name }: { name: string }) => React.createElement(Text, null, name),
    MaterialCommunityIcons: ({ name }: { name: string }) => React.createElement(Text, null, name),
    AntDesign: ({ name }: { name: string }) => React.createElement(Text, null, name),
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
  const PassThrough = ({ children }: { children: React.ReactElement }) =>
    React.createElement(View, { style: { flex: 1 } }, children);
  return {
    KeyboardAvoidingView: PassThrough,
    KeyboardStickyView: PassThrough,
  };
});

jest.mock("@/ctx/auth", () => ({
  AuthProvider: ({ children }: { children: React.ReactElement }) => children,
  useAuth: () => ({
    status: "authenticated",
    user: { ID: 1, Email: "test@example.com", Gender: "female", Currency: "USD", Verified: true },
    authenticate: jest.fn(),
  }),
}));

jest.mock("@/ctx/theme", () => ({
  useTheme: jest.fn().mockReturnValue({ theme: "light", toggle: jest.fn() }),
  ThemeProvider: ({ children }: { children: React.ReactElement }) => children,
}));

jest.mock("@shopify/flash-list", () => {
  const React = require("react");

  const FlashList = React.forwardRef(
    (
      {
        data,
        renderItem,
        ...props
      }: {
        data?: unknown[];
        renderItem?: (info: { item: unknown; index: number; target: string }) => React.ReactElement;
        testID?: string;
        [key: string]: unknown;
      },
      ref: React.Ref<unknown>,
    ) => {
      return React.createElement(
        "RCTScrollView",
        { ref, testID: props.testID || "flash-list", ...props },
        (!data || data.length === 0) && props.ListEmptyComponent
          ? React.isValidElement(props.ListEmptyComponent)
            ? props.ListEmptyComponent
            : React.createElement(props.ListEmptyComponent as React.ComponentType)
          : data?.map((item: unknown, index: number) => {
              const element = renderItem ? renderItem({ item, index, target: "Cell" }) : null;
              return React.createElement("RCTView", { key: index }, element);
            }),
      );
    },
  );

  FlashList.displayName = "FlashList";
  return {
    FlashList,
    MasonryFlashList: FlashList,
    FlashListRef: { current: null },
  };
});

jest.mock("expo-iap", () => ({
  useIAP: jest.fn().mockReturnValue({
    connected: false,
    products: [],
    subscriptions: [],
    getProducts: jest.fn(),
    requestPurchase: jest.fn(),
    finishTransaction: jest.fn(),
    currentPurchase: null,
    currentPurchaseError: null,
  }),
  withIAPContext: <T extends React.ComponentType<unknown>>(Component: T) => Component,
  initConnection: jest.fn().mockResolvedValue(true),
  endConnection: jest.fn().mockResolvedValue(undefined),
  getProducts: jest.fn().mockResolvedValue([]),
  requestPurchase: jest.fn().mockResolvedValue({}),
  finishTransaction: jest.fn().mockResolvedValue({}),
  PurchaseError: class PurchaseError extends Error {},
  IAPErrorCode: {},
}));

jest.mock("expo-auth-session/providers/google", () => ({
  useIdTokenAuthRequest: jest.fn().mockReturnValue([null, null, jest.fn()]),
}));

jest.mock("expo-web-browser", () => ({
  maybeCompleteAuthSession: jest.fn(),
  openBrowserAsync: jest.fn(),
}));

jest.mock("@/ctx/paywall", () => ({
  PaywallProvider: ({ children }: { children: React.ReactElement }) => children,
  usePaywall: () => ({
    show: jest.fn(),
    isSubscribed: false,
  }),
}));

import { notifyManager } from "@tanstack/react-query";
notifyManager.setScheduler((cb: () => void) => {
  cb();
});
notifyManager.setNotifyFunction((fn: () => void) => {
  fn();
});

const originalConsoleError = console.error;
console.error = (...args) => {
  if (typeof args[0] === "string" && args[0].includes("overlapping act() calls")) {
    return;
  }
  if (typeof args[0] === "string" && args[0].includes("not configured to support act(...)")) {
    return;
  }
  originalConsoleError(...args);
};
