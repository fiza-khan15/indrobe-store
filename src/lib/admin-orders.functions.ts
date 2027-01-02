import { createServerFn } from '@tanstack/react-start';
import { z } from 'zod';
import { requireSupabaseAuth } from '@/integrations/supabase/auth-middleware';
import type { AdminOrder } from './admin-orders.server';

export type { AdminOrder };

async function requireAdmin(context: { supabase: { rpc: (fn: 'has_role', args: { _user_id: string; _role: 'admin' }) => PromiseLike<{ data: boolean | null; error: unknown }> }; userId: string }) {
  const roles = await context.supabase.rpc('has_role', { _user_id: context.userId, _role: 'admin' });
  if (roles.error) throw new Error('Your access could not be checked. Please try again.');
  if (roles.data !== true) throw new Error('This page is only for the Indrobe team.');
}

export const getAdminStatus = createServerFn({ method: 'GET' }).middleware([requireSupabaseAuth]).handler(async ({ context }) => {
  const roles = await context.supabase.rpc('has_role', { _user_id: context.userId, _role: 'admin' });
  if (roles.error) throw new Error('Your access could not be checked. Please try again.');
  return { isAdmin: roles.data === true };
});

export const getAdminOrders = createServerFn({ method: 'GET' }).middleware([requireSupabaseAuth]).handler(async ({ context }): Promise<AdminOrder[]> => {
  await requireAdmin(context);
  const { listAdminOrders, makeAdminOrdersDb } = await import('./admin-orders.server');
  return listAdminOrders(await makeAdminOrdersDb());
});

const orderInput = (input: unknown) => z.object({ orderId: z.uuid() }).parse(input);

export const adminRetryCourier = createServerFn({ method: 'POST' }).middleware([requireSupabaseAuth]).inputValidator(orderInput).handler(async ({ context, data }) => {
  await requireAdmin(context);
  const { bookOrderAsAdmin, makeOrderBookingDb } = await import('./order-booking.server');
  return { booking: await bookOrderAsAdmin(await makeOrderBookingDb(), data.orderId) };
});

export const adminMarkDelivered = createServerFn({ method: 'POST' }).middleware([requireSupabaseAuth]).inputValidator(orderInput).handler(async ({ context, data }) => {
  await requireAdmin(context);
  const { markDelivered, makeAdminOrdersDb } = await import('./admin-orders.server');
  if (await markDelivered(await makeAdminOrdersDb(), data.orderId) === 'not_allowed') throw new Error('This order cannot be marked delivered right now. It must be paid and packed.');
  return { ok: true };
});

export const adminMarkPayoutSent = createServerFn({ method: 'POST' }).middleware([requireSupabaseAuth]).inputValidator(orderInput).handler(async ({ context, data }) => {
  await requireAdmin(context);
  const { markPayoutSent, makeAdminOrdersDb } = await import('./admin-orders.server');
  if (await markPayoutSent(await makeAdminOrdersDb(), data.orderId) === 'not_allowed') throw new Error('The payout can only be marked sent after the order is delivered, and only once.');
  return { ok: true };
});
