import { useRouter } from 'expo-router';
import { ScrollView, View, Text } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { LanguagePicker } from '@/components/LanguagePicker';
import { useLanguage } from '@/components/providers/LanguageProvider';
import { Button } from '@/components/ui/Button';
import { ScreenWrapper } from '@/components/ui/ScreenWrapper';

export default function LanguageScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { language, selectLanguage, t } = useLanguage();

  const handleContinue = () => {
    selectLanguage(language);
    router.replace('/(onboarding)');
  };

  return (
    <ScreenWrapper scroll={false} className="bg-card">
      <ScrollView
        className="flex-1"
        contentContainerClassName="gap-5 px-6 pb-6 pt-6"
        showsVerticalScrollIndicator={false}
      >
        <View className="items-center gap-2">
          <View className="h-14 w-14 items-center justify-center rounded-2xl bg-primary">
            <Text className="text-3xl font-bold text-primary-foreground">B</Text>
          </View>
          <Text className="text-2xl font-bold text-foreground">BillMint</Text>
          <Text className="text-center text-lg font-semibold text-foreground">{t('Choose your language')}</Text>
        </View>
        <LanguagePicker />
      </ScrollView>
      <View
        className="border-t border-border bg-card px-6 pt-3"
        style={{ paddingBottom: Math.max(insets.bottom, 16) }}
      >
        <Button onPress={handleContinue} size="lg" className="w-full">
          {t('Continue →')}
        </Button>
        <Text className="mt-2 text-center text-xs text-muted-foreground">
          {t('You can change this anytime in Settings.')}
        </Text>
      </View>
    </ScreenWrapper>
  );
}
