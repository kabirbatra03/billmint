import { useCallback, useRef, useState } from 'react';
import { CameraView, useCameraPermissions, type BarcodeSettings } from 'expo-camera';
import { useFocusEffect, useIsFocused, useRouter } from 'expo-router';
import { Keyboard, Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { Barcode, Camera, Close } from '@/components/ui/icons';
import { barcodeMatches } from '@/lib/barcode';
import { useShopPermissions } from '@/lib/billing-session';
import { cartLine, catalogSummary, variantCartQuantity, variantStock } from '@/lib/catalog';
import { useProducts } from '@/lib/merchant-data';
import { useCartStore } from '@/store/cartStore';
import { useLanguage } from '@/components/providers/LanguageProvider';

const barcodeScannerSettings: BarcodeSettings = {
  barcodeTypes: ['ean13', 'ean8', 'upc_a', 'upc_e', 'code128', 'code39', 'qr'],
};
const repeatDelay = 2000;

type Props = {
  captureSku: boolean;
  onClose: () => void;
  onPhoto: () => void;
};

export function BarcodeScanner({ captureSku, onClose, onPhoto }: Props) {
  const { t } = useLanguage();
  const router = useRouter();
  const isFocused = useIsFocused();
  const insets = useSafeAreaInsets();
  const { permissions: shopPermissions } = useShopPermissions();
  const [permission, requestPermission] = useCameraPermissions();
  const { data: products, loading, error } = useProducts();
  const [torch, setTorch] = useState(false);
  const [cameraError, setCameraError] = useState(false);
  const [codeInput, setCodeInput] = useState('');
  const [notice, setNotice] = useState('');
  const [unknownCode, setUnknownCode] = useState('');
  const [hasAdded, setHasAdded] = useState(false);
  const blocked = useRef(false);
  const lastCameraReads = useRef(new Map<string, number>());

  useFocusEffect(useCallback(() => {
    blocked.current = Boolean(unknownCode);
    return () => setTorch(false);
  }, [unknownCode]));

  const canRead = captureSku || Boolean(products && !loading && !error);
  const showCamera = permission?.granted && !cameraError && isFocused;

  async function enableCamera() {
    setCameraError(false);
    try {
      await requestPermission();
    } catch {
      setCameraError(true);
    }
  }

  function handleCameraRead(value: string) {
    const code = value.trim();
    if (!code) return;

    const now = Date.now();
    const lastSeen = lastCameraReads.current.get(code);
    for (const [key, seenAt] of lastCameraReads.current) {
      if (now - seenAt >= repeatDelay) lastCameraReads.current.delete(key);
    }
    lastCameraReads.current.set(code, now);
    if (lastSeen === undefined || now - lastSeen >= repeatDelay) handleCode(code);
  }

  function handleCode(value: string) {
    const code = value.trim();
    if (!code || blocked.current || !canRead || !isFocused) return;

    setCodeInput('');
    setNotice('');
    Keyboard.dismiss();

    if (captureSku) {
      blocked.current = true;
      router.dismissTo({
        pathname: '/inventory/add',
        params: { sku: code, capturedAt: String(Date.now()) },
      });
      return;
    }

    const matches = barcodeMatches(products ?? [], code);
    if (matches.length > 1) {
      blocked.current = true;
      router.push({ pathname: '/scan/matches', params: { barcode: code } });
      return;
    }

    const [match] = matches;
    if (!match) {
      blocked.current = true;
      setUnknownCode(code);
      return;
    }

    const { product, variant: exactVariant } = match;
    if (!shopPermissions.canBill && shopPermissions.canInventory) {
      blocked.current = true;
      router.push({ pathname: '/inventory/edit', params: { id: product.id } } as any);
      return;
    }
    if (!exactVariant && product.variants.length > 1) {
      blocked.current = true;
      router.push({ pathname: '/product/[id]', params: { id: product.id, mode: 'scan' } });
      return;
    }

    const variant = exactVariant ?? product.variants[0];
    const { items, addItem } = useCartStore.getState();
    const inCart = variant ? variantCartQuantity(items, variant) : 0;
    const label = variant && variant.name !== 'Default' ? `${product.name} (${variant.name})` : product.name;
    if (!variant || variantStock(variant) <= inCart) {
      setNotice(t('{label} is out of stock.', { label }));
      return;
    }

    addItem(cartLine(catalogSummary(product), variant, 1));
    setHasAdded(true);
    setNotice(t('Added {label} — {value2} in cart', { label, value2: inCart + 1 }));
  }

  function scanAgain() {
    blocked.current = false;
    setUnknownCode('');
  }

  return (
    <View className="flex-1 bg-[#0f172a]">
      <View className="flex-row items-center justify-between px-4 py-3">
        <Pressable accessibilityRole="button" accessibilityLabel={t('Close scanner')} onPress={onClose} className="w-10 h-10 rounded-full bg-black/40 items-center justify-center">
          <Close size={20} color="#fff" />
        </Pressable>
        <Text className="text-white font-semibold">{captureSku ? t('Scan SKU') : t('Scan Product')}</Text>
        <View className="w-10" />
      </View>

      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ paddingBottom: insets.bottom + 16 }}>
        {!captureSku && (
          <View className="self-center flex-row rounded-full bg-white p-1">
            <Pressable accessibilityRole="button" onPress={onPhoto} className="flex-row items-center px-5 py-2 rounded-full gap-2">
              <Camera size={16} color="#0f172a" />
              <Text className="text-sm font-semibold text-foreground">{t('Photo')}</Text>
            </Pressable>
            <View className="flex-row items-center px-5 py-2 rounded-full gap-2 bg-foreground">
              <Barcode size={16} color="#fff" />
              <Text className="text-sm font-semibold text-white">{t('Barcode')}</Text>
            </View>
          </View>
        )}

        <View className="mx-4 mt-4 h-56 rounded-3xl overflow-hidden bg-[#1e293b] items-center justify-center">
          {showCamera ? (
            <>
              <CameraView
                facing="back"
                style={StyleSheet.absoluteFill}
                enableTorch={torch}
                barcodeScannerSettings={barcodeScannerSettings}
                onBarcodeScanned={canRead && !unknownCode ? ({ data }) => handleCameraRead(data) : undefined}
                onMountError={() => setCameraError(true)}
              />
              <View pointerEvents="none" className="w-56 h-28 rounded-2xl border-2 border-white" />
              {Platform.OS !== 'web' && (
                <Pressable accessibilityRole="button" onPress={() => setTorch((value) => !value)} className="absolute right-3 top-3 rounded-full bg-black/60 px-3 py-2">
                  <Text className="text-white text-sm font-medium">{torch ? t('Turn torch off') : t('Turn torch on')}</Text>
                </Pressable>
              )}
            </>
          ) : (
            <View className="items-center gap-3 px-4">
              <Barcode size={32} color="#fff" />
              <Text className="text-white text-center">
                {cameraError
                  ? t('Camera unavailable. Enter the code manually instead.')
                  : permission?.status === 'denied'
                    ? t('Camera access denied. Allow camera access in settings or enter the code manually.')
                    : t('Allow camera access to scan a product barcode.')}
              </Text>
              {!cameraError && permission?.canAskAgain && (
                <Button variant="outline" size="sm" onPress={enableCamera}>{t('Allow camera access')}</Button>
              )}
            </View>
          )}
        </View>

        <View className="px-4 pt-4 gap-3">
          {showCamera && <Text className="text-white text-center">{t('Align the barcode inside the frame')}</Text>}
          {!captureSku && (error || loading) && (
            <Text accessibilityLiveRegion="polite" className="text-white">
              {error ? t('Could not load products: {error}', { error }) : t('Loading products…')}
            </Text>
          )}
          {notice !== '' && (
            <Text accessibilityLiveRegion="polite" className="text-white font-semibold">{notice}</Text>
          )}
          {unknownCode ? (
            <View className="rounded-2xl bg-card p-4 gap-3">
              <Text accessibilityLiveRegion="polite" className="text-foreground font-semibold">{t('No product with code {unknownCode}', { unknownCode })}</Text>
              {shopPermissions.canInventory && (
                <Button onPress={() => router.push({ pathname: '/inventory/add', params: { sku: unknownCode } })}>{t('Add as new item')}</Button>
              )}
              <Button variant="outline" onPress={scanAgain}>{t('Scan again')}</Button>
            </View>
          ) : (
            <View className="flex-row items-center gap-2">
              <Input
                accessibilityLabel={t('Enter code manually')}
                placeholder={t('Enter code manually')}
                value={codeInput}
                onChangeText={setCodeInput}
                onSubmitEditing={() => handleCode(codeInput)}
                autoCapitalize="none"
                autoCorrect={false}
                returnKeyType="go"
                containerClassName="flex-1"
              />
              <Button disabled={!codeInput.trim() || !canRead} onPress={() => handleCode(codeInput)}>{t('Submit')}</Button>
            </View>
          )}
          {hasAdded && <Button variant="outline" onPress={() => router.dismissTo('/(tabs)/cart')}>{t('View cart')}</Button>}
          {!captureSku && (
            <Pressable accessibilityRole="button" onPress={() => router.push('/scan/matches')} className="self-center p-2">
              <Text className="text-white text-base font-medium">{t('Search by name instead →')}</Text>
            </Pressable>
          )}
        </View>
      </ScrollView>
    </View>
  );
}
