import { getTranslations } from "next-intl/server";
import { loadHomeData } from "@/features/home/content";
import { Link } from "@/i18n/navigation";

/** The sections of the home page. Reviews only once the owner has added some. */
export async function siteSections() {
  const [t, { content, barbers }] = await Promise.all([getTranslations("Nav"), loadHomeData()]);
  return [
    { hash: undefined, label: t("home") },
    { hash: "services", label: t("services") },
    ...(barbers.length ? [{ hash: "barbers", label: t("barbers") }] : []),
    { hash: "gallery", label: t("gallery") },
    ...(content.reviews?.length ? [{ hash: "reviews", label: t("reviews") }] : []),
    { hash: "contact", label: t("contact") },
  ];
}

type Props = { className: string; linkClassName: string; /** Tells this menu from the main one. */ label?: string };

export async function SiteNav({ className, linkClassName, label }: Props) {
  const [t, sections] = await Promise.all([getTranslations("Nav"), siteSections()]);
  return (
    <nav aria-label={label ?? t("label")} className={className}>
      {sections.map(({ hash, label: name }) => (
        <Link key={name} href={{ pathname: "/", hash }} className={linkClassName}>
          {name}
        </Link>
      ))}
    </nav>
  );
}
