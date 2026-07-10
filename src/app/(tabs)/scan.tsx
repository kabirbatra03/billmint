import { useState } from 'react';
import { Pressable, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { router } from 'expo-router';
import { Text } from '@/components/ui/text';
import { Icon } from '@/components/ui/icon';
import { colors, radius } from '@/theme/tokens';
import { TAB_BAR_HEIGHT } from '@/components/ui/screen';

const DARK = '#0b1120';

export default function Scan() {
  const insets = useSafeAreaInsets();
  const [mode, setMode] = useState<'photo' | 'barcode'>('photo');
  return (
    <View style={{ flex: 1, backgroundColor: DARK, paddingTop: insets.top + 12 }}>
      {/* Title pill */}
      <View style={{ alignItems: 'center' }}>
        <View style={{ backgroundColor: 'rgba(255,255,255,0.08)', borderRadius: radius.pill, paddingHorizontal: 16, paddingVertical: 8 }}>
          <Text variant="bodyStrong" color={colors.white}>
            Scan Product
          </Text>
        </View>
      </View>

      {/* Mode toggle */}
      <View style={{ alignItems: 'center', marginTop: 20 }}>
        <View style={{ flexDirection: 'row', backgroundColor: 'rgba(255,255,255,0.08)', borderRadius: radius.pill, padding: 4 }}>
          <ModePill label="Photo" icon="camera" active={mode === 'photo'} onPress={() => setMode('photo')} />
          <ModePill label="Barcode" icon="maximize" active={mode === 'barcode'} onPress={() => setMode('barcode')} />
        </View>
      </View>

      {/* Viewfinder */}
      <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 32 }}>
        <View style={{ width: '100%', aspectRatio: 0.86, borderRadius: radius.xl, borderCurve: 'continuous', overflow: 'hidden', alignItems: 'center', justifyContent: 'center' }}>
          {/* faux camera preview */}
          <View style={{ ...StyleSheetAbsolute, backgroundColor: 'rgba(255,255,255,0.04)', flexDirection: 'row', flexWrap: 'wrap', padding: 16 }}>
            {Array.from({ length: 12 }).map((_, i) => (
              <View key={i} style={{ width: '25%', aspectRatio: 1, alignItems: 'center', justifyContent: 'center', opacity: 0.35 }}>
                <Text style={{ fontSize: 26 }}>{['👗', '🥻', '👚', '🧥'][i % 4]}</Text>
              </View>
            ))}
          </View>
          <Corners />
        </View>
        <Text variant="body" color={colors.white} style={{ textAlign: 'center', marginTop: 20, opacity: 0.8, paddingHorizontal: 16 }}>
          Point your camera at any product to identify it instantly
        </Text>
      </View>

      {/* Shutter */}
      <View style={{ alignItems: 'center', gap: 12, paddingBottom: TAB_BAR_HEIGHT + insets.bottom + 24 }}>
        <Pressable
          onPress={() => router.push('/scan-result')}
          style={{ width: 76, height: 76, borderRadius: 38, backgroundColor: colors.teal, alignItems: 'center', justifyContent: 'center', borderWidth: 4, borderColor: 'rgba(255,255,255,0.25)' }}
        >
          <Icon name="camera" size={30} color={colors.white} />
        </Pressable>
        <Text variant="caption" color={colors.white} style={{ opacity: 0.6 }}>
          Take Photo
        </Text>
        <Pressable onPress={() => router.push('/product-search')}>
          <Text variant="bodyStrong" color={colors.white} style={{ textDecorationLine: 'underline' }}>
            Search by name instead →
          </Text>
        </Pressable>
      </View>
    </View>
  );
}

const StyleSheetAbsolute = { position: 'absolute' as const, top: 0, left: 0, right: 0, bottom: 0 };

function ModePill({ label, icon, active, onPress }: { label: string; icon: string; active: boolean; onPress: () => void }) {
  return (
    <Pressable onPress={onPress} style={{ flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: active ? colors.white : 'transparent', borderRadius: radius.pill, paddingHorizontal: 16, paddingVertical: 8 }}>
      <Icon name={icon} size={16} color={active ? colors.textPrimary : 'rgba(255,255,255,0.7)'} />
      <Text variant="bodyStrong" color={active ? colors.textPrimary : 'rgba(255,255,255,0.7)'}>
        {label}
      </Text>
    </Pressable>
  );
}

function Corners() {
  const c = { position: 'absolute' as const, width: 28, height: 28, borderColor: colors.white };
  return (
    <>
      <View style={{ ...c, top: 12, left: 12, borderTopWidth: 3, borderLeftWidth: 3, borderTopLeftRadius: 10 }} />
      <View style={{ ...c, top: 12, right: 12, borderTopWidth: 3, borderRightWidth: 3, borderTopRightRadius: 10 }} />
      <View style={{ ...c, bottom: 12, left: 12, borderBottomWidth: 3, borderLeftWidth: 3, borderBottomLeftRadius: 10 }} />
      <View style={{ ...c, bottom: 12, right: 12, borderBottomWidth: 3, borderRightWidth: 3, borderBottomRightRadius: 10 }} />
    </>
  );
}
