import { getLocale, getTranslations } from "next-intl/server";
import { recentClients, searchClients } from "@/features/clients/queries";
import { Link } from "@/i18n/navigation";
import { requireStaff } from "@/lib/auth/session";

export default async function ClientsPage({ searchParams }: PageProps<"/[locale]/staff/clients">) {
  const profile = await requireStaff();
  const { q } = (await searchParams) as { q?: string };
  const query = typeof q === "string" ? q.trim().slice(0, 60) : "";
  const t = await getTranslations("Clients");
  const locale = await getLocale();
  const clients = query ? await searchClients(query) : await recentClients();

  return (
    <main className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h1 className="text-xl font-semibold">{t("title")}</h1>
        {profile.role === "owner" ? (
          <Link href="/staff/clients/absent" className="btn btn-secondary btn-sm">
            {t("absent")}
          </Link>
        ) : null}
      </div>
      <form action={`/${locale}/staff/clients`} className="flex gap-2" role="search">
        <label className="sr-only" htmlFor="client-search">
          {t("search")}
        </label>
        <input
          id="client-search"
          name="q"
          type="search"
          defaultValue={query}
          placeholder={t("searchPlaceholder")}
          className="min-w-0 flex-1 rounded-md border border-neutral-300 px-3 py-2"
        />
        <button type="submit" className="btn btn-primary">
          {t("search")}
        </button>
      </form>
      <p className="text-sm text-neutral-600">{query ? t("results", { count: clients.length }) : t("recent")}</p>
      {clients.length === 0 ? (
        <p className="text-sm text-neutral-500">{t("none")}</p>
      ) : (
        <ul className="flex flex-col divide-y divide-line rounded-xl border border-line bg-surface">
          {clients.map((c) => (
            <li key={c.id}>
              <Link href={`/staff/clients/${c.id}`} className="flex flex-wrap items-center justify-between gap-2 p-3 hover:bg-surface-raised">
                <span className="font-medium">{c.fullName}</span>
                <span className="text-sm text-neutral-600" dir="ltr">
                  {c.phone ?? c.email ?? ""}
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </main>
  );
}
