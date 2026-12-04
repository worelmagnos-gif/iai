export const FEDERAL_CPF_PORTAL_URL =
  'https://servicos.receita.fazenda.gov.br/servicos/cpf/consultasituacao/consultapublica.asp';

export const FEDERAL_CPF_FISCAL_REGIONS: Record<string, string> = {
  '1': 'DF, GO, MS, MT, TO',
  '2': 'AC, AM, AP, PA, RO, RR',
  '3': 'CE, MA, PI',
  '4': 'AL, PB, PE, RN',
  '5': 'BA, SE',
  '6': 'MG',
  '7': 'ES, RJ',
  '8': 'SP',
  '9': 'PR, SC',
  '0': 'RS',
};

export function normalizeCpf(value: string): string {
  return value.replace(/\D/g, '').slice(0, 11);
}

export function formatCpf(value: string): string {
  const digits = normalizeCpf(value);
  if (digits.length <= 3) return digits;
  if (digits.length <= 6) return `${digits.slice(0, 3)}.${digits.slice(3)}`;
  if (digits.length <= 9) {
    return `${digits.slice(0, 3)}.${digits.slice(3, 6)}.${digits.slice(6)}`;
  }
  return `${digits.slice(0, 3)}.${digits.slice(3, 6)}.${digits.slice(6, 9)}-${digits.slice(9, 11)}`;
}

export function isValidCpf(value: string): boolean {
  const digits = normalizeCpf(value);
  if (digits.length !== 11) return false;
  if (/^(\d)\1{10}$/.test(digits)) return false;

  let sum = 0;
  for (let i = 0; i < 9; i++) {
    sum += Number(digits[i]) * (10 - i);
  }
  let remainder = (sum * 10) % 11;
  if (remainder === 10) remainder = 0;
  if (remainder !== Number(digits[9])) return false;

  sum = 0;
  for (let i = 0; i < 10; i++) {
    sum += Number(digits[i]) * (11 - i);
  }
  remainder = (sum * 10) % 11;
  if (remainder === 10) remainder = 0;
  return remainder === Number(digits[10]);
}

export function getCpfFiscalRegion(value: string): { code: string; states: string } | null {
  const digits = normalizeCpf(value);
  if (!isValidCpf(digits)) return null;
  const code = digits[8];
  const states = FEDERAL_CPF_FISCAL_REGIONS[code];
  if (!states) return null;
  return { code: code === '0' ? '10' : code, states };
}

export function maskCpf(value: string): string {
  const digits = normalizeCpf(value);
  if (digits.length !== 11) {
    return '***.000.000-**';
  }
  return `***.${digits.slice(3, 6)}.${digits.slice(6, 9)}-**`;
}

export function cpfToAuthEmail(cpfDigits: string): string {
  const clean = normalizeCpf(cpfDigits);
  return `${clean}@cpf.iaimagnos.app`;
}

export async function hashCpfSha256(cpfDigits: string): Promise<string> {
  const clean = normalizeCpf(cpfDigits);
  const encoded = new TextEncoder().encode(`iai_magnos_gov_br_cpf_v1:${clean}`);
  const digest = await crypto.subtle.digest('SHA-256', encoded);
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, '0')).join('');
}
