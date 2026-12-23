import { getTranslations } from "next-intl/server";
import { ltr } from "@/lib/auth/identifier";
import { firebaseConfig } from "../firebase";
import { SmsForm } from "./sms-form";

/** For a client whose number is not confirmed yet: what is hidden, and how to get it. */
export async function PhoneNotice({ phone }: { phone: string }) {
  const t = await getTranslations("Phone");
  return (
    <section className="flex flex-col gap-3 rounded-lg border border-gold/50 bg-gold/10 p-4 text-sm" data-testid="phone-notice">
      <h2 className="font-medium">{t("waitingTitle")}</h2>
      <p>{t("waiting", { phone: ltr(phone) })}</p>
      <p>{t("inShop")}</p>
      {firebaseConfig() ? <SmsForm phone={phone} /> : null}
    </section>
  );
}
