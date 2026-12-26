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
            <Link href="/mrf-with-loader">1. MRF with loader</Link>
            <Link href="/mrf-evaluated-module">2. MRF evaluated module</Link>
            <Link href="/scf-raw">3. SCF raw</Link>
            <Link href="/scf-raw-glob">3B. SCF raw glob</Link>
            <Link href="/sicf-raw">4. SICF raw</Link>
            <Link href="/sicf-raw-glob">4B. SICF raw glob</Link>
            <Link href="/native-fallback">Native fallback</Link>
            <Link href="/footnotes-raw-glob">Footnotes</Link>
            <Link href="/checks">Additional checks</Link>
            <Link href="/stress">Stress</Link>
          </nav>
        </header>
        <main>{children}</main>
      </body>
    </html>
  );
}
