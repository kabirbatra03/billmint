import type { CameraCapturedPicture } from 'expo-camera';
import { deleteAsync } from 'expo-file-system/legacy';
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import { decode } from 'jpeg-js';
import { fingerprintPixels, type ProductPhoto } from '@/lib/product-vision';

async function discardPhotoFile(uri: string) {
  if (uri.startsWith('blob:')) URL.revokeObjectURL(uri);
  if (uri.startsWith('file:')) await deleteAsync(uri, { idempotent: true }).catch(() => {});
}

export async function captureProductPhoto(
  { uri, width, height }: CameraCapturedPicture,
  signal: AbortSignal,
): Promise<ProductPhoto | undefined> {
  try {
    if (signal.aborted) return;
    const size = Math.min(width, height);
    if (!size) throw new Error('Could not read the camera image.');
    const context = ImageManipulator.manipulate(uri);
    try {
      const rendered = await context.crop({
        originX: Math.floor((width - size) / 2),
        originY: Math.floor((height - size) / 2),
        width: size,
        height: size,
      }).resize({ width: 320, height: 320 }).renderAsync();
      try {
        if (signal.aborted) return;
        const result = await rendered.saveAsync({ base64: true, compress: 0.72, format: SaveFormat.JPEG });
        try {
          if (signal.aborted) return;
          if (!result.base64) throw new Error('Could not process the camera image.');
          const bytes = Uint8Array.from(atob(result.base64), (character) => character.charCodeAt(0));
          const image = decode(bytes, { useTArray: true });
          return { jpeg: result.base64, fingerprint: fingerprintPixels(image.data, image.width, image.height) };
        } finally {
          await discardPhotoFile(result.uri);
        }
      } finally {
        rendered.release();
      }
    } finally {
      context.release();
    }
  } finally {
    await discardPhotoFile(uri);
  }
}
