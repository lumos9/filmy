import NavBar from "@/components/NavBar";
import { ThemeProvider } from "@/components/ThemeProvider";
import TopProgressBar from "@/components/TopProgressBar";
import { Analytics } from "@vercel/analytics/next";
import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import React, { Suspense } from "react";
import "./globals.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

const title = "Filmy: find a true IMAX screen near you";
const description =
  "A map of IMAX theaters worldwide. See which have 15/70mm film projectors, which are digital, and which have a giant screen.";

// Set by Vercel at build time; share images need an absolute address.
const host = process.env.VERCEL_PROJECT_PRODUCTION_URL;

export const metadata: Metadata = {
  metadataBase: new URL(host ? `https://${host}` : "http://localhost:3000"),
  title: { default: title, template: "%s | Filmy" },
  description,
  keywords: [
    "IMAX",
    "True IMAX",
    "LieMAX",
    "cinema sensors",
    "movie cameras",
    "film formats",
    "screen database",
  ],
  // The share image comes from opengraph-image.tsx. "./" resolves to each page's own URL.
  openGraph: {
    title,
    description,
    url: "./",
    siteName: "Filmy",
    locale: "en_US",
    type: "website",
  },
  twitter: { card: "summary_large_image" },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" suppressHydrationWarning>
      <body
        className={`${geistSans.variable} ${geistMono.variable} antialiased`}
      >
        <ThemeProvider
          attribute="class"
          defaultTheme="dark"
          enableSystem
          disableTransitionOnChange
        >
          <div className="flex flex-col min-h-screen">
            <NavBar />
            {/* Top progress bar below NavBar */}
            <div className="relative z-50">
              <Suspense fallback={null}>
                <TopProgressBar />
              </Suspense>
            </div>
            <main className="flex flex-1">
              {children}
              <Analytics />
            </main>
          </div>
        </ThemeProvider>
      </body>
    </html>
  );
}
