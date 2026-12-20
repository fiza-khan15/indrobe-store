import { fallbackShipping, selectShippingQuote, type ShippingQuote } from './checkout';

export async function fetchShippingQuote(pickup: string, delivery: string, weight: number, price: number, request: typeof fetch = fetch): Promise<ShippingQuote> {
  try {
    const email = process.env['SHIPROCKET_API_EMAIL']; const password = process.env['SHIPROCKET_API_PASSWORD'];
    if (!email || !password) throw new Error('Shiprocket credentials are not set.');
    const login = await request('https://apiv2.shiprocket.in/v1/external/auth/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email, password }), signal: AbortSignal.timeout(8000) });
    if (!login.ok) { console.error('Shiprocket login failed', login.status); throw new Error('Shiprocket authentication failed.'); }
    const auth = await login.json() as { token?: unknown };
    if (typeof auth.token !== 'string' || !auth.token) throw new Error('Shiprocket did not return a token.');
    const params = new URLSearchParams({ pickup_postcode: pickup, delivery_postcode: delivery, weight: String(weight), cod: '0', declared_value: String(price) });
    const response = await request(`https://apiv2.shiprocket.in/v1/external/courier/serviceability/?${params}`, { headers: { Authorization: `Bearer ${auth.token}` }, signal: AbortSignal.timeout(8000) });
    if (!response.ok) { console.error('Shiprocket rate lookup failed', response.status); throw new Error('Shiprocket rate lookup failed.'); }
    return selectShippingQuote(await response.json(), delivery);
  } catch (error) {
    if (error instanceof Error && error.message === 'PINCODE_UNSERVICEABLE') throw new Error('Delivery is not available to this pincode. Please try another delivery address.');
    console.warn('Shiprocket quote unavailable; using the agreed ₹80 fallback.');
    return fallbackShipping(delivery);
  }
}