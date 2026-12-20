CREATE TABLE public.checkout_sessions (
 token_hash text PRIMARY KEY,
 item_id uuid NOT NULL REFERENCES public.items(id) ON DELETE CASCADE,
 reservation_token uuid NOT NULL,
 expires_at timestamptz NOT NULL,
 buyer_details jsonb,
 shipping_quote jsonb,
 created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX checkout_sessions_item_expiry_idx ON public.checkout_sessions(item_id, expires_at DESC);
GRANT ALL ON public.checkout_sessions TO service_role;
REVOKE ALL ON public.checkout_sessions FROM anon, authenticated;
ALTER TABLE public.checkout_sessions ENABLE ROW LEVEL SECURITY;
CREATE OR REPLACE FUNCTION public.reserve_item_checkout(p_item_id uuid, p_token_hash text)
RETURNS timestamptz LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE v_item public.items%ROWTYPE; v_session public.checkout_sessions%ROWTYPE; v_token uuid; v_expires timestamptz;
BEGIN
 IF p_token_hash IS NULL OR p_token_hash !~ '^[a-f0-9]{64}$' THEN RAISE EXCEPTION 'INVALID_SESSION'; END IF;
 SELECT * INTO v_item FROM public.items WHERE id = p_item_id FOR UPDATE;
 IF NOT FOUND OR v_item.status <> 'available' THEN RAISE EXCEPTION 'ITEM_UNAVAILABLE'; END IF;
 SELECT * INTO v_session FROM public.checkout_sessions WHERE token_hash = p_token_hash AND item_id = p_item_id;
 IF v_item.checkout_reservation_expires_at > now() THEN
  IF v_session.reservation_token = v_item.checkout_reservation_token AND v_session.expires_at > now() THEN RETURN v_session.expires_at; END IF;
  RAISE EXCEPTION 'ITEM_CHECKOUT_IN_PROGRESS';
 END IF;
 IF v_session.token_hash IS NOT NULL THEN RAISE EXCEPTION 'CHECKOUT_EXPIRED'; END IF;
 v_token := gen_random_uuid(); v_expires := now() + interval '15 minutes';
 UPDATE public.items SET checkout_reservation_token = v_token, checkout_reservation_expires_at = v_expires WHERE id = p_item_id;
 INSERT INTO public.checkout_sessions(token_hash,item_id,reservation_token,expires_at) VALUES(p_token_hash,p_item_id,v_token,v_expires);
 RETURN v_expires;
END; $$;
REVOKE ALL ON FUNCTION public.reserve_item_checkout(uuid,text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.reserve_item_checkout(uuid,text) TO service_role;
CREATE OR REPLACE FUNCTION public.save_guest_checkout_details(p_item_id uuid,p_token_hash text,p_details jsonb,p_quote jsonb)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE v_item public.items%ROWTYPE; v_session public.checkout_sessions%ROWTYPE;
BEGIN
 SELECT * INTO v_item FROM public.items WHERE id = p_item_id FOR UPDATE;
 SELECT * INTO v_session FROM public.checkout_sessions WHERE token_hash=p_token_hash AND item_id=p_item_id FOR UPDATE;
 IF v_session.token_hash IS NULL OR v_session.expires_at <= now() OR v_item.checkout_reservation_token IS DISTINCT FROM v_session.reservation_token OR v_item.status <> 'available' THEN RAISE EXCEPTION 'CHECKOUT_EXPIRED'; END IF;
 IF p_details IS NULL OR p_quote IS NULL OR coalesce(p_details->>'pincode','') !~ '^[1-9][0-9]{5}$' OR p_quote->>'pincode' IS DISTINCT FROM p_details->>'pincode' OR coalesce(p_quote->>'source','') NOT IN ('live','fallback') OR (p_quote->>'fee')::numeric < 0 THEN RAISE EXCEPTION 'INVALID_CHECKOUT'; END IF;
 UPDATE public.checkout_sessions SET buyer_details=p_details,shipping_quote=p_quote WHERE token_hash=p_token_hash AND item_id=p_item_id;
END; $$;
REVOKE ALL ON FUNCTION public.save_guest_checkout_details(uuid,text,jsonb,jsonb) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.save_guest_checkout_details(uuid,text,jsonb,jsonb) TO service_role;