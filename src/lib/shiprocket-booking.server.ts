// Books a parcel with Shiprocket after a creator taps "Packed and ready":
// pickup address -> order -> courier (AWB number) -> pickup request. Each step is saved, so a retry carries on where it stopped.
type FetchLike = typeof fetch;
const BASE = 'https://apiv2.shiprocket.in/v1/external';

export class BookingFailure extends Error {
  constructor(public readonly reason: string) { super(reason); }
}

export type BookingOrder = {
  id: string; reference: string; itemTitle: string; itemAmount: number; weightKg: number;
  creatorId: string; shiprocketOrderId: string | null; shiprocketShipmentId: string | null; awbCode: string | null; bookedCourier: string | null;
};
export type BookingBuyer = { name: string; email: string; phone: string; address: string; city: string; state: string; pincode: string };
export type BookingPickup = { name: string; email: string; phone: string; address: string; city: string; state: string; pincode: string };
export type BookingResult = { awbCode: string; courier: string | null; trackingUrl: string; shiprocketOrderId: string; shiprocketShipmentId: string };
export type BookingProgress = { shiprocketOrderId?: string; shiprocketShipmentId?: string; awbCode?: string; bookedCourier?: string | null };

const clean = (value: string, max: number) => value.replace(/\s+/g, ' ').trim().slice(0, max);
const safeMessage = (body: unknown): string => {
  const message = body && typeof body === 'object' && 'message' in body ? (body as { message: unknown }).message : null;
  return typeof message === 'string' ? clean(message, 120) : '';
};
export const pickupLocationName = (creatorId: string) => `IND-${creatorId.replace(/-/g, '').slice(0, 10)}`;
export const trackingLink = (awb: string) => `https://shiprocket.co/tracking/${encodeURIComponent(awb)}`;

/** Splits "Asha Rao" into first and last name; Shiprocket wants a last name. */
function splitName(full: string) {
  const parts = clean(full, 100).split(' ');
  return { first: parts[0] || 'Customer', last: parts.slice(1).join(' ') || '.' };
}

export async function bookShipment(
  order: BookingOrder, buyer: BookingBuyer, pickup: BookingPickup,
  save: (progress: BookingProgress) => Promise<void>, request: FetchLike = fetch, now = new Date(),
): Promise<BookingResult> {
  const email = process.env['SHIPROCKET_API_EMAIL']; const password = process.env['SHIPROCKET_API_PASSWORD'];
  if (!email || !password) throw new BookingFailure('no_credentials');

  const call = async (path: string, token: string | null, body?: unknown, method = body === undefined ? 'GET' : 'POST') => {
    let response: Response;
    try {
      response = await request(`${BASE}${path}`, { method, headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) }, ...(body === undefined ? {} : { body: JSON.stringify(body) }), signal: AbortSignal.timeout(10000) });
    } catch (error) {
      throw new BookingFailure(error instanceof Error && error.name === 'TimeoutError' ? 'timeout' : 'network');
    }
    const json: unknown = await response.json().catch(() => null);
    return { ok: response.ok, status: response.status, json };
  };

  const login = await call('/auth/login', null, { email, password });
  const token = (login.json as { token?: unknown } | null)?.token;
  if (!login.ok || typeof token !== 'string' || !token) throw new BookingFailure(`login_http_${login.status}`);

  // 1. The creator's pickup address (safe to repeat: "already exists" counts as done).
  const location = pickupLocationName(order.creatorId);
  const added = await call('/settings/company/addpickup', token, {
    pickup_location: location, name: clean(pickup.name, 80), email: pickup.email, phone: pickup.phone.replace(/\D/g, '').slice(-10),
    address: clean(pickup.address, 200), address_2: '', city: clean(pickup.city, 60), state: clean(pickup.state, 60), country: 'India', pin_code: pickup.pincode,
  });
  if (!added.ok && !/already|taken|exist/i.test(JSON.stringify(added.json ?? ''))) throw new BookingFailure(`pickup_address_${added.status}: ${safeMessage(added.json)}`);

  // 2. The Shiprocket order (skipped when an earlier try already made it).
  let shiprocketOrderId = order.shiprocketOrderId; let shipmentId = order.shiprocketShipmentId;
  if (!shiprocketOrderId || !shipmentId) {
    const name = splitName(buyer.name);
    const created = await call('/orders/create/adhoc', token, {
      order_id: order.reference, order_date: now.toLocaleString('sv-SE', { timeZone: 'Asia/Kolkata' }).slice(0, 16), pickup_location: location,
      billing_customer_name: name.first, billing_last_name: name.last, billing_address: clean(buyer.address, 200), billing_city: clean(buyer.city, 60),
      billing_pincode: buyer.pincode, billing_state: clean(buyer.state, 60), billing_country: 'India', billing_email: buyer.email, billing_phone: buyer.phone,
      shipping_is_billing: true,
      order_items: [{ name: clean(order.itemTitle, 100), sku: order.reference, units: 1, selling_price: order.itemAmount }],
      payment_method: 'Prepaid', sub_total: order.itemAmount, length: 25, breadth: 20, height: 5, weight: Math.max(order.weightKg, 0.1),
    });
    const body = created.json as { order_id?: unknown; shipment_id?: unknown } | null;
    if (!created.ok || !body || !body.order_id || !body.shipment_id) throw new BookingFailure(`order_${created.status}: ${safeMessage(created.json)}`);
    shiprocketOrderId = String(body.order_id); shipmentId = String(body.shipment_id);
    await save({ shiprocketOrderId, shiprocketShipmentId: shipmentId });
  }

  // 3. The courier and AWB number (Shiprocket picks per your account's courier rules). This takes the shipping cost from your wallet.
  let awb = order.awbCode; let courier: string | null = order.bookedCourier;
  if (!awb) {
    const assigned = await call('/courier/assign/awb', token, { shipment_id: shipmentId });
    const data = (assigned.json as { awb_assign_status?: unknown; response?: { data?: { awb_code?: unknown; courier_name?: unknown } }; message?: unknown } | null);
    const code = data?.response?.data?.awb_code;
    if (!assigned.ok || typeof code !== 'string' || !code) {
      const wallet = /wallet|balance|recharge/i.test(JSON.stringify(assigned.json ?? ''));
      throw new BookingFailure(wallet ? 'wallet_balance_low' : `courier_${assigned.status}: ${safeMessage(assigned.json)}`);
    }
    awb = code; courier = typeof data?.response?.data?.courier_name === 'string' ? data.response.data.courier_name : null;
    await save({ awbCode: awb, bookedCourier: courier });
  }

  // 4. Ask the courier to collect it. If this step fails the AWB is still real, so it is reported separately.
  const pickupCall = await call('/courier/generate/pickup', token, { shipment_id: [Number(shipmentId)] });
  const alreadyScheduled = /already/i.test(JSON.stringify(pickupCall.json ?? ''));
  if (!pickupCall.ok && !alreadyScheduled) throw new BookingFailure(`pickup_request_${pickupCall.status}: ${safeMessage(pickupCall.json)}`);

  return { awbCode: awb, courier, trackingUrl: trackingLink(awb), shiprocketOrderId, shiprocketShipmentId: shipmentId };
}
