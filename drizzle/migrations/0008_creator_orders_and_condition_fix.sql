-- Already applied to the live Supabase project; kept here so a rebuilt database matches.
-- 1. The app offers 'Well loved', but the original check only allowed older labels.
ALTER TABLE public.items DROP CONSTRAINT items_condition_check;
ALTER TABLE public.items ADD CONSTRAINT items_condition_check CHECK (condition IN ('Like new', 'Good', 'Well loved'));

-- 2. Creators mark an order "Packed and ready".
ALTER TABLE public.orders ADD COLUMN packed_at timestamptz;
CREATE INDEX orders_packed_at_idx ON public.orders (packed_at) WHERE packed_at IS NOT NULL;

-- 3. A read-only list for the Indrobe owner (Supabase Table Editor): every paid order with the buyer's
--    delivery address and the creator's pickup address, so a courier can be booked by hand.
CREATE VIEW public.ready_to_ship WITH (security_invoker = true) AS
SELECT
  'IND-' || upper(left(replace(o.id::text, '-', ''), 8)) AS order_ref,
  o.created_at AS ordered_at,
  o.packed_at,
  i.title AS item,
  i.weight_kg,
  o.buyer_name,
  o.buyer_phone,
  o.buyer_address AS deliver_to,
  o.delivery_pincode,
  c.name AS creator_name,
  p.creator_details ->> 'Mobile number' AS pickup_phone,
  concat_ws(', ', p.creator_details ->> 'Complete address', p.creator_details ->> 'City', p.creator_details ->> 'State') AS pickup_address,
  c.pickup_pincode,
  o.shipping_courier,
  o.shipping_fee,
  o.creator_payout,
  o.order_status,
  o.payout_status
FROM public.orders o
JOIN public.items i ON i.id = o.item_id
JOIN public.creators c ON c.id = i.creator_id
LEFT JOIN public.profiles p ON p.creator_id = c.id
WHERE o.payment_status = 'paid'
ORDER BY o.packed_at DESC NULLS LAST, o.created_at DESC;
REVOKE ALL ON public.ready_to_ship FROM anon, authenticated;
GRANT SELECT ON public.ready_to_ship TO service_role;
