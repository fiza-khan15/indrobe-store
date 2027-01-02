import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { bookShipment, BookingFailure, pickupLocationName, type BookingOrder } from '@/lib/shiprocket-booking.server';
import { bookOrderForCreator, type BookingRow, type OrderBookingDb } from '@/lib/order-booking.server';

const order: BookingOrder = { id: 'aaaaaaaa-0000-4000-8000-000000000001', reference: 'IND-AAAAAAAA', itemTitle: 'white top', itemAmount: 500, weightKg: 0.4, creatorId: 'c1c1c1c1-0000-4000-8000-000000000001', shiprocketOrderId: null, shiprocketShipmentId: null, awbCode: null, bookedCourier: null };
const buyer = { name: 'Test Buyer', email: 'b@example.com', phone: '9876543210', address: '10 Test Street', city: 'Mumbai', state: 'Maharashtra', pincode: '400050' };
const pickup = { name: 'Za Metanoia', email: 'c@example.com', phone: '9123456789', address: '5 Hill Road', city: 'Delhi', state: 'Delhi', pincode: '110001' };
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

function fakeShiprocket(overrides: Record<string, () => Response> = {}) {
  const calls: { path: string; body: unknown }[] = [];
  const request = (async (url: string, init?: RequestInit) => {
    const path = new URL(url).pathname.replace('/v1/external', '');
    calls.push({ path, body: init?.body ? JSON.parse(String(init.body)) : null });
    if (overrides[path]) return overrides[path]();
    if (path === '/auth/login') return json({ token: 'tok' });
    if (path === '/settings/company/addpickup') return json({ success: true });
    if (path === '/orders/create/adhoc') return json({ order_id: 111, shipment_id: 222 });
    if (path === '/courier/assign/awb') return json({ awb_assign_status: 1, response: { data: { awb_code: 'AWB123', courier_name: 'Delhivery Air' } } });
    if (path === '/courier/generate/pickup') return json({ pickup_status: 1 });
    return json({}, 404);
  }) as unknown as typeof fetch;
  return { request, calls };
}

beforeEach(() => { process.env['SHIPROCKET_API_EMAIL'] = 'a@b.c'; process.env['SHIPROCKET_API_PASSWORD'] = 'pw'; });
afterEach(() => { delete process.env['SHIPROCKET_API_EMAIL']; delete process.env['SHIPROCKET_API_PASSWORD']; vi.restoreAllMocks(); });

describe('Shiprocket booking', () => {
  it('adds the pickup address, creates the order, gets the AWB and requests the pickup, in that order', async () => {
    const { request, calls } = fakeShiprocket(); const saved: unknown[] = [];
    const result = await bookShipment(order, buyer, pickup, async p => { saved.push(p); }, request);
    expect(calls.map(c => c.path)).toEqual(['/auth/login', '/settings/company/addpickup', '/orders/create/adhoc', '/courier/assign/awb', '/courier/generate/pickup']);
    expect(result).toMatchObject({ awbCode: 'AWB123', courier: 'Delhivery Air', trackingUrl: 'https://shiprocket.co/tracking/AWB123', shiprocketShipmentId: '222' });
    expect(saved).toEqual([{ shiprocketOrderId: '111', shiprocketShipmentId: '222' }, { awbCode: 'AWB123', bookedCourier: 'Delhivery Air' }]);
    const created = calls[2]!.body as Record<string, unknown>;
    expect(created).toMatchObject({ pickup_location: pickupLocationName(order.creatorId), payment_method: 'Prepaid', billing_pincode: '400050', sub_total: 500, order_id: 'IND-AAAAAAAA' });
  });
  it('does not create a second Shiprocket order or buy a second AWB on a retry', async () => {
    const { request, calls } = fakeShiprocket();
    await bookShipment({ ...order, shiprocketOrderId: '111', shiprocketShipmentId: '222', awbCode: 'AWB123', bookedCourier: 'Delhivery Air' }, buyer, pickup, async () => {}, request);
    expect(calls.map(c => c.path)).toEqual(['/auth/login', '/settings/company/addpickup', '/courier/generate/pickup']);
  });
  it('treats "pickup address already exists" as fine', async () => {
    const { request } = fakeShiprocket({ '/settings/company/addpickup': () => json({ message: 'The given data was invalid.', errors: { pickup_location: ['has already been taken'] } }, 422) });
    await expect(bookShipment(order, buyer, pickup, async () => {}, request)).resolves.toMatchObject({ awbCode: 'AWB123' });
  });
  it('reports a low wallet clearly', async () => {
    const { request } = fakeShiprocket({ '/courier/assign/awb': () => json({ message: 'Please recharge your wallet. Insufficient balance.' }, 400) });
    await expect(bookShipment(order, buyer, pickup, async () => {}, request)).rejects.toMatchObject({ reason: 'wallet_balance_low' });
  });
  it('stops without credentials', async () => {
    delete process.env['SHIPROCKET_API_EMAIL'];
    await expect(bookShipment(order, buyer, pickup, async () => {}, fakeShiprocket().request)).rejects.toMatchObject({ reason: 'no_credentials' });
  });
});

