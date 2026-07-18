import { useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Alert, Animated, Pressable, ScrollView, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { router, useLocalSearchParams } from 'expo-router';
import { Image } from 'expo-image';
import * as ImagePicker from 'expo-image-picker';
import { SaveFormat, ImageManipulator } from 'expo-image-manipulator';
import {
  useAudioRecorder,
  useAudioRecorderState,
  requestRecordingPermissionsAsync,
  setAudioModeAsync,
  IOSOutputFormat,
  AudioQuality,
  type RecordingOptions,
} from 'expo-audio';
import { readAsStringAsync } from 'expo-file-system/legacy';
import { Text } from '@/components/ui/text';
import { Icon } from '@/components/ui/icon';
import { Card, GradientCard } from '@/components/ui/card';
import { Chip } from '@/components/ui/chip';
import { Combobox } from '@/components/ui/combobox';
import { ChipInput } from '@/components/ui/chip-input';
import { colors, gradients, radius } from '@/theme/tokens';
import { useProducts, useAddProduct, useUpdateProduct, useDeleteProduct } from '@/hooks/use-products';
import { useParseInventoryItem } from '@/hooks/use-ai-parse';
import { rupeesToPaise } from '@/lib/format';

// Voice input: cap each clip so payloads stay tiny (~1MB) and Gemini stays cheap.
const MAX_REC_SECS = 30;

// Record in a format Gemini accepts (it rejects iOS's default .m4a): WAV on iOS,
// AAC-ADTS on Android. Mono @ 16kHz is plenty for speech and keeps clips small.
const REC_OPTIONS: RecordingOptions = {
  extension: '.wav',
  sampleRate: 16000,
  numberOfChannels: 1,
  bitRate: 128000,
  isMeteringEnabled: false,
  android: { extension: '.aac', outputFormat: 'aac_adts', audioEncoder: 'aac' },
  ios: {
    extension: '.wav',
    outputFormat: IOSOutputFormat.LINEARPCM,
    audioQuality: AudioQuality.MEDIUM,
    linearPCMBitDepth: 16,
    linearPCMIsBigEndian: false,
    linearPCMIsFloat: false,
  },
  web: { mimeType: 'audio/webm', bitsPerSecond: 128000 },
};

function audioMimeForUri(uri: string): string {
  const u = uri.toLowerCase();
  if (u.endsWith('.aac')) return 'audio/aac';
  if (u.endsWith('.mp3')) return 'audio/mp3';
  return 'audio/wav';
}

function fmtClock(secs: number): string {
  const s = Math.max(0, Math.floor(secs));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

const SIZE_PRESETS = ['S', 'M', 'L', 'XL', 'XXL', '3XL'];
const COLOR_PRESETS = ['Red', 'Blue', 'Black', 'White', 'Green', 'Pink'];
const UNITS = ['pcs', 'kg', 'g', 'litre', 'ml', 'metre', 'dozen', 'box', 'packet', 'pair'];
const GST = ['0%', '5%', '12%', '18%', '28%'];

type Combo = { size: string | null; color: string | null; key: string; label: string };

/** Build the size×colour combinations to count stock for. */
function buildCombos(hasSizes: boolean, sizes: string[], hasColors: boolean, colorList: string[]): Combo[] {
  const sizeAxis: (string | null)[] = hasSizes ? sizes : [null];
  const colorAxis: (string | null)[] = hasColors ? colorList : [null];
  if (sizeAxis.length === 0 || colorAxis.length === 0) return [];
  const out: Combo[] = [];
  for (const s of sizeAxis) {
    for (const c of colorAxis) {
      out.push({
        size: s,
        color: c,
        key: `${s ?? ''}|${c ?? ''}`,
        label: [s, c].filter(Boolean).join(' · ') || 'Default',
      });
    }
  }
  return out;
}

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

function Toggle({ icon, label, active, onPress }: { icon: string; label: string; active: boolean; onPress: () => void }) {
  return (
    <Pressable onPress={onPress} style={{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: 10, padding: 14, borderRadius: radius.md, borderCurve: 'continuous', borderWidth: 1.5, borderColor: active ? colors.teal : colors.border, backgroundColor: active ? colors.tintTeal : colors.card }}>
      <Icon name={icon} size={18} color={active ? colors.teal : colors.textTertiary} />
      <Text variant="bodyStrong" color={active ? colors.teal800 : colors.textPrimary} style={{ flex: 1 }}>
        {label}
      </Text>
      <Icon name={active ? 'check-circle' : 'circle'} size={18} color={active ? colors.teal : colors.textTertiary} />
    </Pressable>
  );
}

export default function AddItem() {
  const insets = useSafeAreaInsets();
  const { id, mode: modeParam } = useLocalSearchParams<{ id?: string; mode?: string }>();
  const editing = !!id;
  // Honor an initial ?mode=ai (e.g. from the Home AI Assistant card); editing is always form-only.
  const [mode, setMode] = useState<'ai' | 'form'>(!editing && modeParam === 'ai' ? 'ai' : 'form');
  const [name, setName] = useState('');
  const [category, setCategory] = useState('');
  const [hasSizes, setHasSizes] = useState(false);
  const [hasColors, setHasColors] = useState(false);
  const [sizes, setSizes] = useState<string[]>([]);
  const [colorList, setColorList] = useState<string[]>([]);
  const [unit, setUnit] = useState('pcs');
  const [gst, setGst] = useState('5%');
  const [stock, setStock] = useState('');
  const [variantQty, setVariantQty] = useState<Record<string, string>>({});
  const [cost, setCost] = useState('');
  const [sell, setSell] = useState('');
  const [photo, setPhoto] = useState<string | null>(null); // base64 JPEG (~512px), only set when a NEW photo is picked
  const [existingImageUri, setExistingImageUri] = useState<string | null>(null); // current stored photo when editing
  const [error, setError] = useState<string | null>(null);
  const [triedSave, setTriedSave] = useState(false); // reveal field errors only after a Save attempt
  const [aiText, setAiText] = useState(''); // AI tab: the free-text description
  const [aiError, setAiError] = useState<string | null>(null);

  async function pickPhoto(source: 'camera' | 'library') {
    setError(null);
    if (source === 'camera') {
      const perm = await ImagePicker.requestCameraPermissionsAsync();
      if (!perm.granted) {
        setError('Camera permission is needed to take a product photo.');
        return;
      }
    }
    const res = await (source === 'camera'
      ? ImagePicker.launchCameraAsync({ mediaTypes: 'images', allowsEditing: true, aspect: [1, 1], quality: 1 })
      : ImagePicker.launchImageLibraryAsync({ mediaTypes: 'images', allowsEditing: true, aspect: [1, 1], quality: 1 }));
    const asset = res.assets?.[0];
    if (res.canceled || !asset?.uri) return;
    // Shrink to a small square thumbnail we embed + store (keeps the row light).
    const rendered = await ImageManipulator.manipulate(asset.uri).resize({ width: 512 }).renderAsync();
    const out = await rendered.saveAsync({ format: SaveFormat.JPEG, compress: 0.6, base64: true });
    if (out.base64) setPhoto(out.base64);
  }

  const { data: products } = useProducts();
  const product = editing ? products?.find((p) => p.id === id) : undefined;

  // Prefill the form from the existing product exactly once (a later refetch
  // must not clobber edits the user has started making).
  const hydrated = useRef(false);
  useEffect(() => {
    if (!editing || hydrated.current || !product) return;
    hydrated.current = true;
    setMode('form'); // edit is form-only
    setName(product.name);
    setCategory(product.category ?? '');
    setUnit(product.unit);
    const withSizes = product.sizes.length > 0;
    const withColors = product.colors.length > 0;
    setHasSizes(withSizes);
    setHasColors(withColors);
    setSizes(product.sizes);
    setColorList(product.colors);
    if (withSizes || withColors) {
      const qtys: Record<string, string> = {};
      for (const v of product.variants) qtys[`${v.size ?? ''}|${v.color ?? ''}`] = String(v.qty);
      setVariantQty(qtys);
    } else {
      setStock(String(product.variants[0]?.qty ?? product.qty));
    }
    setCost(String(product.cost_paise / 100));
    setSell(String(product.sell_paise / 100));
    setExistingImageUri(product.image_uri);
  }, [editing, product]);

  const categoryOptions = useMemo(() => {
    const set = new Set<string>();
    for (const p of products ?? []) if (p.category) set.add(p.category);
    return Array.from(set).sort();
  }, [products]);

  const hasVariants = hasSizes || hasColors;
  const combos = useMemo(
    () => buildCombos(hasSizes, sizes, hasColors, colorList),
    [hasSizes, sizes, hasColors, colorList],
  );
  const variantTotal = combos.reduce((s, c) => s + (parseInt(variantQty[c.key] ?? '0', 10) || 0), 0);

  // Required-field validation. Prices must parse to > 0; opening stock must be >= 1
  // (a fresh 0-stock item would immediately trip the low-stock banner).
  const sellPaise = rupeesToPaise(sell);
  const costPaise = rupeesToPaise(cost);
  const sellValid = sellPaise > 0;
  const costValid = costPaise > 0;
  const stockValid = hasVariants ? variantTotal >= 1 : stock.trim().length > 0 && (parseInt(stock, 10) || 0) >= 1;
  const sellBelowCost = sellValid && costValid && sellPaise < costPaise; // soft note only — clearance is allowed

  const addProduct = useAddProduct();
  const updateProduct = useUpdateProduct();
  const deleteProduct = useDeleteProduct();
  const parseItem = useParseInventoryItem();

  // Voice input. The recorder captures a short clip; a JS timer enforces the cap
  // and drives the single completion path (so manual-stop and auto-stop share it).
  const recorder = useAudioRecorder(REC_OPTIONS);
  const recorderState = useAudioRecorderState(recorder);
  const [recording, setRecording] = useState(false);
  const stopTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const finishing = useRef(false); // guard against double completion (timer + tap)
  const pulse = useRef(new Animated.Value(1)).current;

  const remaining = Math.max(0, MAX_REC_SECS - Math.floor(recorderState.durationMillis / 1000));

  // Pulse the mic while recording.
  useEffect(() => {
    if (!recording) return;
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(pulse, { toValue: 0.4, duration: 600, useNativeDriver: true }),
        Animated.timing(pulse, { toValue: 1, duration: 600, useNativeDriver: true }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [recording, pulse]);

  // Map parsed fields into the Form and switch to it for review (never auto-saves).
  function applyParsed(p: Awaited<ReturnType<typeof parseItem.mutateAsync>>) {
    setName(p.name);
    setCategory(p.category);
    const withSizes = p.sizes.length > 0;
    const withColors = p.colors.length > 0;
    setHasSizes(withSizes);
    setHasColors(withColors);
    setSizes(p.sizes);
    setColorList(p.colors);
    setUnit(withSizes || withColors ? 'pcs' : p.unit);
    setStock(p.qty > 0 ? String(p.qty) : '');
    setCost(p.cost_rupees > 0 ? String(p.cost_rupees) : '');
    setSell(p.sell_rupees > 0 ? String(p.sell_rupees) : '');
    setTriedSave(false);
    setError(null);
    setMode('form');
  }

  async function runParse(input: Parameters<typeof parseItem.mutateAsync>[0]) {
    if (parseItem.isPending) return;
    setAiError(null);
    try {
      applyParsed(await parseItem.mutateAsync(input));
    } catch (e) {
      setAiError((e as Error).message ?? 'Could not read that — try again.');
    }
  }

  function runAiParse() {
    const text = aiText.trim();
    if (!text) return;
    void runParse({ text });
  }

  async function startRecording() {
    setAiError(null);
    try {
      const { granted } = await requestRecordingPermissionsAsync();
      if (!granted) {
        setAiError('Microphone access is needed to describe a product by voice.');
        return;
      }
      await setAudioModeAsync({ allowsRecording: true, playsInSilentMode: true });
      finishing.current = false;
      await recorder.prepareToRecordAsync();
      recorder.record();
      setRecording(true);
      stopTimer.current = setTimeout(() => void finishRecording(), MAX_REC_SECS * 1000);
    } catch {
      setAiError('Could not start recording. Please try again.');
      setRecording(false);
    }
  }

  // Stop, read the clip as base64, and send it to Gemini. `cancel` discards it.
  async function finishRecording(cancel = false) {
    if (finishing.current) return;
    finishing.current = true;
    if (stopTimer.current) {
      clearTimeout(stopTimer.current);
      stopTimer.current = null;
    }
    setRecording(false);
    try {
      await recorder.stop();
    } catch {
      /* already stopped */
    }
    if (cancel) return;
    const uri = recorder.uri;
    if (!uri) {
      setAiError('That recording came through empty — please try again.');
      return;
    }
    try {
      const base64 = await readAsStringAsync(uri, { encoding: 'base64' });
      await runParse({ audio: base64, mimeType: audioMimeForUri(uri) });
    } catch {
      setAiError('Could not read that recording — please try again.');
    }
  }

  const saving = addProduct.isPending || updateProduct.isPending;
  const canSave =
    name.trim().length > 0 &&
    (!hasSizes || sizes.length > 0) &&
    (!hasColors || colorList.length > 0) &&
    sellValid &&
    costValid &&
    stockValid &&
    !saving;

  async function save() {
    setTriedSave(true); // surface field-level errors on the offending inputs
    if (!canSave) return;
    setError(null);
    const variants = hasVariants
      ? combos.map((c) => ({ size: c.size, color: c.color, qty: parseInt(variantQty[c.key] ?? '0', 10) || 0 }))
      : [{ size: null, color: null, qty: parseInt(stock, 10) || 0 }];
    const qty = variants.reduce((s, v) => s + v.qty, 0);
    const payload = {
      name: name.trim(),
      code: editing ? product?.code ?? null : null,
      category: category.trim() || null,
      sizes: hasSizes ? sizes : [],
      colors: hasColors ? colorList : [],
      qty,
      unit: hasVariants ? 'pcs' : unit,
      cost_paise: rupeesToPaise(cost),
      sell_paise: rupeesToPaise(sell),
      low_stock_threshold: editing ? product?.low_stock_threshold ?? 5 : 5,
      variants,
      image: photo ?? undefined, // omitted on edit unless a new photo was picked → keeps existing image_uri
    };
    try {
      if (editing && id) {
        await updateProduct.mutateAsync({ id, ...payload });
      } else {
        await addProduct.mutateAsync(payload);
      }
      router.back(); // list refetches via query invalidation
    } catch (e) {
      setError((e as Error).message ?? 'Could not save product');
    }
  }

  function confirmDelete() {
    if (!editing || !id) return;
    Alert.alert(
      'Delete product?',
      `"${product?.name ?? 'This product'}" will be removed from your inventory. Past bills keep their record.`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: async () => {
            try {
              await deleteProduct.mutateAsync(id);
              router.back();
            } catch (e) {
              setError((e as Error).message ?? 'Could not delete product');
            }
          },
        },
      ],
    );
  }

  return (
    <View style={{ flex: 1, backgroundColor: colors.pageBg }}>
      {/* Header */}
      <View style={{ backgroundColor: colors.card, paddingTop: insets.top + 8, paddingBottom: 12, paddingHorizontal: 16, borderBottomWidth: 1, borderBottomColor: colors.border, flexDirection: 'row', alignItems: 'center', gap: 12 }}>
        <Pressable onPress={() => router.back()} hitSlop={8} style={{ width: 36, height: 36, borderRadius: 18, backgroundColor: colors.tintSlate, alignItems: 'center', justifyContent: 'center' }}>
          <Icon name="chevron-left" size={22} color={colors.textPrimary} />
        </Pressable>
        <Text variant="h1" style={{ flex: 1 }}>
          {editing ? 'Edit Item' : 'Add Item'}
        </Text>
        {editing ? (
          <Pressable onPress={confirmDelete} hitSlop={8} disabled={deleteProduct.isPending} style={{ width: 36, height: 36, borderRadius: 18, backgroundColor: colors.alertBg, alignItems: 'center', justifyContent: 'center' }}>
            {deleteProduct.isPending ? <ActivityIndicator size="small" color={colors.alertText} /> : <Icon name="trash-2" size={18} color={colors.alertText} />}
          </Pressable>
        ) : (
          <View style={{ flexDirection: 'row', backgroundColor: colors.tintSlate, borderRadius: radius.pill, padding: 3 }}>
            <Seg label="AI" icon="zap" active={mode === 'ai'} onPress={() => setMode('ai')} />
            <Seg label="Form" active={mode === 'form'} onPress={() => setMode('form')} />
          </View>
        )}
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

          {aiError ? (
            <Text variant="caption" color={colors.alertText}>
              {aiError}
            </Text>
          ) : null}

          {parseItem.isPending ? (
            // Understanding — after typing or a voice clip is captured.
            <View style={{ alignItems: 'center', gap: 12, paddingVertical: 40 }}>
              <ActivityIndicator size="large" color={colors.teal} />
              <Text variant="bodyStrong" color={colors.teal}>
                Understanding…
              </Text>
            </View>
          ) : recording ? (
            // Live recording — no text box, just the mic, a countdown, and controls.
            <View style={{ alignItems: 'center', gap: 20, paddingVertical: 24 }}>
              <Animated.View
                style={{ opacity: pulse, width: 108, height: 108, borderRadius: 54, backgroundColor: colors.tintTeal, alignItems: 'center', justifyContent: 'center' }}
              >
                <View style={{ width: 76, height: 76, borderRadius: 38, backgroundColor: colors.teal, alignItems: 'center', justifyContent: 'center' }}>
                  <Icon name="mic" size={34} color={colors.white} />
                </View>
              </Animated.View>
              <View style={{ alignItems: 'center', gap: 4 }}>
                <Text variant="h1">{fmtClock(recorderState.durationMillis / 1000)}</Text>
                <Text variant="caption" color={colors.textTertiary}>
                  Listening… {remaining}s left. Speak in Hindi, Hinglish, or English.
                </Text>
              </View>
              <View style={{ flexDirection: 'row', gap: 12, alignSelf: 'stretch' }}>
                <Pressable style={{ flex: 1 }} onPress={() => void finishRecording(true)}>
                  <View style={{ height: 52, borderRadius: radius.md, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.card, alignItems: 'center', justifyContent: 'center' }}>
                    <Text variant="bodyStrong" color={colors.textSecondary}>
                      Cancel
                    </Text>
                  </View>
                </Pressable>
                <Pressable style={{ flex: 2 }} onPress={() => void finishRecording(false)}>
                  <GradientCard colors={gradients.revenue} style={{ height: 52, borderRadius: radius.md, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 }}>
                    <Icon name="check" size={18} color={colors.white} />
                    <Text variant="bodyStrong" color={colors.white} style={{ fontSize: 15 }}>
                      Stop & Read
                    </Text>
                  </GradientCard>
                </Pressable>
              </View>
            </View>
          ) : (
            <>
              <View style={{ backgroundColor: colors.card, borderWidth: 1, borderColor: colors.border, borderRadius: radius.lg, borderCurve: 'continuous', padding: 16, minHeight: 140 }}>
                <TextInput
                  value={aiText}
                  onChangeText={(t) => {
                    setAiText(t);
                    if (aiError) setAiError(null);
                  }}
                  placeholder={'e.g. “Purchased 10 Floral Kurtis at ₹1000 each, selling at ₹1750, size S to XXL”'}
                  placeholderTextColor={colors.textTertiary}
                  multiline
                  textAlignVertical="top"
                  style={{ flex: 1, minHeight: 108, fontFamily: 'PlusJakartaSans_500Medium', fontSize: 15, lineHeight: 22, color: colors.textPrimary }}
                />
              </View>

              <View style={{ flexDirection: 'row', gap: 12 }}>
                <Pressable style={{ flex: 1 }} onPress={() => void startRecording()}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, height: 52, borderRadius: radius.md, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.card }}>
                    <Icon name="mic" size={18} color={colors.teal} />
                    <Text variant="bodyStrong" color={colors.teal}>
                      Speak
                    </Text>
                  </View>
                </Pressable>
                <Pressable style={{ flex: 2, opacity: aiText.trim() ? 1 : 0.5 }} onPress={runAiParse} disabled={!aiText.trim()}>
                  <GradientCard colors={gradients.revenue} style={{ height: 52, borderRadius: radius.md, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 }}>
                    <Icon name="zap" size={18} color={colors.white} />
                    <Text variant="bodyStrong" color={colors.white} style={{ fontSize: 15 }}>
                      Add with AI
                    </Text>
                  </GradientCard>
                </Pressable>
              </View>
              <Text variant="caption" color={colors.textTertiary} style={{ textAlign: 'center' }}>
                Tap Speak to describe it out loud, or type above — BillMint fills the form for you to review before saving.
              </Text>
            </>
          )}
        </ScrollView>
      ) : (
        <ScrollView contentContainerStyle={{ padding: 16, gap: 20, paddingBottom: insets.bottom + 100 }} showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled">
          <View style={{ flexDirection: 'row', gap: 14, alignItems: 'center' }}>
            <Pressable
              onPress={() => pickPhoto('library')}
              style={{ width: 84, height: 84, borderRadius: radius.md, borderCurve: 'continuous', overflow: 'hidden', borderWidth: 1.5, borderStyle: photo || existingImageUri ? 'solid' : 'dashed', borderColor: photo || existingImageUri ? colors.border : colors.borderStrong, alignItems: 'center', justifyContent: 'center', gap: 4, backgroundColor: colors.card }}
            >
              {photo ? (
                <Image source={{ uri: `data:image/jpeg;base64,${photo}` }} style={{ width: '100%', height: '100%' }} contentFit="cover" />
              ) : existingImageUri ? (
                <Image source={{ uri: existingImageUri }} style={{ width: '100%', height: '100%' }} contentFit="cover" />
              ) : (
                <>
                  <Icon name="camera" size={22} color={colors.textTertiary} />
                  <Text variant="caption" color={colors.textTertiary}>
                    Photo
                  </Text>
                </>
              )}
            </Pressable>
            <View style={{ flex: 1, gap: 2 }}>
              <Text variant="bodyStrong">Product photo</Text>
              <Text variant="caption">Used to recognise it when you scan</Text>
              <View style={{ flexDirection: 'row', gap: 16, marginTop: 6 }}>
                <Pressable onPress={() => pickPhoto('camera')}>
                  <Text variant="captionStrong" color={colors.teal}>
                    Take photo
                  </Text>
                </Pressable>
                <Pressable onPress={() => pickPhoto('library')}>
                  <Text variant="captionStrong" color={colors.teal}>
                    Choose
                  </Text>
                </Pressable>
                {photo ? (
                  <Pressable onPress={() => setPhoto(null)}>
                    <Text variant="captionStrong" color={colors.textTertiary}>
                      Remove
                    </Text>
                  </Pressable>
                ) : null}
              </View>
            </View>
          </View>

          <View style={{ gap: 8 }}>
            <Label>PRODUCT NAME</Label>
            <Input placeholder="e.g. Floral Kurti Set" value={name} onChangeText={setName} />
          </View>

          <View style={{ gap: 8 }}>
            <Label hint="type to search or create">CATEGORY</Label>
            <Combobox value={category} onChangeText={setCategory} options={categoryOptions} placeholder="e.g. Kurtis" icon="tag" />
          </View>

          <View style={{ gap: 10 }}>
            <Label>PRODUCT OPTIONS</Label>
            <View style={{ flexDirection: 'row', gap: 10 }}>
              <Toggle
                icon="maximize-2"
                label="Has sizes"
                active={hasSizes}
                onPress={() => {
                  const next = !hasSizes;
                  setHasSizes(next);
                  if (next || hasColors) setUnit('pcs');
                }}
              />
              <Toggle
                icon="droplet"
                label="Has colours"
                active={hasColors}
                onPress={() => {
                  const next = !hasColors;
                  setHasColors(next);
                  if (next || hasSizes) setUnit('pcs');
                }}
              />
            </View>
          </View>

          {hasSizes ? (
            <View style={{ gap: 8 }}>
              <Label hint="tap presets or add your own">SIZES</Label>
              <ChipInput values={sizes} onChange={setSizes} presets={SIZE_PRESETS} placeholder="Add a size" autoCapitalize="characters" />
            </View>
          ) : null}

          {hasColors ? (
            <View style={{ gap: 8 }}>
              <Label hint="tap presets or add your own">COLOURS</Label>
              <ChipInput values={colorList} onChange={setColorList} presets={COLOR_PRESETS} placeholder="Add a colour" autoCapitalize="words" />
            </View>
          ) : null}

          {/* Stock — single field, or a per-combination matrix */}
          {hasVariants ? (
            <View style={{ gap: 10 }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
                <Label>STOCK BY VARIANT</Label>
                <Text variant="captionStrong" color={colors.teal}>
                  Total {variantTotal}
                </Text>
              </View>
              {combos.length === 0 ? (
                <Text variant="caption" color={colors.textTertiary}>
                  Add {[hasSizes && sizes.length === 0 ? 'sizes' : '', hasColors && colorList.length === 0 ? 'colours' : ''].filter(Boolean).join(' and ')} above to set stock.
                </Text>
              ) : (
                <Card style={{ padding: 8, gap: 2 }}>
                  {combos.map((c) => (
                    <View key={c.key} style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12, paddingHorizontal: 8, paddingVertical: 4 }}>
                      <Text variant="body" style={{ flex: 1 }}>
                        {c.label}
                      </Text>
                      <View style={{ width: 92 }}>
                        <Input
                          placeholder="0"
                          value={variantQty[c.key] ?? ''}
                          onChangeText={(t) => setVariantQty((prev) => ({ ...prev, [c.key]: t.replace(/[^0-9]/g, '') }))}
                          keyboardType="numeric"
                        />
                      </View>
                    </View>
                  ))}
                </Card>
              )}
              {triedSave && !stockValid ? (
                <Text variant="caption" color={colors.alertText}>
                  Enter opening stock — the total across variants must be at least 1.
                </Text>
              ) : null}
            </View>
          ) : (
            <View style={{ gap: 8 }}>
              <Label>OPENING STOCK</Label>
              <Input placeholder="0" value={stock} onChangeText={(t) => setStock(t.replace(/[^0-9]/g, ''))} keyboardType="numeric" />
              {triedSave && !stockValid ? (
                <Text variant="caption" color={colors.alertText}>
                  Enter opening stock (at least 1).
                </Text>
              ) : null}
            </View>
          )}

          {/* Unit — type-aware */}
          {hasVariants ? (
            <View style={{ gap: 8 }}>
              <Label>UNIT</Label>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: colors.tintSlate, borderWidth: 1, borderColor: colors.border, borderRadius: radius.md, borderCurve: 'continuous', paddingHorizontal: 14, height: 46 }}>
                <Icon name="box" size={16} color={colors.textTertiary} />
                <Text variant="body" color={colors.textSecondary}>
                  Counted in pieces (pcs)
                </Text>
              </View>
            </View>
          ) : (
            <View style={{ gap: 10 }}>
              <Label>UNIT</Label>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
                {UNITS.map((u) => (
                  <Chip key={u} label={u} active={u === unit} onPress={() => setUnit(u)} />
                ))}
              </View>
            </View>
          )}

          <View style={{ flexDirection: 'row', gap: 12, alignItems: 'flex-start' }}>
            <View style={{ flex: 1, gap: 8 }}>
              <Label hint="What you paid">COST PRICE (₹)</Label>
              <Input placeholder="0" value={cost} onChangeText={(t) => setCost(t.replace(/[^0-9.]/g, ''))} keyboardType="numeric" />
              {triedSave && !costValid ? (
                <Text variant="caption" color={colors.alertText}>
                  Enter a cost price above ₹0.
                </Text>
              ) : null}
            </View>
            <View style={{ flex: 1, gap: 8 }}>
              <Label hint="What you charge">SELLING PRICE (₹)</Label>
              <Input placeholder="0" value={sell} onChangeText={(t) => setSell(t.replace(/[^0-9.]/g, ''))} keyboardType="numeric" />
              {triedSave && !sellValid ? (
                <Text variant="caption" color={colors.alertText}>
                  Enter a selling price above ₹0.
                </Text>
              ) : sellBelowCost ? (
                <Text variant="caption" color={colors.textTertiary}>
                  Below cost — selling at a loss.
                </Text>
              ) : null}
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
              {saving ? (
                <ActivityIndicator color={colors.white} />
              ) : (
                <Text variant="bodyStrong" color={colors.white} style={{ fontSize: 16 }}>
                  {editing ? 'Save Changes' : 'Save Product'}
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
