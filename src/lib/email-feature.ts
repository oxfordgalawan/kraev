/**
 * Outbound email (EOD reports, etc.) requires Resend + optional feature flag.
 */
export function isEmailOutboundEnabled(): boolean {
  if (process.env.NEXT_PUBLIC_EMAIL_OUTBOUND_ENABLED !== 'true') {
    return false;
  }
  return Boolean(process.env.RESEND_API_KEY?.trim());
}