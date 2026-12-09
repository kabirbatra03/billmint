import { useRouter } from 'expo-router';
import { View, Text } from 'react-native';
import { LanguagePicker } from '@/components/LanguagePicker';
import { useLanguage } from '@/components/providers/LanguageProvider';
import { ScreenWrapper } from '@/components/ui/ScreenWrapper';

export default function LanguageScreen() {
  const router = useRouter();
  const { t } = useLanguage();

  return (
    <ScreenWrapper className="bg-card">
      <View className="gap-5 px-6 pt-6">
        <View className="items-center gap-2">
          <View className="h-14 w-14 items-center justify-center rounded-2xl bg-primary">
            <Text className="text-3xl font-bold text-primary-foreground">B</Text>
          </View>
          <Text className="text-2xl font-bold text-foreground">BillMint</Text>
          <Text className="text-center text-lg font-semibold text-foreground">{t('Choose your language')}</Text>
        </View>
        <LanguagePicker onSelected={() => router.replace('/(onboarding)')} />
        <Text className="text-center text-sm text-muted-foreground">{t('You can change this anytime in Settings.')}</Text>
      </View>
    </ScreenWrapper>
  );
}
