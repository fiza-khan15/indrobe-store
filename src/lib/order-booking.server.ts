import { marketplaceClient } from './marketplace-database';
// Creator taps "Packed and ready" -> book the courier. The database is passed in so the rules can be tested.
import { orderReference } from './orders';
import { bookShipment, BookingFailure, type BookingBuyer, type BookingOrder, type BookingPickup, type BookingProgress, type BookingResult } from './shiprocket-booking.server';

export type BookingRow = {
  id: string; item_id: string; payment_status: string; packed_at: string | null; item_amount: number; receipt_token_hash: string;
  booking_status: string | null; shiprocket_order_id: string | null; shiprocket_shipment_id: string | null; awb_code: string | null; booked_courier: string | null; tracking_url: string | null;
};
export interface OrderBookingDb {
  order(orderId: string): Promise<BookingRow | null>;
  /** Item title, weight and the creator who owns it. */
  item(itemId: string): Promise<{ title: string; weightKg: number; creatorId: string } | null>;
  buyer(itemId: string, tokenHash: string): Promise<BookingBuyer | null>;
  pickup(creatorId: string): Promise<BookingPickup | null>;
  /** Moves booking_status from empty/failed to "booking". Returns false if someone else is already booking. */
  claim(orderId: string): Promise<boolean>;
  saveProgress(orderId: string, progress: BookingProgress): Promise<void>;
  finish(orderId: string, result: { status: 'booked'; booking: BookingResult } | { status: 'failed'; reason: string }, at: string): Promise<void>;
}
export type BookingOutcome = 'booked' | 'already_booked' | 'busy' | 'failed' | 'waiting' | 'not_found';
export type BookingRun = (order: BookingOrder, buyer: BookingBuyer, pickup: BookingPickup, save: (progress: BookingProgress) => Promise<void>) => Promise<BookingResult>;

export async function bookOrderForCreator(db: OrderBookingDb, creatorId: string, orderId: string, run: BookingRun = bookShipment, now = new Date()): Promise<BookingOutcome> {
  const row = await db.order(orderId);
  if (!row || row.payment_status !== 'paid') return 'not_found';
  const item = await db.item(row.item_id);
  if (!item || item.creatorId !== creatorId) return 'not_found';
  if (!row.packed_at) return 'not_found';
  if (row.booking_status === 'booked') return 'already_booked';
  if (!(await db.claim(orderId))) return 'busy';
  try {
    const buyer = await db.buyer(row.item_id, row.receipt_token_hash); const pickup = await db.pickup(creatorId);
    if (!buyer) throw new BookingFailure('buyer_details_missing');
    if (!pickup) throw new BookingFailure('pickup_details_missing');
    const booking = await run({
      id: row.id, reference: orderReference(row.id), itemTitle: item.title, itemAmount: Number(row.item_amount), weightKg: item.weightKg, creatorId,
      shiprocketOrderId: row.shiprocket_order_id, shiprocketShipmentId: row.shiprocket_shipment_id, awbCode: row.awb_code, bookedCourier: row.booked_courier,
    }, buyer, pickup, progress => db.saveProgress(orderId, progress));
    await db.finish(orderId, { status: 'booked', booking }, now.toISOString());
    return 'booked';
  } catch (error) {
    const reason = error instanceof BookingFailure ? error.reason : 'unexpected_error';
    console.error('Shipment booking failed', reason);
    await db.finish(orderId, { status: 'failed', reason }, now.toISOString());
    // An empty Shiprocket wallet is the owner's to fix, not something the creator can retry away.
    return reason === 'wallet_balance_low' ? 'waiting' : 'failed';
  }
}

const COLUMNS = 'id,item_id,payment_status,packed_at,item_amount,receipt_token_hash,booking_status,shiprocket_order_id,shiprocket_shipment_id,awb_code,booked_courier,tracking_url';

