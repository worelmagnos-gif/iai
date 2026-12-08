import type { SavedIaSummary } from '../types';

const LOCK_CONFIG_KEY_PREFIX = 'iai_magnos_access_lock_v1';
const SAVED_IAS_KEY = 'iai_magnos_saved_ias_v1';

export type DigitalMethod = 'webauthn' | 'pattern_only' | 'touch_hold' | 'password_only';

export interface AccessLockConfig {
  enabled: boolean;
  patternHash: string;
  patternSalt: string;
  passwordHash?: string;
  passwordSalt?: string;
  digitalMethod: DigitalMethod;
  credentialId?: string;
  updatedAt: string;
}

function getLockStorageKey(scopeKey?: string): string {
  if (!scopeKey || scopeKey === 'local') {
    return LOCK_CONFIG_KEY_PREFIX;
  }
  return `${LOCK_CONFIG_KEY_PREFIX}_uid_${scopeKey}`;
}

function toBase64Url(buffer: ArrayBuffer | Uint8Array): string {
  const bytes = buffer instanceof Uint8Array ? buffer : new Uint8Array(buffer);
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function fromBase64Url(base64Url: string): Uint8Array {
  const padded =
    base64Url.replace(/-/g, '+').replace(/_/g, '/') +
    '==='.slice((base64Url.length + 3) % 4);
  const binary = atob(padded);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

export function generateSaltHex(byteLength = 16): string {
  const bytes = new Uint8Array(byteLength);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

export async function hashPattern(nodes: number[], salt: string): Promise<string> {
  const payload = `${salt}:${nodes.join('-')}`;
  const encoded = new TextEncoder().encode(payload);
  const digest = await crypto.subtle.digest('SHA-256', encoded);
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, '0')).join('');
}

export async function hashAccessSecret(secret: string, salt: string): Promise<string> {
  const payload = `${salt}:${secret}`;
  const encoded = new TextEncoder().encode(payload);
  const digest = await crypto.subtle.digest('SHA-256', encoded);
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, '0')).join('');
}

export async function verifySitePassword(
  password: string,
  config: Pick<AccessLockConfig, 'passwordHash' | 'passwordSalt'> | null | undefined
): Promise<boolean> {
  if (!password || !config?.passwordHash || !config?.passwordSalt) return false;
  const candidate = await hashAccessSecret(password, config.passwordSalt);
  return candidate === config.passwordHash;
}

export function loadAccessLockConfig(scopeKey?: string): AccessLockConfig | null {
  try {
    const raw = localStorage.getItem(getLockStorageKey(scopeKey));
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<AccessLockConfig>;
    if (
      parsed &&
      typeof parsed.enabled === 'boolean' &&
      typeof parsed.patternHash === 'string' &&
      typeof parsed.patternSalt === 'string' &&
      (parsed.digitalMethod === 'webauthn' ||
        parsed.digitalMethod === 'pattern_only' ||
        parsed.digitalMethod === 'touch_hold' ||
        parsed.digitalMethod === 'password_only')
    ) {
      return {
        enabled: parsed.enabled,
        patternHash: parsed.patternHash,
        patternSalt: parsed.patternSalt,
        passwordHash: typeof parsed.passwordHash === 'string' ? parsed.passwordHash : undefined,
        passwordSalt: typeof parsed.passwordSalt === 'string' ? parsed.passwordSalt : undefined,
        digitalMethod: parsed.digitalMethod,
        credentialId: typeof parsed.credentialId === 'string' ? parsed.credentialId : undefined,
        updatedAt:
          typeof parsed.updatedAt === 'string' ? parsed.updatedAt : new Date().toISOString(),
      };
    }
  } catch {
    // Ignore invalid storage
  }
  return null;
}

export function saveAccessLockConfig(config: AccessLockConfig, scopeKey?: string): void {
  localStorage.setItem(getLockStorageKey(scopeKey), JSON.stringify(config));
}

export function clearAccessLockConfig(scopeKey?: string): void {
  localStorage.removeItem(getLockStorageKey(scopeKey));
}

