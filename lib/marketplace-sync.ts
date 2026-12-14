import { and, eq, inArray, sql } from 'drizzle-orm';
import {
  chunk,
  guard,
  MAX_BOUND_PARAMETERS,
  runBatch,
  type Database,
  type Statement,
} from '@/db/database';
import {
  marketplaceConnections,
  marketplaceSkuMappings,
  marketplaceSyncJobs,
  type MarketplaceConnection,
  type MarketplaceSyncJob,
} from '@/db/schema';
import { isRecord } from '@/lib/api-server';
import { nanoid } from '@/lib/nanoid';

export const MARKETPLACES = ['amazon', 'myntra'] as const;
export type Marketplace = (typeof MARKETPLACES)[number];
export type ConnectionMode = 'csv' | 'api';
export type SyncJobStatus = 'pending' | 'synced' | 'failed';
export type TriggerSource =
  | 'checkout'
  | 'offline_invoice'
  | 'stock_edit'
  | 'supplier_bill'
  | 'mapping'
  | 'csv_import';

export const DEFAULT_AMAZON_MARKETPLACE_ID = 'A21TJRUUN4KGV';
export const DEFAULT_AMAZON_ENDPOINT = 'https://sellingpartnerapi-eu.amazon.com';
export const DEFAULT_MYNTRA_ENDPOINT = 'https://api.myntra.com';
export const DEFAULT_AMAZON_LWA_TOKEN_URL = 'https://api.amazon.com/auth/o2/token';

export type SafeMarketplaceConnection = {
  marketplace: Marketplace;
  mode: ConnectionMode;
  enabled: boolean;
  sellerId: string | null;
  marketplaceRegionId: string | null;
  apiEndpoint: string | null;
  hasCredentials: boolean;
  credentialHints: {
    lwaClientId?: string | null;
    hasClientSecret?: boolean;
    hasRefreshToken?: boolean;
    partnerKey?: string | null;
    hasApiSecret?: boolean;
  };
  lastSyncedAt: string | null;
};

export type CsvStockFeedRow = {
  externalSku: string;
  externalProductId: string | null;
  quantity: number;
  productName: string;
  variantName: string;
  billmintSku: string;
};

export type ParsedCsvStockRow = {
  lineNumber: number;
  externalSku: string;
  externalProductId: string | null;
  quantity: number;
  billmintSku: string | null;
};

export type AdapterPushResult = {
  jobId: string;
  ok: boolean;
  error?: string;
};

export interface MarketplaceAdapter {
  readonly marketplace: Marketplace;
  pushStock(
    connection: MarketplaceConnection,
    jobs: MarketplaceSyncJob[],
    fetchImpl?: typeof fetch,
  ): Promise<AdapterPushResult[]>;
}

export function isMarketplace(value: unknown): value is Marketplace {
  return value === 'amazon' || value === 'myntra';
}

export function isConnectionMode(value: unknown): value is ConnectionMode {
  return value === 'csv' || value === 'api';
}

export function normalizeExternalSku(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const trimmed = value.trim();
  if (!trimmed || trimmed.length > 100 || /[\r\n\t\0]/.test(trimmed)) return null;
  return trimmed;
}

export function normalizeExternalProductId(value: unknown): string | null | undefined {
  if (value === undefined || value === null || value === '') return null;
  if (typeof value !== 'string') return undefined;
  const trimmed = value.trim();
  if (!trimmed) return null;
  if (trimmed.length > 64 || /[\r\n\t\0]/.test(trimmed)) return undefined;
  return trimmed;
}

const ALLOWED_AMAZON_API_HOSTS = new Set([
  'sellingpartnerapi-eu.amazon.com',
  'sellingpartnerapi-na.amazon.com',
  'sellingpartnerapi-fe.amazon.com',
  'sandbox.sellingpartnerapi-eu.amazon.com',
  'sandbox.sellingpartnerapi-na.amazon.com',
  'sandbox.sellingpartnerapi-fe.amazon.com',
]);

function isAllowedMarketplaceHost(hostname: string, marketplace?: Marketplace): boolean {
  const host = hostname.toLowerCase();
  const isAmazonHost = ALLOWED_AMAZON_API_HOSTS.has(host);
  const isMyntraHost =
    host === 'api.myntra.com' ||
    (host.endsWith('.myntra.com') && /^[a-z0-9-]+(?:\.[a-z0-9-]+)*\.myntra\.com$/.test(host));
  if (marketplace === 'amazon') return isAmazonHost;
  if (marketplace === 'myntra') return isMyntraHost;
  return isAmazonHost || isMyntraHost;
}

