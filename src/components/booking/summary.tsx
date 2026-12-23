import { getTranslations } from "next-intl/server";
import { Link } from "@/i18n/navigation";

export type SummaryRow = { label: string; value: string; changeHref?: string };

/** What has been chosen so far. Each choice can be changed from here. */
export async function BookingSummary({ rows, price }: { rows: SummaryRow[]; price: string }) {
  const t = await getTranslations("Booking");
  return (
    <section className="card flex flex-col gap-1" aria-labelledby="booking-summary" data-testid="booking-summary">
      <h2 id="booking-summary" className="section-title mb-3">
        {t("summary")}
      </h2>
      <dl>
        {rows.map((row) => (
          <div key={row.label} className="flex items-baseline justify-between gap-4 border-t border-line py-3">
            <dt className="text-sm text-neutral-500">{row.label}</dt>
            <dd className="text-end">
              <span className="first-letter:uppercase">{row.value}</span>
              {row.changeHref ? (
                <Link href={row.changeHref} className="link ms-3 text-sm" aria-label={`${t("change")}: ${row.label}`}>
                  {t("change")}
                </Link>
              ) : null}
            </dd>
          </div>
        ))}
        <div className="flex items-baseline justify-between gap-4 border-t border-line-strong pt-4">
          <dt>{t("price")}</dt>
          <dd className="section-title text-gold tabular-nums">{price}</dd>
        </div>
      </dl>
      <p className="mt-2 text-sm text-neutral-500">{t("payAtShop")}</p>
    </section>
  );
}
