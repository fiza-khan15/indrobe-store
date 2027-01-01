// Money and order rules shared by the payment code and its tests. No framework or database imports.
import type { DeliveryDetails, ShippingQuote } from './checkout';

/** Whole paise, so rupee arithmetic never drifts. Throws on anything that is not a positive amount with at most 2 decimals. */
export function rupeesToPaise(rupees: number): number {
  const paise = Math.round(rupees * 100);
  if (!Number.isFinite(rupees) || rupees <= 0 || Math.abs(rupees * 100 - paise) > 1e-6) throw new Error('Invalid amount');
  return paise;
}
const toRupees = (paise: number) => paise / 100;

export type OrderAmounts = { itemAmount: number; shippingFee: number; totalAmount: number; commissionAmount: number; creatorPayout: number; totalPaise: number };

/** 12.5% commission on the item price only, rounded half up to the paisa, matching the database check. */
export function orderAmounts(itemPrice: number, shippingFee: number): OrderAmounts {
  const itemPaise = rupeesToPaise(itemPrice);
  const feePaise = Math.round(shippingFee * 100);
  if (!Number.isFinite(shippingFee) || shippingFee < 0 || Math.abs(shippingFee * 100 - feePaise) > 1e-6) throw new Error('Invalid shipping fee');
  const commissionPaise = Math.floor((itemPaise * 125 + 500) / 1000);
  return {
    itemAmount: toRupees(itemPaise), shippingFee: toRupees(feePaise), totalAmount: toRupees(itemPaise + feePaise),
    commissionAmount: toRupees(commissionPaise), creatorPayout: toRupees(itemPaise - commissionPaise), totalPaise: itemPaise + feePaise,
  };
}

/** The orders table has one address column, so city and state go on the end of it. */
export function orderAddress(details: Pick<DeliveryDetails, 'address' | 'city' | 'state'>): string {
  const address = `${details.address.trim()}, ${details.city.trim()}, ${details.state.trim()}`;
  if (address.length > 800) throw new Error('Your delivery address is too long. Please shorten it.');
  return address;
}

export function quoteIsUsable(quote: ShippingQuote | null, pincode: string): quote is ShippingQuote {
  return !!quote && typeof quote.fee === 'number' && quote.fee >= 0 && quote.pincode === pincode && (quote.source === 'live' || quote.source === 'fallback');
}

export type OrderConfirmation = {
  orderId: string; reference: string; itemTitle: string; photoUrl: string | null;
  itemAmount: number; shippingFee: number; totalAmount: number;
  courier: string | null; estimatedDelivery: string | null;
  buyerName: string; address: string; pincode: string; paymentStatus: string; trackingUrl: string | null; awbCode: string | null;
};
export const orderReference = (id: string) => `IND-${id.replace(/-/g, '').slice(0, 8).toUpperCase()}`;
