import { getCookie, getRequestUrl, setCookie, setResponseHeader } from '@tanstack/react-start/server';
import { deliverySchema, type CheckoutState, type ShippingQuote } from './checkout';

export function privateCheckoutResponse() { setResponseHeader('Cache-Control', 'private, no-store'); }
const cookieName = (id: string) => `indrobe_checkout_${id}`;
export function checkoutToken(itemId: string, create = false, rotate = false) {
  let token = rotate ? undefined : getCookie(cookieName(itemId));
  if (!token || !/^[a-f0-9]{64}$/.test(token)) {
    if (!create) return null;
    token = Array.from(crypto.getRandomValues(new Uint8Array(32)), byte => byte.toString(16).padStart(2, '0')).join('');
    const secure = getRequestUrl().protocol === 'https:';
    setCookie(cookieName(itemId), token, { httpOnly: true, secure, sameSite: secure ? 'none' : 'lax', path: '/', maxAge: 1800 });
  }
  return token;
}
export async function tokenHash(token: string) {
  const bytes = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(token));
  return Array.from(new Uint8Array(bytes), byte => byte.toString(16).padStart(2, '0')).join('');
}
const receiptCookie = (orderId: string) => `indrobe_receipt_${orderId}`;
/** After a paid order, the buyer's browser keeps proof for 30 days so the confirmation page can be reopened. */
export function setReceiptCookie(orderId: string, token: string) {
  const secure = getRequestUrl().protocol === 'https:';
  setCookie(receiptCookie(orderId), token, { httpOnly: true, secure, sameSite: secure ? 'none' : 'lax', path: '/', maxAge: 60 * 60 * 24 * 30 });
}
export function receiptToken(orderId: string) { const token = getCookie(receiptCookie(orderId)); return token && /^[a-f0-9]{64}$/.test(token) ? token : null; }
export function checkoutError(message: string): never {
  if (message.includes('PAYMENT_STARTED')) throw new Error('Payment has already started for this checkout. To change your details, start a new checkout after this hold ends.');
  if (message.includes('ITEM_CHECKOUT_IN_PROGRESS')) throw new Error('Another buyer is checking out this piece. Please try again after their hold ends.');
  if (message.includes('ITEM_UNAVAILABLE')) throw new Error('This piece is no longer available.');
  if (message.includes('CHECKOUT_EXPIRED')) throw new Error('Your 15-minute hold has expired. Return to the item to start a new checkout.');
  throw new Error('Checkout could not be saved. Please try again.');
}
export async function readCheckoutState(itemId: string, hash: string): Promise<CheckoutState> {
  const { supabaseAdmin } = await import('@/integrations/supabase/client.server');
  const result = await supabaseAdmin.from('checkout_sessions').select('expires_at,buyer_details,shipping_quote').eq('token_hash', hash).eq('item_id', itemId).single();
  if (result.error) checkoutError(result.error.message);
  const details = deliverySchema.safeParse(result.data.buyer_details);
  return { expiresAt: result.data.expires_at, serverNow: new Date().toISOString(), details: details.success ? details.data : null, quote: result.data.shipping_quote as ShippingQuote | null };
}