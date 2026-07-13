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

// Minimum confidence for a match to be returned. Cross-modal / photo↔photo
// cosine similarities run LOW (a blank image scores ~26–31% against anything,
// unrelated junk clusters ~20–35%, a genuine different photo of the same
// product lands ~45–70%). Without a floor the route always returns its nearest
// neighbours, so scanning something NOT in the catalog still shows ~30% "matches"
// — misleading. Anything below the floor is dropped so `matches` can honestly be
// []. Tunable via SCAN_MIN_CONFIDENCE (default 40).
const MIN_CONFIDENCE = (() => {
  const parsed = Number.parseInt(process.env.SCAN_MIN_CONFIDENCE ?? '', 10);
  return Number.isFinite(parsed) ? parsed : 40;
})();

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
    // Rows arrive nearest-first (distance asc). Map to confidence, then drop
    // anything below the floor so low-similarity noise isn't shown as a match.
    // Keep the existing top-5 cap; order stays descending by confidence.
    const matches: ScanMatch[] = prods.rows
      .map((r) => {
        const row = r as Record<string, unknown>;
        const distance = Number(row.distance ?? 1);
        const confidence = Math.max(0, Math.min(100, Math.round((1 - distance) * 100)));
        return { product: mapProduct(row, byProduct.get(row.id as string) ?? []), confidence };
      })
      .filter((m) => m.confidence >= MIN_CONFIDENCE)
      .slice(0, 5);

    const result: ScanResult = { matches };
    return Response.json(result);
  });
}
