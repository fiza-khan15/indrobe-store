import { describe, expect, it } from 'vitest';
import { INDIAN_STATES, matchState } from '@/lib/states';
import { profileSchema } from '@/lib/profiles';
import { deliverySchema } from '@/lib/checkout';

const profile = { 'Full name': 'Test Creator', Email: 'creator@example.com', 'Mobile number': '9876543210', 'Complete address': '10 Test Street', City: 'Indore', State: 'Madhya Pradesh', Pincode: '452016', 'Instagram handle (required)': 'testcreator' };
const delivery = { name: 'Test Buyer', email: 'buyer@example.com', phone: '9876543210', address: '10 Test Street, Apartment 2', city: 'Mumbai', state: 'Maharashtra', pincode: '400050' };

describe('Indian states', () => {
  it('has all 28 states and 8 union territories', () => { expect(INDIAN_STATES).toHaveLength(36); expect(new Set(INDIAN_STATES).size).toBe(36); });
  it('accepts a real state typed in any case, spacing or with &', () => {
    expect(matchState('maharashtra')).toBe('Maharashtra');
    expect(matchState('  TAMIL   NADU ')).toBe('Tamil Nadu');
    expect(matchState('Jammu & Kashmir')).toBe('Jammu and Kashmir');
    expect(matchState('Orissa')).toBe('Odisha');
  });
  it('rejects made-up states', () => { expect(matchState('Botakpur')).toBeNull(); expect(matchState('')).toBeNull(); });
  it('profile form fixes the capitals and refuses an unknown state', () => {
    const ok = profileSchema.safeParse({ kind: 'buyer', details: { ...profile, State: 'madhya pradesh' } });
    expect(ok.success && ok.data.details.State).toBe('Madhya Pradesh');
    const bad = profileSchema.safeParse({ kind: 'buyer', details: { ...profile, State: 'Botakpur' } });
    expect(bad.success).toBe(false);
    if (!bad.success) expect(bad.error.issues[0]?.message).toBe('Choose your state from the list.');
  });
  it('checkout form fixes the capitals and refuses an unknown state', () => {
    const ok = deliverySchema.safeParse({ ...delivery, state: 'MAHARASHTRA' });
    expect(ok.success && ok.data.state).toBe('Maharashtra');
    expect(deliverySchema.safeParse({ ...delivery, state: 'Mumbai' }).success).toBe(false);
  });
});
