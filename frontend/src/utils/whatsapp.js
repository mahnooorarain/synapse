/**
 * WhatsApp deep-link helpers.
 *
 * SYNAPSE does not send WhatsApp messages automatically. These helpers only
 * build honest https://wa.me/ links that open WhatsApp (app or web) with a
 * prefilled message; the user reviews it and presses send there. Automatic
 * sending would require the WhatsApp Business API, which is not configured.
 */

/**
 * Normalize a raw phone number to the digits-only international format
 * wa.me expects (country code + number, no "+", spaces or leading zeros).
 *
 * Returns '' when the number is not a plausible international number:
 * valid means 7-15 digits and the first digit is not 0 (so a local number
 * like 0300... without a country code is rejected, not guessed at).
 */
export function normalizeWhatsAppNumber(raw) {
  if (raw === null || raw === undefined) return '';
  let digits = String(raw).replace(/\D/g, '');
  // International dialling prefix: 0092... is the same as +92...
  if (digits.startsWith('00')) digits = digits.slice(2);
  if (digits.length < 7 || digits.length > 15) return '';
  if (digits.startsWith('0')) return '';
  return digits;
}

export function isValidWhatsAppNumber(raw) {
  return normalizeWhatsAppNumber(raw) !== '';
}

/** Per-user localStorage key, so accounts sharing a browser stay separate. */
export function whatsappStorageKey(user) {
  return `synapse-whatsapp-number:${user?.id || user?.email || 'guest'}`;
}

/** Saved number for this user (normalized digits), or '' if none/invalid. */
export function loadWhatsAppNumber(user) {
  try {
    return normalizeWhatsAppNumber(localStorage.getItem(whatsappStorageKey(user)));
  } catch {
    return '';
  }
}

/**
 * Save the number for this user on this device.
 * Returns the normalized digits saved, or '' if the number was invalid
 * (in which case nothing is stored).
 */
export function saveWhatsAppNumber(user, number) {
  const normalized = normalizeWhatsAppNumber(number);
  if (!normalized) return '';
  try {
    localStorage.setItem(whatsappStorageKey(user), normalized);
  } catch {
    // Storage unavailable (private mode etc.) — the number simply
    // will not persist; callers still get the normalized value.
  }
  return normalized;
}

export function clearWhatsAppNumber(user) {
  try {
    localStorage.removeItem(whatsappStorageKey(user));
  } catch {
    // Nothing to clear if storage is unavailable.
  }
}

/**
 * Build a wa.me link with a prefilled message.
 * With a valid number it opens that chat; without one it opens WhatsApp's
 * share/contact picker so the user chooses who receives it.
 */
export function buildWhatsAppLink({ number, text } = {}) {
  const digits = normalizeWhatsAppNumber(number);
  const encoded = encodeURIComponent(String(text ?? ''));
  return digits
    ? `https://wa.me/${digits}?text=${encoded}`
    : `https://wa.me/?text=${encoded}`;
}

/** Open WhatsApp with the message prefilled. The user presses send there. */
export function openWhatsApp({ number, text } = {}) {
  if (typeof window === 'undefined') return null;
  return window.open(buildWhatsAppLink({ number, text }), '_blank', 'noopener,noreferrer');
}
