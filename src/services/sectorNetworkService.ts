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
import {
  DEMAND_DURATION_MAX_HOURS,
  DEMAND_DURATION_MIN_HOURS,
  type SectorDemandSummaryResponse,
  type SectorNetwork,
  type SectorRecord,
  type SectorRecordType,
} from '../types';

export const STRENGTHENING_GOAL_PRESETS = [
  'Fortalecimento de suprimentos da área',
  'Cobertura operacional regional',
  'Compartilhamento de capacidade técnica',
  'Prontidão saúde e segurança integrada',
] as const;

export function clampDemandDurationHours(hours?: number): number {
  if (typeof hours !== 'number' || !Number.isFinite(hours)) {
    return 48;
  }
  return Math.min(DEMAND_DURATION_MAX_HOURS, Math.max(DEMAND_DURATION_MIN_HOURS, Math.round(hours)));
}

export function isDemandExpired(expiresAt?: string, nowMs: number = Date.now()): boolean {
  if (!expiresAt) return false;
  const parsed = Date.parse(expiresAt);
  if (Number.isNaN(parsed)) return false;
  return parsed <= nowMs;
}

export function formatDemandRemaining(
  expiresAt?: string,
  durationHours?: number,
  nowMs: number = Date.now()
): string {
  if (!expiresAt) {
    return durationHours ? `Prazo ${durationHours}h` : '';
  }
  const parsed = Date.parse(expiresAt);
  if (Number.isNaN(parsed)) {
    return durationHours ? `Prazo ${durationHours}h` : '';
  }
  const diffMs = parsed - nowMs;
  if (diffMs <= 0) {
    return `Expirada (${durationHours ?? DEMAND_DURATION_MIN_HOURS}h)`;
  }
  const totalMins = Math.ceil(diffMs / 60000);
  const hours = Math.floor(totalMins / 60);
  const mins = totalMins % 60;
  if (hours >= 1) {
    return mins > 0 ? `Restam ${hours}h ${mins}min` : `Restam ${hours}h`;
  }
  return `Restam ${mins}min`;
}

function timestampToIso(value: unknown): string {
  if (value instanceof Timestamp) {
    return value.toDate().toISOString();
  }
  if (typeof value === 'string' && value.length > 0) {
    return value;
  }
  return new Date().toISOString();
}

const MARKETING_BLOCK_PATTERNS: Array<{ label: string; regex: RegExp }> = [
  { label: 'promoção', regex: /\bpromoc[aã]o\b|\bpromocional\b/i },
  { label: 'desconto / % off', regex: /\bdesconto\b|\b\d{1,2}\s*%\s*off\b/i },
  { label: 'liquidação', regex: /\bliquidac[aã]o\b|\bqueima de estoque\b/i },
  { label: 'chamada de venda', regex: /\bcompre j[aá]\b|\bcompre agora\b|\baproveite j[aá]\b/i },
  { label: 'oferta relâmpago', regex: /\boferta imperd[ií]vel\b|\boferta rel[aâ]mpago\b|\bsuper oferta\b/i },
  { label: 'campanha comercial', regex: /\bblack friday\b|\bfrete gr[aá]tis\b|\bcupom\b|\bsorteio\b/i },
  { label: 'texto publicitário', regex: /\bganhe gr[aá]tis\b|\bmelhor pre[cç]o\b|\bpatrocinado\b|\bmarketing\b/i },
];

function stripAccents(input: string): string {
  return input.normalize('NFD').replace(/[\u0300-\u036f]/g, '');
}

/**
 * Enforces the zero-marketing / contact-only policy on the sector network.
 * Explicitly allows operational terms like "urgência" and "urgente".
 */
export function validateContactOnlyPolicy(texts: Array<string | undefined>): {
  valid: boolean;
  matchedTerm?: string;
} {
  const combined = stripAccents(
    texts
      .filter((t): t is string => typeof t === 'string' && t.trim().length > 0)
      .join(' ')
  );

  for (const rule of MARKETING_BLOCK_PATTERNS) {
    if (rule.regex.test(combined)) {
      return { valid: false, matchedTerm: rule.label };
    }
  }
  return { valid: true };
}

