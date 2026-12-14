import { Directory, File, Paths } from 'expo-file-system';
import { isAvailableAsync, shareAsync } from 'expo-sharing';
import { nanoid } from './nanoid';

export async function shareCsvExport(filename: string, csvText: string) {
  if (!(await isAvailableAsync())) {
    throw new Error('File sharing is not available on this device.');
  }
  const directory = new Directory(Paths.cache, `marketplace-csv-${nanoid()}`);
  directory.create();
  const file = new File(directory, filename);
  file.write(csvText);
  await shareAsync(file.uri, {
    mimeType: 'text/csv',
    UTI: 'public.comma-separated-values-text',
    dialogTitle: 'Export Stock CSV',
  });
}
