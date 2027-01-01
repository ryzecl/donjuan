import type { EmailOtpType } from "@supabase/supabase-js";
import { NextResponse, type NextRequest } from "next/server";
import { sanitizeNextPath } from "@/lib/auth/routes";
import { createClient } from "@/lib/supabase/server";

function noStoreRedirect(url: string) {
  const response = NextResponse.redirect(url);
  response.headers.set("Cache-Control", "no-store, private");
  return response;
}

export async function GET(request: NextRequest) {
  const { searchParams, origin } = new URL(request.url);
  const code = searchParams.get("code");
  const tokenHash = searchParams.get("token_hash");
  const type = searchParams.get("type") as EmailOtpType | null;
  const fallback = type === "recovery" ? "/atur-sandi" : "/beranda";
  const next = sanitizeNextPath(searchParams.get("next"), fallback);

  const supabase = await createClient();

  if (code) {
    const { error } = await supabase.auth.exchangeCodeForSession(code);
    if (!error) {
      return noStoreRedirect(`${origin}${next}`);
    }
  } else if (tokenHash && type) {
    const { error } = await supabase.auth.verifyOtp({
      type,
      token_hash: tokenHash,
    });
    if (!error) {
      const target = type === "recovery" ? "/atur-sandi" : next;
      return noStoreRedirect(`${origin}${target}`);
    }
  }

  const errorTarget =
    type === "recovery" || next === "/atur-sandi"
      ? "/lupa-sandi?error=link_expired"
      : "/masuk?error=link_expired";

  return noStoreRedirect(`${origin}${errorTarget}`);
}
