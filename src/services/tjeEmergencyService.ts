import {
  Timestamp,
  collection,
  deleteDoc,
  doc,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  type Unsubscribe,
} from 'firebase/firestore';
import { OperationType, db, handleFirestoreError } from '../firebase';
import type {
  EmergencyProtocolRecord,
  HealthSecurityDomain,
  TjeAuthorization,
  TjeAuthorizationScope,
  TjeAuthorizationStatus,
  TriageSeverity,
  UserCoordinates,
} from '../types';

const STORAGE_TJE_AUTH_KEY = 'iai_magnos_tje_authorizations_v1';
const STORAGE_PROTOCOLS_KEY = 'iai_magnos_emergency_protocols_v1';

function timestampToIso(value: unknown): string {
  if (value instanceof Timestamp) {
    return value.toDate().toISOString();
  }
  if (typeof value === 'string' && value.length > 0) {
    return value;
  }
  return new Date().toISOString();
}

export function isTjeExpired(validUntil: string): boolean {
  const trimmed = validUntil.trim();
  if (!trimmed) return false;
  const parsed = /^\d{4}-\d{2}-\d{2}$/.test(trimmed)
    ? Date.parse(`${trimmed}T23:59:59.999Z`)
    : Date.parse(trimmed);
  if (!Number.isFinite(parsed)) return true;
  return parsed < Date.now();
}

export function isTjeAuthorizationActive(authItem: TjeAuthorization | null | undefined): boolean {
  if (!authItem) return false;
  if (authItem.status !== 'autorizado') return false;
  if (authItem.tribunalCode.trim().length < 2) return false;
  if (authItem.processOrActNumber.trim().length < 3) return false;
  return !isTjeExpired(authItem.validUntil);
}

