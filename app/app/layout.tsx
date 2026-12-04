import type { Metadata, Viewport } from "next";
import { GeistSans } from "geist/font/sans";
import { GeistMono } from "geist/font/mono";
import { ThemeProvider } from "@/components/theme-provider";
import { SolanaProvider } from "@/components/wallet-provider";
import "./globals.css";

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: dark)", color: "#000000" },
    { media: "(prefers-color-scheme: light)", color: "#ffffff" },
  ],
};

const SITE_URL = "https://www.verdict-protocol.pro";
const SITE_DESCRIPTION =
  "Trade uncertainty. Settle with certainty. A plug-in resolution layer for prediction markets on Solana.";

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: {
    default: "Verdict",
    template: "%s - Verdict",
  },
  description: SITE_DESCRIPTION,
  openGraph: {
    title: "Verdict",
    description: SITE_DESCRIPTION,
    url: SITE_URL,
    siteName: "Verdict",
    type: "website",
  },
  twitter: {
    card: "summary_large_image",
    title: "Verdict",
    description: SITE_DESCRIPTION,
  },
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      className={`${GeistSans.variable} ${GeistMono.variable} h-full antialiased`}
      suppressHydrationWarning
    >
      <body className="min-h-full flex flex-col">
        <ThemeProvider
          attribute="class"
          defaultTheme="dark"
          enableSystem
          disableTransitionOnChange
        >
          <SolanaProvider>{children}</SolanaProvider>
        </ThemeProvider>
      </body>
    </html>
  );
}
