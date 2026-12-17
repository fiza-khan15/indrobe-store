ALTER TABLE public.items ADD COLUMN description text NOT NULL DEFAULT '', ADD COLUMN personal_note text NOT NULL DEFAULT '', ADD COLUMN video_path text;
CREATE INDEX items_creator_created_id_idx ON public.items (creator_id, created_at DESC, id DESC);
ALTER POLICY "Admins read listing photos" ON storage.objects USING (bucket_id = 'creator-listing-photos' AND ((SELECT public.has_role((SELECT auth.uid()), 'admin'::public.app_role)) OR (storage.foldername(name))[1] = (SELECT auth.uid())::text));
ALTER POLICY "Admins upload listing photos" ON storage.objects WITH CHECK (bucket_id = 'creator-listing-photos' AND ((SELECT public.has_role((SELECT auth.uid()), 'admin'::public.app_role)) OR ((storage.foldername(name))[1] = (SELECT auth.uid())::text AND EXISTS (SELECT 1 FROM public.profiles WHERE user_id = (SELECT auth.uid()) AND creator_id IS NOT NULL AND creator_details IS NOT NULL))));
ALTER POLICY "Admins delete listing photos" ON storage.objects USING (bucket_id = 'creator-listing-photos' AND ((SELECT public.has_role((SELECT auth.uid()), 'admin'::public.app_role)) OR ((storage.foldername(name))[1] = (SELECT auth.uid())::text AND NOT EXISTS (SELECT 1 FROM public.items WHERE name = ANY(photos) OR name = video_path))));
CREATE OR REPLACE FUNCTION public.save_own_listing(p_id uuid,p_title text,p_description text,p_size text,p_condition text,p_price numeric,p_weight numeric,p_photos text[],p_note text,p_video text DEFAULT NULL) RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_uid uuid := auth.uid(); v_creator uuid; v_prefix text;
BEGIN
 IF v_uid IS NULL THEN RAISE EXCEPTION 'Sign in to add a listing'; END IF;
 SELECT creator_id INTO v_creator FROM public.profiles WHERE user_id=v_uid AND creator_details IS NOT NULL;
 IF v_creator IS NULL THEN RAISE EXCEPTION 'Complete your creator profile first'; END IF;
 IF p_id IS NULL OR coalesce(length(trim(p_title)),0) NOT BETWEEN 1 AND 120 OR coalesce(length(trim(p_description)),0) NOT BETWEEN 1 AND 3000 OR coalesce(p_size,'') NOT IN ('XS','S','M','L','XL','XXL','Free size') OR coalesce(p_condition,'') NOT IN ('Like new','Good','Well loved') OR p_price IS NULL OR p_price <= 0 OR p_price > 999999.99 OR p_price <> round(p_price,2) OR p_weight IS NULL OR p_weight <= 0 OR p_weight > 100 OR coalesce(cardinality(p_photos),0) NOT BETWEEN 3 AND 6 OR coalesce(length(p_note),0)>3000 THEN RAISE EXCEPTION 'Invalid listing details'; END IF;
 IF (SELECT count(DISTINCT x) FROM unnest(p_photos) x) <> cardinality(p_photos) THEN RAISE EXCEPTION 'Use distinct photos'; END IF;
 v_prefix := v_uid::text || '/' || p_id::text || '/';
 IF EXISTS (SELECT 1 FROM unnest(p_photos) path WHERE path IS NULL OR left(path,length(v_prefix))<>v_prefix OR NOT EXISTS (SELECT 1 FROM storage.objects o WHERE o.bucket_id='creator-listing-photos' AND o.name=path AND o.metadata->>'mimetype' IN ('image/jpeg','image/png','image/webp'))) THEN RAISE EXCEPTION 'Upload your listing photos first'; END IF;
 IF p_video IS NOT NULL AND (left(p_video,length(v_prefix))<>v_prefix OR NOT EXISTS (SELECT 1 FROM storage.objects o WHERE o.bucket_id='creator-listing-photos' AND o.name=p_video AND o.metadata->>'mimetype' IN ('video/mp4','video/webm'))) THEN RAISE EXCEPTION 'Invalid listing video'; END IF;
 INSERT INTO public.items(id,creator_id,title,description,size,condition,price_rupees,weight_kg,photos,personal_note,video_path,status) VALUES(p_id,v_creator,trim(p_title),trim(p_description),p_size,p_condition,p_price,p_weight,p_photos,coalesce(trim(p_note),''),p_video,'available') ON CONFLICT(id) DO NOTHING;
 IF NOT EXISTS(SELECT 1 FROM public.items WHERE id=p_id AND creator_id=v_creator) THEN RAISE EXCEPTION 'Listing could not be saved'; END IF;
 RETURN p_id;
END; $$;
REVOKE ALL ON FUNCTION public.save_own_listing(uuid,text,text,text,text,numeric,numeric,text[],text,text) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.save_own_listing(uuid,text,text,text,text,numeric,numeric,text[],text,text) TO authenticated;