/** The part of Google's reCAPTCHA v2 script used here. */
type Grecaptcha = {
  ready: (callback: () => void) => void;
  render: (
    container: HTMLElement,
    options: { sitekey: string; size: "invisible"; callback: (token: string) => void; "error-callback": () => void },
  ) => number;
  execute: (widget: number) => void;
};

let script: Promise<Grecaptcha> | undefined;

function loadScript(locale: string): Promise<Grecaptcha> {
  script ??= new Promise<Grecaptcha>((resolve, reject) => {
    const tag = document.createElement("script");
    tag.src = `https://www.google.com/recaptcha/api.js?render=explicit&hl=${locale}`;
    tag.async = true;
    tag.onload = () => {
      const { grecaptcha } = window as unknown as { grecaptcha: Grecaptcha };
      grecaptcha.ready(() => resolve(grecaptcha));
    };
    tag.onerror = () => {
      script = undefined; // offline or blocked: the next tap tries again
      tag.remove();
      reject(new Error("reCAPTCHA did not load"));
    };
    document.head.append(tag);
  });
  return script;
}

/** Runs the robot check (invisible for most people) and returns its single-use token. */
export async function recaptchaToken(host: HTMLElement, siteKey: string, locale: string): Promise<string> {
  const grecaptcha = await loadScript(locale);
  return new Promise((resolve, reject) => {
    // A new element each time: reCAPTCHA refuses to render twice in the same one.
    const container = document.createElement("div");
    host.replaceChildren(container);
    const widget = grecaptcha.render(container, {
      sitekey: siteKey,
      size: "invisible",
      callback: resolve,
      "error-callback": () => reject(new Error("reCAPTCHA failed")),
    });
    // Google does not tell when someone closes the picture puzzle: give the button back.
    setTimeout(() => reject(new Error("reCAPTCHA not completed")), 120_000);
    grecaptcha.execute(widget);
  });
}
