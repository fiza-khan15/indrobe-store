// Server-only payment rules. They reach the database and Razorpay only through the small
// interfaces below, so every rule here can be tested without either of them.
import { deliverySchema, type DeliveryDetails, type ShippingQuote } from './checkout';
import { orderAddress, orderAmounts, quoteIsUsable, rupeesToPaise } from './orders';
import { captureRazorpayPayment, createRazorpayOrder, fetchRazorpayPayment, refundRazorpayPayment, verifyCheckoutSignature, verifyWebhookSignature, type FetchLike } from './razorpay.server';

export type PaymentEnv = { keyId: string; keySecret: string; webhookSecret?: string };
export type OrderRecord = { id: string; item_id: string; receipt_token_hash: string; payment_status: string; total_amount: number; razorpay_order_id: string | null; razorpay_payment_id: string | null };
export type CheckoutRecord = {
  session: { expires_at: string; reservation_token: string; buyer_details: unknown; shipping_quote: unknown } | null;
  item: { status: string; price_rupees: number; checkout_reservation_token: string | null } | null;
  order: OrderRecord | null;
};
export type NewOrder = {
  item_id: string; reservation_token: string; buyer_name: string; buyer_phone: string; buyer_address: string; delivery_pincode: string;
  item_amount: number; shipping_fee: number; shipping_courier: string | null; estimated_delivery: string | null; shipping_source: string;
  total_amount: number; commission_amount: number; creator_payout: number; receipt_token_hash: string;
};
export type PaymentDb = {
  getCheckout(itemId: string, tokenHash: string): Promise<CheckoutRecord>;
  /** Returns null if an order already exists for this checkout (another tap got there first). */
  insertOrder(row: NewOrder): Promise<OrderRecord | null>;
  /** Stores the Razorpay order id if none is stored yet, and returns the id that is stored (another tap may have won). */
  setRazorpayOrderId(orderId: string, razorpayOrderId: string): Promise<string>;
  findOrder(orderId: string): Promise<OrderRecord | null>;
  findOrderByRazorpayOrder(razorpayOrderId: string): Promise<OrderRecord | null>;
  /** claim_paid_order: marks the order paid and the item sold, or moves the order to refund_pending. */
  claim(orderId: string, paymentId: string): Promise<boolean>;
  markRefunded(orderId: string, refundId: string): Promise<void>;
};

export type StartPaymentResult =
  | { kind: 'paid'; orderId: string }
  | { kind: 'pay'; orderId: string; razorpayOrderId: string; amountPaise: number; keyId: string; prefill: { name: string; email: string; contact: string } };

/** Buyer taps pay: check the hold and saved details, create the order at the exact total, then a Razorpay order for it. */
export async function startPaymentFlow(db: PaymentDb, env: PaymentEnv, input: { itemId: string; tokenHash: string; now?: number }, fetchImpl?: FetchLike): Promise<StartPaymentResult> {
  const now = input.now ?? Date.now();
  const { session, item, order: existing } = await db.getCheckout(input.itemId, input.tokenHash);
  if (existing?.payment_status === 'paid') return { kind: 'paid', orderId: existing.id };
  if (existing && existing.payment_status !== 'pending') throw new Error('CHECKOUT_EXPIRED');
  if (!session || Date.parse(session.expires_at) <= now) throw new Error('CHECKOUT_EXPIRED');
  if (!item || item.status !== 'available' || item.checkout_reservation_token !== session.reservation_token) throw new Error('ITEM_UNAVAILABLE');
  const parsed = deliverySchema.safeParse(session.buyer_details);
  if (!parsed.success) throw new Error('DETAILS_MISSING');
  const details: DeliveryDetails = parsed.data;
  const quote = session.shipping_quote as ShippingQuote | null;
  if (!quoteIsUsable(quote, details.pincode)) throw new Error('DETAILS_MISSING');

  let order = existing;
  if (!order) {
    const amounts = orderAmounts(item.price_rupees, quote.fee);
    order = await db.insertOrder({
      item_id: input.itemId, reservation_token: session.reservation_token, buyer_name: details.name, buyer_phone: details.phone,
      buyer_address: orderAddress(details), delivery_pincode: details.pincode, item_amount: amounts.itemAmount, shipping_fee: amounts.shippingFee,
      shipping_courier: quote.courier, estimated_delivery: quote.estimatedDelivery, shipping_source: quote.source, total_amount: amounts.totalAmount,
      commission_amount: amounts.commissionAmount, creator_payout: amounts.creatorPayout, receipt_token_hash: input.tokenHash,
    });
    if (!order) ({ order } = await db.getCheckout(input.itemId, input.tokenHash));
    if (!order) throw new Error('CHECKOUT_EXPIRED');
    if (order.payment_status === 'paid') return { kind: 'paid', orderId: order.id };
  }
  const amountPaise = rupeesToPaise(order.total_amount);
  let razorpayOrderId = order.razorpay_order_id;
  if (!razorpayOrderId) {
    const created = await createRazorpayOrder({ keyId: env.keyId, keySecret: env.keySecret, amountPaise, receipt: order.id, orderId: order.id, fetchImpl });
    razorpayOrderId = await db.setRazorpayOrderId(order.id, created.id);
  }
  return { kind: 'pay', orderId: order.id, razorpayOrderId, amountPaise, keyId: env.keyId, prefill: { name: details.name, email: details.email, contact: details.phone } };
}

