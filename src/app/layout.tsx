import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "MCPort — MCP Gateway",
  description:
    "Connect, configure, and monitor the MCP servers your AI clients depend on.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className="h-full antialiased">
      <body className="min-h-full flex flex-col">{children}</body>
    </html>
  );
}
