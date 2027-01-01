export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type Database = {
  // Allows to automatically instantiate createClient with right options
  // instead of createClient<Database, { PostgrestVersion: 'XX' }>(URL, KEY)
  __InternalSupabase: {
    PostgrestVersion: "17.1"
  }
  public: {
    Tables: {
      admin_allowlist: {
        Row: {
          created_at: string
          email: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          email: string
        }
        Update: {
          created_at?: string
          email?: string
        }
        Relationships: []
      }
      checkout_sessions: {
        Row: {
          buyer_details: Json | null
          created_at: string
          expires_at: string
          item_id: string
          reservation_token: string
          shipping_quote: Json | null
          token_hash: string
        }
        ComputedFields: never
        Insert: {
          buyer_details?: Json | null
          created_at?: string
          expires_at: string
          item_id: string
          reservation_token: string
          shipping_quote?: Json | null
          token_hash: string
        }
        Update: {
          buyer_details?: Json | null
          created_at?: string
          expires_at?: string
          item_id?: string
          reservation_token?: string
          shipping_quote?: Json | null
          token_hash?: string
        }
        Relationships: [
          {
            foreignKeyName: "checkout_sessions_item_id_fkey"
            columns: ["item_id"]
            isOneToOne: false
            referencedRelation: "items"
            referencedColumns: ["id"]
          },
        ]
      }
      creator_payouts: {
        Row: {
          account_holder: string | null
          account_number: string | null
          bank_name: string | null
          creator_id: string
          ifsc: string | null
          method: string
          updated_at: string
          upi_id: string | null
        }
        ComputedFields: never
        Insert: {
          account_holder?: string | null
          account_number?: string | null
          bank_name?: string | null
          creator_id: string
          ifsc?: string | null
          method: string
          updated_at?: string
          upi_id?: string | null
        }
        Update: {
          account_holder?: string | null
          account_number?: string | null
          bank_name?: string | null
          creator_id?: string
          ifsc?: string | null
          method?: string
          updated_at?: string
          upi_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "creator_payouts_creator_id_fkey"
            columns: ["creator_id"]
            isOneToOne: true
            referencedRelation: "creators"
            referencedColumns: ["id"]
          },
        ]
      }
      creators: {
        Row: {
          created_at: string
          handle: string
          id: string
          name: string
          pickup_pincode: string
          social_link: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          handle: string
          id?: string
          name: string
          pickup_pincode: string
          social_link?: string | null
          updated_at?: string
        }
        Update: {
          created_at?: string
          handle?: string
          id?: string
          name?: string
          pickup_pincode?: string
          social_link?: string | null
          updated_at?: string
        }
        Relationships: []
      }
      items: {
        Row: {
          checkout_reservation_expires_at: string | null
          checkout_reservation_token: string | null
          condition: string
          created_at: string
          creator_id: string
          description: string
          id: string
          personal_note: string
          photos: string[]
          price_rupees: number
          size: string
          slug: string | null
          status: string
          title: string
          updated_at: string
          video_path: string | null
          weight_kg: number
        }
        ComputedFields: never
        Insert: {
          checkout_reservation_expires_at?: string | null
          checkout_reservation_token?: string | null
          condition: string
          created_at?: string
          creator_id: string
          description?: string
          id?: string
          personal_note?: string
          photos?: string[]
          price_rupees: number
          size: string
          slug: string | null
          status?: string
          title: string
          updated_at?: string
          video_path?: string | null
          weight_kg?: number
        }
        Update: {
          checkout_reservation_expires_at?: string | null
          checkout_reservation_token?: string | null
          condition?: string
          created_at?: string
          creator_id?: string
          description?: string
          id?: string
          personal_note?: string
          photos?: string[]
          price_rupees?: number
          size?: string
          slug?: string | null
          status?: string
          title?: string
          updated_at?: string
          video_path?: string | null
          weight_kg?: number
        }
        Relationships: [
          {
            foreignKeyName: "items_creator_id_fkey"
            columns: ["creator_id"]
            isOneToOne: false
            referencedRelation: "creators"
            referencedColumns: ["id"]
          },
        ]
      }
      orders: {
        Row: {
          buyer_address: string
          buyer_name: string
          buyer_phone: string
          commission_amount: number
          created_at: string
          creator_payout: number
          delivery_pincode: string
          estimated_delivery: string | null
          id: string
          item_amount: number
          item_id: string
          order_status: string | null
          payment_status: string
          payout_status: string
          packed_at: string | null
          booking_status: string | null
          booking_error: string | null
          shiprocket_order_id: string | null
          shiprocket_shipment_id: string | null
          awb_code: string | null
          booked_courier: string | null
          tracking_url: string | null
          booked_at: string | null
          razorpay_order_id: string | null
          razorpay_payment_id: string | null
          razorpay_refund_id: string | null
          receipt_token_hash: string
          reservation_token: string
          shipping_courier: string | null
          shipping_fee: number
          shipping_source: string
          total_amount: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          buyer_address: string
          buyer_name: string
          buyer_phone: string
          commission_amount: number
          created_at?: string
          creator_payout: number
          delivery_pincode: string
          estimated_delivery?: string | null
          id?: string
          item_amount: number
          item_id: string
          order_status?: string | null
          payment_status?: string
          payout_status?: string
          packed_at?: string | null
          booking_status?: string | null
          booking_error?: string | null
          shiprocket_order_id?: string | null
          shiprocket_shipment_id?: string | null
          awb_code?: string | null
          booked_courier?: string | null
          tracking_url?: string | null
          booked_at?: string | null
          razorpay_order_id?: string | null
          razorpay_payment_id?: string | null
          razorpay_refund_id?: string | null
          receipt_token_hash: string
          reservation_token: string
          shipping_courier?: string | null
          shipping_fee: number
          shipping_source: string
          total_amount: number
          updated_at?: string
        }
        Update: {
          buyer_address?: string
          buyer_name?: string
          buyer_phone?: string
          commission_amount?: number
          created_at?: string
          creator_payout?: number
          delivery_pincode?: string
          estimated_delivery?: string | null
          id?: string
          item_amount?: number
          item_id?: string
          order_status?: string | null
          payment_status?: string
          payout_status?: string
          packed_at?: string | null
          booking_status?: string | null
          booking_error?: string | null
          shiprocket_order_id?: string | null
          shiprocket_shipment_id?: string | null
          awb_code?: string | null
          booked_courier?: string | null
          tracking_url?: string | null
          booked_at?: string | null
          razorpay_order_id?: string | null
          razorpay_payment_id?: string | null
          razorpay_refund_id?: string | null
          receipt_token_hash?: string
          reservation_token?: string
          shipping_courier?: string | null
          shipping_fee?: number
          shipping_source?: string
          total_amount?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "orders_item_id_fkey"
            columns: ["item_id"]
            isOneToOne: false
            referencedRelation: "items"
            referencedColumns: ["id"]
          },
        ]
      }
      profiles: {
        Row: {
          buyer_details: Json | null
          created_at: string
          creator_details: Json | null
          creator_id: string | null
          display_name: string | null
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          buyer_details?: Json | null
          created_at?: string
          creator_details?: Json | null
          creator_id?: string | null
          display_name?: string | null
          updated_at?: string
          user_id: string
        }
        Update: {
          buyer_details?: Json | null
          created_at?: string
          creator_details?: Json | null
          creator_id?: string | null
          display_name?: string | null
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "profiles_creator_id_fkey"
            columns: ["creator_id"]
            isOneToOne: true
            referencedRelation: "creators"
            referencedColumns: ["id"]
          },
        ]
      }
      user_roles: {
        Row: {
          created_at: string
          id: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          role?: Database["public"]["Enums"]["app_role"]
          user_id?: string
        }
        Relationships: []
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      claim_paid_order: {
        Args: { p_order_id: string; p_payment_id: string }
        Returns: boolean
      }
      create_guest_checkout_order: {
        Args: {
          p_buyer_address: string
          p_buyer_name: string
          p_buyer_phone: string
          p_delivery_pincode: string
          p_estimated_delivery: string
          p_item_id: string
          p_receipt_token_hash: string
          p_reservation_token: string
          p_shipping_courier: string
          p_shipping_fee: number
          p_shipping_source: string
        }
        Returns: {
          commission_amount: number
          creator_name: string
          creator_payout: number
          item_photos: string[]
          item_price: number
          item_title: string
          order_id: string
          shipping_fee: number
          total_amount: number
        }[]
      }
      has_role: {
        Args: {
          _role: Database["public"]["Enums"]["app_role"]
          _user_id: string
        }
        Returns: boolean
      }
      release_unpaid_checkout: {
        Args: { p_order_id: string }
        Returns: boolean
      }
      reserve_item_checkout: {
        Args: { p_item_id: string; p_token_hash: string }
        Returns: string
      }
      save_guest_checkout_details: {
        Args: {
          p_details: Json
          p_item_id: string
          p_quote: Json
          p_token_hash: string
        }
        Returns: undefined
      }
      save_own_listing: {
        Args: {
          p_condition: string
          p_description: string
          p_id: string
          p_note: string
          p_photos: string[]
          p_price: number
          p_size: string
          p_title: string
          p_video?: string
          p_weight: number
        }
        Returns: string
      }
      save_own_profile: {
        Args: { p_details: Json; p_kind: string; p_payout?: Json }
        Returns: undefined
      }
      set_order_refunded: {
        Args: { p_order_id: string; p_refund_id: string }
        Returns: boolean
      }
    }
    Enums: {
      app_role: "admin"
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
}

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] &
        DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] &
        DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R
      }
      ? R
      : never
    : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I
      }
      ? I
      : never
    : never

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U
      }
      ? U
      : never
    : never

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    | keyof DefaultSchema["Enums"]
    | { schema: keyof DatabaseWithoutInternals },
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never) = never,
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
    ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
    : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never) = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never

export const Constants = {
  public: {
    Enums: {
      app_role: ["admin"],
    },
  },
} as const
