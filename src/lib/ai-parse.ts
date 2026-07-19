// Server-only: Google Gemini natural-language inventory parser. A shopkeeper
// describes a product in one sentence (Hindi / Hinglish / Marathi / Tamil /
// English) and Gemini returns the structured fields the Add Item form needs.
// Uses Gemini's structured-output mode (responseSchema) so the reply is always
// valid JSON in our shape. Holds GEMINI_API_KEY and must only be imported from
// API routes — mirrors src/lib/embeddings.ts (the Voyage scan helper).

/** A variation dimension the AI found, e.g. { name: "Size", values: ["S","M"] }. */
export type ParsedOption = { name: string; values: string[] };

/** Parsed product from natural language (money in RUPEES; the form converts to
 *  paise on save via rupeesToPaise). Missing fields come back as ""/0/[]. */
export type ParsedInventoryItem = {
  name: string;
  category: string;
  qty: number;
  unit: string;
  options: ParsedOption[];
  cost_rupees: number;
  sell_rupees: number;
};

// gemini-3.5-flash (the current GA full-Flash tier) — chosen over the cheaper
// flash-lite for production because it reads Indian number words (hazaar/lakh) and
// transcribes spoken Hinglish audio far more reliably; per-parse cost is still a
// fraction of a paisa. (Note: there is no plain gemini-3.1-flash on the API — the
// 3.1 line ships only flash-lite; 3.5-flash is the full Flash successor.)
const MODEL = process.env.AI_MODEL ?? 'gemini-3.5-flash';
const ENDPOINT = (model: string) =>
  `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`;

export function hasGeminiKey(): boolean {
  return !!process.env.GEMINI_API_KEY;
}

// Units the form offers — steer Gemini toward one of these so the value drops
// straight into the form's unit picker. Keep in sync with UNITS in add-item.tsx.
const UNITS = ['pcs', 'kg', 'g', 'litre', 'ml', 'metre', 'dozen', 'box', 'packet', 'pair'];

const SYSTEM = `You extract structured inventory data from a shopkeeper's spoken or typed description of a product they stock. The description may be in Hindi, Hinglish (Hindi written in Latin script), Marathi, Tamil, or English — often mixed.

Extract these fields:
- name: the product name, in the language given (transliterate Devanagari/Tamil to readable Latin script). Title-case it.
- category: a short product category (e.g. "Kurtis", "Sarees", "Grocery"). Empty string if unclear.
- qty: opening stock as a whole number. 0 if not mentioned.
- unit: the counting unit. Choose the closest of: ${UNITS.join(', ')}. Default "pcs".
- options: the variation dimensions this product comes in, as a list of {name, values}. The business may be ANY kind of shop, so detect whatever dimensions fit: {"name":"Size","values":["S","M","L"]}, {"name":"Color","values":["Red","Blue"]}, {"name":"Weight","values":["1kg","5kg"]}, {"name":"Material","values":["Steel"]}, {"name":"Flavour","values":["Mango"]}, {"name":"Strength","values":["500mg"]}, {"name":"Portion","values":["Half","Full"]}. Use a short, singular, Title-case name. Expand ranges like "S to XXL" to every value in between. Empty array if the product has no variations.
- cost_rupees: purchase/cost price PER SINGLE UNIT in Indian rupees, as a plain number. Strip "₹", "rs", "rupees". 0 if not mentioned.
- sell_rupees: selling price PER SINGLE UNIT in Indian rupees, as a plain number. 0 if not mentioned.

Numbers — apply this to EVERY numeric field (quantity, cost price, selling price alike), whether the number is spoken as words or digits:
- Digit words: "ek"=1, "do"=2, "teen"=3, "chaar"=4, "paanch"=5, "chhe"=6, "saat"=7, "aath"=8, "nau"=9, "das"=10, "gyaarah"=11, "baarah"=12, "bees"=20, "pachaas"=50.
- Scale words: "sau"=100, "hazaar"/"hazar"/"hajaar"=1000, "lakh"=100000, "crore"=10000000. Apply the multiplier before the scale: "do hazaar"=2000, "teen hazaar"=3000, "paanch sau"=500, "das hazaar"=10000, "sava lakh"=125000.
- Fractions: "dhai"=2.5 ("dhai sau"=250), "dedh"=1.5 ("dedh hazaar"=1500), "sava"=1.25, "paune"=0.75.
- Counting words: "darjan"=12 (a dozen), "jodi"/"pair"=2.
- A bare scale word means its full value: "hazaar"=1000 (never 100), "lakh"=100000. Never shrink a scale word down to a smaller magnitude.
- Return every number as a plain integer/decimal in full (2000, not "2 hazaar" or 2).

Rules: prices are per one unit, never the total. If only a total and quantity are given, divide to get the per-unit price. Never invent values — use "", 0, or [] when a field is absent.`;

