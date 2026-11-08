import type { Metadata } from "next";
import { PlayApp } from "@/components/PlayApp";

export const metadata: Metadata = {
  title: "Play | Amblyotetris",
  description: "Play Amblyotetris free in your browser, with or without red/cyan glasses.",
};

export default function PlayPage() {
  return <PlayApp />;
}
