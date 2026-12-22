import type { Metadata } from "next";
import "./globals.css";
import { IntroAnimation } from "@/components/intro-animation";

export const metadata: Metadata = { title: "Plus On", description: "Plus On." };

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="tr"><body><IntroAnimation />{children}</body></html>;
}
