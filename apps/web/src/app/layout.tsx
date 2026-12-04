import type { Metadata } from "next";
import { Fraunces, Geist } from "next/font/google";
import "./globals.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const display = Fraunces({
  variable: "--font-display",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "ADR Real Estate Experience",
  description: "Experiência do entorno de um imóvel em Campo Comprido, Curitiba.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="pt-BR" className={`${geistSans.variable} ${display.variable} h-full antialiased`}>
      <body className="min-h-full bg-[#121a16] text-[#f6f3ec]">{children}</body>
    </html>
  );
}
