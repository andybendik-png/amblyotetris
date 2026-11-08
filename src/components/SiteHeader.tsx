import Link from "next/link";

export function SiteHeader({ children }: { children?: React.ReactNode }) {
  return (
    <header className="site-header">
      <Link className="brand" href="/">
        <img src="/icon.svg" alt="" width={28} height={28} />
        Amblyotetris
      </Link>
      <nav className="nav" aria-label="Main">
        {children ?? (
          <>
            <Link href="/play/?signin=1">Sign in</Link>
            <Link className="nav-cta" href="/play/">
              Play
            </Link>
          </>
        )}
      </nav>
    </header>
  );
}
