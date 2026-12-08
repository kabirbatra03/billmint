import type { CameraCapturedPicture } from 'expo-camera';
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import { decode } from 'jpeg-js';
import { fingerprintPixels, type ProductPhoto } from '@/lib/product-vision';

export async function captureProductPhoto({ uri, width, height }: CameraCapturedPicture): Promise<ProductPhoto> {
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
      const { base64 } = await rendered.saveAsync({ base64: true, compress: 0.72, format: SaveFormat.JPEG });
      if (!base64) throw new Error('Could not process the camera image.');
      const bytes = Uint8Array.from(atob(base64), (character) => character.charCodeAt(0));
      const image = decode(bytes, { useTArray: true });
      return { jpeg: base64, fingerprint: fingerprintPixels(image.data, image.width, image.height) };
    } finally {
      rendered.release();
    }
  } finally {
    context.release();
  }
}
