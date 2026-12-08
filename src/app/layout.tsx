import type { Metadata } from "next";
import { Suspense } from "react";
import { Geist, Geist_Mono } from "next/font/google";
import { SpeedInsights } from "@vercel/speed-insights/next";
import NavigationProgress from "@/components/NavigationProgress";
import "./globals.css";

// next/font self-hosts the fonts (no request to Google from the browser).
const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
  display: "swap",
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
  display: "swap",
  // Only used for small code bits; don't preload it with the page.
  preload: false,
});

export const metadata: Metadata = {
  title: "Fiverr Message Guard",
  description: "Check Fiverr messages for words and phrases that may violate Fiverr policy.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body
        className={`${geistSans.variable} ${geistMono.variable} antialiased`}
      >
        {/* Suspense: it reads the URL's search params, which must not make the static pages dynamic. */}
        <Suspense fallback={null}>
          <NavigationProgress />
        </Suspense>
        {children}
        {/* Real visitors' page speed in the Vercel dashboard (turn it on in the project settings). */}
        <SpeedInsights />
      </body>
    </html>
  );
}
