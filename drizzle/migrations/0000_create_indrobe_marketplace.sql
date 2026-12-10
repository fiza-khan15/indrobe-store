CREATE TYPE public.app_role AS ENUM ('admin');

CREATE TABLE public.profiles (
  user_id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  display_name text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, UPDATE (display_name) ON public.profiles TO authenticated;
GRANT ALL ON public.profiles TO service_role;
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Users read their own profile" ON public.profiles FOR SELECT TO authenticated USING ((select auth.uid()) = user_id);
CREATE POLICY "Users update their own profile" ON public.profiles FOR UPDATE TO authenticated USING ((select auth.uid()) = user_id) WITH CHECK ((select auth.uid()) = user_id);

CREATE TABLE public.user_roles (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  role public.app_role NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (user_id, role)
);
CREATE INDEX user_roles_user_id_idx ON public.user_roles (user_id);
GRANT SELECT ON public.user_roles TO authenticated;
GRANT ALL ON public.user_roles TO service_role;
ALTER TABLE public.user_roles ENABLE ROW LEVEL SECURITY;

CREATE TABLE public.admin_allowlist (
  email text PRIMARY KEY CHECK (email = lower(email) AND length(email) BETWEEN 6 AND 255),
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT ALL ON public.admin_allowlist TO service_role;
ALTER TABLE public.admin_allowlist ENABLE ROW LEVEL SECURITY;

CREATE OR REPLACE FUNCTION public.has_role(_user_id uuid, _role public.app_role)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.user_roles
    WHERE user_id = _user_id AND role = _role
  );
$$;
REVOKE ALL ON FUNCTION public.has_role(uuid, public.app_role) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.has_role(uuid, public.app_role) TO authenticated, service_role;
CREATE POLICY "Users read their own roles" ON public.user_roles FOR SELECT TO authenticated USING ((select auth.uid()) = user_id);
CREATE POLICY "Admins read all roles" ON public.user_roles FOR SELECT TO authenticated USING ((select public.has_role((select auth.uid()), 'admin')));

CREATE TABLE public.creators (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL CHECK (length(trim(name)) BETWEEN 1 AND 120),
  handle text NOT NULL UNIQUE CHECK (handle ~ '^[a-z0-9][a-z0-9-]{1,39}$'),
  social_link text CHECK (social_link IS NULL OR length(social_link) <= 500),
  pickup_pincode text NOT NULL CHECK (pickup_pincode ~ '^[1-9][0-9]{5}$'),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT (id, name, handle, social_link, created_at, updated_at) ON public.creators TO anon, authenticated;
GRANT INSERT (name, handle, social_link, pickup_pincode), UPDATE (name, handle, social_link, pickup_pincode), DELETE ON public.creators TO authenticated;
GRANT ALL ON public.creators TO service_role;
ALTER TABLE public.creators ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Anyone can read creator storefront details" ON public.creators FOR SELECT TO anon, authenticated USING (true);
CREATE POLICY "Admins manage creators" ON public.creators FOR ALL TO authenticated USING ((select public.has_role((select auth.uid()), 'admin'))) WITH CHECK ((select public.has_role((select auth.uid()), 'admin')));

CREATE TABLE public.creator_payouts (
  creator_id uuid PRIMARY KEY REFERENCES public.creators(id) ON DELETE CASCADE,
  method text NOT NULL CHECK (method IN ('upi', 'bank')),
  upi_id text,
  account_holder text,
  bank_name text,
  account_number text,
  ifsc text,
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT creator_payout_method_fields CHECK (
    (method = 'upi' AND upi_id IS NOT NULL AND length(trim(upi_id)) BETWEEN 3 AND 150
      AND account_holder IS NULL AND bank_name IS NULL AND account_number IS NULL AND ifsc IS NULL)
    OR
    (method = 'bank' AND upi_id IS NULL
      AND account_holder IS NOT NULL AND length(trim(account_holder)) BETWEEN 1 AND 120
      AND bank_name IS NOT NULL AND length(trim(bank_name)) BETWEEN 1 AND 120
      AND account_number IS NOT NULL AND length(trim(account_number)) BETWEEN 4 AND 40
      AND ifsc IS NOT NULL AND ifsc ~ '^[A-Za-z]{4}0[A-Za-z0-9]{6}$')
  )
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.creator_payouts TO authenticated;
GRANT ALL ON public.creator_payouts TO service_role;
ALTER TABLE public.creator_payouts ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Admins manage creator payout details" ON public.creator_payouts FOR ALL TO authenticated USING ((select public.has_role((select auth.uid()), 'admin'))) WITH CHECK ((select public.has_role((select auth.uid()), 'admin')));

CREATE TABLE public.items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  creator_id uuid NOT NULL REFERENCES public.creators(id) ON DELETE RESTRICT,
  title text NOT NULL CHECK (length(trim(title)) BETWEEN 1 AND 140),
  size text NOT NULL CHECK (length(trim(size)) BETWEEN 1 AND 40),
  condition text NOT NULL CHECK (condition IN ('New with tags', 'Like new', 'Very good', 'Good')),
  price_rupees numeric(10,2) NOT NULL CHECK (price_rupees > 0),
  weight_kg numeric(6,2) NOT NULL DEFAULT 0.50 CHECK (weight_kg > 0 AND weight_kg <= 50),
  photos text[] NOT NULL DEFAULT ARRAY[]::text[] CHECK (cardinality(photos) <= 6),
  status text NOT NULL DEFAULT 'available' CHECK (status IN ('available', 'sold')),
  checkout_reservation_token uuid,
  checkout_reservation_expires_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX items_creator_status_created_idx ON public.items (creator_id, status, created_at DESC);
GRANT SELECT (id, creator_id, title, size, condition, price_rupees, photos, status, created_at, updated_at) ON public.items TO anon, authenticated;
GRANT INSERT (creator_id, title, size, condition, price_rupees, weight_kg, photos), UPDATE (creator_id, title, size, condition, price_rupees, weight_kg, photos), DELETE ON public.items TO authenticated;
GRANT ALL ON public.items TO service_role;
ALTER TABLE public.items ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Anyone can read available and sold items" ON public.items FOR SELECT TO anon, authenticated USING (status IN ('available', 'sold'));
CREATE POLICY "Admins manage items" ON public.items FOR ALL TO authenticated USING ((select public.has_role((select auth.uid()), 'admin'))) WITH CHECK ((select public.has_role((select auth.uid()), 'admin')));

CREATE TABLE public.orders (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  item_id uuid NOT NULL REFERENCES public.items(id) ON DELETE RESTRICT,
  reservation_token uuid NOT NULL,
  buyer_name text NOT NULL CHECK (length(trim(buyer_name)) BETWEEN 1 AND 120),
  buyer_phone text NOT NULL CHECK (length(trim(buyer_phone)) BETWEEN 8 AND 25),
  buyer_address text NOT NULL CHECK (length(trim(buyer_address)) BETWEEN 10 AND 800),
  delivery_pincode text NOT NULL CHECK (delivery_pincode ~ '^[1-9][0-9]{5}$'),
  item_amount numeric(10,2) NOT NULL CHECK (item_amount > 0),
  shipping_fee numeric(10,2) NOT NULL CHECK (shipping_fee >= 0),
  shipping_courier text,
  estimated_delivery text,
  shipping_source text NOT NULL CHECK (shipping_source IN ('live', 'fallback')),
  total_amount numeric(10,2) NOT NULL CHECK (total_amount = item_amount + shipping_fee),
  commission_amount numeric(10,2) NOT NULL CHECK (commission_amount = round(item_amount * 0.125, 2)),
  creator_payout numeric(10,2) NOT NULL CHECK (creator_payout = item_amount - commission_amount),
  payment_status text NOT NULL DEFAULT 'pending' CHECK (payment_status IN ('pending', 'paid', 'failed', 'refund_pending', 'refunded')),
  order_status text CHECK (order_status IS NULL OR order_status IN ('paid', 'shipped', 'delivered', 'payout_released')),
  payout_status text NOT NULL DEFAULT 'pending' CHECK (payout_status IN ('pending', 'released')),
  razorpay_order_id text UNIQUE,
  razorpay_payment_id text UNIQUE,
  razorpay_refund_id text,
  receipt_token_hash text NOT NULL UNIQUE CHECK (receipt_token_hash ~ '^[0-9a-f]{64}$'),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX orders_item_payment_created_idx ON public.orders (item_id, payment_status, created_at DESC);
CREATE INDEX orders_status_created_idx ON public.orders (order_status, created_at DESC);
GRANT SELECT, UPDATE (order_status, payout_status) ON public.orders TO authenticated;
GRANT ALL ON public.orders TO service_role;
ALTER TABLE public.orders ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Admins read orders" ON public.orders FOR SELECT TO authenticated USING ((select public.has_role((select auth.uid()), 'admin')));
CREATE POLICY "Admins update order fulfillment" ON public.orders FOR UPDATE TO authenticated USING ((select public.has_role((select auth.uid()), 'admin'))) WITH CHECK ((select public.has_role((select auth.uid()), 'admin')));

CREATE OR REPLACE FUNCTION public.touch_updated_at()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$;
REVOKE ALL ON FUNCTION public.touch_updated_at() FROM public, anon, authenticated;
CREATE TRIGGER profiles_touch_updated_at BEFORE UPDATE ON public.profiles FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();
CREATE TRIGGER creators_touch_updated_at BEFORE UPDATE ON public.creators FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();
CREATE TRIGGER payouts_touch_updated_at BEFORE UPDATE ON public.creator_payouts FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();
CREATE TRIGGER items_touch_updated_at BEFORE UPDATE ON public.items FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();
CREATE TRIGGER orders_touch_updated_at BEFORE UPDATE ON public.orders FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();

CREATE OR REPLACE FUNCTION public.create_profile_for_auth_user()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  INSERT INTO public.profiles (user_id, display_name)
  VALUES (
    NEW.id,
    NULLIF(trim(coalesce(NEW.raw_user_meta_data ->> 'display_name', NEW.raw_user_meta_data ->> 'full_name', NEW.raw_user_meta_data ->> 'name', '')), '')
  )
  ON CONFLICT (user_id) DO NOTHING;

  IF NEW.email IS NOT NULL AND EXISTS (
    SELECT 1 FROM public.admin_allowlist WHERE email = lower(trim(NEW.email))
  ) THEN
    INSERT INTO public.user_roles (user_id, role)
    VALUES (NEW.id, 'admin')
    ON CONFLICT (user_id, role) DO NOTHING;
  END IF;

  RETURN NEW;
END;
$$;
REVOKE ALL ON FUNCTION public.create_profile_for_auth_user() FROM public, anon, authenticated;
CREATE TRIGGER on_auth_user_created_indrobe AFTER INSERT ON auth.users FOR EACH ROW EXECUTE FUNCTION public.create_profile_for_auth_user();

CREATE OR REPLACE FUNCTION public.create_guest_checkout_order(
  p_item_id uuid,
  p_buyer_name text,
  p_buyer_phone text,
  p_buyer_address text,
  p_delivery_pincode text,
  p_shipping_fee numeric,
  p_shipping_courier text,
  p_estimated_delivery text,
  p_shipping_source text,
  p_receipt_token_hash text,
  p_reservation_token uuid
)
RETURNS TABLE (
  order_id uuid,
  item_title text,
  creator_name text,
  item_photos text[],
  item_price numeric,
  shipping_fee numeric,
  total_amount numeric,
  commission_amount numeric,
  creator_payout numeric
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_item public.items%ROWTYPE;
  v_creator_name text;
  v_order_id uuid;
  v_commission numeric(10,2);
BEGIN
  IF length(trim(p_buyer_name)) NOT BETWEEN 1 AND 120
    OR length(trim(p_buyer_phone)) NOT BETWEEN 8 AND 25
    OR length(trim(p_buyer_address)) NOT BETWEEN 10 AND 800
    OR p_delivery_pincode !~ '^[1-9][0-9]{5}$'
    OR p_shipping_fee < 0
    OR p_shipping_source NOT IN ('live', 'fallback')
    OR p_receipt_token_hash !~ '^[0-9a-f]{64}$'
  THEN
    RAISE EXCEPTION 'Invalid checkout details';
  END IF;

  SELECT i.* INTO v_item
  FROM public.items AS i
  WHERE i.id = p_item_id AND i.status = 'available'
  FOR UPDATE OF i;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'ITEM_UNAVAILABLE';
  END IF;

  SELECT c.name INTO v_creator_name FROM public.creators AS c WHERE c.id = v_item.creator_id;

  UPDATE public.items AS i
  SET checkout_reservation_token = p_reservation_token,
      checkout_reservation_expires_at = now() + interval '15 minutes',
      updated_at = now()
  WHERE i.id = p_item_id
    AND i.status = 'available'
    AND (i.checkout_reservation_token IS NULL OR i.checkout_reservation_expires_at <= now());

  IF NOT FOUND THEN
    RAISE EXCEPTION 'ITEM_CHECKOUT_IN_PROGRESS';
  END IF;

  v_commission := round(v_item.price_rupees * 0.125, 2);
  INSERT INTO public.orders (
    item_id, reservation_token, buyer_name, buyer_phone, buyer_address, delivery_pincode,
    item_amount, shipping_fee, shipping_courier, estimated_delivery, shipping_source,
    total_amount, commission_amount, creator_payout, receipt_token_hash
  ) VALUES (
    p_item_id, p_reservation_token, trim(p_buyer_name), trim(p_buyer_phone), trim(p_buyer_address), trim(p_delivery_pincode),
    v_item.price_rupees, p_shipping_fee, p_shipping_courier, p_estimated_delivery, p_shipping_source,
    v_item.price_rupees + p_shipping_fee, v_commission, v_item.price_rupees - v_commission, p_receipt_token_hash
  ) RETURNING id INTO v_order_id;

  RETURN QUERY SELECT v_order_id, v_item.title, v_creator_name, v_item.photos,
    v_item.price_rupees, p_shipping_fee, v_item.price_rupees + p_shipping_fee,
    v_commission, v_item.price_rupees - v_commission;
END;
$$;
REVOKE ALL ON FUNCTION public.create_guest_checkout_order(uuid, text, text, text, text, numeric, text, text, text, text, uuid) FROM public, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.create_guest_checkout_order(uuid, text, text, text, text, numeric, text, text, text, text, uuid) TO service_role;

CREATE OR REPLACE FUNCTION public.claim_paid_order(p_order_id uuid, p_payment_id text)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_order public.orders%ROWTYPE;
BEGIN
  SELECT * INTO v_order FROM public.orders WHERE id = p_order_id FOR UPDATE;
  IF NOT FOUND THEN
    RETURN false;
  END IF;

  IF v_order.payment_status = 'paid' AND v_order.razorpay_payment_id = p_payment_id THEN
    RETURN true;
  END IF;

  IF v_order.payment_status <> 'pending' THEN
    RETURN false;
  END IF;

  UPDATE public.items
  SET status = 'sold', checkout_reservation_token = NULL, checkout_reservation_expires_at = NULL, updated_at = now()
  WHERE id = v_order.item_id
    AND status = 'available'
    AND checkout_reservation_token = v_order.reservation_token;

  IF NOT FOUND THEN
    UPDATE public.orders
    SET payment_status = 'refund_pending', razorpay_payment_id = p_payment_id, updated_at = now()
    WHERE id = p_order_id AND payment_status = 'pending';
    RETURN false;
  END IF;

  UPDATE public.orders
  SET payment_status = 'paid', order_status = 'paid', payout_status = 'pending',
      razorpay_payment_id = p_payment_id, updated_at = now()
  WHERE id = p_order_id AND payment_status = 'pending';
  RETURN true;
END;
$$;
REVOKE ALL ON FUNCTION public.claim_paid_order(uuid, text) FROM public, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.claim_paid_order(uuid, text) TO service_role;

CREATE OR REPLACE FUNCTION public.set_order_refunded(p_order_id uuid, p_refund_id text)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
BEGIN
  UPDATE public.orders
  SET payment_status = 'refunded', razorpay_refund_id = p_refund_id, updated_at = now()
  WHERE id = p_order_id AND payment_status = 'refund_pending';
  RETURN FOUND;
END;
$$;
REVOKE ALL ON FUNCTION public.set_order_refunded(uuid, text) FROM public, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.set_order_refunded(uuid, text) TO service_role;

CREATE OR REPLACE FUNCTION public.release_unpaid_checkout(p_order_id uuid)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_token uuid;
BEGIN
  UPDATE public.orders
  SET payment_status = 'failed', updated_at = now()
  WHERE id = p_order_id AND payment_status = 'pending' AND razorpay_order_id IS NULL
  RETURNING reservation_token INTO v_token;

  IF NOT FOUND THEN
    RETURN false;
  END IF;

  UPDATE public.items
  SET checkout_reservation_token = NULL, checkout_reservation_expires_at = NULL, updated_at = now()
  WHERE checkout_reservation_token = v_token AND status = 'available';
  RETURN true;
END;
$$;
REVOKE ALL ON FUNCTION public.release_unpaid_checkout(uuid) FROM public, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.release_unpaid_checkout(uuid) TO service_role;

CREATE OR REPLACE FUNCTION public.enforce_order_transition()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  IF NEW.payment_status IS DISTINCT FROM OLD.payment_status AND NOT (
    (OLD.payment_status = 'pending' AND NEW.payment_status IN ('paid', 'failed', 'refund_pending')) OR
    (OLD.payment_status = 'refund_pending' AND NEW.payment_status = 'refunded')
  ) THEN
    RAISE EXCEPTION 'Invalid payment status transition';
  END IF;

  IF NEW.order_status IS DISTINCT FROM OLD.order_status AND NOT (
    (OLD.order_status IS NULL AND NEW.order_status = 'paid' AND NEW.payment_status = 'paid') OR
    (OLD.order_status = 'paid' AND NEW.order_status = 'shipped' AND NEW.payment_status = 'paid') OR
    (OLD.order_status = 'shipped' AND NEW.order_status = 'delivered' AND NEW.payment_status = 'paid') OR
    (OLD.order_status = 'delivered' AND NEW.order_status = 'payout_released' AND NEW.payment_status = 'paid' AND NEW.payout_status = 'released')
  ) THEN
    RAISE EXCEPTION 'Invalid order status transition';
  END IF;

  IF NEW.payout_status IS DISTINCT FROM OLD.payout_status AND NOT (
    OLD.payout_status = 'pending' AND NEW.payout_status = 'released'
    AND OLD.order_status = 'delivered' AND NEW.order_status = 'payout_released'
    AND NEW.payment_status = 'paid'
  ) THEN
    RAISE EXCEPTION 'Payout can only be released after delivery';
  END IF;

  RETURN NEW;
END;
$$;
REVOKE ALL ON FUNCTION public.enforce_order_transition() FROM public, anon, authenticated;
CREATE TRIGGER orders_enforce_transition BEFORE UPDATE ON public.orders FOR EACH ROW EXECUTE FUNCTION public.enforce_order_transition();

CREATE POLICY "Admins read listing photos" ON storage.objects FOR SELECT TO authenticated USING (bucket_id = 'creator-listing-photos' AND (select public.has_role((select auth.uid()), 'admin')));
CREATE POLICY "Admins upload listing photos" ON storage.objects FOR INSERT TO authenticated WITH CHECK (bucket_id = 'creator-listing-photos' AND (select public.has_role((select auth.uid()), 'admin')));
CREATE POLICY "Admins update listing photos" ON storage.objects FOR UPDATE TO authenticated USING (bucket_id = 'creator-listing-photos' AND (select public.has_role((select auth.uid()), 'admin'))) WITH CHECK (bucket_id = 'creator-listing-photos' AND (select public.has_role((select auth.uid()), 'admin')));
CREATE POLICY "Admins delete listing photos" ON storage.objects FOR DELETE TO authenticated USING (bucket_id = 'creator-listing-photos' AND (select public.has_role((select auth.uid()), 'admin')));