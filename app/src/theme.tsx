import { createTheme } from "@shopify/restyle";

const palette = {
  clay: "#AD8B73",
  sand: "#CEAB93",
  beige: "#E3CAA5",
  cream: "#FFFBE9",
  deepEspresso: "#2C221C",
  mud: "#46362C",
  textBlack: "#29201B",
  white: "#FFFFFF",
  offWhite: "#FAFAFA",
  charcoal: "#1A1A1A",
  transparent: "transparent",
  error: "#EF4444", // Red color for errors
  warning: "#F59E0B", // Amber color for warnings
};

const theme = createTheme({
  colors: {
    mainBackground: palette.offWhite,
    cardPrimaryBackground: palette.white,
    cardSecondaryBackground: palette.cream,
    mainText: palette.textBlack,
    secondaryText: palette.clay,
    contrastText: palette.white,
    primary: palette.clay,
    secondary: palette.sand,
    muted: palette.beige,
    border: "rgba(206, 171, 147, 0.1)",
    white: palette.white,
    black: palette.textBlack,
    transparent: palette.transparent,
    error: palette.error,
    warning: palette.warning,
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
      color: "mainText",
      fontSize: 16,
      lineHeight: 24,
    },
    header: {
      fontWeight: "bold",
      fontSize: 32,
      lineHeight: 40,
      color: "mainText",
      letterSpacing: -0.5,
    },
    subheader: {
      fontWeight: "600",
      fontSize: 24,
      lineHeight: 32,
      color: "mainText",
    },
    body: {
      fontSize: 16,
      lineHeight: 26,
      color: "mainText",
    },
    caption: {
      fontSize: 12,
      lineHeight: 18,
      color: "secondaryText",
    },
    buttonLabel: {
      fontSize: 16,
      fontWeight: "600",
      color: "contrastText",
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
    mainBackground: palette.charcoal,
    cardPrimaryBackground: palette.deepEspresso,
    cardSecondaryBackground: palette.mud,
    mainText: palette.offWhite,
    secondaryText: palette.sand,
    contrastText: palette.charcoal,
    primary: palette.sand,
    secondary: palette.clay,
    muted: palette.mud,
    border: "rgba(173, 139, 115, 0.1)",
    white: palette.white,
    black: palette.textBlack,
  },
};

export default theme;
