import Link from "next/link";
import { SiteHeader } from "@/components/SiteHeader";

export default function NotFound() {
  return (
    <div className="wrap">
      <SiteHeader />
      <main className="section" style={{ borderTop: 0 }}>
        <h1 style={{ fontSize: 32 }}>This page does not exist.</h1>
        <p className="section-lede">The game is one tap away.</p>
        <div className="hero-actions">
          <Link className="btn btn-primary" href="/play/">
            Play free now
          </Link>
        </div>
      </main>
    </div>
  );
}
