import type { Metadata } from "next";
import "@fontsource-variable/geist/index.css";
import "@fontsource-variable/fraunces/index.css";
import "./globals.css";

export const metadata: Metadata = {
  title: "ADR Real Estate Experience",
  description: "Experiência do entorno de um imóvel em Campo Comprido, Curitiba.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="pt-BR" className="h-full antialiased">
      <body className="min-h-full bg-[#121a16] text-[#f6f3ec]">{children}</body>
    </html>
  );
}
