import { Pressable, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { router } from 'expo-router';
import { Screen } from '@/components/ui/screen';
import { Text } from '@/components/ui/text';
import { Icon } from '@/components/ui/icon';
import { Card } from '@/components/ui/card';
import { IconTile } from '@/components/ui/icon-tile';
import { colors, radius } from '@/theme/tokens';

export default function ScanResult() {
  const insets = useSafeAreaInsets();
  return (
    <View style={{ flex: 1, backgroundColor: colors.pageBg }}>
      <View style={{ backgroundColor: colors.card, paddingTop: insets.top + 8, paddingBottom: 12, paddingHorizontal: 16, borderBottomWidth: 1, borderBottomColor: colors.border, flexDirection: 'row', alignItems: 'center', gap: 12 }}>
        <Pressable onPress={() => router.back()} hitSlop={8} style={{ width: 36, height: 36, borderRadius: 18, backgroundColor: colors.tintSlate, alignItems: 'center', justifyContent: 'center' }}>
          <Icon name="chevron-left" size={22} color={colors.textPrimary} />
        </Pressable>
        <Text variant="h1" style={{ flex: 1 }}>
          Barcode Matched
        </Text>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: colors.tintSlate, borderRadius: radius.pill, paddingHorizontal: 12, paddingVertical: 8 }}>
          <Icon name="rotate-ccw" size={14} color={colors.textSecondary} />
          <Text variant="captionStrong">Rescan</Text>
        </View>
      </View>

      <Screen scroll contentStyle={{ padding: 16, gap: 16, paddingTop: 16 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: colors.card, borderWidth: 1, borderColor: colors.border, borderRadius: radius.pill, paddingHorizontal: 16, height: 46 }}>
          <Icon name="search" size={18} color={colors.textTertiary} />
          <Text variant="body">Search by name or SKU...</Text>
        </View>

        <Card padded={false} elevated style={{ overflow: 'hidden' }}>
          <View style={{ backgroundColor: colors.tintEmerald, paddingHorizontal: 16, paddingVertical: 10, flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            <Icon name="check-circle" size={16} color={colors.emerald700} />
            <Text variant="captionStrong" color={colors.emerald700}>
              Barcode Match
            </Text>
          </View>
          <View style={{ padding: 16, gap: 14 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
              <IconTile icon="shopping-bag" bg={colors.tintOrange} tint={colors.orange} size={52} iconSize={24} />
              <View style={{ flex: 1 }}>
                <Text variant="bodyStrong">Floral Kurti Set</Text>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 4 }}>
                  <Text variant="caption">KRT-001</Text>
                  <Pill label="Kurtis" />
                  <Pill label="24 pcs" />
                </View>
              </View>
            </View>
            <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: 20, borderTopWidth: 1, borderTopColor: colors.border, paddingTop: 12 }}>
              <View>
                <Text variant="caption">Cost</Text>
                <Text variant="amount">₹1,000</Text>
              </View>
              <View>
                <Text variant="caption">Sell</Text>
                <Text variant="amount" color={colors.teal}>
                  ₹1,750
                </Text>
              </View>
              <Pill label="+75%" />
              <View style={{ flex: 1, alignItems: 'flex-end' }}>
                <Pressable onPress={() => router.push('/variant-select')} style={{ flexDirection: 'row', alignItems: 'center', gap: 4, backgroundColor: colors.tintTeal, borderRadius: radius.pill, paddingHorizontal: 14, paddingVertical: 8 }}>
                  <Icon name="plus" size={14} color={colors.teal} />
                  <Text variant="captionStrong" color={colors.teal}>
                    Size
                  </Text>
                </Pressable>
              </View>
            </View>
          </View>
        </Card>

        <Card style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
          <IconTile icon="refresh-cw" bg={colors.tintSlate} tint={colors.textSecondary} size={40} />
          <View style={{ flex: 1 }}>
            <Text variant="bodyStrong">Not what you scanned?</Text>
            <Text variant="caption">Try rescanning with better lighting, or search above</Text>
          </View>
          <Pressable onPress={() => router.back()} style={{ backgroundColor: colors.tintTeal, borderRadius: radius.pill, paddingHorizontal: 14, paddingVertical: 8 }}>
            <Text variant="captionStrong" color={colors.teal}>
              Rescan
            </Text>
          </Pressable>
        </Card>

        <Text variant="caption" style={{ textAlign: 'center', marginTop: 8 }}>
          Tap Add on a product above, then bill or add to cart
        </Text>
      </Screen>
    </View>
  );
}

function Pill({ label }: { label: string }) {
  return (
    <View style={{ backgroundColor: colors.tintTeal, borderRadius: radius.pill, paddingHorizontal: 10, paddingVertical: 3 }}>
      <Text variant="captionStrong" color={colors.teal}>
        {label}
      </Text>
    </View>
  );
}
