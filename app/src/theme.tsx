import { createTheme } from "@shopify/restyle";

const palette = {
  pink: "#EC4899",
  pinkLight: "#F472B6",
  pinkDark: "#DB2777",

  white: "#FFFFFF",
  black: "#000000",
  gray50: "#F9FAFB",
  gray100: "#F3F4F6",
  gray200: "#E5E7EB",
  gray300: "#D1D5DB",
  gray400: "#9CA3AF",
  gray500: "#6B7280",
  gray600: "#4B5563",
  gray700: "#374151",
  gray800: "#1F2937",
  gray900: "#111827",
  gray950: "#030712",

  error: "#EF4444",
  warning: "#F59E0B",
  success: "#10B981",
  info: "#3B82F6",

  transparent: "transparent",
};

const theme = createTheme({
  colors: {
    background: palette.white,
    foreground: palette.gray900,
    card: palette.white,
    cardForeground: palette.gray900,
    popover: palette.white,
    popoverForeground: palette.gray900,

    primary: palette.pink,
    primaryForeground: palette.white,

    secondary: palette.gray100,
    secondaryForeground: palette.gray900,

    muted: palette.gray100,
    mutedForeground: palette.gray500,

    accent: palette.gray100,
    accentForeground: palette.gray900,

    destructive: palette.error,
    destructiveForeground: palette.white,

    border: palette.gray200,
    input: palette.gray200,
    ring: palette.pink,

    white: palette.white,
    transparent: palette.transparent,
  },
  spacing: {
    xs: 4,
    s: 8,
    m: 16,
    l: 24,
    xl: 40,
    xxl: 64,
    "-s": -8,
    "-m": -16,
    none: 0,
  },
  breakpoints: {
    phone: 0,
    tablet: 768,
  },
  textVariants: {
    defaults: {
      color: "foreground",
      fontSize: 16,
      lineHeight: 24,
    },
    header: {
      fontWeight: "bold",
      fontSize: 32,
      lineHeight: 40,
      color: "foreground",
      letterSpacing: -0.5,
    },
    subheader: {
      fontWeight: "600",
      fontSize: 24,
      lineHeight: 32,
      color: "foreground",
    },
    body: {
      fontSize: 16,
      lineHeight: 26,
      color: "foreground",
    },
    caption: {
      fontSize: 12,
      lineHeight: 18,
      color: "mutedForeground",
    },
    buttonLabel: {
      fontSize: 16,
      fontWeight: "600",
      color: "primaryForeground",
      letterSpacing: 0.5,
    },
  },
  borderRadii: {
    none: 0,
    s: 4,
    m: 8,
    l: 12,
    xl: 20,
    full: 9999,
  },
});

export type Theme = typeof theme;

export const darkTheme: Theme = {
  ...theme,
  colors: {
    ...theme.colors,
    background: palette.gray950,
    foreground: palette.gray50,
    card: palette.gray900,
    cardForeground: palette.gray50,
    popover: palette.gray900,
    popoverForeground: palette.gray50,

    primary: palette.pink,
    primaryForeground: palette.white,

    secondary: palette.gray800,
    secondaryForeground: palette.gray50,

    muted: palette.gray800,
    mutedForeground: palette.gray400,

    accent: palette.gray800,
    accentForeground: palette.gray50,

    destructive: palette.error,
    destructiveForeground: palette.white,

    border: palette.gray800,
    input: palette.gray800,
    ring: palette.pink,

    white: palette.white,
    transparent: palette.transparent,
  },
};

export default theme;
