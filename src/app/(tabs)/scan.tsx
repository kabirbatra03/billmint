import { useRef, useState } from 'react';
import { ActivityIndicator, Pressable, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { router } from 'expo-router';
import { CameraView, useCameraPermissions, type BarcodeScanningResult } from 'expo-camera';
import * as ImagePicker from 'expo-image-picker';
import { Text } from '@/components/ui/text';
import { Icon } from '@/components/ui/icon';
import { colors, radius } from '@/theme/tokens';
import { TAB_BAR_HEIGHT } from '@/components/ui/screen';
import { useScan } from '@/providers/scan-provider';

const DARK = '#0b1120';

export default function Scan() {
  const insets = useSafeAreaInsets();
  const [mode, setMode] = useState<'photo' | 'barcode'>('photo');
  const [permission, requestPermission] = useCameraPermissions();
  const [ready, setReady] = useState(false);
  const [capturing, setCapturing] = useState(false);
  const cameraRef = useRef<CameraView>(null);
  const scannedRef = useRef(false);
  const { runScan, reset } = useScan();

  async function takePhoto() {
    if (!ready || capturing) return;
    setCapturing(true);
    try {
      const photo = await cameraRef.current?.takePictureAsync({ quality: 0.5, base64: true });
      if (!photo?.base64) return;
      reset();
      // Kick off the scan and let the result screen show progress; swallow the
      // rejection here so it surfaces via the shared scan state, not as unhandled.
      void runScan({ image: photo.base64, uri: photo.uri, media_type: 'image/jpeg' }).catch(() => {});
      router.push('/scan-result');
    } finally {
      setCapturing(false);
    }
  }

  async function pickFromLibrary() {
    // The iOS simulator has no camera — this lets you scan any image from the
    // photo library (drag one into the simulator to add it) through the same flow.
    const res = await ImagePicker.launchImageLibraryAsync({ mediaTypes: 'images', quality: 0.5, base64: true });
    const asset = res.assets?.[0];
    if (res.canceled || !asset?.base64) return;
    reset();
    void runScan({ image: asset.base64, uri: asset.uri, media_type: asset.mimeType ?? 'image/jpeg' }).catch(() => {});
    router.push('/scan-result');
  }

  function onBarcode(result: BarcodeScanningResult) {
    if (scannedRef.current) return;
    scannedRef.current = true;
    // Look the code up in the searchable inventory; reset the lock shortly after.
    router.push({ pathname: '/product-search', params: { code: result.data } });
    setTimeout(() => (scannedRef.current = false), 1500);
  }

  // Permission still resolving.
  if (!permission) {
    return (
      <View style={{ flex: 1, backgroundColor: DARK, alignItems: 'center', justifyContent: 'center' }}>
        <ActivityIndicator color={colors.white} />
      </View>
    );
  }

  return (
    <View style={{ flex: 1, backgroundColor: DARK, paddingTop: insets.top + 12 }}>
      {/* Title pill */}
      <View style={{ alignItems: 'center' }}>
        <View style={{ backgroundColor: 'rgba(255,255,255,0.08)', borderRadius: radius.pill, paddingHorizontal: 16, paddingVertical: 8 }}>
          <Text variant="bodyStrong" color={colors.white}>
            Scan Product
          </Text>
        </View>
      </View>

      {/* Mode toggle */}
      <View style={{ alignItems: 'center', marginTop: 20 }}>
        <View style={{ flexDirection: 'row', backgroundColor: 'rgba(255,255,255,0.08)', borderRadius: radius.pill, padding: 4 }}>
          <ModePill label="Photo" icon="camera" active={mode === 'photo'} onPress={() => setMode('photo')} />
          <ModePill label="Barcode" icon="maximize" active={mode === 'barcode'} onPress={() => setMode('barcode')} />
        </View>
      </View>

      {/* Viewfinder */}
      <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 32 }}>
        <View style={{ width: '100%', aspectRatio: 0.86, borderRadius: radius.xl, borderCurve: 'continuous', overflow: 'hidden', alignItems: 'center', justifyContent: 'center' }}>
          {permission.granted ? (
            <>
              <CameraView
                ref={cameraRef}
                style={StyleSheetAbsolute}
                facing="back"
                onCameraReady={() => setReady(true)}
                barcodeScannerSettings={mode === 'barcode' ? { barcodeTypes: ['ean13', 'ean8', 'upc_a', 'upc_e', 'code128', 'qr'] } : undefined}
                onBarcodeScanned={mode === 'barcode' ? onBarcode : undefined}
              />
              <Corners />
            </>
          ) : (
            <View style={{ ...StyleSheetAbsolute, backgroundColor: 'rgba(255,255,255,0.04)', alignItems: 'center', justifyContent: 'center', padding: 24, gap: 16 }}>
              <Icon name="camera-off" size={40} color="rgba(255,255,255,0.6)" />
              <Text variant="body" color={colors.white} style={{ textAlign: 'center', opacity: 0.85 }}>
                Camera access is needed to scan products
              </Text>
              <Pressable onPress={requestPermission} style={{ backgroundColor: colors.teal, borderRadius: radius.pill, paddingHorizontal: 20, paddingVertical: 10 }}>
                <Text variant="bodyStrong" color={colors.white}>
                  Enable Camera
                </Text>
              </Pressable>
            </View>
          )}
        </View>
        <Text variant="body" color={colors.white} style={{ textAlign: 'center', marginTop: 20, opacity: 0.8, paddingHorizontal: 16 }}>
          {mode === 'photo'
            ? 'Point your camera at any product to identify it instantly'
            : 'Hold a barcode inside the frame to look it up'}
        </Text>
      </View>

      {/* Shutter */}
      <View style={{ alignItems: 'center', gap: 12, paddingBottom: TAB_BAR_HEIGHT + insets.bottom + 24 }}>
        {mode === 'photo' ? (
          <>
            <Pressable
              onPress={takePhoto}
              disabled={!permission.granted || !ready || capturing}
              style={{
                width: 76,
                height: 76,
                borderRadius: 38,
                backgroundColor: colors.teal,
                alignItems: 'center',
                justifyContent: 'center',
                borderWidth: 4,
                borderColor: 'rgba(255,255,255,0.25)',
                opacity: !permission.granted || !ready || capturing ? 0.5 : 1,
              }}
            >
              {capturing ? <ActivityIndicator color={colors.white} /> : <Icon name="camera" size={30} color={colors.white} />}
            </Pressable>
            <Text variant="caption" color={colors.white} style={{ opacity: 0.6 }}>
              {capturing ? 'Capturing…' : 'Take Photo'}
            </Text>
            <Pressable
              onPress={pickFromLibrary}
              style={{ flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: 'rgba(255,255,255,0.12)', borderRadius: radius.pill, paddingHorizontal: 16, paddingVertical: 9 }}
            >
              <Icon name="image" size={16} color={colors.white} />
              <Text variant="captionStrong" color={colors.white}>
                Pick from library
              </Text>
            </Pressable>
          </>
        ) : (
          <View style={{ height: 88, alignItems: 'center', justifyContent: 'center' }}>
            <Text variant="caption" color={colors.white} style={{ opacity: 0.6 }}>
              Scanning for barcodes…
            </Text>
          </View>
        )}
        <Pressable onPress={() => router.push('/product-search')}>
          <Text variant="bodyStrong" color={colors.white} style={{ textDecorationLine: 'underline' }}>
            Search by name instead →
          </Text>
        </Pressable>
      </View>
    </View>
  );
}

