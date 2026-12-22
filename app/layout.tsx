import type { Metadata } from "next";
import "./globals.css";
export const metadata: Metadata = { title: "Plus On AI", description: "Plus On — kişisel yapay zekâ asistanın." };
export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) { return <html lang="tr"><body>{children}</body></html>; }
