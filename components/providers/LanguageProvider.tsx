import { createContext, useContext, useMemo, useState, type ReactNode } from 'react';
import { readBillingValue, writeBillingValue } from '@/lib/billing-storage';
import { resolveLanguage, translate, type Language, type Translator } from '@/lib/i18n';

const storageKey = 'billmint.language';

type LanguagePreference = {
  language: Language;
  hasSelectedLanguage: boolean;
  selectLanguage: (language: Language) => boolean;
  t: Translator;
};

const LanguageContext = createContext<LanguagePreference | null>(null);

export function LanguageProvider({ children }: { children: ReactNode }) {
  const [selected, setSelected] = useState<Language | null>(() => {
    try {
      const stored = readBillingValue(storageKey);
      const language = resolveLanguage(stored);
      return language === stored ? language : null;
    } catch {
      return null;
    }
  });

  const value = useMemo<LanguagePreference>(() => {
    const language = selected ?? 'en';
    return {
      language,
      hasSelectedLanguage: selected !== null,
      selectLanguage(next) {
        try {
          writeBillingValue(storageKey, next);
        } catch {
          // Keep the selection in memory so onboarding still advances if storage is restricted.
        }
        setSelected(next);
        return true;
      },
      t: (message, values) => translate(language, message, values),
    };
  }, [selected]);

  return <LanguageContext.Provider value={value}>{children}</LanguageContext.Provider>;
}

export function useLanguage() {
  const context = useContext(LanguageContext);
  if (!context) throw new Error('useLanguage must be used within LanguageProvider');
  return context;
}
