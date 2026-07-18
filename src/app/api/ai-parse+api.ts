// /api/ai-parse — turn a shopkeeper's free-text product description into the
// structured fields the Add Item form needs, using Gemini (server-side key).
// Auth-gated; the vendor's existing categories are passed in so Gemini reuses
// them instead of coining near-duplicates. Mirrors the guard/error shape of
// src/app/api/scan+api.ts.
import { db } from '@/lib/db';
import { withUser } from '@/lib/server-auth';
import { parseInventoryText, hasGeminiKey } from '@/lib/ai-parse';
import type { ParsedInventoryItem } from '@/lib/ai-parse';

export type { ParsedInventoryItem } from '@/lib/ai-parse';

type ParseBody = { text?: string };

export async function POST(request: Request) {
  return withUser(request, async (userId) => {
    const { text } = (await request.json()) as ParseBody;
    if (!text || !text.trim()) {
      return Response.json({ error: 'Missing description' }, { status: 400 });
    }
    if (!hasGeminiKey()) {
      return Response.json(
        { error: 'AI parsing is not configured (no GEMINI_API_KEY).' },
        { status: 503 },
      );
    }

    // Existing category names → let Gemini reuse an exact match.
    const cats = await db.execute({
      sql: `select distinct category from products
            where user_id = ? and category is not null and category <> ''`,
      args: [userId],
    });
    const categories = cats.rows
      .map((r) => (r as Record<string, unknown>).category as string)
      .filter(Boolean);

    let parsed: ParsedInventoryItem;
    try {
      parsed = await parseInventoryText(text.trim(), categories);
    } catch (err) {
      console.error('[api] ai-parse failed', (err as Error)?.message);
      return Response.json(
        { error: 'Could not read that just now — please try again in a moment.' },
        { status: 503 },
      );
    }

    return Response.json(parsed);
  });
}
