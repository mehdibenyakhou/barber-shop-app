export type Phone = { os: "ios" | "android"; /** Browser built into another app: it cannot add to the home screen. */ inApp: boolean };

const IN_APP = /Instagram|FBAN|FBAV|FB_IAB|TikTok|musical_ly|BytedanceWebview|Snapchat/i;

/** Which home screen instructions fit this device, or null on a computer. */
export function detectPhone(userAgent: string, maxTouchPoints: number): Phone | null {
  const inApp = IN_APP.test(userAgent);
  if (/Android/i.test(userAgent)) return { os: "android", inApp };
  // An iPad says it is a Mac; a real Mac has no touch screen.
  const ipad = /Macintosh/.test(userAgent) && maxTouchPoints > 1;
  return /iPhone|iPad|iPod/.test(userAgent) || ipad ? { os: "ios", inApp } : null;
}
