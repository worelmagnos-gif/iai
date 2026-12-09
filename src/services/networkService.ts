import {
  Timestamp,
  collection,
  deleteDoc,
  doc,
  getDocs,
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
  type NetworkPost,
  type NetworkPostKind,
  type NetworkReply,
  type NetworkSenderType,
} from '../types';
import { clampDemandDurationHours } from './sectorNetworkService';

function timestampToIso(value: unknown): string {
  if (value instanceof Timestamp) {
    return value.toDate().toISOString();
  }
  if (typeof value === 'string' && value.length > 0) {
    return value;
  }
  return new Date().toISOString();
}

export function calculateDistanceKm(
  lat1: number,
  lng1: number,
  lat2: number,
  lng2: number
): number {
  const R = 6371;
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLng = ((lng2 - lng1) * Math.PI) / 180;
  const sinDLat = Math.sin(dLat / 2);
  const sinDLng = Math.sin(dLng / 2);
  const a =
    sinDLat * sinDLat +
    Math.cos((lat1 * Math.PI) / 180) *
      Math.cos((lat2 * Math.PI) / 180) *
      sinDLng *
      sinDLng;
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

function mapDocToNetworkPost(id: string, d: Record<string, unknown>): NetworkPost {
  const senderType: NetworkSenderType =
    d.senderType === 'grupo_empresarial' ? 'grupo_empresarial' : 'pessoa_proxima';
  const postKind: NetworkPostKind =
    d.postKind === 'oferta' ||
    d.postKind === 'demanda' ||
    d.postKind === 'grupo' ||
    d.postKind === 'utilidade'
      ? d.postKind
      : 'oferta';

  return {
    id,
    authorId: String(d.authorId ?? ''),
    authorName: String(d.authorName ?? 'Participante'),
    senderType,
    groupName: typeof d.groupName === 'string' ? d.groupName : undefined,
    postKind,
    category: String(d.category ?? 'Serviços Gerais'),
    title: String(d.title ?? ''),
    description: String(d.description ?? ''),
    regionLabel: typeof d.regionLabel === 'string' ? d.regionLabel : undefined,
    latitude: typeof d.latitude === 'number' && Number.isFinite(d.latitude) ? d.latitude : undefined,
    longitude:
      typeof d.longitude === 'number' && Number.isFinite(d.longitude) ? d.longitude : undefined,
    radiusKm:
      typeof d.radiusKm === 'number' && Number.isFinite(d.radiusKm) ? d.radiusKm : 20,
    contactChannel: typeof d.contactChannel === 'string' ? d.contactChannel : undefined,
    externalLink: typeof d.externalLink === 'string' ? d.externalLink : undefined,
    durationHours:
      typeof d.durationHours === 'number' && Number.isFinite(d.durationHours)
        ? d.durationHours
        : undefined,
    expiresAt: d.expiresAt ? timestampToIso(d.expiresAt) : undefined,
    visibility: 'rede_regional',
    status: d.status === 'encerrado' ? 'encerrado' : 'ativo',
    createdAt: timestampToIso(d.createdAt),
    updatedAt: timestampToIso(d.updatedAt),
  };
}

export function subscribeRegionalNetworkPosts(
  onData: (posts: NetworkPost[]) => void,
  onFatalError?: (err: Error) => void
): Unsubscribe {
  const path = 'network_posts';
  const q = query(
    collection(db, 'network_posts'),
    where('visibility', '==', 'rede_regional'),
    where('status', '==', 'ativo')
  );

  return onSnapshot(
    q,
    (snapshot) => {
      const items = snapshot.docs.map((docSnap) =>
        mapDocToNetworkPost(docSnap.id, docSnap.data() as Record<string, unknown>)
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

export function subscribeMyNetworkPosts(
  uid: string,
  onData: (posts: NetworkPost[]) => void,
  onFatalError?: (err: Error) => void
): Unsubscribe {
  const path = `network_posts (author=${uid})`;
  const q = query(collection(db, 'network_posts'), where('authorId', '==', uid));

  return onSnapshot(
    q,
    (snapshot) => {
      const items = snapshot.docs.map((docSnap) =>
        mapDocToNetworkPost(docSnap.id, docSnap.data() as Record<string, unknown>)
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

export interface PublishNetworkPostInput {
  authorId: string;
  authorName: string;
  senderType: NetworkSenderType;
  groupName?: string;
  postKind: NetworkPostKind;
  category: string;
  title: string;
  description: string;
  regionLabel?: string;
  latitude?: number;
  longitude?: number;
  radiusKm?: number;
  contactChannel?: string;
  externalLink?: string;
  durationHours?: number;
}

export async function publishNetworkPost(input: PublishNetworkPostInput): Promise<string> {
  const cleanAuthorName = input.authorName.trim().slice(0, 100);
  const cleanCategory = input.category.trim().slice(0, 60) || 'Serviços Gerais';
  const cleanTitle = input.title.trim().slice(0, 120);
  const cleanDescription = input.description.trim().slice(0, 800);
  const cleanGroupName = input.groupName?.trim().slice(0, 100) ?? '';
  const cleanRegion = input.regionLabel?.trim().slice(0, 120) ?? '';
  const cleanContact = input.contactChannel?.trim().slice(0, 80) ?? '';
  const cleanLink = input.externalLink?.trim().slice(0, 300) ?? '';

  if (cleanAuthorName.length < 2) {
    throw new Error('Informe o nome público do emissor ou grupo (mínimo 2 caracteres).');
  }
  if (cleanTitle.length < 3) {
    throw new Error('O título do lançamento deve ter pelo menos 3 caracteres.');
  }
  if (cleanDescription.length < 5) {
    throw new Error('A descrição deve ter pelo menos 5 caracteres.');
  }
  if (cleanLink && !cleanLink.startsWith('https://')) {
    throw new Error('O link externo opcional deve começar com https://');
  }
  if (
    typeof input.durationHours === 'number' &&
    (input.durationHours < DEMAND_DURATION_MIN_HOURS || input.durationHours > DEMAND_DURATION_MAX_HOURS)
  ) {
    throw new Error('O prazo da demanda na rede deve ficar entre 24h e 120h.');
  }

  const clampedRadius = Math.min(50, Math.max(1, Math.round(input.radiusKm ?? 20)));
  const postId = crypto.randomUUID();
  const path = `network_posts/${postId}`;

  const payload: Record<string, unknown> = {
    authorId: input.authorId,
    authorName: cleanAuthorName,
    senderType: input.senderType,
    postKind: input.postKind,
    category: cleanCategory,
    title: cleanTitle,
    description: cleanDescription,
    radiusKm: clampedRadius,
    visibility: 'rede_regional',
    status: 'ativo',
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  if (cleanGroupName) payload.groupName = cleanGroupName;
  if (cleanRegion) payload.regionLabel = cleanRegion;
  if (cleanContact) payload.contactChannel = cleanContact;
  if (cleanLink) payload.externalLink = cleanLink;
  if (input.postKind === 'demanda' || typeof input.durationHours === 'number') {
    const safeHours = clampDemandDurationHours(input.durationHours ?? 48);
    payload.durationHours = safeHours;
    payload.expiresAt = Timestamp.fromMillis(Date.now() + safeHours * 3600_000);
  }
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
    await setDoc(doc(db, 'network_posts', postId), payload);
    return postId;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function renewNetworkPostWindow(postId: string, durationHours: number): Promise<void> {
  if (durationHours < DEMAND_DURATION_MIN_HOURS || durationHours > DEMAND_DURATION_MAX_HOURS) {
    throw new Error('O prazo da demanda na rede deve ficar entre 24h e 120h.');
  }
  const safeHours = clampDemandDurationHours(durationHours);
  const path = `network_posts/${postId}`;
  try {
    await updateDoc(doc(db, 'network_posts', postId), {
      durationHours: safeHours,
      expiresAt: Timestamp.fromMillis(Date.now() + safeHours * 3600_000),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function closeNetworkPost(postId: string): Promise<void> {
  const path = `network_posts/${postId}`;
  try {
    await updateDoc(doc(db, 'network_posts', postId), {
      status: 'encerrado',
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteNetworkPost(postId: string): Promise<void> {
  const repliesPath = `network_posts/${postId}/replies`;
  try {
    const snap = await getDocs(
      query(
        collection(db, 'network_posts', postId, 'replies'),
        where('visibility', '==', 'rede_regional'),
        where('postId', '==', postId)
      )
    );
    for (const rDoc of snap.docs) {
      if (rDoc.data().authorId) {
        // Delete own replies when accessible; ignore replies authored by others if locked
        try {
          await deleteDoc(rDoc.ref);
        } catch {
          // Non-owner reply remains isolated or ignored
        }
      }
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, repliesPath);
  }

  const path = `network_posts/${postId}`;
  try {
    await deleteDoc(doc(db, 'network_posts', postId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export function subscribePostReplies(
  postId: string,
  onData: (replies: NetworkReply[]) => void,
  onFatalError?: (err: Error) => void
): Unsubscribe {
  const path = `network_posts/${postId}/replies`;
  const q = query(
    collection(db, 'network_posts', postId, 'replies'),
    where('visibility', '==', 'rede_regional'),
    where('postId', '==', postId)
  );

  return onSnapshot(
    q,
    (snapshot) => {
      const list: NetworkReply[] = snapshot.docs.map((docSnap) => {
        const d = docSnap.data();
        return {
          id: docSnap.id,
          postId: String(d.postId ?? postId),
          authorId: String(d.authorId ?? ''),
          authorName: String(d.authorName ?? 'Participante'),
          senderType:
            d.senderType === 'grupo_empresarial' ? 'grupo_empresarial' : 'pessoa_proxima',
          message: String(d.message ?? ''),
          contactHint: typeof d.contactHint === 'string' ? d.contactHint : undefined,
          visibility: 'rede_regional',
          createdAt: timestampToIso(d.createdAt),
        };
      });
      list.sort((a, b) => a.createdAt.localeCompare(b.createdAt));
      onData(list);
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

export async function publishPostReply(params: {
  postId: string;
  authorId: string;
  authorName: string;
  senderType: NetworkSenderType;
  message: string;
  contactHint?: string;
}): Promise<void> {
  const cleanAuthor = params.authorName.trim().slice(0, 100);
  const cleanMsg = params.message.trim().slice(0, 500);
  const cleanHint = params.contactHint?.trim().slice(0, 80) ?? '';

  if (cleanAuthor.length < 2) {
    throw new Error('Informe seu nome público para responder.');
  }
  if (!cleanMsg) {
    throw new Error('Digite uma mensagem antes de enviar.');
  }

  const replyId = crypto.randomUUID();
  const path = `network_posts/${params.postId}/replies/${replyId}`;
  const payload: Record<string, unknown> = {
    postId: params.postId,
    authorId: params.authorId,
    authorName: cleanAuthor,
    senderType: params.senderType,
    message: cleanMsg,
    visibility: 'rede_regional',
    createdAt: serverTimestamp(),
  };
  if (cleanHint) {
    payload.contactHint = cleanHint;
  }

  try {
    await setDoc(doc(db, 'network_posts', params.postId, 'replies', replyId), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function deletePostReply(postId: string, replyId: string): Promise<void> {
  const path = `network_posts/${postId}/replies/${replyId}`;
  try {
    await deleteDoc(doc(db, 'network_posts', postId, 'replies', replyId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}
