import assert from 'node:assert/strict';
import test from 'node:test';
import { formatDate, languages, resolveLanguage, translate } from './i18n';
import { messages } from './translations';

const tokens = (value: string) => (value.match(/\{\w+\}/g) ?? []).sort();

test('all ten locales have a nonempty translation with exactly the English placeholders', () => {
  assert.deepEqual(languages.map(({ code }) => code), ['en', 'hi', 'hinglish', 'mr', 'ta', 'te', 'gu', 'bn', 'kn', 'pa']);

  for (const [key, row] of Object.entries(messages)) {
    assert.deepEqual(Object.keys(row).sort(), languages.slice(1).map(({ code }) => code).sort(), key);
    for (const [language, value] of Object.entries(row)) {
      const label = `${language}: ${key}`;
      assert.ok(value.trim(), label);
      assert.ok(!value.includes('\ufffd'), label);
      assert.deepEqual(tokens(value), tokens(key), label);
    }
  }
});

test('unknown or empty persisted language codes use English', () => {
  assert.equal(resolveLanguage(null), 'en');
  assert.equal(resolveLanguage(''), 'en');
  assert.equal(resolveLanguage('xx'), 'en');
  for (const { code } of languages) assert.equal(resolveLanguage(code), code);
});

test('core screen labels use the selected script and Hinglish uses Latin', () => {
  assert.equal(translate('en', 'Add Item'), 'Add Item');
  assert.equal(translate('hinglish', 'Add Item'), 'Item add karein');
  for (const [language, script] of [
    ['hi', /\p{Script=Devanagari}/u], ['mr', /\p{Script=Devanagari}/u],
    ['ta', /\p{Script=Tamil}/u], ['te', /\p{Script=Telugu}/u],
    ['gu', /\p{Script=Gujarati}/u], ['bn', /\p{Script=Bengali}/u],
    ['kn', /\p{Script=Kannada}/u], ['pa', /\p{Script=Gurmukhi}/u],
  ] as const) {
    assert.match(translate(language, 'Add Item'), script);
  }
});

test('Tamil distinguishes signing out from signing in', () => {
  assert.equal(translate('ta', 'Sign Out'), 'வெளியேறவும்');
  assert.notEqual(translate('ta', 'Sign Out'), translate('ta', 'Sign In'));
});

test('Hindi uses shop as a noun and tells merchants to track what sells', () => {
  assert.match(translate('hi', 'Shop GST details'), /^दुकान का GST/);
  assert.match(translate('hi', 'Shop GST details saved.'), /^दुकान का GST.*सहेज दिया गया/);
  assert.match(translate('hi', 'Know your stock levels, get low-stock alerts, and never lose sight of what is selling.'), /जानें कि कौन-से सामान बिक रहे हैं/);
});

test('shop GST and stock onboarding copy is localized in every non-English locale', () => {
  for (const key of [
    'Shop GST details',
    'Shop GST details saved.',
    'Know your stock levels, get low-stock alerts, and never lose sight of what is selling.',
  ] as const) {
    assert.equal(translate('en', key), key);
    for (const { code } of languages.slice(1)) {
      assert.notEqual(translate(code, key), key, code);
    }
  }
  assert.equal(translate('hinglish', 'Shop GST details'), 'Dukaan ki GST jaankari');
  assert.match(translate('mr', 'Know your stock levels, get low-stock alerts, and never lose sight of what is selling.'), /^तुमच्या साठ्यावर/);
});

test('Hinglish copy uses Latin letters without transliteration markers', () => {
  for (const [key, { hinglish }] of Object.entries(messages)) {
    assert.doesNotMatch(hinglish, /(?![A-Za-z])\p{L}|~/u, key);
  }
});

test('password, size example, and theme labels are localized without changing size codes', () => {
  for (const { code } of languages.slice(1)) {
    assert.notEqual(translate(code, 'Password'), 'Password', code);
    assert.match(translate(code, 'e.g. S, M, L'), /S, M, L$/, code);
    assert.notEqual(translate(code, 'e.g. S, M, L'), 'e.g. S, M, L', code);
    if (code !== 'hinglish') assert.notEqual(translate(code, 'Mint Fresh'), 'Mint Fresh', code);
  }
});

