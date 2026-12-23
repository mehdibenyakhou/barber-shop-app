import { getTranslations } from "next-intl/server";
import { Link } from "@/i18n/navigation";

const STEPS = ["service", "barber", "date", "time", "confirm"] as const;
export type BookingStep = (typeof STEPS)[number];

/** Where the visitor is in the booking; finished steps lead back to their choice. */
export async function BookingStepper({ current, links }: { current: BookingStep; links: Partial<Record<BookingStep, string>> }) {
  const t = await getTranslations("Booking");
  const position = STEPS.indexOf(current);
  return (
    <ol className="flex gap-1.5 sm:gap-3" aria-label={t("steps.label")}>
      {STEPS.map((step, i) => {
        const done = i < position;
        const href = done ? links[step] : undefined;
        const label = (
          <>
            <span aria-hidden className={`mb-3 block h-0.5 transition-colors duration-500 ${i <= position ? "bg-gold" : "bg-neutral-300"}`} />
            <span className={`text-sm ${i === position ? "" : "max-sm:sr-only"}`}>
              <span className="tabular-nums">{i + 1}.</span> {t(`steps.${step}`)}
            </span>
          </>
        );
        return (
          <li key={step} aria-current={i === position ? "step" : undefined} className={`min-w-0 ${i === position ? "flex-[2.5] sm:flex-1" : "flex-1 text-neutral-500"}`}>
            {href ? (
              <Link href={href} className="block hover:text-gold-light">
                {label}
              </Link>
            ) : (
              label
            )}
          </li>
        );
      })}
    </ol>
  );
}
