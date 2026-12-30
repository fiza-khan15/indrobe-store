import { z } from 'zod';
import { matchState, STATE_ERROR } from './states';
export type ProfileKind = 'creator' | 'buyer';
export type ProfileDetails = Record<string, string>;
export const creatorSignupHandleSchema = z.string().trim().regex(/^@?[a-zA-Z0-9._]{1,30}$/, 'Enter your Instagram handle (up to 30 letters, numbers, dots or underscores).').transform(value => value.replace(/^@/, '').toLowerCase());
const text = z.string().trim().min(1).max(120);
export const profileSchema = z.object({
  kind: z.enum(['creator', 'buyer']),
  details: z.object({
    'Full name': text, Email: z.email(), 'Mobile number': z.string().regex(/^[6-9]\d{9}$/, 'Enter a valid 10-digit Indian mobile number.'),
    'Complete address': z.string().trim().min(1).max(500), City: text, State: z.string().trim().refine(value => matchState(value) !== null, STATE_ERROR).transform(value => matchState(value) ?? value), Pincode: z.string().regex(/^[1-9]\d{5}$/, 'Enter a valid 6-digit pincode.'),
    'Instagram handle (required)': z.string().optional(),
  }),
  payout: z.record(z.string(), z.string()).optional(),
}).superRefine((data, ctx) => {
  if (data.kind !== 'creator') return;
  if (!/^@?[a-zA-Z0-9._]{1,30}$/.test(data.details['Instagram handle (required)'] ?? '')) ctx.addIssue({ code: 'custom', message: 'Enter your Instagram handle.', path: ['details', 'Instagram handle (required)'] });
  const p = data.payout ?? {};
  if (p['Payout method'] === 'upi') {
    if (!/^[^ @]+@[^ @]+$/.test(p['UPI ID'] ?? '')) ctx.addIssue({ code: 'custom', message: 'Enter a valid UPI ID.' });
  } else if (p['Payout method'] === 'bank') {
    if (!p['Account holder name']?.trim() || !p['Bank name']?.trim() || !/^\d{4,40}$/.test(p['Account number'] ?? '') || !/^[A-Za-z]{4}0[A-Za-z0-9]{6}$/.test(p['IFSC code'] ?? '')) ctx.addIssue({ code: 'custom', message: 'Enter complete, valid bank details.' });
  } else ctx.addIssue({ code: 'custom', message: 'Choose a payout method.' });
});
export function stringDetails(value: unknown): ProfileDetails | null {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
  return Object.fromEntries(Object.entries(value).filter((entry): entry is [string, string] => typeof entry[1] === 'string'));
}
