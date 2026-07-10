import { View } from 'react-native';
import { radius } from '@/theme/tokens';
import { Icon, type IconProps } from './icon';

export interface IconTileProps {
  icon: string;
  family?: IconProps['family'];
  bg: string;
  tint: string;
  size?: number;
  iconSize?: number;
  rounded?: number;
}

/** Colored rounded square holding a line icon — quick actions, list rows, avatars. */
export function IconTile({ icon, family, bg, tint, size = 40, iconSize, rounded = radius.md }: IconTileProps) {
  return (
    <View
      style={{
        width: size,
        height: size,
        borderRadius: rounded,
        borderCurve: 'continuous',
        backgroundColor: bg,
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      <Icon name={icon} family={family} size={iconSize ?? Math.round(size * 0.5)} color={tint} />
    </View>
  );
}
