import type { Metadata } from "next";
import type { ReactNode } from "react";
import "./globals.css";

export const metadata: Metadata = {
  title: "PinPilot AI — Pinterest automation with human approval",
  description:
    "AI pin generation, mandatory-review workflow, scheduled publishing via the official Pinterest API, history and analytics.",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
