import Feather from '@expo/vector-icons/Feather';
import Ionicons from '@expo/vector-icons/Ionicons';
import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { colors } from '@/theme/tokens';

type Family = 'feather' | 'ion' | 'mci';

export interface IconProps {
  name: string;
  family?: Family;
  size?: number;
  color?: string;
}

/**
 * Thin-line icons matching the Figma (Lucide/Feather aesthetic).
 * Feather is the default; Ionicons / MaterialCommunityIcons for the
 * handful of glyphs Feather lacks (sparkles, barcode, etc.).
 */
export function Icon({ name, family = 'feather', size = 20, color = colors.textPrimary }: IconProps) {
  if (family === 'ion') return <Ionicons name={name as any} size={size} color={color} />;
  if (family === 'mci') return <MaterialCommunityIcons name={name as any} size={size} color={color} />;
  return <Feather name={name as any} size={size} color={color} />;
}