function mapDocToSectorNetwork(id: string, d: Record<string, unknown>): SectorNetwork {
  return {
    id,
    ownerId: String(d.ownerId ?? ''),
    ownerName: String(d.ownerName ?? 'Entidade'),
    name: String(d.name ?? 'Rede Setorial'),
    ramo: String(d.ramo ?? 'Geral'),
    setor: String(d.setor ?? 'Operacional'),
    description: String(d.description ?? ''),
    regionLabel: typeof d.regionLabel === 'string' ? d.regionLabel : undefined,
    latitude: typeof d.latitude === 'number' && Number.isFinite(d.latitude) ? d.latitude : undefined,
    longitude:
      typeof d.longitude === 'number' && Number.isFinite(d.longitude) ? d.longitude : undefined,
    policyMode: 'apenas_contato',
    visibility: 'rede_setorial',
    status: d.status === 'arquivada' ? 'arquivada' : 'ativa',
    createdAt: timestampToIso(d.createdAt),
    updatedAt: timestampToIso(d.updatedAt),
  };
}

function mapDocToSectorRecord(id: string, d: Record<string, unknown>): SectorRecord {
  const recordType: SectorRecordType =
    d.recordType === 'demanda' ||
    d.recordType === 'capacidade' ||
    d.recordType === 'contato_direto'
      ? d.recordType
      : 'contato_direto';

  return {
    id,
    networkId: String(d.networkId ?? ''),
    authorId: String(d.authorId ?? ''),
    authorName: String(d.authorName ?? 'Entidade'),
    entityName: String(d.entityName ?? ''),
    ramo: String(d.ramo ?? 'Geral'),
    setor: String(d.setor ?? 'Operacional'),
    recordType,
    itemOrActivity: String(d.itemOrActivity ?? ''),
    strengtheningGoal:
      typeof d.strengtheningGoal === 'string' && d.strengtheningGoal.trim().length > 0
        ? d.strengtheningGoal
        : undefined,
    durationHours:
      typeof d.durationHours === 'number' && Number.isFinite(d.durationHours)
        ? d.durationHours
        : undefined,
    expiresAt: d.expiresAt ? timestampToIso(d.expiresAt) : undefined,
    isUrgent: Boolean(d.isUrgent),
    contactPhone: typeof d.contactPhone === 'string' ? d.contactPhone : undefined,
    contactChannel: typeof d.contactChannel === 'string' ? d.contactChannel : undefined,
    websiteOrMap: typeof d.websiteOrMap === 'string' ? d.websiteOrMap : undefined,
    regionLabel: typeof d.regionLabel === 'string' ? d.regionLabel : undefined,
    latitude: typeof d.latitude === 'number' && Number.isFinite(d.latitude) ? d.latitude : undefined,
    longitude:
      typeof d.longitude === 'number' && Number.isFinite(d.longitude) ? d.longitude : undefined,
    policyMode: 'apenas_contato',
    visibility: 'rede_setorial',
    status: d.status === 'encerrado' ? 'encerrado' : 'ativo',
    createdAt: timestampToIso(d.createdAt),
    updatedAt: timestampToIso(d.updatedAt),
  };
}

