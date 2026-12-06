import { Platform } from 'react-native';

// One light palette (Ink and teal). Components read it through `colors`; on web every color is a CSS variable.
export const palette = {
  primary: '#17736F', background: '#F8F8F8', card: '#FFFFFF',
  text: '#01040D', textSecondary: '#55605F', placeholder: '#6B7675',
  border: '#E3E8E7', inputBorder: '#D3DCDB', inputBg: '#F1F4F4', borderSoft: '#EEF2F1',
  button: '#17736F', buttonText: '#FFFFFF',
  success: '#15803D', warning: '#B45309', error: '#B42318',
  successSoft: '#DCFCE7', warningSoft: '#FEF3C7', errorSoft: '#FDECEA',
  primarySoft: '#E3F1F0', activeText: '#0E4F4C', hover: '#EEF2F1',
  agentBubble: '#17736F', agentText: '#FFFFFF', customerBubble: '#EEF2F1', customerText: '#01040D',
  aiBubble: '#E3F1F0', aiText: '#0E4F4C',
  // Brand: ink for the auth panel, teal for accents (never under text), bronze for the logo only.
  ink: '#042326', inkText: '#F8F8F8', inkMuted: '#9FB8B6', brandTeal: '#1F928D', bronze: '#B47C3A',
};

const isWeb = Platform.OS === 'web';
export const colors = isWeb
  ? Object.fromEntries(Object.keys(palette).map((k) => [k, `var(--c-${k})`]))
  : { ...palette };

export const themeCss = () => `:root{${Object.entries(palette).map(([k, v]) => `--c-${k}:${v};`).join('')}color-scheme:light}`;

export const fonts = {
  heading: "'Space Grotesk', Inter, -apple-system, 'Segoe UI', sans-serif",
  body: "Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif",
  mono: "'IBM Plex Mono', ui-monospace, Menlo, monospace",
};

export const spacing = {
  xs: 4,
  sm: 8,
  md: 16,
  lg: 24,
  xl: 32,
  xxl: 48,
};

export const borderRadius = {
  sm: 8,
  md: 12,
  lg: 16,
  xl: 20,
  full: 9999,
};

export const shadows = {
  sm: {
    boxShadow: '0px 1px 2px rgba(0, 0, 0, 0.1)',
    elevation: 2,
  },
  md: {
    boxShadow: '0px 2px 4px rgba(0, 0, 0, 0.1)',
    elevation: 4,
  },
  lg: {
    boxShadow: '0px 4px 8px rgba(0, 0, 0, 0.1)',
    elevation: 8,
  },
};

export const typography = {
  h1: {
    fontSize: 32,
    fontWeight: '700',
    lineHeight: 40,
  },
  h2: {
    fontSize: 28,
    fontWeight: '600',
    lineHeight: 36,
  },
  h3: {
    fontSize: 24,
    fontWeight: '600',
    lineHeight: 32,
  },
  h4: {
    fontSize: 20,
    fontWeight: '600',
    lineHeight: 28,
  },
  body: {
    fontSize: 16,
    fontWeight: '400',
    lineHeight: 24,
  },
  bodySmall: {
    fontSize: 14,
    fontWeight: '400',
    lineHeight: 20,
  },
  caption: {
    fontSize: 12,
    fontWeight: '400',
    lineHeight: 16,
  },
};

// Responsive breakpoints
export const breakpoints = {
  mobile: 768,
  tablet: 1024,
  desktop: 1200,
};

// Responsive utilities
export const responsive = {
  isMobile: (width) => width < breakpoints.mobile,
  isTablet: (width) => width >= breakpoints.mobile && width < breakpoints.tablet,
  isDesktop: (width) => width >= breakpoints.tablet,
};

