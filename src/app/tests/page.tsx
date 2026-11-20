import type { Metadata } from "next";
import { pageOg } from "@/lib/site";
import { EyeTestsApp } from "@/components/tests/EyeTestsApp";

const DESCRIPTION = "Track your eyesight over time, each eye separately: visual acuity, contrast sensitivity, stereo vision, four-dot fusion and eye balance, on phone or laptop.";

export const metadata: Metadata = {
  title: "Eye tests",
  description: DESCRIPTION,
  alternates: { canonical: "/tests/" },
  openGraph: pageOg("/tests/", "Eye tests | Amblyotetris", DESCRIPTION),
};

export default function TestsPage() {
  return <EyeTestsApp />;
}
