import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "ChessVision — Satranç çalışma alanı",
  description: "Satranç pozisyonlarını incele ve Stockfish ile analiz et.",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="tr"><body>{children}</body></html>;
}
