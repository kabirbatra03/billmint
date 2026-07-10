import { Pressable, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { router } from 'expo-router';
import { Screen } from '@/components/ui/screen';
import { Text } from '@/components/ui/text';
import { Icon } from '@/components/ui/icon';
import { Card, GradientCard } from '@/components/ui/card';
import { IconTile } from '@/components/ui/icon-tile';
import { colors, gradients, radius } from '@/theme/tokens';
import { moreItems } from '@/data/mock';
import { useProfile } from '@/hooks/use-profile';

export default function More() {
  const insets = useSafeAreaInsets();
  const { data: profile } = useProfile();
  const owner = profile?.owner_name || 'Owner';
  const shopName = profile?.shop_name || 'Your Shop';
  const initial = owner.charAt(0).toUpperCase();
  return (
    <Screen tabBarInset contentStyle={{ paddingTop: 0 }}>
      <View style={{ backgroundColor: colors.card, paddingTop: insets.top + 12, paddingBottom: 16, paddingHorizontal: 20, borderBottomWidth: 1, borderBottomColor: colors.border }}>
        <Text variant="title">More</Text>
        <Text variant="body">Features &amp; settings</Text>
      </View>

      <View style={{ padding: 16, gap: 16 }}>
        {/* Profile card */}
        <Pressable onPress={() => router.push('/settings')}>
          <GradientCard colors={gradients.ai} angle={150} style={{ padding: 16, borderWidth: 1, borderColor: colors.tintTeal, flexDirection: 'row', alignItems: 'center', gap: 14 }}>
            <View style={{ width: 52, height: 52, borderRadius: radius.md, borderCurve: 'continuous', backgroundColor: colors.teal, alignItems: 'center', justifyContent: 'center' }}>
              <Text variant="h1" color={colors.white}>
                {initial}
              </Text>
            </View>
            <View style={{ flex: 1 }}>
              <Text variant="h2">{owner}</Text>
              <Text variant="body">
                {shopName} · Free Plan
              </Text>
            </View>
            <Icon name="chevron-right" size={20} color={colors.textTertiary} />
          </GradientCard>
        </Pressable>

        {/* App theme */}
        <Card elevated style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
          <IconTile icon="droplet" bg={colors.tintTeal} tint={colors.teal} size={40} />
          <View style={{ flex: 1 }}>
            <Text variant="bodyStrong">App Theme</Text>
            <Text variant="caption">Mint Fresh</Text>
          </View>
          <View style={{ flexDirection: 'row', gap: 6, alignItems: 'center' }}>
            <Dot c={colors.teal} />
            <Dot c={colors.emerald} />
            <Dot c={colors.amber} />
            <Icon name="chevron-down" size={18} color={colors.textTertiary} />
          </View>
        </Card>

        {/* Feature list */}
        <Card elevated padded={false} style={{ overflow: 'hidden' }}>
          {moreItems.map((it, i) => (
            <Pressable key={it.id} onPress={() => router.push('/settings')}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, padding: 16, borderTopWidth: i === 0 ? 0 : 1, borderTopColor: colors.border }}>
                <IconTile icon={it.icon} family={it.family} bg={it.tintBg} tint={it.tint} size={40} />
                <View style={{ flex: 1 }}>
                  <Text variant="bodyStrong">{it.title}</Text>
                  <Text variant="caption">{it.subtitle}</Text>
                </View>
                <Icon name="chevron-right" size={18} color={colors.textTertiary} />
              </View>
            </Pressable>
          ))}
        </Card>

        <Text variant="caption" style={{ textAlign: 'center', marginTop: 4 }}>
          BillMint v1.0 · Free for 1st year
        </Text>
      </View>
    </Screen>
  );
}

function Dot({ c }: { c: string }) {
  return <View style={{ width: 12, height: 12, borderRadius: 6, backgroundColor: c }} />;
}
