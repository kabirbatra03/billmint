import { useCallback, useRef, useState } from 'react';
import { CameraView, useCameraPermissions } from 'expo-camera';
import { useFocusEffect, useIsFocused, useLocalSearchParams, useRouter } from 'expo-router';
import { Image, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { BarcodeScanner } from '@/components/BarcodeScanner';
import { OfflineBillingBanner } from '@/components/OfflineBillingBanner';
import { Button } from '@/components/ui/Button';
import { Barcode, Camera, Close } from '@/components/ui/icons';
import { api } from '@/lib/api';
import { useBillingSession, useShopPermissions } from '@/lib/billing-session';
import { captureProductPhoto } from '@/lib/capture-product-photo';
import { photoMatchCartLine } from '@/lib/catalog';
import { useProducts, type CatalogProduct } from '@/lib/merchant-data';
import { stageProductPhoto } from '@/lib/product-photo-draft';
import { photoUri, type PhotoMatch, type ProductPhoto } from '@/lib/product-vision';
import { useCartStore } from '@/store/cartStore';
import { useLanguage } from '@/components/providers/LanguageProvider';

export default function ScanScreen() {
  const insets = useSafeAreaInsets();
  const { owner } = useBillingSession();
  return (
    <View className="flex-1 bg-[#0f172a]" style={{ paddingTop: insets.top }}>
      <OfflineBillingBanner />
      <ScanContent key={owner} owner={owner} />
    </View>
  );
}

function ScanContent({ owner }: { owner?: string }) {
  const router = useRouter();
  const { mode, productId } = useLocalSearchParams<{ mode?: string; productId?: string }>();
  const [barcode, setBarcode] = useState(false);
  const captureSku = mode === 'sku';
  const onClose = () => router.canGoBack() ? router.back() : router.replace('/(tabs)');

  if (captureSku || barcode) {
    return <BarcodeScanner captureSku={captureSku} onClose={onClose} onPhoto={() => setBarcode(false)} />;
  }
  return (
    <PhotoScanner
      owner={owner}
      productId={mode === 'product-photo' ? productId : undefined}
      inventoryPhoto={mode === 'inventory-photo'}
      onClose={onClose}
      onBarcode={() => setBarcode(true)}
    />
  );
}

function PhotoScanner({ owner, productId, inventoryPhoto, onClose, onBarcode }: {
  owner?: string;
  productId?: string;
  inventoryPhoto: boolean;
  onClose: () => void;
  onBarcode: () => void;
}) {
  const { t } = useLanguage();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const focused = useIsFocused();
  const { permissions: shopPermissions } = useShopPermissions();
  const [permission, requestPermission] = useCameraPermissions();
  const { data: products } = useProducts();
  const camera = useRef<CameraView>(null);
  const operation = useRef<AbortController | null>(null);
  const [ready, setReady] = useState(false);
  const [cameraError, setCameraError] = useState(false);
  const [photo, setPhoto] = useState<ProductPhoto>();
  const [matches, setMatches] = useState<PhotoMatch[]>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const attach = Boolean(productId || inventoryPhoto);
  const headers = owner ? { 'X-BillMint-Owner': owner } : undefined;

  useFocusEffect(useCallback(() => {
    return () => {
      operation.current?.abort();
      operation.current = null;
      setReady(false);
      setBusy(false);
    };
  }, []));

  async function run(action: (signal: AbortSignal) => Promise<void>) {
    if (!owner || operation.current) return;
    const controller = new AbortController();
    operation.current = controller;
    setBusy(true);
    setError('');
    try {
      await action(controller.signal);
    } catch (error) {
      if (!controller.signal.aborted) {
        setError(error instanceof Error ? error.message : t('Something went wrong. Try again.'));
      }
    } finally {
      if (operation.current === controller) {
        operation.current = null;
        setBusy(false);
      }
    }
  }

  async function findMatches(captured: ProductPhoto, signal: AbortSignal) {
    const result = await api<{ matches: PhotoMatch[] }>('/api/products/match', {
      method: 'POST', body: JSON.stringify({ fingerprint: captured.fingerprint }), headers, signal,
    });
    if (!signal.aborted) setMatches(result.matches);
  }

  function takePhoto() {
    if (!camera.current || !ready) return;
    const view = camera.current;
    void run(async (signal) => {
      const picture = await view.takePictureAsync({ quality: 0.65 });
      if (!picture) throw new Error(t('Could not take a photo. Try again.'));
      const captured = await captureProductPhoto(picture, signal);
      if (!captured || signal.aborted) return;
      setPhoto(captured);
      if (!attach) await findMatches(captured, signal);
    });
  }

  function usePhoto() {
    if (!photo || !owner) return;
    if (productId) {
      void run(async (signal) => {
        await api(`/api/products/${encodeURIComponent(productId)}/photo`, {
          method: 'PUT', body: JSON.stringify({ photo }), headers, signal,
        });
        if (!signal.aborted) onClose();
      });
      return;
    }

    const params = { photoDraft: stageProductPhoto(owner, photo) };
    if (inventoryPhoto) router.dismissTo({ pathname: '/inventory/add', params });
    else router.push({ pathname: '/inventory/add', params });
  }

  function retake() {
    setReady(false);
    setPhoto(undefined);
    setMatches(undefined);
    setError('');
  }

  function billMatch(match: PhotoMatch) {
    if (!shopPermissions.canBill && shopPermissions.canInventory) {
      router.push({ pathname: '/inventory/edit', params: { id: match.id } } as any);
      return;
    }
    void run(async (signal) => {
      const { product } = await api<{ product: CatalogProduct }>(`/api/products/${encodeURIComponent(match.id)}`, {
        headers, signal, cache: 'no-store',
      });
      if (signal.aborted) return;

      if (product.variants.length !== 1) {
        router.push({ pathname: '/product/[id]', params: { id: product.id, mode: 'scan' } });
        return;
      }

      const [variant] = product.variants;
      const cachedVariant = products?.find(({ id }) => id === product.id)?.variants.find(({ id }) => id === variant.id);
      const { items, addItem } = useCartStore.getState();
      const line = photoMatchCartLine(product, variant, items, cachedVariant);
      if (!line) {
        setError(t('{name} is out of stock.', { name: product.name }));
        return;
      }
      addItem(line);
      router.dismissTo('/(tabs)/cart');
    });
  }

  return (
    <View className="flex-1">
      <View className="flex-row items-center justify-between px-4 py-3">
        <Pressable accessibilityRole="button" accessibilityLabel={t('Close scanner')} onPress={onClose}
          className="w-10 h-10 rounded-full bg-black/40 items-center justify-center">
          <Close size={20} color="#fff" />
        </Pressable>
        <Text className="text-white font-semibold">{attach ? t('Product Photo') : t('Scan Product')}</Text>
        <View className="w-10" />
      </View>
      <ScrollView contentContainerStyle={{ paddingBottom: insets.bottom + 16 }}>
        {!attach && (
          <View className="self-center flex-row rounded-full bg-white p-1">
            <View className="flex-row items-center px-5 py-2 rounded-full gap-2 bg-foreground">
              <Camera size={16} color="#fff" />
              <Text className="text-sm font-semibold text-white">{t('Photo')}</Text>
            </View>
            <Pressable accessibilityRole="button" disabled={busy} onPress={onBarcode}
              className="flex-row items-center px-5 py-2 rounded-full gap-2">
              <Barcode size={16} color="#0f172a" />
              <Text className="text-sm font-semibold text-foreground">{t('Barcode')}</Text>
            </Pressable>
          </View>
        )}

        <View className={`mx-4 mt-4 rounded-3xl overflow-hidden bg-[#1e293b] items-center justify-center ${photo ? 'h-40' : 'aspect-square'}`}>
          {photo ? (
            <Image accessibilityLabel={t('Captured product photo')} source={{ uri: photoUri(photo.jpeg) }}
              style={StyleSheet.absoluteFill} resizeMode="contain" />
          ) : permission?.granted && !cameraError && focused ? (
            <>
              <CameraView ref={camera} facing="back" style={StyleSheet.absoluteFill}
                onCameraReady={() => setReady(true)} onMountError={() => setCameraError(true)} />
              <View pointerEvents="none" className="absolute inset-5 rounded-2xl border-2 border-white/80" />
            </>
          ) : (
            <View className="items-center gap-3 px-6">
              <Camera size={32} color="#fff" />
              <Text className="text-white text-center">
                {cameraError ? t('Could not open the camera.')
                  : permission && !permission.canAskAgain ? t('Allow camera access in your device settings.')
                    : t('Allow camera access to take a product photo.')}
              </Text>
              {cameraError ? (
                <Button size="sm" onPress={() => { setReady(false); setCameraError(false); }}>{t('Retry camera')}</Button>
              ) : permission?.canAskAgain && !permission.granted ? (
                <Button size="sm" onPress={() => void requestPermission().catch(() => setCameraError(true))}>{t('Allow camera access')}</Button>
              ) : null}
            </View>
          )}
        </View>

        <View className="px-4 pt-4 gap-3">
          {error !== '' && <Text accessibilityLiveRegion="polite" className="text-white">{error}</Text>}
          {!photo ? (
            <>
              <Text className="text-white text-center">{t('Center one item in the frame with good lighting.')}</Text>
              <Button loading={busy} disabled={!ready || cameraError || !owner} onPress={takePhoto}>{t('Take Photo')}</Button>
            </>
          ) : (
            <>
              {attach ? (
                <Button onPress={usePhoto} loading={busy}>{productId ? t('Save product photo') : t('Use this photo')}</Button>
              ) : matches ? (
                <>
                  <Text accessibilityLiveRegion="polite" className="text-white text-lg font-semibold">
                    {matches.length ? t('Possible matches') : t('No matching items found')}
                  </Text>
                  {matches.length > 0 && (
                    <Text className="text-white/80">{t('Check the photo and name, then tap the correct item to bill it.')}</Text>
                  )}
                  {busy && <Text accessibilityLiveRegion="polite" className="text-white">{t('Checking the current item price…')}</Text>}
                  {matches.map((match) => (
                    <Pressable key={match.id} disabled={busy} accessibilityRole="button" accessibilityLabel={t('Bill {name}, {sku}', { name: match.name, sku: match.sku })}
                      onPress={() => billMatch(match)} className="rounded-2xl bg-card p-3 flex-row gap-3 items-center">
                      <Image source={{ uri: photoUri(match.jpeg) }} className="w-14 h-14 rounded-lg" />
                      <View className="flex-1">
                        <Text className="text-foreground font-semibold">{match.name}</Text>
                        <Text className="text-muted-foreground text-sm">{match.sku}</Text>
                      </View>
                    </Pressable>
                  ))}
                  {shopPermissions.canInventory && (
                    <Button disabled={busy} onPress={usePhoto}>{t('Add as new item')}</Button>
                  )}
                </>
              ) : busy ? (
                <Text accessibilityLiveRegion="polite" className="text-white text-center">{t('Looking for items in your shop…')}</Text>
              ) : (
                <Button onPress={() => void run((signal) => findMatches(photo, signal))}>{t('Retry matching')}</Button>
              )}
              <Button variant="outline" disabled={busy} onPress={retake}>{t('Retake photo')}</Button>
            </>
          )}
          {!attach && (
            <Pressable accessibilityRole="button" disabled={busy} onPress={() => router.push('/scan/matches')}
              className="self-center p-2">
              <Text className="text-white text-base font-medium">{t('Search by name instead →')}</Text>
            </Pressable>
          )}
        </View>
      </ScrollView>
    </View>
  );
}
