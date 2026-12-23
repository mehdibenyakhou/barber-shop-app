import { describe, expect, it } from "vitest";
import { detectPhone } from "@/features/install/platform";

const IPHONE = "Mozilla/5.0 (iPhone; CPU iPhone OS 18_7 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.0 Mobile/15E148 Safari/604.1";
const MAC = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.0 Safari/605.1.15";
const ANDROID = "Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Mobile Safari/537.36";
const WINDOWS = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Safari/537.36";

describe("detectPhone", () => {
  it.each([
    ["iPhone", IPHONE, 5, { os: "ios", inApp: false }],
    ["iPad, which says it is a Mac", MAC, 5, { os: "ios", inApp: false }],
    ["Mac", MAC, 0, null],
    ["Android phone", ANDROID, 5, { os: "android", inApp: false }],
    ["Windows with a touch screen", WINDOWS, 10, null],
    ["Instagram on iPhone", `${IPHONE} Instagram 410.0.0`, 5, { os: "ios", inApp: true }],
    ["Facebook on Android", `${ANDROID} [FB_IAB/FB4A;FBAV/540.0]`, 5, { os: "android", inApp: true }],
  ])("%s", (_name, userAgent, touchPoints, expected) => {
    expect(detectPhone(userAgent, touchPoints)).toEqual(expected);
  });
});
