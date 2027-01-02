// Emails sent once when a payment is confirmed: the buyer gets a receipt, the creator is told to pack.
// Best effort only: a failed email must never affect a payment or an order.
import { orderReference } from './orders';

type FetchLike = typeof fetch;
export type EmailOrder = {
  orderId: string; itemTitle: string; itemAmount: number; shippingFee: number; totalAmount: number; creatorPayout: number;
  buyerName: string; buyerEmail: string; address: string; pincode: string; creatorName: string; creatorEmail: string;
};
export type Email = { to: string; subject: string; text: string; html: string };

const rupees = (n: number) => `₹${n.toLocaleString('en-IN', { maximumFractionDigits: 2 })}`;
const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const SITE = 'https://indrobe.store';
const HELP = 'hello@indrobe.store';
const wrap = (lines: string[]) => lines.map(l => l === '' ? '<br>' : `<p style="margin:0 0 8px;font:15px/1.6 Arial,sans-serif;color:#2a1f24">${esc(l)}</p>`).join('');

export function buildOrderEmails(o: EmailOrder): Email[] {
  const ref = orderReference(o.orderId);
  const buyerLines = [
    `Hi ${o.buyerName},`, '', `Thank you. Your order for "${o.itemTitle}" is confirmed.`, '',
    `Order number: ${ref}`, `Piece: ${rupees(o.itemAmount)}`, `Shipping: ${rupees(o.shippingFee)}`, `Total paid: ${rupees(o.totalAmount)}`, '',
    `Delivering to: ${o.address} - ${o.pincode}`, '',
    'The creator packs your piece, then a courier collects it. Your tracking link will show on your order page once the courier is booked.', '',
    `Questions or a problem with your order? Reply to this email or write to ${HELP} and quote ${ref}. Our returns policy is at ${SITE}/returns.`, '', 'Indrobe',
  ];
  const creatorLines = [
    `Hi ${o.creatorName},`, '', `Good news: "${o.itemTitle}" just sold.`, '',
    `Order number: ${ref}`, `Your payout: ${rupees(o.creatorPayout)} (after 12.5% commission), paid once the buyer receives the parcel.`, '',
    'Next step: pack the piece, then open your account and tap "Packed and ready". We book the courier for you. Please do not hand it to a courier yourself.',
    `Your account: ${SITE}/account/creator`, '', 'Indrobe',
  ];
  return [
    { to: o.buyerEmail, subject: `Your Indrobe order ${ref} is confirmed`, text: buyerLines.join('\n'), html: wrap(buyerLines) },
    { to: o.creatorEmail, subject: `Sold! Pack "${o.itemTitle}" (${ref})`, text: creatorLines.join('\n'), html: wrap(creatorLines) },
  ];
}

export async function sendEmails(emails: Email[], env: { apiKey?: string | undefined; from?: string | undefined }, request: FetchLike = fetch): Promise<number> {
  if (!env.apiKey) { console.error('Order emails skipped: RESEND_API_KEY is not set'); return 0; }
  let sent = 0;
  for (const email of emails) {
    if (!email.to) continue;
    try {
      const response = await request('https://api.resend.com/emails', {
        method: 'POST', headers: { Authorization: `Bearer ${env.apiKey}`, 'Content-Type': 'application/json' }, signal: AbortSignal.timeout(8000),
        body: JSON.stringify({ from: env.from || 'Indrobe <orders@indrobe.store>', to: [email.to], reply_to: HELP, subject: email.subject, text: email.text, html: email.html }),
      });
      if (response.ok) sent += 1; else console.error('Order email rejected', response.status);
    } catch { console.error('Order email could not be sent'); }
  }
  return sent;
}

/** Loads the order and sends both emails. Never throws. */
export async function sendOrderEmailsFor(orderId: string): Promise<void> {
  try {
    const { supabaseAdmin } = await import('@/integrations/supabase/client.server');
    const order = await supabaseAdmin.from('orders').select('id,item_id,item_amount,shipping_fee,total_amount,creator_payout,buyer_name,buyer_address,delivery_pincode,receipt_token_hash').eq('id', orderId).maybeSingle();
    if (!order.data) return;
    const o = order.data;
    const item = await supabaseAdmin.from('items').select('title,creator_id').eq('id', o.item_id).maybeSingle();
    if (!item.data) return;
    const session = await supabaseAdmin.from('checkout_sessions').select('buyer_details').eq('item_id', o.item_id).eq('token_hash', o.receipt_token_hash).maybeSingle();
    const profile = await supabaseAdmin.from('profiles').select('creator_details').eq('creator_id', item.data.creator_id).maybeSingle();
    const buyerEmail = (session.data?.buyer_details as { email?: unknown } | null)?.email;
    const creator = profile.data?.creator_details as Record<string, unknown> | null | undefined;
    const text = (v: unknown) => typeof v === 'string' ? v.trim() : '';
    const emails = buildOrderEmails({
      orderId: o.id, itemTitle: item.data.title, itemAmount: Number(o.item_amount), shippingFee: Number(o.shipping_fee), totalAmount: Number(o.total_amount), creatorPayout: Number(o.creator_payout),
      buyerName: o.buyer_name, buyerEmail: text(buyerEmail), address: o.buyer_address, pincode: o.delivery_pincode, creatorName: text(creator?.['Full name']) || 'there', creatorEmail: text(creator?.['Email']),
    });
    await sendEmails(emails, { apiKey: process.env['RESEND_API_KEY'], from: process.env['EMAIL_FROM'] });
  } catch { console.error('Order emails failed for', orderId); }
}
