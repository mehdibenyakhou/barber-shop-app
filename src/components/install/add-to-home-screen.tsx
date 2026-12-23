"use client";

import { useTranslations } from "next-intl";
import { useState, useSyncExternalStore } from "react";
import { getInstallState, getServerInstallState, promptInstall, subscribe } from "@/features/install/prompt-store";

/** Puts the shop's icon on the phone: the browser's dialog where there is one, else the steps to follow. */
export function AddToHomeScreen({ shopName }: { shopName: string }) {
  const t = useTranslations("Install");
  const { phone, canPrompt, installed } = useSyncExternalStore(subscribe, getInstallState, getServerInstallState);
  const [open, setOpen] = useState(false);

  if (installed) {
    return (
      <p role="status" className="text-center text-sm text-green-700">
        {t("done")}
      </p>
    );
  }
  if (!phone) return null;

  const ios = phone.os === "ios";
  const steps = ios ? [t("iosShare"), t("iosAdd"), t("iosConfirm")] : [t("androidMenu"), t("androidAdd"), t("androidConfirm")];
  const showSteps = open && !canPrompt;
  return (
    <div className="flex flex-col items-center gap-3" data-testid="add-to-home-screen">
      <button
        type="button"
        className="btn btn-secondary w-full max-w-xs"
        aria-expanded={canPrompt ? undefined : showSteps}
        aria-controls={canPrompt ? undefined : "install-steps"}
        onClick={() => (canPrompt ? void promptInstall() : setOpen((o) => !o))}
      >
        <PhoneIcon />
        {t("button")}
      </button>
      <div id="install-steps" hidden={!showSteps} className="choice-card w-full text-sm">
        {phone.inApp ? (
          <p>{t(ios ? "inAppIos" : "inAppAndroid")}</p>
        ) : (
          <ol className="flex flex-col gap-3">
            {steps.map((step, i) => (
              <li key={step} className="flex items-start gap-3">
                <span aria-hidden className="grid size-6 shrink-0 place-items-center rounded-full bg-gold text-xs font-bold text-ink">
                  {i + 1}
                </span>
                <span className="min-w-0 flex-1 pt-0.5">{step}</span>
                {ios && i === 0 ? <ShareIcon /> : null}
              </li>
            ))}
          </ol>
        )}
      </div>
      <p className="text-center text-xs text-neutral-500">{t("hint", { shop: shopName })}</p>
    </div>
  );
}

const icon = "size-5 shrink-0 fill-none stroke-current";

function PhoneIcon() {
  return (
    <svg viewBox="0 0 24 24" className={icon} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <rect x="6" y="2" width="12" height="20" rx="2.5" />
      <path d="M12 8v6M9 11h6" />
    </svg>
  );
}

/** Safari's Share symbol, so the client knows what to look for. */
function ShareIcon() {
  return (
    <svg viewBox="0 0 24 24" className={`${icon} text-gold-light`} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d="M12 15V3M8 7l4-4 4 4M8 10H6v11h12V10h-2" />
    </svg>
  );
}