export async function makeOrderBookingDb(): Promise<OrderBookingDb> {
  const { supabaseAdmin: verifiedClient } = await import('@/integrations/supabase/client.server');
  const supabaseAdmin = marketplaceClient(verifiedClient);
  const { deliverySchema } = await import('./checkout');
  const fail = (): never => { throw new Error('This could not be saved. Please try again.'); };
  return {
    async order(orderId) { const r = await supabaseAdmin.from('orders').select(COLUMNS).eq('id', orderId).maybeSingle(); return r.error ? fail() : r.data; },
    async item(itemId) {
      const r = await supabaseAdmin.from('items').select('title,weight_kg,creator_id').eq('id', itemId).maybeSingle();
      if (r.error) return fail();
      return r.data ? { title: r.data.title, weightKg: Number(r.data.weight_kg), creatorId: r.data.creator_id } : null;
    },
    async buyer(itemId, tokenHash) {
      const r = await supabaseAdmin.from('checkout_sessions').select('buyer_details').eq('item_id', itemId).eq('token_hash', tokenHash).maybeSingle();
      const parsed = deliverySchema.safeParse(r.data?.buyer_details);
      return parsed.success ? parsed.data : null;
    },
    async pickup(creatorId) {
      const r = await supabaseAdmin.from('profiles').select('creator_details').eq('creator_id', creatorId).maybeSingle();
      const c = r.data?.creator_details as Record<string, unknown> | null | undefined;
      const creator = await supabaseAdmin.from('creators').select('pickup_pincode').eq('id', creatorId).maybeSingle();
      const text = (key: string) => typeof c?.[key] === 'string' ? (c[key] as string).trim() : '';
      const pincode = creator.data?.pickup_pincode ?? '';
      const result = { name: text('Full name'), email: text('Email'), phone: text('Mobile number'), address: text('Complete address'), city: text('City'), state: text('State'), pincode };
      return Object.values(result).every(Boolean) ? result : null;
    },
    async claim(orderId) {
      const r = await supabaseAdmin.from('orders').update({ booking_status: 'booking', booking_error: null }).eq('id', orderId).or('booking_status.is.null,booking_status.eq.failed').select('id');
      if (r.error) return fail();
      return r.data.length === 1;
    },
    async saveProgress(orderId, p) {
      const patch = { ...(p.shiprocketOrderId ? { shiprocket_order_id: p.shiprocketOrderId } : {}), ...(p.shiprocketShipmentId ? { shiprocket_shipment_id: p.shiprocketShipmentId } : {}), ...(p.awbCode ? { awb_code: p.awbCode } : {}), ...(p.bookedCourier !== undefined ? { booked_courier: p.bookedCourier } : {}) };
      await supabaseAdmin.from('orders').update(patch).eq('id', orderId);
    },
    async finish(orderId, result, at) {
      const patch = result.status === 'booked'
        ? { booking_status: 'booked', booking_error: null, awb_code: result.booking.awbCode, booked_courier: result.booking.courier, tracking_url: result.booking.trackingUrl, shiprocket_order_id: result.booking.shiprocketOrderId, shiprocket_shipment_id: result.booking.shiprocketShipmentId, booked_at: at }
        : { booking_status: 'failed', booking_error: result.reason.slice(0, 300) };
      const r = await supabaseAdmin.from('orders').update(patch).eq('id', orderId);
      if (r.error) console.error('Could not save booking result', orderId);
    },
  };
}

/** Owner retry: same rules as the creator's tap (paid and packed only), run for whichever creator owns the piece. */
export async function bookOrderAsAdmin(db: OrderBookingDb, orderId: string, run: BookingRun = bookShipment, now = new Date()): Promise<BookingOutcome> {
  const row = await db.order(orderId);
  const item = row ? await db.item(row.item_id) : null;
  if (!row || !item) return 'not_found';
  return bookOrderForCreator(db, item.creatorId, orderId, run, now);
}