export function validateApiEndpoint(value: unknown, marketplace?: Marketplace): string | null | undefined {
  if (value === undefined || value === null || value === '') return null;
  if (typeof value !== 'string') return undefined;
  const trimmed = value.trim();
  if (!trimmed) return null;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'https:') return undefined;
    if (parsed.username || parsed.password || parsed.port || parsed.search || parsed.hash) return undefined;
    if (!isAllowedMarketplaceHost(parsed.hostname, marketplace)) return undefined;
    return parsed.origin + parsed.pathname.replace(/\/$/, '');
  } catch {
    return undefined;
  }
}

function cleanOptionalString(value: unknown, maxLen = 256): string | null | undefined {
  if (value === undefined) return undefined;
  if (value === null || value === '') return null;
  if (typeof value !== 'string') return undefined;
  const trimmed = value.trim();
  if (!trimmed) return null;
  if (trimmed.length > maxLen || /[\r\n\0]/.test(trimmed)) return undefined;
  return trimmed;
}

function maskPublicId(value: string | undefined): string | null {
  if (!value) return null;
  if (value.length <= 6) return `${value.slice(0, 2)}***`;
  return `${value.slice(0, 4)}…${value.slice(-3)}`;
}

export function hasCompleteApiCredentials(
  marketplace: Marketplace,
  sellerId: string | null | undefined,
  credentials: Record<string, string> | null | undefined,
): boolean {
  if (!sellerId?.trim() || !credentials) return false;
  if (marketplace === 'amazon') {
    return Boolean(
      credentials.lwaClientId?.trim() &&
      credentials.lwaClientSecret?.trim() &&
      credentials.lwaRefreshToken?.trim(),
    );
  }
  return Boolean(credentials.partnerKey?.trim() && credentials.apiSecret?.trim());
}

export function redactConnection(
  marketplace: Marketplace,
  row?: MarketplaceConnection | null,
): SafeMarketplaceConnection {
  const creds = row?.credentials ?? {};
  const mode: ConnectionMode = row?.mode === 'api' ? 'api' : 'csv';
  const enabled = row ? row.enabled : true;
  const sellerId = row?.sellerId ?? null;
  const marketplaceRegionId =
    row?.marketplaceRegionId ?? (marketplace === 'amazon' ? DEFAULT_AMAZON_MARKETPLACE_ID : null);
  const apiEndpoint =
    row?.apiEndpoint ?? (marketplace === 'amazon' ? DEFAULT_AMAZON_ENDPOINT : DEFAULT_MYNTRA_ENDPOINT);

  return {
    marketplace,
    mode,
    enabled,
    sellerId,
    marketplaceRegionId,
    apiEndpoint,
    hasCredentials: hasCompleteApiCredentials(marketplace, sellerId, creds),
    credentialHints:
      marketplace === 'amazon'
        ? {
            lwaClientId: maskPublicId(creds.lwaClientId),
            hasClientSecret: Boolean(creds.lwaClientSecret),
            hasRefreshToken: Boolean(creds.lwaRefreshToken),
          }
        : {
            partnerKey: maskPublicId(creds.partnerKey),
            hasApiSecret: Boolean(creds.apiSecret),
          },
    lastSyncedAt: row?.lastSyncedAt ? row.lastSyncedAt.toISOString() : null,
  };
}