const StyleSheetAbsolute = { position: 'absolute' as const, top: 0, left: 0, right: 0, bottom: 0 };

function ModePill({ label, icon, active, onPress }: { label: string; icon: string; active: boolean; onPress: () => void }) {
  return (
    <Pressable onPress={onPress} style={{ flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: active ? colors.white : 'transparent', borderRadius: radius.pill, paddingHorizontal: 16, paddingVertical: 8 }}>
      <Icon name={icon} size={16} color={active ? colors.textPrimary : 'rgba(255,255,255,0.7)'} />
      <Text variant="bodyStrong" color={active ? colors.textPrimary : 'rgba(255,255,255,0.7)'}>
        {label}
      </Text>
    </Pressable>
  );
}

function Corners() {
  const c = { position: 'absolute' as const, width: 28, height: 28, borderColor: colors.white };
  return (
    <>
      <View style={{ ...c, top: 12, left: 12, borderTopWidth: 3, borderLeftWidth: 3, borderTopLeftRadius: 10 }} />
      <View style={{ ...c, top: 12, right: 12, borderTopWidth: 3, borderRightWidth: 3, borderTopRightRadius: 10 }} />
      <View style={{ ...c, bottom: 12, left: 12, borderBottomWidth: 3, borderLeftWidth: 3, borderBottomLeftRadius: 10 }} />
      <View style={{ ...c, bottom: 12, right: 12, borderBottomWidth: 3, borderRightWidth: 3, borderBottomRightRadius: 10 }} />
    </>
  );
}