export function subscribeSectorNetworks(
  onData: (networks: SectorNetwork[]) => void,
  onFatalError?: (err: Error) => void
): Unsubscribe {
  const path = 'sector_networks';
  const q = query(
    collection(db, 'sector_networks'),
    where('visibility', '==', 'rede_setorial'),
    where('status', '==', 'ativa'),
    limit(100)
  );

  return onSnapshot(
    q,
    (snapshot) => {
      const items = snapshot.docs.map((docSnap) =>
        mapDocToSectorNetwork(docSnap.id, docSnap.data() as Record<string, unknown>)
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

export function subscribeSectorRecords(
  onData: (records: SectorRecord[]) => void,
  onFatalError?: (err: Error) => void
): Unsubscribe {
  const path = 'sector_records';
  const q = query(
    collection(db, 'sector_records'),
    where('visibility', '==', 'rede_setorial'),
    where('status', '==', 'ativo'),
    limit(120)
  );

  return onSnapshot(
    q,
    (snapshot) => {
      const items = snapshot.docs.map((docSnap) =>
        mapDocToSectorRecord(docSnap.id, docSnap.data() as Record<string, unknown>)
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

export interface CreateSectorNetworkInput {
  ownerId: string;
  ownerName: string;
  name: string;
  ramo: string;
  setor: string;
  description: string;
  regionLabel?: string;
  latitude?: number;
  longitude?: number;
}

export async function createSectorNetwork(input: CreateSectorNetworkInput): Promise<string> {
  const cleanOwnerName = input.ownerName.trim().slice(0, 100);
  const cleanName = input.name.trim().slice(0, 120);
  const cleanRamo = input.ramo.trim().slice(0, 60);
  const cleanSetor = input.setor.trim().slice(0, 60);
  const cleanDesc = input.description.trim().slice(0, 500);
  const cleanRegion = input.regionLabel?.trim().slice(0, 120) ?? '';

  if (cleanName.length < 3) {
    throw new Error('O nome da rede setorial deve ter pelo menos 3 caracteres.');
  }
  if (cleanRamo.length < 2 || cleanSetor.length < 2) {
    throw new Error('Informe o ramo e o setor da rede (mínimo 2 caracteres).');
  }
  if (cleanDesc.length < 5) {
    throw new Error('Descreva objetivamente a finalidade da rede (mínimo 5 caracteres).');
  }

  const policyCheck = validateContactOnlyPolicy([cleanName, cleanDesc, cleanRamo, cleanSetor]);
  if (!policyCheck.valid) {
    throw new Error(
      `Política Apenas Contato: remova linguagem de marketing ("${policyCheck.matchedTerm}"). A rede aceita apenas dados operacionais e contato.`
    );
  }

  const networkId = crypto.randomUUID();
  const path = `sector_networks/${networkId}`;
  const payload: Record<string, unknown> = {
    ownerId: input.ownerId,
    ownerName: cleanOwnerName.length >= 2 ? cleanOwnerName : 'Entidade',
    name: cleanName,
    ramo: cleanRamo,
    setor: cleanSetor,
    description: cleanDesc,
    policyMode: 'apenas_contato',
    visibility: 'rede_setorial',
    status: 'ativa',
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  if (cleanRegion) payload.regionLabel = cleanRegion;
  if (
    typeof input.latitude === 'number' &&
    typeof input.longitude === 'number' &&
    Number.isFinite(input.latitude) &&
    Number.isFinite(input.longitude) &&
    input.latitude >= -90 &&
    input.latitude <= 90 &&
    input.longitude >= -180 &&
    input.longitude <= 180
  ) {
    payload.latitude = input.latitude;
    payload.longitude = input.longitude;
  }

  try {
    await setDoc(doc(db, 'sector_networks', networkId), payload);
    return networkId;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function archiveSectorNetwork(networkId: string): Promise<void> {
  const path = `sector_networks/${networkId}`;
  try {
    await updateDoc(doc(db, 'sector_networks', networkId), {
      status: 'arquivada',
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteSectorNetwork(networkId: string): Promise<void> {
  const path = `sector_networks/${networkId}`;
  try {
    await deleteDoc(doc(db, 'sector_networks', networkId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export interface CreateSectorRecordInput {
  networkId: string;
  authorId: string;
  authorName: string;
  entityName: string;
  ramo: string;
  setor: string;
  recordType: SectorRecordType;
  itemOrActivity: string;
  strengtheningGoal?: string;
  durationHours?: number;
  isUrgent?: boolean;
  contactPhone?: string;
  contactChannel?: string;
  websiteOrMap?: string;
  regionLabel?: string;
  latitude?: number;
  longitude?: number;
}

export async function createSectorRecord(input: CreateSectorRecordInput): Promise<string> {
  const cleanAuthor = input.authorName.trim().slice(0, 100);
  const cleanEntity = input.entityName.trim().slice(0, 140);
  const cleanRamo = input.ramo.trim().slice(0, 60);
  const cleanSetor = input.setor.trim().slice(0, 60);
  const cleanItem = input.itemOrActivity.trim().slice(0, 600);
  const cleanGoal = input.strengtheningGoal?.trim().slice(0, 160) ?? '';
  const cleanPhone = input.contactPhone?.trim().slice(0, 40) ?? '';
  const cleanChannel = input.contactChannel?.trim().slice(0, 120) ?? '';
  const cleanWeb = input.websiteOrMap?.trim().slice(0, 300) ?? '';
  const cleanRegion = input.regionLabel?.trim().slice(0, 120) ?? '';

  if (cleanEntity.length < 2) {
    throw new Error('Informe o nome da empresa ou entidade (mínimo 2 caracteres).');
  }
  if (cleanItem.length < 3) {
    throw new Error('Descreva o produto, serviço ou dado operacional (mínimo 3 caracteres).');
  }
  if (!cleanPhone && !cleanChannel && !cleanWeb) {
    throw new Error('Informe ao menos um canal de contato direto (telefone, e-mail ou link).');
  }
  if (cleanWeb && !cleanWeb.startsWith('https://')) {
    throw new Error('O link opcional deve começar com https://');
  }
  if (
    typeof input.durationHours === 'number' &&
    (input.durationHours < DEMAND_DURATION_MIN_HOURS || input.durationHours > DEMAND_DURATION_MAX_HOURS)
  ) {
    throw new Error('O prazo da demanda na rede deve ficar entre 24h e 120h.');
  }

  const policyCheck = validateContactOnlyPolicy([cleanEntity, cleanItem, cleanGoal, cleanChannel]);
  if (!policyCheck.valid) {
    throw new Error(
      `Política Apenas Contato: termo promocional detectado ("${policyCheck.matchedTerm}"). Remova linguagem de marketing.`
    );
  }

  const recordId = crypto.randomUUID();
  const path = `sector_records/${recordId}`;
  const payload: Record<string, unknown> = {
    networkId: input.networkId,
    authorId: input.authorId,
    authorName: cleanAuthor.length >= 2 ? cleanAuthor : cleanEntity.slice(0, 100),
    entityName: cleanEntity,
    ramo: cleanRamo,
    setor: cleanSetor,
    recordType: input.recordType,
    itemOrActivity: cleanItem,
    isUrgent: Boolean(input.isUrgent),
    policyMode: 'apenas_contato',
    visibility: 'rede_setorial',
    status: 'ativo',
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  if (cleanGoal) payload.strengtheningGoal = cleanGoal;
  if (input.recordType === 'demanda' || typeof input.durationHours === 'number') {
    const safeHours = clampDemandDurationHours(input.durationHours ?? 48);
    payload.durationHours = safeHours;
    payload.expiresAt = Timestamp.fromMillis(Date.now() + safeHours * 3600_000);
  }
  if (cleanPhone) payload.contactPhone = cleanPhone;
  if (cleanChannel) payload.contactChannel = cleanChannel;
  if (cleanWeb) payload.websiteOrMap = cleanWeb;
  if (cleanRegion) payload.regionLabel = cleanRegion;
  if (
    typeof input.latitude === 'number' &&
    typeof input.longitude === 'number' &&
    Number.isFinite(input.latitude) &&
    Number.isFinite(input.longitude) &&
    input.latitude >= -90 &&
    input.latitude <= 90 &&
    input.longitude >= -180 &&
    input.longitude <= 180
  ) {
    payload.latitude = input.latitude;
    payload.longitude = input.longitude;
  }

  try {
    await setDoc(doc(db, 'sector_records', recordId), payload);
    return recordId;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function renewSectorRecordWindow(recordId: string, durationHours: number): Promise<void> {
  if (durationHours < DEMAND_DURATION_MIN_HOURS || durationHours > DEMAND_DURATION_MAX_HOURS) {
    throw new Error('O prazo da demanda na rede deve ficar entre 24h e 120h.');
  }
  const safeHours = clampDemandDurationHours(durationHours);
  const path = `sector_records/${recordId}`;
  try {
    await updateDoc(doc(db, 'sector_records', recordId), {
      durationHours: safeHours,
      expiresAt: Timestamp.fromMillis(Date.now() + safeHours * 3600_000),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function closeSectorRecord(recordId: string): Promise<void> {
  const path = `sector_records/${recordId}`;
  try {
    await updateDoc(doc(db, 'sector_records', recordId), {
      status: 'encerrado',
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteSectorRecord(recordId: string): Promise<void> {
  const path = `sector_records/${recordId}`;
  try {
    await deleteDoc(doc(db, 'sector_records', recordId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function requestSectorDemandSummary(params: {
  networkName: string;
  ramo: string;
  setor: string;
  region?: string;
  records: SectorRecord[];
}): Promise<SectorDemandSummaryResponse> {
  const response = await fetch('/api/sector-demand-summary', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      networkName: params.networkName,
      ramo: params.ramo,
      setor: params.setor,
      region: params.region,
      records: params.records.map((r) => ({
        entityName: r.entityName,
        recordType: r.recordType,
        itemOrActivity: r.itemOrActivity,
        strengtheningGoal: r.strengtheningGoal,
        durationHours: r.durationHours,
        isUrgent: Boolean(r.isUrgent),
        contactPhone: r.contactPhone,
        contactChannel: r.contactChannel,
        regionLabel: r.regionLabel,
      })),
    }),
  });

  const data = (await response.json()) as Partial<SectorDemandSummaryResponse> & {
    error?: string;
  };
  if (!response.ok) {
    throw new Error(data.error || `Erro HTTP ${response.status} ao gerar resumo de demanda.`);
  }
  return {
    summaryText: data.summaryText ?? '',
    stats: data.stats ?? {
      totalRecords: params.records.length,
      demandas: params.records.filter((r) => r.recordType === 'demanda').length,
      capacidades: params.records.filter((r) => r.recordType === 'capacidade').length,
      contatosDiretos: params.records.filter((r) => r.recordType === 'contato_direto').length,
      urgentes: params.records.filter((r) => r.isUrgent).length,
    },
    generatedAt: data.generatedAt ?? new Date().toISOString(),
  };
}
