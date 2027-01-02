import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useServerFn } from '@tanstack/react-start';
import { getOwnOrders, markOwnOrderPacked, type CreatorOrder } from '@/lib/orders.functions';
import { useAccountAuth } from './account-auth';

const rupees = (value: number) => `₹${value.toLocaleString('en-IN', { maximumFractionDigits: 2 })}`;
const day = (iso: string) => new Date(iso).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'Asia/Kolkata' });

function OrderCard({ order }: { order: CreatorOrder }) {
  const client = useQueryClient(); const pack = useServerFn(markOwnOrderPacked); const [note, setNote] = useState('');
  const mutation = useMutation({ mutationFn: () => pack({ data: { orderId: order.id } }), onSuccess: result => { setNote(result.booking === 'failed' ? 'We could not book the courier. Please try again in a moment.' : result.booking === 'waiting' ? 'Your parcel is packed. We are arranging the courier and will book the pickup shortly. You do not need to do anything.' : result.booking === 'busy' ? 'Booking is already in progress.' : ''); return client.invalidateQueries({ queryKey: ['own-orders'] }); } });
  return <article className="account-order">
    <div className="account-heading"><p className="eyebrow">{order.reference} · Ordered {day(order.orderedAt)}</p><span className="status-tag">{!order.packedAt ? 'Needs packing' : order.bookingStatus === 'booked' ? 'Courier booked' : 'Packed, courier not booked'}</span></div>
    <h3 className="account-order-title">{order.itemTitle}</h3>
    <div className="parcel-preview"><h3>Send this parcel to</h3>
      <p><strong>{order.buyerName}</strong> · {order.buyerPhone}<br/>{order.deliveryAddress}<br/>Pincode {order.deliveryPincode}</p>
      {!order.packedAt
        ? <><p className="account-copy">Pack the piece, then tap the button. We book the courier and the pickup for you. Do not hand it to a courier yourself.</p><button className="outline-button" disabled={mutation.isPending} onClick={() => mutation.mutate()}>{mutation.isPending ? 'Booking the courier…' : 'Packed and ready'}</button></>
        : order.bookingStatus === 'booked'
          ? <p className="account-copy">Courier booked{order.courier ? `: ${order.courier}` : ''}. Tracking number {order.awbCode}. The courier will collect the parcel from your pickup address. Keep it packed and ready. {order.trackingUrl && <a className="text-link" href={order.trackingUrl} target="_blank" rel="noreferrer">Track parcel</a>}</p>
          : order.bookingStatus === 'booking'
            ? <p className="account-copy">Booking your courier now. This takes a few seconds.</p>
            : <><p className="account-copy">{order.bookingStatus === 'failed' ? 'The courier is not booked yet. Tap the button to try again. If it still does not work, we will book it for you.' : 'Your parcel is packed. The courier has not been booked yet.'}</p><button className="outline-button" disabled={mutation.isPending} onClick={() => mutation.mutate()}>{mutation.isPending ? 'Booking the courier…' : 'Book courier pickup'}</button></>}
      {note && <p role="alert" className="notice">{note}</p>}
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
