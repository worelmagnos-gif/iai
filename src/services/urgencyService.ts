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
  UrgentItem,
  UrgentItemKind,
  UrgentPriority,
  UrgentSourceContext,
  UrgentStatus,
} from '../types';

const STORAGE_URGENCY_KEY = 'iai_magnos_urgent_items_v1';

function timestampToIso(value: unknown): string {
  if (value instanceof Timestamp) {
    return value.toDate().toISOString();
  }
  if (typeof value === 'string' && value.length > 0) {
    return value;
  }
  return new Date().toISOString();
}

export function loadLocalUrgentItems(): UrgentItem[] {
  try {
    const raw = localStorage.getItem(STORAGE_URGENCY_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as UrgentItem[];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveLocalUrgentItems(items: UrgentItem[]): void {
  try {
    localStorage.setItem(STORAGE_URGENCY_KEY, JSON.stringify(items));
  } catch {
    // Ignore storage quota errors
  }
}

function mapDocToUrgentItem(id: string, d: Record<string, unknown>): UrgentItem {
  const kind: UrgentItemKind = d.kind === 'produto' ? 'produto' : 'servico';
  const priority: UrgentPriority =
    d.priority === 'critica' || d.priority === 'hoje' || d.priority === '48h'
      ? d.priority
      : 'critica';
  const status: UrgentStatus =
    d.status === 'em_aberto' || d.status === 'em_atendimento' || d.status === 'resolvido'
      ? d.status
      : 'em_aberto';
  const validSources: UrgentSourceContext[] = [
    'manual',
    'mapa_gps',
    'rede_setorial',
    'empresas',
    'chat',
    'rede_regional',
    'orgaos_cultura',
  ];
  const sourceContext =
    typeof d.sourceContext === 'string' &&
    validSources.includes(d.sourceContext as UrgentSourceContext)
      ? (d.sourceContext as UrgentSourceContext)
      : 'manual';

  return {
    id,
    ownerId: String(d.ownerId ?? ''),
    kind,
    title: String(d.title ?? ''),
    priority,
    status,
    ramo: typeof d.ramo === 'string' ? d.ramo : undefined,
    setor: typeof d.setor === 'string' ? d.setor : undefined,
    details: typeof d.details === 'string' ? d.details : undefined,
    contactInfo: typeof d.contactInfo === 'string' ? d.contactInfo : undefined,
    regionLabel: typeof d.regionLabel === 'string' ? d.regionLabel : undefined,
    latitude: typeof d.latitude === 'number' && Number.isFinite(d.latitude) ? d.latitude : undefined,
    longitude:
      typeof d.longitude === 'number' && Number.isFinite(d.longitude) ? d.longitude : undefined,
    sourceContext,
    createdAt: timestampToIso(d.createdAt),
    updatedAt: timestampToIso(d.updatedAt),
  };
}

export function subscribeUrgentItems(
  uid: string,
  onData: (items: UrgentItem[]) => void,
  onFatalError?: (err: Error) => void
): Unsubscribe {
  const path = `users/${uid}/urgent_items`;
  const q = query(
    collection(db, 'users', uid, 'urgent_items'),
    where('ownerId', '==', uid),
    limit(120)
  );

  return onSnapshot(
    q,
    (snapshot) => {
      const items = snapshot.docs.map((docSnap) =>
        mapDocToUrgentItem(docSnap.id, docSnap.data() as Record<string, unknown>)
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

export async function saveUrgentItemRemote(uid: string, item: UrgentItem): Promise<void> {
  const cleanTitle = item.title.trim().slice(0, 140);
  if (cleanTitle.length < 2) {
    throw new Error('Informe o título do serviço ou produto urgente (mínimo 2 caracteres).');
  }

  const path = `users/${uid}/urgent_items/${item.id}`;
  const payload: Record<string, unknown> = {
    ownerId: uid,
    kind: item.kind,
    title: cleanTitle,
    priority: item.priority,
    status: item.status,
    sourceContext: item.sourceContext ?? 'manual',
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  if (item.ramo?.trim()) payload.ramo = item.ramo.trim().slice(0, 60);
  if (item.setor?.trim()) payload.setor = item.setor.trim().slice(0, 60);
  if (item.details?.trim()) payload.details = item.details.trim().slice(0, 800);
  if (item.contactInfo?.trim()) payload.contactInfo = item.contactInfo.trim().slice(0, 140);
  if (item.regionLabel?.trim()) payload.regionLabel = item.regionLabel.trim().slice(0, 120);
  if (
    typeof item.latitude === 'number' &&
    typeof item.longitude === 'number' &&
    Number.isFinite(item.latitude) &&
    Number.isFinite(item.longitude) &&
    item.latitude >= -90 &&
    item.latitude <= 90 &&
    item.longitude >= -180 &&
    item.longitude <= 180
  ) {
    payload.latitude = item.latitude;
    payload.longitude = item.longitude;
  }

  try {
    await setDoc(doc(db, 'users', uid, 'urgent_items', item.id), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateUrgentItemStatusRemote(
  uid: string,
  itemId: string,
  updates: Partial<Pick<UrgentItem, 'status' | 'priority'>>
): Promise<void> {
  const path = `users/${uid}/urgent_items/${itemId}`;
  const payload: Record<string, unknown> = {
    updatedAt: serverTimestamp(),
  };
  if (updates.status) payload.status = updates.status;
  if (updates.priority) payload.priority = updates.priority;

  try {
    await updateDoc(doc(db, 'users', uid, 'urgent_items', itemId), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteUrgentItemRemote(uid: string, itemId: string): Promise<void> {
  const path = `users/${uid}/urgent_items/${itemId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'urgent_items', itemId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}
