import type { Metadata } from "next";
import "./globals.css";
import "./editor.css";
import "./studio.css";

export const metadata: Metadata = {
  title: "V&R Studio — Self-Evolving AI Video & Motion Graphics Studio",
  description:
    "Local-first AI video design, editing, and motion graphics studio powered by your local skills, Remotion, and FFmpeg.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className="dark">
      <body className="min-h-screen bg-[#0A0D18] text-slate-50 antialiased selection:bg-indigo-500/30 selection:text-indigo-100">
        {children}
      </body>
    </html>
  );
}
