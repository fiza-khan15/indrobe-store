import { describe, expect, it, vi } from 'vitest';
import { orderAddress, orderAmounts, orderReference, rupeesToPaise } from '@/lib/orders';
import { toPaise, verifyCheckoutSignature, verifyWebhookSignature } from '@/lib/razorpay.server';
import { startPaymentFlow, verifyPaymentFlow, webhookFlow, type CheckoutRecord, type OrderRecord, type PaymentDb, type PaymentEnv } from '@/lib/payments.server';

const env: PaymentEnv = { keyId: 'rzp_test_key', keySecret: 'secret_value', webhookSecret: 'hook_secret' };
const hmac = async (secret: string, message: string) => {
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return Array.from(new Uint8Array(await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(message))), b => b.toString(16).padStart(2, '0')).join('');
};
const hash = 'a'.repeat(64); const itemId = '11111111-1111-4111-8111-111111111111'; const token = '22222222-2222-4222-8222-222222222222';
const details = { name: 'Test Buyer', email: 'buyer@example.com', phone: '9876543210', address: '10 Test Street, Apartment 2', city: 'Mumbai', state: 'Maharashtra', pincode: '400050' };
const quote = { fee: 80, courier: null, estimatedDelivery: null, source: 'fallback', pincode: '400050' };
const checkout = (over: Partial<CheckoutRecord> = {}): CheckoutRecord => ({
  session: { expires_at: new Date(Date.now() + 600_000).toISOString(), reservation_token: token, buyer_details: details, shipping_quote: quote },
  item: { status: 'available', price_rupees: 1600, checkout_reservation_token: token }, order: null, ...over,
});
function fakeDb(initial: CheckoutRecord, overrides: Partial<PaymentDb> = {}) {
  const state = { checkout: initial, orders: [] as OrderRecord[], inserted: [] as unknown[], claimed: [] as string[], refunded: [] as string[] };
  const db: PaymentDb = {
    getCheckout: async () => state.checkout,
    insertOrder: async row => { state.inserted.push(row); const order = { id: '33333333-3333-4333-8333-333333333333', item_id: itemId, receipt_token_hash: hash, payment_status: 'pending', total_amount: row.total_amount, razorpay_order_id: null, razorpay_payment_id: null }; state.orders = [order]; return order; },
    setRazorpayOrderId: async (_id, razorpayId) => { state.orders[0]!.razorpay_order_id = razorpayId; return razorpayId; },
    findOrder: async () => state.orders[0] ?? null,
    findOrderByRazorpayOrder: async id => state.orders.find(o => o.razorpay_order_id === id) ?? null,
    claim: async (id) => { state.claimed.push(id); return true; },
    markRefunded: async (id) => { state.refunded.push(id); },
    ...overrides,
  };
  return { db, state };
}
const razorpayFetch = (payment: object = {}) => vi.fn(async (url: string | URL | Request) => {
  const path = String(url);
  if (path.endsWith('/orders')) return new Response(JSON.stringify({ id: 'order_RZP1', amount: 168000, currency: 'INR' }), { status: 200 });
  if (path.endsWith('/refund')) return new Response(JSON.stringify({ id: 'rfnd_1' }), { status: 200 });
  return new Response(JSON.stringify({ id: 'pay_1', order_id: 'order_RZP1', status: 'captured', amount: 168000, currency: 'INR', ...payment }), { status: 200 });
}) as unknown as typeof fetch;

describe('Order money rules', () => {
  it('takes 12.5% of the item price only, not of shipping', () => {
    expect(orderAmounts(1600, 80)).toMatchObject({ itemAmount: 1600, shippingFee: 80, totalAmount: 1680, commissionAmount: 200, creatorPayout: 1400, totalPaise: 168000 });
  });
  it('rounds the commission half up to the paisa, like the database check', () => {
    expect(orderAmounts(1001, 0).commissionAmount).toBe(125.13);
    expect(orderAmounts(1.01, 0).commissionAmount).toBe(0.13);
    expect(orderAmounts(999.99, 65.5)).toMatchObject({ commissionAmount: 125, creatorPayout: 874.99, totalAmount: 1065.49 });
  });
  it('rejects amounts that are not valid rupees', () => {
    expect(() => rupeesToPaise(0)).toThrow(); expect(() => rupeesToPaise(10.005)).toThrow(); expect(() => orderAmounts(100, -1)).toThrow(); expect(() => toPaise(NaN)).toThrow();
    expect(toPaise(1680)).toBe(168000); expect(toPaise(1665.5)).toBe(166550);
  });
  it('joins city and state into the one address column and refuses an address that is too long', () => {
    expect(orderAddress(details)).toBe('10 Test Street, Apartment 2, Mumbai, Maharashtra');
    expect(() => orderAddress({ address: 'x'.repeat(600), city: 'c'.repeat(100), state: 's'.repeat(100) })).toThrow('too long');
  });
  it('makes a short readable order reference', () => { expect(orderReference('33333333-3333-4333-8333-333333333333')).toBe('IND-33333333'); });
});

