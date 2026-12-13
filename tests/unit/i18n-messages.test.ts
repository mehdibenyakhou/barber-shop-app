import { describe, expect, it } from "vitest";
import ar from "@/i18n/messages/ar.json";
import en from "@/i18n/messages/en.json";
import fr from "@/i18n/messages/fr.json";
import { diffKeys, emptyValues, type MessageTree } from "@/i18n/check-messages";
import { locales } from "@/i18n/routing";

const messages: Record<(typeof locales)[number], MessageTree> = { fr, ar, en };

describe("translation files", () => {
  it.each(locales.filter((l) => l !== "fr"))("%s has exactly the same keys as fr", (locale) => {
    expect(diffKeys(messages.fr, messages[locale])).toEqual({ missing: [], extra: [] });
  });

  it.each(locales)("%s has no empty strings", (locale) => {
    expect(emptyValues(messages[locale])).toEqual([]);
  });
});

describe("diffKeys", () => {
  it("reports a key missing from a translation", () => {
    const reference = { Home: { title: "a", subtitle: "b" } };
    const candidate = { Home: { title: "a" } };
    expect(diffKeys(reference, candidate)).toEqual({ missing: ["Home.subtitle"], extra: [] });
  });
});
