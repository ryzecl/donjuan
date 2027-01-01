import Link from "next/link";
import type { ReactNode } from "react";

export function AuthShell({
  title,
  description,
  children,
  footer,
}: {
  title: string;
  description: string;
  children: ReactNode;
  footer?: ReactNode;
}) {
  return (
    <div className="min-h-dvh bg-[#FFFFFF] text-[#0B051D] flex flex-col">
      <header className="h-16 border-b border-[#E2E2E7] px-4 sm:px-6 flex items-center justify-between">
        <Link
          href="/"
          className="font-display text-2xl font-bold tracking-tight text-[#0B051D] min-h-11 inline-flex items-center"
        >
          donjuan<span className="text-[#FFA8CD]">.</span>
        </Link>
        <Link
          href="/"
          className="text-sm font-medium text-[#373544] hover:text-[#0B051D] min-h-11 px-3 inline-flex items-center rounded-full hover:bg-[#F3F3F5] transition-colors"
        >
          Kembali ke beranda
        </Link>
      </header>

      <main className="flex-1 flex items-center justify-center px-4 py-10 sm:py-16">
        <div className="w-full max-w-md rounded-[32px] bg-[#FFFFFF] border border-[#E2E2E7] p-6 sm:p-8">
          <div className="mb-6">
            <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-[#0B051D]">
              {title}
            </h1>
            <p className="mt-2 text-sm sm:text-base text-[#373544] leading-relaxed">
              {description}
            </p>
          </div>
          {children}
          {footer ? (
            <div className="mt-6 pt-5 border-t border-[#E2E2E7] text-sm text-[#373544]">
              {footer}
            </div>
          ) : null}
        </div>
      </main>
    </div>
  );
}
