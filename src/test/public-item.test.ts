import { describe, expect, it } from 'vitest';
import { canBuyItem, publicItemDetails } from '@/lib/listings';

const item = { id: '00000000-0000-4000-8000-000000000001', title: 'Linen dress', description: 'Worn twice', size: 'M', condition: 'Good', price_rupees: 1600, personal_note: 'Pair with sandals', status: 'available', creator_id: 'private-creator', pickup_pincode: 'private-pincode', email: 'private-email', phone: 'private-phone', upi_id: 'private-payout', checkout_reservation_token: 'private-token', photos: ['private-storage-path'] };
describe('Public single-item rules', () => {
  it('allows buying an available item', () => { expect(canBuyItem({ status: 'available' })).toBe(true); });
  it('does not allow buying a sold item', () => { expect(canBuyItem({ status: 'sold' })).toBe(false); });
  it('does not expose unpublished item states', () => { expect(publicItemDetails({ ...item, status: 'private' }, [], null)).toBeNull(); });
  it('shows sold outfit details without allowing purchase', () => { const result = publicItemDetails({ ...item, status: 'sold' }, ['signed-photo'], null); expect(result?.title).toBe('Linen dress'); expect(result?.status).toBe('sold'); });
  it('returns only outfit details, signed media and the public handle, never private creator details or reservations', () => {
    expect(publicItemDetails(item, ['signed-photo'], 'signed-video')).toEqual({ id: item.id, slug: null, title: 'Linen dress', description: 'Worn twice', size: 'M', condition: 'Good', price: 1600, note: 'Pair with sandals', status: 'available', photoUrls: ['signed-photo'], videoUrl: 'signed-video', creatorHandle: null });
    expect(publicItemDetails(item, [], null, 'za_metanoia')?.creatorHandle).toBe('za_metanoia');
  });
  it('carries the readable link name so old id links can move to it', () => { expect(publicItemDetails({ ...item, slug: 'linen-dress-testhandle-1226' }, [], null)?.slug).toBe('linen-dress-testhandle-1226'); });
});