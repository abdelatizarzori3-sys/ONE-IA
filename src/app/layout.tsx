import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "ONE AI — Your world, in one assistant",
  description: "One intelligent workspace to think, research, write and build.",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="en"><body>{children}</body></html>;
}
