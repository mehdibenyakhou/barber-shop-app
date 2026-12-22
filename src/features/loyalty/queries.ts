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

async function loadCardBy(column: "id" | "profile_id", value: string): Promise<LoyaltyCard | null> {
  const supabase = await createClient();
  const { data: client, error } = await supabase
    .from("clients")
    .select(`id, full_name, shops(name, slug, ${RULES_COLUMNS})`)
    .eq(column, value)
    .maybeSingle();
  if (error) throw error;
  if (!client) return null;
  const { data: balance, error: balanceError } = await supabase.rpc("loyalty_balance", { p_client_id: client.id });
  if (balanceError) throw balanceError;
  const rules = toRules(client.shops);
  return {
    clientId: client.id,
    clientName: client.full_name,
    shop: { name: client.shops.name, slug: client.shops.slug },
    rules,
    progress: cardProgress(balance, rules.stampsRequired),
  };
}

/** Card of a client file. Row Level Security: the shop's staff, or the client themselves. */
export const loadCard = (clientId: string) => loadCardBy("id", clientId);

/** Card of the signed-in client. */
export const loadOwnCard = (profileId: string) => loadCardBy("profile_id", profileId);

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
