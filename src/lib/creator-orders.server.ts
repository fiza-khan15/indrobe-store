import { marketplaceClient } from './marketplace-database';
// A creator's own orders: list the paid orders for their pieces and mark one as packed.
// The database access is passed in so the ownership rules can be tested without a database.
import { orderReference } from './orders';

export type OrderRow = {
  id: string; item_id: string; created_at: string; packed_at: string | null; payment_status: string;
  buyer_name: string; buyer_phone: string; buyer_address: string; delivery_pincode: string;
  item_amount: number; shipping_fee: number; commission_amount: number; creator_payout: number;
  payout_status: string; order_status: string | null;
  booking_status: string | null; awb_code: string | null; booked_courier: string | null; tracking_url: string | null;
};
export type CreatorOrder = {
  id: string; reference: string; itemTitle: string; orderedAt: string; packedAt: string | null;
  buyerName: string; buyerPhone: string; deliveryAddress: string; deliveryPincode: string;
  itemAmount: number; commissionAmount: number; creatorPayout: number; payoutReleased: boolean;
  bookingStatus: 'booking' | 'booked' | 'failed' | null; awbCode: string | null; courier: string | null; trackingUrl: string | null;
};

export interface CreatorOrdersDb {
  /** Items that belong to this creator, with titles. */
  creatorItems(creatorId: string): Promise<{ id: string; title: string }[]>;
  /** Paid orders for the given items, newest first. */
  paidOrdersForItems(itemIds: string[]): Promise<OrderRow[]>;
  orderById(orderId: string): Promise<OrderRow | null>;
  /** Sets packed_at only if it is still empty. Returns whether a row changed. */
  setPackedIfEmpty(orderId: string, at: string): Promise<boolean>;
}

export async function listCreatorOrders(db: CreatorOrdersDb, creatorId: string): Promise<CreatorOrder[]> {
  const items = await db.creatorItems(creatorId);
  if (!items.length) return [];
  const titles = new Map(items.map(item => [item.id, item.title]));
  const rows = await db.paidOrdersForItems([...titles.keys()]);
  return rows.filter(row => row.payment_status === 'paid' && titles.has(row.item_id)).map(row => ({
    id: row.id, reference: orderReference(row.id), itemTitle: titles.get(row.item_id) ?? '', orderedAt: row.created_at, packedAt: row.packed_at,
    buyerName: row.buyer_name, buyerPhone: row.buyer_phone, deliveryAddress: row.buyer_address, deliveryPincode: row.delivery_pincode,
    itemAmount: row.item_amount, commissionAmount: row.commission_amount, creatorPayout: row.creator_payout, payoutReleased: row.payout_status === 'released',
    bookingStatus: row.booking_status === 'booked' || row.booking_status === 'failed' || row.booking_status === 'booking' ? row.booking_status : null, awbCode: row.awb_code, courier: row.booked_courier, trackingUrl: row.tracking_url,
  }));
}

export type PackedResult = 'packed' | 'already_packed' | 'not_found';

/** Only the creator who owns the piece can mark its paid order as packed. Anyone else gets "not_found". */
export async function markOrderPacked(db: CreatorOrdersDb, creatorId: string, orderId: string, now = new Date()): Promise<PackedResult> {
  const order = await db.orderById(orderId);
  if (!order || order.payment_status !== 'paid') return 'not_found';
  const items = await db.creatorItems(creatorId);
  if (!items.some(item => item.id === order.item_id)) return 'not_found';
  if (order.packed_at) return 'already_packed';
  return (await db.setPackedIfEmpty(orderId, now.toISOString())) ? 'packed' : 'already_packed';
}

const ORDER_COLUMNS = 'id,item_id,created_at,packed_at,payment_status,buyer_name,buyer_phone,buyer_address,delivery_pincode,item_amount,shipping_fee,commission_amount,creator_payout,payout_status,order_status,booking_status,awb_code,booked_courier,tracking_url';

/** The real database behind CreatorOrdersDb (server only; uses the service role after the caller's creator id is verified). */
export async function makeCreatorOrdersDb(): Promise<CreatorOrdersDb> {
  const { supabaseAdmin: verifiedClient } = await import('@/integrations/supabase/client.server');
  const supabaseAdmin = marketplaceClient(verifiedClient);
  const fail = (): never => { throw new Error('Your orders could not be loaded. Please try again.'); };
  return {
    async creatorItems(creatorId) {
      const result = await supabaseAdmin.from('items').select('id,title').eq('creator_id', creatorId);
      return result.error ? fail() : result.data;
    },
    async paidOrdersForItems(itemIds) {
      const result = await supabaseAdmin.from('orders').select(ORDER_COLUMNS).in('item_id', itemIds).eq('payment_status', 'paid').order('created_at', { ascending: false }).limit(100);
      return result.error ? fail() : result.data;
    },
    async orderById(orderId) {
      const result = await supabaseAdmin.from('orders').select(ORDER_COLUMNS).eq('id', orderId).maybeSingle();
      return result.error ? fail() : result.data;
    },
    async setPackedIfEmpty(orderId, at) {
      const result = await supabaseAdmin.from('orders').update({ packed_at: at }).eq('id', orderId).eq('payment_status', 'paid').is('packed_at', null).select('id');
      if (result.error) throw new Error('This could not be saved. Please try again.');
      return result.data.length === 1;
    },
  };
}
