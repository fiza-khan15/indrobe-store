import { createServerFn } from '@tanstack/react-start';
import { checkoutItemSchema, saveCheckoutSchema } from './checkout';

export const beginCheckout = createServerFn({ method: 'POST' }).inputValidator(input => checkoutItemSchema.parse(input)).handler(async ({ data }) => {
  const { checkoutToken, tokenHash, privateCheckoutResponse, checkoutError, readCheckoutState } = await import('./checkout.server');
  privateCheckoutResponse();
  const { supabaseAdmin } = await import('@/integrations/supabase/client.server');
  let token = checkoutToken(data.itemId, true)!;
  let hash = await tokenHash(token);
  if (data.restart) {
    const old = await supabaseAdmin.from('checkout_sessions').select('expires_at').eq('token_hash', hash).eq('item_id', data.itemId).maybeSingle();
    if (old.error) checkoutError(old.error.message);
    if (old.data && Date.parse(old.data.expires_at) <= Date.now()) { token = checkoutToken(data.itemId, true, true)!; hash = await tokenHash(token); }
  }
  const result = await supabaseAdmin.rpc('reserve_item_checkout', { p_item_id: data.itemId, p_token_hash: hash });
  if (result.error) checkoutError(result.error.message);
  return readCheckoutState(data.itemId, hash);
});

export const saveCheckout = createServerFn({ method: 'POST' }).inputValidator(input => saveCheckoutSchema.parse(input)).handler(async ({ data }) => {
  const { checkoutToken, tokenHash, privateCheckoutResponse, checkoutError, readCheckoutState } = await import('./checkout.server');
  privateCheckoutResponse();
  const token = checkoutToken(data.itemId);
  if (!token) return checkoutError('CHECKOUT_EXPIRED');
  const hash = await tokenHash(token);
  const { supabaseAdmin } = await import('@/integrations/supabase/client.server');
  const session = await supabaseAdmin.from('checkout_sessions').select('expires_at,reservation_token').eq('token_hash', hash).eq('item_id', data.itemId).single();
  if (session.error || !session.data || Date.parse(session.data.expires_at) <= Date.now()) return checkoutError('CHECKOUT_EXPIRED');
  const started = await supabaseAdmin.from('orders').select('id').eq('receipt_token_hash', hash).maybeSingle();
  if (started.error) throw new Error('Checkout could not be saved. Please try again.');
  if (started.data) return checkoutError('PAYMENT_STARTED');
  const item = await supabaseAdmin.from('items').select('creator_id,weight_kg,price_rupees,status,checkout_reservation_token').eq('id', data.itemId).single();
  if (item.error || !item.data || item.data.status !== 'available' || item.data.checkout_reservation_token !== session.data.reservation_token) return checkoutError('ITEM_UNAVAILABLE');
  // Pickup information is used only for this verified item and is never returned to the visitor.
  const creator = await supabaseAdmin.from('creators').select('pickup_pincode').eq('id', item.data.creator_id).single();
  if (creator.error) throw new Error('Shipping could not be calculated. Please try again.');
  const { fetchShippingQuote } = await import('./shipping.server');
  const quote = await fetchShippingQuote(creator.data.pickup_pincode, data.details.pincode, item.data.weight_kg, item.data.price_rupees);
  const saved = await supabaseAdmin.rpc('save_guest_checkout_details', { p_item_id: data.itemId, p_token_hash: hash, p_details: data.details, p_quote: quote });
  if (saved.error) checkoutError(saved.error.message);
  return readCheckoutState(data.itemId, hash);
});