import { Pressable, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { router } from 'expo-router';
import { Text } from '@/components/ui/text';
import { Icon } from '@/components/ui/icon';
import { GradientCard } from '@/components/ui/card';
import { colors, gradients, radius } from '@/theme/tokens';

const SHARE = [
  { id: 'whatsapp', label: 'WhatsApp', icon: 'message-circle', color: colors.emerald, active: true },
  { id: 'email', label: 'Email', icon: 'mail', color: colors.teal },
  { id: 'sms', label: 'SMS', icon: 'message-square', color: colors.orange },
  { id: 'copy', label: 'Copy', icon: 'share-2', color: colors.textSecondary },
];

export default function BillSuccess() {
  const insets = useSafeAreaInsets();
  return (
    <View style={{ flex: 1, backgroundColor: colors.pageBg, paddingTop: insets.top }}>
      <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 32, gap: 12 }}>
        <View style={{ width: 108, height: 108, borderRadius: 54, backgroundColor: colors.emerald, alignItems: 'center', justifyContent: 'center', boxShadow: '0 12px 32px rgba(5,150,105,0.35)' }}>
          <View style={{ width: 60, height: 60, borderRadius: 30, borderWidth: 3, borderColor: colors.white, alignItems: 'center', justifyContent: 'center' }}>
            <Icon name="check" size={30} color={colors.white} />
          </View>
        </View>
        <Text variant="title" style={{ marginTop: 16 }}>
          Invoice Sent!
        </Text>
        <Text variant="body" style={{ fontSize: 15 }}>
          <Text variant="bodyStrong" style={{ fontSize: 15 }}>
            Priya Sharma
          </Text>{' '}
          will receive it shortly
        </Text>
        <Text variant="title" color={colors.teal} style={{ marginTop: 8 }}>
          ₹1,750
        </Text>
        <Text variant="caption">INV-3691 · 5 Jul 2026</Text>
      </View>

      <View style={{ paddingHorizontal: 16, paddingBottom: insets.bottom + 16, gap: 16 }}>
        <View style={{ flexDirection: 'row', gap: 10 }}>
          {SHARE.map((s) => (
            <View key={s.id} style={{ flex: 1, alignItems: 'center', gap: 6, paddingVertical: 14, borderRadius: radius.md, borderCurve: 'continuous', borderWidth: 1.5, borderColor: s.active ? colors.emerald : colors.border, backgroundColor: s.active ? colors.tintGreen : colors.card }}>
              <Icon name={s.icon} size={20} color={s.color} />
              <Text variant="caption" color={s.color}>
                {s.label}
              </Text>
            </View>
          ))}
        </View>

        <View style={{ flexDirection: 'row', gap: 12 }}>
          <Pressable onPress={() => router.replace('/(tabs)/cart')} style={{ flex: 1, height: 52, borderRadius: radius.md, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.card, alignItems: 'center', justifyContent: 'center' }}>
            <Text variant="bodyStrong">New Invoice</Text>
          </Pressable>
          <Pressable onPress={() => router.replace('/(tabs)')} style={{ flex: 1 }}>
            <GradientCard colors={gradients.revenue} style={{ height: 52, borderRadius: radius.md, alignItems: 'center', justifyContent: 'center' }}>
              <Text variant="bodyStrong" color={colors.white} style={{ fontSize: 15 }}>
                Back to Home
              </Text>
            </GradientCard>
          </Pressable>
        </View>
      </View>
    </View>
  );
}
