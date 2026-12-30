import { createContext, useContext, useState, type ReactNode } from 'react';
import { Link, useNavigate } from '@tanstack/react-router';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useServerFn } from '@tanstack/react-start';
import type { User } from '@supabase/supabase-js';
import { supabase } from '@/integrations/supabase/client';
import { getOwnProfiles, saveOwnProfile } from '@/lib/profiles.functions';
import { creatorSignupHandleSchema, profileSchema, type ProfileKind, type ProfileDetails } from '@/lib/profiles';
import { PreviewProfilePage, PreviewAccountPage, PageTitle } from './indrobe';
import { OwnCloset } from './listings';
import { OwnOrders } from './creator-orders';
export const AccountAuthContext = createContext<{ user: User | null; ready: boolean }>({ user: null, ready: false });
export const useAccountAuth = () => useContext(AccountAuthContext);
export function SignInPage({ kind = 'creator' }: { kind?: ProfileKind }) {
  const { user, ready } = useAccountAuth();
  const [signup, setSignup] = useState(false);
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  if (!ready) return <main className="page-container"><p role="status">Loading your account…</p></main>;
  if (user) return <main className="page-container"><PageTitle label="WELCOME BACK" title="You’re signed in." subtitle="Go to your account to see your profile and orders."/><ContinueToAccount/></main>;
  return <main className="page-container"><PageTitle label="WELCOME TO INDROBE" title={signup ? 'Create your account.' : 'Sign in.'} subtitle={signup ? (kind === 'creator' ? 'Create your account, then add your pickup and payout details.' : 'Create your account, then add your delivery details.') : 'Sign in to see your profile, pieces and orders.'}/><form className="panel profile-panel" onSubmit={async e => {
    e.preventDefault(); setBusy(true); setMessage(''); const form = new FormData(e.currentTarget);
    try {
      const email = String(form.get('email')); const password = String(form.get('password')); const fullName = String(form.get('full_name') ?? '').trim().replace(/\s+/g, ' ');
      if (signup && (fullName.length < 1 || fullName.length > 120)) { setMessage('Enter your full name.'); return; }
      const handle = signup && kind === 'creator' ? creatorSignupHandleSchema.safeParse(String(form.get('instagram_handle') ?? '')) : null;
      if (handle && !handle.success) { setMessage(handle.error.issues[0]?.message ?? 'Enter your Instagram handle.'); return; }
      const result = signup ? await supabase.auth.signUp({ email, password, options: { emailRedirectTo: window.location.origin, data: { full_name: fullName, ...(handle?.success ? { instagram_handle: handle.data } : {}) } } }) : await supabase.auth.signInWithPassword({ email, password });
      if (result.error) setMessage(result.error.message);
      else if (signup && !result.data.session) setMessage('Check your email to confirm your account, then sign in.');
    } catch { setMessage('Sign-in is unavailable. Please try again.'); } finally { setBusy(false); }
  }}>{signup && <label className="field"><span>Full name</span><input name="full_name" required maxLength={120} autoComplete="name" placeholder="Your full name"/></label>}<label className={signup ? 'field spaced' : 'field'}><span>Email</span><input name="email" type="email" required autoComplete="email"/></label><label className="field spaced"><span>Password</span><input name="password" type="password" minLength={8} required autoComplete={signup ? 'new-password' : 'current-password'}/></label>{signup && kind === 'creator' && <label className="field spaced"><span>Instagram handle</span><input name="instagram_handle" required maxLength={31} pattern="@?[a-zA-Z0-9._]{1,30}" placeholder="@yourhandle" autoComplete="off"/></label>}<div className="form-actions"><button className="button" disabled={busy}>{busy ? 'Please wait…' : signup ? 'Create account' : 'Sign in'}</button><button className="text-link" type="button" onClick={() => { setSignup(!signup); setMessage(''); }}>{signup ? 'Already have an account? Sign in' : 'Create an account'}</button></div>{message && <p role="status" className="notice">{message}</p>}</form></main>;
}
function ContinueToAccount() {
  const { user } = useAccountAuth(); const query = useProfiles();
  if (query.isPending) return <p role="status">Loading your account…</p>;
  const signedUpAsCreator = !!user?.user_metadata['instagram_handle'];
  const creator = query.isSuccess ? !!query.data.creator || (!query.data.buyer && signedUpAsCreator) : signedUpAsCreator;
  return <Link className="button" to={creator ? '/account/creator' : '/account/buyer'}>Go to my account</Link>;
}
function RequireAccount({ children, kind }: { children: ReactNode; kind: ProfileKind }) {
  const { user, ready } = useAccountAuth();
  if (!ready) return <main className="page-container"><p role="status">Loading your account…</p></main>;
  if (!user) return <SignInPage kind={kind}/>;
  return children;
}
export function ConnectedProfilePage({ kind = 'creator' }: { kind?: ProfileKind }) { return <RequireAccount kind={kind}><ProfileEditor kind={kind}/></RequireAccount>; }
export function ConnectedAccountPage({ kind }: { kind: ProfileKind }) { return <RequireAccount kind={kind}><AccountViewer kind={kind}/></RequireAccount>; }
function useProfiles() {
  const { user } = useAccountAuth(); const fetchProfiles = useServerFn(getOwnProfiles);
  return useQuery({ queryKey: ['own-profiles', user?.id], queryFn: () => fetchProfiles(), enabled: !!user, retry: false });
}
function ProfileEditor({ kind }: { kind: ProfileKind }) {
  const { user } = useAccountAuth();
  const query = useProfiles(); const save = useServerFn(saveOwnProfile); const client = useQueryClient(); const navigate = useNavigate(); const [validation, setValidation] = useState('');
  const mutation = useMutation({ mutationFn: save, onSuccess: async () => { await client.invalidateQueries({ queryKey: ['own-profiles'] }); await navigate({ to: kind === 'creator' ? '/account/creator' : '/account/buyer' }); } });
  if (query.isPending) return <main className="page-container"><p role="status">Loading your profile…</p></main>;
  if (query.isError) return <ProfileError message={query.error.message} retry={() => void query.refetch()}/>;
  const signupHandle = creatorSignupHandleSchema.safeParse(user?.user_metadata['instagram_handle']);
  const saved = query.data[kind] ?? {};
  const signupName = String(user?.user_metadata['full_name'] ?? '').trim();
  const fullName = saved['Full name']?.trim() || signupName;
  const handle = saved['Instagram handle (required)']?.trim() || (signupHandle.success ? signupHandle.data : '');
  // Name, email and Instagram handle were asked at sign-up, so the profile form never asks for them again.
  const fixed: ProfileDetails = { Email: user?.email ?? saved['Email'] ?? '', ...(fullName ? { 'Full name': fullName } : {}), ...(kind === 'creator' && handle ? { 'Instagram handle (required)': handle } : {}) };
  return <PreviewProfilePage key={kind} kind={kind} fixed={fixed} savedDetails={query.data[kind] ?? (kind === 'creator' && signupHandle.success ? { 'Instagram handle (required)': signupHandle.data } : {})} live onSave={(values: ProfileDetails) => {
    const parsed = profileSchema.safeParse({ kind, details: values, ...(kind === 'creator' ? { payout: values } : {}) });
    if (!parsed.success) { setValidation(parsed.error.issues[0]?.message ?? 'Check your details.'); return; }
    setValidation(''); mutation.mutate({ data: parsed.data });
  }} message={validation || mutation.error?.message || ''} saving={mutation.isPending}/>;
}
function AccountViewer({ kind }: { kind: ProfileKind }) {
  const query = useProfiles();
  if (query.isPending) return <main className="page-container"><p role="status">Loading your profile…</p></main>;
  if (query.isError) return <ProfileError message={query.error.message} retry={() => void query.refetch()}/>;
  const details = query.data[kind];
  if (!details) return <main className="page-container"><PageTitle label={kind === 'creator' ? 'CREATOR ACCOUNT' : 'BUYER ACCOUNT'} title="Your profile starts here." subtitle={kind === 'creator' ? 'Add your pickup address and payout details to start listing.' : 'Add your delivery details to check out faster.'}/><Link className="button" to={kind === 'creator' ? '/profile' : '/profile/buyer'}>Add my details</Link></main>;
  return <><PreviewAccountPage kind={kind} savedDetails={details} live {...(kind === 'creator' ? { closet: <OwnCloset/>, orders: <OwnOrders/> } : {})}/>{query.data.isAdmin && <p className="page-container">Administrator access verified for your account.</p>}</>;
}
function ProfileError({ message, retry }: { message: string; retry: () => void }) { return <main className="page-container"><p role="alert">{message}</p><button className="button" onClick={retry}>Try again</button></main>; }
export function SignOutButton() {
 const client = useQueryClient(); const navigate = useNavigate(); const [busy,setBusy] = useState(false);
 return <button className="text-link" disabled={busy} onClick={async () => { setBusy(true); await client.cancelQueries(); client.clear(); const { error } = await supabase.auth.signOut(); if (!error) await navigate({ to: '/auth', replace: true }); setBusy(false); }}>{busy ? 'Signing out…' : 'Sign out'}</button>;
}
