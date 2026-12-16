ALTER TABLE public.creators DROP CONSTRAINT creators_handle_check;
ALTER TABLE public.creators ADD CONSTRAINT creators_handle_check CHECK (handle ~ '^[a-z0-9._][a-z0-9._-]{0,39}$');