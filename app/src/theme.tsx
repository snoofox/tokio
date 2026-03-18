import { createTheme } from "@shopify/restyle";

const palette = {
  pink: "#FF006E",
  pinkLight: "#FF4D94",
  pinkLighter: "#FFF0F6",
  pinkDark: "#D6005C",

  yellow: "#FFBE0B",
  blue: "#3A86FF",
  green: "#06FFA5",

  white: "#FFFFFF",
  black: "#000000",
  offWhite: "#FAFAFA",
  offBlack: "#0A0A0A",
  gray50: "#F5F5F5",
  gray100: "#E5E5E5",
  gray200: "#D4D4D4",
  gray300: "#A3A3A3",
  gray400: "#737373",
  gray500: "#525252",
  gray600: "#404040",
  gray700: "#262626",
  gray800: "#171717",
  gray900: "#0F0F0F",

  error: "#FF006E",
  warning: "#FFBE0B",
  success: "#06FFA5",
  info: "#3A86FF",

  transparent: "transparent",
};

const theme = createTheme({
  colors: {
    background: palette.offWhite,
    foreground: palette.black,
    card: palette.white,
    cardForeground: palette.black,
    popover: palette.white,
    popoverForeground: palette.black,

    primary: palette.pink,
    primaryForeground: palette.white,

    secondary: palette.yellow,
    secondaryForeground: palette.black,

    muted: palette.gray100,
    mutedForeground: palette.gray500,

    accent: palette.pinkLighter,
    accentForeground: palette.pink,

    destructive: palette.error,
    destructiveForeground: palette.white,

    border: palette.gray200,
    input: palette.gray50,
    ring: palette.pink,
    shadow: palette.black,

    blue: palette.blue,
    green: palette.green,
    yellow: palette.yellow,

    white: palette.white,
    black: palette.black,
    transparent: palette.transparent,
    overlay: "rgba(0, 0, 0, 0.5)",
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
      fontFamily: "Poppins_400Regular",
      color: "foreground",
      fontSize: 16,
      lineHeight: 24,
      includeFontPadding: false,
      textAlignVertical: "center",
    },
    header: {
      fontFamily: "Poppins_900Black",
      fontSize: 32,
      lineHeight: 38,
      color: "foreground",
      letterSpacing: -1,
      includeFontPadding: false,
      textAlignVertical: "center",
    },
    subheader: {
      fontFamily: "Poppins_800ExtraBold",
      fontSize: 24,
      lineHeight: 30,
      color: "foreground",
      letterSpacing: -0.5,
      includeFontPadding: false,
      textAlignVertical: "center",
    },
    body: {
      fontFamily: "Poppins_400Regular",
      fontSize: 16,
      lineHeight: 24,
      color: "foreground",
      includeFontPadding: false,
      textAlignVertical: "center",
    },
    bodyMedium: {
      fontFamily: "Poppins_500Medium",
      fontSize: 16,
      lineHeight: 24,
      color: "foreground",
      includeFontPadding: false,
      textAlignVertical: "center",
    },
    bodySemiBold: {
      fontFamily: "Poppins_600SemiBold",
      fontSize: 16,
      lineHeight: 24,
      color: "foreground",
      includeFontPadding: false,
      textAlignVertical: "center",
    },
    bodyBold: {
      fontFamily: "Poppins_700Bold",
      fontSize: 16,
      lineHeight: 24,
      color: "foreground",
      includeFontPadding: false,
      textAlignVertical: "center",
    },
    bodyExtraBold: {
      fontFamily: "Poppins_800ExtraBold",
      fontSize: 16,
      lineHeight: 24,
      color: "foreground",
      includeFontPadding: false,
      textAlignVertical: "center",
    },
    caption: {
      fontFamily: "Poppins_400Regular",
      fontSize: 14,
      lineHeight: 20,
      color: "mutedForeground",
      includeFontPadding: false,
      textAlignVertical: "center",
    },
    captionMedium: {
      fontFamily: "Poppins_500Medium",
      fontSize: 14,
      lineHeight: 20,
      color: "mutedForeground",
      includeFontPadding: false,
      textAlignVertical: "center",
    },
    captionSemiBold: {
      fontFamily: "Poppins_600SemiBold",
      fontSize: 14,
      lineHeight: 20,
      color: "mutedForeground",
      includeFontPadding: false,
      textAlignVertical: "center",
    },
    captionBold: {
      fontFamily: "Poppins_700Bold",
      fontSize: 14,
      lineHeight: 20,
      color: "mutedForeground",
      includeFontPadding: false,
      textAlignVertical: "center",
    },
    captionExtraBold: {
      fontFamily: "Poppins_800ExtraBold",
      fontSize: 14,
      lineHeight: 20,
      color: "mutedForeground",
      includeFontPadding: false,
      textAlignVertical: "center",
    },
    buttonLabel: {
      fontFamily: "Poppins_700Bold",
      fontSize: 16,
      color: "primaryForeground",
      letterSpacing: 0,
      includeFontPadding: false,
      textAlignVertical: "center",
    },
  },
  borderRadii: {
    none: 0,
    s: 4,
    m: 8,
    l: 12,
    xl: 16,
    full: 9999,
  },
});

export type Theme = typeof theme;

export const darkTheme: Theme = {
  ...theme,
  colors: {
    ...theme.colors,
    background: palette.offBlack,
    foreground: palette.white,
    card: palette.gray900,
    cardForeground: palette.white,
    popover: palette.gray900,
    popoverForeground: palette.white,

    primary: palette.pink,
    primaryForeground: palette.white,

    secondary: palette.yellow,
    secondaryForeground: palette.black,

    muted: palette.gray800,
    mutedForeground: palette.gray400,

    accent: palette.gray800,
    accentForeground: palette.white,

    destructive: palette.error,
    destructiveForeground: palette.white,

    border: palette.gray700,
    input: palette.gray900,
    ring: palette.pink,
    shadow: palette.white,

    blue: palette.blue,
    green: palette.green,
    yellow: palette.yellow,

    white: palette.white,
    black: palette.black,
    transparent: palette.transparent,
    overlay: "rgba(0, 0, 0, 0.5)",
  },
};

export default theme;
