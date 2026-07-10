// BillMint — AI parse Edge Function (Deno)
//
// Turns a vendor's natural-language text (English / Hindi / Hinglish) into
// structured data for the app to persist:
//   mode "inventory_item" → one product  ("add 24 floral kurti S M L cost 1000 sell 1750")
//   mode "bill_items"     → line items   ("2 kurti L aur 1 banarasi saree")
//
// The Claude API key lives ONLY here as a Supabase secret — never in the app.
// Deploy:  supabase functions deploy ai-parse
// Secrets: supabase secrets set ANTHROPIC_API_KEY=sk-ant-...
//          (optional) supabase secrets set AI_MODEL=claude-haiku-4-5   # cheaper

import { createClient } from 'npm:@supabase/supabase-js@2';
// Unpinned for the scaffold — pin to the version you deploy with (Deno prints it).
import Anthropic from 'npm:@anthropic-ai/sdk';

const MODEL = Deno.env.get('AI_MODEL') ?? 'claude-opus-4-8';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

// --- Structured-output schemas ---------------------------------------------
// No nullable/min/max (unsupported by structured outputs): unknown fields use
// "" / 0 / [] sentinels, and the app fills the gaps.
const INVENTORY_SCHEMA = {
  type: 'object',
  additionalProperties: false,
  properties: {
    name: { type: 'string' },
    category: { type: 'string' }, // "" if not stated
    qty: { type: 'integer' },
    unit: { type: 'string' }, // e.g. "pcs", "kg", "m"
    sizes: { type: 'array', items: { type: 'string' } },
    cost_rupees: { type: 'number' }, // 0 if not stated
    sell_rupees: { type: 'number' },
  },
  required: ['name', 'category', 'qty', 'unit', 'sizes', 'cost_rupees', 'sell_rupees'],
};

const BILL_SCHEMA = {
  type: 'object',
  additionalProperties: false,
  properties: {
    items: {
      type: 'array',
      items: {
        type: 'object',
        additionalProperties: false,
        properties: {
          product_id: { type: 'string' }, // "" if no confident catalog match
          name: { type: 'string' },
          variant: { type: 'string' }, // e.g. "Size L", "Red"; "" if none
          qty: { type: 'integer' },
          unit_price_rupees: { type: 'number' }, // 0 if unknown
        },
        required: ['product_id', 'name', 'variant', 'qty', 'unit_price_rupees'],
      },
    },
  },
  required: ['items'],
};

const SYSTEM = `You extract structured retail data for BillMint, a billing app for small Indian vendors.
Input may be English, Hindi, or Hinglish (Roman-script Hindi). Amounts are Indian Rupees.
Interpret shorthand: "pcs" pieces, common apparel sizes (S/M/L/XL/XXL/3XL), "k"/"hazaar" thousands.
Only use information present in the text — never invent prices or quantities. Use the provided
sentinels ("" for unknown strings, 0 for unknown numbers, [] for no sizes) rather than guessing.`;

type ParseRequest = {
  mode: 'inventory_item' | 'bill_items';
  text: string;
  // For bill_items: the vendor's catalog so Claude can map spoken items to real
  // SKUs and fill in prices. [{ id, name, sell_rupees }]
  products?: { id: string; name: string; sell_rupees: number }[];
};

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });

  const json = (body: unknown, status = 200) =>
    new Response(JSON.stringify(body), {
      status,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });

  try {
    // --- Auth: require a valid Supabase session --------------------------------
    const authHeader = req.headers.get('Authorization');
    if (!authHeader) return json({ error: 'Missing Authorization header' }, 401);

    const supabase = createClient(
      Deno.env.get('SUPABASE_URL')!,
      Deno.env.get('SUPABASE_ANON_KEY')!,
      { global: { headers: { Authorization: authHeader } } },
    );
    const { data: userData, error: userErr } = await supabase.auth.getUser();
    if (userErr || !userData.user) return json({ error: 'Unauthorized' }, 401);

    // --- Validate input --------------------------------------------------------
    const { mode, text, products = [] } = (await req.json()) as ParseRequest;
    if (!text?.trim()) return json({ error: 'text is required' }, 400);
    if (mode !== 'inventory_item' && mode !== 'bill_items') {
      return json({ error: 'mode must be inventory_item or bill_items' }, 400);
    }

    const apiKey = Deno.env.get('ANTHROPIC_API_KEY');
    if (!apiKey) return json({ error: 'ANTHROPIC_API_KEY not configured' }, 500);
    const anthropic = new Anthropic({ apiKey });

    const schema = mode === 'inventory_item' ? INVENTORY_SCHEMA : BILL_SCHEMA;
    const catalog =
      mode === 'bill_items' && products.length
        ? `\n\nVendor catalog (match items to these by name; set product_id and unit_price_rupees from the match, else "" and 0):\n${products
            .map((p) => `- ${p.id} | ${p.name} | ₹${p.sell_rupees}`)
            .join('\n')}`
        : '';

    const response = await anthropic.messages.create({
      model: MODEL,
      max_tokens: 1024,
      system: SYSTEM,
      output_config: {
        effort: 'low', // simple extraction — keep it fast and cheap
        format: { type: 'json_schema', schema },
      },
      messages: [{ role: 'user', content: `${text}${catalog}` }],
    });

    if (response.stop_reason === 'refusal') {
      return json({ error: 'Request was declined' }, 422);
    }

    const textBlock = response.content.find((b) => b.type === 'text');
    if (!textBlock || textBlock.type !== 'text') {
      return json({ error: 'No structured output returned' }, 502);
    }

    return json({ mode, data: JSON.parse(textBlock.text) });
  } catch (err) {
    console.error('ai-parse error', err);
    return json({ error: (err as Error).message ?? 'Internal error' }, 500);
  }
});
