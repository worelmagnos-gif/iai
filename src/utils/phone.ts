export function normalizePhoneDigits(value: string): string {
  return value.replace(/\D/g, '').slice(0, 15);
}

export function formatPhoneInput(value: string): string {
  const trimmed = value.trim();
  if (trimmed.startsWith('+') && !trimmed.startsWith('+55')) {
    return `+${normalizePhoneDigits(trimmed)}`;
  }

  let digits = normalizePhoneDigits(trimmed);
  if (digits.startsWith('55') && digits.length > 11) {
    digits = digits.slice(2);
  }
  digits = digits.slice(0, 11);

  if (digits.length === 0) return '';
  if (digits.length <= 2) return `(${digits}`;
  if (digits.length <= 6) return `(${digits.slice(0, 2)}) ${digits.slice(2)}`;
  if (digits.length <= 10) {
    return `(${digits.slice(0, 2)}) ${digits.slice(2, 6)}-${digits.slice(6)}`;
  }
  return `(${digits.slice(0, 2)}) ${digits.slice(2, 7)}-${digits.slice(7, 11)}`;
}

export function toE164Phone(value: string): string {
  const trimmed = value.trim();
  const digits = normalizePhoneDigits(trimmed);
  if (!digits) return '';

  if (trimmed.startsWith('+')) {
    return `+${digits}`;
  }

  if (digits.length === 10 || digits.length === 11) {
    return `+55${digits}`;
  }

  if (digits.startsWith('55') && (digits.length === 12 || digits.length === 13)) {
    return `+${digits}`;
  }

  return `+${digits}`;
}

export function isValidE164Phone(e164: string): boolean {
  return /^\+[1-9][0-9]{9,14}$/.test(e164);
}

export function maskPhoneDisplay(e164: string): string {
  if (!e164) return '';
  const digits = normalizePhoneDigits(e164);
  if (digits.startsWith('55') && digits.length >= 12) {
    const local = digits.slice(2);
    const ddd = local.slice(0, 2);
    const tail = local.slice(-4);
    return `+55 (${ddd}) *****-${tail}`;
  }
  if (digits.length >= 6) {
    return `+${digits.slice(0, 2)} ****-${digits.slice(-4)}`;
  }
  return e164;
}
