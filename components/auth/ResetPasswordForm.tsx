"use client";

import { useActionState } from "react";
import { resetPasswordAction, type AuthActionState } from "@/app/actions/auth";
import { PasswordField } from "./PasswordField";

const initialState: AuthActionState = { status: "idle" };

export function ResetPasswordForm() {
  const [state, formAction, pending] = useActionState(
    resetPasswordAction,
    initialState
  );

  return (
    <form action={formAction} className="space-y-4">
      <PasswordField
        id="password"
        name="password"
        label="Kata sandi baru"
        autoComplete="new-password"
        placeholder="Minimal 8 karakter"
        minLength={8}
      />

      <PasswordField
        id="confirmPassword"
        name="confirmPassword"
        label="Ulangi kata sandi baru"
        autoComplete="new-password"
        placeholder="Ketik ulang kata sandi baru"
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
        {pending ? "Menyimpan..." : "Simpan kata sandi baru"}
      </button>
    </form>
  );
}
