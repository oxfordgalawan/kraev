/** Filename in `public/` — sidebar, login, favicon, PWA, Supabase `branding` bucket. */
export const APP_LOGO_FILENAME = "kraev-logo.png" as const;

/** Site path (unencoded) — filesystem / public folder. */
export const APP_LOGO_PATH = `/${APP_LOGO_FILENAME}` as const;

/** Use in `href`, `metadata.icons`, `manifest` `src`, and `<Image src>`. */
export const APP_LOGO_URL_ENCODED = encodeURI(APP_LOGO_PATH);

/** Object key in Supabase Storage `branding` bucket. */
export const APP_LOGO_STORAGE_PATH = APP_LOGO_FILENAME;
