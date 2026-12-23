import "server-only";
import { createClient } from "@/lib/supabase/server";
import { cardProgress, RULES_COLUMNS, toRules, type CardProgress, type LoyaltyRules } from "./card";

export type LoyaltyCard = {
  clientId: string;
  clientName: string;
  shop: { name: string; slug: string };
  rules: LoyaltyRules;
  progress: CardProgress;
};

type ShopRow = { name: string; slug: string } & Parameters<typeof toRules>[0];

async function buildCard(clientId: string, clientName: string, shop: ShopRow): Promise<LoyaltyCard> {
  const supabase = await createClient();
  const { data: balance, error } = await supabase.rpc("loyalty_balance", { p_client_id: clientId });
  if (error) throw error;
  const rules = toRules(shop);
  return {
    clientId,
    clientName,
    shop: { name: shop.name, slug: shop.slug },
    rules,
    progress: cardProgress(balance, rules.stampsRequired),
  };
}

/** Card of a client file. Row Level Security: the shop's staff only. */
export async function loadCard(clientId: string): Promise<LoyaltyCard | null> {
  const supabase = await createClient();
  const { data: client, error } = await supabase
    .from("clients")
    .select(`id, full_name, shops(name, slug, ${RULES_COLUMNS})`)
    .eq("id", clientId)
    .maybeSingle();
  if (error) throw error;
  return client && buildCard(client.id, client.full_name, client.shops);
}

/**
 * Card of the signed-in client. It shows the name of the account: clients cannot read
 * their file, which holds what the staff typed.
 */
export async function loadOwnCard(profileId: string): Promise<LoyaltyCard | null> {
  const supabase = await createClient();
  const [{ data: clientId, error }, { data: profile, error: profileError }] = await Promise.all([
    supabase.rpc("own_client_id"),
    supabase.from("profiles").select(`full_name, shops(name, slug, ${RULES_COLUMNS})`).eq("id", profileId).maybeSingle(),
  ]);
  if (error ?? profileError) throw error ?? profileError;
  if (!clientId || !profile) return null; // staff accounts have no client file
  return buildCard(clientId, profile.full_name, profile.shops);
}

export type AbsentClient = {
  id: string;
  fullName: string;
  phone: string | null;
  hasAccount: boolean;
  lastVisitAt: Date;
  stamps: number;
  lastReminderAt: Date | null;
};

/** Clients with no recent visit and nothing booked, longest absence first (staff only). */
export async function loadAbsentClients(): Promise<AbsentClient[]> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("absent_clients");
  if (error) throw error;
  return data.map((c) => ({
    id: c.client_id,
    fullName: c.full_name,
    // The generated types cannot express nullable columns of a SQL function.
    phone: c.phone as string | null,
    hasAccount: c.has_account,
    lastVisitAt: new Date(c.last_visit_at),
    stamps: c.stamps,
    lastReminderAt: (c.last_reminder_at as string | null) ? new Date(c.last_reminder_at) : null,
  }));
}
