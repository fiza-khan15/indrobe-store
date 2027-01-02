import { marketplaceClient } from './marketplace-database';
import { createServerFn } from '@tanstack/react-start';
import { z } from 'zod';
import { orderReference, type OrderConfirmation } from './orders';

const itemInput = z.object({ itemId: z.uuid() });
const verifyInput = z.object({ itemId: z.uuid(), orderId: z.uuid(), razorpayOrderId: z.string().min(1).max(100), paymentId: z.string().min(1).max(100), signature: z.string().min(1).max(200) });

/** Turns internal codes into messages a buyer can act on. Anything unexpected stays generic. */
function paymentError(cause: unknown): never {
  const message = cause instanceof Error ? cause.message : '';
  if (message.includes('CHECKOUT_EXPIRED')) throw new Error('Your 15-minute hold has expired. Return to the item to start a new checkout.');
  if (message.includes('ITEM_UNAVAILABLE')) throw new Error('This piece is no longer available.');
  if (message.includes('DETAILS_MISSING')) throw new Error('Save your delivery details and shipping first.');
  if (message.includes('PAYMENTS_NOT_CONFIGURED')) throw new Error('Payments are not set up yet. Please try again later.');
  if (message.includes('PAYMENT_NOT_CONFIRMED')) throw new Error('We could not confirm your payment yet. If money was taken, it will be refunded automatically.');
  if (message === 'The payment could not be verified.' || message === 'The payment was not completed.' || message.startsWith('Could not') || message.startsWith('Your delivery address')) throw new Error(message);
  console.error('[Payments] unexpected error', message);
  throw new Error('Something went wrong with the payment. Please try again.');
}

export const startPayment = createServerFn({ method: 'POST' }).inputValidator(input => itemInput.parse(input)).handler(async ({ data }) => {
  const { checkoutToken, tokenHash, privateCheckoutResponse, setReceiptCookie } = await import('./checkout.server');
  const { startPaymentFlow, paymentEnv, makePaymentDb } = await import('./payments.server');
  privateCheckoutResponse();
  try {
    const token = checkoutToken(data.itemId);
    if (!token) throw new Error('CHECKOUT_EXPIRED');
    const hash = await tokenHash(token);
    const result = await startPaymentFlow(await makePaymentDb(), paymentEnv(), { itemId: data.itemId, tokenHash: hash });
    if (result.kind === 'paid') setReceiptCookie(result.orderId, token);
    return result;
  } catch (cause) { return paymentError(cause); }
});

export const verifyPayment = createServerFn({ method: 'POST' }).inputValidator(input => verifyInput.parse(input)).handler(async ({ data }) => {
  const { checkoutToken, tokenHash, privateCheckoutResponse, setReceiptCookie } = await import('./checkout.server');
  const { verifyPaymentFlow, paymentEnv, makePaymentDb } = await import('./payments.server');
  privateCheckoutResponse();
  try {
    const token = checkoutToken(data.itemId);
    if (!token) throw new Error('CHECKOUT_EXPIRED');
    const result = await verifyPaymentFlow(await makePaymentDb(), paymentEnv(), { orderId: data.orderId, tokenHash: await tokenHash(token), razorpayOrderId: data.razorpayOrderId, paymentId: data.paymentId, signature: data.signature });
    if (result.status === 'paid') setReceiptCookie(result.orderId, token);
    return result;
  } catch (cause) { return paymentError(cause); }
});

/** The confirmation is private to the browser that paid: it needs the proof cookie set when the payment was verified. */
export const getOrderConfirmation = createServerFn({ method: 'GET' }).inputValidator(input => z.object({ orderId: z.uuid() }).parse(input)).handler(async ({ data }): Promise<OrderConfirmation | null> => {
  const { receiptToken, tokenHash, privateCheckoutResponse } = await import('./checkout.server');
  privateCheckoutResponse();
  const token = receiptToken(data.orderId);
  if (!token) return null;
  const { supabaseAdmin: verifiedClient } = await import('@/integrations/supabase/client.server');
  const supabaseAdmin = marketplaceClient(verifiedClient);
  const order = await supabaseAdmin.from('orders').select('id,item_id,receipt_token_hash,payment_status,item_amount,shipping_fee,total_amount,shipping_courier,estimated_delivery,buyer_name,buyer_address,delivery_pincode,tracking_url,awb_code').eq('id', data.orderId).maybeSingle();
  if (order.error) throw new Error('Your order could not be loaded. Please try again.');
  if (!order.data || order.data.receipt_token_hash !== await tokenHash(token) || order.data.payment_status !== 'paid') return null;
  const item = await supabaseAdmin.from('items').select('title,photos').eq('id', order.data.item_id).single();
  if (item.error) throw new Error('Your order could not be loaded. Please try again.');
  let photoUrl: string | null = null;
  const firstPhoto = item.data.photos[0];
  if (firstPhoto) {
    const signed = await supabaseAdmin.storage.from('creator-listing-photos').createSignedUrl(firstPhoto, 900);
    const browserUrl = import.meta.env['VITE_SUPABASE_URL']; const serverUrl = process.env['SUPABASE_URL'];
    photoUrl = signed.data?.signedUrl ? (browserUrl && serverUrl ? signed.data.signedUrl.replace(serverUrl, browserUrl) : signed.data.signedUrl) : null;
  }
  const o = order.data;
  return { orderId: o.id, reference: orderReference(o.id), itemTitle: item.data.title, photoUrl, itemAmount: Number(o.item_amount), shippingFee: Number(o.shipping_fee), totalAmount: Number(o.total_amount), courier: o.shipping_courier, estimatedDelivery: o.estimated_delivery, buyerName: o.buyer_name, address: o.buyer_address, pincode: o.delivery_pincode, paymentStatus: o.payment_status, trackingUrl: o.tracking_url, awbCode: o.awb_code };
});
