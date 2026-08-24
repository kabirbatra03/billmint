import { useState } from 'react';
import { useRouter } from 'expo-router';
import { View, Text, Pressable } from 'react-native';
import { ScreenWrapper } from '@/components/ui/ScreenWrapper';
import { Badge } from '@/components/ui/Badge';

const languages = [
  { code: 'en', name: 'English', native: 'English', flag: '🇬🇧' },
  { code: 'hi', name: 'Hindi', native: 'हिन्दी', flag: '🇮🇳' },
];

export default function LanguageScreen() {
  const router = useRouter();
  const [selected, setSelected] = useState<string | null>(null);

  const handleSelect = (code: string) => {
    setSelected(code);
    // Small delay so the user sees the selected state before moving on.
    setTimeout(() => {
      router.replace('/(onboarding)' as any);
    }, 150);
  };

  return (
    <ScreenWrapper scroll={false} className="bg-card">
      <View className="flex-1 px-6 py-8 items-center justify-between">
        {/* Logo pill */}
        <View className="flex-row items-center gap-2 bg-primary-light rounded-full px-3 py-1.5 self-center mt-4">
          <View className="w-7 h-7 rounded-full bg-primary items-center justify-center">
            <Text className="text-primary-foreground font-bold text-sm">B</Text>
          </View>
          <Text className="text-foreground font-semibold">BillMint</Text>
          <Badge variant="success" className="px-2 py-0.5">
            MVP
          </Badge>
        </View>

        {/* Hero */}
        <View className="items-center gap-4">
          <View className="w-28 h-28 rounded-3xl bg-primary items-center justify-center shadow-sm">
            <Text className="text-primary-foreground text-6xl font-bold">B</Text>
          </View>
          <View className="items-center gap-1">
            <Text className="text-3xl font-bold text-foreground">BillMint</Text>
            <Text className="text-base text-muted-foreground">
              Inventory · Billing · Growth
            </Text>
          </View>
        </View>

        {/* Language selector */}
        <View className="w-full gap-4">
          <View className="items-center gap-1">
            <Text className="text-lg font-semibold text-foreground">Choose your language</Text>
            <Text className="text-base text-muted-foreground">अपनी भाषा चुने</Text>
          </View>

          <View className="flex-row gap-3">
            {languages.map((lang) => {
              const isSelected = selected === lang.code;
              return (
                <Pressable
                  key={lang.code}
                  onPress={() => handleSelect(lang.code)}
                  className={`flex-1 items-center gap-3 bg-card border rounded-2xl p-5 active:opacity-90 ${
                    isSelected ? 'border-primary border-2' : 'border-border'
                  }`}
                >
                  <Text className="text-4xl">{lang.flag}</Text>
                  <View className="items-center">
                    <Text className="text-base font-semibold text-foreground">{lang.name}</Text>
                    <Text className="text-sm text-muted-foreground">{lang.native}</Text>
                  </View>
                </Pressable>
              );
            })}
          </View>
        </View>

        {/* Footer note */}
        <Text className="text-xs text-muted-foreground text-center">
          You can change this anytime in Settings · Settings में बदलें
        </Text>
      </View>
    </ScreenWrapper>
  );
}
