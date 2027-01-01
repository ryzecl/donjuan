"use client";

import { useActionState } from "react";
import { forgotPasswordAction, type AuthActionState } from "@/app/actions/auth";

const initialState: AuthActionState = { status: "idle" };

export function ForgotPasswordForm({ initialError }: { initialError?: string }) {
  const [state, formAction, pending] = useActionState(
    forgotPasswordAction,
    initialState
  );

  return (
    <form action={formAction} className="space-y-4">
      {initialError && state.status === "idle" ? (
        <div
          role="alert"
          className="rounded-2xl border border-[#931414] bg-[#FFFFFF] p-3 text-sm text-[#931414]"
        >
          {initialError}
        </div>
      ) : null}

      {state.status === "success" && state.message ? (
        <div
          role="status"
          className="rounded-2xl bg-[#F3F3F5] border border-[#E2E2E7] p-4 text-sm text-[#0B051D] leading-relaxed"
        >
          {state.message}
        </div>
      ) : null}

      <div className="space-y-1.5">
        <label htmlFor="email" className="block text-sm font-medium text-[#0B051D]">
          Email terdaftar
        </label>
        <input
          id="email"
          name="email"
          type="email"
          autoComplete="email"
          placeholder="nama@email.com"
          required
          className="w-full min-h-11 rounded-2xl border border-[#767484] bg-[#FFFFFF] px-3.5 py-2.5 text-base text-[#0B051D] placeholder:text-[#615F6D] focus:border-2 focus:border-[#0B051D] focus:outline-none"
        />
      </div>

      {state.status === "error" && state.message ? (
        <div
          role="alert"
          className="rounded-2xl border border-[#931414] bg-[#FFFFFF] p-3 text-sm text-[#931414]"
        >
          {state.message}
        </div>
      ) : null}

      <button
        type="submit"
        disabled={pending}
        className="w-full min-h-11 rounded-full bg-[#FFA8CD] px-5 py-2.5 text-base font-medium text-[#0B051D] hover:bg-[#FFD0E2] disabled:opacity-60 transition-colors cursor-pointer"
      >
        {pending ? "Mengirim tautan..." : "Kirim tautan pemulihan"}
      </button>
    </form>
  );
}
