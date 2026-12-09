import { View, Text, Pressable } from 'react-native';
import { useRouter, useNavigation } from 'expo-router';
import { ArrowLeft } from '@/components/ui/icons';
import { colors } from '@/constants/colors';
import { useLanguage } from '@/components/providers/LanguageProvider';

interface HeaderProps {
  title: string;
  showBack?: boolean;
  right?: React.ReactNode;
  onBack?: () => void;
}

export function Header({ title, showBack = true, right, onBack }: HeaderProps) {
  const { t } = useLanguage();
  const router = useRouter();
  const navigation = useNavigation();

  const handleBack = () => {
    if (onBack) {
      onBack();
      return;
    }
    // Guard against pressing back when there is no previous route in the
    // current navigator (e.g. modal opened as the only screen).
    if (navigation.canGoBack()) {
      router.back();
    }
  };

  return (
    <View className="flex-row items-center justify-between px-4 py-3 bg-card border-b border-border">
      <View className="w-10">
        {showBack && (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t('Back')}
            onPress={handleBack}
            className="w-10 h-10 items-center justify-center rounded-full bg-muted"
          >
            <ArrowLeft size={20} color={colors.light.foreground} />
          </Pressable>
        )}
      </View>
      <Text className="flex-1 px-2 text-center text-lg font-bold text-foreground">{title}</Text>
      <View className="w-10 items-end">{right}</View>
    </View>
  );
}
