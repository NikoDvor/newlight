import { describe, it, expect } from "vitest";
import { encryptPayload, newVapidKeys, vapidAuth, b64u, unb64u, pushBody } from "../../supabase/functions/_shared/webPush";

const enc = new TextEncoder();
const cat = (...p: Uint8Array[]) => { const o = new Uint8Array(p.reduce((n, x) => n + x.length, 0)); let i = 0; for (const x of p) { o.set(x, i); i += x.length; } return o; };
const hmac = async (k: Uint8Array, d: Uint8Array) => new Uint8Array(await crypto.subtle.sign("HMAC", await crypto.subtle.importKey("raw", k as BufferSource, { name: "HMAC", hash: "SHA-256" }, false, ["sign"]), d as BufferSource));

describe("web push (Dec 28 2026)", () => {
  it("encrypts so the browser can decrypt it (RFC 8291 round trip)", async () => {
    const ua = await crypto.subtle.generateKey({ name: "ECDH", namedCurve: "P-256" }, true, ["deriveBits"]);
    const uaPub = new Uint8Array(await crypto.subtle.exportKey("raw", ua.publicKey));
    const auth = crypto.getRandomValues(new Uint8Array(16));
    const msg = pushBody({ title: "Content waiting for approval", message: "3 posts", url: "/firm/compliance" });
    const body = await encryptPayload(msg, b64u(uaPub), b64u(auth));
    // decrypt as the browser would
    const salt = body.slice(0, 16), idlen = body[20], asPub = body.slice(21, 21 + idlen), ct = body.slice(21 + idlen);
    const asKey = await crypto.subtle.importKey("raw", asPub, { name: "ECDH", namedCurve: "P-256" }, false, []);
    const shared = new Uint8Array(await crypto.subtle.deriveBits({ name: "ECDH", public: asKey }, ua.privateKey, 256));
    const ikm = await hmac(await hmac(auth, shared), cat(enc.encode("WebPush: info\0"), uaPub, asPub, new Uint8Array([1])));
    const prk = await hmac(salt, ikm);
    const cek = (await hmac(prk, cat(enc.encode("Content-Encoding: aes128gcm\0"), new Uint8Array([1])))).slice(0, 16);
    const nonce = (await hmac(prk, cat(enc.encode("Content-Encoding: nonce\0"), new Uint8Array([1])))).slice(0, 12);
    const pt = new Uint8Array(await crypto.subtle.decrypt({ name: "AES-GCM", iv: nonce }, await crypto.subtle.importKey("raw", cek, "AES-GCM", false, ["decrypt"]), ct));
    expect(pt.at(-1)).toBe(2);
    expect(JSON.parse(new TextDecoder().decode(pt.slice(0, -1)))).toEqual({ title: "Content waiting for approval", body: "3 posts", url: "/firm/compliance" });
  });
  it("signs a VAPID header the push service can verify", async () => {
    const k = await newVapidKeys();
    expect(unb64u(k.publicKey).length).toBe(65);
    const h = await vapidAuth("https://fcm.googleapis.com/fcm/send/abc", k.publicKey, k.privateJwk);
    const [, jwt] = /t=([^,]+)/.exec(h)!;
    const [hd, bd, sg] = jwt.split(".");
    expect(JSON.parse(new TextDecoder().decode(unb64u(bd))).aud).toBe("https://fcm.googleapis.com");
    const pub = await crypto.subtle.importKey("raw", unb64u(k.publicKey), { name: "ECDSA", namedCurve: "P-256" }, false, ["verify"]);
    expect(await crypto.subtle.verify({ name: "ECDSA", hash: "SHA-256" }, pub, unb64u(sg), enc.encode(`${hd}.${bd}`))).toBe(true);
  });
});
