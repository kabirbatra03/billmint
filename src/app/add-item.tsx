import { useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { router } from 'expo-router';
import { Text } from '@/components/ui/text';
import { Icon } from '@/components/ui/icon';
import { Card, GradientCard } from '@/components/ui/card';
import { Chip } from '@/components/ui/chip';
import { colors, gradients, radius } from '@/theme/tokens';
import { useAddProduct } from '@/hooks/use-products';
import { rupeesToPaise } from '@/lib/format';

const CATEGORIES = ['Kurtis', 'Sarees', 'Sets', 'Dupattas', 'Shirts', 'Other'];
const UNITS = ['pcs', 'kg', 'm', 'box'];
const GST = ['0%', '5%', '12%', '18%', '28%'];
const TYPES = [
  { title: 'Free Size / Single', sub: 'One size fits all, or no sizing' },
  { title: 'Has Sizes', sub: 'S, M, L, XL, XXL…' },
  { title: 'Has Colours', sub: 'Red, Blue, Green…' },
  { title: 'Custom Variants', sub: 'Your own labels' },
];

function Label({ children, hint }: { children: string; hint?: string }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
      <Text variant="overline" style={{ letterSpacing: 0.4 }}>
        {children}
      </Text>
      {hint ? (
        <Text variant="caption" color={colors.textTertiary} style={{ fontStyle: 'italic' }}>
          {hint}
        </Text>
      ) : null}
    </View>
  );
}

function Input({
  placeholder,
  icon,
  value,
  onChangeText,
  keyboardType,
}: {
  placeholder: string;
  icon?: string;
  value: string;
  onChangeText: (t: string) => void;
  keyboardType?: 'default' | 'numeric';
}) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: colors.tintSlate, borderWidth: 1, borderColor: colors.border, borderRadius: radius.md, borderCurve: 'continuous', paddingHorizontal: 14, height: 52 }}>
      {icon ? <Icon name={icon} size={18} color={colors.textTertiary} /> : null}
      <TextInput
        value={value}
        onChangeText={onChangeText}
        placeholder={placeholder}
        placeholderTextColor={colors.textTertiary}
        keyboardType={keyboardType}
        style={{ flex: 1, fontFamily: 'PlusJakartaSans_600SemiBold', fontSize: 15, color: colors.textPrimary }}
      />
    </View>
  );
}

