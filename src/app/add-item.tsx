import { useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Alert, Animated, Modal, Pressable, ScrollView, TextInput, View } from 'react-native';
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
import { useProfile } from '@/hooks/use-profile';
import { rupeesToPaise, DEFAULT_LOW_STOCK_THRESHOLD } from '@/lib/format';
import { GST_RATES, formatGstRate, parseGstRate } from '@/lib/tax';
import { diffProduct, type ProductChange } from '@/lib/product-diff';
import { getBusinessType, COMMON_OPTION_NAMES, type BusinessTypeDef } from '@/lib/business-types';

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

const GST = GST_RATES.map(formatGstRate);

let _uid = 0;
const uid = () => `o${++_uid}`;

// One product dimension being edited (e.g. name "Size", values ["S","M"]). Seeded
// from the vendor's business template (custom:false, with tap-able presets) or
// added by the vendor via "+ Add a variation" (custom:true, no presets).
type OptionDraft = { id: string; name: string; presets: string[]; values: string[]; custom: boolean };

type Combo = { key: string; label: string; attributes: Record<string, string> };

// Options actually in play: named AND with at least one value. An empty option
// (e.g. a "Size" section the vendor left blank) is ignored, so the product is
// treated as simple until values are added.
function activeOptions(options: OptionDraft[]): OptionDraft[] {
  return options.filter((o) => o.name.trim().length > 0 && o.values.length > 0);
}

/** Cartesian product across all active options → one combo per combination. Key
 *  and label use the active-option order so they stay stable for edit hydration. */
function buildCombos(options: OptionDraft[]): Combo[] {
  const active = activeOptions(options);
  if (active.length === 0) return [];
  let acc: Record<string, string>[] = [{}];
  for (const o of active) {
    const name = o.name.trim();
    const next: Record<string, string>[] = [];
    for (const c of acc) for (const v of o.values) next.push({ ...c, [name]: v });
    acc = next;
  }
  return acc.map((attributes) => {
    const vals = active.map((o) => attributes[o.name.trim()]);
    return { key: vals.join('|'), label: vals.join(' · '), attributes };
  });
}

const comboKeyFor = (attributes: Record<string, string>, active: OptionDraft[]) =>
  active.map((o) => attributes[o.name.trim()] ?? '').join('|');

const isSizeName = (name: string) => name.trim().toLowerCase().includes('size');

/**
 * Field label with an optional hint. The hint sits inline at the right edge on
 * a full-width field; pass `stacked` inside a narrow (half-width) column, where
 * there is no room beside the title and the two would otherwise collide.
 */
