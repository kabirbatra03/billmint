import qrcode from 'qrcode-generator';

export function upiQrSvg(paymentUri: string | null) {
  if (!paymentUri) return null;

  const qr = qrcode(0, 'M');
  qr.addData(paymentUri);
  qr.make();
  return qr.createSvgTag({ cellSize: 1, margin: 4, scalable: true });
}
