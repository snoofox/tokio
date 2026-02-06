import '@testing-library/react-native/extend-expect';

jest.mock('expo-router', () => ({
    router: {
        push: jest.fn(),
        replace: jest.fn(),
        back: jest.fn(),
    },
    useLocalSearchParams: jest.fn(() => ({ id: '1' })),
    SplashScreen: {
        preventAutoHideAsync: jest.fn(() => Promise.resolve()),
        hideAsync: jest.fn(() => Promise.resolve()),
    },
    Stack: Object.assign(
        ({ children }: any) => children,
        {
            Screen: () => null,
            Protected: ({ children, guard }: any) => (guard ? children : null),
        }
    ),
}));

jest.mock('@react-native-async-storage/async-storage', () => ({
    getItem: jest.fn(),
    setItem: jest.fn(),
    removeItem: jest.fn(),
}));

jest.mock('expo-font', () => ({
    useFonts: jest.fn(() => [true, null]),
}));

jest.mock('expo-haptics', () => ({
    impactAsync: jest.fn(),
    ImpactFeedbackStyle: { Light: 'light', Medium: 'medium', Heavy: 'heavy' },
}));

jest.mock('react-native-webview', () => ({
    WebView: 'WebView',
}));

jest.mock('dompurify', () => ({
    sanitize: (html: string) => html,
}));

jest.mock('@expo-google-fonts/poppins', () => ({
    useFonts: jest.fn(() => [true, null]),
    Poppins_100Thin: 'Poppins_100Thin',
    Poppins_200ExtraLight: 'Poppins_200ExtraLight',
    Poppins_300Light: 'Poppins_300Light',
    Poppins_400Regular: 'Poppins_400Regular',
    Poppins_500Medium: 'Poppins_500Medium',
    Poppins_600SemiBold: 'Poppins_600SemiBold',
    Poppins_700Bold: 'Poppins_700Bold',
    Poppins_800ExtraBold: 'Poppins_800ExtraBold',
    Poppins_900Black: 'Poppins_900Black',
}));

jest.mock('react-native-safe-area-context', () => ({
    SafeAreaProvider: ({ children }: any) => children,
    SafeAreaView: ({ children }: any) => children,
    useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}));

jest.mock('@shopify/restyle', () => {
    const React = require('react');
    const { View, Text } = require('react-native');
    return {
        ThemeProvider: ({ children }: any) => children,
        createTheme: (t: any) => t,
            useTheme: () => ({
                colors: { primary: '#000', background: '#fff', foreground: '#000', muted: '#ccc', mutedForeground: '#666', card: '#fff', border: '#eee' },
                spacing: { xs: 4, s: 8, m: 16, l: 24, xl: 32 },
                textVariants: { body: { fontSize: 14 } },
            }),
            createBox: () => (props: any) => React.createElement(View, props),        createText: () => (props: any) => React.createElement(Text, props),
    };
});

jest.mock('@shopify/flash-list', () => ({
    FlashList: (props: any) => {
        const React = require('react');
        const { View, FlatList } = require('react-native');
        return React.createElement(View, { 
            testID: props.testID || 'flash-list',
            ...props 
        }, React.createElement(FlatList, props));
    },
}));

jest.mock('@expo/vector-icons', () => {
    const React = require('react');
    const { Text } = require('react-native');
    return {
        MaterialIcons: ({ name, testID, onPress }: any) => React.createElement(Text, { testID: testID || name, onPress }, name),
        Ionicons: ({ name, testID, onPress }: any) => React.createElement(Text, { testID: testID || name, onPress }, name),
    };
});

jest.mock('swr', () => ({
    __esModule: true,
    default: jest.fn(() => ({ data: undefined, error: undefined, isLoading: false, mutate: jest.fn() })),
    SWRConfig: ({ children }: any) => children,
}));

jest.mock('swr/infinite', () => ({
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

jest.mock('react-native/Libraries/Share/Share', () => ({
    __esModule: true,
    default: {
        share: jest.fn(() => Promise.resolve({ action: 'sharedAction' })),
    },
}));

global.console = {
    ...console,
    warn: jest.fn(),
    error: jest.fn(),
};
