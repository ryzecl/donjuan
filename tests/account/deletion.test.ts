import { expect, test } from "bun:test";
import { confirmsOwnAccount, hasRecentLogin } from "@/lib/account/deletion";

test("deletion requires a recent password or Google sign-in, not a refreshed token", () => {
  for (const method of ["oauth", "password"]) {
    expect(hasRecentLogin([{ method, timestamp: 400 }], 1000)).toBe(true);
    expect(hasRecentLogin([{ method, timestamp: 399 }], 1000)).toBe(false);
    expect(hasRecentLogin([{ method, timestamp: 1001 }], 1000)).toBe(false);
  }
  expect(hasRecentLogin([{ method: "token_refresh", timestamp: 999 }], 1000)).toBe(false);
  expect(hasRecentLogin(["password"], 1000)).toBe(false);
  expect(hasRecentLogin(undefined, 1000)).toBe(false);
});

test("deletion requires deliberate confirmation for the same signed-in account", () => {
  const form = new FormData();
  const email = "user@example.invalid";
  form.set("account", email);
  form.set("confirmation", "HAPUS");
  expect(confirmsOwnAccount(form, email)).toBe(false);
  form.set("acknowledge", "yes");
  expect(confirmsOwnAccount(form, email)).toBe(true);
  expect(confirmsOwnAccount(form, "other@example.invalid")).toBe(false);
  form.set("confirmation", "");
  expect(confirmsOwnAccount(form, email)).toBe(false);
});
