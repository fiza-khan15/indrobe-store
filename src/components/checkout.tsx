import { useEffect, useRef, useState } from 'react';
import { StateOptions, STATE_LIST_ID } from './state-options';
import { Link, useNavigate } from '@tanstack/react-router';
import { useServerFn } from '@tanstack/react-start';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { LockKeyhole } from 'lucide-react';
import { beginCheckout, saveCheckout } from '@/lib/checkout.functions';
import { startPayment, verifyPayment } from '@/lib/payments.functions';
import { checkoutTotal, deliverySchema, emptyDelivery, secondsRemaining, type CheckoutState, type DeliveryDetails } from '@/lib/checkout';
import { canBuyItem, type PublicItem } from '@/lib/listings';
import { PageTitle } from './indrobe';

type RazorpayResponse = { razorpay_order_id: string; razorpay_payment_id: string; razorpay_signature: string };
type RazorpayOptions = { key: string; order_id: string; amount: number; currency: 'INR'; name: string; description: string; prefill: { name: string; email: string; contact: string }; theme: { color: string }; handler: (response: RazorpayResponse) => void; modal: { ondismiss: () => void } };
declare global { interface Window { Razorpay?: new (options: RazorpayOptions) => { open: () => void } } }
function loadRazorpay(): Promise<void> {
  if (window.Razorpay) return Promise.resolve();
  return new Promise((resolve, reject) => {
    const script = document.createElement('script'); script.src = 'https://checkout.razorpay.com/v1/checkout.js';
    script.onload = () => resolve(); script.onerror = () => reject(new Error('Could not load the payment window. Check your connection and try again.'));
    document.body.appendChild(script);
  });
}

