DROP POLICY "Anyone can read creator storefront details" ON public.creators;
DROP POLICY "Signed-in users can read creator storefront details" ON public.creators;

CREATE INDEX IF NOT EXISTS items_creator_id_status_idx
ON public.items (creator_id, status);

CREATE POLICY "Anyone can read creator storefront details"
ON public.creators
FOR SELECT
TO anon
USING (
  EXISTS (
    SELECT 1
    FROM public.items
    WHERE items.creator_id = creators.id
      AND items.status IN ('available', 'sold')
  )
);

CREATE POLICY "Signed-in users can read creator storefront details"
ON public.creators
FOR SELECT
TO authenticated
USING (
  EXISTS (
    SELECT 1
    FROM public.items
    WHERE items.creator_id = creators.id
      AND items.status IN ('available', 'sold')
  )
  OR (SELECT public.has_role((SELECT auth.uid()), 'admin'::public.app_role))
);