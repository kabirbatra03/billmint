import { useState, useCallback } from 'react';
import { useRouter, useNavigation } from 'expo-router';
import { View, Text, Pressable } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { LinearGradient } from 'expo-linear-gradient';
import { colors } from '@/constants/colors';
import { Close, Camera, Barcode } from '@/components/ui/icons';

type ScanMode = 'photo' | 'barcode';

export default function ScanScreen() {
  const router = useRouter();
  const navigation = useNavigation();
  const insets = useSafeAreaInsets();
  const [mode, setMode] = useState<ScanMode>('photo');
  const [isScanning, setIsScanning] = useState(false);

  const handleClose = useCallback(() => {
    if (navigation.canGoBack()) {
      router.back();
    } else {
      router.replace('/(tabs)' as any);
    }
  }, [navigation, router]);

  function handleScan() {
    setIsScanning(true);
    setTimeout(() => {
      setIsScanning(false);
      if (mode === 'barcode') {
        router.push('/scan/matches?barcode=match');
      } else {
        router.push('/scan/matches');
      }
    }, 1500);
  }

  return (
    <View className="flex-1 bg-[#0f172a]">
      {/* Placeholder camera view */}
      <View className="absolute inset-0 bg-[#1e293b]">
        <View className="flex-1 opacity-30">
          {mode === 'photo' ? (
            <View className="flex-1 flex-row flex-wrap items-center justify-center content-center gap-4 p-12">
              {['👗', '👚', '🥻', '🧣', '👘', '🌸'].map((emoji, i) => (
                <Text key={i} className="text-5xl opacity-60">
                  {emoji}
                </Text>
              ))}
            </View>
          ) : (
            <View className="flex-1 items-center justify-center">
              <View className="flex-row gap-1">
                {Array.from({ length: 24 }).map((_, i) => (
                  <View
                    key={i}
                    className="bg-white"
                    style={{ width: i % 3 === 0 ? 4 : 2, height: 220, opacity: i % 2 === 0 ? 0.7 : 0.3 }}
                  />
                ))}
              </View>
            </View>
          )}
        </View>
      </View>

      {/* Dark vignette overlays */}
      <View className="absolute inset-x-0 top-0 h-[30%] bg-black/60" />
      <View className="absolute inset-x-0 bottom-0 h-[45%] bg-black/70" />
      <LinearGradient
        colors={['transparent', 'rgba(0,0,0,0.8)']}
        className="absolute inset-x-0 bottom-0 h-[55%]"
        pointerEvents="none"
      />

      {/* Top controls */}
      <View
        className="absolute top-0 left-0 right-0 px-4 pt-4 pb-6 flex-row items-center justify-between"
        style={{ paddingTop: insets.top + 12 }}
      >
        <Pressable
          onPress={handleClose}
          className="w-10 h-10 rounded-full bg-black/40 items-center justify-center"
        >
          <Close size={20} color="#fff" />
        </Pressable>

        <View className="px-5 py-2 rounded-full bg-black/50">
          <Text className="text-white text-sm font-semibold">Scan Product</Text>
        </View>

        <View className="w-10" />
      </View>

      {/* Mode toggle */}
      <View
        className="absolute left-0 right-0 items-center"
        style={{ top: insets.top + 68 }}
      >
        <View className="flex-row rounded-full bg-white p-1">
          <Pressable
            onPress={() => setMode('photo')}
            className={`flex-row items-center px-5 py-2 rounded-full gap-2 ${
              mode === 'photo' ? 'bg-foreground' : 'bg-transparent'
            }`}
          >
            <Camera size={16} color={mode === 'photo' ? '#fff' : '#0f172a'} />
            <Text className={`text-sm font-semibold ${mode === 'photo' ? 'text-white' : 'text-foreground'}`}>
              Photo
            </Text>
          </Pressable>
          <Pressable
            onPress={() => setMode('barcode')}
            className={`flex-row items-center px-5 py-2 rounded-full gap-2 ${
              mode === 'barcode' ? 'bg-foreground' : 'bg-transparent'
            }`}
          >
            <Barcode size={16} color={mode === 'barcode' ? '#fff' : '#0f172a'} />
            <Text className={`text-sm font-semibold ${mode === 'barcode' ? 'text-white' : 'text-foreground'}`}>
              Barcode
            </Text>
          </Pressable>
        </View>
      </View>

      {/* Center frame */}
      <View className="absolute inset-0 items-center justify-center">
        <View className="w-64 h-64 rounded-3xl items-center justify-center">
          <View className="absolute top-0 left-0 w-8 h-8 border-t-4 border-l-4 border-white rounded-tl-2xl" />
          <View className="absolute top-0 right-0 w-8 h-8 border-t-4 border-r-4 border-white rounded-tr-2xl" />
          <View className="absolute bottom-0 left-0 w-8 h-8 border-b-4 border-l-4 border-white rounded-bl-2xl" />
          <View className="absolute bottom-0 right-0 w-8 h-8 border-b-4 border-r-4 border-white rounded-br-2xl" />

          {mode === 'photo' ? (
            <View className="flex-row flex-wrap justify-center gap-3 w-44">
              {['👗', '👚', '🥻', '🧣'].map((emoji, i) => (
                <Text key={i} className="text-4xl opacity-80">
                  {emoji}
                </Text>
              ))}
            </View>
          ) : (
            <Barcode size={64} color="#ffffff" />
          )}
        </View>
      </View>

      {/* Bottom controls */}
      <View
        className="absolute bottom-0 left-0 right-0 px-6 pb-8 items-center"
        style={{ paddingBottom: insets.bottom + 24 }}
      >
        <Text className="text-white/80 text-center text-base mb-6 px-6">
          {mode === 'photo'
            ? 'Point your camera at any product to identify it instantly'
            : 'Align the barcode within the clear frame to scan'}
        </Text>

        <Pressable
          onPress={handleScan}
          disabled={isScanning}
          className="w-20 h-20 rounded-full items-center justify-center mb-3 active:opacity-90"
          style={{ backgroundColor: colors.light.primary }}
        >
          <View className="w-16 h-16 rounded-full border-2 border-white items-center justify-center">
            {mode === 'photo' ? (
              <Camera size={28} color="#fff" />
            ) : (
              <Barcode size={28} color="#fff" />
            )}
          </View>
        </Pressable>

        <Text className="text-white font-semibold mb-6">
          {isScanning ? 'Scanning...' : mode === 'photo' ? 'Take Photo' : 'Scan Barcode'}
        </Text>

        <Pressable onPress={() => router.push('/scan/matches')}>
          <Text className="text-white/80 text-base font-medium">
            Search by name instead <Text className="text-white">→</Text>
          </Text>
        </Pressable>
      </View>
    </View>
  );
}
