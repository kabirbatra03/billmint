export function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value && typeof value === 'object' && !Array.isArray(value));
}

export async function readBody(request: Request) {
  const body: unknown = await request.json().catch(() => null);
  return isRecord(body) ? body : {};
}

export function isNonNegativeNumber(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0;
}

export function apiError(error: string, status = 400) {
  return Response.json({ error }, { status });
}

export function serverError(error: unknown) {
  console.error(error);
  return apiError('Internal server error.', 500);
}