export function ConnectedCheckout({ item }: { item: PublicItem }) {
  const [state, setState] = useState<CheckoutState | null>(null);
  const [details, setDetails] = useState<DeliveryDetails>({ ...emptyDelivery });
  const [dirty, setDirty] = useState(false);
  const [message, setMessage] = useState('');
  const [remaining, setRemaining] = useState<number | null>(null);
  const started = useRef(false);
  const queryClient = useQueryClient();
  const reserve = useServerFn(beginCheckout); const save = useServerFn(saveCheckout);
  const begin = useServerFn(startPayment); const confirmPayment = useServerFn(verifyPayment); const navigate = useNavigate();
  const accept = (next: CheckoutState) => {
    setState(next); if (next.details) setDetails(next.details); setDirty(false); setMessage('');
    setRemaining(secondsRemaining(next.expiresAt, Date.parse(next.serverNow)));
    void queryClient.invalidateQueries({ queryKey: ['public-item', item.id] });
  };
  const hold = useMutation({ mutationFn: reserve, onSuccess: accept, onError: error => setMessage(error.message) });
  const checkout = useMutation({ mutationFn: save, onSuccess: next => { accept(next); setMessage('Delivery details saved.'); }, onError: error => setMessage(error.message) });
  const pay = useMutation({
    mutationFn: async () => {
      const started = await begin({ data: { itemId: item.id } });
      if (started.kind === 'paid') return { status: 'paid' as const, orderId: started.orderId };
      await loadRazorpay();
      const Razorpay = window.Razorpay; if (!Razorpay) throw new Error('Could not load the payment window. Please try again.');
      return new Promise<{ status: 'paid' | 'refunded'; orderId: string }>((resolve, reject) => {
        let confirming = false;
        new Razorpay({
          key: started.keyId, order_id: started.razorpayOrderId, amount: started.amountPaise, currency: 'INR', name: 'Indrobe', description: item.title, prefill: started.prefill, theme: { color: '#b5573a' },
          handler: response => { confirming = true; confirmPayment({ data: { itemId: item.id, orderId: started.orderId, razorpayOrderId: response.razorpay_order_id, paymentId: response.razorpay_payment_id, signature: response.razorpay_signature } }).then(resolve, reject); },
          modal: { ondismiss: () => { if (!confirming) reject(new Error('Payment was not completed. You can try again while your hold lasts.')); } },
        }).open();
      });
    },
    onSuccess: result => {
      if (result.status === 'paid') void navigate({ to: '/confirm/$orderId', params: { orderId: result.orderId } });
      else { setMessage('Sorry, someone else bought this piece first. Your payment has been refunded in full.'); void queryClient.invalidateQueries({ queryKey: ['public-item', item.id] }); }
    },
    onError: error => setMessage(error.message),
  });
  useEffect(() => { if (!started.current && canBuyItem(item)) { started.current = true; hold.mutate({ data: { itemId: item.id } }); } }, [item.id]);
  useEffect(() => {
    if (!state) return;
    const serverStart = Date.parse(state.serverNow); const localStart = Date.now();
    const update = () => setRemaining(secondsRemaining(state.expiresAt, serverStart + Date.now() - localStart));
    update(); const timer = setInterval(update, 1000); return () => clearInterval(timer);
  }, [state]);
  const available = canBuyItem(item); const active = available && state !== null && remaining !== null && remaining > 0;
  const pending = hold.isPending || checkout.isPending || pay.isPending;
  const quote = !dirty ? state?.quote : null;
  const field = (key: keyof DeliveryDetails, label: string, placeholder: string, wide = false, type = 'text') => <label className={`field${wide ? ' wide' : ''}`}><span>{label}</span><input name={key} {...(key === 'state' ? { list: STATE_LIST_ID, autoComplete: 'off' } : {})} value={details[key]} type={type} placeholder={placeholder} required maxLength={key === 'phone' ? 10 : key === 'pincode' ? 6 : key === 'address' ? 600 : 254} {...(key === 'phone' || key === 'pincode' ? { inputMode: 'numeric' as const } : {})} disabled={!active || pending} onChange={e => { setDetails(previous => ({ ...previous, [key]: e.target.value })); setDirty(true); setMessage(''); }}/></label>;
  const time = remaining === null ? '…' : `${Math.floor(remaining / 60).toString().padStart(2, '0')}:${(remaining % 60).toString().padStart(2, '0')}`;
  return <main className="page-container"><Link className="back-link" to="/item/$itemId" params={{ itemId: item.id }}>← Back to the item</Link><PageTitle label="ONE STEP CLOSER" title="Make it yours." subtitle="Tell us where your new favourite is heading. No buyer account needed."/>
    <div className="checkout-layout"><section className="panel">
      <div className="reservation"><LockKeyhole size={16}/><span>{active ? 'Your piece is held for checkout' : remaining === 0 ? 'Your checkout hold has expired' : '15-minute checkout hold'}<small>{active ? 'Your hold does not restart when you refresh.' : hold.isPending ? 'Reserving this piece…' : 'One piece. One buyer at a time.'}</small></span><strong aria-label="Time remaining">{time}</strong></div>
      {!available && <p role="alert" className="notice">This piece is sold and cannot be purchased.</p>}
      {message && <p role={message === 'Delivery details saved.' ? 'status' : 'alert'} className="notice">{message}</p>}
      {available && !active && !pending && <button type="button" className="outline-button checkout-retry" onClick={() => hold.mutate({ data: { itemId: item.id, restart: true } })}>{remaining === 0 || message.includes('expired') ? 'Start a new checkout' : 'Try checkout again'}</button>}
      <h2>Your delivery details</h2><StateOptions/><form onSubmit={e => { e.preventDefault(); const parsed = deliverySchema.safeParse(details); if (!parsed.success) { setMessage(parsed.error.issues[0]?.message ?? 'Check your delivery details.'); return; } checkout.mutate({ data: { itemId: item.id, details: parsed.data } }); }}>
        <div className="form-grid">{field('name', 'Full name', 'Your full name')}{field('email', 'Email', 'you@example.com', false, 'email')}{field('phone', 'Mobile number', '10-digit mobile number', true, 'tel')}{field('address', 'Full delivery address', 'House / flat, street, area', true)}{field('city', 'City', 'City')}{field('state', 'State', 'State')}{field('pincode', 'Delivery pincode', '6-digit pincode', true)}</div>
        <button className="button full checkout-button" type="submit" disabled={!active || pending}>{checkout.isPending ? 'Calculating shipping…' : 'Check shipping & save details'}</button>
      </form><p className="item-fineprint">Your delivery details are private. Once payment starts, your details are locked for this checkout.</p>
    </section><aside className="panel"><h2>Your piece</h2><div className="summary-item"><img src={item.photoUrls[0]} alt={item.title} width={78} height={100} fetchPriority="high"/><div><strong>{item.title}</strong><p>Size {item.size} · {item.condition}</p><span>{available ? 'Available' : 'Sold'}</span></div></div>
      <div className="money-row"><span>Item price</span><strong>₹{item.price.toLocaleString('en-IN')}</strong></div><div className="money-row"><span>Shipping</span><strong>{quote ? `₹${quote.fee.toLocaleString('en-IN')}` : 'Enter delivery details'}</strong></div>
      {quote && <><div className="shipping-estimate">{quote.source === 'fallback' ? <p>Live shipping is temporarily unavailable. The agreed flat ₹80 shipping fee applies. Delivery estimate unavailable.</p> : <><p>{quote.courier}</p><p>{quote.estimatedDelivery ? `Estimated delivery: ${quote.estimatedDelivery}` : 'Delivery estimate unavailable.'}</p></>}</div><div className="money-row total"><span>Total</span><strong>₹{checkoutTotal(item.price, quote.fee).toLocaleString('en-IN')}</strong></div></>}
      {dirty && state?.quote && <p className="notice">Your details changed. Check shipping again to update the total.</p>}
      {remaining === 0 && <p role="alert" className="notice">Your hold has expired. Start a new checkout before continuing.</p>}
      <button className="button full checkout-button" type="button" disabled={!available || !active || !quote || pending} onClick={() => { setMessage(''); pay.mutate(); }}>{!available ? 'Sold' : pay.isPending ? 'Opening payment…' : quote ? `Pay ₹${checkoutTotal(item.price, quote.fee).toLocaleString('en-IN')}` : 'Save delivery details to pay'}</button><p className="notice">Payments are processed securely by Razorpay. Your card or UPI details never reach Indrobe.</p>
    </aside></div></main>;
}