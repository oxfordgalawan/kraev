/** Format digits so TTS reads individually (e.g. 12 → "1 2"). */
export function formatPickupForSpeech(display: string): string {
  return display.replace(/\d{2,}/g, (match) => match.split("").join(" "));
}

export function buildPickupCallText(pickupLabel: string, serviceType?: "dine-in" | "takeout" | null): string {
  const spoken = formatPickupForSpeech(pickupLabel.trim());
  const service =
    serviceType === "takeout"
      ? "Your takeout order is ready."
      : "Please collect your order.";
  return `Now serving number ${spoken}. ${service}`;
}

export function pickupLabelFromNumbers(
  pickupNumber: number | null | undefined,
  fallbackDisplay?: string | null,
): string | null {
  if (pickupNumber != null && pickupNumber >= 1) {
    return String(pickupNumber);
  }
  const fb = fallbackDisplay?.trim();
  return fb ? fb : null;
}