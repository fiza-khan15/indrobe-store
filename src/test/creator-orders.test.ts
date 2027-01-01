import { describe, expect, it } from 'vitest';
import { listCreatorOrders, markOrderPacked, type CreatorOrdersDb, type OrderRow } from '@/lib/creator-orders.server';

const order = (over: Partial<OrderRow> = {}): OrderRow => ({
  id: 'aaaaaaaa-0000-4000-8000-000000000001', item_id: 'item-mine', created_at: '2026-12-28T16:44:08Z', packed_at: null, payment_status: 'paid',
  buyer_name: 'Test Buyer', buyer_phone: '9876543210', buyer_address: '10 Test Street, Mumbai, Maharashtra', delivery_pincode: '400050',
  item_amount: 500, shipping_fee: 80, commission_amount: 62.5, creator_payout: 437.5, payout_status: 'pending', order_status: 'paid', booking_status: null, awb_code: null, booked_courier: null, tracking_url: null, ...over,
});

function fakeDb(orders: OrderRow[], items = [{ id: 'item-mine', title: 'white top', creator: 'me' }, { id: 'item-theirs', title: 'red dress', creator: 'other' }]) {
  const rows = orders.map(row => ({ ...row }));
  const db: CreatorOrdersDb = {
    creatorItems: async creatorId => items.filter(item => item.creator === creatorId).map(({ id, title }) => ({ id, title })),
    paidOrdersForItems: async ids => rows.filter(row => ids.includes(row.item_id) && row.payment_status === 'paid'),
    orderById: async id => rows.find(row => row.id === id) ?? null,
    setPackedIfEmpty: async (id, at) => { const row = rows.find(r => r.id === id); if (!row || row.packed_at) return false; row.packed_at = at; return true; },
  };
  return { db, rows };
}

describe('Creator orders', () => {
  it('lists only paid orders for the creator\'s own pieces, with the buyer\'s parcel details', async () => {
    const { db } = fakeDb([order(), order({ id: 'bbbbbbbb-0000-4000-8000-000000000002', item_id: 'item-theirs' }), order({ id: 'cccccccc-0000-4000-8000-000000000003', payment_status: 'pending' })]);
    const result = await listCreatorOrders(db, 'me');
    expect(result).toHaveLength(1);
    expect(result[0]).toMatchObject({ reference: 'IND-AAAAAAAA', itemTitle: 'white top', buyerName: 'Test Buyer', deliveryPincode: '400050', creatorPayout: 437.5, commissionAmount: 62.5, packedAt: null, payoutReleased: false });
  });
  it('shows nothing to a creator with no pieces', async () => {
    expect(await listCreatorOrders(fakeDb([order()]).db, 'nobody')).toEqual([]);
  });
  it('lets the owner mark an order packed, once', async () => {
    const { db, rows } = fakeDb([order()]);
    expect(await markOrderPacked(db, 'me', rows[0]!.id, new Date('2026-12-29T10:00:00Z'))).toBe('packed');
    expect(rows[0]!.packed_at).toBe('2026-12-29T10:00:00.000Z');
    expect(await markOrderPacked(db, 'me', rows[0]!.id, new Date('2026-12-30T10:00:00Z'))).toBe('already_packed');
    expect(rows[0]!.packed_at).toBe('2026-12-29T10:00:00.000Z');
  });
  it('does not let another creator pack, or even see, someone else\'s order', async () => {
    const { db, rows } = fakeDb([order()]);
    expect(await markOrderPacked(db, 'other', rows[0]!.id)).toBe('not_found');
    expect(rows[0]!.packed_at).toBeNull();
  });
  it('does not let an unpaid or unknown order be marked packed', async () => {
    const { db, rows } = fakeDb([order({ payment_status: 'pending' })]);
    expect(await markOrderPacked(db, 'me', rows[0]!.id)).toBe('not_found');
    expect(await markOrderPacked(db, 'me', 'dddddddd-0000-4000-8000-000000000009')).toBe('not_found');
  });
});
