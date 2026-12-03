import {
  Timestamp,
  collection,
  deleteDoc,
  doc,
  getDoc,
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
import type { ChatMessage, ContactHubEntry, Conversation } from '../types';

function timestampToIso(value: unknown): string {
  if (value instanceof Timestamp) {
    return value.toDate().toISOString();
  }
  if (typeof value === 'string' && value.length > 0) {
    return value;
  }
  return new Date().toISOString();
}

export function subscribeUserContacts(
  uid: string,
  onData: (contacts: ContactHubEntry[]) => void,
  onFatalError?: (err: Error) => void
): Unsubscribe {
  const path = `users/${uid}/contacts`;
  const q = query(collection(db, 'users', uid, 'contacts'), where('ownerId', '==', uid));

  return onSnapshot(
    q,
    (snapshot) => {
      const items: ContactHubEntry[] = snapshot.docs.map((docSnap) => {
        const d = docSnap.data();
        return {
          id: docSnap.id,
          name: String(d.name ?? ''),
          category: String(d.category ?? ''),
          intent:
            d.intent === 'oferta' || d.intent === 'demanda' || d.intent === 'utilidade'
              ? d.intent
              : 'utilidade',
          scale: d.scale === 'maior' ? 'maior' : 'menor',
          phone: typeof d.phone === 'string' ? d.phone : undefined,
          websiteOrMap: typeof d.websiteOrMap === 'string' ? d.websiteOrMap : undefined,
          region: typeof d.region === 'string' ? d.region : undefined,
          notes: typeof d.notes === 'string' ? d.notes : undefined,
          createdAt: timestampToIso(d.createdAt),
        };
      });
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

export async function saveUserContact(uid: string, entry: ContactHubEntry): Promise<void> {
  const path = `users/${uid}/contacts/${entry.id}`;
  const payload: Record<string, unknown> = {
    ownerId: uid,
    name: entry.name.trim().slice(0, 160),
    category: entry.category.trim().slice(0, 60),
    intent: entry.intent,
    scale: entry.scale,
    createdAt: serverTimestamp(),
  };

  if (entry.phone?.trim()) payload.phone = entry.phone.trim().slice(0, 40);
  if (entry.websiteOrMap?.trim()) payload.websiteOrMap = entry.websiteOrMap.trim().slice(0, 500);
  if (entry.region?.trim()) payload.region = entry.region.trim().slice(0, 120);
  if (entry.notes?.trim()) payload.notes = entry.notes.trim().slice(0, 600);

  try {
    await setDoc(doc(db, 'users', uid, 'contacts', entry.id), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function removeUserContact(uid: string, contactId: string): Promise<void> {
  const path = `users/${uid}/contacts/${contactId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'contacts', contactId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export interface RemoteConversationMeta {
  id: string;
  title: string;
  lastInteractionId?: string;
  createdAt: string;
  updatedAt: string;
}

export function subscribeUserConversations(
  uid: string,
  onData: (conversations: RemoteConversationMeta[]) => void,
  onFatalError?: (err: Error) => void
): Unsubscribe {
  const path = `users/${uid}/conversations`;
  const q = query(collection(db, 'users', uid, 'conversations'), where('ownerId', '==', uid));

  return onSnapshot(
    q,
    (snapshot) => {
      const list: RemoteConversationMeta[] = snapshot.docs.map((docSnap) => {
        const d = docSnap.data();
        return {
          id: docSnap.id,
          title: String(d.title ?? 'Nova conversa'),
          lastInteractionId:
            typeof d.lastInteractionId === 'string' ? d.lastInteractionId : undefined,
          createdAt: timestampToIso(d.createdAt),
          updatedAt: timestampToIso(d.updatedAt),
        };
      });
      list.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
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

export function subscribeConversationMessages(
  uid: string,
  conversationId: string,
  onData: (messages: ChatMessage[]) => void,
  onFatalError?: (err: Error) => void
): Unsubscribe {
  const path = `users/${uid}/conversations/${conversationId}/messages`;
  const q = query(
    collection(db, 'users', uid, 'conversations', conversationId, 'messages'),
    where('ownerId', '==', uid)
  );

  return onSnapshot(
    q,
    (snapshot) => {
      const list: ChatMessage[] = snapshot.docs.map((docSnap) => {
        const d = docSnap.data();
        return {
          id: docSnap.id,
          role: d.role === 'assistant' ? 'assistant' : 'user',
          content: String(d.content ?? ''),
          timestamp: timestampToIso(d.createdAt),
        };
      });
      list.sort((a, b) => a.timestamp.localeCompare(b.timestamp));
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

export async function ensureConversationExists(
  uid: string,
  conv: Pick<Conversation, 'id' | 'title' | 'lastInteractionId'>
): Promise<void> {
  const path = `users/${uid}/conversations/${conv.id}`;
  const ref = doc(db, 'users', uid, 'conversations', conv.id);
  try {
    const snap = await getDoc(ref);
    if (!snap.exists()) {
      const payload: Record<string, unknown> = {
        ownerId: uid,
        title: (conv.title || 'Nova conversa').trim().slice(0, 140),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };
      if (conv.lastInteractionId?.trim()) {
        payload.lastInteractionId = conv.lastInteractionId.trim().slice(0, 256);
      }
      await setDoc(ref, payload);
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateConversationRecord(
  uid: string,
  conversationId: string,
  updates: { title?: string; lastInteractionId?: string }
): Promise<void> {
  const path = `users/${uid}/conversations/${conversationId}`;
  const payload: Record<string, unknown> = {
    updatedAt: serverTimestamp(),
  };
  if (typeof updates.title === 'string' && updates.title.trim()) {
    payload.title = updates.title.trim().slice(0, 140);
  }
  if (typeof updates.lastInteractionId === 'string' && updates.lastInteractionId.trim()) {
    payload.lastInteractionId = updates.lastInteractionId.trim().slice(0, 256);
  }

  try {
    await updateDoc(doc(db, 'users', uid, 'conversations', conversationId), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function saveConversationMessage(
  uid: string,
  conversation: Pick<Conversation, 'id' | 'title' | 'lastInteractionId'>,
  message: ChatMessage
): Promise<void> {
  if (message.error && !message.content) return;
  await ensureConversationExists(uid, conversation);

  const path = `users/${uid}/conversations/${conversation.id}/messages/${message.id}`;
  try {
    await setDoc(
      doc(db, 'users', uid, 'conversations', conversation.id, 'messages', message.id),
      {
        ownerId: uid,
        role: message.role,
        content: message.content.slice(0, 30000),
        createdAt: serverTimestamp(),
      }
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function removeConversationRecord(
  uid: string,
  conversationId: string
): Promise<void> {
  const messagesPath = `users/${uid}/conversations/${conversationId}/messages`;
  try {
    const q = query(
      collection(db, 'users', uid, 'conversations', conversationId, 'messages'),
      where('ownerId', '==', uid)
    );
    const snap = await getDocs(q);
    for (const msgDoc of snap.docs) {
      await deleteDoc(msgDoc.ref);
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, messagesPath);
  }

  const convPath = `users/${uid}/conversations/${conversationId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'conversations', conversationId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, convPath);
  }
}
