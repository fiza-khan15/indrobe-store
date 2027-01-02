import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useServerFn } from '@tanstack/react-start';
import { Link } from '@tanstack/react-router';
import { adminMarkDelivered, adminMarkPayoutSent, adminRetryCourier, getAdminOrders, getAdminStatus, type AdminOrder } from '@/lib/admin-orders.functions';
import { stageLabels } from '@/lib/admin-stages';
import { SignInPage, useAccountAuth } from './account-auth';
import { PageTitle } from './indrobe';

const rupees = (n: number) => `₹${n.toLocaleString('en-IN', { maximumFractionDigits: 2 })}`;
const day = (iso: string) => new Date(iso).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'Asia/Kolkata' });

function Row({ order }: { order: AdminOrder }) {
  const client = useQueryClient();
  const retry = useServerFn(adminRetryCourier); const delivered = useServerFn(adminMarkDelivered); const paid = useServerFn(adminMarkPayoutSent);
  const [note, setNote] = useState('');
  const refresh = () => client.invalidateQueries({ queryKey: ['admin-orders'] });
  const book = useMutation({ mutationFn: () => retry({ data: { orderId: order.id } }), onSuccess: r => { setNote(r.booking === 'booked' || r.booking === 'already_booked' ? '' : r.booking === 'waiting' ? 'The Shiprocket wallet is empty. Add money, then try again.' : r.booking === 'busy' ? 'Booking is already in progress.' : 'Booking failed. See the reason below.'); return refresh(); } });
  const deliver = useMutation({ mutationFn: () => delivered({ data: { orderId: order.id } }), onSuccess: refresh });
  const payout = useMutation({ mutationFn: () => paid({ data: { orderId: order.id } }), onSuccess: refresh });
  const error = book.error ?? deliver.error ?? payout.error;
  const p = order.payoutDetails;
  return <article className="account-order">
    <div className="account-heading"><p className="eyebrow">{order.reference} · Ordered {day(order.orderedAt)}</p><span className="status-tag">{stageLabels[order.stage]}</span></div>
    <h3 className="account-order-title">{order.itemTitle}{order.creatorHandle && <small> · @{order.creatorHandle}</small>}</h3>
    <p className="account-copy"><strong>{order.buyerName}</strong> · {order.buyerPhone}<br/>{order.address}</p>
    <div className="money-row"><span>Buyer paid (piece + shipping)</span><span>{rupees(order.totalAmount)}</span></div>
    <div className="money-row"><span>Indrobe commission</span><span>{rupees(order.commissionAmount)}</span></div>
    <div className="money-row total"><strong>Creator payout</strong><strong>{rupees(order.creatorPayout)}</strong></div>
    {order.awbCode && <p className="account-copy">{order.courier ?? 'Courier'} · Tracking {order.awbCode} {order.trackingUrl && <a className="text-link" href={order.trackingUrl} target="_blank" rel="noreferrer">Track</a>}</p>}
    {order.bookingStatus === 'failed' && order.bookingError && <p className="account-copy">Last booking problem: {order.bookingError}</p>}
    {p && <div className="parcel-preview"><h3>Pay the creator</h3><p>{p.method === 'upi' ? <>UPI: <strong>{p.upiId}</strong></> : <>Bank: <strong>{p.accountHolder}</strong> · {p.bankName}<br/>Account {p.accountNumber} · IFSC {p.ifsc}</>}<br/>Amount: <strong>{rupees(order.creatorPayout)}</strong></p></div>}
    <div className="item-share">
      {(order.stage === 'packed') && <button className="outline-button" disabled={book.isPending} onClick={() => book.mutate()}>{book.isPending ? 'Booking…' : 'Book courier'}</button>}
      {(order.stage === 'packed' || order.stage === 'courier_booked') && <button className="outline-button" disabled={deliver.isPending} onClick={() => deliver.mutate()}>{deliver.isPending ? 'Saving…' : 'Mark delivered'}</button>}
      {order.stage === 'delivered' && <button className="button" disabled={payout.isPending} onClick={() => { if (window.confirm(`Mark ${rupees(order.creatorPayout)} as paid to the creator? Only do this after you have sent the money.`)) payout.mutate(); }}>{payout.isPending ? 'Saving…' : 'Payout sent'}</button>}
    </div>
    {note && <p role="status" className="notice">{note}</p>}
    {error && <p role="alert" className="notice">{error.message}</p>}
  </article>;
}

function Orders() {
  const fetchOrders = useServerFn(getAdminOrders);
  const query = useQuery({ queryKey: ['admin-orders'], queryFn: () => fetchOrders(), retry: false, refetchInterval: 30_000 });
  return <main className="page-container"><PageTitle label="INDROBE TEAM" title="Orders" subtitle="Every paid order, newest first. Payout details appear only once an order is delivered."/>
    <section className="panel">{query.isPending ? <p role="status">Loading orders…</p>
      : query.isError ? <><p role="alert">{query.error.message}</p><button className="outline-button" onClick={() => void query.refetch()}>Try again</button></>
      : query.data.length === 0 ? <p className="account-copy">No paid orders yet.</p>
      : query.data.map(order => <Row key={order.id} order={order}/>)}</section></main>;
}

export function AdminOrdersPage() {
  const { user, ready } = useAccountAuth(); const fetchStatus = useServerFn(getAdminStatus);
  const status = useQuery({ queryKey: ['admin-status', user?.id], queryFn: () => fetchStatus(), enabled: !!user, retry: false });
  if (!ready) return <main className="page-container"><p role="status">Loading…</p></main>;
  if (!user) return <SignInPage kind="creator"/>;
  if (status.isPending) return <main className="page-container"><p role="status">Checking your access…</p></main>;
  if (status.isError) return <main className="page-container"><p role="alert">{status.error.message}</p></main>;
  if (!status.data.isAdmin) return <main className="page-container"><PageTitle label="INDROBE TEAM" title="This page is for the Indrobe team." subtitle="You are signed in, but this account is not an admin."/><Link className="button" to="/">Go home</Link></main>;
  return <Orders/>;
}
