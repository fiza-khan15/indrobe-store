import { createContext, useContext, useState, type ReactNode } from 'react';
import { Link, useNavigate } from '@tanstack/react-router';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useServerFn } from '@tanstack/react-start';
import type { User } from '@supabase/supabase-js';
import { supabase } from '@/integrations/supabase/client';
import { lovable } from '@/integrations/lovable';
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
  if (user) return <main className="page-container"><PageTitle label="WELCOME BACK" title="You’re signed in." subtitle="Choose your profile to continue."/><Link className="button" to="/account/creator">Creator account</Link> <Link className="outline-button" to="/account/buyer">Buyer account</Link></main>;
  return <main className="page-container"><PageTitle label="WELCOME TO INDROBE" title={signup ? 'Create your account.' : 'Sign in.'} subtitle="Sign in to save and view your creator or buyer profile."/><form className="panel profile-panel" onSubmit={async e => {
    e.preventDefault(); setBusy(true); setMessage(''); const form = new FormData(e.currentTarget);
    try {
      const email = String(form.get('email')); const password = String(form.get('password'));
      const handle = signup && kind === 'creator' ? creatorSignupHandleSchema.safeParse(String(form.get('instagram_handle') ?? '')) : null;
      if (handle && !handle.success) { setMessage(handle.error.issues[0]?.message ?? 'Enter your Instagram handle.'); return; }
      const result = signup ? await supabase.auth.signUp({ email, password, options: { emailRedirectTo: window.location.origin, ...(handle?.success ? { data: { instagram_handle: handle.data } } : {}) } }) : await supabase.auth.signInWithPassword({ email, password });
      if (result.error) setMessage(result.error.message);
      else if (signup && !result.data.session) setMessage('Check your email to confirm your account, then sign in.');
    } catch { setMessage('Sign-in is unavailable. Please try again.'); } finally { setBusy(false); }
  }}><label className="field"><span>Email</span><input name="email" type="email" required autoComplete="email"/></label><label className="field spaced"><span>Password</span><input name="password" type="password" minLength={8} required autoComplete={signup ? 'new-password' : 'current-password'}/></label>{signup && kind === 'creator' && <label className="field spaced"><span>Instagram handle</span><input name="instagram_handle" required maxLength={31} pattern="@?[a-zA-Z0-9._]{1,30}" placeholder="@yourhandle" autoComplete="off"/></label>}<div className="form-actions"><button className="button" disabled={busy}>{busy ? 'Please wait…' : signup ? 'Create account' : 'Sign in'}</button><button className="text-link" type="button" onClick={() => { setSignup(!signup); setMessage(''); }}>{signup ? 'Already have an account? Sign in' : 'Create an account'}</button></div><div className="form-actions">{(['google','lovable'] as const).map(provider => <button className="outline-button" key={provider} type="button" disabled={busy} onClick={async () => { setBusy(true); try { const result = await lovable.auth.signInWithOAuth(provider, { redirect_uri: window.location.origin }); if (result.error) setMessage('Sign-in could not be completed. Please try again.'); } catch { setMessage('Sign-in could not be completed. Please try again.'); } finally { setBusy(false); } }}>Continue with {provider === 'google' ? 'Google' : 'Lovable'}</button>)}</div>{message && <p role="status" className="notice">{message}</p>}</form></main>;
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
  return <PreviewProfilePage key={kind} kind={kind} savedDetails={query.data[kind] ?? (kind === 'creator' && signupHandle.success ? { 'Instagram handle (required)': signupHandle.data } : {})} live onSave={(values: ProfileDetails) => {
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
  if (!details) return <main className="page-container"><PageTitle label={kind === 'creator' ? 'CREATOR ACCOUNT' : 'BUYER ACCOUNT'} title="Your profile starts here." subtitle="You have not saved this profile yet."/><Link className="button" to={kind === 'creator' ? '/profile' : '/profile/buyer'}>Create {kind} profile</Link><nav className="account-switch"><Link to="/account/creator">Creator account</Link><Link to="/account/buyer">Buyer account</Link></nav></main>;
  return <><PreviewAccountPage kind={kind} savedDetails={details} live {...(kind === 'creator' ? { closet: <OwnCloset/>, orders: <OwnOrders/> } : {})}/>{query.data.isAdmin && <p className="page-container">Administrator access verified for your account.</p>}</>;
}
function ProfileError({ message, retry }: { message: string; retry: () => void }) { return <main className="page-container"><p role="alert">{message}</p><button className="button" onClick={retry}>Try again</button></main>; }
export function SignOutButton() {
 const client = useQueryClient(); const navigate = useNavigate(); const [busy,setBusy] = useState(false);
 return <button className="text-link" disabled={busy} onClick={async () => { setBusy(true); await client.cancelQueries(); client.clear(); const { error } = await supabase.auth.signOut(); if (!error) await navigate({ to: '/auth', replace: true }); setBusy(false); }}>{busy ? 'Signing out…' : 'Sign out'}</button>;
}
