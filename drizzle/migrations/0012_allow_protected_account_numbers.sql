-- Bank account numbers are now saved scrambled (AES-GCM, "enc:v1:..."), which is longer than a plain number.
DO $$ DECLARE c text; BEGIN
  SELECT conname INTO c FROM pg_constraint WHERE conrelid='public.creator_payouts'::regclass AND contype='c' AND pg_get_constraintdef(oid) LIKE '%account_number%';
  IF c IS NOT NULL THEN EXECUTE format('ALTER TABLE public.creator_payouts DROP CONSTRAINT %I', c); END IF;
  ALTER TABLE public.creator_payouts ADD CONSTRAINT creator_payouts_method_fields_check CHECK (
    (method = 'upi' AND upi_id IS NOT NULL AND length(trim(upi_id)) BETWEEN 3 AND 150 AND account_holder IS NULL AND bank_name IS NULL AND account_number IS NULL AND ifsc IS NULL)
    OR (method = 'bank' AND upi_id IS NULL AND account_holder IS NOT NULL AND length(trim(account_holder)) BETWEEN 1 AND 120 AND bank_name IS NOT NULL AND length(trim(bank_name)) BETWEEN 1 AND 120
        AND account_number IS NOT NULL AND length(trim(account_number)) BETWEEN 4 AND 200 AND ifsc IS NOT NULL AND ifsc ~ '^[A-Za-z]{4}0[A-Za-z0-9]{6}$'));
END $$;