export function loadLocalTjeAuthorizations(): TjeAuthorization[] {
  try {
    const raw = localStorage.getItem(STORAGE_TJE_AUTH_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as TjeAuthorization[];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveLocalTjeAuthorizations(items: TjeAuthorization[]): void {
  try {
    localStorage.setItem(STORAGE_TJE_AUTH_KEY, JSON.stringify(items));
  } catch {
    // Ignore storage quota errors
  }
}

export function loadLocalEmergencyProtocols(): EmergencyProtocolRecord[] {
  try {
    const raw = localStorage.getItem(STORAGE_PROTOCOLS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as EmergencyProtocolRecord[];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveLocalEmergencyProtocols(items: EmergencyProtocolRecord[]): void {
  try {
    localStorage.setItem(STORAGE_PROTOCOLS_KEY, JSON.stringify(items));
  } catch {
    // Ignore storage quota errors
  }
}

function mapDocToTjeAuthorization(id: string, d: Record<string, unknown>): TjeAuthorization {
  const scope: TjeAuthorizationScope =
    d.scope === 'saude' || d.scope === 'seguranca' || d.scope === 'saude_e_seguranca'
      ? d.scope
      : 'saude_e_seguranca';
  const status: TjeAuthorizationStatus = d.status === 'revogado' ? 'revogado' : 'autorizado';

  return {
    id,
    ownerId: String(d.ownerId ?? ''),
    tribunalCode: String(d.tribunalCode ?? ''),
    processOrActNumber: String(d.processOrActNumber ?? ''),
    issuingAuthority: String(d.issuingAuthority ?? ''),
    scope,
    validFrom: String(d.validFrom ?? ''),
    validUntil: String(d.validUntil ?? ''),
    status,
    notes: typeof d.notes === 'string' ? d.notes : undefined,
    createdAt: timestampToIso(d.createdAt),
    updatedAt: timestampToIso(d.updatedAt),
  };
}

function mapDocToEmergencyProtocol(
  id: string,
  d: Record<string, unknown>
): EmergencyProtocolRecord {
  const domain: HealthSecurityDomain =
    d.domain === 'saude' || d.domain === 'seguranca' || d.domain === 'integrada'
      ? d.domain
      : 'integrada';
  const severity: TriageSeverity =
    d.severity === 'vermelho' ||
    d.severity === 'laranja' ||
    d.severity === 'amarelo' ||
    d.severity === 'verde'
      ? d.severity
      : 'laranja';
  const status: EmergencyProtocolRecord['status'] =
    d.status === 'encaminhado' || d.status === 'encerrado' ? d.status : 'aberto';

  return {
    id,
    ownerId: String(d.ownerId ?? ''),
    domain,
    severity,
    title: String(d.title ?? ''),
    situation: String(d.situation ?? ''),
    background: typeof d.background === 'string' ? d.background : undefined,
    assessment: typeof d.assessment === 'string' ? d.assessment : undefined,
    recommendation: String(d.recommendation ?? ''),
    networkTarget: String(d.networkTarget ?? ''),
    tjeAuthId: typeof d.tjeAuthId === 'string' ? d.tjeAuthId : undefined,
    tjeActSummary: typeof d.tjeActSummary === 'string' ? d.tjeActSummary : undefined,
    regionLabel: typeof d.regionLabel === 'string' ? d.regionLabel : undefined,
    latitude: typeof d.latitude === 'number' && Number.isFinite(d.latitude) ? d.latitude : undefined,
    longitude:
      typeof d.longitude === 'number' && Number.isFinite(d.longitude) ? d.longitude : undefined,
    status,
    createdAt: timestampToIso(d.createdAt),
    updatedAt: timestampToIso(d.updatedAt),
  };
}

export function subscribeTjeAuthorizations(
  uid: string,
  onData: (items: TjeAuthorization[]) => void,
  onFatalError?: (err: Error) => void
): Unsubscribe {
  const path = `users/${uid}/tje_authorizations`;
  const q = query(
    collection(db, 'users', uid, 'tje_authorizations'),
    where('ownerId', '==', uid),
    limit(50)
  );

  return onSnapshot(
    q,
    (snapshot) => {
      const items = snapshot.docs.map((docSnap) =>
        mapDocToTjeAuthorization(docSnap.id, docSnap.data() as Record<string, unknown>)
      );
      items.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
      onData(items);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, path);
      } catch (wrapped) {
        if (onFatalError && wrapped instanceof Error) {
          onFatalError(wrapped);
        }
      }
    }
  );
}

export async function saveTjeAuthorizationRemote(
  uid: string,
  item: TjeAuthorization
): Promise<void> {
  const tribunalCode = item.tribunalCode.trim().slice(0, 30);
  const processOrActNumber = item.processOrActNumber.trim().slice(0, 80);
  const issuingAuthority = item.issuingAuthority.trim().slice(0, 140);

  if (tribunalCode.length < 2 || processOrActNumber.length < 3 || issuingAuthority.length < 3) {
    throw new Error('Preencha Tribunal Estadual, número do processo/portaria e autoridade emissora.');
  }

  const path = `users/${uid}/tje_authorizations/${item.id}`;
  const payload: Record<string, unknown> = {
    ownerId: uid,
    tribunalCode,
    processOrActNumber,
    issuingAuthority,
    scope: item.scope,
    validFrom: item.validFrom.trim().slice(0, 40),
    validUntil: item.validUntil.trim().slice(0, 40),
    status: 'autorizado',
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  if (item.notes?.trim()) {
    payload.notes = item.notes.trim().slice(0, 500);
  }

  try {
    await setDoc(doc(db, 'users', uid, 'tje_authorizations', item.id), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function revokeTjeAuthorizationRemote(uid: string, authId: string): Promise<void> {
  const path = `users/${uid}/tje_authorizations/${authId}`;
  try {
    await updateDoc(doc(db, 'users', uid, 'tje_authorizations', authId), {
      status: 'revogado',
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteTjeAuthorizationRemote(uid: string, authId: string): Promise<void> {
  const path = `users/${uid}/tje_authorizations/${authId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'tje_authorizations', authId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export function subscribeEmergencyProtocols(
  uid: string,
  onData: (items: EmergencyProtocolRecord[]) => void,
  onFatalError?: (err: Error) => void
): Unsubscribe {
  const path = `users/${uid}/emergency_protocols`;
  const q = query(
    collection(db, 'users', uid, 'emergency_protocols'),
    where('ownerId', '==', uid),
    limit(80)
  );

  return onSnapshot(
    q,
    (snapshot) => {
      const items = snapshot.docs.map((docSnap) =>
        mapDocToEmergencyProtocol(docSnap.id, docSnap.data() as Record<string, unknown>)
      );
      items.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
      onData(items);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, path);
      } catch (wrapped) {
        if (onFatalError && wrapped instanceof Error) {
          onFatalError(wrapped);
        }
      }
    }
  );
}

export async function saveEmergencyProtocolRemote(
  uid: string,
  record: EmergencyProtocolRecord
): Promise<void> {
  const cleanTitle = record.title.trim().slice(0, 140);
  const cleanSituation = record.situation.trim().slice(0, 600);
  const cleanRecommendation = record.recommendation.trim().slice(0, 600);
  const cleanTarget = record.networkTarget.trim().slice(0, 100);

  if (cleanTitle.length < 3 || cleanSituation.length < 3 || cleanRecommendation.length < 3) {
    throw new Error('Preencha título, situação e encaminhamento para registrar o protocolo.');
  }

  const path = `users/${uid}/emergency_protocols/${record.id}`;
  const payload: Record<string, unknown> = {
    ownerId: uid,
    domain: record.domain,
    severity: record.severity,
    title: cleanTitle,
    situation: cleanSituation,
    recommendation: cleanRecommendation,
    networkTarget: cleanTarget || 'Redes de Saúde e Segurança',
    status: 'aberto',
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  if (record.background?.trim()) payload.background = record.background.trim().slice(0, 500);
  if (record.assessment?.trim()) payload.assessment = record.assessment.trim().slice(0, 500);
  if (record.tjeAuthId?.trim()) payload.tjeAuthId = record.tjeAuthId.trim().slice(0, 128);
  if (record.tjeActSummary?.trim()) {
    payload.tjeActSummary = record.tjeActSummary.trim().slice(0, 160);
  }
  if (record.regionLabel?.trim()) payload.regionLabel = record.regionLabel.trim().slice(0, 120);
  if (
    typeof record.latitude === 'number' &&
    typeof record.longitude === 'number' &&
    Number.isFinite(record.latitude) &&
    Number.isFinite(record.longitude) &&
    record.latitude >= -90 &&
    record.latitude <= 90 &&
    record.longitude >= -180 &&
    record.longitude <= 180
  ) {
    payload.latitude = record.latitude;
    payload.longitude = record.longitude;
  }

  try {
    await setDoc(doc(db, 'users', uid, 'emergency_protocols', record.id), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateEmergencyProtocolStatusRemote(
  uid: string,
  protocolId: string,
  status: EmergencyProtocolRecord['status']
): Promise<void> {
  const path = `users/${uid}/emergency_protocols/${protocolId}`;
  try {
    await updateDoc(doc(db, 'users', uid, 'emergency_protocols', protocolId), {
      status,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteEmergencyProtocolRemote(
  uid: string,
  protocolId: string
): Promise<void> {
  const path = `users/${uid}/emergency_protocols/${protocolId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'emergency_protocols', protocolId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export const DOMAIN_LABELS: Record<HealthSecurityDomain, string> = {
  saude: 'Área Médica / Rede de Saúde',
  seguranca: 'Segurança Pública / Patrimonial',
  integrada: 'Articulação Integrada (Saúde + Segurança)',
};

export const SEVERITY_LABELS: Record<TriageSeverity, string> = {
  vermelho: 'Vermelho — Imediato',
  laranja: 'Laranja — Muito Urgente',
  amarelo: 'Amarelo — Urgente',
  verde: 'Verde — Orientação / Baixo Risco',
};

export function formatStructuredHealthSecurityPrompt(params: {
  domain: HealthSecurityDomain;
  severity: TriageSeverity;
  title: string;
  situation: string;
  background?: string;
  assessment?: string;
  recommendation: string;
  networkTarget: string;
  regionLabel?: string;
  userLocation?: UserCoordinates | null;
  tjeAuth?: TjeAuthorization | null;
  isEmergencyMode: boolean;
}): string {
  const coordsText = params.userLocation
    ? `${params.userLocation.latitude.toFixed(5)}, ${params.userLocation.longitude.toFixed(5)}`
    : 'Não informadas';

  const lines = [
    params.isEmergencyMode
      ? '[COMUNICAÇÃO ESTRUTURADA DE EMERGÊNCIA · CHATBOT AUTORIZADO PELO TJE]'
      : '[COMUNICAÇÃO ESTRUTURADA IAI · ARTICULAÇÃO SAÚDE E SEGURANÇA]',
    `ÁREA / DOMÍNIO: ${DOMAIN_LABELS[params.domain]}`,
    `CLASSIFICAÇÃO DE RISCO: ${SEVERITY_LABELS[params.severity]}`,
    `REDE DE ARTICULAÇÃO ALVO: ${params.networkTarget}`,
    `TÍTULO / OCORRÊNCIA: ${params.title.trim()}`,
  ];

  if (params.isEmergencyMode && params.tjeAuth) {
    lines.push(
      `AUTORIZAÇÃO TJE: ${params.tjeAuth.tribunalCode} · Ato/Processo ${params.tjeAuth.processOrActNumber} · Autoridade: ${params.tjeAuth.issuingAuthority}`
    );
  }

  lines.push(
    `S (SITUAÇÃO): ${params.situation.trim()}`,
    `B (CONTEXTO E LOCALIZAÇÃO): ${params.background?.trim() || 'Sem histórico adicional'} · Região: ${
      params.regionLabel?.trim() || 'Não informada'
    } · GPS: ${coordsText}`,
    `A (AVALIAÇÃO INICIAL): ${params.assessment?.trim() || 'Avaliar riscos imediatos e sinais de alerta no local'}`,
    `R (ENCAMINHAMENTO SOLICITADO): ${params.recommendation.trim()}`
  );

  return lines.join('\n');
}
