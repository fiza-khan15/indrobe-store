-- Shiprocket booking details saved on each order (filled in when the creator taps "Packed and ready").
ALTER TABLE public.orders
  ADD COLUMN IF NOT EXISTS booking_status text CHECK (booking_status IN ('booking','booked','failed')),
  ADD COLUMN IF NOT EXISTS booking_error text,
  ADD COLUMN IF NOT EXISTS shiprocket_order_id text,
  ADD COLUMN IF NOT EXISTS shiprocket_shipment_id text,
  ADD COLUMN IF NOT EXISTS awb_code text,
  ADD COLUMN IF NOT EXISTS booked_courier text,
  ADD COLUMN IF NOT EXISTS tracking_url text,
  ADD COLUMN IF NOT EXISTS booked_at timestamptz;
-- Buyers and creators must not be able to write these from the browser: orders already has no client write access.