test('translation leaves amounts and invoice IDs unchanged and dates use Latin digits', () => {
  const amount = '₹1,24,567.89';
  const invoiceNumber = 'INV-0012';
  for (const { code } of languages) {
    assert.ok(translate(code, 'Save Invoice · {amount}', { amount }).includes(amount));
    assert.ok(translate(code, 'UPI payment QR code for invoice {invoiceNumber}', { invoiceNumber }).includes(invoiceNumber));
    assert.match(translate(code, 'Shop GSTIN'), /GSTIN/);
    assert.match(formatDate(code, new Date('2026-02-26T00:00:00Z'), { timeZone: 'UTC', year: 'numeric' }), /2026/);
  }
});

test('quick-bill CTA and both billing summary counts are localized with the original amount', () => {
  const amount = '₹500';
  for (const { code } of languages) {
    const addToCart = translate(code, 'Add to Cart');
    const single = translate(code, 'Billing {count} Item · {amount}', { count: 1, amount });
    const multiple = translate(code, 'Billing {count} Items · {amount}', { count: 12, amount });
    assert.equal(addToCart === 'Add to Cart', code === 'en', code);
    assert.match(single, /\b1\b/);
    assert.match(multiple, /\b12\b/);
    assert.ok(single.includes(amount) && multiple.includes(amount), code);
    assert.equal(single.startsWith('Billing ') || multiple.startsWith('Billing '), code === 'en', code);
  }
  assert.equal(translate('pa', 'Add to Cart'), 'ਕਾਰਟ ਵਿੱਚ ਸ਼ਾਮਲ ਕਰੋ');
  assert.equal(translate('pa', 'Billing {count} Item · {amount}', { count: 1, amount }), '1 ਚੀਜ਼ ਦਾ ਬਿੱਲ · ₹500');
});

const sampleDate = new Date('2026-02-26T12:00:00Z');
const dashboardDate = { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' } as const;
const reportMonth = { month: 'long', year: 'numeric', timeZone: 'UTC' } as const;
const dateScripts = {
  en: /Feb/,
  hi: /\p{Script=Devanagari}/u,
  hinglish: /Farvari/,
  mr: /\p{Script=Devanagari}/u,
  ta: /\p{Script=Tamil}/u,
  te: /\p{Script=Telugu}/u,
  gu: /\p{Script=Gujarati}/u,
  bn: /\p{Script=Bengali}/u,
  kn: /\p{Script=Kannada}/u,
  pa: /\p{Script=Gurmukhi}/u,
};

function checkLocalizedDates() {
  for (const { code } of languages) {
    const invoice = formatDate(code, new Date(2026, 1, 26, 12));
    const dashboard = formatDate(code, sampleDate, dashboardDate);
    const reportDaily = formatDate(code, sampleDate, { ...reportMonth, day: 'numeric' });
    const reportMonthly = formatDate(code, sampleDate, reportMonth);
    for (const label of [invoice, dashboard, reportDaily, reportMonthly]) {
      assert.match(label, dateScripts[code], code);
      assert.match(label, /2026/, code);
      assert.doesNotMatch(label.replace(/[0-9]/g, ''), /\p{Nd}/u, code);
    }
    for (const label of [invoice, dashboard, reportDaily]) assert.match(label, /26/, code);
  }
}

test('invoice, dashboard, and report dates localize names and keep Latin digits in every locale', () => {
  checkLocalizedDates();
  assert.match(formatDate('hinglish', sampleDate, dashboardDate), /Guruvaar.*Farvari/);
});

test('date labels use bundled month and weekday names when Intl silently falls back to English', (context) => {
  const english = new Intl.DateTimeFormat('en-IN').resolvedOptions();
  context.mock.method(Intl.DateTimeFormat.prototype, 'resolvedOptions', () => english);
  checkLocalizedDates();
  assert.equal(formatDate('pa', sampleDate, dashboardDate), 'ਵੀਰਵਾਰ, 26 ਫ਼ਰਵਰੀ 2026');
  assert.equal(formatDate('pa', sampleDate, reportMonth), 'ਫ਼ਰਵਰੀ 2026');
});

test('date labels survive an Intl runtime that rejects locale options', (context) => {
  context.mock.method(Intl, 'DateTimeFormat', () => { throw new RangeError('Unsupported locale'); });
  assert.equal(formatDate('hi', sampleDate, dashboardDate), 'गुरुवार, 26 फ़रवरी 2026');
  assert.equal(formatDate('en', sampleDate, reportMonth), 'February 2026');
});
