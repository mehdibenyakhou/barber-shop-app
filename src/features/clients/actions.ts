"use server";

import { redirect } from "next/navigation";
import { z } from "zod";
import { MIN_PASSWORD_LENGTH } from "@/features/auth/schemas";
import { resetPasswordForShopUser } from "@/features/auth/service";
import { normalizePhone } from "@/lib/auth/identifier";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";

const locale = z.enum(["fr", "ar", "en"]);

function fileUrl(lang: string, id: string, param: string) {
  return `/${lang}/staff/clients/${id}?${param}`;
}

const updateSchema = z.object({
  locale,
  id: z.guid(),
  fullName: z.string().trim().min(1).max(120),
  phone: z.string().trim().max(30).optional(),
  email: z.union([z.literal(""), z.email().max(200)]).optional(),
});

/** Edit name, phone and e-mail of a client file: the owner only (the database checks). */
export async function updateClientAction(formData: FormData): Promise<void> {
  const parsed = updateSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) {
    const lang = locale.safeParse(formData.get("locale")).data ?? "fr";
    const id = z.guid().safeParse(formData.get("id")).data;
    redirect(id ? fileUrl(lang, id, "error=form") : `/${lang}/staff/clients`);
  }
  const { locale: lang, id, fullName, phone: rawPhone, email } = parsed.data;
  const phone = rawPhone ? normalizePhone(rawPhone) : null;
  if (rawPhone && !phone) redirect(fileUrl(lang, id, "error=form"));

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("clients")
    .update({ full_name: fullName, phone, email: email || null })
    .eq("id", id)
    .select("id");
  if (error) redirect(fileUrl(lang, id, error.code === "23505" ? "error=phoneTaken" : "error=form"));
  if (!data?.length) redirect(`/${lang}/staff/clients`);
  redirect(fileUrl(lang, id, "done=saved"));
}

const noteSchema = z.object({ locale, clientId: z.guid(), body: z.string().trim().min(1).max(2000) });

/** Add a staff note to a client file. Clients never see notes. */
export async function addNoteAction(formData: FormData): Promise<void> {
  const parsed = noteSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) {
    const lang = locale.safeParse(formData.get("locale")).data ?? "fr";
    const id = z.guid().safeParse(formData.get("clientId")).data;
    redirect(id ? fileUrl(lang, id, "error=note") : `/${lang}/staff/clients`);
  }
  const { locale: lang, clientId, body } = parsed.data;
  const supabase = await createClient();
  const [{ data: auth }, { data: file }] = await Promise.all([
    supabase.auth.getUser(),
    supabase.from("clients").select("shop_id").eq("id", clientId).maybeSingle(),
  ]);
  if (!auth.user || !file) redirect(`/${lang}/staff/clients`);
  const { error } = await supabase
    .from("client_notes")
    .insert({ client_id: clientId, shop_id: file.shop_id, author_id: auth.user.id, body });
  redirect(fileUrl(lang, clientId, error ? "error=note" : "done=note"));
}

const deleteNoteSchema = z.object({ locale, clientId: z.guid(), id: z.guid() });

/** Delete a note: its author or the owner (the database checks). */
export async function deleteNoteAction(formData: FormData): Promise<void> {
  const parsed = deleteNoteSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) redirect("/");
  const { locale: lang, clientId, id } = parsed.data;
  const supabase = await createClient();
  const { data, error } = await supabase.from("client_notes").delete().eq("id", id).select("id");
  redirect(fileUrl(lang, clientId, error || !data?.length ? "error=note" : "done=noteDeleted"));
}

const resetSchema = z.object({ locale, id: z.guid(), newPassword: z.string().min(MIN_PASSWORD_LENGTH).max(200) });

/** The owner gives a client who forgot their password a new one. The service checks the role and the shop. */
export async function resetClientPasswordAction(formData: FormData): Promise<void> {
  const parsed = resetSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) {
    const lang = locale.safeParse(formData.get("locale")).data ?? "fr";
    const id = z.guid().safeParse(formData.get("id")).data;
    redirect(id ? fileUrl(lang, id, "error=password") : `/${lang}/staff/clients`);
  }
  const { locale: lang, id, newPassword } = parsed.data;
  const supabase = await createClient();
  const { data: file } = await supabase.from("clients").select("profile_id").eq("id", id).maybeSingle();
  if (!file?.profile_id) redirect(fileUrl(lang, id, "error=password"));
  const result = await resetPasswordForShopUser({
    supabase,
    admin: createAdminClient(),
    targetUserId: file.profile_id,
    newPassword,
  });
  redirect(fileUrl(lang, id, result.ok ? "done=password" : "error=password"));
}
