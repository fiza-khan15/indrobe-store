import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from '@tanstack/react-router';
import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useServerFn } from '@tanstack/react-start';
import { ArrowRight, Plus, Upload } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import { getOwnProfiles } from '@/lib/profiles.functions';
import { getOwnListings, removeOwnListing, saveOwnListing, updateOwnListing } from '@/lib/listings.functions';
import { prepareImage } from '@/lib/image-resize';
import { listingConditions, listingDetailsSchema, listingSizes, validateMedia } from '@/lib/listings';
import { SignInPage, useAccountAuth } from './account-auth';
import { PageTitle } from './indrobe';

function LocalPhoto({ file }: { file: File }) {
  const [url, setUrl] = useState('');
  useEffect(() => { const next = URL.createObjectURL(file); setUrl(next); return () => URL.revokeObjectURL(next); }, [file]);
  return url ? <img src={url} width={180} height={240} alt={file.name} className="outfit-photo"/> : null;
}
export function ConnectedListingPage() {
  const { user, ready } = useAccountAuth();
  if (!ready) return <main className="page-container"><p role="status">Loading your account…</p></main>;
  if (!user) return <SignInPage kind="creator"/>;
  return <CreatorListingEditor/>;
}
function CreatorListingEditor() {
  const { user } = useAccountAuth();
  const fetchProfiles = useServerFn(getOwnProfiles);
  const query = useQuery({ queryKey: ['own-profiles', user?.id], queryFn: () => fetchProfiles(), retry: false });
  if (query.isPending) return <main className="page-container"><p role="status">Checking your creator profile…</p></main>;
  if (query.isError) return <main className="page-container"><p role="alert">{query.error.message}</p><button className="button" onClick={() => void query.refetch()}>Try again</button></main>;
  if (!query.data.creator) return <main className="page-container"><PageTitle label="BEFORE YOU LIST" title="Complete your creator profile." subtitle="Add your pickup and payout details before listing your first piece."/><Link className="button" to="/profile">Create creator profile</Link></main>;
  return <ListingForm/>;
}
function ListingForm() {
  const { user } = useAccountAuth(); const save = useServerFn(saveOwnListing); const client = useQueryClient(); const navigate = useNavigate();
  const [photos, setPhotos] = useState<File[]>([]); const [video, setVideo] = useState<File | null>(null); const [message, setMessage] = useState('');
  const job = useRef<{ id: string; uploaded: Map<File, string> } | null>(null);
  const mutation = useMutation({
    mutationFn: async (details: ReturnType<typeof listingDetailsSchema.parse>) => {
      if (!user) throw new Error('Sign in to add your listing.');
      const mediaError = validateMedia(photos, video); if (mediaError) throw new Error(mediaError);
      job.current ??= { id: crypto.randomUUID(), uploaded: new Map() };
      const current = job.current;
      for (const file of [...photos, ...(video ? [video] : [])]) {
        if (current.uploaded.has(file)) continue;
        const isPhoto = file !== video;
        const prepared = isPhoto ? await prepareImage(file) : { blob: file as Blob, type: file.type, extension: file.type.split('/')[1] ?? 'mp4' };
        const path = `${user.id}/${current.id}/${crypto.randomUUID()}.${prepared.extension}`;
        const result = await supabase.storage.from('creator-listing-photos').upload(path, prepared.blob, { contentType: prepared.type, upsert: false });
        if (result.error) throw new Error('An upload failed. Your details are kept; please try saving again.');
        current.uploaded.set(file, path);
      }
      return save({ data: { ...details, id: current.id, photos: photos.map(file => current.uploaded.get(file)!), video: video ? current.uploaded.get(video)! : null } });
    },
    onSuccess: async () => { job.current = null; await client.invalidateQueries({ queryKey: ['own-listings'] }); await navigate({ to: '/account/creator' }); },
  });
  function clearUploads() {
    const old = job.current; job.current = null;
    if (old?.uploaded.size) void supabase.storage.from('creator-listing-photos').remove([...old.uploaded.values()]);
  }
  return <main className="page-container"><PageTitle label="YOUR CLOSET, REIMAGINED" title="Add a listing" subtitle="A few details to help your piece find its next person."/><div className="form-layout"><form className="panel" onSubmit={event => {
    event.preventDefault(); setMessage(''); const form = new FormData(event.currentTarget);
    const parsed = listingDetailsSchema.safeParse(Object.fromEntries(form));
    const error = validateMedia(photos, video);
    if (!parsed.success || error) { setMessage(error ?? parsed.error?.issues[0]?.message ?? 'Check your details.'); return; }
    mutation.mutate(parsed.data);
  }}><fieldset className="listing-fields" disabled={mutation.isPending}><div className="panel-heading"><span className="step-number">01</span><div><h2>Show your piece</h2><p>Add at least 3 photos, up to 6. Include one of you wearing it.</p></div></div><label className="upload-zone"><Upload size={26}/><strong>Add your photos</strong><span>JPG, PNG or WEBP · Up to 25 MB each (we shrink them for you)</span><input aria-label="Add your photos" type="file" accept="image/jpeg,image/png,image/webp" multiple onChange={event => { const files = Array.from(event.target.files ?? []); if (photos.length + files.length > 6) { setMessage('You can add up to 6 photos. Remove a photo before adding more.'); event.target.value = ''; return; } clearUploads(); setPhotos(previous => [...previous, ...files]); setMessage(''); event.target.value = ''; }}/></label><div className="listing-photo-grid">{photos.map((file, index) => <div key={`${file.name}-${index}`}><LocalPhoto file={file}/><button className="text-link" type="button" onClick={() => { clearUploads(); setPhotos(previous => previous.filter((_, i) => i !== index)); }}>Remove photo {index + 1}</button></div>)}</div><p className="account-copy" role="status">{photos.length} of 6 photos selected</p><label className="field video-field"><span>Video <small>Optional · MP4 or WEBM, up to 10 MB</small></span><input aria-label="Video" type="file" accept="video/mp4,video/webm" onChange={event => { clearUploads(); setVideo(event.target.files?.[0] ?? null); }}/></label><div className="panel-heading spaced"><span className="step-number">02</span><div><h2>Tell its story</h2><p>The details that make this piece yours.</p></div></div><div className="form-grid"><label className="field wide"><span>Title</span><input name="title" required maxLength={120} placeholder="e.g. Terracotta linen midi dress"/></label><label className="field wide"><span>Description</span><textarea name="description" required maxLength={3000} rows={3} placeholder="Tell us about the fabric, fit, and any signs of wear."/></label><label className="field"><span>Size</span><select name="size" required defaultValue=""><option value="" disabled>Select size</option>{listingSizes.map(size => <option key={size}>{size}</option>)}</select></label><label className="field"><span>Condition</span><select name="condition" required defaultValue=""><option value="" disabled>Select condition</option>{listingConditions.map(condition => <option key={condition}>{condition}</option>)}</select></label><label className="field"><span>Price (₹)</span><input name="price" type="number" required min="0.01" max="999999.99" step="0.01"/></label><label className="field"><span>Weight (kg)</span><input name="weight" type="number" required min="0.01" max="100" step="0.01" defaultValue="0.5"/></label><label className="field wide"><span>Personal note <small>Optional</small></span><textarea name="note" maxLength={3000} rows={3} placeholder="A memory, styling tip, or something you’d like to share."/></label></div><div className="form-actions"><span>Saved pieces will appear in your creator account.</span><button className="button" type="submit">{mutation.isPending ? 'Uploading and saving…' : 'Save listing'}<ArrowRight size={17}/></button></div></fieldset>{(message || mutation.error) && <p className="notice" role="alert">{message || mutation.error?.message}</p>}</form><aside className="side-note"><p className="eyebrow">A LITTLE GUIDANCE</p><h2>Let it shine.</h2><p>Natural light, a clear background, and a photo of you wearing the piece help tell the whole story.</p><div className="side-divider"/><p>Copy each piece’s public link from My listings to share with your followers. Your creator account stays private. Shipping, payments, and orders remain previews.</p></aside></div></main>;
}

