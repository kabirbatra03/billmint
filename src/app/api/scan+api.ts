// /api/scan — identify a photographed product and rank it against the vendor's
// catalog with confidence scores. Server-only: holds ANTHROPIC_API_KEY and the
// Turso token, and scopes the catalog to the signed-in vendor.
import Anthropic from '@anthropic-ai/sdk';
import { db } from '@/lib/db';
import { withUser } from '@/lib/server-auth';
import { mapProduct, groupVariants } from './products+api';
import type { Product } from '@/types/db';

// Vision extraction is a simple, latency-sensitive task; opus-4-8 is the default
// (override with AI_MODEL, e.g. claude-haiku-4-5, to trade a little accuracy for
// speed/cost). No `thinking` field → opus-4-8 runs without thinking, which keeps
// the scan fast.
const MODEL = process.env.AI_MODEL ?? 'claude-opus-4-8';

type ScanBody = { image?: string; media_type?: string };

/** One catalog candidate the model returned, joined back to the real product row. */
export type ScanMatch = { product: Product; confidence: number; reason: string };
export type ScanResult = {
  detected: { label: string; category: string; attributes: string[] };
  matches: ScanMatch[];
};

// The model's raw structured output — product_id is constrained to a real
// catalog id via enum, so it can't hallucinate a SKU.
type RawScan = {
  detected: { label: string; category: string; attributes: string[] };
  matches: { product_id: string; confidence: number; reason: string }[];
};

export async function POST(request: Request) {
  return withUser(request, async (userId) => {
    const { image, media_type = 'image/jpeg' } = (await request.json()) as ScanBody;
    if (!image) {
      return Response.json({ error: 'Missing image' }, { status: 400 });
    }
    if (!process.env.ANTHROPIC_API_KEY) {
      return Response.json({ error: 'AI scanning is not configured (no ANTHROPIC_API_KEY).' }, { status: 503 });
    }

    // Pull the vendor's catalog (with variants) to match against — the returned
    // products must be complete so the result screen can add them to the cart.
    const [prods, vars] = await Promise.all([
      db.execute({
        sql: 'select * from products where user_id = ? order by created_at desc',
        args: [userId],
      }),
      db.execute({
        sql: 'select v.* from product_variants v join products p on p.id = v.product_id where p.user_id = ?',
        args: [userId],
      }),
    ]);
    const byProduct = groupVariants(vars.rows as unknown as Record<string, unknown>[]);
    const products = prods.rows.map((r) =>
      mapProduct(r as Record<string, unknown>, byProduct.get(r.id as string) ?? []),
    );
    if (products.length === 0) {
      const empty: ScanResult = { detected: { label: '', category: '', attributes: [] }, matches: [] };
      return Response.json(empty);
    }

    const byId = new Map(products.map((p) => [p.id, p]));
    // Compact catalog for the prompt — only what's useful for matching.
    const catalog = products.map((p) => ({
      id: p.id,
      name: p.name,
      category: p.category ?? 'Uncategorized',
      sizes: p.sizes,
    }));

    const anthropic = new Anthropic();
    const message = await anthropic.messages.create({
      model: MODEL,
      max_tokens: 1024,
      output_config: {
        format: {
          type: 'json_schema',
          schema: {
            type: 'object',
            additionalProperties: false,
            properties: {
              detected: {
                type: 'object',
                additionalProperties: false,
                properties: {
                  label: { type: 'string', description: 'Short name of the product in the photo' },
                  category: { type: 'string', description: 'Best-guess apparel category' },
                  attributes: {
                    type: 'array',
                    items: { type: 'string' },
                    description: 'Visible traits: colour, pattern, garment type, etc.',
                  },
                },
                required: ['label', 'category', 'attributes'],
              },
              matches: {
                type: 'array',
                description: 'Up to 5 catalog products that plausibly match, best first. Empty if none match.',
                items: {
                  type: 'object',
                  additionalProperties: false,
                  properties: {
                    product_id: { type: 'string', enum: products.map((p) => p.id) },
                    confidence: { type: 'integer', description: 'Match confidence from 0 to 100' },
                    reason: { type: 'string', description: 'One short phrase on why it matches' },
                  },
                  required: ['product_id', 'confidence', 'reason'],
                },
              },
            },
            required: ['detected', 'matches'],
          },
        },
      },
      messages: [
        {
          role: 'user',
          content: [
            {
              type: 'image',
              source: { type: 'base64', media_type: media_type as 'image/jpeg', data: image },
            },
            {
              type: 'text',
              text:
                `You identify products for a clothing/apparel vendor's billing app. ` +
                `Look at the photo, describe the product, then match it against the vendor's catalog below. ` +
                `Return up to 5 candidate matches ranked by confidence (0-100, where 100 is a near-certain match). ` +
                `Only include catalog products that genuinely resemble the photographed item — if nothing matches, return an empty matches array rather than forcing a low-confidence guess. ` +
                `Judge on garment type, colour, and pattern; do not match on category alone.\n\n` +
                `Catalog:\n${JSON.stringify(catalog)}`,
            },
          ],
        },
      ],
    });

    const textBlock = message.content.find((b) => b.type === 'text');
    if (!textBlock || textBlock.type !== 'text') {
      return Response.json({ error: 'The model returned no result.' }, { status: 502 });
    }
    const raw = JSON.parse(textBlock.text) as RawScan;

    const matches: ScanMatch[] = raw.matches
      .map((m) => {
        const product = byId.get(m.product_id);
        if (!product) return null;
        return { product, confidence: Math.max(0, Math.min(100, Math.round(m.confidence))), reason: m.reason };
      })
      .filter((m): m is ScanMatch => m !== null)
      .sort((a, b) => b.confidence - a.confidence);

    const result: ScanResult = { detected: raw.detected, matches };
    return Response.json(result);
  });
}
