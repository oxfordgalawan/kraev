export const CASHIER_RECEIPT_TITLE = "Cashier copy";
export const RECEIPT_DISCLAIMER = "This is not an official receipt.";
export const RECEIPT_THANK_YOU = "Thank you for dining with us!";

/** Cashier receipt header image in `public/` (flame mark, thermal-friendly). */
export const RECEIPT_LOGO_FILENAME = "kraev-receipt-logo.png" as const;

export const RECEIPT_LOGO_SRC =
  typeof process !== "undefined" && process.env.NEXT_PUBLIC_RECEIPT_LOGO_URL?.trim()
    ? process.env.NEXT_PUBLIC_RECEIPT_LOGO_URL.trim()
    : encodeURI(`/${RECEIPT_LOGO_FILENAME}`);