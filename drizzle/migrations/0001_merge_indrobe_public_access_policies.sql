DROP POLICY "Admins manage creators" ON public.creators;
DROP POLICY "Anyone can read creator storefront details" ON public.creators;
CREATE POLICY "Anyone can read creator storefront details" ON public.creators FOR SELECT TO anon USING (true);
CREATE POLICY "Signed-in users can read creator storefront details" ON public.creators FOR SELECT TO authenticated USING (true);
CREATE POLICY "Admins insert creators" ON public.creators FOR INSERT TO authenticated WITH CHECK ((select public.has_role((select auth.uid()), 'admin')));
CREATE POLICY "Admins update creators" ON public.creators FOR UPDATE TO authenticated USING ((select public.has_role((select auth.uid()), 'admin'))) WITH CHECK ((select public.has_role((select auth.uid()), 'admin')));
CREATE POLICY "Admins delete creators" ON public.creators FOR DELETE TO authenticated USING ((select public.has_role((select auth.uid()), 'admin')));

DROP POLICY "Admins manage items" ON public.items;
DROP POLICY "Anyone can read available and sold items" ON public.items;
CREATE POLICY "Anyone can read available and sold items" ON public.items FOR SELECT TO anon USING (status IN ('available', 'sold'));
CREATE POLICY "Signed-in visitors can read available and sold items" ON public.items FOR SELECT TO authenticated USING (status IN ('available', 'sold'));
CREATE POLICY "Admins insert items" ON public.items FOR INSERT TO authenticated WITH CHECK ((select public.has_role((select auth.uid()), 'admin')));
CREATE POLICY "Admins update items" ON public.items FOR UPDATE TO authenticated USING ((select public.has_role((select auth.uid()), 'admin'))) WITH CHECK ((select public.has_role((select auth.uid()), 'admin')));
CREATE POLICY "Admins delete items" ON public.items FOR DELETE TO authenticated USING ((select public.has_role((select auth.uid()), 'admin')));

DROP POLICY "Users read their own roles" ON public.user_roles;
DROP POLICY "Admins read all roles" ON public.user_roles;
CREATE POLICY "Users read their own role or admin roles" ON public.user_roles FOR SELECT TO authenticated USING (
  (select auth.uid()) = user_id
  OR (select public.has_role((select auth.uid()), 'admin'))
);