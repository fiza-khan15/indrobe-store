import type { SupabaseClient } from '@supabase/supabase-js';
import type { Database } from '@/integrations/supabase/types';

/** Columns used by the merged marketplace deployment, separate from Cloud-generated types.
 * This contract does not create columns: a deployment must have its marketplace migrations applied.
 */
type ListingColumns = { slug: string | null };
type ShipmentColumns = {
  packed_at: string | null;
  booking_status: string | null;
  booking_error: string | null;
  shiprocket_order_id: string | null;
  shiprocket_shipment_id: string | null;
  awb_code: string | null;
  booked_courier: string | null;
  tracking_url: string | null;
  booked_at: string | null;
};
type ExtendTable<T extends { Row: object; Insert: object; Update: object }, Columns> =
  Omit<T, 'Row' | 'Insert' | 'Update'> & {
    Row: T['Row'] & Columns;
    Insert: T['Insert'] & Partial<Columns>;
    Update: T['Update'] & Partial<Columns>;
  };
export type MarketplaceDatabase = Omit<Database, 'public'> & {
  public: Omit<Database['public'], 'Tables'> & {
    Tables: Omit<Database['public']['Tables'], 'items' | 'orders'> & {
      items: ExtendTable<Database['public']['Tables']['items'], ListingColumns>;
      orders: ExtendTable<Database['public']['Tables']['orders'], ShipmentColumns>;
    };
  };
};

/** Type-only adaptation: keeps the same verified session, fetch transport and access rules. */
export function marketplaceClient(client: SupabaseClient<Database>): SupabaseClient<MarketplaceDatabase> {
  return client as unknown as SupabaseClient<MarketplaceDatabase>;
}
