// Owner-only order tools. Every function here must only be reached after the caller is confirmed as an admin.
import { marketplaceClient } from './marketplace-database';
import { orderReference } from './orders';

export type AdminOrderRow = {
  id: string; item_id: string; created_at: string; packed_at: string | null; payment_status: string; order_status: string | null; payout_status: string;
  buyer_name: string; buyer_phone: string; buyer_address: string; delivery_pincode: string;
  item_amount: number; shipping_fee: number; total_amount: number; commission_amount: number; creator_payout: number;
  booking_status: string | null; booking_error: string | null; awb_code: string | null; booked_courier: string | null; tracking_url: string | null;
};
export type PayoutDetails = { method: string; upiId: string | null; accountHolder: string | null; bankName: string | null; accountNumber: string | null; ifsc: string | null };
export interface AdminOrdersDb {
  paidOrders(): Promise<AdminOrderRow[]>;
  items(ids: string[]): Promise<{ id: string; title: string; creatorId: string }[]>;
  handles(creatorIds: string[]): Promise<{ id: string; handle: string }[]>;
  payouts(creatorIds: string[]): Promise<({ creatorId: string } & PayoutDetails)[]>;
  setDelivered(orderId: string): Promise<boolean>;
  markPayoutSent(orderId: string): Promise<boolean>;
}

import { stageLabels, type Stage } from './admin-stages';
export { stageLabels, type Stage };
export function orderStage(row: Pick<AdminOrderRow, 'payment_status' | 'order_status' | 'payout_status' | 'packed_at' | 'booking_status'>): Stage {
  if (row.payment_status === 'refunded' || row.payment_status === 'refund_pending') return 'refunded';
  if (row.payout_status === 'released' || row.order_status === 'payout_released') return 'payout_sent';
  if (row.order_status === 'delivered') return 'delivered';
  if (!row.packed_at) return 'needs_packing';
  return row.booking_status === 'booked' ? 'courier_booked' : 'packed';
}

export async function listAdminOrders(db: AdminOrdersDb) {
  const rows = await db.paidOrders();
  const items = await db.items([...new Set(rows.map(r => r.item_id))]);
  const creatorIds = [...new Set(items.map(i => i.creatorId))];
  const handles = await db.handles(creatorIds);
  const due = new Set(rows.filter(r => orderStage(r) === 'delivered').map(r => r.item_id));
  const dueCreators = [...new Set(items.filter(i => due.has(i.id)).map(i => i.creatorId))];
  const payouts = dueCreators.length ? await db.payouts(dueCreators) : [];
  return rows.map(row => {
    const item = items.find(i => i.id === row.item_id);
    const stage = orderStage(row);
    const payout = stage === 'delivered' && item ? payouts.find(p => p.creatorId === item.creatorId) ?? null : null;
    return {
      id: row.id, reference: orderReference(row.id), itemTitle: item?.title ?? 'Unknown piece', creatorHandle: handles.find(h => h.id === item?.creatorId)?.handle ?? '',
      buyerName: row.buyer_name, buyerPhone: row.buyer_phone, address: `${row.buyer_address} - ${row.delivery_pincode}`, orderedAt: row.created_at, packedAt: row.packed_at,
      itemAmount: Number(row.item_amount), shippingFee: Number(row.shipping_fee), totalAmount: Number(row.total_amount), commissionAmount: Number(row.commission_amount), creatorPayout: Number(row.creator_payout),
      stage, bookingStatus: row.booking_status, bookingError: row.booking_error, awbCode: row.awb_code, courier: row.booked_courier, trackingUrl: row.tracking_url,
      payoutDetails: payout ? { method: payout.method, upiId: payout.upiId, accountHolder: payout.accountHolder, bankName: payout.bankName, accountNumber: payout.accountNumber, ifsc: payout.ifsc } : null,
    };
  });
}
export type AdminOrder = Awaited<ReturnType<typeof listAdminOrders>>[number];

export type AdminChange = 'done' | 'not_allowed';
export async function markDelivered(db: AdminOrdersDb, orderId: string): Promise<AdminChange> { return (await db.setDelivered(orderId)) ? 'done' : 'not_allowed'; }
export async function markPayoutSent(db: AdminOrdersDb, orderId: string): Promise<AdminChange> { return (await db.markPayoutSent(orderId)) ? 'done' : 'not_allowed'; }

export async function makeAdminOrdersDb(): Promise<AdminOrdersDb> {
  const { supabaseAdmin } = await import('@/integrations/supabase/client.server');
  const fail = (): never => { throw new Error('This could not be loaded. Please try again.'); };
  return {
    async paidOrders() {
      const r = await marketplaceClient(supabaseAdmin).from('orders').select('id,item_id,created_at,packed_at,payment_status,order_status,payout_status,buyer_name,buyer_phone,buyer_address,delivery_pincode,item_amount,shipping_fee,total_amount,commission_amount,creator_payout,booking_status,booking_error,awb_code,booked_courier,tracking_url')
        .in('payment_status', ['paid', 'refund_pending', 'refunded']).order('created_at', { ascending: false }).limit(200);
      return r.error ? fail() : r.data;
    },
    async items(ids) {
      if (!ids.length) return [];
      const r = await supabaseAdmin.from('items').select('id,title,creator_id').in('id', ids);
      return r.error ? fail() : r.data.map(i => ({ id: i.id, title: i.title, creatorId: i.creator_id }));
    },
    async handles(ids) {
      if (!ids.length) return [];
      const r = await supabaseAdmin.from('creators').select('id,handle').in('id', ids);
      return r.error ? fail() : r.data.map(c => ({ id: c.id, handle: c.handle }));
    },
    async payouts(ids) {
      const r = await supabaseAdmin.from('creator_payouts').select('creator_id,method,upi_id,account_holder,bank_name,account_number,ifsc').in('creator_id', ids);
      if (r.error) return fail();
      const { tryRevealAccountNumber } = await import('./payout-crypto.server');
      return Promise.all(r.data.map(async p => ({ creatorId: p.creator_id, method: p.method, upiId: p.upi_id, accountHolder: p.account_holder, bankName: p.bank_name, accountNumber: p.account_number ? (await tryRevealAccountNumber(p.account_number)) ?? '(cannot be read: check PAYOUT_ENCRYPTION_KEY)' : null, ifsc: p.ifsc })));
    },
    async setDelivered(orderId) {
      const r = await supabaseAdmin.from('orders').update({ order_status: 'delivered' }).eq('id', orderId).eq('payment_status', 'paid').in('order_status', ['paid', 'shipped']).not('packed_at', 'is', null).select('id');
      return r.error ? fail() : r.data.length === 1;
    },
    async markPayoutSent(orderId) {
      const r = await supabaseAdmin.from('orders').update({ payout_status: 'released', order_status: 'payout_released' }).eq('id', orderId).eq('payment_status', 'paid').eq('order_status', 'delivered').eq('payout_status', 'pending').select('id');
      return r.error ? fail() : r.data.length === 1;
    },
  };
}
