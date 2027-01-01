export function assertSafeRupiah(
  value: number,
  field = "nominal",
  options: { allowZero?: boolean; allowNegative?: boolean } = {}
): number {
  if (typeof value !== "number" || !Number.isFinite(value)) {
    throw new Error(`${field} harus berupa angka yang valid.`);
  }
  if (!Number.isInteger(value) || !Number.isSafeInteger(value)) {
    throw new Error(`${field} harus berupa rupiah bulat.`);
  }
  if (!options.allowNegative && value < 0) {
    throw new Error(`${field} tidak boleh negatif.`);
  }
  if (!options.allowZero && value === 0) {
    throw new Error(`${field} harus lebih dari Rp0.`);
  }
  return value;
}

/**
 * Formats integer rupiah (number or bigint) using Indonesian dot grouping: e.g. Rp1.500.000 or -Rp450.000.
 */
export function formatRupiah(value: number | bigint): string {
  const big = typeof value === "bigint" ? value : BigInt(Math.trunc(value));
  if (typeof value === "number" && !Number.isSafeInteger(value)) {
    throw new Error("Nominal di luar batas integer aman; gunakan bigint.");
  }

  const isNegative = big < BigInt(0);
  const absStr = (isNegative ? -big : big).toString();
  const grouped = absStr.replace(/\B(?=(\d{3})+(?!\d))/g, ".");

  return isNegative ? `-Rp${grouped}` : `Rp${grouped}`;
}

/**
 * Formats raw digit input into Indonesian thousand-separated string for form fields.
 */
export function formatRupiahInput(raw: string): string {
  const digits = raw.replace(/\D+/g, "");
  if (!digits) {
    return "";
  }
  const normalized = digits.replace(/^0+(?=\d)/, "");
  return normalized.replace(/\B(?=(\d{3})+(?!\d))/g, ".");
}

export function parseRupiahInput(
  raw: string,
  options: { allowZero?: boolean } = {}
): number {
  const trimmed = raw.trim();
  if (!trimmed) {
    throw new Error("Nominal tidak boleh kosong.");
  }
  if (trimmed.startsWith("-")) {
    throw new Error("Nominal tidak boleh negatif.");
  }
  if (/[.,]\d{1,2}$/.test(trimmed) && !/^\d{1,3}(\.\d{3})+$/.test(trimmed)) {
    throw new Error("Nominal harus berupa rupiah bulat tanpa desimal.");
  }

  const digits = trimmed.replace(/\./g, "");
  if (!/^\d+$/.test(digits)) {
    throw new Error("Nominal hanya boleh berisi angka.");
  }

  const parsed = Number(digits);
  if (!Number.isSafeInteger(parsed)) {
    throw new Error("Nominal melebihi batas angka yang didukung.");
  }

  return assertSafeRupiah(parsed, "Nominal", { allowZero: options.allowZero });
}

export function parseBigIntRupiah(
  raw: string,
  options: { allowZero?: boolean; allowNegative?: boolean } = {}
): bigint {
  const trimmed = raw.trim();
  if (!trimmed) {
    throw new Error("Nominal tidak boleh kosong.");
  }

  const negative = trimmed.startsWith("-");
  if (negative && !options.allowNegative) {
    throw new Error("Nominal tidak boleh negatif.");
  }

  const unsigned = negative ? trimmed.slice(1) : trimmed;
  const digits = unsigned.replace(/\./g, "");
  if (!/^\d+$/.test(digits)) {
    throw new Error("Nominal harus berupa rupiah bulat.");
  }

  const big = BigInt(negative ? `-${digits}` : digits);
  if (!options.allowZero && big === BigInt(0)) {
    throw new Error("Nominal harus lebih dari Rp0.");
  }

  return big;
}
