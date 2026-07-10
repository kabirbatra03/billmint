import { Pressable, type PressableProps, View } from 'react-native';
import { colors, radius } from '@/theme/tokens';
import { Text } from './text';
import { Icon } from './icon';

type Variant = 'primary' | 'secondary' | 'ghost';

export interface ButtonProps extends PressableProps {
  title: string;
  variant?: Variant;
  icon?: string;
  iconFamily?: 'feather' | 'ion' | 'mci';
  fullWidth?: boolean;
}

export function Button({ title, variant = 'primary', icon, iconFamily, fullWidth = true, style, ...rest }: ButtonProps) {
  const isPrimary = variant === 'primary';
  const isGhost = variant === 'ghost';
  const fg = isPrimary ? colors.white : isGhost ? colors.teal : colors.textPrimary;
  return (
    <Pressable
      {...rest}
      style={(state) => [
        {
          height: 52,
          borderRadius: radius.md,
          borderCurve: 'continuous',
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'center',
          gap: 8,
          paddingHorizontal: 20,
          alignSelf: fullWidth ? 'stretch' : 'flex-start',
          backgroundColor: isPrimary ? colors.teal : isGhost ? 'transparent' : colors.card,
          borderWidth: variant === 'secondary' ? 1 : 0,
          borderColor: colors.border,
          opacity: typeof state === 'object' && 'pressed' in state && state.pressed ? 0.85 : 1,
        },
        typeof style === 'function' ? style(state) : style,
      ]}
    >
      {icon ? <Icon name={icon} family={iconFamily} size={18} color={fg} /> : null}
      <Text variant="bodyStrong" color={fg} style={{ fontSize: 15 }}>
        {title}
      </Text>
    </Pressable>
  );
}

/** Small circular icon button (header accessories). */
export function CircleButton({ icon, family, onPress, bg = colors.tintSlate, color = colors.textPrimary }: { icon: string; family?: 'feather' | 'ion' | 'mci'; onPress?: () => void; bg?: string; color?: string }) {
  return (
    <Pressable onPress={onPress} hitSlop={8} style={{ width: 36, height: 36, borderRadius: 18, backgroundColor: bg, alignItems: 'center', justifyContent: 'center' }}>
      <View>
        <Icon name={icon} family={family} size={18} color={color} />
      </View>
    </Pressable>
  );
}
