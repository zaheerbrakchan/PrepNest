import type { Metadata } from "next";
import type { ReactNode } from "react";
import "./globals.css";
import "./pn.css";

export const metadata: Metadata = {
  title: "PrepNest — Your learning space",
  description: "A private space to learn, practise and track your preparation.",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return <html lang="en"><body>{children}</body></html>;
}