describe('Signatures', () => {
  it('accepts the genuine checkout signature and rejects a changed one', async () => {
    const signature = await hmac('secret_value', 'order_RZP1|pay_1');
    expect(await verifyCheckoutSignature({ orderId: 'order_RZP1', paymentId: 'pay_1', signature, secret: 'secret_value' })).toBe(true);
    expect(await verifyCheckoutSignature({ orderId: 'order_RZP1', paymentId: 'pay_2', signature, secret: 'secret_value' })).toBe(false);
    expect(await verifyCheckoutSignature({ orderId: 'order_RZP1', paymentId: 'pay_1', signature: '', secret: 'secret_value' })).toBe(false);
  });
  it('checks webhook signatures against the raw body', async () => {
    const body = '{"event":"payment.captured"}';
    expect(await verifyWebhookSignature({ rawBody: body, signature: await hmac('hook_secret', body), secret: 'hook_secret' })).toBe(true);
    expect(await verifyWebhookSignature({ rawBody: body + ' ', signature: await hmac('hook_secret', body), secret: 'hook_secret' })).toBe(false);
  });
});

describe('Starting a payment', () => {
  it('creates the order from the saved details at the exact total, then a Razorpay order for it', async () => {
    const { db, state } = fakeDb(checkout());
    const result = await startPaymentFlow(db, env, { itemId, tokenHash: hash }, razorpayFetch());
    expect(result).toMatchObject({ kind: 'pay', razorpayOrderId: 'order_RZP1', amountPaise: 168000, keyId: 'rzp_test_key' });
    expect(state.inserted[0]).toMatchObject({ item_amount: 1600, shipping_fee: 80, total_amount: 1680, commission_amount: 200, creator_payout: 1400, buyer_address: '10 Test Street, Apartment 2, Mumbai, Maharashtra', receipt_token_hash: hash });
  });
  it('reuses the same order if the buyer taps pay again', async () => {
    const order: OrderRecord = { id: '33333333-3333-4333-8333-333333333333', item_id: itemId, receipt_token_hash: hash, payment_status: 'pending', total_amount: 1680, razorpay_order_id: 'order_RZP1', razorpay_payment_id: null };
    const { db, state } = fakeDb(checkout({ order }));
    const fetcher = razorpayFetch();
    expect(await startPaymentFlow(db, env, { itemId, tokenHash: hash }, fetcher)).toMatchObject({ kind: 'pay', razorpayOrderId: 'order_RZP1' });
    expect(state.inserted).toHaveLength(0); expect(fetcher).not.toHaveBeenCalled();
  });
  it('tells a buyer who already paid to go to the confirmation', async () => {
    const order: OrderRecord = { id: '33333333-3333-4333-8333-333333333333', item_id: itemId, receipt_token_hash: hash, payment_status: 'paid', total_amount: 1680, razorpay_order_id: 'order_RZP1', razorpay_payment_id: 'pay_1' };
    expect(await startPaymentFlow(fakeDb(checkout({ order, item: { status: 'sold', price_rupees: 1600, checkout_reservation_token: null } })).db, env, { itemId, tokenHash: hash })).toEqual({ kind: 'paid', orderId: order.id });
  });
  it('refuses when the hold expired, the piece was lost, or details are missing', async () => {
    const expired = checkout(); expired.session!.expires_at = new Date(Date.now() - 1000).toISOString();
    await expect(startPaymentFlow(fakeDb(expired).db, env, { itemId, tokenHash: hash })).rejects.toThrow('CHECKOUT_EXPIRED');
    await expect(startPaymentFlow(fakeDb(checkout({ item: { status: 'available', price_rupees: 1600, checkout_reservation_token: 'someone-else' } })).db, env, { itemId, tokenHash: hash })).rejects.toThrow('ITEM_UNAVAILABLE');
    await expect(startPaymentFlow(fakeDb(checkout({ item: { status: 'sold', price_rupees: 1600, checkout_reservation_token: null } })).db, env, { itemId, tokenHash: hash })).rejects.toThrow('ITEM_UNAVAILABLE');
    const noDetails = checkout(); noDetails.session!.buyer_details = null;
    await expect(startPaymentFlow(fakeDb(noDetails).db, env, { itemId, tokenHash: hash })).rejects.toThrow('DETAILS_MISSING');
    const wrongQuote = checkout(); wrongQuote.session!.shipping_quote = { ...quote, pincode: '110001' };
    await expect(startPaymentFlow(fakeDb(wrongQuote).db, env, { itemId, tokenHash: hash })).rejects.toThrow('DETAILS_MISSING');
  });
});

