const gridSize = 5;
const fingerprintLength = gridSize ** 2 * 3 * 2;
const fingerprintPattern = new RegExp(`^[0-9a-f]{${fingerprintLength}}$`);
const maxMatchDistance = 0.16;
const maxMatches = 5;
const maxPhotoLength = 180_000;

export type ProductPhoto = { jpeg: string; fingerprint: string };
export type PhotoMatch = { id: string; name: string; sku: string; jpeg: string };

export function photoUri(jpeg: string) {
  return `data:image/jpeg;base64,${jpeg}`;
}

export function isFingerprint(value: unknown): value is string {
  return typeof value === 'string' && value.length === fingerprintLength && fingerprintPattern.test(value);
}

export function isProductPhoto(value: unknown): value is ProductPhoto {
  if (!value || typeof value !== 'object' || !('jpeg' in value) || !('fingerprint' in value)) return false;
  const { jpeg, fingerprint } = value;
  return typeof jpeg === 'string' && jpeg.length <= maxPhotoLength && jpeg.length % 4 === 0 &&
    /^\/9j\/[A-Za-z0-9+/]*={0,2}$/.test(jpeg) && isFingerprint(fingerprint);
}

export function fingerprintPixels(data: Uint8Array, width: number, height: number) {
  const sums = new Uint32Array(gridSize ** 2 * 3);
  const counts = new Uint32Array(gridSize ** 2);
  for (let y = 0; y < height; y++) {
    const row = Math.floor(y * gridSize / height) * gridSize;
    for (let x = 0; x < width; x++) {
      const cell = row + Math.floor(x * gridSize / width);
      const offset = (y * width + x) * 4;
      counts[cell]++;
      for (let channel = 0; channel < 3; channel++) sums[cell * 3 + channel] += data[offset + channel];
    }
  }
  return Array.from(sums, (sum, index) =>
    Math.round(sum / (counts[Math.floor(index / 3)] || 1)).toString(16).padStart(2, '0'),
  ).join('');
}

export function rankPhotoMatches<T extends { fingerprint: string }>(fingerprint: string, candidates: T[]): T[] {
  if (!isFingerprint(fingerprint)) return [];
  const query = Array.from({ length: fingerprintLength / 2 }, (_, index) =>
    parseInt(fingerprint.slice(index * 2, index * 2 + 2), 16),
  );
  return candidates.flatMap((candidate) => {
    if (!isFingerprint(candidate.fingerprint)) return [];
    let total = 0;
    let weightedDifference = 0;
    query.forEach((value, index) => {
      const cell = Math.floor(index / 3);
      const x = cell % gridSize;
      const y = Math.floor(cell / gridSize);
      const weight = x > 0 && x < gridSize - 1 && y > 0 && y < gridSize - 1 ? 3 : 1;
      total += weight * 255;
      weightedDifference += weight * Math.abs(value - parseInt(candidate.fingerprint.slice(index * 2, index * 2 + 2), 16));
    });
    const distance = weightedDifference / total;
    return distance <= maxMatchDistance ? [{ candidate, distance }] : [];
  }).sort((a, b) => a.distance - b.distance).slice(0, maxMatches).map(({ candidate }) => candidate);
}
