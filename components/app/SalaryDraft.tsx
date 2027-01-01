"use client";

import { createContext, useContext, useState, type ReactNode } from "react";
import { usePathname, useRouter } from "next/navigation";

type Draft = { amountRaw: string; description: string; planId: string };
const empty = { amountRaw: "", description: "", planId: "", key: "" };
const DraftContext = createContext(empty);
const StartCloseContext = createContext<((draft: Draft) => void) | null>(null);

export function SalaryDraftProvider({ children }: { children: ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const [draft, setDraft] = useState(empty);
  const [previousPath, setPreviousPath] = useState(pathname);

  if (previousPath !== pathname) {
    setPreviousPath(pathname);
    if (pathname !== "/periode/tutup") setDraft(empty);
  }

  function startClose(values: Draft) {
    setDraft({ ...values, key: crypto.randomUUID() });
    router.push("/periode/tutup");
  }

  return (
    <DraftContext.Provider value={draft}>
      <StartCloseContext.Provider value={startClose}>
        {children}
      </StartCloseContext.Provider>
    </DraftContext.Provider>
  );
}

export function useSalaryDraft() {
  return useContext(DraftContext);
}

export function useStartClose() {
  const start = useContext(StartCloseContext);
  if (!start) throw new Error("SalaryDraftProvider belum terpasang");
  return start;
}
