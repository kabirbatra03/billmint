import { useEffect, useState } from 'react';
import { View, Text, Pressable, TextInput, ScrollView, Image, Keyboard, StyleSheet } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { ScreenWrapper } from '@/components/ui/ScreenWrapper';
import { Header } from '@/components/ui/Header';
import { Card } from '@/components/ui/Card';
import { Input } from '@/components/ui/Input';
import { Button } from '@/components/ui/Button';
import { Barcode, Camera, Send, ChevronDown, ChevronRight, Mic, Sparkles } from '@/components/ui/icons';
import { colors } from '@/constants/colors';
import { categories, formatCurrency, type Category } from '@/constants/catalog';
import { api } from '@/lib/api';
import { barcodeMatches } from '@/lib/barcode';
import { useBillingSession } from '@/lib/billing-session';
import { parseInventoryDescription, type InventoryDescription } from '@/lib/inventory-description';
import { useProducts } from '@/lib/merchant-data';
import { takeProductPhotoDraft } from '@/lib/product-photo-draft';
import { photoUri, type ProductPhoto } from '@/lib/product-vision';
import { useStockVoiceEntry } from '@/lib/use-stock-voice-entry';
import { useLanguage } from '@/components/providers/LanguageProvider';
import type { Message } from '@/lib/i18n';

type TabMode = 'AI' | 'Form';
type ProductType = 'Free Size / Single' | 'Has Sizes' | 'Has Colours' | 'Custom Variants';
type Unit = 'pcs' | 'kg' | 'm' | 'box';
type GstRate = '0%' | '5%' | '12%' | '18%' | '28%';

const productTypes: ProductType[] = [
  'Free Size / Single',
  'Has Sizes',
  'Has Colours',
  'Custom Variants',
];

const units: Unit[] = ['pcs', 'kg', 'm', 'box'];
const gstRates: GstRate[] = ['0%', '5%', '12%', '18%', '28%'];

const aiExamples = [
  'I just purchased 10 kurtis size M L price 499.',
  'Banarasi kurtis, sizes L and XL, qty 25 each, cost ₹1200, price ₹2499.',
  'Linen shirts, sizes M: 10 and L: 20, cost Rs 950, sell at ₹1899.',
  'Restock Cotton printed kurtis, 20 pieces, cost ₹650, MRP ₹1299.',
];

