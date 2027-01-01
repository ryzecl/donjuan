type Method = string | { method: string; timestamp: number };

export function hasRecentLogin(methods: Method[] | undefined, now: number) {
  return methods?.some(entry =>
    typeof entry === "object" &&
    (entry.method === "password" || entry.method === "oauth") &&
    Number.isSafeInteger(entry.timestamp) &&
    now >= entry.timestamp && now - entry.timestamp <= 600
  ) ?? false;
}

export function confirmsOwnAccount(form: FormData, email?: string) {
  return !!email && form.get("account") === email &&
    form.get("confirmation") === "HAPUS" && form.get("acknowledge") === "yes";
}
