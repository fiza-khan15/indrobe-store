import { describe, expect, it } from 'vitest';
import { listingDetailsSchema, photoPickLimit, saveListingSchema, validateMedia } from '@/lib/listings';
const photo = { type: 'image/jpeg', size: 1000 };
const details = { title: 'Linen dress', description: 'Worn twice', size: 'M', condition: 'Like new', price: 1600 };
describe('Creator listing rules', () => {
  it('requires at least three photos', () => { expect(validateMedia([photo, photo])).not.toBeNull(); expect(validateMedia([photo, photo, photo])).toBeNull(); });
  it('accepts six photos and rejects seven', () => { expect(validateMedia(Array(6).fill(photo))).toBeNull(); expect(validateMedia(Array(7).fill(photo))).not.toBeNull(); });
  it('rejects unsupported photo formats', () => { expect(validateMedia([photo, photo, { ...photo, type: 'text/plain' }])).not.toBeNull(); });
  it('rejects oversized photos', () => { expect(validateMedia([photo, photo, { ...photo, size: photoPickLimit + 1 }])).not.toBeNull(); });
  it('accepts a large phone photo because it is shrunk before upload', () => { expect(validateMedia([photo, photo, { ...photo, size: 12 * 1024 * 1024 }])).toBeNull(); });
  it('permits an optional supported video', () => { expect(validateMedia([photo, photo, photo], { type: 'video/mp4', size: 1000 })).toBeNull(); });
  it('rejects unsupported videos', () => { expect(validateMedia([photo, photo, photo], { type: 'image/jpeg', size: 1000 })).not.toBeNull(); });
  it('defaults the weight to 0.5 kg', () => { expect(listingDetailsSchema.parse(details).weight).toBe(0.5); });
  it('requires a positive item price', () => { expect(listingDetailsSchema.safeParse({ ...details, price: 0 }).success).toBe(false); });
  it('rejects a zero weight', () => { expect(listingDetailsSchema.safeParse({ ...details, weight: 0 }).success).toBe(false); });
  it('requires a title and description', () => { expect(listingDetailsSchema.safeParse({ ...details, title: '' }).success).toBe(false); expect(listingDetailsSchema.safeParse({ ...details, description: '' }).success).toBe(false); });
  it('rejects duplicate stored photo paths', () => { expect(saveListingSchema.safeParse({ ...details, id: '00000000-0000-4000-8000-000000000001', photos: ['one', 'one', 'two'] }).success).toBe(false); });
});