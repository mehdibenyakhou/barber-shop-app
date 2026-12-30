import { getLocale, getTranslations } from "next-intl/server";
import { ltr } from "@/lib/auth/identifier";
import { confirmClientPhoneAction } from "../actions";

/** For the staff: confirm the number of a client's account, or undo a mistake. */
export async function StaffPhoneCheck({ clientId, phone, confirmed }: { clientId: string; phone: string; confirmed: boolean }) {
  const t = await getTranslations("Phone");
  const locale = await getLocale();
  return (
    <form
      action={confirmClientPhoneAction}
      className={confirmed ? "flex flex-wrap items-center gap-3 text-sm" : "flex flex-col items-start gap-3 rounded-lg border border-gold/50 bg-gold/10 p-4 text-sm"}
      data-testid="staff-phone-check"
    >
      <input type="hidden" name="locale" value={locale} />
      <input type="hidden" name="clientId" value={clientId} />
      <input type="hidden" name="confirmed" value={confirmed ? "false" : "true"} />
      {confirmed ? (
        <>
          <span className="text-green-700">✓ {t("staffConfirmed")}</span>
          <button type="submit" className="link">
            {t("staffUndo")}
          </button>
        </>
      ) : (
        <>
          <p className="font-medium">
            <a href={`tel:${phone}`} className="link">
              {t("staffTitle", { phone: ltr(phone) })}
            </a>
          </p>
          <p>{t("staffHow")}</p>
          <button type="submit" className="btn btn-primary btn-sm">
            {t("staffConfirm")}
          </button>
        </>
      )}
    </form>
  );
}
