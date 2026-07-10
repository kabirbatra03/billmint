/**
 * BillMint design tokens — extracted verbatim from the Figma
 * "Inventory Management App Design" file. Custom brand system
 * (Tailwind slate + teal/emerald). Light mode only for the mock.
 */

export const colors = {
  // text
  textPrimary: '#0f172a', // slate-900
  textSecondary: '#64748b', // slate-500
  textTertiary: '#94a3b8', // slate-400

  // surfaces
  pageBg: '#f1f5f9', // slate-100
  card: '#ffffff',
  border: 'rgba(15,23,42,0.08)',
  borderStrong: 'rgba(15,23,42,0.12)',

  // brand
  teal: '#0d9488', // teal-600 (primary)
  teal700: '#0f766e',
  teal800: '#115e59',
  emerald: '#059669',
  emerald700: '#007a55',

  // tints (icon tiles / soft backgrounds)
  tintTeal: '#ccfbf1',
  tintTealSoft: '#f0fdfa',
  tintGreen: '#f0fdf4',
  tintEmerald: '#ecfdf5',
  tintOrange: '#fff7ed',
  tintAmber: '#fffbeb',
  tintSlate: '#f1f5f9',
  tintIndigo: '#eef2ff',
  tintPurple: '#faf5ff',
  tintSky: '#f0f9ff',

  // alert / status
  alertBg: '#fef2f2',
  alertBorder: '#ffe2e2',
  alertTitle: '#9f0712',
  alertText: '#fb2c36',

  // badges
  paidBg: '#ecfdf5',
  paidText: '#007a55',
  sentBg: '#f0f9ff',
  sentText: '#0069a8',
  lowStockBg: '#fef2f2',
  lowStockText: '#fb2c36',

  // accents used in icons
  orange: '#f97316',
  amber: '#f59e0b',
  indigo: '#6366f1',
  purple: '#a855f7',
  sky: '#0ea5e9',
  rose: '#f43f5e',

  white: '#ffffff',
  black: '#000000',
} as const;

export const gradients = {
  // Today's revenue card
  revenue: ['#0d9488', '#059669'] as const,
  revenueAngle: 152,
  // AI assistant card
  ai: ['#f0fdf4', '#ecfdf5'] as const,
  aiAngle: 159,
  // profile card (More screen)
  profile: ['#0d9488', '#059669'] as const,
} as const;

export const fonts = {
  regular: 'PlusJakartaSans_400Regular',
  medium: 'PlusJakartaSans_500Medium',
  semibold: 'PlusJakartaSans_600SemiBold',
  bold: 'PlusJakartaSans_700Bold',
} as const;

export const radius = {
  sm: 8,
  md: 12,
  lg: 16,
  xl: 20,
  pill: 9999,
} as const;

export const spacing = {
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 20,
  xxl: 24,
} as const;

export const shadow = {
  card: {
    boxShadow: '0 1px 3px rgba(15,23,42,0.06)',
  },
  raised: {
    boxShadow: '0 6px 16px rgba(13,148,136,0.35)',
  },
} as const;
