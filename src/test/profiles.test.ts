import { describe, expect, it } from 'vitest';
import { creatorSignupHandleSchema, profileSchema } from '@/lib/profiles';
const details = { 'Full name': 'Test Person', Email: 'test@example.com', 'Mobile number': '9876543210', 'Complete address': '10 Test Street', City: 'Mumbai', State: 'Maharashtra', Pincode: '400050' };
describe('Profile rules', () => {
  it('requires a nonempty Instagram handle at creator signup', () => { expect(creatorSignupHandleSchema.safeParse('').success).toBe(false); });
  it('rejects an invalid Instagram handle at creator signup', () => { expect(creatorSignupHandleSchema.safeParse('not a handle').success).toBe(false); });
  it('normalizes a creator signup Instagram handle', () => { expect(creatorSignupHandleSchema.parse(' @Test.Person ')).toBe('test.person'); });
  it('saves a buyer without creator-only fields', () => { expect(profileSchema.safeParse({ kind: 'buyer', details }).success).toBe(true); });
  it('requires a creator Instagram handle', () => { expect(profileSchema.safeParse({ kind: 'creator', details, payout: { 'Payout method': 'upi', 'UPI ID': 'test@upi' } }).success).toBe(false); });
  it('requires valid creator payout details', () => { expect(profileSchema.safeParse({ kind: 'creator', details: { ...details, 'Instagram handle (required)': '@test.person' }, payout: { 'Payout method': 'upi', 'UPI ID': '' } }).success).toBe(false); });
  it('accepts the creator profile with a UPI ID', () => { expect(profileSchema.safeParse({ kind: 'creator', details: { ...details, 'Instagram handle (required)': '@test.person' }, payout: { 'Payout method': 'upi', 'UPI ID': 'test@upi' } }).success).toBe(true); });
  it('requires complete bank details for a bank payout', () => { expect(profileSchema.safeParse({ kind: 'creator', details: { ...details, 'Instagram handle (required)': '@test.person' }, payout: { 'Payout method': 'bank', 'Account holder name': 'Test Person', 'Account number': '12345678', 'IFSC code': 'ABCD0123456' } }).success).toBe(false); });
  it('requires a six-digit Indian pincode', () => { expect(profileSchema.safeParse({ kind: 'buyer', details: { ...details, Pincode: '40005' } }).success).toBe(false); });
});
