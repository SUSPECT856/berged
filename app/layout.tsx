import type { Metadata } from "next";
import "./globals.css";
export const metadata: Metadata = { title: "Plus On Quiz", description: "Sınıfın bilgi yarışması burada başlıyor." };
export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) { return <html lang="tr"><body>{children}</body></html>; }
