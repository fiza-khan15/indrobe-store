import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useServerFn } from '@tanstack/react-start';
import { getOwnOrders, markOwnOrderPacked, type CreatorOrder } from '@/lib/orders.functions';
import { useAccountAuth } from './account-auth';

const rupees = (value: number) => `₹${value.toLocaleString('en-IN', { maximumFractionDigits: 2 })}`;
const day = (iso: string) => new Date(iso).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'Asia/Kolkata' });

function OrderCard({ order }: { order: CreatorOrder }) {
  const client = useQueryClient(); const pack = useServerFn(markOwnOrderPacked);
  const mutation = useMutation({ mutationFn: () => pack({ data: { orderId: order.id } }), onSuccess: () => client.invalidateQueries({ queryKey: ['own-orders'] }) });
  return <article className="account-order">
    <div className="account-heading"><p className="eyebrow">{order.reference} · Ordered {day(order.orderedAt)}</p><span className="status-tag">{order.packedAt ? 'Packed and ready' : 'Needs packing'}</span></div>
    <h3 className="account-order-title">{order.itemTitle}</h3>
    <div className="parcel-preview"><h3>Send this parcel to</h3>
      <p><strong>{order.buyerName}</strong> · {order.buyerPhone}<br/>{order.deliveryAddress}<br/>Pincode {order.deliveryPincode}</p>
      {order.packedAt
        ? <p className="account-copy">You marked this packed on {day(order.packedAt)}. Keep it ready: Indrobe will arrange the courier pickup.</p>
        : <><p className="account-copy">Pack the piece, then tell us it is ready. Do not hand it to a courier before we arrange the pickup.</p><button className="outline-button" disabled={mutation.isPending} onClick={() => mutation.mutate()}>{mutation.isPending ? 'Saving…' : 'Packed and ready'}</button></>}
      {mutation.isError && <p role="alert" className="notice">{mutation.error.message}</p>}
    </div>
    <div className="money-row"><span>Item price</span><span>{rupees(order.itemAmount)}</span></div>
    <div className="money-row"><span>Indrobe commission (12.5%)</span><span>− {rupees(order.commissionAmount)}</span></div>
    <div className="money-row total"><strong>Your payout</strong><strong>{rupees(order.creatorPayout)}</strong></div>
    <p className="account-copy">{order.payoutReleased ? 'Your payout has been sent.' : 'You are paid after the buyer receives the parcel.'}</p>
  </article>;
}

export function OwnOrders() {
  const { user } = useAccountAuth(); const fetchOrders = useServerFn(getOwnOrders);
  const query = useQuery({ queryKey: ['own-orders', user?.id], queryFn: () => fetchOrders(), enabled: !!user, retry: false, refetchInterval: 30_000 });
  return <section className="panel"><div className="account-heading"><h2>Orders &amp; parcels</h2></div>
    {query.isPending ? <p role="status">Loading your orders…</p>
      : query.isError ? <><p role="alert">{query.error.message}</p><button className="outline-button" onClick={() => void query.refetch()}>Try again</button></>
      : query.data.length === 0 ? <p className="account-copy">No orders yet. When someone buys one of your pieces, it will appear here with the delivery address.</p>
      : query.data.map(order => <OrderCard key={order.id} order={order}/>)}
  </section>;
}
