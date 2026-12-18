import { createServerFn } from '@tanstack/react-start';
import { z } from 'zod';
import { requireSupabaseAuth } from '@/integrations/supabase/auth-middleware';
import { saveListingSchema } from './listings';

export const saveOwnListing = createServerFn({ method: 'POST' }).middleware([requireSupabaseAuth]).inputValidator(input => saveListingSchema.parse(input)).handler(async ({ context, data }) => {
  const { data: id, error } = await context.supabase.rpc('save_own_listing', { p_id: data.id, p_title: data.title, p_description: data.description, p_size: data.size, p_condition: data.condition, p_price: data.price, p_weight: data.weight, p_photos: data.photos, p_note: data.note, ...(data.video ? { p_video: data.video } : {}) });
  if (error) throw new Error('Your listing could not be saved. Check your details and try again.');
  return { id };
});

export const getOwnListings = createServerFn({ method: 'GET' }).middleware([requireSupabaseAuth]).inputValidator(input => z.object({ before: z.uuid().optional() }).parse(input)).handler(async ({ context, data }) => {
  const profile = await context.supabase.from('profiles').select('creator_id').eq('user_id', context.userId).single();
  if (profile.error) throw new Error('Your closet could not be loaded. Please try again.');
  if (!profile.data.creator_id) return { items: [], next: null };
  let query = context.supabase.from('items').select('id,title,description,size,condition,price_rupees,weight_kg,photos,personal_note,video_path,status').eq('creator_id', profile.data.creator_id).order('id', { ascending: false }).limit(24);
  if (data.before) query = query.lt('id', data.before);
  const result = await query;
  if (result.error) throw new Error('Your closet could not be loaded. Please try again.');
  const items = await Promise.all(result.data.map(async item => {
    const paths = [...item.photos, ...(item.video_path ? [item.video_path] : [])];
    const signed = paths.length ? await context.supabase.storage.from('creator-listing-photos').createSignedUrls(paths, 900) : null;
    if (signed?.error || signed?.data.some(file => !file.signedUrl)) throw new Error('Your listing photos could not be loaded. Please try again.');
    return { ...item, photoUrls: (signed?.data ?? []).slice(0, item.photos.length).map(file => file.signedUrl ?? ''), videoUrl: item.video_path ? signed?.data.at(-1)?.signedUrl ?? null : null };
  }));
  return { items, next: result.data.length === 24 ? result.data.at(-1)?.id ?? null : null };
});