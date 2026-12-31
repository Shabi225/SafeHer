export type ThemeMode = "light" | "dark";

export const lightColors = {
  // Main brand colors
  primary: "#E63950",
  primaryLight: "#FFF0F2",

  // Backgrounds
  background: "#F8F8FA",
  surface: "#FFFFFF",
  surfaceAlt: "#FAFAFC",
  surfaceMuted: "#F5F5F7",
  darkSurface: "#17171C",

  // Text
  text: "#17171C",
  mutedText: "#777780",
  white: "#FFFFFF",

  // Borders
  border: "#E6E6EA",

  // Status colors
  success: "#2E9B62",
  warning: "#E5A23C",
  danger: "#D92D3F",

  // Utility
  transparent: "transparent",
};

export const darkColors: typeof lightColors = {
  // Main brand colors
  primary: "#FF4D64",
  primaryLight: "#33161B",

  // Backgrounds
  background: "#0F0F13",
  surface: "#1A1A22",
  surfaceAlt: "#22222C",
  surfaceMuted: "#262632",
  darkSurface: "#2D2D3A",

  // Text
  text: "#F4F4F6",
  mutedText: "#A1A1AD",
  white: "#FFFFFF",

  // Borders
  border: "#2E2E3A",

  // Status colors
  success: "#39B976",
  warning: "#F0B04D",
  danger: "#FF5263",

  // Utility
  transparent: "transparent",
};

export type AppColors = typeof lightColors;

export const colors = lightColors;

export const spacing = {
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 20,
  xxl: 24,
  xxxl: 32,
};

export const radius = {
  sm: 8,
  md: 12,
  lg: 16,
  xl: 20,
  xxl: 24,
  round: 999,
};

export const typography = {
  headingLarge: 36,
  headingMedium: 28,
  headingSmall: 21,

  bodyLarge: 16,
  body: 14,
  bodySmall: 12,

  caption: 10,
};

export const shadows = {
  card: {
    shadowColor: "#000000",
    shadowOffset: {
      width: 0,
      height: 4,
    },
    shadowOpacity: 0.06,
    shadowRadius: 12,
    elevation: 3,
  },

  sos: {
    shadowColor: "#E63950",
    shadowOffset: {
      width: 0,
      height: 8,
    },
    shadowOpacity: 0.3,
    shadowRadius: 18,
    elevation: 8,
  },
};
