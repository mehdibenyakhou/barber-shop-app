import { detectPhone, type Phone } from "./platform";

/** Chromium only, not in the TypeScript DOM types. */
interface BeforeInstallPromptEvent extends Event {
  prompt(): Promise<{ outcome: "accepted" | "dismissed" }>;
}

export type InstallState = { phone: Phone | null; canPrompt: boolean; installed: boolean };

/** Nothing to offer: on the server, on a computer, or when already opened from the home screen. */
const HIDDEN: InstallState = { phone: null, canPrompt: false, installed: false };

let state = HIDDEN;
let promptEvent: BeforeInstallPromptEvent | null = null;
const listeners = new Set<() => void>();

function update(change: Partial<InstallState>) {
  state = { ...state, ...change };
  listeners.forEach((notify) => notify());
}

// Chrome sends the event once per page load, on whichever page comes first: listen from the start
// (this module is loaded by instrumentation-client.ts) and keep it until the button is shown.
if (typeof window !== "undefined" && !window.matchMedia("(display-mode: standalone)").matches) {
  state = { ...HIDDEN, phone: detectPhone(navigator.userAgent, navigator.maxTouchPoints) };
  window.addEventListener("beforeinstallprompt", (event) => {
    event.preventDefault(); // our button replaces Chrome's own banner
    promptEvent = event as BeforeInstallPromptEvent;
    update({ canPrompt: true });
  });
  window.addEventListener("appinstalled", () => {
    promptEvent = null;
    update({ canPrompt: false, installed: true });
  });
}

export function subscribe(notify: () => void) {
  listeners.add(notify);
  return () => {
    listeners.delete(notify);
  };
}

export const getInstallState = () => state;
export const getServerInstallState = () => HIDDEN;

/** Opens the browser's own dialog. An event works once; after a refusal the written steps remain. */
export async function promptInstall() {
  const event = promptEvent;
  if (!event) return;
  promptEvent = null;
  await event.prompt();
  // Chrome may already have sent a new event while the dialog was open.
  update({ canPrompt: promptEvent !== null });
}
