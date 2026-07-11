// /api/scan — match a photographed product against the vendor's catalog using
// vector search (no LLM). The scanned photo is embedded with Voyage's multimodal
// model and compared by cosine distance to each product's cached text embedding
// in Turso (vector_distance_cos). Products are embedded once on create/update.
import { db } from '@/lib/db';
import { withUser } from '@/lib/server-auth';
import { mapProduct, groupVariants } from './products+api';
import { embedImage, toVec32Arg, hasVoyageKey } from '@/lib/embeddings';
import type { Product } from '@/types/db';

type ScanBody = { image?: string; media_type?: string };

/** One catalog candidate, with a 0–100 confidence from cosine similarity. */
export type ScanMatch = { product: Product; confidence: number };
export type ScanResult = { matches: ScanMatch[] };

export async function POST(request: Request) {
  return withUser(request, async (userId) => {
    const { image, media_type = 'image/jpeg' } = (await request.json()) as ScanBody;
    if (!image) return Response.json({ error: 'Missing image' }, { status: 400 });
    if (!hasVoyageKey()) {
      return Response.json({ error: 'AI scanning is not configured (no VOYAGE_API_KEY).' }, { status: 503 });
    }

    // Embed the scanned photo (query), then cosine-search the vendor's product
    // vectors. Only embedded products participate; the rest need a backfill.
    let queryVec: number[];
    try {
      queryVec = await embedImage(image, media_type);
    } catch (err) {
      console.error('[api] scan embed failed', (err as Error)?.message);
      return Response.json(
        { error: 'Scanning is temporarily unavailable — please try again in a moment.' },
        { status: 503 },
      );
    }
    const [prods, vars] = await Promise.all([
      db.execute({
        sql: `select p.*, vector_distance_cos(p.embedding, vector32(?)) as distance
              from products p
              where p.user_id = ? and p.embedding is not null
              order by distance asc
              limit 8`,
        args: [toVec32Arg(queryVec), userId],
      }),
      db.execute({
        sql: 'select v.* from product_variants v join products p on p.id = v.product_id where p.user_id = ?',
        args: [userId],
      }),
    ]);

    // Keep the returned products complete (variants) so the result screen can
    // add them to the cart. cos distance is 0 (identical) .. 2 (opposite).
    const byProduct = groupVariants(vars.rows as unknown as Record<string, unknown>[]);
    const matches: ScanMatch[] = prods.rows.slice(0, 5).map((r) => {
      const row = r as Record<string, unknown>;
      const distance = Number(row.distance ?? 1);
      const confidence = Math.max(0, Math.min(100, Math.round((1 - distance) * 100)));
      return { product: mapProduct(row, byProduct.get(row.id as string) ?? []), confidence };
    });

    const result: ScanResult = { matches };
    return Response.json(result);
  });
}
