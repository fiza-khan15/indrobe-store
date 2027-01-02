import { describe, expect, it } from 'vitest';
import { isProtected, protectAccountNumber, revealAccountNumber } from '@/lib/payout-crypto.server';

const secret = 'a-long-made-up-secret-for-tests-only-123456';
describe('Payout account number protection', () => {
  it('scrambles a number and reads it back', async () => {
    const stored = await protectAccountNumber('123456789012', secret);
    expect(stored.startsWith('enc:v1:')).toBe(true);
    expect(stored).not.toContain('123456789012');
    expect(stored.length).toBeLessThanOrEqual(200);
    expect(await revealAccountNumber(stored, secret)).toBe('123456789012');
  });
  it('gives a different result each time for the same number', async () => {
    expect(await protectAccountNumber('123456789012', secret)).not.toBe(await protectAccountNumber('123456789012', secret));
  });
  it('still reads old plain numbers, and does not scramble twice', async () => {
    expect(await revealAccountNumber('999988887777', secret)).toBe('999988887777');
    const stored = await protectAccountNumber('123456789012', secret);
    expect(await protectAccountNumber(stored, secret)).toBe(stored);
    expect(isProtected(stored)).toBe(true);
  });
  it('refuses to work without a strong key, and with the wrong key', async () => {
    await expect(protectAccountNumber('123456789012', 'short')).rejects.toThrow('PAYOUT_KEY_MISSING');
    const stored = await protectAccountNumber('123456789012', secret);
    await expect(revealAccountNumber(stored, 'another-long-made-up-secret-xxxxxxxxxxxx')).rejects.toThrow('PAYOUT_DATA_INVALID');
  });
  it('fits the longest allowed account number in the database limit', async () => {
    expect((await protectAccountNumber('1'.repeat(40), secret)).length).toBeLessThanOrEqual(200);
  });
});
