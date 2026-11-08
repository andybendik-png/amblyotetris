import type { Metadata, Viewport } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Amblyotetris: Tetris for two eyes",
  description:
    "Play Tetris with red/cyan glasses: the falling piece goes to your weaker eye, the stack to your stronger eye. Free to play, no sign-up. Adaptive training free for 7 days, no card.",
  icons: { icon: "/icon.svg" },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: "#F7F6F2",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