/** A captured payment: mark the order paid, or, if the piece was lost in the meantime, give the money back. */
async function settleCapturedPayment(db: PaymentDb, env: PaymentEnv, order: OrderRecord, paymentId: string, paidPaise: number, fetchImpl?: FetchLike): Promise<'paid' | 'refunded'> {
  if (paidPaise !== rupeesToPaise(order.total_amount)) throw new Error('Amount mismatch');
  if (await db.claim(order.id, paymentId)) return 'paid';
  const fresh = await db.findOrder(order.id);
  if (fresh?.payment_status === 'refunded') return 'refunded';
  if (fresh?.payment_status === 'refund_pending') {
    const refundId = await refundRazorpayPayment({ keyId: env.keyId, keySecret: env.keySecret, paymentId, amountPaise: paidPaise, orderId: order.id, fetchImpl });
    await db.markRefunded(order.id, refundId);
    return 'refunded';
  }
  throw new Error('PAYMENT_NOT_CONFIRMED');
}

/** Browser reports a finished payment: never trust it until Razorpay itself confirms it. */
export async function verifyPaymentFlow(db: PaymentDb, env: PaymentEnv, input: { orderId: string; tokenHash: string; razorpayOrderId: string; paymentId: string; signature: string }, fetchImpl?: FetchLike): Promise<{ status: 'paid' | 'refunded'; orderId: string }> {
  const order = await db.findOrder(input.orderId);
  if (!order || order.receipt_token_hash !== input.tokenHash || !order.razorpay_order_id || order.razorpay_order_id !== input.razorpayOrderId) throw new Error('The payment could not be verified.');
  if (!(await verifyCheckoutSignature({ orderId: input.razorpayOrderId, paymentId: input.paymentId, signature: input.signature, secret: env.keySecret }))) throw new Error('The payment could not be verified.');
  const expectedPaise = rupeesToPaise(order.total_amount);
  const credentials = { keyId: env.keyId, keySecret: env.keySecret, fetchImpl };
  let payment = await fetchRazorpayPayment({ ...credentials, paymentId: input.paymentId });
  if (payment.order_id !== input.razorpayOrderId || payment.amount !== expectedPaise || payment.currency !== 'INR') throw new Error('The payment could not be verified.');
  if (payment.status === 'authorized') payment = await captureRazorpayPayment({ ...credentials, paymentId: input.paymentId, amountPaise: expectedPaise });
  if (payment.status !== 'captured') throw new Error('The payment was not completed.');
  return { status: await settleCapturedPayment(db, env, order, input.paymentId, payment.amount, fetchImpl), orderId: order.id };
}

type WebhookPayload = { event?: string; payload?: { payment?: { entity?: { id?: string; order_id?: string; amount?: number; status?: string } } } };

