import { describe, expect, it } from "bun:test";
import {
  googleReturnPath,
  isGuestAuthPath,
  isPrivatePath,
  sanitizeNextPath,
} from "@/lib/auth/routes";

describe("auth route guards and redirect sanitization", () => {
  it("returns Google users only to private paths without forwarding query data", () => {
    expect(googleReturnPath("/rencana/123?tab=wishes#detail")).toBe("/rencana/123");
    expect(googleReturnPath("/transaksi?q=rahasia")).toBe("/transaksi");
    for (const path of [undefined, "/masuk", "//example.org", "/auth/callback", "/beranda/../masuk"]) {
      expect(googleReturnPath(path)).toBe("/beranda");
    }
  });

  it("classifies private and guest auth paths accurately", () => {
    expect(isPrivatePath("/beranda")).toBe(true);
    expect(isPrivatePath("/rencana/123")).toBe(true);
    expect(isPrivatePath("/mulai")).toBe(true);
    expect(isPrivatePath("/pengaturan")).toBe(true);
    expect(isPrivatePath("/")).toBe(false);
    expect(isPrivatePath("/masuk")).toBe(false);

    expect(isGuestAuthPath("/masuk")).toBe(true);
    expect(isGuestAuthPath("/daftar")).toBe(true);
    expect(isGuestAuthPath("/lupa-sandi")).toBe(true);
    expect(isGuestAuthPath("/atur-sandi")).toBe(false);
    expect(isGuestAuthPath("/beranda")).toBe(false);
  });

  it("rejects open redirect targets", () => {
    expect(sanitizeNextPath("/beranda")).toBe("/beranda");
    expect(sanitizeNextPath("/rencana?tab=wishes")).toBe("/rencana?tab=wishes");
    expect(sanitizeNextPath("https://evil.example")).toBe("/beranda");
    expect(sanitizeNextPath("//evil.example")).toBe("/beranda");
    expect(sanitizeNextPath("/\\evil")).toBe("/beranda");
    expect(sanitizeNextPath("javascript:alert(1)")).toBe("/beranda");
    expect(sanitizeNextPath(null, "/mulai")).toBe("/mulai");
  });
});
