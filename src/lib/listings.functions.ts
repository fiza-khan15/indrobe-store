import { createServerFn } from '@tanstack/react-start';
import { z } from 'zod';
import { requireSupabaseAuth } from '@/integrations/supabase/auth-middleware';
import { listingDetailsSchema, publicItemDetails, saveListingSchema } from './listings';
import { createClient } from '@supabase/supabase-js';
import { marketplaceClient, type MarketplaceDatabase } from './marketplace-database';

export const saveOwnListing = createServerFn({ method: 'POST' }).middleware([requireSupabaseAuth]).inputValidator(input => saveListingSchema.parse(input)).handler(async ({ context, data }) => {
  const { data: id, error } = await context.supabase.rpc('save_own_listing', { p_id: data.id, p_title: data.title, p_description: data.description, p_size: data.size, p_condition: data.condition, p_price: data.price, p_weight: data.weight, p_photos: data.photos, p_note: data.note, ...(data.video ? { p_video: data.video } : {}) });
  if (error) {
    if (error.code === '42501' || error.code === 'PGRST301') throw new Error('Your sign-in has expired. Please sign in again, then save your listing.');
    if (error.code === '23514' || error.code === '22P02') throw new Error('One of your details is not accepted. Check the size, condition, price and weight.');
    throw new Error('Your listing could not be saved. Please try again in a moment.');
  }
  return { id };
});

export const getOwnListings = createServerFn({ method: 'GET' }).middleware([requireSupabaseAuth]).inputValidator(input => z.object({ before: z.uuid().optional() }).parse(input)).handler(async ({ context, data }) => {
  const profile = await context.supabase.from('profiles').select('creator_id').eq('user_id', context.userId).single();
  if (profile.error) throw new Error('Your closet could not be loaded. Please try again.');
  if (!profile.data.creator_id) return { items: [], next: null };
  let query = marketplaceClient(context.supabase).from('items').select('id,slug,title,description,size,condition,price_rupees,weight_kg,photos,personal_note,video_path,status').eq('creator_id', profile.data.creator_id).order('id', { ascending: false }).limit(24);
  if (data.before) query = query.lt('id', data.before);
  const result = await query;
  if (result.error) throw new Error('Your closet could not be loaded. Please try again.');
  const items = await Promise.all(result.data.map(async item => {
    const paths = [...item.photos, ...(item.video_path ? [item.video_path] : [])];
    const signed = paths.length ? await context.supabase.storage.from('creator-listing-photos').createSignedUrls(paths, 3600) : null;
    if (signed?.error || signed?.data.some(file => !file.signedUrl)) throw new Error('Your listing photos could not be loaded. Please try again.');
    return { ...item, photoUrls: (signed?.data ?? []).slice(0, item.photos.length).map(file => file.signedUrl ?? ''), videoUrl: item.video_path ? signed?.data.at(-1)?.signedUrl ?? null : null };
  }));
  return { items, next: result.data.length === 24 ? result.data.at(-1)?.id ?? null : null };
});

export const getPublicItem = createServerFn({ method: 'GET' })
  .inputValidator(input => z.object({ id: z.string().max(140) }).parse(input))
  .handler(async ({ data }) => {
    // A link is either the old id or the readable name (for example white-top-handle-1226).
    const byId = z.uuid().safeParse(data.id).success;
    if (!byId && !/^[a-z0-9][a-z0-9._-]{2,139}$/.test(data.id)) return null;
    const key = process.env['SUPABASE_PUBLISHABLE_KEY'];
    const url = process.env['SUPABASE_URL'];
    if (!key || !url) throw new Error('This item could not be loaded. Please try again.');
    const publicClient = createClient<MarketplaceDatabase>(url, key, {
      auth: { storage: undefined, persistSession: false, autoRefreshToken: false },
      global: { fetch: (input, init) => {
        const headers = new Headers(init?.headers);
        if (key.startsWith('sb_') && headers.get('Authorization') === `Bearer ${key}`) headers.delete('Authorization');
        headers.set('apikey', key);
        return fetch(input, { ...init, headers });
      } },
    });
    const result = await publicClient.from('items')
      .select('id,slug,title,description,size,condition,price_rupees,personal_note,status,photos,video_path')
      .eq(byId ? 'id' : 'slug', data.id).in('status', ['available', 'sold']).maybeSingle();
    if (result.error) throw new Error('This item could not be loaded. Please try again.');
    if (!result.data) return null;
    const item = result.data;
    const paths = [...item.photos, ...(item.video_path ? [item.video_path] : [])];
    // Privileged access is restricted to media referenced by this verified public item.
    // No caller-supplied storage path can be signed, and the bucket remains private.
    if (!paths.length || paths.some(path => path.split('/')[1] !== item.id)) throw new Error('This item’s photos could not be loaded. Please try again.');
    const { supabaseAdmin } = await import('@/integrations/supabase/client.server');
    const signed = await supabaseAdmin.storage.from('creator-listing-photos').createSignedUrls(paths, 3600);
    if (signed.error || signed.data.some(file => !file.signedUrl)) throw new Error('This item’s photos could not be loaded. Please try again.');
    const browserUrl = import.meta.env['VITE_SUPABASE_URL'];
    const mediaUrls = signed.data.map(file => {
      if (!file.signedUrl) throw new Error('This item’s photos could not be loaded. Please try again.');
      return browserUrl ? file.signedUrl.replace(url, browserUrl) : file.signedUrl;
    });
    const owner = await supabaseAdmin.from('items').select('creators(handle)').eq('id', item.id).maybeSingle();
    const handle = (owner.data?.creators as { handle?: string } | null)?.handle?.replace(/^@/, '').trim() || null;
    return publicItemDetails(item, mediaUrls.slice(0, item.photos.length), item.video_path ? mediaUrls.at(-1) ?? null : null, handle);
  });
const editListingSchema = z.object({ id: z.uuid() }).extend(listingDetailsSchema.shape);
function listingChangeError(error: { code?: string; message?: string }): Error {
  if (error.message?.includes('LISTING_LOCKED')) return new Error('This piece cannot be changed right now. It may be sold, or a buyer may be checking out. Try again in a few minutes.');
  if (error.code === '42501' || error.code === 'PGRST301') return new Error('Your sign-in has expired. Please sign in again and try once more.');
  if (error.code === '23514' || error.code === '22P02' || error.message?.includes('Invalid listing')) return new Error('One of your details is not accepted. Check the size, condition, price and weight.');
  return new Error('Your change could not be saved. Please try again in a moment.');
}
export const updateOwnListing = createServerFn({ method: 'POST' }).middleware([requireSupabaseAuth]).inputValidator(input => editListingSchema.parse(input)).handler(async ({ context, data }) => {
  const { error } = await context.supabase.rpc('update_own_listing', { p_id: data.id, p_title: data.title, p_description: data.description, p_size: data.size, p_condition: data.condition, p_price: data.price, p_weight: data.weight, p_note: data.note });
  if (error) throw listingChangeError(error);
  return { ok: true };
});
export const removeOwnListing = createServerFn({ method: 'POST' }).middleware([requireSupabaseAuth]).inputValidator(input => z.object({ id: z.uuid() }).parse(input)).handler(async ({ context, data }) => {
  const { error } = await context.supabase.rpc('remove_own_listing', { p_id: data.id });
  if (error) throw listingChangeError(error);
  return { ok: true };
});
