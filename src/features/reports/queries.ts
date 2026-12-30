import "server-only";
import { createClient } from "@/lib/supabase/server";
import type { DayRange } from "./period";
import type { SaleLine, SalesReport } from "./report";

/** Both are refused by the database to anyone but the owner of the shop. */
export async function loadReport({ from, to }: DayRange): Promise<SalesReport> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("sales_report", { p_from: from, p_to: to });
  if (error) throw error;
  return data as unknown as SalesReport;
}

export async function loadSales({ from, to }: DayRange): Promise<SaleLine[]> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("sales_list", { p_from: from, p_to: to });
  if (error) throw error;
  return data as unknown as SaleLine[];
}