export function validateConnectionUpdate(
  marketplace: Marketplace,
  body: Record<string, unknown>,
  existing?: MarketplaceConnection | null,
): {
  value?: {
    mode: ConnectionMode;
    enabled: boolean;
    sellerId: string | null;
    marketplaceRegionId: string | null;
    apiEndpoint: string | null;
    credentials: Record<string, string>;
  };
  error?: string;
} {
  const mode = body.mode === undefined ? (existing?.mode ?? 'csv') : body.mode;
  if (!isConnectionMode(mode)) {
    return { error: 'Select either CSV feed mode or Direct API mode.' };
  }
  const enabled = body.enabled === undefined ? (existing?.enabled ?? true) : body.enabled;
  if (typeof enabled !== 'boolean') {
    return { error: 'Invalid connection toggle value.' };
  }

  const sellerIdInput = cleanOptionalString(body.sellerId, 128);
  if (body.sellerId !== undefined && sellerIdInput === undefined) {
    return { error: 'Enter a valid Seller ID.' };
  }
  const sellerId = body.sellerId === undefined ? (existing?.sellerId ?? null) : (sellerIdInput ?? null);

  const regionInput = cleanOptionalString(body.marketplaceRegionId, 64);
  if (body.marketplaceRegionId !== undefined && regionInput === undefined) {
    return { error: 'Enter a valid Marketplace ID.' };
  }
  const marketplaceRegionId =
    body.marketplaceRegionId === undefined
      ? (existing?.marketplaceRegionId ?? (marketplace === 'amazon' ? DEFAULT_AMAZON_MARKETPLACE_ID : null))
      : (regionInput ?? (marketplace === 'amazon' ? DEFAULT_AMAZON_MARKETPLACE_ID : null));

  const endpointInput = validateApiEndpoint(body.apiEndpoint, marketplace);
  if (body.apiEndpoint !== undefined && endpointInput === undefined) {
    return {
      error:
        marketplace === 'amazon'
          ? 'Amazon API endpoint must be an official Amazon SP-API https:// URL.'
          : 'Myntra API endpoint must be an official *.myntra.com https:// URL.',
    };
  }
  const apiEndpoint =
    body.apiEndpoint === undefined
      ? (existing?.apiEndpoint ?? (marketplace === 'amazon' ? DEFAULT_AMAZON_ENDPOINT : DEFAULT_MYNTRA_ENDPOINT))
      : (endpointInput ?? (marketplace === 'amazon' ? DEFAULT_AMAZON_ENDPOINT : DEFAULT_MYNTRA_ENDPOINT));

  const clearCredentials = body.clearCredentials === true;
  const nextCreds: Record<string, string> = clearCredentials ? {} : { ...(existing?.credentials ?? {}) };

  if (body.credentials !== undefined) {
    if (!isRecord(body.credentials)) {
      return { error: 'Invalid credentials payload.' };
    }
    const allowedKeys =
      marketplace === 'amazon'
        ? (['lwaClientId', 'lwaClientSecret', 'lwaRefreshToken'] as const)
        : (['partnerKey', 'apiSecret'] as const);
    for (const key of allowedKeys) {
      const raw = body.credentials[key];
      if (raw === undefined) continue;
      if (typeof raw !== 'string') return { error: `Invalid ${key}.` };
      const trimmed = raw.trim();
      if (trimmed) {
        if (trimmed.length > 512 || /[\r\n\0]/.test(trimmed)) {
          return { error: `Invalid ${key}.` };
        }
        nextCreds[key] = trimmed;
      }
    }
  }

  if (mode === 'api' && !hasCompleteApiCredentials(marketplace, sellerId, nextCreds)) {
    return {
      error:
        marketplace === 'amazon'
          ? 'Amazon Direct API mode requires Seller ID, LWA Client ID, LWA Client Secret, and LWA Refresh Token.'
          : 'Myntra Direct API mode requires Seller ID, Partner Key, and API Secret.',
    };
  }

  return {
    value: {
      mode,
      enabled,
      sellerId,
      marketplaceRegionId,
      apiEndpoint,
      credentials: nextCreds,
    },
  };
}

