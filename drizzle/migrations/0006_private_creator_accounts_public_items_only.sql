DROP POLICY IF EXISTS "Anyone can read creator storefront details" ON public.creators;
DROP POLICY IF EXISTS "Signed-in users can read creator storefront details" ON public.creators;
REVOKE SELECT ON public.creators FROM anon;
CREATE POLICY "Owners and admins read creators" ON public.creators FOR SELECT TO authenticated USING (id IN (SELECT creator_id FROM public.profiles WHERE user_id = (SELECT auth.uid())) OR (SELECT public.has_role((SELECT auth.uid()), 'admin')));
REVOKE SELECT ON public.items FROM anon, authenticated;
GRANT SELECT (id,creator_id,title,description,size,condition,price_rupees,weight_kg,photos,personal_note,video_path,status,created_at,updated_at) ON public.items TO anon, authenticated;
GRANT SELECT ON public.creators TO authenticated;
GRANT ALL ON public.creators, public.items TO service_role;