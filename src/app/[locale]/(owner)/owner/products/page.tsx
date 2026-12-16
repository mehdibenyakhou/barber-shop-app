import { getLocale, getTranslations } from "next-intl/server";
import { ActionForm } from "@/components/ui/action-form";
import { Field } from "@/components/ui/field";
import { adjustStockAction, saveProductAction, toggleProductAction } from "@/features/products/actions";
import { isLowStock, type ProductRow } from "@/features/products/schemas";
import { getCurrentProfile, getShop } from "@/lib/auth/session";
import type { Locale } from "@/i18n/routing";
import { formatMoney, intlLocale, toDecimalString } from "@/lib/money";
import { createClient } from "@/lib/supabase/server";

type Movement = { id: string; product_id: string; delta: number; reason: "restock" | "adjustment" | "sale"; note: string | null; created_at: string };

export default async function ProductsPage() {
  const t = await getTranslations("Owner.products");
  const locale = (await getLocale()) as Locale;
  const profile = await getCurrentProfile();
  if (!profile) return null;
  const shop = await getShop(profile.shopId);
  const supabase = await createClient();
  const [{ data: products }, { data: movements }] = await Promise.all([
    supabase
      .from("products")
      .select("id, name, cost_amount, price_amount, low_stock_threshold, quantity, active")
      .eq("shop_id", profile.shopId)
      .order("active", { ascending: false })
      .order("name"),
    supabase
      .from("stock_movements")
      .select("id, product_id, delta, reason, note, created_at")
      .eq("shop_id", profile.shopId)
      .order("created_at", { ascending: false })
      .limit(300),
  ]);
  const history = new Map<string, Movement[]>();
  for (const m of (movements ?? []) as Movement[]) {
    const list = history.get(m.product_id) ?? [];
    if (list.length < 5) list.push(m);
    history.set(m.product_id, list);
  }
  const rows = (products ?? []) as ProductRow[];
  const low = rows.filter((p) => p.active && isLowStock(p));
  const dateTime = new Intl.DateTimeFormat(intlLocale(locale), { dateStyle: "short", timeStyle: "short", timeZone: shop.timezone, hourCycle: "h23" });
  const price = (amount: number) => formatMoney({ amount, currency: shop.currency }, locale);

  const fields = (product?: ProductRow) => (
    <>
      <input type="hidden" name="locale" value={locale} />
      {product ? <input type="hidden" name="id" value={product.id} /> : null}
      <Field label={t("name")} name="name" defaultValue={product?.name} required maxLength={80} />
      <div className="grid gap-3 sm:grid-cols-3">
        <Field
          label={t("cost", { currency: shop.currency })}
          name="cost"
          inputMode="decimal"
          dir="ltr"
          defaultValue={product ? toDecimalString(product.cost_amount, shop.currency) : ""}
        />
        <Field
          label={t("price", { currency: shop.currency })}
          name="price"
          inputMode="decimal"
          dir="ltr"
          required
          defaultValue={product ? toDecimalString(product.price_amount, shop.currency) : ""}
        />
        <Field label={t("threshold")} name="lowStockThreshold" type="number" min={0} max={100000} defaultValue={product?.low_stock_threshold ?? 3} required />
      </div>
      {product ? null : <Field label={t("initialQuantity")} name="initialQuantity" type="number" min={0} max={100000} defaultValue={0} />}
    </>
  );

  return (
    <main className="flex flex-col gap-6">
      <div>
        <h1 className="text-2xl font-semibold">{t("title")}</h1>
        <p className="text-sm text-neutral-600">{t("intro")}</p>
      </div>

      {low.length > 0 ? (
        <p role="alert" className="rounded-lg border border-amber-400/40 bg-amber-500/10 p-3 text-sm text-amber-200" data-testid="low-stock-alert">
          {t("lowAlert", { count: low.length, names: low.map((p) => p.name).join(", ") })}
        </p>
      ) : null}

      {rows.length === 0 ? <p className="text-sm text-neutral-600">{t("empty")}</p> : null}
      <ul className="flex flex-col gap-3">
        {rows.map((product) => (
          <li key={product.id} className="choice-card flex flex-col gap-3" data-testid="product-row">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-col">
                <span className="font-medium">
                  {product.name}
                  {!product.active ? <span className="ms-2 rounded bg-neutral-700 px-2 text-xs">{t("inactive")}</span> : null}
                </span>
                <span className="text-sm text-neutral-600">
                  {t("priceLine", { price: price(product.price_amount), cost: price(product.cost_amount) })}
                </span>
              </div>
              <div className="flex items-center gap-3">
                <span
                  className={`chip ${product.active && isLowStock(product) ? "border-amber-400 text-amber-200" : ""}`}
                  data-testid="quantity"
                >
                  {t("inStock", { count: product.quantity })}
                  {product.active && isLowStock(product) ? ` · ${t("low")}` : ""}
                </span>
                <form action={toggleProductAction}>
                  <input type="hidden" name="locale" value={locale} />
                  <input type="hidden" name="id" value={product.id} />
                  <input type="hidden" name="active" value={product.active ? "false" : "true"} />
                  <button type="submit" className="btn btn-ghost btn-sm">
                    {product.active ? t("deactivate") : t("activate")}
                  </button>
                </form>
              </div>
            </div>

            <details>
              <summary className="cursor-pointer text-sm">{t("stockTitle")}</summary>
              <div className="flex flex-col gap-3 pt-3">
                <ActionForm action={adjustStockAction} submitLabel={t("record")} resetOnSuccess>
                  <input type="hidden" name="locale" value={locale} />
                  <input type="hidden" name="productId" value={product.id} />
                  <div className="grid gap-3 sm:grid-cols-3">
                    <label className="flex flex-col gap-1 text-sm">
                      {t("reason")}
                      <select name="reason" defaultValue="restock" className="rounded-md border border-neutral-300 bg-transparent px-3 py-2">
                        <option value="restock">{t("reasons.restock")}</option>
                        <option value="adjustment">{t("reasons.adjustment")}</option>
                      </select>
                    </label>
                    <Field label={t("delta")} name="delta" type="number" min={-100000} max={100000} required dir="ltr" />
                    <Field label={t("note")} name="note" maxLength={200} />
                  </div>
                  <p className="text-xs text-neutral-500">{t("deltaHint")}</p>
                </ActionForm>
                {(history.get(product.id) ?? []).length > 0 ? (
                  <ul className="flex flex-col gap-1 text-sm" aria-label={t("history")}>
                    {(history.get(product.id) ?? []).map((m) => (
                      <li key={m.id} className="flex flex-wrap gap-2" data-testid="movement">
                        <span dir="ltr" className={m.delta > 0 ? "text-green-400" : "text-red-400"}>
                          {m.delta > 0 ? `+${m.delta}` : m.delta}
                        </span>
                        <span>{t(`reasons.${m.reason}`)}</span>
                        {m.note ? <span className="text-neutral-500">· {m.note}</span> : null}
                        <span className="text-neutral-500">· {dateTime.format(new Date(m.created_at))}</span>
                      </li>
                    ))}
                  </ul>
                ) : null}
              </div>
            </details>

            <details>
              <summary className="cursor-pointer text-sm">{t("edit")}</summary>
              <div className="pt-3">
                <ActionForm action={saveProductAction} submitLabel={t("save")}>
                  {fields(product)}
                </ActionForm>
              </div>
            </details>
          </li>
        ))}
      </ul>

      <section className="rounded-lg border border-dashed border-neutral-300 p-4">
        <h2 className="mb-3 font-medium">{t("add")}</h2>
        <ActionForm action={saveProductAction} submitLabel={t("create")} resetOnSuccess>
          {fields()}
        </ActionForm>
      </section>
    </main>
  );
}
