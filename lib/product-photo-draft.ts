import { nanoid } from '@/lib/nanoid';
import type { ProductPhoto } from '@/lib/product-vision';

let draft: { id: string; owner: string; photo: ProductPhoto } | undefined;

export function stageProductPhoto(owner: string, photo: ProductPhoto) {
  draft = { id: nanoid(), owner, photo };
  return draft.id;
}

export function takeProductPhotoDraft(owner?: string, id?: string) {
  if (!draft || draft.id !== id || draft.owner !== owner) return undefined;
  const { photo } = draft;
  draft = undefined;
  return photo;
}
