import { z } from 'zod';
export const listingSizes = ['XS', 'S', 'M', 'L', 'XL', 'XXL', 'Free size'] as const;
export const listingConditions = ['Like new', 'Good', 'Well loved'] as const;
export const photoTypes = ['image/jpeg', 'image/png', 'image/webp'];
export const videoTypes = ['video/mp4', 'video/webm'];
export const mediaLimit = 10 * 1024 * 1024;
/** Photos are shrunk in the browser before upload, so a large phone photo is fine to pick. */
export const photoPickLimit = 25 * 1024 * 1024;
export function validateMedia(photos: Pick<File, 'size' | 'type'>[], video?: Pick<File, 'size' | 'type'> | null): string | null {
  if (photos.length < 3 || photos.length > 6) return 'Add at least 3 photos, up to 6. Include one of you wearing the outfit.';
  if (photos.some(file => !photoTypes.includes(file.type) || file.size <= 0 || file.size > photoPickLimit)) return 'Use JPG, PNG or WEBP photos, up to 25 MB each.';
  if (video && (!videoTypes.includes(video.type) || video.size <= 0 || video.size > mediaLimit)) return 'Use an MP4 or WEBM video, up to 10 MB.';
  return null;
}
export const listingDetailsSchema = z.object({
  title: z.string().trim().min(1, 'Enter a title.').max(120),
  description: z.string().trim().min(1, 'Enter a description.').max(3000),
  size: z.enum(listingSizes), condition: z.enum(listingConditions),
  price: z.coerce.number().positive('Enter a price above ₹0.').max(999999.99).refine(value => Math.abs(value * 100 - Math.round(value * 100)) < 0.00001, 'Use up to two decimal places for the price.'),
  weight: z.coerce.number().positive('Enter a weight above 0 kg.').max(100).default(0.5),
  note: z.string().trim().max(3000).default(''),
});
export const saveListingSchema = listingDetailsSchema.extend({ id: z.uuid(), photos: z.array(z.string().min(1).max(500)).min(3).max(6).refine(paths => new Set(paths).size === paths.length, 'Use distinct photos.'), video: z.string().min(1).max(500).nullable().default(null) });

// Public responses omit storage paths and reservations. The creator's public handle is shown (it is already part of the link).
export function publicItemDetails(item: { id: string; slug?: string | null; title: string; description: string; size: string; condition: string; price_rupees: number; personal_note: string; status: string }, photoUrls: string[], videoUrl: string | null, creatorHandle: string | null = null) {
  if (item.status !== 'available' && item.status !== 'sold') return null;
  return { id: item.id, slug: item.slug ?? null, title: item.title, description: item.description, size: item.size, condition: item.condition, price: Number(item.price_rupees), note: item.personal_note, status: item.status, photoUrls, videoUrl, creatorHandle };
}
export type PublicItem = NonNullable<ReturnType<typeof publicItemDetails>>;
export function canBuyItem(item: Pick<PublicItem, 'status'>) { return item.status === 'available'; }