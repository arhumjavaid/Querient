import { Platform } from 'react-native';

// Light and dark palettes. Keys are shared; components read them through `colors`.
export const palettes = {
  light: {
    primary: '#2563EB', secondary: '#7C3AED', accent: '#EA580C',
    background: '#F8FAFC', card: '#FFFFFF', cardShadow: 'rgba(15, 23, 42, 0.06)',
    text: '#0F172A', textSecondary: '#64748B', muted: '#64748B', placeholder: '#94A3B8',
    border: '#E2E8F0', inputBorder: '#E2E8F0', inputBg: '#F1F5F9',
    button: '#2563EB', buttonText: '#FFFFFF', buttonSecondary: '#F1F5F9', buttonSecondaryText: '#2563EB',
    success: '#16A34A', warning: '#D97706', error: '#DC2626', info: '#2563EB',
    agentBubble: '#2563EB', customerBubble: '#F1F5F9', agentText: '#FFFFFF', customerText: '#0F172A',
    tabBarActive: '#2563EB', tabBarInactive: '#64748B', tabBarBackground: '#FFFFFF',
    online: '#16A34A', offline: '#94A3B8', away: '#D97706',
    // Added for the redesign
    sidebar: '#F1F5F9', hover: '#E8EDF4', activeText: '#1D4ED8', overlay: 'rgba(15, 23, 42, 0.45)',
    primarySoft: '#E0EAFF', successSoft: '#DCFCE7', warningSoft: '#FEF3C7', errorSoft: '#FEE2E2',
    borderSoft: '#EEF2F6', aiBubble: '#F3EEFF', aiText: '#6D28D9', noteBg: '#FEF7E0', noteBorder: '#E8C766',
  },
  dark: {
    primary: '#3B82F6', secondary: '#A78BFA', accent: '#FB923C',
    background: '#0B1120', card: '#111827', cardShadow: 'rgba(0, 0, 0, 0.4)',
    text: '#E5E9F0', textSecondary: '#8A97AB', muted: '#8A97AB', placeholder: '#5B6678',
    border: '#1F2A3C', inputBorder: '#263247', inputBg: '#0E1525',
    button: '#3B82F6', buttonText: '#FFFFFF', buttonSecondary: '#18223A', buttonSecondaryText: '#93C5FD',
    success: '#22C55E', warning: '#F59E0B', error: '#EF4444', info: '#60A5FA',
    agentBubble: '#3B82F6', customerBubble: '#1A2336', agentText: '#FFFFFF', customerText: '#E5E9F0',
    tabBarActive: '#93C5FD', tabBarInactive: '#8A97AB', tabBarBackground: '#111827',
    online: '#22C55E', offline: '#5B6678', away: '#F59E0B',
    sidebar: '#0E1525', hover: '#18223A', activeText: '#93C5FD', overlay: 'rgba(0, 0, 0, 0.6)',
    primarySoft: '#172A4A', successSoft: '#12301F', warningSoft: '#33270C', errorSoft: '#3A1616',
    borderSoft: '#1A2335', aiBubble: '#221A3D', aiText: '#C4B5FD', noteBg: '#2A2412', noteBorder: '#6B5A1E',
  },
};

// On web every color is a CSS variable, so switching `data-theme` on <html> re-themes
// all StyleSheets at once. Native has no CSS variables and stays on the light palette.
const isWeb = Platform.OS === 'web';
export const colors = isWeb
  ? Object.fromEntries(Object.keys(palettes.light).map((k) => [k, `var(--c-${k})`]))
  : { ...palettes.light };

export const themeCss = () => {
  const vars = (p) => Object.entries(p).map(([k, v]) => `--c-${k}:${v};`).join('');
  return `:root{${vars(palettes.light)}color-scheme:light}:root[data-theme="dark"]{${vars(palettes.dark)}color-scheme:dark}`;
};

// Soft background to pair with a status color, e.g. a badge: { backgroundColor: tint(colors.error) }.
export const tint = (color) =>
  ({
    [colors.primary]: colors.primarySoft,
    [colors.info]: colors.primarySoft,
    [colors.success]: colors.successSoft,
    [colors.warning]: colors.warningSoft,
    [colors.error]: colors.errorSoft,
  })[color] || colors.inputBg;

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

