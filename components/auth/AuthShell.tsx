import Image from "next/image";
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
    <div className="min-h-dvh bg-white text-[#0B051D] flex flex-col lg:grid lg:grid-cols-2 lg:grid-rows-[auto_1fr]">
      <header className="h-16 border-b border-[#E2E2E7] px-4 sm:px-6 flex items-center justify-between lg:h-24 lg:border-0 lg:px-10 xl:px-14">
        <Link
          href="/"
          className="font-display text-2xl font-bold tracking-tight text-[#0B051D] min-h-11 inline-flex items-center"
        >
          donjuan<span className="text-[#FFA8CD]">.</span>
        </Link>
        <Link
          href="/"
          className="text-sm font-medium text-[#373544] hover:text-[#0B051D] min-h-11 px-2 inline-flex items-center rounded-full hover:bg-[#F3F3F5] transition-colors"
        >
          Kembali ke beranda
        </Link>
      </header>

      <main className="flex-1 flex items-center justify-center px-4 py-10 sm:py-16 lg:col-start-1 lg:row-start-2 lg:px-12 lg:pt-6 lg:pb-20">
        <div className="w-full max-w-md rounded-[32px] bg-white border border-[#E2E2E7] p-6 sm:p-8 lg:border-0 lg:p-0">
          <div className="mb-6">
            <h1 className="font-display text-2xl sm:text-3xl lg:text-4xl font-bold tracking-tight text-[#0B051D]">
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
      <aside className="hidden lg:relative lg:col-start-2 lg:row-span-2 lg:row-start-1 lg:m-5 lg:ml-0 lg:block lg:overflow-hidden lg:rounded-[32px] lg:bg-[#0B051D]">
        <Image
          src="/images/landing/hero-cafe.png"
          alt=""
          fill
          sizes="(min-width: 1024px) 50vw, 1px"
          className="object-cover object-[50%_52%]"
        />
        <div className="absolute inset-x-0 bottom-0 bg-linear-to-t from-[#0B051D] via-[#0B051D]/80 to-transparent px-10 pt-32 pb-12 xl:px-14">
          <p className="font-display text-[clamp(2rem,3.2vw,4rem)] font-bold leading-[1.08] tracking-tight text-white">
            Taklukkan godaan,<br />
            <span className="text-[#FFA8CD]">selamatkan tabungan.</span>
          </p>
        </div>
      </aside>
    </div>
  );
}
