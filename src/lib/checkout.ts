import { z } from 'zod';
import { matchState, STATE_ERROR } from './states';

export const checkoutItemSchema = z.object({ itemId: z.uuid(), restart: z.boolean().optional() });
export const deliverySchema = z.object({
  name: z.string().trim().min(1, 'Enter your full name.').max(120),
  email: z.email('Enter a valid email address.').max(254),
  phone: z.string().trim().regex(/^[6-9][0-9]{9}$/, 'Enter a valid 10-digit Indian mobile number.'),
  address: z.string().trim().min(10, 'Enter your complete delivery address.').max(600),
  city: z.string().trim().min(1, 'Enter your city.').max(100),
  state: z.string().trim().min(1, 'Enter your state.').max(100).refine(value => matchState(value) !== null, STATE_ERROR).transform(value => matchState(value) ?? value),
  pincode: z.string().trim().regex(/^[1-9][0-9]{5}$/, 'Enter a valid 6-digit pincode.'),
});
export const saveCheckoutSchema = checkoutItemSchema.extend({ details: deliverySchema });
export type DeliveryDetails = z.infer<typeof deliverySchema>;
export type ShippingQuote = { fee: number; courier: string | null; estimatedDelivery: string | null; source: 'live' | 'fallback'; pincode: string; reason?: string };
export type CheckoutState = { expiresAt: string; serverNow: string; details: DeliveryDetails | null; quote: ShippingQuote | null };
export const emptyDelivery: DeliveryDetails = { name: '', email: '', phone: '', address: '', city: '', state: '', pincode: '' };

const courierSchema = z.object({ courier_name: z.string(), rate: z.coerce.number().finite().nonnegative(), etd: z.union([z.string(), z.number()]).optional(), estimated_delivery_days: z.union([z.string(), z.number()]).optional() });
const ratesSchema = z.object({ status: z.coerce.number().optional(), data: z.object({ available_courier_companies: z.array(z.unknown()) }) });
export function selectShippingQuote(response: unknown, pincode: string, now = new Date()): ShippingQuote {
  const parsed = ratesSchema.parse(response);
  if (parsed.status !== undefined && parsed.status !== 200) throw new Error('SHIPPING_API_FAILED');
  if (!parsed.data.available_courier_companies.length) throw new Error('PINCODE_UNSERVICEABLE');
  const rates = parsed.data.available_courier_companies.flatMap(value => { const result = courierSchema.safeParse(value); return result.success ? [result.data] : []; });
  const cheapest = rates.sort((a, b) => a.rate - b.rate)[0];
  if (!cheapest) throw new Error('SHIPPING_API_FAILED');
  const estimate = cheapest.etd ?? cheapest.estimated_delivery_days;
  let estimatedDelivery: string | null = null;
  if (estimate !== undefined) {
    const text = String(estimate).trim();
    const days = /^(\d+)\s*(?:days?)?$/i.exec(text);
    if (days) {
      const date = new Date(now); date.setUTCDate(date.getUTCDate() + Number(days[1]));
      estimatedDelivery = date.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'Asia/Kolkata' });
    } else if (text) estimatedDelivery = text;
  }
  return { fee: Math.round(cheapest.rate * 100) / 100, courier: cheapest.courier_name, estimatedDelivery, source: 'live', pincode };
}
export function fallbackShipping(pincode: string, reason?: string): ShippingQuote { return { fee: 80, courier: null, estimatedDelivery: null, source: 'fallback', pincode, ...(reason ? { reason } : {}) }; }
export function checkoutTotal(price: number, fee: number) { return Math.round((price + fee) * 100) / 100; }
export function secondsRemaining(expiresAt: string, now: number) { return Math.max(0, Math.ceil((Date.parse(expiresAt) - now) / 1000)); }