function Toggle({
  options,
  value,
  onChange,
}: {
  options: readonly TabMode[];
  value: string;
  onChange: (value: TabMode) => void;
}) {
  const { t } = useLanguage();
  return (
    <View className="flex-row bg-muted rounded-full p-1">
      {options.map((option) => {
        const active = value === option;
        return (
          <Pressable
            key={option}
            onPress={() => onChange(option)}
            className={`flex-1 py-2 rounded-full items-center justify-center ${
              active ? 'bg-card shadow-sm' : 'shadow-none'
            }`}
          >
            <Text className={`text-sm font-semibold ${active ? 'text-primary' : 'text-muted-foreground'}`}>
              {option === 'AI' ? option : t(option)}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

function ChipGroup<T extends string>({
  options,
  value,
  onChange,
  label = (option) => option,
}: {
  options: readonly T[];
  value: T;
  onChange: (value: T) => void;
  label?: (option: T) => string;
}) {
  return (
    <View className="flex-row flex-wrap gap-2">
      {options.map((option) => {
        const active = value === option;
        return (
          <Pressable
            key={option}
            onPress={() => onChange(option)}
            className={`px-4 py-2 rounded-full border ${
              active ? 'bg-primary border-primary' : 'bg-card border-border'
            }`}
          >
            <Text className={`text-sm font-medium ${active ? 'text-white' : 'text-foreground'}`}>
              {label(option)}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

function splitVariantNames(names: string) {
  return names.split(',').map((name) => name.trim());
}

function DescriptionPreview({ draft }: { draft: InventoryDescription }) {
  const { t } = useLanguage();
  const fields = [
    [t('Product name'), draft.name],
    [t('Category'), draft.category && t(draft.category)],
    ['SKU', draft.sku],
    [t('Cost Price'), draft.costPrice === undefined ? undefined : formatCurrency(draft.costPrice)],
    [t('Selling Price'), draft.sellingPrice === undefined ? undefined : formatCurrency(draft.sellingPrice)],
    ['MRP', draft.mrp === undefined || draft.mrp === draft.sellingPrice ? undefined : t('{amount} (not saved separately)', { amount: formatCurrency(draft.mrp) })],
    [t('Quantity'), draft.quantity === undefined ? undefined : String(draft.quantity)],
    ...draft.sizes.map(({ name, quantity }) => [t('Size {name}', { name }), quantity === undefined ? t('Set quantity in the form') : String(quantity)]),
  ];

  return (
    <Card className="border-primary/20 gap-2">
      <View className="flex-row items-center gap-2">
        <Sparkles size={18} color={colors.light.primary} />
        <Text className="text-foreground font-semibold">{t('Parsed preview')}</Text>
      </View>
      {fields.map(([label, value]) => value === undefined ? null : (
        <Text key={label} className="text-muted-foreground text-sm">{label}: {value}</Text>
      ))}
    </Card>
  );
}

export default function AddItemScreen() {
  const { t } = useLanguage();
  const router = useRouter();
  const { sku: incomingSku, capturedAt, mode: incomingMode, photoDraft } = useLocalSearchParams<{
    sku?: string; capturedAt?: string; mode?: string; photoDraft?: string;
  }>();
  const { owner } = useBillingSession();
  const { data: products, loading: loadingProducts } = useProducts();
  const insets = useSafeAreaInsets();
  const [mode, setMode] = useState<TabMode>(incomingMode === 'ai' ? 'AI' : 'Form');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string>();

  // AI state
  const [aiInput, setAiInput] = useState('');
  const [parsedPreview, setParsedPreview] = useState<InventoryDescription | null>(null);
  const [voiceTranscript, setVoiceTranscript] = useState<string>();
  const [totalToAllocate, setTotalToAllocate] = useState<number>();

  // Form state
  const [capturedPhoto, setCapturedPhoto] = useState<{ photo: ProductPhoto; owner: string }>();
  const photo = capturedPhoto?.owner === owner ? capturedPhoto?.photo : undefined;
  const [productName, setProductName] = useState('');
  const [category, setCategory] = useState<Category>('Kurtis');
  const [productType, setProductType] = useState<ProductType>('Free Size / Single');
  const [openingStock, setOpeningStock] = useState('');
  const [variantDraft, setVariantDraft] = useState<{ names: string; quantities: string[] }>({
    names: '',
    quantities: [],
  });
  const [unit, setUnit] = useState<Unit>('pcs');
  const [costPrice, setCostPrice] = useState('');
  const [sellingPrice, setSellingPrice] = useState('');
  const [gstRate, setGstRate] = useState<GstRate>('5%');
  const [supplierName, setSupplierName] = useState('');
  const [moreOpen, setMoreOpen] = useState(false);
  const [hsn, setHsn] = useState('');
  const [reorder, setReorder] = useState('');
  const [sku, setSku] = useState(() => incomingSku?.trim() ?? '');
  const cleanSku = sku.trim();
  const isSingle = productType === 'Free Size / Single';
  const variantNames = splitVariantNames(variantDraft.names);
  const sizes = isSingle
    ? [] : variantNames.flatMap((name, index) =>
      name && variantNames.indexOf(name) === index ? [{ name, index }] : []);
  const generatedSizes = isSingle ? ['Default'] : sizes.map(({ name }) => name);
  const codes = cleanSku ? [cleanSku, ...generatedSizes.map((size) => `${cleanSku}-${size}`)] : [];
  const conflicts = codes.flatMap((code) => barcodeMatches(products ?? [], code).map(({ product }) => ({ code, product })));

  useEffect(() => {
    if (incomingSku !== undefined) setSku(incomingSku.trim());
  }, [incomingSku, capturedAt]);

  useEffect(() => {
    if (!owner || !photoDraft) return;
    const photo = takeProductPhotoDraft(owner, photoDraft);
    if (photo) setCapturedPhoto({ owner, photo });
  }, [owner, photoDraft]);

  const updateVariantNames = (names: string) => {
    setVariantDraft((current) => {
      const previousNames = splitVariantNames(current.names);
      const nextNames = splitVariantNames(names);
      const quantities = nextNames.map((name, index) => {
        if (name && nextNames.indexOf(name) !== index) return '';
        const previousIndex = name ? previousNames.indexOf(name) : -1;
        if (previousIndex !== -1) return current.quantities[previousIndex] ?? '';
        const previousName = previousNames[index];
        return previousName && nextNames.includes(previousName) ? '' : current.quantities[index] ?? '';
      });
      return { names, quantities };
    });
  };

  const updateAiInput = (description: string) => {
    voice.cancel();
    setAiInput(description);
    setParsedPreview(null);
    setError(undefined);
  };

  const handleAiSend = () => {
    const draft = parseInventoryDescription(aiInput);
    setParsedPreview(draft);
    setError(draft ? undefined : t('Enter a description with a product name.'));
  };

  const applyDescription = (draft: InventoryDescription, transcript?: string) => {
    const { name, category, sku, costPrice, sellingPrice, quantity, sizes } = draft;
    setProductName(name);
    if (category) setCategory(category);
    if (sku) setSku(sku);
    if (costPrice !== undefined) setCostPrice(String(costPrice));
    if (sellingPrice !== undefined) setSellingPrice(String(sellingPrice));
    if (sizes.length) {
      setProductType('Has Sizes');
      setVariantDraft({
        names: sizes.map(({ name }) => name).join(', '),
        quantities: sizes.map(({ quantity }) => quantity === undefined ? '' : String(quantity)),
      });
    } else if (quantity !== undefined) {
      setProductType('Free Size / Single');
      setOpeningStock(String(quantity));
    }
    setTotalToAllocate(sizes.some(({ quantity }) => quantity === undefined) ? quantity : undefined);
    setVoiceTranscript(transcript);
    setMode('Form');
  };

  const voice = useStockVoiceEntry((transcript) => {
    setAiInput(transcript);
    const draft = parseInventoryDescription(transcript);
    setParsedPreview(draft);
    setError(draft ? undefined : t('Edit the transcript to include a product name.'));
    if (draft) applyDescription(draft, transcript);
  });
  const voiceBusy = voice.state === 'starting' || voice.state === 'finishing';
  const voiceActive = voice.state !== 'idle';
  const voiceLabels = {
    idle: 'Speak to add stock',
    starting: 'Starting microphone…',
    listening: 'Listening… Tap to finish',
    finishing: 'Finishing…',
  } satisfies Record<typeof voice.state, Message>;

  const handleVoicePress = () => {
    if (!voiceActive) {
      Keyboard.dismiss();
      setMode('AI');
      setError(undefined);
    }
    void voice.toggle();
  };

  const handleSave = async () => {
    if (saving || conflicts.length || loadingProducts) return;
    setError(undefined);
    if (!productName.trim() || !cleanSku) {
      setError(t('Enter a product name and SKU.'));
      return;
    }
    if (!isSingle && !sizes.length) {
      setError(t('Enter at least one variant.'));
      return;
    }
    if (!isSingle && totalToAllocate !== undefined && sizes.some(({ index }) => !variantDraft.quantities[index]?.trim())) {
      setError(t('Enter a quantity for each size to allocate the {totalToAllocate} units.', { totalToAllocate }));
      return;
    }
    const prices = [Number(costPrice), Number(sellingPrice)];
    const variants = isSingle
      ? [{ name: 'Default', stockQty: Number(openingStock) }]
      : sizes.map(({ name, index }) => ({ name, stockQty: Number(variantDraft.quantities[index] ?? '') }));
    if (!prices.every((price) => Number.isFinite(price) && price >= 0) ||
      !variants.every(({ stockQty }) => Number.isSafeInteger(stockQty) && stockQty >= 0) ||
      (reorder.trim() && (!Number.isSafeInteger(Number(reorder)) || Number(reorder) < 0))) {
      setError(t('Enter valid prices and whole-number stock quantities.'));
      return;
    }
    setSaving(true);
    try {
      await api('/api/products', {
        method: 'POST',
        headers: owner ? { 'X-BillMint-Owner': owner } : undefined,
        body: JSON.stringify({
          name: productName.trim(), sku: cleanSku, category, variants,
          costPrice: Number(costPrice), sellingPrice: Number(sellingPrice),
          photo,
          metadata: { productType, unit, gstRate, supplierName, hsn, ...(reorder.trim() ? { reorder: Number(reorder) } : {}) },
        }),
      });
      router.dismissTo('/(tabs)/stock');
    } catch (error) {
      setError(error instanceof Error ? error.message : t('Could not save the product.'));
    } finally {
      setSaving(false);
    }
  };

  return (
    <ScreenWrapper scroll={false}>
      <Header title={t('Add Item')} />

      <View className="flex-1">
        <ScrollView className="flex-1" contentContainerClassName="p-4 pb-28 gap-5">
          <Toggle options={['AI', 'Form']} value={mode} onChange={(next: TabMode) => {
            if (next !== mode) voice.cancel();
            setMode(next);
          }} />
          <Pressable
            accessibilityRole="button"
            accessibilityState={{ disabled: voiceBusy, busy: voiceActive }}
            onPress={handleVoicePress}
            disabled={voiceBusy}
            className="flex-row items-center justify-center gap-2 rounded-2xl bg-primary-light px-4 py-3"
          >
            <Mic size={18} color={colors.light.primary} />
            <Text className="text-primary font-semibold" accessibilityLiveRegion="polite">{t(voiceLabels[voice.state])}</Text>
          </Pressable>

          {mode === 'AI' ? (
            <View className="gap-5">
              {voice.error && <Text accessibilityLiveRegion="polite" className="text-destructive text-sm">{voice.error}</Text>}
              <Text className="text-muted-foreground text-sm">{t('Use a plain-English description to prefill the form on this device. Review the details before saving.')}</Text>
              <Card className="bg-success-light border-success/20 gap-3">
                <Text className="text-success font-semibold text-sm">{t('Try saying:')}</Text>
                {aiExamples.map((example) => (
                  <Pressable
                    key={example}
                    onPress={() => updateAiInput(example)}
                    className="active:opacity-70"
                  >
                    <Text className="text-success text-sm leading-5">{example}</Text>
                  </Pressable>
                ))}
              </Card>

              <View className="gap-2">
                <Text className="text-xs font-medium text-muted-foreground uppercase tracking-wider">{t('Describe what you purchased')}</Text>
                <View className="flex-row items-start gap-2 bg-card border border-border rounded-2xl p-3">
                  <TextInput
                    className="flex-1 text-foreground text-base leading-5"
                    placeholder={t('Add 50 Banarasi kurtis...')}
                    placeholderTextColor="#94a3b8"
                    multiline
                    numberOfLines={4}
                    value={aiInput}
                    onChangeText={updateAiInput}
                  />
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={t('Parse description')}
                    onPress={handleAiSend}
                    disabled={voiceActive}
                    className="w-10 h-10 rounded-full bg-primary items-center justify-center active:opacity-90"
                  >
                    <Send size={18} color="#fff" />
                  </Pressable>
                </View>
              </View>

              {parsedPreview && <DescriptionPreview draft={parsedPreview} />}
            </View>
          ) : (
            <View className="gap-5">
              {voiceTranscript && (
                <Text className="text-muted-foreground text-sm" accessibilityLiveRegion="polite">{t('Heard: {transcript}', { transcript: voiceTranscript })}</Text>
              )}
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={photo ? t('Retake product photo') : t('Take product photo')}
                onPress={() => router.push({ pathname: '/scan', params: { mode: 'inventory-photo' } })}
                className="h-36 rounded-2xl border-2 border-dashed border-border bg-muted items-center justify-center gap-2 overflow-hidden active:opacity-80"
              >
                {photo ? (
                  <>
                    <Image accessibilityLabel={t('Captured product photo')} source={{ uri: photoUri(photo.jpeg) }}
                      style={StyleSheet.absoluteFill} resizeMode="contain" />
                    <Text className="absolute bottom-2 right-2 rounded-full bg-card px-3 py-1 text-foreground">{t('Retake')}</Text>
                  </>
                ) : (
                  <>
                    <Camera size={32} color={colors.light.mutedForeground} />
                    <Text className="text-muted-foreground font-medium">{t('Take product photo')}</Text>
                  </>
                )}
              </Pressable>

              <Input
                label={t('Product Name')}
                placeholder={t('e.g. Banarasi Silk Kurti')}
                value={productName}
                onChangeText={setProductName}
              />

              <View className="flex-row items-end gap-2">
                <Input label="SKU" accessibilityLabel="SKU" placeholder={t('e.g. KURTI-001')} value={sku} onChangeText={setSku} autoCapitalize="characters" containerClassName="flex-1" />
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={t('Scan SKU')}
                  onPress={() => router.push({ pathname: '/scan', params: { mode: 'sku' } })}
                  className="w-12 h-12 rounded-2xl bg-primary-light items-center justify-center"
                >
                  <Barcode size={22} color={colors.light.primary} />
                </Pressable>
              </View>
              {conflicts.map(({ code, product }) => (
                <View key={`${code}:${product.id}`} className="gap-2 rounded-2xl bg-muted p-4">
                  <Text accessibilityLiveRegion="polite" className="text-foreground">
                    {t('Code {code} already belongs to {name}.', { code, name: product.name })}
                  </Text>
                  <Pressable
                    accessibilityRole="link"
                    onPress={() => router.push({ pathname: '/product/[id]', params: { id: product.id } })}
                  >
                    <Text className="text-primary font-semibold">{t('View existing product')}</Text>
                  </Pressable>
                </View>
              ))}

              <View className="gap-2">
                <Text className="text-xs font-medium text-muted-foreground uppercase tracking-wider">{t('Category')}</Text>
                <ChipGroup
                  options={categories.filter((c) => c !== 'All')}
                  value={category}
                  onChange={setCategory}
                  label={t}
                />
              </View>

              <View className="gap-2">
                <Text className="text-xs font-medium text-muted-foreground uppercase tracking-wider">{t('Product Type')}</Text>
                <ChipGroup options={productTypes} value={productType} onChange={setProductType} label={t} />
              </View>

              {!isSingle && (
                <>
                  {totalToAllocate !== undefined && (
                    <Text className="text-muted-foreground text-sm">{t('Distribute the {totalToAllocate} units across these sizes.', { totalToAllocate })}</Text>
                  )}
                  <Input
                    label={t('Variants')}
                    accessibilityLabel={t('Variants')}
                    placeholder={t('e.g. S, M, L')}
                    value={variantDraft.names}
                    onChangeText={updateVariantNames}
                  />
                  {sizes.map(({ name, index }) => (
                    <Input
                      key={name}
                      label={t('Opening Stock — {name}', { name })}
                      accessibilityLabel={t('Opening Stock — {name}', { name })}
                      placeholder="0"
                      keyboardType="number-pad"
                      value={variantDraft.quantities[index] ?? ''}
                      onChangeText={(value) => setVariantDraft((current) => ({
                        ...current,
                        quantities: current.quantities.map((quantity, slot) => slot === index ? value : quantity),
                      }))}
                    />
                  ))}
                </>
              )}

              <View className="flex-row gap-3">
                {isSingle && (
                  <Input
                    label={t('Opening Stock')}
                    placeholder="0"
                    keyboardType="number-pad"
                    value={openingStock}
                    onChangeText={setOpeningStock}
                    containerClassName="flex-1"
                  />
                )}
                <View className="flex-1 gap-2">
                  <Text className="text-xs font-medium text-muted-foreground uppercase tracking-wider">{t('Unit')}</Text>
                  <ChipGroup options={units} value={unit} onChange={setUnit} label={(option) => option === 'kg' || option === 'm' ? option : t(option)} />
                </View>
              </View>

              <View className="flex-row gap-3">
                <Input
                  label={t('Cost Price (₹)')}
                  placeholder="0"
                  keyboardType="number-pad"
                  value={costPrice}
                  onChangeText={setCostPrice}
                  containerClassName="flex-1"
                />
                <Input
                  label={t('Selling Price (₹)')}
                  placeholder="0"
                  keyboardType="number-pad"
                  value={sellingPrice}
                  onChangeText={setSellingPrice}
                  containerClassName="flex-1"
                />
              </View>

              <View className="gap-2">
                <Text className="text-xs font-medium text-muted-foreground uppercase tracking-wider">{t('GST Rate')}</Text>
                <ChipGroup options={gstRates} value={gstRate} onChange={setGstRate} />
              </View>

              <Input
                label={t('Supplier Name')}
                placeholder={t('e.g. Fabrics Wholesale')}
                value={supplierName}
                onChangeText={setSupplierName}
              />

              {/* More Details Accordion */}
              <Pressable
                onPress={() => setMoreOpen((v) => !v)}
                className="flex-row items-center justify-between py-2 active:opacity-80"
              >
                <Text className="text-sm font-semibold text-foreground">{t('More Details')}</Text>
                {moreOpen ? (
                  <ChevronDown size={20} color={colors.light.mutedForeground} />
                ) : (
                  <ChevronRight size={20} color={colors.light.mutedForeground} />
                )}
              </Pressable>

              {moreOpen && (
                <View className="gap-4">
                  <Input
                    label={t('HSN Code')}
                    placeholder="6104"
                    keyboardType="number-pad"
                    value={hsn}
                    onChangeText={setHsn}
                  />
                  <Input
                    label={t('Reorder Level')}
                    placeholder="10"
                    keyboardType="number-pad"
                    value={reorder}
                    onChangeText={setReorder}
                  />
                </View>
              )}
            </View>
          )}
        </ScrollView>

        {/* Sticky Save Button */}
        <View
          className="absolute bottom-0 left-0 right-0 px-4 pt-4 bg-card border-t border-border"
          style={{ paddingBottom: insets.bottom + 16 }}
        >
          {error && <Text className="text-destructive text-sm mb-2">{error}</Text>}
          <Button
            onPress={mode === 'Form' ? handleSave : () => { if (parsedPreview) applyDescription(parsedPreview); }}
            disabled={mode === 'Form' ? conflicts.length > 0 || loadingProducts : !parsedPreview || voiceActive}
            loading={saving}
            className="bg-success rounded-full"
          >
            {mode === 'Form' ? t('Save to Inventory') : t('Continue to Form')}
          </Button>
        </View>
      </View>
    </ScreenWrapper>
  );
}
