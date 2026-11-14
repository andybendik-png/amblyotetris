import type { Metadata } from "next";
import { pageOg } from "@/lib/site";
import { PlayApp } from "@/components/PlayApp";

export const metadata: Metadata = {
  title: "Play free in your browser",
  description: "Play Amblyotetris free in your browser with red/cyan glasses. No sign-up: set speed, piece mix, eye balance and colours, or sign in for 7 days of adaptive training.",
  alternates: { canonical: "/play/" },
  openGraph: pageOg("/play/", "Play free in your browser | Amblyotetris", "Play Amblyotetris free in your browser with red/cyan glasses. No sign-up: set speed, piece mix, eye balance and colours, or sign in for 7 days of adaptive training."),
};

export default function PlayPage() {
  return <PlayApp />;
}
