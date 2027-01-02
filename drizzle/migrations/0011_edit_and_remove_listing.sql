-- Creators can edit the details of, or remove, their own piece while it is unsold and nobody is checking out.
DO $$ DECLARE c text; BEGIN
  SELECT conname INTO c FROM pg_constraint WHERE conrelid='public.items'::regclass AND contype='c' AND pg_get_constraintdef(oid) LIKE '%status%available%';
  IF c IS NOT NULL THEN EXECUTE format('ALTER TABLE public.items DROP CONSTRAINT %I', c); END IF;
  ALTER TABLE public.items ADD CONSTRAINT items_status_check CHECK (status IN ('available','sold','removed'));
END $$;

CREATE OR REPLACE FUNCTION public.update_own_listing(p_id uuid,p_title text,p_description text,p_size text,p_condition text,p_price numeric,p_weight numeric,p_note text) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_uid uuid := auth.uid(); v_creator uuid; v_rows int;
BEGIN
 IF v_uid IS NULL THEN RAISE EXCEPTION 'Sign in to edit a listing'; END IF;
 SELECT creator_id INTO v_creator FROM public.profiles WHERE user_id=v_uid AND creator_details IS NOT NULL;
 IF v_creator IS NULL THEN RAISE EXCEPTION 'Complete your creator profile first'; END IF;
 IF coalesce(length(trim(p_title)),0) NOT BETWEEN 1 AND 120 OR coalesce(length(trim(p_description)),0) NOT BETWEEN 1 AND 3000 OR coalesce(p_size,'') NOT IN ('XS','S','M','L','XL','XXL','Free size') OR coalesce(p_condition,'') NOT IN ('Like new','Good','Well loved') OR p_price IS NULL OR p_price <= 0 OR p_price > 999999.99 OR p_price <> round(p_price,2) OR p_weight IS NULL OR p_weight <= 0 OR p_weight > 100 OR coalesce(length(p_note),0)>3000 THEN RAISE EXCEPTION 'Invalid listing details'; END IF;
 UPDATE public.items SET title=trim(p_title),description=trim(p_description),size=p_size,condition=p_condition,price_rupees=p_price,weight_kg=p_weight,personal_note=coalesce(trim(p_note),''),updated_at=now()
  WHERE id=p_id AND creator_id=v_creator AND status='available' AND (checkout_reservation_expires_at IS NULL OR checkout_reservation_expires_at <= now());
 GET DIAGNOSTICS v_rows = ROW_COUNT;
 IF v_rows <> 1 THEN RAISE EXCEPTION 'LISTING_LOCKED'; END IF;
END; $$;

CREATE OR REPLACE FUNCTION public.remove_own_listing(p_id uuid) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_uid uuid := auth.uid(); v_creator uuid; v_rows int;
BEGIN
 IF v_uid IS NULL THEN RAISE EXCEPTION 'Sign in to remove a listing'; END IF;
 SELECT creator_id INTO v_creator FROM public.profiles WHERE user_id=v_uid AND creator_details IS NOT NULL;
 IF v_creator IS NULL THEN RAISE EXCEPTION 'Complete your creator profile first'; END IF;
 UPDATE public.items SET status='removed',updated_at=now()
  WHERE id=p_id AND creator_id=v_creator AND status='available' AND (checkout_reservation_expires_at IS NULL OR checkout_reservation_expires_at <= now());
 GET DIAGNOSTICS v_rows = ROW_COUNT;
 IF v_rows <> 1 THEN RAISE EXCEPTION 'LISTING_LOCKED'; END IF;
END; $$;

REVOKE ALL ON FUNCTION public.update_own_listing(uuid,text,text,text,text,numeric,numeric,text) FROM PUBLIC,anon;
REVOKE ALL ON FUNCTION public.remove_own_listing(uuid) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.update_own_listing(uuid,text,text,text,text,numeric,numeric,text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.remove_own_listing(uuid) TO authenticated;