function Label({ children, hint, stacked = false }: { children: string; hint?: string; stacked?: boolean }) {
  return (
    <View
      style={
        stacked
          ? { gap: 3 }
          : { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 }
      }
    >
      <Text variant="overline" style={{ letterSpacing: 0.4, flexShrink: 1 }}>
        {children}
      </Text>
      {hint ? (
        <Text variant="caption" color={colors.textTertiary} style={{ fontStyle: 'italic', flexShrink: 1 }} numberOfLines={1}>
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

/** One dimension's editor: a header (fixed label for template dimensions, an
 *  editable name for custom ones) with a remove control, and a ChipInput of its
 *  values. Copy never uses "variant/option/attribute" — it speaks the dimension
 *  name the vendor sees ("Sizes", "Colours", "Weight"). */
function OptionEditor({
  option,
  usedNames,
  onChangeName,
  onChangeValues,
  onRemove,
}: {
  option: OptionDraft;
  usedNames: string[];
  onChangeName: (name: string) => void;
  onChangeValues: (values: string[]) => void;
  onRemove: () => void;
}) {
  const nameSuggestions = COMMON_OPTION_NAMES.filter((n) => !usedNames.includes(n) || n === option.name);
  return (
    <View style={{ gap: 8 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
        {option.custom ? (
          <View style={{ flex: 1 }}>
            <Combobox value={option.name} onChangeText={onChangeName} options={nameSuggestions} placeholder="e.g. Weight, Material" icon="sliders" />
          </View>
        ) : (
          <Text variant="overline" style={{ flex: 1, letterSpacing: 0.4 }}>
            {option.name.toUpperCase()}
          </Text>
        )}
        <Pressable onPress={onRemove} hitSlop={8} style={{ width: 30, height: 30, borderRadius: 15, backgroundColor: colors.tintSlate, alignItems: 'center', justifyContent: 'center' }}>
          <Icon name="x" size={16} color={colors.textSecondary} />
        </Pressable>
      </View>
      <ChipInput
        values={option.values}
        onChange={onChangeValues}
        presets={option.presets}
        placeholder={`Add ${option.name.trim() ? option.name.trim().toLowerCase() : 'a value'}`}
        autoCapitalize={isSizeName(option.name) ? 'characters' : 'words'}
      />
    </View>
  );
}

export default function AddItem() {
  const insets = useSafeAreaInsets();
  const { id, mode: modeParam } = useLocalSearchParams<{ id?: string; mode?: string }>();
  const editing = !!id;
  // Honor an initial ?mode=ai (e.g. from the Home AI Assistant card); editing is always form-only.
  const [mode, setMode] = useState<'ai' | 'form'>(!editing && modeParam === 'ai' ? 'ai' : 'form');
  const { data: profile } = useProfile();
  const template: BusinessTypeDef = useMemo(() => getBusinessType(profile?.business_type), [profile?.business_type]);
  const shopThreshold = profile?.low_stock_threshold ?? DEFAULT_LOW_STOCK_THRESHOLD;

  const [name, setName] = useState('');
  const [category, setCategory] = useState('');
  const [options, setOptions] = useState<OptionDraft[]>([]);
  const [unit, setUnit] = useState('pcs');
  const [gst, setGst] = useState('5%');
  const [stock, setStock] = useState('');
  const [variantQty, setVariantQty] = useState<Record<string, string>>({});
  const [perVariantPricing, setPerVariantPricing] = useState(false);
  const [variantSell, setVariantSell] = useState<Record<string, string>>({});
  const [fillAll, setFillAll] = useState('');
  const [cost, setCost] = useState('');
  const [sell, setSell] = useState('');
  const [threshold, setThreshold] = useState(''); // blank = inherit the shop default
  const [photo, setPhoto] = useState<string | null>(null); // base64 JPEG (~512px), only set when a NEW photo is picked
  const [existingImageUri, setExistingImageUri] = useState<string | null>(null); // current stored photo when editing
  const [error, setError] = useState<string | null>(null);
  const [triedSave, setTriedSave] = useState(false); // reveal field errors only after a Save attempt
  // Edit-mode save waiting on confirmation: what changes, and what to write.
  const [pending, setPending] = useState<{ changes: ProductChange[]; payload: ReturnType<typeof buildPayload> } | null>(null);
  const [aiText, setAiText] = useState(''); // AI tab: the free-text description
  const [aiError, setAiError] = useState<string | null>(null);

  // Picked photos have failed to appear on device with nothing surfaced, so each
  // stage is named and logged: a thrown error reports which one, and the logs
  // separate "user cancelled" from "encoded 0 bytes" from "never rendered".
  async function pickPhoto(source: 'camera' | 'library') {
    setError(null);
    let stage = 'permission';
    try {
      if (source === 'camera') {
        const perm = await ImagePicker.requestCameraPermissionsAsync();
        if (!perm.granted) {
          setError('Camera permission is needed to take a product photo.');
          return;
        }
      }
      stage = 'picker';
      const res = await (source === 'camera'
        ? ImagePicker.launchCameraAsync({ mediaTypes: 'images', allowsEditing: true, aspect: [1, 1], quality: 1 })
        : ImagePicker.launchImageLibraryAsync({ mediaTypes: 'images', allowsEditing: true, aspect: [1, 1], quality: 1 }));
      const asset = res.assets?.[0];
      console.log('[photo] picker', { source, canceled: res.canceled, assets: res.assets?.length ?? 0, uri: asset?.uri });
      if (res.canceled || !asset?.uri) return;
      // Shrink to a small square thumbnail we embed + store (keeps the row light).
      stage = 'resize';
      const rendered = await ImageManipulator.manipulate(asset.uri).resize({ width: 512 }).renderAsync();
      stage = 'encode';
      const out = await rendered.saveAsync({ format: SaveFormat.JPEG, compress: 0.6, base64: true });
      console.log('[photo] encoded', { width: out.width, height: out.height, base64: out.base64?.length ?? 0 });
      if (!out.base64) {
        setError('That photo could not be read. Please try a different one.');
        return;
      }
      setPhoto(out.base64);
    } catch (e) {
      const message = (e as Error)?.message ?? String(e);
      console.log('[photo] failed', { stage, message });
      setError(`Could not add that photo (${stage}): ${message}`);
    }
  }

  const { data: products } = useProducts();
  const product = editing ? products?.find((p) => p.id === id) : undefined;

  // Seed a NEW item's dimensions from the vendor's business template, once the
  // profile (and therefore the template) is known. Grocery/general seed nothing —
  // the form stays a plain name/price/stock, no options UI shown.
  const seeded = useRef(false);
  useEffect(() => {
    if (editing || seeded.current || !profile) return;
    seeded.current = true;
    setOptions(template.optionTemplates.map((t) => ({ id: uid(), name: t.name, presets: t.presets, values: [], custom: false })));
    setUnit(template.units[0] ?? 'pcs');
  }, [editing, profile, template]);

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
    const templateNames = new Set(template.optionTemplates.map((t) => t.name));
    const presetOf = (n: string) => template.optionTemplates.find((t) => t.name === n)?.presets ?? [];
    const opts: OptionDraft[] = product.options.map((o) => ({
      id: uid(),
      name: o.name,
      presets: presetOf(o.name),
      values: o.values,
      custom: !templateNames.has(o.name),
    }));
    setOptions(opts);
    if (opts.length > 0) {
      const active = activeOptions(opts);
      const qtys: Record<string, string> = {};
      const sells: Record<string, string> = {};
      let perVar = false;
      for (const v of product.variants) {
        const key = comboKeyFor(v.attributes, active);
        qtys[key] = String(v.qty);
        if (v.sell_paise != null) {
          sells[key] = String(v.sell_paise / 100);
          perVar = true;
        }
      }
      setVariantQty(qtys);
      setVariantSell(sells);
      setPerVariantPricing(perVar);
    } else {
      setStock(String(product.variants[0]?.qty ?? product.qty));
    }
    setCost(String(product.cost_paise / 100));
    setSell(String(product.sell_paise / 100));
    setThreshold(String(product.low_stock_threshold));
    setGst(formatGstRate(product.gst_rate));
    setExistingImageUri(product.image_uri);
  }, [editing, product, template]);

  const categoryOptions = useMemo(() => {
    const set = new Set<string>();
    for (const p of products ?? []) if (p.category) set.add(p.category);
    for (const c of template.categories) set.add(c);
    return Array.from(set).sort();
  }, [products, template]);

  const unitChips = useMemo(() => Array.from(new Set([...template.units, unit])), [template, unit]);

  const combos = useMemo(() => buildCombos(options), [options]);
  const hasVariants = combos.length > 0;
  const variantTotal = combos.reduce((s, c) => s + (parseInt(variantQty[c.key] ?? '0', 10) || 0), 0);
  const usedNames = options.map((o) => o.name).filter(Boolean);

  function addOption() {
    setOptions((prev) => [...prev, { id: uid(), name: '', presets: [], values: [], custom: true }]);
  }
  function updateOption(id: string, patch: Partial<OptionDraft>) {
    setOptions((prev) => prev.map((o) => (o.id === id ? { ...o, ...patch } : o)));
  }
  function removeOption(id: string) {
    setOptions((prev) => prev.filter((o) => o.id !== id));
  }
  function applyFillAll() {
    const v = fillAll.trim();
    if (!v) return;
    setVariantQty(Object.fromEntries(combos.map((c) => [c.key, v])));
  }

  // Required-field validation. Prices must parse to > 0; opening stock must be >= 1
  // (a fresh 0-stock item would immediately trip the low-stock banner).
  const sellPaise = rupeesToPaise(sell);
  const costPaise = rupeesToPaise(cost);
  const sellValid = sellPaise > 0;
  const costValid = costPaise > 0;
  const stockValid = hasVariants ? variantTotal >= 1 : stock.trim().length > 0 && (parseInt(stock, 10) || 0) >= 1;
  const sellBelowCost = sellValid && costValid && sellPaise < costPaise; // soft note only — clearance is allowed
  // Left blank (or cleared to 0) the item just follows the shop default.
  const thresholdValue = Math.max(1, parseInt(threshold, 10) || shopThreshold);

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
  // The AI extracts generic named dimensions (Size, Color, Weight, …); map each
  // into the editor. When the AI finds none, keep the business-template seed.
  function applyParsed(p: Awaited<ReturnType<typeof parseItem.mutateAsync>>) {
    setName(p.name);
    setCategory(p.category);
    const templateNames = new Set(template.optionTemplates.map((t) => t.name));
    const presetOf = (n: string) => template.optionTemplates.find((t) => t.name === n)?.presets ?? [];
    if (p.options.length > 0) {
      setOptions(p.options.map((o) => ({ id: uid(), name: o.name, presets: presetOf(o.name), values: o.values, custom: !templateNames.has(o.name) })));
    } else {
      setOptions(template.optionTemplates.map((t) => ({ id: uid(), name: t.name, presets: t.presets, values: [], custom: false })));
    }
    setVariantQty({});
    setVariantSell({});
    setPerVariantPricing(false);
    setUnit(p.unit || template.units[0] || 'pcs');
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
  const canSave = name.trim().length > 0 && sellValid && costValid && stockValid && !saving;

  function buildPayload() {
    const active = activeOptions(options);
    const optionsPayload = active.map((o) => ({ name: o.name.trim(), values: o.values }));
    const defaultSell = rupeesToPaise(sell);
    const variants = hasVariants
      ? combos.map((c) => {
          const raw = perVariantPricing ? (variantSell[c.key] ?? '').trim() : '';
          const override = raw ? rupeesToPaise(raw) : 0;
          return {
            attributes: c.attributes,
            label: c.label,
            qty: parseInt(variantQty[c.key] ?? '0', 10) || 0,
            // Only store an override when it's set AND differs from the product price.
            sell_paise: override > 0 && override !== defaultSell ? override : null,
          };
        })
      : [{ attributes: {}, qty: parseInt(stock, 10) || 0 }];
    const qty = variants.reduce((s, v) => s + v.qty, 0);
    return {
      name: name.trim(),
      code: editing ? product?.code ?? null : null,
      category: category.trim() || null,
      options: optionsPayload,
      qty,
      unit,
      cost_paise: costPaise,
      sell_paise: defaultSell,
      low_stock_threshold: thresholdValue,
      gst_rate: parseGstRate(gst),
      variants,
      image: photo ?? undefined, // omitted on edit unless a new photo was picked → keeps existing image_uri
    };
  }

  async function commit(payload: ReturnType<typeof buildPayload>) {
    setPending(null);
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

  // New items save straight away. Editing an existing one goes through a
  // confirmation listing exactly which fields change — an edit can silently
  // rewrite stock across every variant, so the vendor sees it first.
  async function save() {
    setTriedSave(true); // surface field-level errors on the offending inputs
    if (!canSave) return;
    setError(null);
    const payload = buildPayload();
    if (!editing || !product) {
      await commit(payload);
      return;
    }
    const changes = diffProduct(product, payload);
    if (changes.length === 0) {
      router.back(); // nothing edited — no write, no confirmation
      return;
    }
    setPending({ changes, payload });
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
            <Combobox value={category} onChangeText={setCategory} options={categoryOptions} placeholder={template.categories[0] ? `e.g. ${template.categories[0]}` : 'e.g. Snacks'} icon="tag" />
          </View>

          {/* Dimensions (sizes / colours / etc.) — pre-named from the business
              template; a plain item simply has none. */}
          {options.map((o) => (
            <OptionEditor
              key={o.id}
              option={o}
              usedNames={usedNames}
              onChangeName={(nm) => updateOption(o.id, { name: nm })}
              onChangeValues={(vals) => updateOption(o.id, { values: vals })}
              onRemove={() => removeOption(o.id)}
            />
          ))}

          <Pressable onPress={addOption} style={{ flexDirection: 'row', alignItems: 'center', gap: 8, alignSelf: 'flex-start', paddingVertical: 6 }}>
            <View style={{ width: 26, height: 26, borderRadius: 13, backgroundColor: colors.tintTeal, alignItems: 'center', justifyContent: 'center' }}>
              <Icon name="plus" size={16} color={colors.teal} />
            </View>
            <Text variant="bodyStrong" color={colors.teal}>
              {options.length > 0 ? 'Add another variation' : 'Add sizes, colours, or variations'}
            </Text>
          </Pressable>

          {/* Stock — single field, or a per-combination matrix */}
          {hasVariants ? (
            <View style={{ gap: 10 }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
                <Label>{perVariantPricing ? 'STOCK & PRICE' : 'STOCK'}</Label>
                <Text variant="captionStrong" color={colors.teal}>
                  Total {variantTotal}
                </Text>
              </View>

              {/* Fill-down so a big grid isn't dozens of taps. */}
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                <Text variant="caption" color={colors.textSecondary} style={{ flex: 1 }}>
                  Same stock for all?
                </Text>
                <View style={{ width: 84 }}>
                  <Input placeholder="0" value={fillAll} onChangeText={(t) => setFillAll(t.replace(/[^0-9]/g, ''))} keyboardType="numeric" />
                </View>
                <Pressable onPress={applyFillAll} style={{ paddingHorizontal: 14, height: 52, borderRadius: radius.md, backgroundColor: colors.tintTeal, alignItems: 'center', justifyContent: 'center' }}>
                  <Text variant="captionStrong" color={colors.teal}>
                    Apply
                  </Text>
                </Pressable>
              </View>

              <Card style={{ padding: 8, gap: 2 }}>
                {combos.map((c) => (
                  <View key={c.key} style={{ flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 8, paddingVertical: 4 }}>
                    <Text variant="body" style={{ flex: 1 }}>
                      {c.label}
                    </Text>
                    <View style={{ width: 78 }}>
                      <Input
                        placeholder="0"
                        value={variantQty[c.key] ?? ''}
                        onChangeText={(t) => setVariantQty((prev) => ({ ...prev, [c.key]: t.replace(/[^0-9]/g, '') }))}
                        keyboardType="numeric"
                      />
                    </View>
                    {perVariantPricing ? (
                      <View style={{ width: 88 }}>
                        <Input
                          placeholder={sell || '₹'}
                          value={variantSell[c.key] ?? ''}
                          onChangeText={(t) => setVariantSell((prev) => ({ ...prev, [c.key]: t.replace(/[^0-9.]/g, '') }))}
                          keyboardType="numeric"
                        />
                      </View>
                    ) : null}
                  </View>
                ))}
              </Card>

              <Pressable onPress={() => setPerVariantPricing((v) => !v)} style={{ flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 4 }}>
                <Icon name={perVariantPricing ? 'check-square' : 'square'} size={18} color={perVariantPricing ? colors.teal : colors.textTertiary} />
                <Text variant="caption" color={colors.textSecondary}>
                  Different price for each variation
                </Text>
              </Pressable>

              {triedSave && !stockValid ? (
                <Text variant="caption" color={colors.alertText}>
                  Enter opening stock — the total must be at least 1.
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

          {/* Unit — from the business template, editable */}
          <View style={{ gap: 10 }}>
            <Label>UNIT</Label>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
              {unitChips.map((u) => (
                <Chip key={u} label={u} active={u === unit} onPress={() => setUnit(u)} />
              ))}
            </View>
          </View>

          <View style={{ flexDirection: 'row', gap: 12, alignItems: 'flex-start' }}>
            <View style={{ flex: 1, gap: 8 }}>
              <Label stacked hint="What you paid">COST PRICE (₹)</Label>
              <Input placeholder="0" value={cost} onChangeText={(t) => setCost(t.replace(/[^0-9.]/g, ''))} keyboardType="numeric" />
              {triedSave && !costValid ? (
                <Text variant="caption" color={colors.alertText}>
                  Enter a cost price above ₹0.
                </Text>
              ) : null}
            </View>
            <View style={{ flex: 1, gap: 8 }}>
              <Label stacked hint={hasVariants ? 'Default for all' : 'What you charge'}>SELLING PRICE (₹)</Label>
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

          {/* Per-item low-stock threshold. Starts from the shop default set in
              Settings; only items that sell faster or slower need their own. */}
          <View style={{ gap: 8 }}>
            <Label hint="when to warn you">LOW STOCK BELOW</Label>
            <Input
              placeholder={String(shopThreshold)}
              value={threshold}
              onChangeText={(t) => setThreshold(t.replace(/[^0-9]/g, ''))}
              keyboardType="numeric"
              icon="alert-triangle"
            />
            <Text variant="caption" color={colors.textTertiary}>
              {thresholdValue === shopThreshold
                ? `Using your shop default of ${shopThreshold}.`
                : `This item warns at ${thresholdValue}; your shop default is ${shopThreshold}.`}
            </Text>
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

      <ChangesSheet
        pending={pending}
        saving={saving}
        onCancel={() => setPending(null)}
        onConfirm={() => pending && void commit(pending.payload)}
      />
    </View>
  );
}

/** Bottom sheet listing every field an edit-save will change, before it writes. */
function ChangesSheet({
  pending,
  saving,
  onCancel,
  onConfirm,
}: {
  pending: { changes: ProductChange[] } | null;
  saving: boolean;
  onCancel: () => void;
  onConfirm: () => void;
}) {
  const insets = useSafeAreaInsets();
  const changes = pending?.changes ?? [];
  return (
    <Modal visible={!!pending} transparent animationType="slide" onRequestClose={onCancel}>
      <View style={{ flex: 1, backgroundColor: 'rgba(15,23,42,0.45)', justifyContent: 'flex-end' }}>
        <Pressable style={{ flex: 1 }} onPress={onCancel} />
        <View style={{ backgroundColor: colors.card, borderTopLeftRadius: radius.lg, borderTopRightRadius: radius.lg, borderCurve: 'continuous', paddingTop: 20, paddingHorizontal: 16, paddingBottom: insets.bottom + 16, gap: 14 }}>
          <View style={{ gap: 4 }}>
            <Text variant="h2">Save these changes?</Text>
            <Text variant="caption" color={colors.textSecondary}>
              {changes.length === 1 ? '1 field changes' : `${changes.length} fields change`} on this item.
            </Text>
          </View>

          <ScrollView style={{ maxHeight: 320 }} contentContainerStyle={{ gap: 8 }}>
            {changes.map((c) => (
              <View key={c.label} style={{ backgroundColor: colors.tintSlate, borderRadius: radius.md, borderCurve: 'continuous', padding: 12, gap: 6 }}>
                <Text variant="overline" style={{ letterSpacing: 0.4 }}>
                  {c.label.toUpperCase()}
                </Text>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                  <Text variant="caption" color={colors.textTertiary} style={{ flexShrink: 1, textDecorationLine: 'line-through' }}>
                    {c.from}
                  </Text>
                  <Icon name="arrow-right" size={13} color={colors.textTertiary} />
                  <Text variant="captionStrong" style={{ flexShrink: 1 }}>
                    {c.to}
                  </Text>
                </View>
              </View>
            ))}
          </ScrollView>

          <View style={{ flexDirection: 'row', gap: 10 }}>
            <Pressable onPress={onCancel} style={{ flex: 1, height: 50, borderRadius: radius.md, borderCurve: 'continuous', backgroundColor: colors.tintSlate, alignItems: 'center', justifyContent: 'center' }}>
              <Text variant="bodyStrong" color={colors.textSecondary}>
                Keep editing
              </Text>
            </Pressable>
            <Pressable onPress={onConfirm} disabled={saving} style={{ flex: 1, opacity: saving ? 0.6 : 1 }}>
              <GradientCard colors={gradients.revenue} style={{ height: 50, borderRadius: radius.md, alignItems: 'center', justifyContent: 'center' }}>
                {saving ? (
                  <ActivityIndicator color={colors.white} />
                ) : (
                  <Text variant="bodyStrong" color={colors.white}>
                    Save
                  </Text>
                )}
              </GradientCard>
            </Pressable>
          </View>
        </View>
      </View>
    </Modal>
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
