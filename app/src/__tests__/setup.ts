require("@testing-library/react-native/extend-expect");

jest.mock("expo-router", () => {
  const mockReact = require("react");
  return {
    router: {
      push: jest.fn(),
      replace: jest.fn(),
      back: jest.fn(),
    },
    useLocalSearchParams: jest.fn(() => ({ id: "1" })),
    SplashScreen: {
      preventAutoHideAsync: jest.fn(() => Promise.resolve()),
      hideAsync: jest.fn(() => Promise.resolve()),
    },
    Stack: Object.assign(({ children }: { children: typeof mockReact.ReactNode }) => children, {
      Screen: () => null,
      Protected: ({ children, guard }: { children: typeof mockReact.ReactNode; guard: boolean }) =>
        guard ? children : null,
    }),
  };
});

jest.mock("@react-native-async-storage/async-storage", () => ({
  getItem: jest.fn(),
  setItem: jest.fn(),
  removeItem: jest.fn(),
}));

jest.mock("expo-font", () => ({
  useFonts: jest.fn(() => [true, null]),
}));

jest.mock("expo-haptics", () => ({
  impactAsync: jest.fn(),
  ImpactFeedbackStyle: { Light: "light", Medium: "medium", Heavy: "heavy" },
}));

jest.mock("react-native-webview", () => ({
  WebView: "WebView",
}));

jest.mock("dompurify", () => ({
  sanitize: (html: string) => html,
}));

jest.mock("@expo-google-fonts/poppins", () => ({
  useFonts: jest.fn(() => [true, null]),
  Poppins_100Thin: "Poppins_100Thin",
  Poppins_200ExtraLight: "Poppins_200ExtraLight",
  Poppins_300Light: "Poppins_300Light",
  Poppins_400Regular: "Poppins_400Regular",
  Poppins_500Medium: "Poppins_500Medium",
  Poppins_600SemiBold: "Poppins_600SemiBold",
  Poppins_700Bold: "Poppins_700Bold",
  Poppins_800ExtraBold: "Poppins_800ExtraBold",
  Poppins_900Black: "Poppins_900Black",
}));

jest.mock("react-native-safe-area-context", () => {
  const mockReact = require("react");
  return {
    SafeAreaProvider: ({ children }: { children: typeof mockReact.ReactNode }) => children,
    SafeAreaView: ({ children }: { children: typeof mockReact.ReactNode }) => children,
    useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
  };
});

jest.mock("@shopify/restyle", () => {
  const mockReact = require("react");
  return {
    ThemeProvider: ({ children }: { children: typeof mockReact.ReactNode }) => children,
    createTheme: (t: object) => t,
    useTheme: () => ({
      colors: {
        primary: "#000",
        background: "#fff",
        foreground: "#000",
        muted: "#ccc",
        mutedForeground: "#666",
        card: "#fff",
        border: "#eee",
      },
      spacing: { xs: 4, s: 8, m: 16, l: 24, xl: 32 },
      textVariants: { body: { fontSize: 14 } },
    }),
    createBox: () => (props: object) => mockReact.createElement("View", props),
    createText: () => (props: object) => mockReact.createElement("Text", props),
  };
});

jest.mock("@shopify/flash-list", () => {
  const mockReact = require("react");
  return {
    FlashList: (props: {
      testID?: string;
      data?: unknown[];
      renderItem?: (info: { item: unknown; index: number }) => unknown;
      ListHeaderComponent?: unknown;
      ListFooterComponent?: unknown;
      onEndReached?: () => void;
      numColumns?: number;
    }) => {
      const element = mockReact.createElement(
        "View",
        {
          testID: props.testID || "flash-list",
          onEndReached: props.onEndReached,
          numColumns: props.numColumns,
        },
        props.ListHeaderComponent &&
          (typeof props.ListHeaderComponent === "function"
            ? mockReact.createElement(props.ListHeaderComponent)
            : props.ListHeaderComponent),
        props.data?.map((item: unknown, index: number) =>
          props.renderItem ? props.renderItem({ item, index }) : null,
        ),
        props.ListFooterComponent &&
          (typeof props.ListFooterComponent === "function"
            ? mockReact.createElement(props.ListFooterComponent)
            : props.ListFooterComponent),
      );
      element.props = {
        ...element.props,
        onEndReached: props.onEndReached,
        numColumns: props.numColumns,
        ListFooterComponent: props.ListFooterComponent,
      };
      return element;
    },
  };
});

jest.mock("@expo/vector-icons", () => {
  const mockReact = require("react");
  return {
    MaterialIcons: ({
      name,
      testID,
      onPress,
    }: {
      name: string;
      testID?: string;
      onPress?: () => void;
    }) => mockReact.createElement("Text", { testID: testID || name, onPress }, name),
    Ionicons: ({
      name,
      testID,
      onPress,
    }: {
      name: string;
      testID?: string;
      onPress?: () => void;
    }) => mockReact.createElement("Text", { testID: testID || name, onPress }, name),
  };
});

jest.mock("swr", () => {
  const mockReact = require("react");
  return {
    __esModule: true,
    default: jest.fn(() => ({
      data: undefined,
      error: undefined,
      isLoading: false,
      mutate: jest.fn(),
    })),
    SWRConfig: ({ children }: { children: typeof mockReact.ReactNode }) => children,
  };
});

jest.mock("swr/infinite", () => ({
  __esModule: true,
  default: jest.fn(() => ({
    data: undefined,
    size: 1,
    setSize: jest.fn(),
    isLoading: false,
    isValidating: false,
    error: undefined,
    mutate: jest.fn(),
  })),
}));

jest.mock("react-native/Libraries/Share/Share", () => ({
  __esModule: true,
  default: {
    share: jest.fn(() => Promise.resolve({ action: "sharedAction" })),
  },
}));

globalThis.console = {
  ...console,
  warn: jest.fn(),
  error: jest.fn(),
};

jest.mock("@/utils/http", () => ({
  __esModule: true,
  default: {
    get: jest.fn(),
    post: jest.fn(),
    put: jest.fn(),
    delete: jest.fn(),
  },
  setLogoutEmitter: jest.fn(),
}));

jest.mock("@/assets/svg/undraw_not-found_6bgl.svg", () => "NotFoundSvg");
jest.mock("@/assets/svg/undraw_void_wez2.svg", () => "VoidSvg");
jest.mock("@/assets/svg/undraw_browsing_z5g5.svg", () => "BrowsingSvg");
