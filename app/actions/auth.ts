"use server";

import { redirect } from "next/navigation";
import { cookies } from "next/headers";
import { GOOGLE_RETURN_COOKIE, googleReturnPath, sanitizeNextPath } from "@/lib/auth/routes";
import { getSupabaseEnv } from "@/lib/supabase/env";
import { getAppOrigin, getUserProfile } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";

export interface AuthActionState {
  status: "idle" | "error" | "success" | "verify_email";
  message?: string;
  email?: string;
}

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export async function googleSignInAction(_prev: string, formData: FormData): Promise<string> {
  const unavailable = "Login Google belum tersedia. Kamu masih bisa menggunakan email dan kata sandi.";
  if (process.env.NEXT_PUBLIC_GOOGLE_LOGIN_ENABLED !== "true") return unavailable;
  let destination: string;
  try {
    const { url, publishableKey } = getSupabaseEnv();
    const settings = await fetch(`${url}/auth/v1/settings`, {
      headers: { apikey: publishableKey },
      cache: "no-store",
      signal: AbortSignal.timeout(5000),
    });
    if (!settings.ok || !(await settings.json()).external?.google) return unavailable;

    const origin = await getAppOrigin();
    const supabase = await createClient();
    const { data, error } = await supabase.auth.signInWithOAuth({
      provider: "google",
      options: { redirectTo: `${origin}/auth/callback`, scopes: "openid email profile" },
    });
    if (error || !data.url) return unavailable;
    destination = data.url;
    (await cookies()).set(GOOGLE_RETURN_COOKIE, googleReturnPath(String(formData.get("next") ?? "")), {
      httpOnly: true, sameSite: "lax", secure: origin.startsWith("https://"),
      path: "/auth/callback", maxAge: 600,
    });
  } catch {
    return unavailable;
  }
  redirect(destination);
}

export async function signUpAction(
  _prev: AuthActionState,
  formData: FormData
): Promise<AuthActionState> {
  const email = String(formData.get("email") ?? "").trim().toLowerCase();
  const password = String(formData.get("password") ?? "");
  const confirmPassword = String(formData.get("confirmPassword") ?? "");

  if (!EMAIL_RE.test(email)) {
    return { status: "error", message: "Masukkan alamat email yang valid.", email };
  }
  if (password.length < 8) {
    return {
      status: "error",
      message: "Kata sandi minimal 8 karakter.",
      email,
    };
  }
  if (password !== confirmPassword) {
    return {
      status: "error",
      message: "Konfirmasi kata sandi belum sama.",
      email,
    };
  }

  const origin = await getAppOrigin();
  const supabase = await createClient();
  const { data, error } = await supabase.auth.signUp({
    email,
    password,
    options: {
      emailRedirectTo: `${origin}/auth/callback?next=/mulai`,
    },
  });

  if (error) {
    if (error.message.toLowerCase().includes("already registered")) {
      return {
        status: "error",
        message: "Email ini sudah terdaftar. Silakan masuk atau pulihkan kata sandi.",
        email,
      };
    }
    return {
      status: "error",
      message: "Pendaftaran belum berhasil. Periksa kembali datamu lalu coba lagi.",
      email,
    };
  }

  if (data.session) {
    redirect("/mulai");
  }

  return {
    status: "verify_email",
    email,
    message:
      "Kami telah mengirim tautan verifikasi ke email kamu. Buka tautan tersebut untuk melanjutkan setup awal.",
  };
}

export async function resendVerificationAction(
  _prev: AuthActionState,
  formData: FormData
): Promise<AuthActionState> {
  const email = String(formData.get("email") ?? "").trim().toLowerCase();
  if (!EMAIL_RE.test(email)) {
    return { status: "error", message: "Alamat email tidak valid." };
  }

  const origin = await getAppOrigin();
  const supabase = await createClient();
  const { error } = await supabase.auth.resend({
    type: "signup",
    email,
    options: {
      emailRedirectTo: `${origin}/auth/callback?next=/mulai`,
    },
  });

  if (error) {
    return {
      status: "error",
      email,
      message: "Tautan belum bisa dikirim ulang saat ini. Tunggu sebentar lalu coba lagi.",
    };
  }

  return {
    status: "verify_email",
    email,
    message: "Tautan verifikasi baru sudah dikirim ke email kamu.",
  };
}

export async function signInAction(
  _prev: AuthActionState,
  formData: FormData
): Promise<AuthActionState> {
  const email = String(formData.get("email") ?? "").trim().toLowerCase();
  const password = String(formData.get("password") ?? "");
  const next = sanitizeNextPath(String(formData.get("next") ?? ""), "/beranda");

  if (!EMAIL_RE.test(email) || !password) {
    return {
      status: "error",
      message: "Masukkan email dan kata sandi kamu.",
      email,
    };
  }

  const supabase = await createClient();
  const { data, error } = await supabase.auth.signInWithPassword({
    email,
    password,
  });

  if (error || !data.user) {
    const isUnconfirmed = error?.message.toLowerCase().includes("email not confirmed");
    return {
      status: "error",
      email,
      message: isUnconfirmed
        ? "Email kamu belum diverifikasi. Cek kotak masuk atau kirim ulang tautan dari halaman Daftar."
        : "Email atau kata sandi belum cocok. Periksa kembali lalu coba lagi.",
    };
  }

  const profile = await getUserProfile(data.user.id);
  if (!profile) {
    redirect("/mulai");
  }
  redirect(next);
}

export async function forgotPasswordAction(
  _prev: AuthActionState,
  formData: FormData
): Promise<AuthActionState> {
  const email = String(formData.get("email") ?? "").trim().toLowerCase();
  if (!EMAIL_RE.test(email)) {
    return { status: "error", message: "Masukkan alamat email yang valid." };
  }

  const origin = await getAppOrigin();
  const supabase = await createClient();
  await supabase.auth.resetPasswordForEmail(email, {
    redirectTo: `${origin}/auth/callback?next=/atur-sandi`,
  });

  // Return a generic confirmation so account existence is never leaked.
  return {
    status: "success",
    email,
    message:
      "Jika email tersebut terdaftar, kami sudah mengirim tautan untuk mengatur ulang kata sandi. Cek juga folder spam.",
  };
}

export async function resetPasswordAction(
  _prev: AuthActionState,
  formData: FormData
): Promise<AuthActionState> {
  const password = String(formData.get("password") ?? "");
  const confirmPassword = String(formData.get("confirmPassword") ?? "");

  if (password.length < 8) {
    return { status: "error", message: "Kata sandi baru minimal 8 karakter." };
  }
  if (password !== confirmPassword) {
    return { status: "error", message: "Konfirmasi kata sandi belum sama." };
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return {
      status: "error",
      message: "Tautan pemulihan sudah tidak berlaku. Minta tautan baru dari halaman lupa sandi.",
    };
  }

  const { error } = await supabase.auth.updateUser({ password });
  if (error) {
    return {
      status: "error",
      message: "Kata sandi baru belum bisa disimpan. Coba lagi sebentar.",
    };
  }

  const profile = await getUserProfile(user.id);
  if (!profile) {
    redirect("/mulai");
  }
  redirect("/beranda?notice=password_updated");
}

export async function signOutAction(): Promise<never> {
  const supabase = await createClient();
  await supabase.auth.signOut();
  redirect("/masuk?notice=signed_out");
}
