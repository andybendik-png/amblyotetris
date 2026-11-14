/** Public address of the site; used for canonical URLs, the sitemap and social previews. */
export const SITE_URL = "https://amblyotetris.web.app";
export const SITE_NAME = "Amblyotetris";

export const OG_IMAGE = { url: "/og.png", width: 1200, height: 630, alt: "Amblyotetris: Tetris for amblyopia (lazy eye) with red/cyan glasses" };

/** Open Graph block for a page; repeats the shared image because page-level openGraph replaces the layout's. */
export const pageOg = (url: string, title: string, description: string) => ({
  type: "website" as const,
  siteName: SITE_NAME,
  url,
  title,
  description,
  images: [OG_IMAGE],
});
