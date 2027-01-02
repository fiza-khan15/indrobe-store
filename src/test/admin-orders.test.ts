import { describe, expect, it } from 'vitest';
import { listAdminOrders, markDelivered, markPayoutSent, orderStage, type AdminOrderRow, type AdminOrdersDb } from '@/lib/admin-orders.server';

const row = (over: Partial<AdminOrderRow> = {}): AdminOrderRow => ({
  id: 'aaaaaaaa-0000-4000-8000-000000000001', item_id: 'i1', created_at: '2027-01-02T10:00:00Z', packed_at: null, payment_status: 'paid', order_status: 'paid', payout_status: 'pending',
  buyer_name: 'Test Buyer', buyer_phone: '9876543210', buyer_address: '10 Test Street, Mumbai', delivery_pincode: '400050',
  item_amount: 500, shipping_fee: 55.72, total_amount: 555.72, commission_amount: 62.5, creator_payout: 437.5,
  booking_status: null, booking_error: null, awb_code: null, booked_courier: null, tracking_url: null, ...over,
});
function fakeDb(rows: AdminOrderRow[]) {
  const state = rows.map(r => ({ ...r })); const asked: string[][] = [];
  const db: AdminOrdersDb = {
    paidOrders: async () => state,
    items: async () => [{ id: 'i1', title: 'white top', creatorId: 'c1' }],
    handles: async () => [{ id: 'c1', handle: 'za_metanoia' }],
    payouts: async ids => { asked.push(ids); return [{ creatorId: 'c1', method: 'upi', upiId: 'za@upi', accountHolder: null, bankName: null, accountNumber: null, ifsc: null }]; },
    setDelivered: async id => { const r = state.find(x => x.id === id); if (!r || !r.packed_at || r.payment_status !== 'paid' || !['paid', 'shipped'].includes(r.order_status ?? '')) return false; r.order_status = 'delivered'; return true; },
    markPayoutSent: async id => { const r = state.find(x => x.id === id); if (!r || r.order_status !== 'delivered' || r.payout_status !== 'pending') return false; r.payout_status = 'released'; r.order_status = 'payout_released'; return true; },
  };
  return { db, state, asked };
}

describe('Admin orders', () => {
  it('names each stage of an order', () => {
    expect(orderStage(row())).toBe('needs_packing');
    expect(orderStage(row({ packed_at: 'x' }))).toBe('packed');
    expect(orderStage(row({ packed_at: 'x', booking_status: 'booked' }))).toBe('courier_booked');
    expect(orderStage(row({ packed_at: 'x', order_status: 'delivered' }))).toBe('delivered');
    expect(orderStage(row({ order_status: 'payout_released', payout_status: 'released' }))).toBe('payout_sent');
    expect(orderStage(row({ payment_status: 'refunded' }))).toBe('refunded');
  });
  it('shows payout details only for delivered orders whose payout is due', async () => {
    const { db, asked } = fakeDb([row({ packed_at: 'x' })]);
    expect((await listAdminOrders(db))[0]).toMatchObject({ reference: 'IND-AAAAAAAA', creatorHandle: 'za_metanoia', payoutDetails: null });
    expect(asked).toHaveLength(0);
    const due = fakeDb([row({ packed_at: 'x', order_status: 'delivered' })]);
    expect((await listAdminOrders(due.db))[0]!.payoutDetails).toMatchObject({ method: 'upi', upiId: 'za@upi' });
  });
  it('only allows delivered after packing, and payout only after delivered, once', async () => {
    const { db } = fakeDb([row()]);
    expect(await markDelivered(db, row().id)).toBe('not_allowed');
    expect(await markPayoutSent(db, row().id)).toBe('not_allowed');
    const ok = fakeDb([row({ packed_at: 'x' })]);
    expect(await markDelivered(ok.db, row().id)).toBe('done');
    expect(await markPayoutSent(ok.db, row().id)).toBe('done');
    expect(await markPayoutSent(ok.db, row().id)).toBe('not_allowed');
    expect(ok.state[0]).toMatchObject({ order_status: 'payout_released', payout_status: 'released' });
  });
});
