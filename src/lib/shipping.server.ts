import { fallbackShipping, selectShippingQuote, type ShippingQuote } from './checkout';

class ShippingFailure extends Error {}

export async function fetchShippingQuote(pickup: string, delivery: string, weight: number, price: number, request: typeof fetch = fetch): Promise<ShippingQuote> {
  try {
    const email = process.env['SHIPROCKET_API_EMAIL']; const password = process.env['SHIPROCKET_API_PASSWORD'];
    if (!email || !password) throw new ShippingFailure('no_credentials');
    const login = await request('https://apiv2.shiprocket.in/v1/external/auth/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email, password }), signal: AbortSignal.timeout(8000) });
    if (!login.ok) { console.error('Shiprocket login failed', login.status); throw new ShippingFailure(`login_http_${login.status}`); }
    const auth = await login.json() as { token?: unknown };
    if (typeof auth.token !== 'string' || !auth.token) throw new ShippingFailure('login_no_token');
    const params = new URLSearchParams({ pickup_postcode: pickup, delivery_postcode: delivery, weight: String(weight), cod: '0', declared_value: String(price) });
    const response = await request(`https://apiv2.shiprocket.in/v1/external/courier/serviceability/?${params}`, { headers: { Authorization: `Bearer ${auth.token}` }, signal: AbortSignal.timeout(8000) });
    if (!response.ok) { console.error('Shiprocket rate lookup failed', response.status); throw new ShippingFailure(`rates_http_${response.status}`); }
    return selectShippingQuote(await response.json(), delivery);
  } catch (error) {
    if (error instanceof Error && error.message === 'PINCODE_UNSERVICEABLE') throw new Error('Delivery is not available to this pincode. Please try another delivery address.');
    console.warn('Shiprocket quote unavailable; using the agreed ₹80 fallback.');
    // Short status code only (no secrets, no response body) so the cause can be read from the saved quote.
    const reason = error instanceof ShippingFailure ? error.message : error instanceof Error && error.name === 'TimeoutError' ? 'timeout' : error instanceof Error && error.message === 'SHIPPING_API_FAILED' ? 'rates_bad_response' : error instanceof Error && error.name === 'ZodError' ? 'rates_unexpected_format' : 'unexpected_error';
    return fallbackShipping(delivery, reason);
  }
}