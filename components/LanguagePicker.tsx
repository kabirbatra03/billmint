import { useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { useLanguage } from '@/components/providers/LanguageProvider';
import { languages } from '@/lib/i18n';

export function LanguagePicker({ onSelected }: { onSelected?: () => void }) {
  const { language, selectLanguage, t } = useLanguage();
  const [failed, setFailed] = useState(false);

  return (
    <View className="gap-2" accessibilityRole="radiogroup">
      {languages.map(({ code, name, nativeName }) => {
        const selected = language === code;
        return (
          <Pressable
            key={code}
            accessibilityRole="radio"
            accessibilityState={{ checked: selected }}
            onPress={() => {
              if (selectLanguage(code)) {
                setFailed(false);
                onSelected?.();
              } else {
                setFailed(true);
              }
            }}
            className={`flex-row items-center gap-3 rounded-xl border bg-card px-4 py-2.5 active:opacity-80 ${selected ? 'border-primary' : 'border-border'}`}
          >
            <Text className="flex-1 text-base font-semibold text-foreground">{nativeName}</Text>
            {name !== nativeName && <Text className="text-sm text-muted-foreground">{name}</Text>}
            <View className={`h-5 w-5 items-center justify-center rounded-full border ${selected ? 'border-primary' : 'border-border'}`}>
              {selected && <View className="h-2.5 w-2.5 rounded-full bg-primary" />}
            </View>
          </Pressable>
        );
      })}
      {failed && <Text accessibilityRole="alert" className="text-destructive">{t('Could not save your language. Try again.')}</Text>}
    </View>
  );
}
