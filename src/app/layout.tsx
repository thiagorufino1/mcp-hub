import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";

import { ChatErrorBoundary } from "@/components/chat-error-boundary";
import { AppProviders } from "@/components/providers/app-providers";

import "./globals.css";

const sans = Geist({ subsets: ["latin"], variable: "--font-geist-sans" });
const mono = Geist_Mono({ subsets: ["latin"], variable: "--font-geist-mono" });

export const metadata: Metadata = {
  title: "MCP Playground",
  description: "Local web UI for testing MCP servers and LLMs.",
  icons: {
    icon: "/icon.svg",
    shortcut: "/icon.svg",
    apple: "/icon.svg",
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html data-scroll-behavior="smooth" lang="en" suppressHydrationWarning>
      <body className={`${sans.variable} ${mono.variable}`}>
        <AppProviders>
          <ChatErrorBoundary>{children}</ChatErrorBoundary>
        </AppProviders>
      </body>
    </html>
  );
}
