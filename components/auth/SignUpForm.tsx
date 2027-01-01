"use client";

import Link from "next/link";
import { useActionState } from "react";
import {
  resendVerificationAction,
  signUpAction,
  type AuthActionState,
} from "@/app/actions/auth";
import { PasswordField } from "./PasswordField";

const initialState: AuthActionState = { status: "idle" };

export function SignUpForm() {
  const [state, formAction, pending] = useActionState(signUpAction, initialState);
  const [resendState, resendAction, resendPending] = useActionState(
    resendVerificationAction,
    initialState
  );

  if (state.status === "verify_email" && state.email) {
    return (
      <div className="space-y-4">
        <div
          role="status"
          className="rounded-2xl bg-[#F3F3F5] border border-[#E2E2E7] p-4 text-sm text-[#0B051D] leading-relaxed"
        >
          <p className="font-semibold">Cek email kamu untuk verifikasi</p>
          <p className="mt-1 text-[#373544]">
            {resendState.message ?? state.message}
          </p>
          <p className="mt-2 font-medium text-[#0B051D] break-all">{state.email}</p>
        </div>

        <form action={resendAction}>
          <input type="hidden" name="email" value={state.email} />
          <button
            type="submit"
            disabled={resendPending}
            className="w-full min-h-11 rounded-full border border-[#0B051D] bg-[#FFFFFF] px-5 py-2.5 text-sm font-medium text-[#0B051D] hover:bg-[#F3F3F5] disabled:opacity-60 transition-colors"
          >
            {resendPending ? "Mengirim ulang..." : "Kirim ulang tautan verifikasi"}
          </button>
        </form>

        {resendState.status === "error" && resendState.message ? (
          <p role="alert" className="text-sm text-[#931414]">
            {resendState.message}
          </p>
        ) : null}

        <div className="text-center">
          <Link
            href="/masuk"
            className="inline-flex min-h-11 items-center text-sm font-medium text-[#0B051D] underline underline-offset-4"
          >
            Sudah verifikasi? Masuk sekarang
          </Link>
        </div>
      </div>
    );
  }

  return (
    <form action={formAction} className="space-y-4" noValidate={false}>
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

      <PasswordField
        id="password"
        name="password"
        label="Kata sandi"
        autoComplete="new-password"
        placeholder="Minimal 8 karakter"
        minLength={8}
      />

      <PasswordField
        id="confirmPassword"
        name="confirmPassword"
        label="Ulangi kata sandi"
        autoComplete="new-password"
        placeholder="Ketik ulang kata sandi"
        minLength={8}
      />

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
        {pending ? "Membuat akun..." : "Buat akun"}
      </button>
    </form>
  );
}
