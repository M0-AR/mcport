import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "MCPort — Local MCP gateway",
  description:
    "Run all your MCP servers behind one local endpoint with API keys, tool controls, logs, and a playground.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className="h-full antialiased">
      <body className="min-h-full flex flex-col">{children}</body>
    </html>
  );
}
