import type { Config } from 'tailwindcss';

const config: Config = {
  content: ['./app/**/*.{js,jsx,ts,tsx}', './components/**/*.{js,jsx,ts,tsx}'],
  presets: [require('nativewind/preset')],
  theme: {
    extend: {
      fontFamily: {
        sans: ['PlusJakartaSans_400Regular'],
        medium: ['PlusJakartaSans_500Medium'],
        semibold: ['PlusJakartaSans_600SemiBold'],
        bold: ['PlusJakartaSans_700Bold'],
      },
      colors: {
        primary: {
          DEFAULT: '#0d9488',
          foreground: '#ffffff',
          light: '#ccfbf1',
          dark: '#0f766e',
        },
        secondary: {
          DEFAULT: '#64748b',
          foreground: '#ffffff',
        },
        background: '#f8fafc',
        foreground: '#0f172a',
        muted: {
          DEFAULT: '#f1f5f9',
          foreground: '#64748b',
        },
        border: 'rgba(15,23,42,0.08)',
        card: {
          DEFAULT: '#ffffff',
          foreground: '#0f172a',
        },
        destructive: {
          DEFAULT: '#dc2626',
          foreground: '#ffffff',
          light: '#fef2f2',
        },
        success: {
          DEFAULT: '#16a34a',
          foreground: '#ffffff',
          light: '#f0fdf4',
        },
        warning: {
          DEFAULT: '#d97706',
          foreground: '#0f172a',
          light: '#fffbeb',
        },
        'accent-yellow': '#fef3c7',
        'accent-orange': '#fff7ed',
      },
      borderRadius: {
        '2xl': '16px',
        '3xl': '24px',
      },
    },
  },
  plugins: [],
};

export default config;
