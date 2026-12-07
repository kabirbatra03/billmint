export function nanoid(size = 16) {
  const alphabet = '0123456789abcdefghijklmnopqrstuvwxyz';
  let id = '';
  for (let i = 0; i < size; i++) {
    id += alphabet[Math.floor(Math.random() * alphabet.length)];
  }
  return id;
}

export function isLocalInvoiceId(value: unknown): value is string {
  return typeof value === 'string' && /^local-[0-9a-z]{24}$/.test(value);
}
