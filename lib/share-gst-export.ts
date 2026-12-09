import { Directory, File, Paths } from 'expo-file-system';
import { isAvailableAsync, shareAsync } from 'expo-sharing';
import { nanoid } from './nanoid';

export async function shareGstExport(filename: string, bytes: Uint8Array) {
  if (!await isAvailableAsync()) throw new Error('File sharing is not available on this device.');

  const directory = new Directory(Paths.cache, `gst-export-${nanoid()}`);
  directory.create();
  const file = new File(directory, filename);
  file.write(bytes);
  await shareAsync(file.uri, { mimeType: 'application/zip', UTI: 'public.zip-archive', dialogTitle: 'Share GST export' });
}
