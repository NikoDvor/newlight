import { describe, expect, it } from "vitest";
import { appName, cleanBrand, firmManifest, loginPath, safeHex } from "@/lib/firmBrand";

describe("firm white label", () => {
  it("keeps only safe images and colors", () => {
    const b = cleanBrand({ firm_id: "f1", slug: "cedar", name: "Cedar Wealth", logo: "https://x.com/l.png", icon: "javascript:alert(1)", color: "red", accent: "#123456" })!;
    expect(b.logo).toBe("https://x.com/l.png");
    expect(b.icon).toBe("https://x.com/l.png");
    expect(b.color).toBeNull();
    expect(b.accent).toBe("#123456");
    expect(cleanBrand({})).toBeNull();
    expect(safeHex("#fff")).toBe("#fff");
    expect(safeHex("blue")).toBe("#2563eb");
  });
  it("names the app and its sign-in page after the firm", () => {
    const b = cleanBrand({ firm_id: "f1", slug: "cedar wealth", name: "Cedar Wealth Partners", app_name: "Cedar" })!;
    expect(appName(b)).toBe("Cedar");
    expect(loginPath(b)).toBe("/login/cedar%20wealth");
    const m = firmManifest({ ...b, icon: "https://x.com/i.png" }, "https://app.cedar.com");
    expect(m.start_url).toBe("https://app.cedar.com/login/cedar%20wealth");
    expect(m.icons).toHaveLength(2);
    expect(JSON.stringify(m)).not.toMatch(/NewLight/i);
  });
});

import { whiteLabel } from "@/lib/firmBrand";
describe("white-label words", () => {
  it("never shows NewLight in a firm account", () => {
    expect(whiteLabel("Content NewLight makes for you")).toBe("Content your marketing team makes for you");
    expect(whiteLabel("NewLight finished 3 pieces")).toBe("Your marketing team finished 3 pieces");
    expect(whiteLabel("AI helped write it: NewLight AI")).toBe("AI helped write it: AI");
    expect(whiteLabel("In-app calling (NewLight staff)")).toBe("In-app calling (support team)");
    expect(whiteLabel("Leads from NewLight channels")).toBe("Leads from our marketing channels");
    expect(whiteLabel("Plain text")).toBe("Plain text");
    for (const t of ["What NewLight did", "Powered by NewLight", "NewLight's work", "NEWLIGHT"]) expect(whiteLabel(t)).not.toMatch(/newlight/i);
  });
});

import { appDomainOk } from "@/lib/firmBrand";
it("accepts only a real firm app address", () => {
  expect(appDomainOk("app.cedarwealth.com")).toBe(true);
  expect(appDomainOk("app.newlight-app.com")).toBe(false);
  expect(appDomainOk("localhost")).toBe(false);
});

import { brandColorList, brandProblems } from "@/components/firm/BrandPreview";
it("checks the Form 4 brand box", () => {
  expect(brandColorList("#0B3D91, #F2A900, #fff")).toEqual(["#0B3D91", "#F2A900"]);
  expect(brandProblems({ logo_url: "http://x.com/l.png", brand_colors: "blue", app_domain: "nope" })).toHaveLength(3);
  expect(brandProblems({ logo_url: "https://x.com/l.png", brand_colors: "#0B3D91", app_domain: "app.cedar.com" })).toEqual([]);
});

import { logoColors } from "@/components/firm/BrandColorPicker";
it("reads a logo's main colors, skipping white and grey", () => {
  const px = new Uint8ClampedArray(16 * 30);
  for (let i = 0; i < px.length; i += 4) { const navy = i < 16 * 20; px.set(navy ? [11, 61, 145, 255] : [255, 255, 255, 255], i); }
  const c = logoColors(px);
  expect(c[0]).toBe("#0B3D91");
  expect(c).not.toContain("#FFFFFF");
});

import { installMode, teamAppLink } from "@/lib/firmBrand";
describe("firm landing page — get the app", () => {
  it("picks the right install help", () => {
    expect(installMode({ installed: true, canInstall: true, ios: false })).toBe("hidden");
    expect(installMode({ installed: false, canInstall: true, ios: false })).toBe("button");
    expect(installMode({ installed: false, canInstall: false, ios: true })).toBe("ios");
    expect(installMode({ installed: false, canInstall: false, ios: false })).toBe("other");
  });
  it("sends the firm's own address when set, else its /login link", () => {
    expect(teamAppLink({ slug: "clark", firm_id: "f1", domain: "app.clarkwealth.com" }, "https://newlight-app.com")).toBe("https://app.clarkwealth.com");
    expect(teamAppLink({ slug: "clark", firm_id: "f1", domain: null }, "https://newlight-app.com")).toBe("https://newlight-app.com/login/clark");
    expect(teamAppLink({ slug: "clark", firm_id: "f1", domain: "newlight-app.com" }, "https://newlight-app.com")).toBe("https://newlight-app.com/login/clark");
  });
});

describe("a NewLight channel (Dec 28)", () => {
  it("reads as the marketing team's channel", () => {
    expect(whiteLabel("Only what's traced to a NewLight channel counts here.")).toBe("Only what's traced to a channel your marketing team runs counts here.");
  });
});

describe("appName clipping", () => {
  it("cuts long names at a word, never mid-word", async () => {
    const { appName } = await import("@/lib/firmBrand");
    expect(appName({ name: "Summit Shield Insurance · Enterprise (Demo)", app_name: null } as never)).toBe("Summit Shield Insurance · Enterprise");
    expect(appName({ name: "Short Name", app_name: null } as never)).toBe("Short Name");
    expect(appName({ name: "A".repeat(50), app_name: null } as never)).toHaveLength(40);
  });
});
