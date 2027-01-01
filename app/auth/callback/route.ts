import type { EmailOtpType } from "@supabase/supabase-js";
import { NextResponse, type NextRequest } from "next/server";
import { GOOGLE_RETURN_COOKIE, googleReturnPath, sanitizeNextPath } from "@/lib/auth/routes";
import { createClient } from "@/lib/supabase/server";

function noStoreRedirect(url: string) {
  const response = NextResponse.redirect(url);
  response.headers.set("Cache-Control", "no-store, private");
  return response;
}

export async function GET(request: NextRequest) {
  const { searchParams } = new URL(request.url);
  const origin = new URL(process.env.NEXT_PUBLIC_APP_URL || request.url).origin;
  const code = searchParams.get("code");
  const tokenHash = searchParams.get("token_hash");
  const type = searchParams.get("type") as EmailOtpType | null;
  const fallback = type === "recovery" ? "/atur-sandi" : "/beranda";
  const returnCookie = request.cookies.get(GOOGLE_RETURN_COOKIE)?.value;
  const isGoogle = !!returnCookie && !type && !tokenHash && !searchParams.has("next");
  const next = isGoogle ? googleReturnPath(returnCookie) : sanitizeNextPath(searchParams.get("next"), fallback);

  function finish(path: string) {
    const response = noStoreRedirect(`${origin}${path}`);
    if (returnCookie) {
      response.cookies.set(GOOGLE_RETURN_COOKIE, "", { path: "/auth/callback", maxAge: 0 });
    }
    return response;
  }

  if (isGoogle && (searchParams.has("error") || !code)) {
    return finish("/masuk?error=google");
  }

  const supabase = await createClient();

  if (code) {
    const { error } = await supabase.auth.exchangeCodeForSession(code);
    if (!error) {
      return finish(next);
    }
  } else if (tokenHash && type) {
    const { error } = await supabase.auth.verifyOtp({
      type,
      token_hash: tokenHash,
    });
    if (!error) {
      const target = type === "recovery" ? "/atur-sandi" : next;
      return finish(target);
    }
  }

  const errorTarget =
    type === "recovery" || next === "/atur-sandi"
      ? "/lupa-sandi?error=link_expired"
      : "/masuk?error=link_expired";

  return finish(isGoogle ? "/masuk?error=google" : errorTarget);
}
