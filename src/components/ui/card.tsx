import { View, type ViewProps, type ViewStyle } from 'react-native';
import { colors, radius, shadow } from '@/theme/tokens';

export interface CardProps extends ViewProps {
  padded?: boolean;
  bordered?: boolean;
  elevated?: boolean;
}

export function Card({ padded = true, bordered = true, elevated = false, style, ...rest }: CardProps) {
  return (
    <View
      {...rest}
      style={[
        {
          backgroundColor: colors.card,
          borderRadius: radius.lg,
          borderCurve: 'continuous',
          padding: padded ? 16 : 0,
        },
        bordered && { borderWidth: 1, borderColor: colors.border },
        elevated && shadow.card,
        style,
      ]}
    />
  );
}

/** Linear-gradient surface using New-Arch experimental_backgroundImage. */
export function GradientCard({
  colors: stops,
  angle = 152,
  style,
  ...rest
}: ViewProps & { colors: readonly [string, string]; angle?: number }) {
  const bg = `linear-gradient(${angle}deg, ${stops[0]} 0%, ${stops[1]} 100%)`;
  return (
    <View
      {...rest}
      style={[
        {
          borderRadius: radius.lg,
          borderCurve: 'continuous',
          overflow: 'hidden',
          experimental_backgroundImage: bg,
        } as ViewStyle,
        style,
      ]}
    />
  );
}
