export function normalizeWhatsappDigits(raw?: string | null): string | null {
  if (!raw) return null;
  const digits = raw.replace(/\D/g, '');
  if (digits.length < 10 || digits.length > 15) {
    return null;
  }
  // Brazilian local/DDD numbers (10 or 11 digits, not already starting with 55 and 12-13 digits)
  if ((digits.length === 10 || digits.length === 11) && !digits.startsWith('0')) {
    return `55${digits}`;
  }
  if (digits.length === 12 || digits.length === 13) {
    return digits;
  }
  return digits.length >= 10 ? digits : null;
}

export function buildWhatsappUrl(rawPhone?: string | null, prefillText?: string): string | null {
  const normalized = normalizeWhatsappDigits(rawPhone);
  if (!normalized) return null;
  const base = `https://wa.me/${normalized}`;
  const cleanText = prefillText?.trim();
  if (!cleanText) return base;
  return `${base}?text=${encodeURIComponent(cleanText.slice(0, 450))}`;
}

export function formatWhatsappDisplay(rawPhone?: string | null): string {
  const digits = normalizeWhatsappDigits(rawPhone);
  if (!digits) return rawPhone?.trim() || '';
  if (digits.startsWith('55') && (digits.length === 12 || digits.length === 13)) {
    const local = digits.slice(2);
    const ddd = local.slice(0, 2);
    const body = local.slice(2);
    if (body.length === 9) {
      return `(${ddd}) ${body.slice(0, 5)}-${body.slice(5)}`;
    }
    if (body.length === 8) {
      return `(${ddd}) ${body.slice(0, 4)}-${body.slice(4)}`;
    }
  }
  return `+${digits}`;
}

export function extractWhatsappFromText(text?: string | null): string | null {
  if (!text) return null;
  const match = text.match(/(?:\+?\d{1,3}[\s.-]?)?(?:\(?\d{2}\)?[\s.-]?)?\d{4,5}[\s.-]?\d{4}/);
  if (!match) return null;
  return normalizeWhatsappDigits(match[0]) ? match[0] : null;
}
