"use client";

import { useTranslations } from "next-intl";
import { useState } from "react";
import { checkoutAction } from "@/features/checkout/actions";
import { checkoutTotals, PAYMENT_METHODS } from "@/features/checkout/form";
import type { Locale } from "@/i18n/routing";
import { formatMoney, parseMoneyInput } from "@/lib/money";

type Product = { id: string; name: string; price: number; stock: number };

type Props = {
  locale: Locale;
  currency: string;
  back: string;
  appointmentId: string;
  defaultService: string;
  products: Product[];
};

const input = "rounded-md border border-neutral-300 px-3 py-2";

/** The checkout form: method, amounts, products sold, with the total kept up to date. */
export function CheckoutForm({ locale, currency, back, appointmentId, defaultService, products }: Props) {
  const t = useTranslations("Checkout");
  const [service, setService] = useState(defaultService);
  const [tip, setTip] = useState("");
  const [quantities, setQuantities] = useState<Record<string, string>>({});

  const serviceAmount = parseMoneyInput(service, currency) ?? 0;
  const tipAmount = tip.trim() === "" ? 0 : (parseMoneyInput(tip, currency) ?? 0);
  const lines = products.map((p) => ({ quantity: Math.max(0, Math.trunc(Number(quantities[p.id] || 0)) || 0), unitPrice: p.price }));
  const totals = checkoutTotals(serviceAmount, lines, tipAmount);
  const show = (amount: number) => formatMoney({ amount, currency }, locale);

  return (
    <form action={checkoutAction} className="flex flex-col gap-5">
      <input type="hidden" name="locale" value={locale} />
      <input type="hidden" name="back" value={back} />
      <input type="hidden" name="appointmentId" value={appointmentId} />

      <fieldset className="flex flex-col gap-2">
        <legend className="mb-2 text-sm font-medium">{t("method")}</legend>
        <div className="flex flex-wrap gap-2">
          {PAYMENT_METHODS.map((method, i) => (
            <label key={method} className="chip cursor-pointer">
              <input type="radio" name="method" value={method} defaultChecked={i === 0} className="sr-only" />
              {t(`methods.${method}`)}
            </label>
          ))}
        </div>
        <p className="text-xs text-neutral-500">{t("noCardData")}</p>
      </fieldset>

      <div className="grid gap-3 sm:grid-cols-2">
        <label className="flex flex-col gap-1 text-sm">
          <span className="font-medium">{t("service", { currency })}</span>
          <input name="service" required inputMode="decimal" dir="ltr" className={input} value={service} onChange={(e) => setService(e.target.value)} />
        </label>
        <label className="flex flex-col gap-1 text-sm">
          <span className="font-medium">{t("tip", { currency })}</span>
          <input name="tip" inputMode="decimal" dir="ltr" className={input} value={tip} onChange={(e) => setTip(e.target.value)} placeholder="0" />
        </label>
      </div>

      <fieldset className="flex flex-col gap-2">
        <legend className="mb-2 text-sm font-medium">{t("products")}</legend>
        {products.length === 0 ? <p className="text-sm text-neutral-500">{t("noProducts")}</p> : null}
        <ul className="choice-card flex flex-col gap-2">
          {products.map((p) => (
            <li key={p.id} className="flex flex-wrap items-center justify-between gap-3 text-sm" data-testid="checkout-product">
              <span>
                <span className="font-medium">{p.name}</span>{" "}
                <span className="text-neutral-500">
                  · {show(p.price)} · {t("inStock", { count: p.stock })}
                </span>
              </span>
              <input
                type="number"
                name={`qty:${p.id}`}
                aria-label={t("quantityOf", { name: p.name })}
                min={0}
                max={p.stock}
                step={1}
                disabled={p.stock === 0}
                placeholder="0"
                className={`${input} w-24`}
                value={quantities[p.id] ?? ""}
                onChange={(e) => setQuantities((q) => ({ ...q, [p.id]: e.target.value }))}
              />
            </li>
          ))}
        </ul>
      </fieldset>

      <dl className="choice-card grid grid-cols-2 gap-1 text-sm" data-testid="checkout-total">
        <dt>{t("serviceLine")}</dt>
        <dd className="text-end">{show(serviceAmount)}</dd>
        <dt>{t("productsLine")}</dt>
        <dd className="text-end">{show(totals.productsAmount)}</dd>
        <dt>{t("tipLine")}</dt>
        <dd className="text-end">{show(totals.tipAmount)}</dd>
        <dt className="text-base font-semibold text-gold-light">{t("toCollect")}</dt>
        <dd className="text-end text-base font-semibold text-gold-light" data-testid="to-collect">{show(totals.collected)}</dd>
      </dl>

      <button type="submit" className="btn btn-primary btn-lg self-start">
        {t("submit")}
      </button>
    </form>
  );
}
