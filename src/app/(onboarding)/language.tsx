import { Pressable, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { router } from 'expo-router';
import { Text } from '@/components/ui/text';
import { colors, radius } from '@/theme/tokens';
import { languages } from '@/data/mock';

export default function Language() {
  const insets = useSafeAreaInsets();
  return (
    <View style={{ flex: 1, backgroundColor: colors.white, paddingTop: insets.top, paddingBottom: insets.bottom, paddingHorizontal: 32 }}>
      <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', gap: 8 }}>
        <View style={{ width: 80, height: 80, borderRadius: 24, borderCurve: 'continuous', backgroundColor: colors.teal, alignItems: 'center', justifyContent: 'center', marginBottom: 16 }}>
          <Text variant="title" color={colors.white} style={{ fontSize: 34 }}>
            B
          </Text>
        </View>
        <Text variant="title">BillMint</Text>
        <Text variant="body" style={{ fontSize: 15 }}>
          Inventory · Billing · Growth
        </Text>

        <View style={{ alignItems: 'center', marginTop: 40, gap: 2 }}>
          <Text variant="h2">Choose your language</Text>
          <Text variant="body">अपनी भाषा चुनें</Text>
        </View>

        <View style={{ flexDirection: 'row', gap: 16, marginTop: 24 }}>
          {languages.map((l) => (
            <Pressable
              key={l.id}
              onPress={() => router.push('/intro')}
              style={{ width: 140, height: 150, backgroundColor: colors.white, borderWidth: 1, borderColor: colors.border, borderRadius: radius.xl, borderCurve: 'continuous', alignItems: 'center', justifyContent: 'center', gap: 10, boxShadow: '0 4px 14px rgba(15,23,42,0.06)' }}
            >
              <Text style={{ fontSize: 40 }}>{l.flag}</Text>
              <View style={{ alignItems: 'center' }}>
                <Text variant="h2">{l.label}</Text>
                {l.label !== l.native ? <Text variant="caption">{l.native}</Text> : null}
              </View>
            </Pressable>
          ))}
        </View>
      </View>

      <Text variant="caption" style={{ textAlign: 'center', marginBottom: 8 }}>
        You can change this anytime in Settings · Settings में बदलें
      </Text>
    </View>
  );
}
