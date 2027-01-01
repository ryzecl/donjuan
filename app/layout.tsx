import type { Metadata, Viewport } from "next";
import { Plus_Jakarta_Sans } from "next/font/google";
import "./globals.css";

const plusJakarta = Plus_Jakarta_Sans({
  subsets: ["latin"],
  weight: ["500", "600", "700"],
  variable: "--font-display-sans",
  display: "swap",
});

const appUrl = process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3000";

export const metadata: Metadata = {
  metadataBase: new URL(appUrl),
  title: {
    default: "donjuan. | Don't Just Use All Now",
    template: "%s | donjuan.",
  },
  description:
    "Taklukkan godaan, selamatkan tabungan. Hitung sisa uang bebas setelah tabungan dan tagihan sebelum belanja.",
  applicationName: "DonJuan",
  openGraph: {
    type: "website",
    locale: "id_ID",
    siteName: "donjuan.",
    title: "donjuan. | Don't Just Use All Now",
    description:
      "Taklukkan godaan, selamatkan tabungan. Hitung sisa uang bebas setelah tabungan dan tagihan sebelum belanja.",
  },
  twitter: {
    card: "summary_large_image",
    title: "donjuan. | Don't Just Use All Now",
    description:
      "Taklukkan godaan, selamatkan tabungan. Hitung sisa uang bebas setelah tabungan dan tagihan sebelum belanja.",
  },
};

export const viewport: Viewport = {
  themeColor: "#0B051D",
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="id" className={plusJakarta.variable}>
      <body className="min-h-dvh bg-[#FFFFFF] text-[#0B051D] antialiased">
        {children}
      </body>
    </html>
  );
}
