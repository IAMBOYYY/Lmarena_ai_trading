import type { Metadata } from "next";
import "./globals.css";
import { AppProvider } from "@/lib/store";
import { AppShell } from "@/components/AppShell";

export const metadata: Metadata = {
  title: "ApexTrade AI — Trading Dashboard & Bot Workspace",
  description:
    "Interactive candlestick trading dashboard with free API key management, paper trading engine, AI technical signals, and Vercel-ready environment variable support.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className="dark">
      <body className="font-sans antialiased bg-[#080b10] text-[#e6edf7]">
        <AppProvider>
          <AppShell>{children}</AppShell>
        </AppProvider>
      </body>
    </html>
  );
}