function ItemLinks({ id, slug }: { id: string; slug: string | null }) {
  const ref = slug ?? id;
  const [message, setMessage] = useState(''); const [fallback, setFallback] = useState('');
  return <div className="item-share"><Link to="/item/$itemId" params={{ itemId: ref }} className="text-link">View public item <ArrowRight size={15}/></Link><button className="outline-button" type="button" onClick={async () => {
    const url = new URL(`/item/${ref}`, window.location.origin).href;
    try { await navigator.clipboard.writeText(url); setMessage('Link copied'); setFallback(''); }
    catch { setFallback(url); setMessage('Copy the link below to share this piece.'); }
  }}>Copy link</button>{message && <p role="status" className="account-copy">{message}</p>}{fallback && <label className="field wide"><span>Public item link</span><input readOnly value={fallback} onFocus={event => event.currentTarget.select()}/></label>}</div>;
}

type ClosetItem = { id: string; title: string; description: string; size: string; condition: string; price_rupees: number; weight_kg: number; personal_note: string; status: string };
function ManageListing({ item }: { item: ClosetItem }) {
  const client = useQueryClient(); const update = useServerFn(updateOwnListing); const remove = useServerFn(removeOwnListing);
  const [editing, setEditing] = useState(false); const [confirming, setConfirming] = useState(false); const [message, setMessage] = useState('');
  const done = () => client.invalidateQueries({ queryKey: ['own-listings'] });
  const save = useMutation({ mutationFn: (details: ReturnType<typeof listingDetailsSchema.parse>) => update({ data: { ...details, id: item.id } }), onSuccess: async () => { setEditing(false); await done(); } });
  const del = useMutation({ mutationFn: () => remove({ data: { id: item.id } }), onSuccess: done });
  if (item.status !== 'available') return null;
  return <div className="manage-listing">
    {!editing && !confirming && <div className="item-share"><button type="button" className="outline-button" onClick={() => { setMessage(''); setEditing(true); }}>Edit details</button><button type="button" className="outline-button" onClick={() => { setMessage(''); setConfirming(true); }}>Remove listing</button></div>}
    {confirming && <div><p className="account-copy">Remove “{item.title}” from sale? Buyers will no longer be able to open its link.</p><div className="item-share"><button type="button" className="button" disabled={del.isPending} onClick={() => del.mutate()}>{del.isPending ? 'Removing…' : 'Yes, remove it'}</button><button type="button" className="outline-button" onClick={() => setConfirming(false)}>Keep it</button></div></div>}
    {editing && <form className="panel" onSubmit={event => {
      event.preventDefault(); setMessage('');
      const parsed = listingDetailsSchema.safeParse(Object.fromEntries(new FormData(event.currentTarget)));
      if (!parsed.success) { setMessage(parsed.error.issues[0]?.message ?? 'Check your details.'); return; }
      save.mutate(parsed.data);
    }}><fieldset className="listing-fields" disabled={save.isPending}>
      <label className="field wide"><span>Title</span><input name="title" required maxLength={120} defaultValue={item.title}/></label>
      <label className="field wide"><span>Description</span><textarea name="description" required maxLength={3000} rows={3} defaultValue={item.description}/></label>
      <label className="field"><span>Size</span><select name="size" required defaultValue={item.size}>{listingSizes.map(size => <option key={size}>{size}</option>)}</select></label>
      <label className="field"><span>Condition</span><select name="condition" required defaultValue={item.condition}>{listingConditions.map(c => <option key={c}>{c}</option>)}</select></label>
      <label className="field"><span>Price (₹)</span><input name="price" type="number" required min="1" max="999999.99" step="0.01" defaultValue={Number(item.price_rupees)}/></label>
      <label className="field"><span>Weight (kg)</span><input name="weight" type="number" required min="0.01" max="50" step="0.01" defaultValue={Number(item.weight_kg)}/></label>
      <label className="field wide"><span>Personal note <small>Optional</small></span><textarea name="note" maxLength={3000} rows={3} defaultValue={item.personal_note}/></label>
      <p className="account-copy">To change photos, remove this listing and add it again.</p>
      <div className="form-actions"><button className="button" type="submit">{save.isPending ? 'Saving…' : 'Save changes'}</button><button type="button" className="outline-button" onClick={() => setEditing(false)}>Cancel</button></div>
    </fieldset></form>}
    {(message || save.isError || del.isError) && <p role="alert" className="notice">{message || save.error?.message || del.error?.message}</p>}
  </div>;
}

