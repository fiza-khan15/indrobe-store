import { afterEach, describe, expect, it, vi } from 'vitest';
import { checkoutTotal, deliverySchema, secondsRemaining, selectShippingQuote } from '@/lib/checkout';
import { fetchShippingQuote } from '@/lib/shipping.server';
const details = { name: 'Test Buyer', email: 'buyer@example.com', phone: '9876543210', address: '10 Test Street, Apartment 2', city: 'Mumbai', state: 'Maharashtra', pincode: '400050' };
const rates = { status: 200, data: { available_courier_companies: [{ courier_name: 'Higher rate', rate: 110, etd: '3 days' }, { courier_name: 'Cheapest courier', rate: 65.5, etd: '4 days' }] } };
describe('Guest checkout rules', () => {
  afterEach(() => { vi.unstubAllEnvs(); vi.restoreAllMocks(); });
  it('requires buyer name, email, phone and full delivery address', () => {
    expect(deliverySchema.safeParse(details).success).toBe(true);
    for (const key of Object.keys(details)) expect(deliverySchema.safeParse({ ...details, [key]: '' }).success).toBe(false);
  });
  it('rejects invalid delivery pincodes and mobile numbers', () => {
    expect(deliverySchema.safeParse({ ...details, pincode: '000000' }).success).toBe(false);
    expect(deliverySchema.safeParse({ ...details, phone: '1234567890' }).success).toBe(false);
  });
  it('selects the cheapest serviceable courier and calculates its delivery date', () => {
    expect(selectShippingQuote(rates, '400050', new Date('2026-12-20T00:00:00Z'))).toEqual({ fee: 65.5, courier: 'Cheapest courier', estimatedDelivery: '24 Dec 2026', source: 'live', pincode: '400050' });
  });
  it('does not invent a delivery estimate when it is absent', () => {
    expect(selectShippingQuote({ data: { available_courier_companies: [{ courier_name: 'Courier', rate: 90 }] } }, '400050').estimatedDelivery).toBeNull();
  });
  it('adds shipping to item price with rupee rounding', () => { expect(checkoutTotal(1600, 65.5)).toBe(1665.5); });
  it('counts down a 15-minute hold and stops at expiry', () => {
    const start = Date.parse('2026-12-20T00:00:00Z'); const expiry = '2026-12-20T00:15:00Z';
    expect(secondsRemaining(expiry, start)).toBe(900); expect(secondsRemaining(expiry, start + 60_000)).toBe(840); expect(secondsRemaining(expiry, start + 901_000)).toBe(0);
  });
  it('sends only pickup/delivery pincodes, item weight and value to the shipping lookup', async () => {
    vi.stubEnv('SHIPROCKET_API_EMAIL', 'test@example.com'); vi.stubEnv('SHIPROCKET_API_PASSWORD', 'test-only-password');
    const request = vi.fn<typeof fetch>().mockResolvedValueOnce(Response.json({ token: 'test-only-token' })).mockResolvedValueOnce(Response.json(rates));
    const quote = await fetchShippingQuote('400050', '110030', 0.5, 1600, request);
    expect(quote.fee).toBe(65.5);
    const target = new URL(String(request.mock.calls[1]?.[0]));
    expect(Object.fromEntries(target.searchParams)).toEqual({ pickup_postcode: '400050', delivery_postcode: '110030', weight: '0.5', cod: '0', declared_value: '1600' });
  });
  it('uses ₹80 if Shiprocket fails, without inventing a courier or date', async () => {
    vi.stubEnv('SHIPROCKET_API_EMAIL', 'test@example.com'); vi.stubEnv('SHIPROCKET_API_PASSWORD', 'test-only-password'); vi.spyOn(console, 'warn').mockImplementation(() => {});
    const request = vi.fn<typeof fetch>().mockRejectedValue(new Error('Network failure'));
    expect(await fetchShippingQuote('400050', '110030', 0.5, 1600, request)).toEqual({ fee: 80, courier: null, estimatedDelivery: null, source: 'fallback', pincode: '110030', reason: 'unexpected_error' });
  });
  it('records a short reason (status code only) when Shiprocket login is refused', async () => {
    vi.stubEnv('SHIPROCKET_API_EMAIL', 'test@example.com'); vi.stubEnv('SHIPROCKET_API_PASSWORD', 'test-only-password'); vi.spyOn(console, 'warn').mockImplementation(() => {}); vi.spyOn(console, 'error').mockImplementation(() => {});
    const request = vi.fn<typeof fetch>().mockResolvedValueOnce(new Response('secret details', { status: 403 }));
    const quote = await fetchShippingQuote('400050', '110030', 0.5, 1600, request);
    expect(quote.reason).toBe('login_http_403'); expect(JSON.stringify(quote)).not.toContain('secret');
  });
  it('records when Shiprocket credentials are missing', async () => {
    vi.stubEnv('SHIPROCKET_API_EMAIL', ''); vi.stubEnv('SHIPROCKET_API_PASSWORD', ''); vi.spyOn(console, 'warn').mockImplementation(() => {});
    expect((await fetchShippingQuote('400050', '110030', 0.5, 1600, vi.fn<typeof fetch>())).reason).toBe('no_credentials');
  });
  it('shows an unserviceable pincode error instead of the fallback', async () => {
    vi.stubEnv('SHIPROCKET_API_EMAIL', 'test@example.com'); vi.stubEnv('SHIPROCKET_API_PASSWORD', 'test-only-password');
    const request = vi.fn<typeof fetch>().mockResolvedValueOnce(Response.json({ token: 'test-only-token' })).mockResolvedValueOnce(Response.json({ status: 200, data: { available_courier_companies: [] } }));
    await expect(fetchShippingQuote('400050', '110030', 0.5, 1600, request)).rejects.toThrow('Delivery is not available to this pincode.');
  });
  it('uses the fallback for a malformed service response, not false unserviceability', async () => {
    vi.stubEnv('SHIPROCKET_API_EMAIL', 'test@example.com'); vi.stubEnv('SHIPROCKET_API_PASSWORD', 'test-only-password'); vi.spyOn(console, 'warn').mockImplementation(() => {});
    const request = vi.fn<typeof fetch>().mockResolvedValueOnce(Response.json({ token: 'test-only-token' })).mockResolvedValueOnce(Response.json({ unexpected: true }));
    expect((await fetchShippingQuote('400050', '110030', 0.5, 1600, request)).fee).toBe(80);
  });
});