export async function buildSyncJobStatements(
  database: Database,
  ownerId: string,
  changes: { variantId: string; stockQty: number }[],
  triggerSource: TriggerSource,
  now = new Date(),
  excludeMarketplace?: Marketplace,
): Promise<Statement[]> {
  if (!changes.length) return [];
  const qtyByVariant = new Map<string, number>();
  for (const { variantId, stockQty } of changes) {
    qtyByVariant.set(variantId, Math.max(0, Math.trunc(stockQty)));
  }

  const variantIds = [...qtyByVariant.keys()];
  const mappings: (typeof marketplaceSkuMappings.$inferSelect)[] = [];
  for (const ids of chunk(variantIds, MAX_BOUND_PARAMETERS - 1)) {
    mappings.push(
      ...(await database
        .select()
        .from(marketplaceSkuMappings)
        .where(
          and(
            eq(marketplaceSkuMappings.ownerId, ownerId),
            inArray(marketplaceSkuMappings.productVariantId, ids),
          ),
        )
        .all()),
    );
  }
  if (!mappings.length) return [];

  const connections = await database
    .select()
    .from(marketplaceConnections)
    .where(eq(marketplaceConnections.ownerId, ownerId))
    .all();
  const disabledMarketplaces = new Set(
    connections.filter((connection) => !connection.enabled).map((connection) => connection.marketplace),
  );

  const statements: Statement[] = [];
  for (const mapping of mappings) {
    if (excludeMarketplace && mapping.marketplace === excludeMarketplace) continue;
    if (disabledMarketplaces.has(mapping.marketplace)) continue;
    const targetQuantity = qtyByVariant.get(mapping.productVariantId);
    if (targetQuantity === undefined) continue;
    statements.push(
      guard(
        database,
        sql`exists (
          select 1 from ${marketplaceSkuMappings}
          where ${marketplaceSkuMappings.id} = ${mapping.id}
            and ${marketplaceSkuMappings.ownerId} = ${ownerId}
            and ${marketplaceSkuMappings.externalSku} = ${mapping.externalSku}
            and ${marketplaceSkuMappings.externalProductId} is ${mapping.externalProductId ?? null}
        )`,
      ),
      database
        .insert(marketplaceSyncJobs)
        .values({
          id: nanoid(),
          ownerId,
          marketplace: mapping.marketplace,
          productVariantId: mapping.productVariantId,
          externalSku: mapping.externalSku,
          externalProductId: mapping.externalProductId,
          targetQuantity,
          status: 'pending',
          triggerSource,
          attempts: 0,
          lastError: null,
          createdAt: now,
          updatedAt: now,
        })
        .onConflictDoUpdate({
          target: [
            marketplaceSyncJobs.ownerId,
            marketplaceSyncJobs.marketplace,
            marketplaceSyncJobs.productVariantId,
          ],
          set: {
            externalSku: mapping.externalSku,
            externalProductId: mapping.externalProductId,
            targetQuantity,
            status: 'pending',
            triggerSource,
            lastError: null,
            updatedAt: now,
          },
        }),
    );
  }
  return statements;
}

