// Server-only: Voyage AI multimodal embeddings for the product image scan.
// Products are embedded from their descriptive text; the scanned photo is
// embedded as a query. Both land in the same vector space, so a cosine search
// in Turso (vector_distance_cos) does cross-modal image→product matching.
// This holds VOYAGE_API_KEY and must only be imported from API routes.

const VOYAGE_URL = 'https://api.voyageai.com/v1/multimodalembeddings';
const MODEL = process.env.VOYAGE_MODEL ?? 'voyage-multimodal-3.5';

/** Vector dimension — must match the products.embedding F32_BLOB(N) column. */
export const EMBED_DIM = 1024;

export function hasVoyageKey(): boolean {
  return !!process.env.VOYAGE_API_KEY;
}

type VoyageContent =
  | { type: 'text'; text: string }
  | { type: 'image_base64'; image_base64: string };

async function embed(content: VoyageContent[], inputType: 'query' | 'document'): Promise<number[]> {
  const key = process.env.VOYAGE_API_KEY;
  if (!key) throw new Error('VOYAGE_API_KEY not set');
  const res = await fetch(VOYAGE_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${key}` },
    body: JSON.stringify({ model: MODEL, input_type: inputType, inputs: [{ content }] }),
  });
  if (!res.ok) {
    const body = await res.text().catch(() => '');
    throw new Error(`Voyage embed failed (${res.status}): ${body.slice(0, 200)}`);
  }
  const json = (await res.json()) as { data?: { embedding: number[] }[] };
  const vec = json.data?.[0]?.embedding;
  if (!vec) throw new Error('Voyage returned no embedding');
  return vec;
}

/** Embed a product's descriptive text (the catalog side of the search). */
export function embedText(text: string): Promise<number[]> {
  return embed([{ type: 'text', text }], 'document');
}

/** Embed a photo. Use 'query' for a scanned photo, 'document' for a product's
 *  reference photo (photo↔photo matching). */
export function embedImage(
  base64: string,
  mediaType: string,
  inputType: 'query' | 'document' = 'query',
): Promise<number[]> {
  return embed([{ type: 'image_base64', image_base64: `data:${mediaType};base64,${base64}` }], inputType);
}

/** Bind-arg for libSQL `vector32(?)` — a JSON array string like "[0.1,0.2,...]". */
export function toVec32Arg(nums: number[]): string {
  return `[${nums.join(',')}]`;
}

/** The text embedded for a product. Generic over the product's dimensions
 *  (options) so it works for any business; falls back to the legacy sizes/colors
 *  when options aren't supplied. Keep in sync with db/embed-products.mjs. */
export function productEmbeddingText(p: {
  name: string;
  category?: string | null;
  options?: { name: string; values: string[] }[];
  sizes?: string[];
  colors?: string[];
}): string {
  const parts = [p.name.trim()];
  if (p.category) parts.push(`Category: ${p.category}`);
  const opts = p.options?.filter((o) => o.values.length > 0) ?? [];
  if (opts.length > 0) {
    for (const o of opts) parts.push(`${o.name}: ${o.values.join(', ')}`);
  } else {
    if (p.sizes?.length) parts.push(`Sizes: ${p.sizes.join(', ')}`);
    if (p.colors?.length) parts.push(`Colours: ${p.colors.join(', ')}`);
  }
  return parts.join('. ') + '.';
}
