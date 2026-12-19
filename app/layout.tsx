import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "ChessVision — Chess analysis workspace",
  description: "A focused workspace for chess positions and post-game analysis.",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="en"><body>{children}</body></html>;
}
