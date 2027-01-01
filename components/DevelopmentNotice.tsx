"use client";

import { ArrowUpRight, X } from "lucide-react";
import { useSyncExternalStore } from "react";

const dismissedKey = "donjuan:development-notice";
let dismissed = false;
const listeners = new Set<() => void>();

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}

function isDismissed() {
  try {
    return dismissed || sessionStorage.getItem(dismissedKey) === "1";
  } catch {
    return dismissed;
  }
}

function dismiss() {
  dismissed = true;
  try {
    sessionStorage.setItem(dismissedKey, "1");
  } catch {
    // Private browsing can restrict storage.
  }
  listeners.forEach(listener => listener());
}

export function BugReportLink() {
  return (
    <a
      href="https://ferryhendriawan.my.id"
      target="_blank"
      rel="noopener noreferrer"
      className="inline-flex min-h-11 items-center gap-1 font-semibold underline underline-offset-4"
    >
      Laporkan bug
      <ArrowUpRight aria-hidden="true" size={16} />
      <span className="sr-only"> di website Ferry Hendriawan (tab baru)</span>
    </a>
  );
}

export function DevelopmentNotice() {
  const hidden = useSyncExternalStore(subscribe, isDismissed, () => false);
  if (hidden) return null;

  return (
    <aside aria-label="Status pengembangan" className="bg-[#FFD0E2] text-sm text-[#0B051D]">
      <div className="mx-auto flex max-w-[1440px] items-start gap-2 pl-4 pr-1 sm:items-center sm:px-6">
        <div className="flex flex-1 flex-wrap items-center gap-x-3 pt-3 sm:justify-center sm:pt-0">
          <p>DonJuan masih dalam tahap pengembangan. Ada yang bermasalah?</p>
          <BugReportLink />
        </div>
        <button
          type="button"
          aria-label="Tutup pemberitahuan pengembangan"
          onClick={dismiss}
          className="inline-flex size-11 shrink-0 cursor-pointer items-center justify-center rounded-full hover:bg-[#FFA8CD]"
        >
          <X aria-hidden="true" size={18} />
        </button>
      </div>
    </aside>
  );
}
