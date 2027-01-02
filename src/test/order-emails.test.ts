import { describe, expect, it, vi } from 'vitest';
import { buildOrderEmails, sendEmails, type EmailOrder } from '@/lib/order-emails.server';

const order: EmailOrder = { orderId: 'aaaaaaaa-0000-4000-8000-000000000001', itemTitle: 'white <top>', itemAmount: 500, shippingFee: 55.72, totalAmount: 555.72, creatorPayout: 437.5, buyerName: 'Test Buyer', buyerEmail: 'b@example.com', address: '10 Test Street, Mumbai', pincode: '400050', creatorName: 'Za', creatorEmail: 'c@example.com' };

describe('Order emails', () => {
  it('tells the buyer what they paid and the creator what to do', () => {
    const [buyer, creator] = buildOrderEmails(order);
    expect(buyer).toMatchObject({ to: 'b@example.com', subject: 'Your Indrobe order IND-AAAAAAAA is confirmed' });
    expect(buyer!.text).toContain('Total paid: ₹555.72');
    expect(creator).toMatchObject({ to: 'c@example.com' });
    expect(creator!.text).toContain('Your payout: ₹437.5');
    expect(creator!.text).toContain('Packed and ready');
  });
  it('does not let a title inject HTML', () => {
    expect(buildOrderEmails(order)[0]!.html).not.toContain('<top>');
  });
  it('skips sending without a key and sends each email with one', async () => {
    const request = vi.fn(async () => new Response('{}', { status: 200 })) as unknown as typeof fetch;
    vi.spyOn(console, 'error').mockImplementation(() => {});
    expect(await sendEmails(buildOrderEmails(order), {}, request)).toBe(0);
    expect(request).not.toHaveBeenCalled();
    expect(await sendEmails(buildOrderEmails(order), { apiKey: 'k' }, request)).toBe(2);
    expect(request).toHaveBeenCalledTimes(2);
  });
  it('keeps going when one email is refused, and skips a missing address', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const request = vi.fn(async () => new Response('{}', { status: 422 })) as unknown as typeof fetch;
    expect(await sendEmails(buildOrderEmails({ ...order, creatorEmail: '' }), { apiKey: 'k' }, request)).toBe(0);
    expect(request).toHaveBeenCalledTimes(1);
  });
});
