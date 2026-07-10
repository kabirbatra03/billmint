import { useRef, useState } from 'react';
import { Pressable, ScrollView, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { router } from 'expo-router';
import { Text } from '@/components/ui/text';
import { Icon } from '@/components/ui/icon';
import { GradientCard } from '@/components/ui/card';
import { colors, gradients, radius } from '@/theme/tokens';

const SLIDES = [
  { emoji: '🏪', title: 'Your store,\nsimplified.', body: 'BillMint replaces bulky inventory software with something your whole team can learn in minutes.' },
  { emoji: '✨', title: 'Just tell it\nwhat happened.', body: '"I purchased 10 kurtis at ₹1000 each" — BillMint updates your stock and books, in your language.' },
  { emoji: '📲', title: 'Paperless bills,\ninstantly.', body: 'Send digital bills over WhatsApp, SMS or email. No printer, no paper, no waiting.' },
];

export default function Intro() {
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const [page, setPage] = useState(0);
  const ref = useRef<ScrollView>(null);

  const next = () => {
    if (page < SLIDES.length - 1) {
      ref.current?.scrollTo({ x: (page + 1) * width, animated: true });
      setPage(page + 1);
    } else {
      router.push('/login');
    }
  };

  return (
    <View style={{ flex: 1, backgroundColor: colors.white, paddingTop: insets.top }}>
      <View style={{ alignItems: 'flex-end', paddingHorizontal: 24, paddingVertical: 8 }}>
        <Pressable onPress={() => router.push('/login')} hitSlop={8}>
          <Text variant="bodyStrong" color={colors.textSecondary}>
            Cancel
          </Text>
        </Pressable>
      </View>

      <ScrollView
        ref={ref}
        horizontal
        pagingEnabled
        showsHorizontalScrollIndicator={false}
        onMomentumScrollEnd={(e) => setPage(Math.round(e.nativeEvent.contentOffset.x / width))}
        style={{ flex: 1 }}
      >
        {SLIDES.map((s) => (
          <View key={s.title} style={{ width, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 40, gap: 24 }}>
            <View style={{ width: 96, height: 96, borderRadius: 28, borderCurve: 'continuous', backgroundColor: colors.white, alignItems: 'center', justifyContent: 'center', boxShadow: '0 8px 24px rgba(15,23,42,0.10)' }}>
              <Text style={{ fontSize: 44 }}>{s.emoji}</Text>
            </View>
            <Text variant="title" style={{ fontSize: 30, lineHeight: 38, textAlign: 'center' }}>
              {s.title}
            </Text>
            <Text variant="body" style={{ fontSize: 15, lineHeight: 22, textAlign: 'center' }}>
              {s.body}
            </Text>
          </View>
        ))}
      </ScrollView>

      <View style={{ alignItems: 'center', gap: 24, paddingHorizontal: 24, paddingBottom: insets.bottom + 16 }}>
        <View style={{ flexDirection: 'row', gap: 6 }}>
          {SLIDES.map((_, i) => (
            <View key={i} style={{ height: 6, width: i === page ? 24 : 6, borderRadius: 3, backgroundColor: i === page ? colors.teal : colors.border }} />
          ))}
        </View>
        <Pressable onPress={next} style={{ alignSelf: 'stretch' }}>
          <GradientCard colors={gradients.revenue} style={{ height: 56, borderRadius: radius.lg, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 }}>
            <Text variant="bodyStrong" color={colors.white} style={{ fontSize: 16 }}>
              {page === SLIDES.length - 1 ? 'Get Started' : 'Continue'}
            </Text>
            <Icon name="arrow-right" size={18} color={colors.white} />
          </GradientCard>
        </Pressable>
      </View>
    </View>
  );
}
