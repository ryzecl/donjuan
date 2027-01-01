export type AppErrorCode =
  | "DJ_UNAUTHORIZED"
  | "DJ_ONBOARDING_REQUIRED"
  | "DJ_NOT_FOUND"
  | "DJ_VERSION_CONFLICT"
  | "DJ_REQUEST_CONFLICT"
  | "DJ_INVALID_INPUT"
  | "DJ_INVALID_AMOUNT"
  | "DJ_INVALID_DATE"
  | "DJ_DUPLICATE"
  | "DJ_INSUFFICIENT_ACTIVE_BALANCE"
  | "DJ_INSUFFICIENT_SAVINGS"
  | "DJ_APPROVAL_REQUIRED"
  | "DJ_ALREADY_SETTLED"
  | "DJ_PERIOD_CLOSED"
  | "DJ_HISTORY_CONFLICT"
  | "DJ_UNKNOWN";

const ERROR_MESSAGES: Record<AppErrorCode, string> = {
  DJ_UNAUTHORIZED: "Sesi kamu sudah berakhir. Silakan masuk kembali.",
  DJ_ONBOARDING_REQUIRED: "Selesaikan pengaturan awal terlebih dahulu.",
  DJ_NOT_FOUND: "Data yang diminta tidak ditemukan.",
  DJ_VERSION_CONFLICT:
    "Data sudah berubah di tab lain. Tinjau ulang angka terbaru sebelum menyimpan.",
  DJ_REQUEST_CONFLICT:
    "Permintaan ini sudah pernah dipakai dengan isi berbeda. Muat ulang halaman lalu coba lagi.",
  DJ_INVALID_INPUT: "Periksa kembali isian yang belum lengkap atau belum sesuai.",
  DJ_INVALID_AMOUNT: "Nominal yang dimasukkan tidak valid.",
  DJ_INVALID_DATE: "Tanggal yang dipilih di luar batas yang diizinkan.",
  DJ_DUPLICATE: "Data dengan nama yang sama sudah ada.",
  DJ_INSUFFICIENT_ACTIVE_BALANCE:
    "Saldo aktif tidak cukup untuk transaksi ini. Kamu bisa mengubah nominal atau menarik tabungan.",
  DJ_INSUFFICIENT_SAVINGS:
    "Tabungan yang tersedia tidak mencukupi untuk jumlah ini.",
  DJ_APPROVAL_REQUIRED:
    "Konfirmasi penggunaan uang dingin diperlukan sebelum melanjutkan.",
  DJ_ALREADY_SETTLED: "Rencana ini sudah lunas atau tidak lagi terbuka.",
  DJ_PERIOD_CLOSED: "Periode ini sudah ditutup atau tanggal penutupan tidak valid.",
  DJ_HISTORY_CONFLICT:
    "Perubahan ini membuat saldo atau tabungan pada tanggal sebelumnya menjadi tidak valid.",
  DJ_UNKNOWN: "Terjadi kendala saat memproses permintaan. Coba lagi sebentar.",
};

export interface AppError {
  code: AppErrorCode;
  message: string;
  detail?: Record<string, unknown>;
}

function isKnownCode(value: string): value is AppErrorCode {
  return value in ERROR_MESSAGES;
}

function parseDetail(raw: unknown): Record<string, unknown> | undefined {
  if (!raw) return undefined;
  if (typeof raw === "object" && !Array.isArray(raw)) {
    return raw as Record<string, unknown>;
  }
  if (typeof raw === "string") {
    try {
      const parsed: unknown = JSON.parse(raw);
      if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
        return parsed as Record<string, unknown>;
      }
    } catch {
      return undefined;
    }
  }
  return undefined;
}

/**
 * Maps PostgREST/PostgreSQL errors into user-safe Indonesian messages without leaking raw SQL.
 */
export function parseSupabaseError(error: unknown): AppError {
  if (!error || typeof error !== "object") {
    return { code: "DJ_UNKNOWN", message: ERROR_MESSAGES.DJ_UNKNOWN };
  }

  const errObj = error as { message?: unknown; details?: unknown; code?: unknown };
  const rawMessage = typeof errObj.message === "string" ? errObj.message.trim() : "";

  if (isKnownCode(rawMessage)) {
    const detail = parseDetail(errObj.details);
    let message = ERROR_MESSAGES[rawMessage];
    if (
      rawMessage === "DJ_HISTORY_CONFLICT" &&
      typeof detail?.conflict_date === "string"
    ) {
      message = `Perubahan ini membuat saldo atau tabungan tidak valid pada ${detail.conflict_date}.`;
    }
    return { code: rawMessage, message, detail };
  }

  if (errObj.code === "23505") {
    return { code: "DJ_DUPLICATE", message: ERROR_MESSAGES.DJ_DUPLICATE };
  }

  if (errObj.code === "PGRST301" || errObj.code === "42501") {
    return { code: "DJ_UNAUTHORIZED", message: ERROR_MESSAGES.DJ_UNAUTHORIZED };
  }

  return { code: "DJ_UNKNOWN", message: ERROR_MESSAGES.DJ_UNKNOWN };
}
