"use client";
/* eslint-disable react-hooks/set-state-in-effect -- reads viewport width and the resolved font once after mount */

import { useEffect, useState } from "react";
import { useTheme } from "next-themes";
import HalftoneWordmarkFooter from "./halftone-wordmark-footer";
import { Mark } from "@/components/site/Mark";

/** Canvas can't resolve CSS variables, so read the real font family once mounted. */
export function LandingFooter() {
  const { resolvedTheme } = useTheme();
  const dark = resolvedTheme === "dark";
  const [ff, setFf] = useState<string | null>(null);
  const [h, setH] = useState(640);
  useEffect(() => {
    // Height = link block + one wordmark line, so there is no dead band between them.
    const size = () => setH(window.innerWidth < 768 ? 660 : Math.round(262 + 0.22 * window.innerWidth));
    size();
    setFf(getComputedStyle(document.body).fontFamily);
    window.addEventListener("resize", size);
    return () => window.removeEventListener("resize", size);
  }, []);
  if (!ff) return <div style={{ height: h }} aria-hidden />;
  return (
    <div style={{ ["--foreground" as string]: dark ? "#ededef" : "#09090b" }}>
    <HalftoneWordmarkFooter
      key={dark ? "dark" : "light"}
      wordmark="turnstile"
      fontFamily={ff}
      monoFamily={ff}
      height={`${h}px`}
      crop={0}
      palette={dark ? { background: "#0b0b0c", ink: "#ededef", warm: "#3fd08f" } : { background: "#f4f4f5", ink: "#18181b", warm: "#0f7b4b" }}
      label="Turnstile · Build Before Q-Day 2026, Protocol Builders"
      meta="An x402 payment network on a QoreChain RDK rollup. Testnet only; test QOR has no value. Open source under Apache-2.0."
      columns={[
        { title: "Product", links: [{ label: "Playground", href: "/app/playground" }, { label: "How payments work", href: "/#how" }, { label: "Sellers", href: "/app/sellers" }, { label: "Agent spend caps", href: "/app/caps" }, { label: "Zero-knowledge fee audit", href: "/app/zk" }, { label: "Unlock an exit file", href: "/app/exit" }, { label: "Sign in", href: "/app/seller" }, { label: "Deposit with QoreX", href: "/app/deposit" }, { label: "Security", href: "/security" }] },
        { title: "Proof", links: [{ label: "Every proof", href: "/app/proof" }, { label: "Ledger and receipts", href: "/app/ledger" }, { label: "Watchtower", href: "/app/watchtower" }, { label: "Live numbers", href: "/app/overview" }] },
        { title: "Source", links: [{ label: "GitHub repo", href: "https://github.com/Abhishek222983101/turnstile" }, { label: "Architecture", href: "https://github.com/Abhishek222983101/turnstile/blob/main/docs/03-SYSTEM/SYSTEM-ARCHITECTURE.md" }, { label: "Build plan", href: "https://github.com/Abhishek222983101/turnstile/blob/main/docs/04-DELIVERY/BUILD-PLAN.md" }] },
      ]}
    />
    </div>
  );
}
