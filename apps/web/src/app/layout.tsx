import type { Metadata } from "next";
import localFont from "next/font/local";
import { IBM_Plex_Mono, Instrument_Serif } from "next/font/google";
import { ThemeProvider } from "next-themes";
import { Toaster } from "sonner";
import "./globals.css";

/* Allo (Josh Puckett, 2026, SIL OFL 1.1): variable weight, roundness and optical size. */
const allo = localFont({ src: "../fonts/AlloVariable.woff2", variable: "--font-allo", weight: "100 900", display: "swap" });
const display = Instrument_Serif({ subsets: ["latin"], variable: "--font-display-face", display: "swap", weight: "400", style: ["normal", "italic"] });
const mono = IBM_Plex_Mono({ subsets: ["latin"], weight: ["400", "500", "600"], variable: "--font-plex-mono", display: "swap" });

export const metadata: Metadata = {
  metadataBase: new URL(process.env.NEXT_PUBLIC_SITE_URL ?? "https://turnstile-qore.vercel.app"),
  title: "Turnstile: x402 payments for AI agents, settled by a post-quantum rollup on QoreChain",
  description: "Sellers put a price on any API. Agents pay per call with ML-DSA signatures from one deposit. Answers come back sealed with ML-KEM-1024, payments settle in ML-DSA-87-anchored batches on QoreChain, and an independent watchtower checks every batch.",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en" className={`${allo.variable} ${display.variable} ${mono.variable}`} suppressHydrationWarning>
      <body className="flex min-h-dvh flex-col overflow-x-clip">
        <ThemeProvider attribute="class" defaultTheme="light" enableSystem={false} disableTransitionOnChange>
          <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:left-3 focus:top-3 focus:z-50 focus:rounded-md focus:bg-surface focus:px-3 focus:py-2">Skip to content</a>
          {children}
          <Toaster position="bottom-right" />
        </ThemeProvider>
      </body>
    </html>
  );
}
