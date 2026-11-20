import type { Metadata } from "next";
import { pageOg } from "@/lib/site";
import { HistoryApp } from "@/components/tests/HistoryApp";

const DESCRIPTION = "Your eye test results over time, per eye: visual acuity, contrast sensitivity, stereo vision, four-dot fusion and eye balance.";

export const metadata: Metadata = {
  title: "Eye test history",
  description: DESCRIPTION,
  alternates: { canonical: "/tests/history/" },
  openGraph: pageOg("/tests/history/", "Eye test history | Amblyotetris", DESCRIPTION),
};

export default function HistoryPage() {
  return <HistoryApp />;
}