export function loadSavedIaList(): SavedIaSummary[] {
  try {
    const raw = localStorage.getItem(SAVED_IAS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as SavedIaSummary[];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function upsertSavedIaSummary(entry: SavedIaSummary): SavedIaSummary[] {
  const existing = loadSavedIaList().filter((item) => item.uid !== entry.uid);
  const updated = [entry, ...existing];
  try {
    localStorage.setItem(SAVED_IAS_KEY, JSON.stringify(updated));
  } catch {
    // Ignore quota errors
  }
  return updated;
}

export function removeSavedIaSummary(uid: string): SavedIaSummary[] {
  const updated = loadSavedIaList().filter((item) => item.uid !== uid);
  try {
    localStorage.setItem(SAVED_IAS_KEY, JSON.stringify(updated));
  } catch {
    // Ignore quota errors
  }
  clearAccessLockConfig(uid);
  return updated;
}

export async function verifyPatternNodes(
  nodes: number[],
  config: Pick<AccessLockConfig, 'patternHash' | 'patternSalt'>
): Promise<boolean> {
  if (nodes.length < 4 || !config.patternHash || !config.patternSalt) return false;
  const candidate = await hashPattern(nodes, config.patternSalt);
  return candidate === config.patternHash;
}

export async function matchesCurrentAccountPattern(
  nodes: number[],
  config: AccessLockConfig | null | undefined
): Promise<boolean> {
  if (!config?.enabled || !config.patternHash || !config.patternSalt) return false;
  return verifyPatternNodes(nodes, config);
}

export async function isPlatformBiometricsSupported(): Promise<boolean> {
  if (
    typeof window === 'undefined' ||
    !window.PublicKeyCredential ||
    !navigator.credentials
  ) {
    return false;
  }
  try {
    return await PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable();
  } catch {
    return false;
  }
}

export interface WebAuthnEnrollResult {
  ok: boolean;
  credentialId?: string;
  errorReason?: string;
}

export async function enrollPlatformBiometric(displayName: string): Promise<WebAuthnEnrollResult> {
  if (typeof window === 'undefined' || !window.PublicKeyCredential || !navigator.credentials) {
    return {
      ok: false,
      errorReason: 'WebAuthn não está disponível neste navegador.',
    };
  }

  try {
    const challenge = new Uint8Array(32);
    crypto.getRandomValues(challenge);
    const userId = new Uint8Array(16);
    crypto.getRandomValues(userId);

    const credential = (await navigator.credentials.create({
      publicKey: {
        challenge,
        rp: {
          name: 'IAI Magnos',
          id: window.location.hostname,
        },
        user: {
          id: userId,
          name: displayName || 'usuario@iaimagnos.app',
          displayName: displayName || 'Usuário IAI Magnos',
        },
        pubKeyCredParams: [
          { alg: -7, type: 'public-key' },
          { alg: -257, type: 'public-key' },
        ],
        authenticatorSelection: {
          authenticatorAttachment: 'platform',
          userVerification: 'required',
          residentKey: 'preferred',
        },
        timeout: 60000,
        attestation: 'none',
      },
    })) as PublicKeyCredential | null;

    if (!credential) {
      return {
        ok: false,
        errorReason: 'Nenhuma credencial biométrica foi retornada pelo dispositivo.',
      };
    }

    return {
      ok: true,
      credentialId: toBase64Url(credential.rawId),
    };
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    return {
      ok: false,
      errorReason:
        message.includes('NotAllowedError') || message.includes('permissions')
          ? 'O leitor biométrico nativo foi bloqueado pelas permissões da janela ou cancelado.'
          : 'Este ambiente não permitiu o registro biométrico nativo.',
    };
  }
}

export async function verifyPlatformBiometric(
  credentialId: string
): Promise<{ ok: boolean; errorReason?: string }> {
  if (typeof window === 'undefined' || !window.PublicKeyCredential || !navigator.credentials) {
    return { ok: false, errorReason: 'Biometria WebAuthn indisponível neste navegador.' };
  }

  try {
    const challenge = new Uint8Array(32);
    crypto.getRandomValues(challenge);
    const rawIdBytes = fromBase64Url(credentialId);
    const idBuffer = rawIdBytes.buffer.slice(
      rawIdBytes.byteOffset,
      rawIdBytes.byteOffset + rawIdBytes.byteLength
    ) as ArrayBuffer;

    const assertion = await navigator.credentials.get({
      publicKey: {
        challenge,
        rpId: window.location.hostname,
        allowCredentials: [
          {
            id: idBuffer,
            type: 'public-key',
            transports: ['internal'],
          },
        ],
        userVerification: 'required',
        timeout: 60000,
      },
    });

    if (!assertion) {
      return { ok: false, errorReason: 'Verificação biométrica não concluída.' };
    }
    return { ok: true };
  } catch {
    return {
      ok: false,
      errorReason: 'Verificação biométrica cancelada ou bloqueada pelo ambiente.',
    };
  }
}
