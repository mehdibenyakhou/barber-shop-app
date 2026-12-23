import { getTranslations } from "next-intl/server";
import { ltr } from "@/lib/auth/identifier";
import { firebaseConfig } from "../firebase";
import { SmsForm } from "./sms-form";

/** For a client whose number is not confirmed yet: what is hidden, and how to get it. */
export async function PhoneNotice({ phone }: { phone: string }) {
  const t = await getTranslations("Phone");
  return (
    <section className="card flex flex-col gap-4 border-gold/50 text-sm" data-testid="phone-notice">
      <h2 className="section-title">{t("waitingTitle")}</h2>
      <p>{t("waiting", { phone: ltr(phone) })}</p>
      <p>{t("inShop")}</p>
      {firebaseConfig() ? <SmsForm phone={phone} /> : null}
    </section>
  );
}
