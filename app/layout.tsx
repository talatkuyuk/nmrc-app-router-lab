import type { ReactNode } from "react";
import Link from "next/link";
import "./globals.css";

export const metadata = { title: "NMRC — Module Resolution and Import" };
export const runtime = "nodejs";

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body>
        <header>
          <Link href="/">NMRC consumer for module resolution and import</Link>
          <nav aria-label="Composition methods">
            <Link href="/precompiled">1. Precompiled</Link>
            <Link href="/raw">2. Raw source</Link>
            <Link href="/raw-glob">2B. Raw discovery</Link>
            <Link href="/evaluated">3. Evaluated</Link>
            <Link href="/checks">Additional checks</Link>
          </nav>
        </header>
        <main>{children}</main>
      </body>
    </html>
  );
}