// Gemini responseSchema (OpenAPI subset). Type names are the REST enum strings.
const RESPONSE_SCHEMA = {
  type: 'OBJECT',
  properties: {
    name: { type: 'STRING' },
    category: { type: 'STRING' },
    qty: { type: 'INTEGER' },
    unit: { type: 'STRING', enum: UNITS },
    options: {
      type: 'ARRAY',
      items: {
        type: 'OBJECT',
        properties: {
          name: { type: 'STRING' },
          values: { type: 'ARRAY', items: { type: 'STRING' } },
        },
        required: ['name', 'values'],
        propertyOrdering: ['name', 'values'],
      },
    },
    cost_rupees: { type: 'NUMBER' },
    sell_rupees: { type: 'NUMBER' },
  },
  required: ['name', 'category', 'qty', 'unit', 'options', 'cost_rupees', 'sell_rupees'],
  propertyOrdering: ['name', 'category', 'qty', 'unit', 'options', 'cost_rupees', 'sell_rupees'],
} as const;

function num(v: unknown): number {
  const n = typeof v === 'number' ? v : Number(v);
  return Number.isFinite(n) && n > 0 ? n : 0;
}

function strArray(v: unknown): string[] {
  if (!Array.isArray(v)) return [];
  return v.map((x) => String(x).trim()).filter(Boolean);
}

function optionArray(v: unknown): ParsedOption[] {
  if (!Array.isArray(v)) return [];
  const out: ParsedOption[] = [];
  for (const o of v) {
    if (!o || typeof o !== 'object') continue;
    const name = String((o as Record<string, unknown>).name ?? '').trim();
    const values = strArray((o as Record<string, unknown>).values);
    if (name && values.length > 0) out.push({ name, values });
  }
  return out;
}

// Gemini's inline-data cap is 20MB for the whole request; voice clips are capped
// client-side (~30s mono) so they land near ~1MB, but guard here too in case a
// caller sends something oversized. Measured on the base64 string length.
export const MAX_AUDIO_BASE64_LEN = 15_000_000; // ~11MB decoded

// Audio formats Gemini accepts for understanding. iOS records WAV, Android AAC.
const AUDIO_MIME_TYPES = ['audio/wav', 'audio/mp3', 'audio/aac', 'audio/ogg', 'audio/flac', 'audio/aiff'];

export function isSupportedAudioMime(mime: string): boolean {
  return AUDIO_MIME_TYPES.includes(mime);
}

// Send the user parts (text or an inline audio clip) to Gemini with our schema
// and coerce the reply into ParsedInventoryItem. Shared by the text + audio paths.
async function requestGemini(
  userParts: unknown[],
  categories: string[],
): Promise<ParsedInventoryItem> {
  const key = process.env.GEMINI_API_KEY;
  if (!key) throw new Error('GEMINI_API_KEY not set');

  const system =
    categories.length > 0
      ? `${SYSTEM}\n\nThe shop already uses these categories — reuse an exact match when it fits, otherwise pick a new short one: ${categories.join(', ')}.`
      : SYSTEM;

  const res = await fetch(ENDPOINT(MODEL), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'x-goog-api-key': key },
    body: JSON.stringify({
      systemInstruction: { parts: [{ text: system }] },
      contents: [{ role: 'user', parts: userParts }],
      generationConfig: {
        responseMimeType: 'application/json',
        responseSchema: RESPONSE_SCHEMA,
        temperature: 0,
      },
    }),
  });

  if (!res.ok) {
    const body = await res.text().catch(() => '');
    throw new Error(`Gemini parse failed (${res.status}): ${body.slice(0, 200)}`);
  }

  const json = (await res.json()) as {
    candidates?: { content?: { parts?: { text?: string }[] } }[];
  };
  const raw = json.candidates?.[0]?.content?.parts?.[0]?.text;
  if (!raw) throw new Error('Gemini returned no content');

  let parsed: Record<string, unknown>;
  try {
    parsed = JSON.parse(raw) as Record<string, unknown>;
  } catch {
    throw new Error('Gemini returned invalid JSON');
  }

  // Coerce/clamp to our shape — never trust the model to be exactly on-type.
  return {
    name: String(parsed.name ?? '').trim(),
    category: String(parsed.category ?? '').trim(),
    qty: Math.max(0, Math.round(num(parsed.qty))),
    unit: UNITS.includes(String(parsed.unit)) ? String(parsed.unit) : 'pcs',
    options: optionArray(parsed.options),
    cost_rupees: num(parsed.cost_rupees),
    sell_rupees: num(parsed.sell_rupees),
  };
}

/**
 * Parse a free-text product description into structured inventory fields.
 * `categories` (the vendor's existing category names) nudges Gemini to reuse an
 * exact match instead of coining a near-duplicate. Throws on any Gemini failure.
 */
export async function parseInventoryText(
  text: string,
  categories: string[] = [],
): Promise<ParsedInventoryItem> {
  return requestGemini([{ text }], categories);
}

/**
 * Parse a spoken product description (a base64 audio clip) into the same fields.
 * Gemini transcribes and extracts in one call, so multilingual/Hinglish speech
 * reuses the exact same understanding as the typed path. Throws on any failure.
 */
export async function parseInventoryAudio(
  base64: string,
  mimeType: string,
  categories: string[] = [],
): Promise<ParsedInventoryItem> {
  return requestGemini(
    [
      { text: 'The shopkeeper describes the product in this audio clip. Transcribe it and extract the fields.' },
      { inlineData: { mimeType, data: base64 } },
    ],
    categories,
  );
}
