ALTER TABLE public.profiles ADD COLUMN creator_id uuid UNIQUE REFERENCES public.creators(id), ADD COLUMN creator_details jsonb, ADD COLUMN buyer_details jsonb;
DROP POLICY "Admins manage creator payout details" ON public.creator_payouts;
CREATE POLICY "Owners and admins read payout details" ON public.creator_payouts FOR SELECT TO authenticated USING (creator_id IN (SELECT p.creator_id FROM public.profiles p WHERE p.user_id = (SELECT auth.uid())) OR (SELECT public.has_role((SELECT auth.uid()), 'admin')));
CREATE POLICY "Admins insert payout details" ON public.creator_payouts FOR INSERT TO authenticated WITH CHECK ((SELECT public.has_role((SELECT auth.uid()), 'admin')));
CREATE POLICY "Admins update payout details" ON public.creator_payouts FOR UPDATE TO authenticated USING ((SELECT public.has_role((SELECT auth.uid()), 'admin'))) WITH CHECK ((SELECT public.has_role((SELECT auth.uid()), 'admin')));
CREATE POLICY "Admins delete payout details" ON public.creator_payouts FOR DELETE TO authenticated USING ((SELECT public.has_role((SELECT auth.uid()), 'admin')));
CREATE OR REPLACE FUNCTION public.save_own_profile(p_kind text, p_details jsonb, p_payout jsonb DEFAULT NULL) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_uid uuid := auth.uid(); v_creator uuid; v_handle text; v_method text;
BEGIN
 IF v_uid IS NULL THEN RAISE EXCEPTION 'Sign in to save your profile'; END IF;
 IF p_kind NOT IN ('creator','buyer') OR p_kind IS NULL OR jsonb_typeof(p_details) IS DISTINCT FROM 'object' THEN RAISE EXCEPTION 'Invalid profile'; END IF;
 IF coalesce(length(trim(p_details->>'Full name')),0) NOT BETWEEN 1 AND 120 OR coalesce(p_details->>'Email','') !~ '^[^ @]+@[^ @]+\.[^ @]+$' OR coalesce(p_details->>'Mobile number','') !~ '^[6-9][0-9]{9}$' OR coalesce(p_details->>'Pincode','') !~ '^[1-9][0-9]{5}$' OR coalesce(length(trim(p_details->>'Complete address')),0) NOT BETWEEN 1 AND 500 OR coalesce(length(trim(p_details->>'City')),0) NOT BETWEEN 1 AND 120 OR coalesce(length(trim(p_details->>'State')),0) NOT BETWEEN 1 AND 120 THEN RAISE EXCEPTION 'Enter valid contact and address details'; END IF;
 SELECT creator_id INTO v_creator FROM public.profiles WHERE user_id = v_uid FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Profile not found'; END IF;
 IF p_kind = 'creator' THEN
  v_handle := lower(ltrim(trim(p_details->>'Instagram handle (required)'), '@'));
  IF v_handle IS NULL OR v_handle !~ '^[a-z0-9._]{1,30}$' THEN RAISE EXCEPTION 'Enter a valid Instagram handle'; END IF;
  v_method := p_payout->>'Payout method';
  IF v_method IS NULL OR v_method NOT IN ('upi','bank') THEN RAISE EXCEPTION 'Choose a payout method'; END IF;
  IF v_method = 'upi' AND coalesce(p_payout->>'UPI ID','') !~ '^[^ @]+@[^ @]+$' THEN RAISE EXCEPTION 'Enter a valid UPI ID'; END IF;
  IF v_creator IS NULL THEN
   INSERT INTO public.creators(name,handle,pickup_pincode,social_link) VALUES (p_details->>'Full name',v_handle,p_details->>'Pincode','https://www.instagram.com/' || v_handle) RETURNING id INTO v_creator;
  ELSE
   UPDATE public.creators SET name = p_details->>'Full name',handle = v_handle,pickup_pincode = p_details->>'Pincode',social_link = 'https://www.instagram.com/' || v_handle WHERE id = v_creator;
  END IF;
  INSERT INTO public.creator_payouts(creator_id,method,upi_id,account_holder,bank_name,account_number,ifsc) VALUES(v_creator,v_method,CASE WHEN v_method='upi' THEN p_payout->>'UPI ID' END,CASE WHEN v_method='bank' THEN p_payout->>'Account holder name' END,CASE WHEN v_method='bank' THEN p_payout->>'Bank name' END,CASE WHEN v_method='bank' THEN p_payout->>'Account number' END,CASE WHEN v_method='bank' THEN upper(p_payout->>'IFSC code') END)
  ON CONFLICT (creator_id) DO UPDATE SET method=excluded.method,upi_id=excluded.upi_id,account_holder=excluded.account_holder,bank_name=excluded.bank_name,account_number=excluded.account_number,ifsc=excluded.ifsc;
  UPDATE public.profiles SET display_name=p_details->>'Full name',creator_id=v_creator,creator_details=p_details - ARRAY['UPI ID','Payout method','Account holder name','Bank name','Account number','IFSC code'] WHERE user_id=v_uid;
 ELSE
  UPDATE public.profiles SET display_name=p_details->>'Full name',buyer_details=p_details - ARRAY['UPI ID','Payout method','Account holder name','Bank name','Account number','IFSC code'] WHERE user_id=v_uid;
 END IF;
END; $$;
REVOKE ALL ON FUNCTION public.save_own_profile(text,jsonb,jsonb) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.save_own_profile(text,jsonb,jsonb) TO authenticated;
REVOKE UPDATE ON public.profiles FROM authenticated;
GRANT UPDATE(display_name) ON public.profiles TO authenticated;