"use client";

import { useActionState } from "react";
import { googleSignInAction } from "@/app/actions/auth";

export function GoogleSignIn({ nextPath = "/beranda" }: { nextPath?: string }) {
  const [error, action, pending] = useActionState(googleSignInAction, "");
  if (process.env.NEXT_PUBLIC_GOOGLE_LOGIN_ENABLED !== "true") return null;

  return (
    <div className="mb-4 space-y-4">
      <form action={action}>
        <input type="hidden" name="next" value={nextPath} />
        <button
          type="submit"
          disabled={pending}
          className="flex w-full min-h-11 cursor-pointer items-center justify-center gap-3 rounded-full border border-[#747775] bg-white px-3 text-sm font-medium text-[#1F1F1F] hover:bg-[#F3F3F5] disabled:opacity-60"
        >
          <svg aria-hidden="true" width="20" height="20" viewBox="0 0 48 48">
            <path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z" />
            <path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z" />
            <path fill="#FBBC05" d="M10.53 28.59A14.77 14.77 0 0 1 9.76 24c0-1.6.28-3.14.77-4.59l-7.98-6.19A23.96 23.96 0 0 0 0 24c0 3.88.93 7.54 2.56 10.78l7.97-6.19z" />
            <path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z" />
          </svg>
          {pending ? "Membuka Google…" : "Lanjutkan dengan Google"}
        </button>
        {error && <p role="alert" className="mt-2 text-sm text-[#931414]">{error}</p>}
      </form>
      <div className="flex items-center gap-3 text-xs text-[#615F6D]">
        <span className="h-px flex-1 bg-[#E2E2E7]" />
        atau pakai email
        <span className="h-px flex-1 bg-[#E2E2E7]" />
      </div>
    </div>
  );
}
