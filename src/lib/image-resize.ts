import { mediaLimit } from './listings';

/** Longest side of a stored photo. Big enough for a sharp full-screen view, small enough to load fast. */
export const PHOTO_MAX_EDGE = 1600;
const QUALITY = 0.82;

/** The size to draw a photo at so its longest side is at most maxEdge. Never enlarges. */
export function fitWithin(width: number, height: number, maxEdge: number): { width: number; height: number } {
  const scale = Math.min(1, maxEdge / Math.max(width, height));
  return { width: Math.max(1, Math.round(width * scale)), height: Math.max(1, Math.round(height * scale)) };
}

export type PreparedPhoto = { blob: Blob; type: 'image/webp' | 'image/jpeg' | 'image/png'; extension: 'webp' | 'jpg' | 'png' };
const extensionFor = (type: string): PreparedPhoto['extension'] => (type === 'image/jpeg' ? 'jpg' : type === 'image/png' ? 'png' : 'webp');

/** Shrinks a photo in the browser before upload (a 6 MB phone photo becomes a few hundred KB). Falls back to the original if the browser cannot. */
export async function prepareImage(file: File): Promise<PreparedPhoto> {
  const original: PreparedPhoto = { blob: file, type: file.type as PreparedPhoto['type'], extension: extensionFor(file.type) };
  try {
    const bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' });
    const { width, height } = fitWithin(bitmap.width, bitmap.height, PHOTO_MAX_EDGE);
    const canvas = document.createElement('canvas'); canvas.width = width; canvas.height = height;
    const context = canvas.getContext('2d');
    if (!context) throw new Error('No canvas');
    context.fillStyle = '#ffffff'; context.fillRect(0, 0, width, height);
    context.drawImage(bitmap, 0, 0, width, height); bitmap.close();
    for (const type of ['image/webp', 'image/jpeg'] as const) {
      const blob = await new Promise<Blob | null>(resolve => canvas.toBlob(resolve, type, QUALITY));
      if (blob && blob.type === type && blob.size > 0) {
        // Keep the original only if it is already smaller and small enough to store.
        return file.size < blob.size && file.size <= mediaLimit ? original : { blob, type, extension: extensionFor(type) };
      }
    }
  } catch { /* fall through to the original */ }
  if (file.size <= mediaLimit) return original;
  throw new Error('This photo could not be prepared. Try a smaller JPG or PNG.');
}
