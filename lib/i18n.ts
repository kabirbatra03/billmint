import { dateNames } from './date-names';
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

export function resolveLanguage(value: string | null): Language {
  return languages.find(({ code }) => code === value)?.code ?? 'en';
}

export function translate(language: Language, message: Message, values: Parameters<Translator>[1] = {}): string {
  const localized = language === 'en' ? message : messages[message][language];
  return localized.replace(/\{(\w+)\}/g, (token, name: string) =>
    Object.hasOwn(values, name) ? String(values[name]) : token);
}

type DateLabelOptions = {
  timeZone?: 'UTC';
  year?: 'numeric';
  month?: 'short' | 'long';
  day?: 'numeric';
  weekday?: 'long';
};

const invoiceDateOptions = { day: 'numeric', month: 'short', year: 'numeric' } as const;

export function formatDate(language: Language, date: Date, options: DateLabelOptions = invoiceDateOptions) {
  if (Number.isNaN(date.getTime())) return '—';

  if (language !== 'hinglish') {
    try {
      const formatter = new Intl.DateTimeFormat(`${language}-IN`, {
        ...options, numberingSystem: 'latn', calendar: 'gregory',
      });
      const { locale, numberingSystem } = formatter.resolvedOptions();
      if (locale.split('-')[0] === language && numberingSystem === 'latn') {
        const label = formatter.format(date);
        if (language === 'en' || !(options.month || options.weekday) || /[\u0900-\u0d7f]/.test(label)) return label;
      }
    } catch {
      // Some Hermes builds lack locale data or reject Intl options.
    }
  }

  const utc = options.timeZone === 'UTC';
  const names = dateNames[language];
  const weekday = names.weekdays[utc ? date.getUTCDay() : date.getDay()];
  const month = names.months[utc ? date.getUTCMonth() : date.getMonth()];
  const parts = [
    options.day && (utc ? date.getUTCDate() : date.getDate()),
    options.month && (language === 'en' && options.month === 'short' ? month.slice(0, 3) : month),
    options.year && (utc ? date.getUTCFullYear() : date.getFullYear()),
  ].filter((part) => part !== undefined).join(' ');
  return options.weekday ? [weekday, parts].filter(Boolean).join(', ') : parts;
}