function escapeCsvCell(value: string): string {
  const safe = /^\s*[=+\-@＝＋－＠]|^[\t\r\n]/u.test(value) ? `'${value}` : value;
  return /[",\r\n]/.test(safe) ? `"${safe.replaceAll('"', '""')}"` : safe;
}

function encodeCsv(rows: string[][]): string {
  return '\uFEFF' + rows.map((row) => row.map(escapeCsvCell).join(',')).join('\r\n') + '\r\n';
}

export function buildMarketplaceStockCsv(marketplace: Marketplace, rows: CsvStockFeedRow[]): string {
  if (marketplace === 'amazon') {
    const table: string[][] = [
      ['sku', 'quantity', 'product-id', 'product-id-type', 'fulfillment-channel', 'billmint_sku', 'item_name'],
      ...rows.map((row) => [
        row.externalSku,
        String(Math.max(0, Math.trunc(row.quantity))),
        row.externalProductId ?? '',
        row.externalProductId ? 'ASIN' : '',
        'DEFAULT',
        row.billmintSku,
        `${row.productName} (${row.variantName})`,
      ]),
    ];
    return encodeCsv(table);
  }

  const table: string[][] = [
    ['sku_code', 'style_id', 'inventory_count', 'size', 'billmint_sku', 'item_name'],
    ...rows.map((row) => [
      row.externalSku,
      row.externalProductId ?? '',
      String(Math.max(0, Math.trunc(row.quantity))),
      row.variantName,
      row.billmintSku,
      row.productName,
    ]),
  ];
  return encodeCsv(table);
}

function parseRawCsv(text: string): string[][] {
  const cleaned = text.replace(/^\uFEFF/, '');
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let inQuotes = false;

  for (let i = 0; i < cleaned.length; i++) {
    const ch = cleaned[i];
    if (inQuotes) {
      if (ch === '"') {
        if (cleaned[i + 1] === '"') {
          cell += '"';
          i++;
        } else {
          inQuotes = false;
        }
      } else {
        cell += ch;
      }
      continue;
    }
    if (ch === '"') {
      inQuotes = true;
    } else if (ch === ',') {
      row.push(cell);
      cell = '';
    } else if (ch === '\r' || ch === '\n') {
      if (ch === '\r' && cleaned[i + 1] === '\n') i++;
      row.push(cell);
      cell = '';
      if (row.some((entry) => entry.trim().length > 0)) rows.push(row);
      row = [];
    } else {
      cell += ch;
    }
  }
  row.push(cell);
  if (row.some((entry) => entry.trim().length > 0)) rows.push(row);
  return rows;
}

export function parseMarketplaceStockCsv(
  marketplace: Marketplace,
  csvText: string,
): { rows: ParsedCsvStockRow[]; errors: string[] } {
  const table = parseRawCsv(csvText);
  if (table.length < 2) {
    return { rows: [], errors: ['CSV must include a header row and at least one stock row.'] };
  }

  const headers = table[0].map((header) => header.trim().toLowerCase().replace(/\s+/g, '_'));
  const findCol = (candidates: string[]) => headers.findIndex((header) => candidates.includes(header));

  const skuCol =
    marketplace === 'amazon'
      ? findCol(['sku', 'seller-sku', 'seller_sku', 'amazon_sku'])
      : findCol(['sku_code', 'sku', 'myntra_sku', 'seller_sku']);
  const qtyCol =
    marketplace === 'amazon'
      ? findCol(['quantity', 'qty', 'available_quantity', 'inventory_count'])
      : findCol(['inventory_count', 'quantity', 'qty', 'stock']);
  const productIdCol =
    marketplace === 'amazon'
      ? findCol(['asin', 'product-id', 'product_id'])
      : findCol(['style_id', 'styleid', 'product_id']);
  const billmintSkuCol = findCol(['billmint_sku', 'variant_sku', 'local_sku']);

  if (skuCol === -1 || qtyCol === -1) {
    return {
      rows: [],
      errors: [
        marketplace === 'amazon'
          ? 'Missing required Amazon CSV columns: sku and quantity.'
          : 'Missing required Myntra CSV columns: sku_code and inventory_count.',
      ],
    };
  }

  const rows: ParsedCsvStockRow[] = [];
  const errors: string[] = [];
  for (let i = 1; i < table.length; i++) {
    const lineNumber = i + 1;
    const rawSku = (table[i][skuCol] ?? '').replace(/^'/, '').trim();
    const rawQty = (table[i][qtyCol] ?? '').trim();
    const externalSku = normalizeExternalSku(rawSku);
    if (!externalSku) {
      errors.push(`Row ${lineNumber}: missing marketplace SKU.`);
      continue;
    }
    if (!/^\d+$/.test(rawQty)) {
      errors.push(`Row ${lineNumber} (${externalSku}): quantity must be a whole number >= 0.`);
      continue;
    }
    const quantity = Number.parseInt(rawQty, 10);
    if (!Number.isSafeInteger(quantity) || quantity < 0) {
      errors.push(`Row ${lineNumber} (${externalSku}): quantity is out of range.`);
      continue;
    }
    const rawProductId = productIdCol >= 0 ? (table[i][productIdCol] ?? '').replace(/^'/, '').trim() : '';
    const externalProductId = rawProductId ? normalizeExternalProductId(rawProductId) ?? null : null;
    const rawBillmintSku = billmintSkuCol >= 0 ? (table[i][billmintSkuCol] ?? '').replace(/^'/, '').trim() : '';
    rows.push({
      lineNumber,
      externalSku,
      externalProductId,
      quantity,
      billmintSku: rawBillmintSku || null,
    });
  }

  return { rows, errors };
}

function sanitizeAdapterError(message: string, secrets: (string | undefined)[]): string {
  let clean = message.replace(/\s+/g, ' ').trim();
  for (const secret of secrets) {
    if (secret && secret.length >= 4) {
      clean = clean.split(secret).join('[redacted]');
    }
  }
  return clean.slice(0, 240) || 'Marketplace API request failed.';
}

async function hmacSha256Hex(secret: string, payload: string): Promise<string> {
  const encoder = new TextEncoder();
  const key = await crypto.subtle.importKey(
    'raw',
    encoder.encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign'],
  );
  const signature = await crypto.subtle.sign('HMAC', key, encoder.encode(payload));
  return [...new Uint8Array(signature)].map((byte) => byte.toString(16).padStart(2, '0')).join('');
}

export const amazonSpApiAdapter: MarketplaceAdapter = {
  marketplace: 'amazon',
  async pushStock(connection, jobs, fetchImpl = fetch) {
    const creds = connection.credentials ?? {};
    const sellerId = connection.sellerId?.trim() ?? '';
    const marketplaceId = connection.marketplaceRegionId?.trim() || DEFAULT_AMAZON_MARKETPLACE_ID;
    const endpoint = validateApiEndpoint(connection.apiEndpoint?.trim() || DEFAULT_AMAZON_ENDPOINT, 'amazon');
    const secrets = [creds.lwaClientSecret, creds.lwaRefreshToken];

    if (!endpoint) {
      return jobs.map((job) => ({
        jobId: job.id,
        ok: false,
        error: 'Amazon API endpoint must be an official Amazon SP-API https:// URL.',
      }));
    }

    if (!hasCompleteApiCredentials('amazon', sellerId, creds)) {
      return jobs.map((job) => ({
        jobId: job.id,
        ok: false,
        error: 'Incomplete Amazon SP-API credentials.',
      }));
    }

    let accessToken = '';
    try {
      const tokenResponse = await fetchImpl(DEFAULT_AMAZON_LWA_TOKEN_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({
          grant_type: 'refresh_token',
          refresh_token: creds.lwaRefreshToken,
          client_id: creds.lwaClientId,
          client_secret: creds.lwaClientSecret,
        }).toString(),
      });
      const tokenJson = (await tokenResponse.json().catch(() => null)) as Record<string, unknown> | null;
      if (!tokenResponse.ok || typeof tokenJson?.access_token !== 'string' || !tokenJson.access_token) {
        const msg = sanitizeAdapterError(
          typeof tokenJson?.error_description === 'string'
            ? tokenJson.error_description
            : `Amazon LWA token exchange failed (HTTP ${tokenResponse.status}).`,
          secrets,
        );
        return jobs.map((job) => ({ jobId: job.id, ok: false, error: msg }));
      }
      accessToken = tokenJson.access_token;
    } catch (error) {
      const msg = sanitizeAdapterError(
        error instanceof Error ? error.message : 'Amazon LWA token request failed.',
        secrets,
      );
      return jobs.map((job) => ({ jobId: job.id, ok: false, error: msg }));
    }

    const results: AdapterPushResult[] = [];
    for (const job of jobs) {
      try {
        const url = `${endpoint}/listings/2021-08-01/items/${encodeURIComponent(sellerId)}/${encodeURIComponent(job.externalSku)}?marketplaceIds=${encodeURIComponent(marketplaceId)}`;
        const response = await fetchImpl(url, {
          method: 'PATCH',
          headers: {
            'Content-Type': 'application/json',
            'x-amz-access-token': accessToken,
          },
          body: JSON.stringify({
            productType: 'PRODUCT',
            patches: [
              {
                op: 'replace',
                path: '/attributes/fulfillment_availability',
                value: [{ fulfillment_channel_code: 'DEFAULT', quantity: job.targetQuantity }],
              },
            ],
          }),
        });
        if (response.ok) {
          const body = (await response.json().catch(() => null)) as {
            status?: string;
            issues?: { severity?: string; message?: string }[];
          } | null;
          const submissionStatus = typeof body?.status === 'string' ? body.status.toUpperCase() : null;
          if (submissionStatus && submissionStatus !== 'ACCEPTED' && submissionStatus !== 'VALID') {
            const issueText = Array.isArray(body?.issues)
              ? body.issues
                  .map((issue) => (typeof issue?.message === 'string' ? issue.message.trim() : ''))
                  .filter(Boolean)
                  .join('; ')
              : '';
            results.push({
              jobId: job.id,
              ok: false,
              error: sanitizeAdapterError(
                `Amazon SP-API rejected listing update (${submissionStatus})${issueText ? `: ${issueText}` : ''}`,
                [...secrets, accessToken],
              ),
            });
          } else {
            results.push({ jobId: job.id, ok: true });
          }
        } else {
          const text = await response.text().catch(() => '');
          results.push({
            jobId: job.id,
            ok: false,
            error: sanitizeAdapterError(`Amazon SP-API HTTP ${response.status}${text ? `: ${text}` : ''}`, [
              ...secrets,
              accessToken,
            ]),
          });
        }
      } catch (error) {
        results.push({
          jobId: job.id,
          ok: false,
          error: sanitizeAdapterError(
            error instanceof Error ? error.message : 'Amazon SP-API network error.',
            [...secrets, accessToken],
          ),
        });
      }
    }
    return results;
  },
};

export const myntraPartnerApiAdapter: MarketplaceAdapter = {
  marketplace: 'myntra',
  async pushStock(connection, jobs, fetchImpl = fetch) {
    const creds = connection.credentials ?? {};
    const sellerId = connection.sellerId?.trim() ?? '';
    const endpoint = validateApiEndpoint(connection.apiEndpoint?.trim() || DEFAULT_MYNTRA_ENDPOINT, 'myntra');
    const secrets = [creds.apiSecret];

    if (!endpoint) {
      return jobs.map((job) => ({
        jobId: job.id,
        ok: false,
        error: 'Myntra API endpoint must be an official *.myntra.com https:// URL.',
      }));
    }

    if (!hasCompleteApiCredentials('myntra', sellerId, creds)) {
      return jobs.map((job) => ({
        jobId: job.id,
        ok: false,
        error: 'Incomplete Myntra Partner API credentials.',
      }));
    }

    const timestamp = String(Date.now());
    const payload = JSON.stringify({
      items: jobs.map((job) => ({
        sku_code: job.externalSku,
        ...(job.externalProductId ? { style_id: job.externalProductId } : {}),
        inventory_count: job.targetQuantity,
      })),
    });

    try {
      const signature = await hmacSha256Hex(creds.apiSecret, `${timestamp}.${payload}`);
      const response = await fetchImpl(
        `${endpoint}/v1/sellers/${encodeURIComponent(sellerId)}/inventory`,
        {
          method: 'PUT',
          headers: {
            'Content-Type': 'application/json',
            'X-Partner-Key': creds.partnerKey,
            'X-Timestamp': timestamp,
            'X-Signature': signature,
          },
          body: payload,
        },
      );

      if (!response.ok) {
        const text = await response.text().catch(() => '');
        const err = sanitizeAdapterError(
          `Myntra API HTTP ${response.status}${text ? `: ${text}` : ''}`,
          secrets,
        );
        return jobs.map((job) => ({ jobId: job.id, ok: false, error: err }));
      }

      const body = (await response.json().catch(() => null)) as {
        results?: { sku_code?: string; status?: string; error?: string }[];
      } | null;
      if (Array.isArray(body?.results)) {
        const bySku = new Map(body.results.map((entry) => [entry.sku_code, entry]));
        return jobs.map((job) => {
          const item = bySku.get(job.externalSku);
          if (item && (item.status === 'ok' || item.status === 'success')) {
            return { jobId: job.id, ok: true };
          }
          return {
            jobId: job.id,
            ok: false,
            error: sanitizeAdapterError(
              item ? (item.error ?? 'Myntra rejected SKU inventory update.') : 'Myntra did not acknowledge SKU inventory update.',
              secrets,
            ),
          };
        });
      }

      return jobs.map((job) => ({ jobId: job.id, ok: true }));
    } catch (error) {
      const err = sanitizeAdapterError(
        error instanceof Error ? error.message : 'Myntra API network error.',
        secrets,
      );
      return jobs.map((job) => ({ jobId: job.id, ok: false, error: err }));
    }
  },
};

export const defaultMarketplaceAdapters: Record<Marketplace, MarketplaceAdapter> = {
  amazon: amazonSpApiAdapter,
  myntra: myntraPartnerApiAdapter,
};

export type ExecuteSyncResult = {
  synced: number;
  failed: number;
  csvPending: number;
  skipped: number;
  results: { marketplace: Marketplace; jobId: string; externalSku: string; status: SyncJobStatus; error?: string }[];
};

export async function executeMarketplaceSync(
  database: Database,
  ownerId: string,
  options: {
    marketplace?: Marketplace;
    jobIds?: string[];
    retryFailed?: boolean;
    fetchImpl?: typeof fetch;
    adapters?: Partial<Record<Marketplace, MarketplaceAdapter>>;
  } = {},
): Promise<ExecuteSyncResult> {
  const retryFailed = options.retryFailed !== false;
  const targetStatuses: SyncJobStatus[] = retryFailed ? ['pending', 'failed'] : ['pending'];

  const conditions = [
    eq(marketplaceSyncJobs.ownerId, ownerId),
    inArray(marketplaceSyncJobs.status, targetStatuses),
  ];
  if (options.marketplace) {
    conditions.push(eq(marketplaceSyncJobs.marketplace, options.marketplace));
  }

  let jobs: MarketplaceSyncJob[] = [];
  if (options.jobIds?.length) {
    for (const ids of chunk(options.jobIds, MAX_BOUND_PARAMETERS - 4)) {
      jobs.push(
        ...(await database
          .select()
          .from(marketplaceSyncJobs)
          .where(and(...conditions, inArray(marketplaceSyncJobs.id, ids)))
          .all()),
      );
    }
  } else {
    jobs = await database
      .select()
      .from(marketplaceSyncJobs)
      .where(and(...conditions))
      .all();
  }

  if (!jobs.length) {
    return { synced: 0, failed: 0, csvPending: 0, skipped: 0, results: [] };
  }

  const connectionRows = await database
    .select()
    .from(marketplaceConnections)
    .where(eq(marketplaceConnections.ownerId, ownerId))
    .all();
  const byMarketplace = new Map<Marketplace, MarketplaceConnection>(
    connectionRows.map((row) => [row.marketplace, row]),
  );

  const grouped = new Map<Marketplace, MarketplaceSyncJob[]>();
  for (const job of jobs) {
    const list = grouped.get(job.marketplace) ?? [];
    list.push(job);
    grouped.set(job.marketplace, list);
  }

  let synced = 0;
  let failed = 0;
  let csvPending = 0;
  let skipped = 0;
  const results: ExecuteSyncResult['results'] = [];
  const statements: Statement[] = [];
  const now = new Date();

  for (const [marketplace, marketJobs] of grouped) {
    const connection = byMarketplace.get(marketplace);
    if (connection && !connection.enabled) {
      skipped += marketJobs.length;
      continue;
    }
    if (!connection || connection.mode === 'csv') {
      csvPending += marketJobs.length;
      for (const job of marketJobs) {
        results.push({
          marketplace,
          jobId: job.id,
          externalSku: job.externalSku,
          status: job.status,
          error: 'CSV mode enabled — use Export Stock CSV to download feed.',
        });
      }
      continue;
    }

    const adapter = options.adapters?.[marketplace] ?? defaultMarketplaceAdapters[marketplace];
    const pushResults = await adapter.pushStock(connection, marketJobs, options.fetchImpl);
    const byJobId = new Map(pushResults.map((entry) => [entry.jobId, entry]));
    let anySyncedForMarketplace = false;

    for (const job of marketJobs) {
      const outcome = byJobId.get(job.id) ?? {
        jobId: job.id,
        ok: false,
        error: 'No sync response returned by adapter.',
      };
      const unchangedJobWhere = and(
        eq(marketplaceSyncJobs.id, job.id),
        eq(marketplaceSyncJobs.ownerId, ownerId),
        eq(marketplaceSyncJobs.targetQuantity, job.targetQuantity),
        eq(marketplaceSyncJobs.externalSku, job.externalSku),
        eq(marketplaceSyncJobs.updatedAt, job.updatedAt),
      );
      if (outcome.ok) {
        synced++;
        anySyncedForMarketplace = true;
        statements.push(
          database
            .update(marketplaceSyncJobs)
            .set({
              status: 'synced',
              syncedQuantity: job.targetQuantity,
              attempts: sql`${marketplaceSyncJobs.attempts} + 1`,
              lastError: null,
              lastAttemptAt: now,
              lastSyncedAt: now,
              updatedAt: now,
            })
            .where(unchangedJobWhere),
        );
        results.push({ marketplace, jobId: job.id, externalSku: job.externalSku, status: 'synced' });
      } else {
        failed++;
        const err = outcome.error ?? 'Sync failed.';
        statements.push(
          database
            .update(marketplaceSyncJobs)
            .set({
              status: 'failed',
              attempts: sql`${marketplaceSyncJobs.attempts} + 1`,
              lastError: err,
              lastAttemptAt: now,
              updatedAt: now,
            })
            .where(unchangedJobWhere),
        );
        results.push({
          marketplace,
          jobId: job.id,
          externalSku: job.externalSku,
          status: 'failed',
          error: err,
        });
      }
    }

    if (anySyncedForMarketplace) {
      statements.push(
        database
          .update(marketplaceConnections)
          .set({ lastSyncedAt: now, updatedAt: now })
          .where(and(eq(marketplaceConnections.id, connection.id), eq(marketplaceConnections.ownerId, ownerId))),
      );
    }
  }

  for (const batchStatements of chunk(statements, 20)) {
    await runBatch(database, batchStatements);
  }

  return { synced, failed, csvPending, skipped, results };
}
