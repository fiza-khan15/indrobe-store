import { Link } from '@tanstack/react-router';
import { Check, ArrowUpRight } from 'lucide-react';
import type { OrderConfirmation } from '@/lib/orders';
import { PageTitle } from './indrobe';

const rupees = (value: number) => `₹${value.toLocaleString('en-IN')}`;

export function OrderConfirmationPage({ order }: { order: OrderConfirmation }) {
  return <main className="page-container confirmation"><div className="confirm-icon"><Check size={32} strokeWidth={1.5}/></div><p className="eyebrow">A NEW CHAPTER BEGINS</p><h1>It’s yours.</h1><p>Your payment was received. The creator has been told to pack your piece.</p><span className="order-id">ORDER · {order.reference}</span>
    <div className="confirmation-card"><aside className="panel order-summary"><p className="eyebrow">YOUR ORDER</p><div className="summary-item">{order.photoUrl && <img src={order.photoUrl} alt={order.itemTitle} width={78} height={100}/>}<div><strong>{order.itemTitle}</strong></div></div>
      <div className="money-row"><span>Item price</span><span>{rupees(order.itemAmount)}</span></div><div className="money-row"><span>Shipping</span><span>{rupees(order.shippingFee)}</span></div><div className="money-row total"><strong>Total paid</strong><strong>{rupees(order.totalAmount)}</strong></div></aside>
      <div className="delivery-summary"><h3>Delivery to</h3><p>{order.buyerName}<br/>{order.address} – {order.pincode}</p>{(order.courier || order.estimatedDelivery) && <p>{order.courier}{order.courier && order.estimatedDelivery ? ' · ' : ''}{order.estimatedDelivery ? `Estimated delivery: ${order.estimatedDelivery}` : ''}</p>}<div className="notice">Keep this order number. Tracking will be added once your parcel is picked up.{order.trackingUrl && <p>Tracking number {order.awbCode} · <a className="text-link" href={order.trackingUrl} target="_blank" rel="noreferrer">Track your parcel</a></p>}</div></div></div>
    <Link to="/" className="text-link">Back to Indrobe <ArrowUpRight size={16}/></Link></main>;
}

export function ConfirmationNotFound() {
  return <main className="page-container"><PageTitle label="ORDER NOT FOUND" title="We can’t show this order here." subtitle="Order details are private to the browser that paid, for 30 days. If you just paid and still see this, your payment is safe and will be confirmed shortly."/><Link to="/" className="button">Go home</Link></main>;
}
