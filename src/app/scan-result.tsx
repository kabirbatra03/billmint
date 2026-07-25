import { useState } from 'react';
import { ActivityIndicator, Pressable, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { router } from 'expo-router';
import { Image } from 'expo-image';
import { Screen } from '@/components/ui/screen';
import { Text } from '@/components/ui/text';
import { Icon } from '@/components/ui/icon';
import { Card } from '@/components/ui/card';
import { IconTile } from '@/components/ui/icon-tile';
import { colors, radius } from '@/theme/tokens';
import { formatPaise } from '@/lib/format';
import { productVisual } from '@/lib/product-display';
import { hasVariants, variantSellPaise } from '@/lib/variants';
import { useScan } from '@/providers/scan-provider';
import type { ScanMatch } from '@/hooks/use-scan';
import { useCart } from '@/providers/cart-provider';

export default function ScanResult() {
  const insets = useSafeAreaInsets();
  const { photoUri, result, pending, error } = useScan();

  // Never say "failed" — a miss here is normal (transient hiccup or simply no
  // confident match). Keep the header calm and reassuring in every state.
  const title = pending ? 'Identifying…' : 'Scan Results';

  return (
    <View style={{ flex: 1, backgroundColor: colors.pageBg }}>
      <View style={{ backgroundColor: colors.card, paddingTop: insets.top + 8, paddingBottom: 12, paddingHorizontal: 16, borderBottomWidth: 1, borderBottomColor: colors.border, flexDirection: 'row', alignItems: 'center', gap: 12 }}>
        <Pressable onPress={() => router.back()} hitSlop={8} style={{ width: 36, height: 36, borderRadius: 18, backgroundColor: colors.tintSlate, alignItems: 'center', justifyContent: 'center' }}>
          <Icon name="chevron-left" size={22} color={colors.textPrimary} />
        </Pressable>
        <Text variant="h1" style={{ flex: 1 }}>
          {title}
        </Text>
        <Pressable onPress={() => router.back()} style={{ flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: colors.tintSlate, borderRadius: radius.pill, paddingHorizontal: 12, paddingVertical: 8 }}>
          <Icon name="rotate-ccw" size={14} color={colors.textSecondary} />
          <Text variant="captionStrong">Rescan</Text>
        </Pressable>
      </View>

      <Screen scroll contentStyle={{ padding: 16, gap: 16, paddingTop: 16 }}>
        {/* Captured photo + what the model saw */}
        {photoUri ? (
          <Card padded={false} elevated style={{ overflow: 'hidden', flexDirection: 'row', alignItems: 'center', gap: 12 }}>
            <Image source={{ uri: photoUri }} style={{ width: 72, height: 88 }} contentFit="cover" />
            <View style={{ flex: 1, paddingVertical: 12, paddingRight: 12, gap: 4 }}>
              {pending ? (
                <Text variant="bodyStrong">Matching your photo…</Text>
              ) : (
                <>
                  <Text variant="bodyStrong">Your scan</Text>
                  {result ? (
                    <Text variant="caption">
                      {result.matches.length > 0
                        ? `${result.matches.length} match${result.matches.length > 1 ? 'es' : ''} found`
                        : 'No match found'}
                    </Text>
                  ) : null}
                </>
              )}
            </View>
          </Card>
        ) : null}

        {pending ? (
          <View style={{ alignItems: 'center', gap: 12, paddingVertical: 32 }}>
            <ActivityIndicator color={colors.teal} />
            <Text variant="body" color={colors.textSecondary}>
              Matching against your inventory…
            </Text>
          </View>
        ) : error ? (
          // A true error (network / embedding hiccup). Almost always transient —
          // frame it as "try again in a moment", never as a crash.
          <>
            <Card style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
              <IconTile icon="rotate-ccw" bg={colors.tintSlate} tint={colors.textSecondary} size={40} />
              <View style={{ flex: 1, gap: 2 }}>
                <Text variant="bodyStrong">Couldn't check just now</Text>
                <Text variant="caption">{error.message || 'Something interrupted the scan. Try again in a moment.'}</Text>
              </View>
              <Pressable onPress={() => router.back()} style={{ backgroundColor: colors.tintTeal, borderRadius: radius.pill, paddingHorizontal: 14, paddingVertical: 8 }}>
                <Text variant="captionStrong" color={colors.teal}>
                  Retry
                </Text>
              </Pressable>
            </Card>
            <SearchInventoryRow />
          </>
        ) : result && result.matches.length > 0 ? (
          <>
            <Text variant="caption" style={{ marginTop: 4 }}>
              {result.matches.length} match{result.matches.length > 1 ? 'es' : ''} in your inventory, best first
            </Text>
            {result.matches.map((m) => (
              <MatchCard key={m.product.id} match={m} />
            ))}
            <Text variant="caption" style={{ textAlign: 'center', marginTop: 4 }}>
              Tap Add on a match to put it in the cart
            </Text>
            {/* Right item not in the list? Let them search regardless. */}
            <SearchInventoryRow />
          </>
        ) : (
          // No confident match — reassuring, not a dead end.
          <>
            <Card style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
              <IconTile icon="search" bg={colors.tintSlate} tint={colors.textSecondary} size={40} />
              <View style={{ flex: 1, gap: 2 }}>
                <Text variant="bodyStrong">No match in your inventory</Text>
                <Text variant="caption">Try rescanning with better lighting, or search for it by name below.</Text>
              </View>
            </Card>
            <SearchInventoryRow />
          </>
        )}
      </Screen>
    </View>
  );
}

// Always-visible fallback: search the inventory when the scan misses or the
// right item isn't in the ranked list. Shown in the error, empty, and
// matches-present states so the user is never stuck.
function SearchInventoryRow() {
  return (
    <Pressable onPress={() => router.push('/product-search')}>
      <Card style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
        <IconTile icon="search" bg={colors.tintTeal} tint={colors.teal} size={40} />
        <View style={{ flex: 1 }}>
          <Text variant="bodyStrong">Can't find it? Search your inventory</Text>
          <Text variant="caption">Look it up by name, code or category</Text>
        </View>
        <Icon name="chevron-right" size={18} color={colors.textTertiary} />
      </Card>
    </Pressable>
  );
}

// Provisional buckets, aligned with the server-side confidence floor (~40).
// Thresholds pending field tuning.
function confidenceStyle(confidence: number): { label: string; tint: string; bg: string } {
  if (confidence >= 70) return { label: 'Strong match', tint: colors.emerald700, bg: colors.tintEmerald };
  if (confidence >= 55) return { label: 'Likely', tint: colors.orange, bg: colors.tintOrange };
  return { label: 'Possible match', tint: colors.textSecondary, bg: colors.tintSlate };
}

function MatchCard({ match }: { match: ScanMatch }) {
  const { product, confidence } = match;
  const visual = productVisual(product.category);
  const conf = confidenceStyle(confidence);
  const { addItem } = useCart();
  const [added, setAdded] = useState(false);
  const hasVar = hasVariants(product);

  function onAdd() {
    // Products with dimensions pick an exact variant; simple products add
    // straight to the cart (single default variant), mirroring the stock list.
    if (hasVar) {
      router.push({ pathname: '/variant-select', params: { id: product.id } });
      return;
    }
    const variant = product.variants[0];
    addItem({
      product_id: product.id,
      variant_id: variant?.id ?? null,
      name: product.name,
      variant: null,
      unit_price_paise: variantSellPaise(product, variant),
      gst_rate: product.gst_rate,
      image_uri: product.image_uri,
    });
    setAdded(true);
  }

  return (
    <Card padded={false} elevated style={{ overflow: 'hidden' }}>
      {/* Confidence header */}
      <View style={{ backgroundColor: conf.bg, paddingHorizontal: 16, paddingVertical: 10, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          <Icon name="target" size={15} color={conf.tint} />
          <Text variant="captionStrong" color={conf.tint}>
            {conf.label}
          </Text>
        </View>
        <Text variant="captionStrong" color={conf.tint}>
          {confidence}%
        </Text>
      </View>
      {/* Confidence bar */}
      <View style={{ height: 4, backgroundColor: colors.tintSlate }}>
        <View style={{ height: 4, width: `${confidence}%`, backgroundColor: conf.tint }} />
      </View>

      <View style={{ padding: 16, gap: 14 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
          {product.image_uri ? (
            <Image source={{ uri: product.image_uri }} style={{ width: 52, height: 52, borderRadius: radius.md }} contentFit="cover" />
          ) : (
            <IconTile icon={visual.icon} bg={visual.tintBg} tint={visual.tint} size={52} iconSize={24} />
          )}
          <View style={{ flex: 1 }}>
            <Text variant="bodyStrong">{product.name}</Text>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 4, flexWrap: 'wrap' }}>
              {product.code ? <Text variant="caption">{product.code}</Text> : null}
              {product.category ? <Pill label={product.category} /> : null}
              <Pill label={`${product.qty} ${product.unit}`} />
            </View>
          </View>
        </View>
        <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: 20, borderTopWidth: 1, borderTopColor: colors.border, paddingTop: 12 }}>
          <View>
            <Text variant="caption">Sell</Text>
            <Text variant="amount" color={colors.teal}>
              {formatPaise(product.sell_paise)}
            </Text>
          </View>
          <View style={{ flex: 1, alignItems: 'flex-end' }}>
            <Pressable
              onPress={onAdd}
              disabled={added}
              style={{ flexDirection: 'row', alignItems: 'center', gap: 4, backgroundColor: added ? colors.tintEmerald : colors.tintTeal, borderRadius: radius.pill, paddingHorizontal: 16, paddingVertical: 9 }}
            >
              <Icon name={added ? 'check' : hasVar ? 'sliders' : 'plus'} size={14} color={added ? colors.emerald700 : colors.teal} />
              <Text variant="captionStrong" color={added ? colors.emerald700 : colors.teal}>
                {added ? 'Added' : hasVar ? 'Choose' : 'Add'}
              </Text>
            </Pressable>
          </View>
        </View>
      </View>
    </Card>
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
