// /api/ai-parse — turn a shopkeeper's free-text product description into the
// structured fields the Add Item form needs, using Gemini (server-side key).
// Auth-gated; the vendor's existing categories are passed in so Gemini reuses
// them instead of coining near-duplicates. Mirrors the guard/error shape of
// src/app/api/scan+api.ts.
import { db } from '@/lib/db';
import { withUser } from '@/lib/server-auth';
import {
  parseInventoryText,
  parseInventoryAudio,
  hasGeminiKey,
  isSupportedAudioMime,
  MAX_AUDIO_BASE64_LEN,
} from '@/lib/ai-parse';
import type { ParsedInventoryItem } from '@/lib/ai-parse';

export type { ParsedInventoryItem } from '@/lib/ai-parse';

// Either a typed description (`text`) or a spoken one (`audio` = base64 clip +
// its `mimeType`). Audio is transcribed + parsed by Gemini in one call.
type ParseBody = { text?: string; audio?: string; mimeType?: string };

export async function POST(request: Request) {
  return withUser(request, async (userId) => {
    const { text, audio, mimeType } = (await request.json()) as ParseBody;

    const hasText = !!text && !!text.trim();
    const hasAudio = !!audio && !!audio.trim();
    if (!hasText && !hasAudio) {
      return Response.json({ error: 'Missing description' }, { status: 400 });
    }
    if (hasAudio) {
      if (!mimeType || !isSupportedAudioMime(mimeType)) {
        return Response.json({ error: 'Unsupported audio format' }, { status: 400 });
      }
      if (audio!.length > MAX_AUDIO_BASE64_LEN) {
        return Response.json({ error: 'Recording is too long' }, { status: 413 });
      }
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
      parsed = hasAudio
        ? await parseInventoryAudio(audio!, mimeType!, categories)
        : await parseInventoryText(text!.trim(), categories);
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
