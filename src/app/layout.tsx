import type { Metadata, Viewport } from "next";
import { OG_IMAGE, SITE_NAME, SITE_URL } from "@/lib/site";
import "./globals.css";

const description =
  "Free dichoptic Tetris for amblyopia (lazy eye), played with red/cyan glasses: the falling piece goes to your weaker eye, the stack to your stronger eye. Plays in the browser, no sign-up.";

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: {
    default: "Amblyotetris: Tetris for amblyopia (lazy eye) with red/cyan glasses",
    template: "%s | Amblyotetris",
  },
  description,
  applicationName: SITE_NAME,
  keywords: ["amblyopia game", "lazy eye game", "dichoptic Tetris", "binocular game", "red/cyan glasses", "anaglyph Tetris"],
  alternates: { canonical: "/" },
  icons: { icon: "/icon.svg" },
  openGraph: {
    type: "website",
    siteName: SITE_NAME,
    url: "/",
    title: "Amblyotetris: Tetris for amblyopia (lazy eye)",
    description,
    locale: "en",
    images: [OG_IMAGE],
  },
  twitter: { card: "summary_large_image" },
  verification: { google: "mgzAwm71z2aj58NhRu1O8cWrKErhabzXSZe92XaZPfo" },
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
