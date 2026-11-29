import type { Metadata } from "next";
import { Suspense, type ReactNode } from "react";
import { AuthProvider } from "@/components/AuthProvider";
import SiteHeader from "@/components/SiteHeader";
import "./globals.css";

export const metadata: Metadata = {
  title: "StockPilot",
  description: "Inventory management and point-of-sale checkout",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body className="min-h-screen bg-slate-50 text-slate-900 antialiased">
        <AuthProvider>
          <Suspense fallback={null}>
            <SiteHeader />
          </Suspense>
          {children}
        </AuthProvider>
      </body>
    </html>
  );
}
