import "server-only";
import { createClient } from "@/lib/supabase/server";

export type ClientFile = {
  id: string;
  fullName: string;
  /** The number to call: the saved one, or the one typed when booking without an account. */
  phone: string | null;
  /** Typed by a guest and not saved by the shop: nothing proves it is theirs. */
  guestPhoneOnly: boolean;
  /** Always null for a barber: only the owner reads it (the database decides). */
  email: string | null;
  hasAccount: boolean;
};

type ClientRow = { id: string; full_name: string; phone: string | null; guest_phone: string | null; profile_id: string | null };

async function withEmails(supabase: Awaited<ReturnType<typeof createClient>>, rows: ClientRow[]): Promise<ClientFile[]> {
  if (rows.length === 0) return [];
  const { data, error } = await supabase.rpc("client_emails", { p_client_ids: rows.map((c) => c.id) });
  if (error) throw error;
  const emails = new Map(data.map((e) => [e.client_id, e.email]));
  return rows.map((c) => ({
    id: c.id,
    fullName: c.full_name,
    phone: c.phone ?? c.guest_phone,
    guestPhoneOnly: c.phone === null && c.guest_phone !== null,
    email: emails.get(c.id) ?? null,
    hasAccount: c.profile_id !== null,
  }));
}

/**
 * Up to 20 client files of the shop whose name or phone contains the query (staff only).
 * `withAccount` keeps the clients a barber may book for.
 */
export async function searchClients(query: string, { withAccount = false } = {}): Promise<ClientFile[]> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("search_clients", { p_query: query, p_with_account: withAccount });
  if (error) throw error;
  return withEmails(supabase, data);
}

/** Newest client files, shown before any search. */
export async function recentClients(): Promise<ClientFile[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("clients")
    .select("id, full_name, phone, guest_phone, profile_id")
    .order("created_at", { ascending: false })
    .limit(20);
  if (error) throw error;
  return withEmails(supabase, data);
}

export type ClientFileDetails = ClientFile & {
  /** Phone number of the client's own account, when it is a client account that has one. */
  account: { phone: string; confirmed: boolean } | null;
};

export async function loadClient(id: string): Promise<ClientFileDetails | null> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("clients")
    .select("id, full_name, phone, guest_phone, profile_id, profile:profiles!clients_profile_id_fkey(role, phone, phone_confirmed_at)")
    .eq("id", id)
    .maybeSingle();
  if (error) throw error;
  if (!data) return null;
  const { profile } = data;
  return {
    ...(await withEmails(supabase, [data]))[0]!,
    account: profile?.role === "client" && profile.phone ? { phone: profile.phone, confirmed: profile.phone_confirmed_at !== null } : null,
  };
}

export type ClientNote = { id: string; body: string; createdAt: Date; authorId: string | null; authorName: string | null };

export async function loadNotes(clientId: string): Promise<ClientNote[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("client_notes")
    .select("id, body, created_at, author_id, author:profiles!client_notes_author_id_fkey(full_name)")
    .eq("client_id", clientId)
    .order("created_at", { ascending: false });
  if (error) throw error;
  return data.map((n) => ({
    id: n.id,
    body: n.body,
    createdAt: new Date(n.created_at),
    authorId: n.author_id,
    authorName: n.author?.full_name ?? null,
  }));
}

export type Visit = {
  id: string;
  startsAt: Date;
  status: "booked" | "done" | "cancelled" | "no_show";
  /** Null for a barber: only the owner sees amounts here. */
  priceAmount: number | null;
  barberName: string;
  service: { name_fr: string; name_ar: string; name_en: string };
};

/** Every appointment of the client, newest first, with all barbers. */
export async function loadHistory(clientId: string): Promise<Visit[]> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("client_history", { p_client_id: clientId });
  if (error) throw error;
  return data.map((v) => ({
    id: v.appointment_id,
    startsAt: new Date(v.starts_at),
    status: v.status,
    // The generated types cannot express nullable columns of a SQL function.
    priceAmount: v.price_amount as number | null,
    barberName: v.barber_name,
    service: { name_fr: v.service_name_fr, name_ar: v.service_name_ar, name_en: v.service_name_en },
  }));
}

/** Total spent: prices of finished visits (switches to recorded payments with checkout, T15). */
export function totalSpent(history: readonly Visit[]): number {
  return history.filter((v) => v.status === "done").reduce((sum, v) => sum + (v.priceAmount ?? 0), 0);
}
