const PRIVATE_PREFIXES = [
  "/mulai",
  "/beranda",
  "/transaksi",
  "/rencana",
  "/tabungan",
  "/periode",
  "/laporan",
  "/pengaturan",
] as const;

const GUEST_AUTH_PATHS = ["/masuk", "/daftar", "/lupa-sandi"] as const;

export function isPrivatePath(pathname: string): boolean {
  return PRIVATE_PREFIXES.some(
    (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`)
  );
}

export function isGuestAuthPath(pathname: string): boolean {
  return GUEST_AUTH_PATHS.some(
    (path) => pathname === path || pathname.startsWith(`${path}/`)
  );
}

/**
 * Accepts only same-origin relative paths so auth redirects cannot be abused as open redirects.
 */
export function sanitizeNextPath(
  raw: string | null | undefined,
  fallback = "/beranda"
): string {
  if (!raw || typeof raw !== "string") {
    return fallback;
  }
  const trimmed = raw.trim();
  if (!trimmed.startsWith("/") || trimmed.startsWith("//") || trimmed.includes("\\")) {
    return fallback;
  }
  if (/^\/[a-zA-Z]+:/.test(trimmed)) {
    return fallback;
  }
  return trimmed;
}
