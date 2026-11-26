export function shareInvoice(html: string, _invoiceNumber: string): Promise<void> {
  return new Promise((resolve, reject) => {
    const frame = document.createElement('iframe');
    frame.title = 'Invoice PDF';
    frame.style.cssText = 'position:fixed;width:1px;height:1px;opacity:0;pointer-events:none';
    frame.srcdoc = html;
    frame.onload = () => {
      const preview = frame.contentWindow;
      if (!preview) {
        frame.remove();
        reject(new Error('Could not open the invoice print preview.'));
        return;
      }
      preview.addEventListener('afterprint', () => frame.remove(), { once: true });
      preview.print();
      resolve();
    };
    document.body.appendChild(frame);
  });
}