/** Razorpay tells us directly. This catches payments whose browser never reported back. */
export async function webhookFlow(db: PaymentDb, env: PaymentEnv, rawBody: string, signature: string, fetchImpl?: FetchLike): Promise<{ status: number; body: string }> {
  if (!env.webhookSecret) return { status: 500, body: 'Webhook is not configured' };
  if (!(await verifyWebhookSignature({ rawBody, signature, secret: env.webhookSecret }))) return { status: 400, body: 'Invalid signature' };
  let parsed: WebhookPayload;
  try { parsed = JSON.parse(rawBody) as WebhookPayload; } catch { return { status: 400, body: 'Invalid body' }; }
  const entity = parsed.payload?.payment?.entity;
  if (!parsed.event || !['payment.captured', 'order.paid'].includes(parsed.event) || !entity?.id || !entity.order_id) return { status: 200, body: 'Ignored' };
  const order = await db.findOrderByRazorpayOrder(entity.order_id);
  if (!order) return { status: 200, body: 'Unknown order' };
  if (entity.status !== 'captured' || typeof entity.amount !== 'number') return { status: 200, body: 'Not captured yet' };
  try {
    return { status: 200, body: await settleCapturedPayment(db, env, order, entity.id, entity.amount, fetchImpl) };
  } catch (cause) {
    // A wrong amount will never become right, so stop Razorpay retrying. Anything else may be temporary: ask for a retry.
    if (cause instanceof Error && cause.message === 'Amount mismatch') { console.error('[Payments] webhook amount mismatch for order', order.id); return { status: 200, body: 'Amount mismatch' }; }
    throw cause;
  }
}

export function paymentEnv(): PaymentEnv {
  const keyId = process.env['RAZORPAY_KEY_ID']; const keySecret = process.env['RAZORPAY_KEY_SECRET'];
  if (!keyId || !keySecret) throw new Error('PAYMENTS_NOT_CONFIGURED');
  const webhookSecret = process.env['RAZORPAY_WEBHOOK_SECRET'];
  return { keyId, keySecret, ...(webhookSecret ? { webhookSecret } : {}) };
}

/** The real database, reached with the service role. Only server code may import this. */
export async function makePaymentDb(): Promise<PaymentDb> {
  const { supabaseAdmin } = await import('@/integrations/supabase/client.server');
  const orderColumns = 'id,item_id,receipt_token_hash,payment_status,total_amount,razorpay_order_id,razorpay_payment_id';
  const fail = (message: string): never => { console.error('[Payments] database error', message); throw new Error('Something went wrong. Please try again.'); };
  return {
    async getCheckout(itemId, tokenHash) {
      const [session, item, order] = await Promise.all([
        supabaseAdmin.from('checkout_sessions').select('expires_at,reservation_token,buyer_details,shipping_quote').eq('token_hash', tokenHash).eq('item_id', itemId).maybeSingle(),
        supabaseAdmin.from('items').select('status,price_rupees,checkout_reservation_token').eq('id', itemId).maybeSingle(),
        supabaseAdmin.from('orders').select(orderColumns).eq('receipt_token_hash', tokenHash).maybeSingle(),
      ]);
      if (session.error) fail(session.error.message); if (item.error) fail(item.error.message); if (order.error) fail(order.error.message);
      return { session: session.data, item: item.data, order: order.data };
    },
    async insertOrder(row) {
      const result = await supabaseAdmin.from('orders').insert(row).select(orderColumns).single();
      if (result.error?.code === '23505') return null;
      if (result.error) fail(result.error.message);
      return result.data;
    },
    async setRazorpayOrderId(orderId, razorpayOrderId) {
      const result = await supabaseAdmin.from('orders').update({ razorpay_order_id: razorpayOrderId }).eq('id', orderId).is('razorpay_order_id', null);
      if (result.error) fail(result.error.message);
      const stored = await supabaseAdmin.from('orders').select('razorpay_order_id').eq('id', orderId).single();
      if (stored.error || !stored.data.razorpay_order_id) return fail(stored.error?.message ?? 'missing razorpay order id');
      return stored.data.razorpay_order_id;
    },
    async findOrder(orderId) {
      const result = await supabaseAdmin.from('orders').select(orderColumns).eq('id', orderId).maybeSingle();
      if (result.error) fail(result.error.message);
      return result.data;
    },
    async findOrderByRazorpayOrder(razorpayOrderId) {
      const result = await supabaseAdmin.from('orders').select(orderColumns).eq('razorpay_order_id', razorpayOrderId).maybeSingle();
      if (result.error) fail(result.error.message);
      return result.data;
    },
    async claim(orderId, paymentId) {
      const result = await supabaseAdmin.rpc('claim_paid_order', { p_order_id: orderId, p_payment_id: paymentId });
      if (result.error) fail(result.error.message);
      // Only the first confirmation gets here with true, so each order is announced once.
      if (result.data === true) { const { sendOrderEmailsFor } = await import('./order-emails.server'); await sendOrderEmailsFor(orderId); }
      return result.data === true;
    },
    async markRefunded(orderId, refundId) {
      const result = await supabaseAdmin.rpc('set_order_refunded', { p_order_id: orderId, p_refund_id: refundId });
      if (result.error) fail(result.error.message);
    },
  };
}
