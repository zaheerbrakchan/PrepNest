import type { Metadata } from "next";
import type { ReactNode } from "react";
import { THEME_SCRIPT } from "@/components/theme-toggle";
import "./globals.css";
import "./pn.css";
import "./pn-dark.css";

export const metadata: Metadata = {
  title: "PrepNest — Your learning space",
  description: "A private space to learn, practise and track your preparation.",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        {/* Light or dark, chosen before the first paint. */}
        <script dangerouslySetInnerHTML={{ __html: THEME_SCRIPT }} />
      </head>
      <body>{children}</body>
    </html>
  );
}
