import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";
import "./globals.css";

export const metadata: Metadata = {
  title: "Archipelago · every lesson grows a world",
  description: "A living, colourful archipelago that grows with every lesson a student completes.",
};

export const viewport: Viewport = { themeColor: "#1c9bd6", width: "device-width", initialScale: 1 };

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body className="bg-[#1c9bd6] text-white antialiased">{children}</body>
    </html>
  );
}
