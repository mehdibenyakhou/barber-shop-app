
export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[]

export type Database = {
  
  "graphql_public": {
          Tables: {
            [_ in never]: never
          }
          Views: {
            [_ in never]: never
          }
          Functions: {
            "graphql":
{ Args: { "extensions"?: Json,"operationName"?: string,"query"?: string,"variables"?: Json }; Returns: Json
                           }
          }
          Enums: {
            [_ in never]: never
          }
          CompositeTypes: {
            [_ in never]: never
          }
        },"public": {
          Tables: {
            "appointments": {
                  Row: {
                    "barber_id": string,"client_id": string,"client_moves": number,"client_name": string | null,"client_phone": string | null,"client_profile_id": string | null,"confirmed_at": string | null,"confirmed_by": string | null,"created_at": string,"created_by": string | null,"ends_at": string,"id": string,"price_amount": number,"service_id": string,"shop_id": string,"starts_at": string,"status": Database["public"]['Enums']["appointment_status"],"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "barber_id": string,"client_id": string,"client_moves"?: number,"client_name"?: string | null,"client_phone"?: string | null,"client_profile_id"?: string | null,"confirmed_at"?: string | null,"confirmed_by"?: string | null,"created_at"?: string,"created_by"?: string | null,"ends_at": string,"id"?: string,"price_amount": number,"service_id": string,"shop_id": string,"starts_at": string,"status"?: Database["public"]['Enums']["appointment_status"],"updated_at"?: string
                  }
                  Update: {
                    "barber_id"?: string,"client_id"?: string,"client_moves"?: number,"client_name"?: string | null,"client_phone"?: string | null,"client_profile_id"?: string | null,"confirmed_at"?: string | null,"confirmed_by"?: string | null,"created_at"?: string,"created_by"?: string | null,"ends_at"?: string,"id"?: string,"price_amount"?: number,"service_id"?: string,"shop_id"?: string,"starts_at"?: string,"status"?: Database["public"]['Enums']["appointment_status"],"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "appointments_barber_id_shop_id_fkey"
      columns: ["barber_id","shop_id"]
isOneToOne: false
      referencedRelation: "barbers"
      referencedColumns: ["id","shop_id"]
    },{
      foreignKeyName: "appointments_client_fkey"
      columns: ["client_id","shop_id"]
isOneToOne: false
      referencedRelation: "clients"
      referencedColumns: ["id","shop_id"]
    },{
      foreignKeyName: "appointments_client_profile_id_fkey"
      columns: ["client_profile_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "appointments_confirmed_by_fkey"
      columns: ["confirmed_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "appointments_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "appointments_service_id_shop_id_fkey"
      columns: ["service_id","shop_id"]
isOneToOne: false
      referencedRelation: "services"
      referencedColumns: ["id","shop_id"]
    }
                  ]
                },"barber_service_prices": {
                  Row: {
                    "barber_id": string,"price_amount": number,"service_id": string,"shop_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "barber_id": string,"price_amount": number,"service_id": string,"shop_id": string
                  }
                  Update: {
                    "barber_id"?: string,"price_amount"?: number,"service_id"?: string,"shop_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "barber_service_prices_barber_id_shop_id_fkey"
      columns: ["barber_id","shop_id"]
isOneToOne: false
      referencedRelation: "barbers"
      referencedColumns: ["id","shop_id"]
    },{
      foreignKeyName: "barber_service_prices_service_id_shop_id_fkey"
      columns: ["service_id","shop_id"]
isOneToOne: false
      referencedRelation: "services"
      referencedColumns: ["id","shop_id"]
    }
                  ]
                },"barbers": {
                  Row: {
                    "active": boolean,"created_at": string,"display_name": string,"id": string,"profile_id": string | null,"shop_id": string,"sort_order": number,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "active"?: boolean,"created_at"?: string,"display_name": string,"id"?: string,"profile_id"?: string | null,"shop_id": string,"sort_order"?: number,"updated_at"?: string
                  }
                  Update: {
                    "active"?: boolean,"created_at"?: string,"display_name"?: string,"id"?: string,"profile_id"?: string | null,"shop_id"?: string,"sort_order"?: number,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "barbers_profile_id_fkey"
      columns: ["profile_id"]
isOneToOne: true
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "barbers_shop_id_fkey"
      columns: ["shop_id"]
isOneToOne: false
      referencedRelation: "shops"
      referencedColumns: ["id"]
    }
                  ]
                },"client_notes": {
                  Row: {
                    "author_id": string | null,"body": string,"client_id": string,"created_at": string,"id": string,"shop_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "author_id"?: string | null,"body": string,"client_id": string,"created_at"?: string,"id"?: string,"shop_id": string
                  }
                  Update: {
                    "author_id"?: string | null,"body"?: string,"client_id"?: string,"created_at"?: string,"id"?: string,"shop_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "client_notes_author_id_fkey"
      columns: ["author_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "client_notes_client_id_shop_id_fkey"
      columns: ["client_id","shop_id"]
isOneToOne: false
      referencedRelation: "clients"
      referencedColumns: ["id","shop_id"]
    }
                  ]
                },"clients": {
                  Row: {
                    "created_at": string,"email": string | null,"full_name": string,"guest_phone": string | null,"id": string,"phone": string | null,"profile_id": string | null,"shop_id": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"email"?: string | null,"full_name": string,"guest_phone"?: string | null,"id"?: string,"phone"?: string | null,"profile_id"?: string | null,"shop_id": string,"updated_at"?: string
                  }
                  Update: {
                    "created_at"?: string,"email"?: string | null,"full_name"?: string,"guest_phone"?: string | null,"id"?: string,"phone"?: string | null,"profile_id"?: string | null,"shop_id"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "clients_profile_id_fkey"
      columns: ["profile_id"]
isOneToOne: true
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "clients_shop_id_fkey"
      columns: ["shop_id"]
isOneToOne: false
      referencedRelation: "shops"
      referencedColumns: ["id"]
    }
                  ]
                },"google_accounts": {
                  Row: {
                    "created_at": string,"google_sub": string,"profile_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"google_sub": string,"profile_id": string
                  }
                  Update: {
                    "created_at"?: string,"google_sub"?: string,"profile_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "google_accounts_profile_id_fkey"
      columns: ["profile_id"]
isOneToOne: true
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"loyalty_movements": {
                  Row: {
                    "appointment_id": string | null,"client_id": string,"created_at": string,"created_by": string | null,"delta": number,"id": string,"reason": Database["public"]['Enums']["loyalty_reason"],"shop_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "appointment_id"?: string | null,"client_id": string,"created_at"?: string,"created_by"?: string | null,"delta": number,"id"?: string,"reason": Database["public"]['Enums']["loyalty_reason"],"shop_id": string
                  }
                  Update: {
                    "appointment_id"?: string | null,"client_id"?: string,"created_at"?: string,"created_by"?: string | null,"delta"?: number,"id"?: string,"reason"?: Database["public"]['Enums']["loyalty_reason"],"shop_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "loyalty_movements_appointment_id_fkey"
      columns: ["appointment_id"]
isOneToOne: true
      referencedRelation: "appointments"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "loyalty_movements_client_id_shop_id_fkey"
      columns: ["client_id","shop_id"]
isOneToOne: false
      referencedRelation: "clients"
      referencedColumns: ["id","shop_id"]
    },{
      foreignKeyName: "loyalty_movements_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"notifications": {
                  Row: {
                    "appointment_id": string | null,"client_id": string | null,"created_at": string,"id": string,"kind": Database["public"]['Enums']["notification_kind"],"payload": NonNullable<Json>,"product_id": string | null,"read_at": string | null,"recipient_id": string,"shop_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "appointment_id"?: string | null,"client_id"?: string | null,"created_at"?: string,"id"?: string,"kind": Database["public"]['Enums']["notification_kind"],"payload"?: NonNullable<Json>,"product_id"?: string | null,"read_at"?: string | null,"recipient_id": string,"shop_id": string
                  }
                  Update: {
                    "appointment_id"?: string | null,"client_id"?: string | null,"created_at"?: string,"id"?: string,"kind"?: Database["public"]['Enums']["notification_kind"],"payload"?: NonNullable<Json>,"product_id"?: string | null,"read_at"?: string | null,"recipient_id"?: string,"shop_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "notifications_appointment_id_fkey"
      columns: ["appointment_id"]
isOneToOne: false
      referencedRelation: "appointments"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "notifications_client_id_fkey"
      columns: ["client_id"]
isOneToOne: false
      referencedRelation: "clients"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "notifications_product_id_fkey"
      columns: ["product_id"]
isOneToOne: false
      referencedRelation: "products"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "notifications_recipient_id_fkey"
      columns: ["recipient_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "notifications_shop_id_fkey"
      columns: ["shop_id"]
isOneToOne: false
      referencedRelation: "shops"
      referencedColumns: ["id"]
    }
                  ]
                },"payment_items": {
                  Row: {
                    "id": string,"line_amount": number | null,"payment_id": string,"product_id": string,"quantity": number,"shop_id": string,"unit_price_amount": number
                  }
                  ComputedFields: never
                  Insert: {
                    "id"?: string,"line_amount"?: never,"payment_id": string,"product_id": string,"quantity": number,"shop_id": string,"unit_price_amount": number
                  }
                  Update: {
                    "id"?: string,"line_amount"?: never,"payment_id"?: string,"product_id"?: string,"quantity"?: number,"shop_id"?: string,"unit_price_amount"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "payment_items_payment_id_fkey"
      columns: ["payment_id"]
isOneToOne: false
      referencedRelation: "payments"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "payment_items_product_id_shop_id_fkey"
      columns: ["product_id","shop_id"]
isOneToOne: false
      referencedRelation: "products"
      referencedColumns: ["id","shop_id"]
    }
                  ]
                },"payments": {
                  Row: {
                    "appointment_id": string,"barber_id": string,"created_at": string,"created_by": string | null,"id": string,"method": Database["public"]['Enums']["payment_method"],"products_amount": number,"service_amount": number,"shop_id": string,"tip_amount": number,"total_amount": number | null
                  }
                  ComputedFields: never
                  Insert: {
                    "appointment_id": string,"barber_id": string,"created_at"?: string,"created_by"?: string | null,"id"?: string,"method": Database["public"]['Enums']["payment_method"],"products_amount"?: number,"service_amount": number,"shop_id": string,"tip_amount"?: number,"total_amount"?: never
                  }
                  Update: {
                    "appointment_id"?: string,"barber_id"?: string,"created_at"?: string,"created_by"?: string | null,"id"?: string,"method"?: Database["public"]['Enums']["payment_method"],"products_amount"?: number,"service_amount"?: number,"shop_id"?: string,"tip_amount"?: number,"total_amount"?: never
                  }
                  Relationships: [
                    {
      foreignKeyName: "payments_appointment_id_fkey"
      columns: ["appointment_id"]
isOneToOne: true
      referencedRelation: "appointments"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "payments_barber_id_shop_id_fkey"
      columns: ["barber_id","shop_id"]
isOneToOne: false
      referencedRelation: "barbers"
      referencedColumns: ["id","shop_id"]
    },{
      foreignKeyName: "payments_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "payments_shop_id_fkey"
      columns: ["shop_id"]
isOneToOne: false
      referencedRelation: "shops"
      referencedColumns: ["id"]
    }
                  ]
                },"products": {
                  Row: {
                    "active": boolean,"cost_amount": number,"created_at": string,"id": string,"low_stock_threshold": number,"name": string,"price_amount": number,"quantity": number,"shop_id": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "active"?: boolean,"cost_amount"?: number,"created_at"?: string,"id"?: string,"low_stock_threshold"?: number,"name": string,"price_amount": number,"quantity"?: number,"shop_id": string,"updated_at"?: string
                  }
                  Update: {
                    "active"?: boolean,"cost_amount"?: number,"created_at"?: string,"id"?: string,"low_stock_threshold"?: number,"name"?: string,"price_amount"?: number,"quantity"?: number,"shop_id"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "products_shop_id_fkey"
      columns: ["shop_id"]
isOneToOne: false
      referencedRelation: "shops"
      referencedColumns: ["id"]
    }
                  ]
                },"profiles": {
                  Row: {
                    "created_at": string,"email": string | null,"full_name": string,"id": string,"locale": string,"phone": string | null,"phone_confirmed_at": string | null,"phone_confirmed_by": string | null,"role": Database["public"]['Enums']["app_role"],"shop_id": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"email"?: string | null,"full_name": string,"id": string,"locale"?: string,"phone"?: string | null,"phone_confirmed_at"?: string | null,"phone_confirmed_by"?: string | null,"role"?: Database["public"]['Enums']["app_role"],"shop_id": string,"updated_at"?: string
                  }
                  Update: {
                    "created_at"?: string,"email"?: string | null,"full_name"?: string,"id"?: string,"locale"?: string,"phone"?: string | null,"phone_confirmed_at"?: string | null,"phone_confirmed_by"?: string | null,"role"?: Database["public"]['Enums']["app_role"],"shop_id"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "profiles_phone_confirmed_by_fkey"
      columns: ["phone_confirmed_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "profiles_shop_id_fkey"
      columns: ["shop_id"]
isOneToOne: false
      referencedRelation: "shops"
      referencedColumns: ["id"]
    }
                  ]
                },"services": {
                  Row: {
                    "active": boolean,"created_at": string,"duration_minutes": number,"id": string,"name_ar": string,"name_en": string,"name_fr": string,"price_amount": number,"shop_id": string,"show_on_home": boolean,"sort_order": number,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "active"?: boolean,"created_at"?: string,"duration_minutes": number,"id"?: string,"name_ar": string,"name_en": string,"name_fr": string,"price_amount": number,"shop_id": string,"show_on_home"?: boolean,"sort_order"?: number,"updated_at"?: string
                  }
                  Update: {
                    "active"?: boolean,"created_at"?: string,"duration_minutes"?: number,"id"?: string,"name_ar"?: string,"name_en"?: string,"name_fr"?: string,"price_amount"?: number,"shop_id"?: string,"show_on_home"?: boolean,"sort_order"?: number,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "services_shop_id_fkey"
      columns: ["shop_id"]
isOneToOne: false
      referencedRelation: "shops"
      referencedColumns: ["id"]
    }
                  ]
                },"shops": {
                  Row: {
                    "absent_after_days": number,"booking_days_ahead": number,"cancel_cutoff_minutes": number,"created_at": string,"currency": string,"default_locale": string,"home_content": NonNullable<Json>,"id": string,"loyalty_enabled": boolean,"loyalty_reward_ar": string | null,"loyalty_reward_en": string | null,"loyalty_reward_fr": string | null,"loyalty_stamps_required": number,"name": string,"reminder_day_before": boolean,"reminder_same_day": boolean,"slug": string,"timezone": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "absent_after_days"?: number,"booking_days_ahead"?: number,"cancel_cutoff_minutes"?: number,"created_at"?: string,"currency"?: string,"default_locale"?: string,"home_content"?: NonNullable<Json>,"id"?: string,"loyalty_enabled"?: boolean,"loyalty_reward_ar"?: string | null,"loyalty_reward_en"?: string | null,"loyalty_reward_fr"?: string | null,"loyalty_stamps_required"?: number,"name": string,"reminder_day_before"?: boolean,"reminder_same_day"?: boolean,"slug": string,"timezone"?: string,"updated_at"?: string
                  }
                  Update: {
                    "absent_after_days"?: number,"booking_days_ahead"?: number,"cancel_cutoff_minutes"?: number,"created_at"?: string,"currency"?: string,"default_locale"?: string,"home_content"?: NonNullable<Json>,"id"?: string,"loyalty_enabled"?: boolean,"loyalty_reward_ar"?: string | null,"loyalty_reward_en"?: string | null,"loyalty_reward_fr"?: string | null,"loyalty_stamps_required"?: number,"name"?: string,"reminder_day_before"?: boolean,"reminder_same_day"?: boolean,"slug"?: string,"timezone"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    
                  ]
                },"site_photos": {
                  Row: {
                    "path": string,"shop_id": string,"slot": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "path": string,"shop_id": string,"slot": string,"updated_at"?: string
                  }
                  Update: {
                    "path"?: string,"shop_id"?: string,"slot"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "site_photos_shop_id_fkey"
      columns: ["shop_id"]
isOneToOne: false
      referencedRelation: "shops"
      referencedColumns: ["id"]
    }
                  ]
                },"stock_movements": {
                  Row: {
                    "appointment_id": string | null,"created_at": string,"created_by": string | null,"delta": number,"id": string,"note": string | null,"product_id": string,"reason": Database["public"]['Enums']["stock_movement_reason"],"shop_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "appointment_id"?: string | null,"created_at"?: string,"created_by"?: string | null,"delta": number,"id"?: string,"note"?: string | null,"product_id": string,"reason": Database["public"]['Enums']["stock_movement_reason"],"shop_id": string
                  }
                  Update: {
                    "appointment_id"?: string | null,"created_at"?: string,"created_by"?: string | null,"delta"?: number,"id"?: string,"note"?: string | null,"product_id"?: string,"reason"?: Database["public"]['Enums']["stock_movement_reason"],"shop_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "stock_movements_appointment_id_fkey"
      columns: ["appointment_id"]
isOneToOne: false
      referencedRelation: "appointments"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "stock_movements_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "stock_movements_product_id_shop_id_fkey"
      columns: ["product_id","shop_id"]
isOneToOne: false
      referencedRelation: "products"
      referencedColumns: ["id","shop_id"]
    }
                  ]
                },"time_off": {
                  Row: {
                    "barber_id": string,"created_at": string,"ends_at": string,"id": string,"note": string | null,"shop_id": string,"starts_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "barber_id": string,"created_at"?: string,"ends_at": string,"id"?: string,"note"?: string | null,"shop_id": string,"starts_at": string
                  }
                  Update: {
                    "barber_id"?: string,"created_at"?: string,"ends_at"?: string,"id"?: string,"note"?: string | null,"shop_id"?: string,"starts_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "time_off_barber_id_shop_id_fkey"
      columns: ["barber_id","shop_id"]
isOneToOne: false
      referencedRelation: "barbers"
      referencedColumns: ["id","shop_id"]
    }
                  ]
                },"walk_ins": {
                  Row: {
                    "appointment_id": string | null,"barber_id": string | null,"client_name": string,"client_phone": string | null,"created_at": string,"created_by": string | null,"id": string,"service_id": string,"shop_id": string,"status": Database["public"]['Enums']["walk_in_status"],"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "appointment_id"?: string | null,"barber_id"?: string | null,"client_name": string,"client_phone"?: string | null,"created_at"?: string,"created_by"?: string | null,"id"?: string,"service_id": string,"shop_id": string,"status"?: Database["public"]['Enums']["walk_in_status"],"updated_at"?: string
                  }
                  Update: {
                    "appointment_id"?: string | null,"barber_id"?: string | null,"client_name"?: string,"client_phone"?: string | null,"created_at"?: string,"created_by"?: string | null,"id"?: string,"service_id"?: string,"shop_id"?: string,"status"?: Database["public"]['Enums']["walk_in_status"],"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "walk_ins_appointment_id_fkey"
      columns: ["appointment_id"]
isOneToOne: false
      referencedRelation: "appointments"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "walk_ins_barber_id_shop_id_fkey"
      columns: ["barber_id","shop_id"]
isOneToOne: false
      referencedRelation: "barbers"
      referencedColumns: ["id","shop_id"]
    },{
      foreignKeyName: "walk_ins_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "walk_ins_service_id_shop_id_fkey"
      columns: ["service_id","shop_id"]
isOneToOne: false
      referencedRelation: "services"
      referencedColumns: ["id","shop_id"]
    },{
      foreignKeyName: "walk_ins_shop_id_fkey"
      columns: ["shop_id"]
isOneToOne: false
      referencedRelation: "shops"
      referencedColumns: ["id"]
    }
                  ]
                },"working_hours": {
                  Row: {
                    "barber_id": string,"end_minute": number,"id": string,"shop_id": string,"start_minute": number,"weekday": number
                  }
                  ComputedFields: never
                  Insert: {
                    "barber_id": string,"end_minute": number,"id"?: string,"shop_id": string,"start_minute": number,"weekday": number
                  }
                  Update: {
                    "barber_id"?: string,"end_minute"?: number,"id"?: string,"shop_id"?: string,"start_minute"?: number,"weekday"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "working_hours_barber_id_shop_id_fkey"
      columns: ["barber_id","shop_id"]
isOneToOne: false
      referencedRelation: "barbers"
      referencedColumns: ["id","shop_id"]
    }
                  ]
                }
          }
          Views: {
            [_ in never]: never
          }
          Functions: {
            "absent_clients":
{ Args: Record<PropertyKey, never>; Returns: {
              "client_id": string,"full_name": string,"has_account": boolean,"last_reminder_at": string,"last_visit_at": string,"phone": string,"stamps": number
            }[]
                           },
"add_walk_in":
{ Args: { "p_barber_id"?: string,"p_client_name": string,"p_client_phone"?: string,"p_service_id": string }; Returns: string
                           },
"adjust_stock":
{ Args: { "p_delta": number,"p_note"?: string,"p_product_id": string,"p_reason"?: Database["public"]['Enums']["stock_movement_reason"] }; Returns: number
                           },
"auth_email_for_phone":
{ Args: { "p_phone": string }; Returns: string
                           },
"book_appointment":
{ Args: { "p_barber_id": string,"p_client_name"?: string,"p_client_phone"?: string,"p_service_id": string,"p_starts_at": string }; Returns: string
                           },
"book_for_client":
{ Args: { "p_barber_id": string,"p_client_id": string,"p_service_id": string,"p_starts_at": string }; Returns: string
                           },
"book_guest_appointment":
{ Args: { "p_barber_id": string,"p_key_hash": string,"p_name": string,"p_phone": string,"p_service_id": string,"p_shop_slug": string,"p_starts_at": string }; Returns: string
                           },
"busy_intervals":
{ Args: { "p_from": string,"p_shop_id": string,"p_to": string }; Returns: {
              "barber_id": string,"day_off": boolean,"ends_at": string,"starts_at": string
            }[]
                           },
"cancel_appointment":
{ Args: { "p_appointment_id": string }; Returns: undefined
                           },
"cancel_guest_appointment":
{ Args: { "p_key_hash": string }; Returns: undefined
                           },
"check_phone_sms":
{ Args: { "p_code_hash": string,"p_profile_id": string }; Returns: string
                           },
"checkout_visit":
{ Args: { "p_appointment_id": string,"p_items"?: Json,"p_method": Database["public"]['Enums']["payment_method"],"p_service_amount": number,"p_tip_amount"?: number }; Returns: string
                           },
"client_emails":
{ Args: { "p_client_ids": (string)[] }; Returns: {
              "client_id": string,"email": string
            }[]
                           },
"client_history":
{ Args: { "p_client_id": string }; Returns: {
              "appointment_id": string,"barber_name": string,"price_amount": number,"service_name_ar": string,"service_name_en": string,"service_name_fr": string,"starts_at": string,"status": Database["public"]['Enums']["appointment_status"]
            }[]
                           },
"confirm_appointment":
{ Args: { "p_appointment_id": string,"p_confirmed": boolean }; Returns: undefined
                           },
"confirm_client_phone":
{ Args: { "p_client_id": string,"p_confirmed": boolean }; Returns: undefined
                           },
"give_back_auth_attempt":
{ Args: { "p_attempt_id": string }; Returns: undefined
                           },
"guest_appointment":
{ Args: { "p_key_hash": string }; Returns: {
              "barber_name": string,"can_cancel": boolean,"cancel_cutoff_minutes": number,"currency": string,"price_amount": number,"service_name_ar": string,"service_name_en": string,"service_name_fr": string,"starts_at": string,"status": Database["public"]['Enums']["appointment_status"],"timezone": string
            }[]
                           },
"loyalty_balance":
{ Args: { "p_client_id": string }; Returns: number
                           },
"own_client_id":
{ Args: Record<PropertyKey, never>; Returns: string
                           },
"redeem_loyalty_reward":
{ Args: { "p_client_id": string }; Returns: number
                           },
"remind_absent_client":
{ Args: { "p_client_id": string }; Returns: undefined
                           },
"remove_walk_in":
{ Args: { "p_walk_in_id": string }; Returns: undefined
                           },
"replace_working_hours":
{ Args: { "p_barber_id": string,"p_periods": Json,"p_weekday": number }; Returns: undefined
                           },
"reschedule_appointment":
{ Args: { "p_appointment_id": string,"p_starts_at": string }; Returns: undefined
                           },
"reserve_phone_sms":
{ Args: { "p_code_hash": string,"p_profile_id": string }; Returns: Json
                           },
"run_reminders":
{ Args: { "p_now"?: string }; Returns: number
                           },
"search_clients":
{ Args: { "p_query": string,"p_with_account"?: boolean }; Returns: {
              "full_name": string,"guest_phone": string,"id": string,"phone": string,"profile_id": string
            }[]
                           },
"set_appointment_status":
{ Args: { "p_appointment_id": string,"p_status": Database["public"]['Enums']["appointment_status"] }; Returns: undefined
                           },
"set_staff_role":
{ Args: { "p_profile_id": string,"p_role": Database["public"]['Enums']["app_role"] }; Returns: undefined
                           },
"start_walk_in":
{ Args: { "p_barber_id"?: string,"p_walk_in_id": string }; Returns: string
                           },
"take_auth_attempt":
{ Args: { "p_buckets": (string)[],"p_limits": (number)[],"p_window_seconds": number }; Returns: string
                           }
          }
          Enums: {
            "app_role": "owner"|"barber"|"client","appointment_status": "booked"|"done"|"cancelled"|"no_show","loyalty_reason": "visit"|"reward","notification_kind": "booking_new"|"booking_cancelled"|"booking_moved"|"low_stock"|"reminder_day_before"|"reminder_same_day"|"absent_client","payment_method": "cash"|"card"|"other","stock_movement_reason": "restock"|"adjustment"|"sale","walk_in_status": "waiting"|"started"|"left"
          }
          CompositeTypes: {
            [_ in never]: never
          }
        }
}

type DatabaseWithoutInternals = Omit<Database, '__InternalSupabase'>

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
  ? (DefaultSchema["Tables"] & DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
      Row: infer R
    }
    ? R
    : never
  : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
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
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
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
  EnumName extends DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never = never
> = DefaultSchemaEnumNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
  ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
  : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never = never
> = PublicCompositeTypeNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
  ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
  : never

export const Constants = {
  "graphql_public": {
          Enums: {
            
          }
        },"public": {
          Enums: {
            "app_role": ["owner", "barber", "client"],"appointment_status": ["booked", "done", "cancelled", "no_show"],"loyalty_reason": ["visit", "reward"],"notification_kind": ["booking_new", "booking_cancelled", "booking_moved", "low_stock", "reminder_day_before", "reminder_same_day", "absent_client"],"payment_method": ["cash", "card", "other"],"stock_movement_reason": ["restock", "adjustment", "sale"],"walk_in_status": ["waiting", "started", "left"]
          }
        }
} as const
