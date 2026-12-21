import "./globals.css";
import type { ReactNode } from "react";

export const metadata = { title: "Twiggy Genie", icons: { icon: "/twiggy.svg" }, description: "Order food by talking. Powered by Twiggy's MCP server." };

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
