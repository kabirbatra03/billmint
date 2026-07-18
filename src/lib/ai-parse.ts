// Server-only: Google Gemini natural-language inventory parser. A shopkeeper
// describes a product in one sentence (Hindi / Hinglish / Marathi / Tamil /
// English) and Gemini returns the structured fields the Add Item form needs.
// Uses Gemini's structured-output mode (responseSchema) so the reply is always
// valid JSON in our shape. Holds GEMINI_API_KEY and must only be imported from
// API routes — mirrors src/lib/embeddings.ts (the Voyage scan helper).

/** Parsed product from natural language (money in RUPEES; the form converts to
 *  paise on save via rupeesToPaise). Missing fields come back as ""/0/[]. */
export type ParsedInventoryItem = {
  name: string;
  category: string;
  qty: number;
  unit: string;
  sizes: string[];
  colors: string[];
  cost_rupees: number;
  sell_rupees: number;
};

// gemini-2.5-flash-lite is closed to new API keys ("no longer available to new
// users") — Google routes new keys to the 3.x line. gemini-3.1-flash-lite is the
// current GA Flash-Lite tier (cheapest, strong on Indian languages).
const MODEL = process.env.AI_MODEL ?? 'gemini-3.1-flash-lite';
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
- sizes: clothing/shoe sizes mentioned (e.g. ["S","M","L","XL"]). Expand ranges like "S to XXL" to every size in between. Empty array if none.
- colors: colours mentioned. Empty array if none.
- cost_rupees: purchase/cost price PER SINGLE UNIT in Indian rupees, as a plain number. Strip "₹", "rs", "rupees". 0 if not mentioned.
- sell_rupees: selling price PER SINGLE UNIT in Indian rupees, as a plain number. 0 if not mentioned.

Rules: prices are per one unit, never the total. If only a total and quantity are given, divide to get the per-unit price. Never invent values — use "", 0, or [] when a field is absent.`;

// Gemini responseSchema (OpenAPI subset). Type names are the REST enum strings.
const RESPONSE_SCHEMA = {
  type: 'OBJECT',
  properties: {
    name: { type: 'STRING' },
    category: { type: 'STRING' },
    qty: { type: 'INTEGER' },
    unit: { type: 'STRING', enum: UNITS },
    sizes: { type: 'ARRAY', items: { type: 'STRING' } },
    colors: { type: 'ARRAY', items: { type: 'STRING' } },
    cost_rupees: { type: 'NUMBER' },
    sell_rupees: { type: 'NUMBER' },
  },
  required: ['name', 'category', 'qty', 'unit', 'sizes', 'colors', 'cost_rupees', 'sell_rupees'],
  propertyOrdering: ['name', 'category', 'qty', 'unit', 'sizes', 'colors', 'cost_rupees', 'sell_rupees'],
} as const;

function num(v: unknown): number {
  const n = typeof v === 'number' ? v : Number(v);
  return Number.isFinite(n) && n > 0 ? n : 0;
}

function strArray(v: unknown): string[] {
  if (!Array.isArray(v)) return [];
  return v.map((x) => String(x).trim()).filter(Boolean);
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
      contents: [{ role: 'user', parts: [{ text }] }],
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
    sizes: strArray(parsed.sizes),
    colors: strArray(parsed.colors),
    cost_rupees: num(parsed.cost_rupees),
    sell_rupees: num(parsed.sell_rupees),
  };
}
