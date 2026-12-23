import { randomUUID } from "node:crypto";
import { afterAll, describe, expect, it } from "vitest";
import { adminClient, anonClient, SEED, signedIn } from "./helpers";

const SHOP_ID = "00000000-0000-0000-0000-000000000001";
const JPEG = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0, 0]);
const admin = adminClient();
const newPath = (folder = SHOP_ID) => `${folder}/${randomUUID()}.jpg`;
const uploaded: string[] = [];

afterAll(async () => {
  await admin.from("site_photos").delete().eq("shop_id", SHOP_ID).eq("slot", "why");
  if (uploaded.length) await admin.storage.from("site-photos").remove(uploaded);
});

describe("site photos", () => {
  it("the owner puts a picture in place and every visitor can see it", async () => {
    const owner = await signedIn(SEED.owner.email);
    const path = newPath();
    uploaded.push(path);
    const upload = await owner.storage.from("site-photos").upload(path, JPEG, { contentType: "image/jpeg" });
    expect(upload.error).toBeNull();
    const { error } = await owner.from("site_photos").insert({ shop_id: SHOP_ID, slot: "why", path });
    expect(error).toBeNull();

    const { data } = await anonClient().from("site_photos").select("path").eq("shop_id", SHOP_ID).eq("slot", "why").single();
    expect(data?.path).toBe(path);
    const file = await fetch(anonClient().storage.from("site-photos").getPublicUrl(path).data.publicUrl);
    expect(file.status).toBe(200);
    expect(file.headers.get("content-type")).toBe("image/jpeg");
  });

  it.each([
    ["a barber", SEED.barber.email],
    ["a visitor", null],
  ])("%s can neither add nor remove pictures", async (_who, email) => {
    const client = email ? await signedIn(email) : anonClient();
    const files = client.storage.from("site-photos");
    expect((await files.upload(newPath(), JPEG, { contentType: "image/jpeg" })).error).not.toBeNull();
    expect((await client.from("site_photos").insert({ shop_id: SHOP_ID, slot: "login", path: newPath() })).error).not.toBeNull();

    await files.remove(uploaded);
    await client.from("site_photos").delete().eq("shop_id", SHOP_ID).eq("slot", "why");
    expect((await admin.from("site_photos").select("slot").eq("slot", "why")).data).toHaveLength(1);
    expect((await admin.storage.from("site-photos").download(uploaded[0]!)).error).toBeNull();
    expect((await files.list(SHOP_ID)).data ?? []).toEqual([]);
  });

  it("the owner cannot write outside the shop's folder, nor send another kind of file", async () => {
    const files = (await signedIn(SEED.owner.email)).storage.from("site-photos");
    expect((await files.upload(newPath(randomUUID()), JPEG, { contentType: "image/jpeg" })).error).not.toBeNull();
    expect((await files.upload("loose.jpg", JPEG, { contentType: "image/jpeg" })).error).not.toBeNull();
    expect((await files.upload(newPath(), "<svg/>", { contentType: "image/svg+xml" })).error).not.toBeNull();
  });

  it("refuses unknown places and files of another shop", async () => {
    const owner = await signedIn(SEED.owner.email);
    expect((await owner.from("site_photos").insert({ shop_id: SHOP_ID, slot: "logo", path: newPath() })).error?.code).toBe("23514");
    expect((await owner.from("site_photos").insert({ shop_id: SHOP_ID, slot: "login", path: newPath(randomUUID()) })).error?.code).toBe("23514");
  });
});