export default function AddItem() {
  const insets = useSafeAreaInsets();
  const [mode, setMode] = useState<'ai' | 'form'>('form');
  const [category, setCategory] = useState('Kurtis');
  const [type, setType] = useState(0);
  const [unit, setUnit] = useState('pcs');
  const [gst, setGst] = useState('5%');

  const [name, setName] = useState('');
  const [stock, setStock] = useState('');
  const [cost, setCost] = useState('');
  const [sell, setSell] = useState('');
  const [error, setError] = useState<string | null>(null);

  const addProduct = useAddProduct();
  const canSave = name.trim().length > 0 && !addProduct.isPending;

  async function save() {
    if (!canSave) return;
    setError(null);
    try {
      await addProduct.mutateAsync({
        name: name.trim(),
        code: null,
        category,
        sizes: [],
        qty: parseInt(stock, 10) || 0,
        unit,
        cost_paise: rupeesToPaise(cost),
        sell_paise: rupeesToPaise(sell),
        low_stock_threshold: 5,
      });
      router.back(); // list refetches via query invalidation
    } catch (e) {
      setError((e as Error).message ?? 'Could not save product');
    }
  }

  return (
    <View style={{ flex: 1, backgroundColor: colors.pageBg }}>
      {/* Header */}
      <View style={{ backgroundColor: colors.card, paddingTop: insets.top + 8, paddingBottom: 12, paddingHorizontal: 16, borderBottomWidth: 1, borderBottomColor: colors.border, flexDirection: 'row', alignItems: 'center', gap: 12 }}>
        <Pressable onPress={() => router.back()} hitSlop={8} style={{ width: 36, height: 36, borderRadius: 18, backgroundColor: colors.tintSlate, alignItems: 'center', justifyContent: 'center' }}>
          <Icon name="chevron-left" size={22} color={colors.textPrimary} />
        </Pressable>
        <Text variant="h1" style={{ flex: 1 }}>
          Add Item
        </Text>
        <View style={{ flexDirection: 'row', backgroundColor: colors.tintSlate, borderRadius: radius.pill, padding: 3 }}>
          <Seg label="AI" icon="zap" active={mode === 'ai'} onPress={() => setMode('ai')} />
          <Seg label="Form" active={mode === 'form'} onPress={() => setMode('form')} />
        </View>
      </View>

      {mode === 'ai' ? (
        <ScrollView contentContainerStyle={{ padding: 16, gap: 16, paddingBottom: insets.bottom + 24 }}>
          <GradientCard colors={gradients.ai} style={{ padding: 16, borderWidth: 1, borderColor: colors.tintTeal, gap: 6 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
              <Icon name="zap" size={16} color={colors.teal} />
              <Text variant="bodyStrong" color={colors.emerald}>
                Describe it in your words
              </Text>
            </View>
            <Text variant="caption" color={colors.teal700}>
              Type or speak in Hindi, Hinglish, or English. BillMint fills the details for you.
            </Text>
          </GradientCard>

          <View style={{ backgroundColor: colors.card, borderWidth: 1, borderColor: colors.border, borderRadius: radius.lg, borderCurve: 'continuous', padding: 16, minHeight: 140 }}>
            <Text variant="body" color={colors.textTertiary} style={{ lineHeight: 22 }}>
              e.g. &ldquo;I purchased 10 Floral Kurtis from Raza Textiles at ₹1000 each, selling at ₹1750, size S to XXL&rdquo;
            </Text>
          </View>

          <View style={{ flexDirection: 'row', gap: 12 }}>
            <View style={{ flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, height: 52, borderRadius: radius.md, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.card }}>
              <Icon name="mic" size={18} color={colors.teal} />
              <Text variant="bodyStrong" color={colors.teal}>
                Speak
              </Text>
            </View>
            <Pressable style={{ flex: 2 }} onPress={() => setMode('form')}>
              <GradientCard colors={gradients.revenue} style={{ height: 52, borderRadius: radius.md, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 }}>
                <Icon name="zap" size={18} color={colors.white} />
                <Text variant="bodyStrong" color={colors.white} style={{ fontSize: 15 }}>
                  Add with AI
                </Text>
              </GradientCard>
            </Pressable>
          </View>
          <Text variant="caption" color={colors.textTertiary} style={{ textAlign: 'center' }}>
            AI parsing connects once the ai-parse function is deployed. Use the Form tab for now.
          </Text>
        </ScrollView>
      ) : (
        <ScrollView contentContainerStyle={{ padding: 16, gap: 20, paddingBottom: insets.bottom + 100 }} showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled">
          <View style={{ flexDirection: 'row', gap: 14, alignItems: 'center' }}>
            <View style={{ width: 84, height: 84, borderRadius: radius.md, borderCurve: 'continuous', borderWidth: 1.5, borderStyle: 'dashed', borderColor: colors.borderStrong, alignItems: 'center', justifyContent: 'center', gap: 4, backgroundColor: colors.card }}>
              <Icon name="camera" size={22} color={colors.textTertiary} />
              <Text variant="caption" color={colors.textTertiary}>
                Photo
              </Text>
            </View>
            <View style={{ flex: 1, gap: 2 }}>
              <Text variant="bodyStrong">Product photo</Text>
              <Text variant="caption">Makes it easy to identify</Text>
              <Text variant="captionStrong" color={colors.teal} style={{ marginTop: 4 }}>
                Upload image
              </Text>
            </View>
          </View>

          <View style={{ gap: 8 }}>
            <Label>PRODUCT NAME</Label>
            <Input placeholder="e.g. Floral Kurti Set" value={name} onChangeText={setName} />
          </View>

          <View style={{ gap: 10 }}>
            <Label>CATEGORY</Label>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
              {CATEGORIES.map((c) => (
                <Chip key={c} label={c} active={c === category} onPress={() => setCategory(c)} />
              ))}
            </View>
          </View>

          <View style={{ gap: 10 }}>
            <Label>PRODUCT TYPE</Label>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
              {TYPES.map((t, i) => {
                const active = i === type;
                return (
                  <Pressable key={t.title} onPress={() => setType(i)} style={{ width: '47.5%', padding: 12, borderRadius: radius.md, borderCurve: 'continuous', borderWidth: 1.5, borderColor: active ? colors.teal : colors.border, backgroundColor: active ? colors.tintTeal : colors.card, gap: 2 }}>
                    <Text variant="bodyStrong" color={active ? colors.teal800 : colors.textPrimary}>
                      {t.title}
                    </Text>
                    <Text variant="caption" color={active ? colors.teal700 : colors.textTertiary}>
                      {t.sub}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          </View>

          <View style={{ gap: 8 }}>
            <Label>OPENING STOCK</Label>
            <Input placeholder="0" value={stock} onChangeText={(t) => setStock(t.replace(/[^0-9]/g, ''))} keyboardType="numeric" />
          </View>

          <View style={{ gap: 10 }}>
            <Label>UNIT</Label>
            <View style={{ flexDirection: 'row', gap: 8 }}>
              {UNITS.map((u) => (
                <View key={u} style={{ flex: 1 }}>
                  <Chip label={u} active={u === unit} onPress={() => setUnit(u)} />
                </View>
              ))}
            </View>
          </View>

          <View style={{ flexDirection: 'row', gap: 12 }}>
            <View style={{ flex: 1, gap: 8 }}>
              <Label hint="What you paid">COST PRICE (₹)</Label>
              <Input placeholder="0" value={cost} onChangeText={(t) => setCost(t.replace(/[^0-9.]/g, ''))} keyboardType="numeric" />
            </View>
            <View style={{ flex: 1, gap: 8 }}>
              <Label hint="What you charge">SELLING PRICE (₹)</Label>
              <Input placeholder="0" value={sell} onChangeText={(t) => setSell(t.replace(/[^0-9.]/g, ''))} keyboardType="numeric" />
            </View>
          </View>

          <View style={{ gap: 10 }}>
            <Label hint="applies to invoice">GST RATE</Label>
            <View style={{ flexDirection: 'row', gap: 8 }}>
              {GST.map((g) => (
                <View key={g} style={{ flex: 1 }}>
                  <Chip label={g} active={g === gst} onPress={() => setGst(g)} />
                </View>
              ))}
            </View>
          </View>

          <Card style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
            <Text variant="bodyStrong">More Details</Text>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
              <Text variant="caption">HSN, reorder, barcode…</Text>
              <Icon name="chevron-down" size={18} color={colors.textTertiary} />
            </View>
          </Card>

          {error ? (
            <Text variant="caption" color={colors.alertText}>
              {error}
            </Text>
          ) : null}
        </ScrollView>
      )}

      {mode === 'form' ? (
        <View style={{ position: 'absolute', left: 0, right: 0, bottom: 0, padding: 16, paddingBottom: insets.bottom + 12, backgroundColor: colors.card, borderTopWidth: 1, borderTopColor: colors.border }}>
          <Pressable onPress={save} disabled={!canSave} style={{ opacity: canSave ? 1 : 0.5 }}>
            <GradientCard colors={gradients.revenue} style={{ height: 52, borderRadius: radius.md, alignItems: 'center', justifyContent: 'center' }}>
              {addProduct.isPending ? (
                <ActivityIndicator color={colors.white} />
              ) : (
                <Text variant="bodyStrong" color={colors.white} style={{ fontSize: 16 }}>
                  Save Product
                </Text>
              )}
            </GradientCard>
          </Pressable>
        </View>
      ) : null}
    </View>
  );
}

function Seg({ label, icon, active, onPress }: { label: string; icon?: string; active: boolean; onPress: () => void }) {
  return (
    <Pressable onPress={onPress} style={{ flexDirection: 'row', alignItems: 'center', gap: 4, backgroundColor: active ? colors.teal : 'transparent', borderRadius: radius.pill, paddingHorizontal: 14, paddingVertical: 7 }}>
      {icon ? <Icon name={icon} size={13} color={active ? colors.white : colors.textSecondary} /> : null}
      <Text variant="captionStrong" color={active ? colors.white : colors.textSecondary}>
        {label}
      </Text>
    </Pressable>
  );
}
