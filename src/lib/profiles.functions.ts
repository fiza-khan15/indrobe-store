import { createServerFn } from '@tanstack/react-start';
import { requireSupabaseAuth } from '@/integrations/supabase/auth-middleware';
import { profileSchema, stringDetails } from './profiles';
export const getOwnProfiles = createServerFn({ method: 'GET' }).middleware([requireSupabaseAuth]).handler(async ({ context }) => {
  const { data, error } = await context.supabase.from('profiles').select('creator_id,creator_details,buyer_details').eq('user_id', context.userId).single();
  if (error) throw new Error('Your profile could not be loaded. Please try again.');
  let payout: Record<string, string> = {};
  if (data.creator_id) {
    const result = await context.supabase.from('creator_payouts').select('method,upi_id,account_holder,bank_name,account_number,ifsc').eq('creator_id', data.creator_id).single();
    if (result.error) throw new Error('Your payout details could not be loaded. Please try again.');
    payout = { 'Payout method': result.data.method, 'UPI ID': result.data.upi_id ?? '', 'Account holder name': result.data.account_holder ?? '', 'Bank name': result.data.bank_name ?? '', 'Account number': (await (await import('./payout-crypto.server')).tryRevealAccountNumber(result.data.account_number)) ?? '', 'IFSC code': result.data.ifsc ?? '' };
  }
  const roles = await context.supabase.rpc('has_role', { _user_id: context.userId, _role: 'admin' });
  if (roles.error) throw new Error('Account access could not be checked. Please try again.');
  const creator = stringDetails(data.creator_details);
  return { creator: creator ? { ...creator, ...payout } : null, buyer: stringDetails(data.buyer_details), isAdmin: roles.data === true };
});
export const saveOwnProfile = createServerFn({ method: 'POST' }).middleware([requireSupabaseAuth]).inputValidator(input => profileSchema.parse(input)).handler(async ({ context, data }) => {
  // The sign-in email is the profile email; never trust one typed or edited in the browser.
  const accountEmail = context.claims['email'];
  const details = typeof accountEmail === 'string' && accountEmail ? { ...data.details, Email: accountEmail } : data.details;
  let payout = data.payout;
  if (payout?.['Payout method'] === 'bank' && payout['Account number']) {
    const { protectAccountNumber, PayoutKeyError } = await import('./payout-crypto.server');
    try { payout = { ...payout, 'Account number': await protectAccountNumber(payout['Account number']) }; }
    catch (cause) { throw new Error(cause instanceof PayoutKeyError ? 'Bank details cannot be saved right now. Please choose UPI, or try again later.' : 'Your bank details could not be saved. Please try again.'); }
  }
  const { error } = await context.supabase.rpc('save_own_profile', { p_kind: data.kind, p_details: details, ...(payout ? { p_payout: payout } : {}) });
  if (error) {
    if (error.code === '23505') throw new Error('This Instagram handle is already linked to another creator.');
    if (error.code === '42501' || error.code === 'PGRST301') throw new Error('Your sign-in has expired. Please sign in again, then save your profile.');
    if (error.code === '23514' || error.code === '22P02') throw new Error('One of your details is not accepted. Check your mobile number, pincode and state.');
    throw new Error('Your profile could not be saved. Please try again in a moment.');
  }
  return { saved: true };
});
