import { Text as RNText, type TextProps as RNTextProps } from 'react-native';
import { colors, fonts } from '@/theme/tokens';

type Variant =
  | 'overline' // 12 semibold uppercase, secondary
  | 'h1' // 20 bold — greeting
  | 'title' // 28 bold — screen titles
  | 'h2' // 18 bold
  | 'bodyStrong' // 14 semibold primary
  | 'body' // 14 regular secondary
  | 'caption' // 12 regular secondary
  | 'captionStrong' // 12 semibold
  | 'amount' // 14 bold primary
  | 'display'; // 30 bold — revenue

const VARIANTS: Record<Variant, { fontFamily: string; fontSize: number; lineHeight: number; color: string; letterSpacing?: number; textTransform?: 'uppercase' }> = {
  overline: { fontFamily: fonts.semibold, fontSize: 12, lineHeight: 16, color: colors.textSecondary, letterSpacing: 0.5, textTransform: 'uppercase' },
  h1: { fontFamily: fonts.bold, fontSize: 20, lineHeight: 28, color: colors.textPrimary },
  title: { fontFamily: fonts.bold, fontSize: 28, lineHeight: 34, color: colors.textPrimary },
  h2: { fontFamily: fonts.bold, fontSize: 18, lineHeight: 24, color: colors.textPrimary },
  bodyStrong: { fontFamily: fonts.semibold, fontSize: 14, lineHeight: 20, color: colors.textPrimary },
  body: { fontFamily: fonts.regular, fontSize: 14, lineHeight: 20, color: colors.textSecondary },
  caption: { fontFamily: fonts.regular, fontSize: 12, lineHeight: 16, color: colors.textSecondary },
  captionStrong: { fontFamily: fonts.semibold, fontSize: 12, lineHeight: 16, color: colors.textSecondary },
  amount: { fontFamily: fonts.bold, fontSize: 14, lineHeight: 20, color: colors.textPrimary },
  display: { fontFamily: fonts.bold, fontSize: 30, lineHeight: 36, color: colors.textPrimary },
};

export interface TextProps extends RNTextProps {
  variant?: Variant;
  color?: string;
}

export function Text({ variant = 'body', color, style, ...rest }: TextProps) {
  const base = VARIANTS[variant];
  return <RNText {...rest} style={[base, color ? { color } : null, style]} />;
}
