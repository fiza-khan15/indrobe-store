-- Readable share links: /item/white-top-za_metanoia-1226 (title, creator handle, month and year; a number only if a name repeats in the same month).
ALTER TABLE public.items ADD COLUMN slug text;
CREATE UNIQUE INDEX items_slug_key ON public.items (slug) WHERE slug IS NOT NULL;
GRANT SELECT (slug) ON public.items TO anon, authenticated;

CREATE OR REPLACE FUNCTION public.make_item_slug(p_title text, p_creator uuid, p_when timestamptz)
RETURNS text LANGUAGE plpgsql SET search_path = public, pg_temp AS $$
DECLARE v_title text; v_handle text; v_base text; v_slug text; n int := 1;
BEGIN
 v_title := trim(both '-' from left(trim(both '-' from regexp_replace(lower(coalesce(p_title, '')), '[^a-z0-9]+', '-', 'g')), 40));
 IF v_title = '' THEN v_title := 'piece'; END IF;
 SELECT handle INTO v_handle FROM public.creators WHERE id = p_creator;
 v_base := v_title || '-' || coalesce(nullif(v_handle, ''), 'creator') || '-' || to_char(p_when AT TIME ZONE 'Asia/Kolkata', 'MMYY');
 v_slug := v_base;
 WHILE EXISTS (SELECT 1 FROM public.items WHERE slug = v_slug) LOOP n := n + 1; v_slug := v_base || '-' || n; END LOOP;
 RETURN v_slug;
END; $$;
REVOKE ALL ON FUNCTION public.make_item_slug(text, uuid, timestamptz) FROM PUBLIC, anon, authenticated;

-- Existing pieces get a link too (oldest first, so the earliest keeps the plain name).
DO $$ DECLARE r record; BEGIN
 FOR r IN SELECT id, title, creator_id, created_at FROM public.items WHERE slug IS NULL ORDER BY created_at, id LOOP
  UPDATE public.items SET slug = public.make_item_slug(r.title, r.creator_id, r.created_at) WHERE id = r.id;
 END LOOP;
END $$;

-- save_own_listing: same checks as before, plus the slug on first save.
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
 INSERT INTO public.items(id,creator_id,title,description,size,condition,price_rupees,weight_kg,photos,personal_note,video_path,status,slug) VALUES(p_id,v_creator,trim(p_title),trim(p_description),p_size,p_condition,p_price,p_weight,p_photos,coalesce(trim(p_note),''),p_video,'available',public.make_item_slug(trim(p_title), v_creator, now())) ON CONFLICT(id) DO NOTHING;
 IF NOT EXISTS(SELECT 1 FROM public.items WHERE id=p_id AND creator_id=v_creator) THEN RAISE EXCEPTION 'Listing could not be saved'; END IF;
 RETURN p_id;
END; $$;
REVOKE ALL ON FUNCTION public.save_own_listing(uuid,text,text,text,text,numeric,numeric,text[],text,text) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.save_own_listing(uuid,text,text,text,text,numeric,numeric,text[],text,text) TO authenticated;
