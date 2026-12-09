import { messages } from './translations';

export const languages = [
  { code: 'en', name: 'English', nativeName: 'English' },
  { code: 'hi', name: 'Hindi', nativeName: 'हिन्दी' },
  { code: 'hinglish', name: 'Hinglish', nativeName: 'Hinglish' },
  { code: 'mr', name: 'Marathi', nativeName: 'मराठी' },
  { code: 'ta', name: 'Tamil', nativeName: 'தமிழ்' },
  { code: 'te', name: 'Telugu', nativeName: 'తెలుగు' },
  { code: 'gu', name: 'Gujarati', nativeName: 'ગુજરાતી' },
  { code: 'bn', name: 'Bengali', nativeName: 'বাংলা' },
  { code: 'kn', name: 'Kannada', nativeName: 'ಕನ್ನಡ' },
  { code: 'pa', name: 'Punjabi', nativeName: 'ਪੰਜਾਬੀ' },
] as const;

export type Language = typeof languages[number]['code'];
export type Message = keyof typeof messages;
export type Translator = (message: Message, values?: Record<string, string | number>) => string;
const locales: Record<Language, string> = {
  en: 'en-IN', hi: 'hi-IN', hinglish: 'en-IN', mr: 'mr-IN', ta: 'ta-IN',
  te: 'te-IN', gu: 'gu-IN', bn: 'bn-IN', kn: 'kn-IN', pa: 'pa-IN',
};

export function resolveLanguage(value: string | null): Language {
  return languages.find(({ code }) => code === value)?.code ?? 'en';
}

export function translate(language: Language, message: Message, values: Parameters<Translator>[1] = {}): string {
  const localized = language === 'en' ? message : messages[message][language];
  return localized.replace(/\{(\w+)\}/g, (token, name: string) =>
    Object.hasOwn(values, name) ? String(values[name]) : token);
}

export function formatDate(language: Language, date: Date, options?: Intl.DateTimeFormatOptions) {
  return date.toLocaleDateString(locales[language], { ...options, numberingSystem: 'latn' });
}
