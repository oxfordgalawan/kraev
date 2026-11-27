import { APP_LOGO_URL_ENCODED } from '@/lib/branding';

/** Local `public/` logo, or `NEXT_PUBLIC_APP_LOGO_URL` when you host it elsewhere (e.g. Supabase). */
export function getLogoUrl(): string {
  const fromEnv = process.env.NEXT_PUBLIC_APP_LOGO_URL?.trim();
  return fromEnv || APP_LOGO_URL_ENCODED;
}