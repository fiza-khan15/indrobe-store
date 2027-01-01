import { createServerFn } from '@tanstack/react-start';
import { z } from 'zod';
import { requireSupabaseAuth } from '@/integrations/supabase/auth-middleware';
import type { SupabaseClient } from '@supabase/supabase-js';
import type { Database } from '@/integrations/supabase/types';
import type { CreatorOrder } from './creator-orders.server';

export type { CreatorOrder };

async function ownCreatorId(supabase: SupabaseClient<Database>, userId: string): Promise<string | null> {
  const profile = await supabase.from('profiles').select('creator_id').eq('user_id', userId).single();
  if (profile.error) throw new Error('Your account could not be checked. Please try again.');
  return profile.data.creator_id;
}

export const getOwnOrders = createServerFn({ method: 'GET' }).middleware([requireSupabaseAuth]).handler(async ({ context }): Promise<CreatorOrder[]> => {
  const creatorId = await ownCreatorId(context.supabase, context.userId);
  if (!creatorId) return [];
  const { listCreatorOrders, makeCreatorOrdersDb } = await import('./creator-orders.server');
  return listCreatorOrders(await makeCreatorOrdersDb(), creatorId);
});

export const markOwnOrderPacked = createServerFn({ method: 'POST' }).middleware([requireSupabaseAuth]).inputValidator(input => z.object({ orderId: z.uuid() }).parse(input)).handler(async ({ context, data }) => {
  const creatorId = await ownCreatorId(context.supabase, context.userId);
  if (!creatorId) throw new Error('Only creators can update orders.');
  const { markOrderPacked, makeCreatorOrdersDb } = await import('./creator-orders.server');
  const result = await markOrderPacked(await makeCreatorOrdersDb(), creatorId, data.orderId);
  if (result === 'not_found') throw new Error('This order could not be found in your account.');
  // Packing also books the courier. A repeat tap on an already-packed order simply tries the booking again.
  const { bookOrderForCreator, makeOrderBookingDb } = await import('./order-booking.server');
  const booking = await bookOrderForCreator(await makeOrderBookingDb(), creatorId, data.orderId);
  return { packed: true, booking };
});
