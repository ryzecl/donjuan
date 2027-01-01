"use server";

import { createClient as createAdmin } from "@supabase/supabase-js";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { getSupabaseEnv } from "@/lib/supabase/env";
import { confirmsOwnAccount, hasRecentLogin } from "@/lib/account/deletion";

export async function deleteAccountAction(_previous: string, form: FormData): Promise<string> {
  const key = process.env.SUPABASE_SECRET_KEY;
  if (!key) return "Penghapusan mandiri belum aktif. Hubungi pengelola melalui halaman Privasi.";
  const client = await createClient();
  const { data: { user }, error } = await client.auth.getUser();
  if (error || !user) return "Sesi berakhir. Masuk kembali untuk melanjutkan.";
  if (!confirmsOwnAccount(form, user.email)) {
    return "Periksa akunmu, centang konfirmasi, lalu ketik HAPUS.";
  }
  const { data, error: claimsError } = await client.auth.getClaims();
  if (claimsError || data?.claims.sub !== user.id ||
    !hasRecentLogin(data.claims.amr, Math.floor(Date.now() / 1000))) {
    return "Untuk keamanan, keluar lalu masuk lagi dengan kata sandi atau Google. Ulangi dalam 10 menit.";
  }
  try {
    const admin = createAdmin(getSupabaseEnv().url, key, {
      auth: { autoRefreshToken: false, persistSession: false, detectSessionInUrl: false },
    });
    const result = await admin.auth.admin.deleteUser(user.id, false);
    if (result.error) return "Akun belum bisa dihapus. Coba lagi atau hubungi pengelola.";
  } catch {
    return "Status penghapusan belum dapat dipastikan. Periksa akunmu sebelum mencoba lagi.";
  }
  await client.auth.signOut({ scope: "local" }).catch(() => undefined);
  redirect("/masuk?notice=deleted");
}
