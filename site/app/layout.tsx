import Script from "next/script";
import "@/app/globals.css";
import type { Metadata, Viewport } from "next";
import { Poppins } from "next/font/google";
import Navbar from "@/components/Navbar";
import Footer from "@/components/Footer";
import { Toaster } from "sonner";
import SmoothScroll from "@/components/SmoothScroll";

const poppins = Poppins({
  subsets: ["latin"],
  weight: ["300", "400", "500", "600", "700"],
  variable: "--font-poppins",
});

export const viewport: Viewport = {
  themeColor: "#e796e7",
};

export const metadata: Metadata = {
  title: "Risk",
  description:
    "Music, moderation, tickets, levels, welcome messages and more in one Discord bot. Start a command with !, ? or , whichever you like.",
  metadataBase: new URL("https://risk-site.xyz"),
  openGraph: {
    title: "Risk",
    description:
      "Music, moderation, tickets, levels, welcome messages and more in one Discord bot. Start a command with !, ? or , whichever you like.",
    url: "https://risk-site.xyz",
    siteName: "Risk",
    images: [{ url: "/logo.jpg", width: 512, height: 512, alt: "Risk" }],
    type: "website",
  },
  twitter: {
    card: "summary",
    title: "Risk",
    description:
      "Music, moderation, tickets, levels, welcome messages and more in one Discord bot. Start a command with !, ? or , whichever you like.",
    images: ["/logo.jpg"],
  },
  icons: {
    icon: "/logo.jpg",
    shortcut: "/logo.jpg",
    apple: "/logo.jpg",
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body suppressHydrationWarning className={`${poppins.variable} min-h-screen antialiased bg-[#0b0a10] text-white`}>
        <Script src="https://checkout.shoppex.io/embed/embed.iife.js" strategy="afterInteractive" />
        <SmoothScroll />
        <Navbar />
        {children}
        <Footer />
        <Toaster
          theme="dark"
          position="top-right"
          richColors
          toastOptions={{
            style: {
              background: "rgba(17, 17, 17, 0.7)",
              backdropFilter: "blur(10px)",
              border: "1px solid rgba(255, 255, 255, 0.1)",
              color: "#fff",
            },
          }}
        />
      </body>
    </html>
  );
}