const pendingOrder = (over: Partial<OrderRecord> = {}): OrderRecord => ({ id: '33333333-3333-4333-8333-333333333333', item_id: itemId, receipt_token_hash: hash, payment_status: 'pending', total_amount: 1680, razorpay_order_id: 'order_RZP1', razorpay_payment_id: null, ...over });
const verifyInput = async () => ({ orderId: pendingOrder().id, tokenHash: hash, razorpayOrderId: 'order_RZP1', paymentId: 'pay_1', signature: await hmac('secret_value', 'order_RZP1|pay_1') });

describe('Verifying a payment', () => {
  it('marks the order paid only after the signature, Razorpay and the amount all agree', async () => {
    const { db, state } = fakeDb(checkout(), { findOrder: async () => pendingOrder() });
    expect(await verifyPaymentFlow(db, env, await verifyInput(), razorpayFetch())).toEqual({ status: 'paid', orderId: pendingOrder().id });
    expect(state.claimed).toEqual([pendingOrder().id]);
  });
  it('rejects a forged signature, another buyer’s browser, a wrong amount and an unfinished payment', async () => {
    const { db } = fakeDb(checkout(), { findOrder: async () => pendingOrder() });
    await expect(verifyPaymentFlow(db, env, { ...(await verifyInput()), signature: 'f'.repeat(64) }, razorpayFetch())).rejects.toThrow('could not be verified');
    await expect(verifyPaymentFlow(db, env, { ...(await verifyInput()), tokenHash: 'b'.repeat(64) }, razorpayFetch())).rejects.toThrow('could not be verified');
    await expect(verifyPaymentFlow(db, env, await verifyInput(), razorpayFetch({ amount: 100 }))).rejects.toThrow('could not be verified');
    await expect(verifyPaymentFlow(db, env, await verifyInput(), razorpayFetch({ status: 'failed' }))).rejects.toThrow('not completed');
  });
  it('refunds in full if the piece was sold to someone else while this buyer paid', async () => {
    let status = 'pending';
    const { db, state } = fakeDb(checkout(), { findOrder: async () => pendingOrder({ payment_status: status }), claim: async () => { status = 'refund_pending'; return false; } });
    expect(await verifyPaymentFlow(db, env, await verifyInput(), razorpayFetch())).toEqual({ status: 'refunded', orderId: pendingOrder().id });
    expect(state.refunded).toEqual([pendingOrder().id]);
  });
});

describe('Razorpay webhook', () => {
  const body = JSON.stringify({ event: 'payment.captured', payload: { payment: { entity: { id: 'pay_1', order_id: 'order_RZP1', amount: 168000, status: 'captured' } } } });
  it('rejects a bad signature without touching any order', async () => {
    const { db, state } = fakeDb(checkout());
    expect(await webhookFlow(db, env, body, 'f'.repeat(64))).toEqual({ status: 400, body: 'Invalid signature' }); expect(state.claimed).toHaveLength(0);
  });
  it('marks the order paid when the browser never reported back', async () => {
    const { db, state } = fakeDb(checkout(), { findOrderByRazorpayOrder: async () => pendingOrder() });
    expect(await webhookFlow(db, env, body, await hmac('hook_secret', body))).toEqual({ status: 200, body: 'paid' }); expect(state.claimed).toHaveLength(1);
  });
  it('ignores unknown orders and other events, and stops retries on a wrong amount', async () => {
    const { db } = fakeDb(checkout(), { findOrderByRazorpayOrder: async () => null });
    expect((await webhookFlow(db, env, body, await hmac('hook_secret', body))).body).toBe('Unknown order');
    const other = JSON.stringify({ event: 'payment.failed', payload: {} });
    expect((await webhookFlow(db, env, other, await hmac('hook_secret', other))).body).toBe('Ignored');
    const wrong = body.replace('168000', '100'); const known = fakeDb(checkout(), { findOrderByRazorpayOrder: async () => pendingOrder() });
    expect(await webhookFlow(known.db, env, wrong, await hmac('hook_secret', wrong))).toEqual({ status: 200, body: 'Amount mismatch' }); expect(known.state.claimed).toHaveLength(0);
  });
});
