export function GET() {
  return Response.json({ status: 'ok', app: 'billmint', timestamp: new Date().toISOString() });
}
