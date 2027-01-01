"use client";

import Link from "next/link";
import { useActionState } from "react";
import { signInAction, type AuthActionState } from "@/app/actions/auth";
import { PasswordField } from "./PasswordField";

const initialState: AuthActionState = { status: "idle" };

export function SignInForm({
  nextPath,
  initialNotice,
  initialError,
}: {
  nextPath: string;
  initialNotice?: string;
  initialError?: string;
}) {
  const [state, formAction, pending] = useActionState(signInAction, initialState);

  return (
    <form action={formAction} className="space-y-4">
      <input type="hidden" name="next" value={nextPath} />

      {initialNotice ? (
        <div
          role="status"
          className="rounded-2xl bg-[#F3F3F5] border border-[#E2E2E7] p-3 text-sm text-[#0B051D]"
        >
          {initialNotice}
        </div>
      ) : null}

      {initialError && state.status !== "error" ? (
        <div
          role="alert"
          className="rounded-2xl border border-[#931414] bg-[#FFFFFF] p-3 text-sm text-[#931414]"
        >
          {initialError}
        </div>
      ) : null}

      <div className="space-y-1.5">
        <label htmlFor="email" className="block text-sm font-medium text-[#0B051D]">
          Email
        </label>
        <input
          id="email"
          name="email"
          type="email"
          autoComplete="email"
          placeholder="nama@email.com"
          required
          defaultValue={state.email ?? ""}
          className="w-full min-h-11 rounded-2xl border border-[#767484] bg-[#FFFFFF] px-3.5 py-2.5 text-base text-[#0B051D] placeholder:text-[#615F6D] focus:border-2 focus:border-[#0B051D] focus:outline-none"
        />
      </div>

      <div className="space-y-1">
        <PasswordField
          id="password"
          name="password"
          label="Kata sandi"
          autoComplete="current-password"
          placeholder="Masukkan kata sandi"
        />
        <div className="flex justify-end">
          <Link
            href="/lupa-sandi"
            className="min-h-11 inline-flex items-center text-sm text-[#373544] hover:text-[#0B051D] underline underline-offset-4"
          >
            Lupa kata sandi?
          </Link>
        </div>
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
        {pending ? "Memeriksa akun..." : "Masuk"}
      </button>
    </form>
  );
}
