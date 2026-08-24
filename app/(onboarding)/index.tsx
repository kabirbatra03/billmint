import { useState } from 'react';
import { useRouter } from 'expo-router';
import { View, Text, Pressable } from 'react-native';
import { ScreenWrapper } from '@/components/ui/ScreenWrapper';
import { Button } from '@/components/ui/Button';

const pages = [
  {
    emoji: '🏪',
    title: 'Your store, simplified.',
    description:
      'Replace bulky inventory software with a clean, mobile-first experience built for Indian small businesses.',
  },
  {
    emoji: '📦',
    title: 'Track every piece.',
    description:
      'Know your stock levels, get low-stock alerts, and never lose sight of what is selling.',
  },
  {
    emoji: '🧾',
    title: 'Send invoices in one tap.',
    description:
      'Create professional bills and share them via WhatsApp, PDF, or print — all in seconds.',
  },
];

export default function OnboardingScreen() {
  const router = useRouter();
  const [page, setPage] = useState(0);
  const isLast = page === pages.length - 1;

  const handleContinue = () => {
    if (isLast) {
      router.replace('/(auth)/sign-in');
    } else {
      setPage((p) => p + 1);
    }
  };

  return (
    <ScreenWrapper scroll={false} className="bg-card">
      <View className="flex-1 px-6 py-8">
        {/* Top bar */}
        <View className="flex-row justify-end">
          <Pressable onPress={() => router.replace('/(auth)/sign-in')}>
            <Text className="text-base text-muted-foreground font-medium">Cancel</Text>
          </Pressable>
        </View>

        {/* Page content */}
        <View className="flex-1 items-center justify-center gap-6">
          <Text className="text-7xl">{pages[page].emoji}</Text>
          <View className="items-center gap-3 px-2">
            <Text className="text-2xl font-bold text-foreground text-center">
              {pages[page].title}
            </Text>
            <Text className="text-base text-muted-foreground text-center leading-6">
              {pages[page].description}
            </Text>
          </View>
        </View>

        {/* Pager */}
        <View className="flex-row justify-center gap-2 mb-6">
          {pages.map((_, index) => (
            <View
              key={index}
              className={`h-2 rounded-full ${
                index === page ? 'w-6 bg-primary' : 'w-2 bg-border'
              }`}
            />
          ))}
        </View>

        {/* CTA */}
        <Button onPress={handleContinue} size="lg" className="w-full">
          {isLast ? 'Get Started — It\'s Free →' : 'Continue →'}
        </Button>
      </View>
    </ScreenWrapper>
  );
}
