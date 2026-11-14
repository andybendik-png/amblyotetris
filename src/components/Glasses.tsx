/** Front view of 3D (anaglyph) glasses: dark frame, one coloured lens per eye. */
export function Glasses({ left, right, width = 200, title }: { left: string; right: string; width?: number; title?: string }) {
  return (
    <svg
      width={width}
      height={(width * 64) / 200}
      viewBox="0 0 200 64"
      role={title ? "img" : undefined}
      aria-label={title}
      aria-hidden={title ? undefined : true}
    >
      {/* temples */}
      <path d="M8 18 L0 12 M192 18 L200 12" stroke="#14161b" strokeWidth="5" strokeLinecap="round" />
      {/* lenses */}
      <rect x="8" y="10" width="78" height="46" rx="12" fill={left} />
      <rect x="114" y="10" width="78" height="46" rx="12" fill={right} />
      {/* rims and bridge */}
      <rect x="8" y="10" width="78" height="46" rx="12" fill="none" stroke="#14161b" strokeWidth="6" />
      <rect x="114" y="10" width="78" height="46" rx="12" fill="none" stroke="#14161b" strokeWidth="6" />
      <path d="M86 26 Q100 14 114 26" fill="none" stroke="#14161b" strokeWidth="6" strokeLinecap="round" />
      {/* lens highlight */}
      <path d="M20 22 L34 22 M126 22 L140 22" stroke="#fff" strokeOpacity="0.55" strokeWidth="4" strokeLinecap="round" />
    </svg>
  );
}

export const LENS = { red: "#e8433a", cyan: "#3fd0de", green: "#3cbf5e", blue: "#3b6fe0" };