export function OwnCloset() {
  const { user } = useAccountAuth(); const fetchListings = useServerFn(getOwnListings);
  const query = useInfiniteQuery({ queryKey: ['own-listings', user?.id], initialPageParam: null as string | null, queryFn: ({ pageParam }) => fetchListings({ data: pageParam ? { before: pageParam } : {} }), getNextPageParam: page => page.next ?? undefined, retry: false, staleTime: 0, refetchInterval: 12 * 60 * 1000 });
  const items = query.data?.pages.flatMap(page => page.items) ?? [];
  return <section className="panel"><div className="account-heading"><h2>My listings</h2><Link className="text-link" to="/listings/new">Add Listing <Plus size={15}/></Link></div>{query.isPending ? <p role="status">Loading your listings…</p> : query.isError ? <><p role="alert">{query.error.message}</p><button className="outline-button" onClick={() => void query.refetch()}>Try again</button></> : <>{!items.length && <p className="account-copy">No listings yet. Add your first piece to start your closet.</p>}{items.map(item => <article className="saved-listing" key={item.id}><span className="status-tag">{item.status === 'sold' ? 'Sold' : 'Available'}</span><h3>{item.title}</h3><p className="account-copy">Size {item.size} · {item.condition} · ₹{Number(item.price_rupees).toLocaleString('en-IN')}</p><div className="listing-photo-grid">{item.photoUrls.map((url, index) => <img key={url} src={url} alt={`${item.title}, photo ${index + 1}`} width={180} height={240} loading="lazy" className="outfit-photo"/>)}</div><p className="account-copy">{item.description}</p>{item.personal_note && <p className="account-copy">Personal note: {item.personal_note}</p>}{item.videoUrl && <video controls preload="none" src={item.videoUrl} aria-label={`${item.title} video`} className="listing-video"/>}<ItemLinks id={item.id} slug={item.slug}/><ManageListing item={item}/></article>)}{query.hasNextPage && <button className="outline-button" disabled={query.isFetchingNextPage} onClick={() => void query.fetchNextPage()}>{query.isFetchingNextPage ? 'Loading…' : 'Load more listings'}</button>}</>}</section>;
}