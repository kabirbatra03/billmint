import { Directory, File } from 'expo-file-system';
import { printToFileAsync } from 'expo-print';
import { isAvailableAsync, shareAsync } from 'expo-sharing';

export async function shareInvoice(html: string, invoiceNumber: string) {
  if (!await isAvailableAsync()) throw new Error('PDF sharing is not available on this device.');

  const { uri } = await printToFileAsync({ html });
  const file = new File(uri);
  const directory = new Directory(file.parentDirectory, file.name.replace(/\.pdf$/, ''));
  directory.create();
  const filename = invoiceNumber.replace(/[^a-zA-Z0-9_-]/g, '-');
  await file.move(new File(directory, `${filename}.pdf`));

  await shareAsync(file.uri, {
    mimeType: 'application/pdf',
    UTI: 'com.adobe.pdf',
    dialogTitle: 'Share invoice PDF',
  });
}