function fakeDb(row: Partial<BookingRow> = {}, owner = 'me') {
  const state: BookingRow = { id: order.id, item_id: 'item1', payment_status: 'paid', packed_at: '2026-12-31T09:00:00Z', item_amount: 500, receipt_token_hash: 'h', booking_status: null, shiprocket_order_id: null, shiprocket_shipment_id: null, awb_code: null, booked_courier: null, tracking_url: null, ...row };
  const finished: unknown[] = [];
  const db: OrderBookingDb = {
    order: async () => state, item: async () => ({ title: 'white top', weightKg: 0.4, creatorId: owner }), buyer: async () => buyer, pickup: async () => pickup,
    claim: async () => { if (state.booking_status === 'booking' || state.booking_status === 'booked') return false; state.booking_status = 'booking'; return true; },
    saveProgress: async () => {}, finish: async (_id, result) => { finished.push(result); state.booking_status = result.status; },
  };
  return { db, state, finished };
}
const good = async () => ({ awbCode: 'A1', courier: 'X', trackingUrl: 'u', shiprocketOrderId: '1', shiprocketShipmentId: '2' });

describe('Booking for a creator', () => {
  it('books a packed, paid order for its own creator', async () => {
    const { db, finished } = fakeDb();
    expect(await bookOrderForCreator(db, 'me', order.id, good)).toBe('booked');
    expect(finished).toHaveLength(1);
  });
  it('refuses another creator, an unpacked order and an unpaid order', async () => {
    expect(await bookOrderForCreator(fakeDb({}, 'other').db, 'me', order.id, good)).toBe('not_found');
    expect(await bookOrderForCreator(fakeDb({ packed_at: null }).db, 'me', order.id, good)).toBe('not_found');
    expect(await bookOrderForCreator(fakeDb({ payment_status: 'pending' }).db, 'me', order.id, good)).toBe('not_found');
  });
  it('does not book twice, and does not run two bookings at once', async () => {
    expect(await bookOrderForCreator(fakeDb({ booking_status: 'booked' }).db, 'me', order.id, good)).toBe('already_booked');
    expect(await bookOrderForCreator(fakeDb({ booking_status: 'booking' }).db, 'me', order.id, good)).toBe('busy');
  });
  it('tells the creator we are handling it when the courier wallet is empty', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const { db } = fakeDb();
    expect(await bookOrderForCreator(db, 'me', order.id, async () => { throw new BookingFailure('wallet_balance_low'); })).toBe('waiting');
  });
  it('saves a failure reason and lets the creator try again', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const { db, state, finished } = fakeDb();
    expect(await bookOrderForCreator(db, 'me', order.id, async () => { throw new Error('boom'); })).toBe('failed');
    expect(finished[0]).toEqual({ status: 'failed', reason: 'unexpected_error' });
    expect(state.booking_status).toBe('failed');
    expect(await bookOrderForCreator(db, 'me', order.id, good)).toBe('booked');
  });
});
