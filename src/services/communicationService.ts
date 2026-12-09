import {
  Timestamp,
  collection,
  deleteDoc,
  doc,
  getDocs,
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
  CommunicationArea,
  CommunicationMessage,
  CommunicationReply,
  CommunicationSenderRole,
} from '../types';
import { formatWhatsappDisplay, normalizeWhatsappDigits } from '../utils/whatsapp';

const STORAGE_COMM_MESSAGES_KEY = 'iai_magnos_comm_messages_v1';
const STORAGE_COMM_REPLIES_KEY = 'iai_magnos_comm_replies_v1';
const STORAGE_MY_WHATSAPP_KEY = 'iai_magnos_my_whatsapp_v1';

export interface CommunicationAreaMeta {
  id: CommunicationArea;
  label: string;
  shortLabel: string;
  targetTabLabel: string;
  description: string;
  defaultPlaceholder: string;
}

export const COMMUNICATION_AREAS: CommunicationAreaMeta[] = [
  {
    id: 'empresa',
    label: 'Empresas',
    shortLabel: 'Empresa',
    targetTabLabel: 'Abrir Aba Empresas',
    description: 'Fale com empresas, fornecedores e prestadores ou converse entre clientes sobre serviços.',
    defaultPlaceholder: 'Ex.: Preciso de orçamento, fornecimento rápido ou contato direto com empresa da região...',
  },
  {
    id: 'rede',
    label: 'Rede Regional',
    shortLabel: 'Rede',
    targetTabLabel: 'Abrir Aba Rede',
    description: 'Articule demandas, ofertas e grupos comunitários com retorno em app ou WhatsApp.',
    defaultPlaceholder: 'Ex.: Gostaria de participar desta rede ou combinar retirada/atendimento na área...',
  },
  {
    id: 'mapa',
    label: 'Mapa & IAI Atlas',
    shortLabel: 'Mapa',
    targetTabLabel: 'Abrir Mapa GPS',
    description: 'Comunique pontos de referência, rotas, acessos e locais mapeados no raio de 20 km.',
    defaultPlaceholder: 'Ex.: Alguém confirma horário de funcionamento ou acesso por rota próxima a este ponto?',
  },
  {
    id: 'atividades',
    label: 'Atividades Inclusivas',
    shortLabel: 'Atividades',
    targetTabLabel: 'Abrir Atividades',
    description: 'Troque experiências de acessibilidade, apoio motor, Libras, leitura sonora e foco.',
    defaultPlaceholder: 'Ex.: Buscando grupo ou parceiro(a) para prática guiada e troca de dicas de acessibilidade...',
  },
  {
    id: 'orgaos',
    label: 'Órgãos Públicos',
    shortLabel: 'Órgãos',
    targetTabLabel: 'Abrir Órgãos & Cultura',
    description: 'Tire dúvidas sobre postos públicos, documentos, CRAS, UBS, SINE e atendimento cidadão.',
    defaultPlaceholder: 'Ex.: Qual horário de senha hoje ou experiência recente de atendimento neste órgão público?',
  },
  {
    id: 'cultura',
    label: 'Cultura & Eventos',
    shortLabel: 'Cultura',
    targetTabLabel: 'Abrir Órgãos & Cultura',
    description: 'Combine visitas a museus, bibliotecas, cineclubes, teatro e agenda cultural gratuita.',
    defaultPlaceholder: 'Ex.: Quem vai hoje à exposição ou cineclube aberto na região? Vamos organizar pelo WhatsApp...',
  },
];

export const SENDER_ROLE_LABELS: Record<CommunicationSenderRole, string> = {
  cliente: 'Cliente / Cidadão',
  empresa: 'Empresa / Fornecedor',
  rede: 'Participante da Rede',
  instituicao: 'Órgão / Espaço Cultural',
};

function timestampToIso(value: unknown): string {
  if (value instanceof Timestamp) {
    return value.toDate().toISOString();
  }
  if (typeof value === 'string' && value.length > 0) {
    return value;
  }
  return new Date().toISOString();
}

export function sanitizeWhatsappForStorage(raw?: string | null): {
  cleanPhone?: string;
  error?: string;
} {
  const trimmed = raw?.trim() ?? '';
  if (!trimmed) {
    return {};
  }
  const normalized = normalizeWhatsappDigits(trimmed);
  if (!normalized) {
    return {
      error:
        'Informe um número de WhatsApp válido com DDD (10 ou 11 dígitos, ex.: (62) 99999-0000).',
    };
  }
  const formatted = formatWhatsappDisplay(normalized).slice(0, 30);
  if (!/^\+?[0-9()\s-]{10,25}$/.test(formatted)) {
    const fallbackDigits = `+${normalized}`.slice(0, 25);
    if (!/^\+?[0-9()\s-]{10,25}$/.test(fallbackDigits)) {
      return {
        error: 'Formato de WhatsApp inválido. Use apenas DDD + número (ex.: (11) 98888-7777).',
      };
    }
    return { cleanPhone: fallbackDigits };
  }
  return { cleanPhone: formatted };
}

export function loadMySavedWhatsapp(): string {
  try {
    return localStorage.getItem(STORAGE_MY_WHATSAPP_KEY) ?? '';
  } catch {
    return '';
  }
}

export function saveMySavedWhatsapp(phone: string): void {
  try {
    const trimmed = phone.trim();
    if (!trimmed) {
      localStorage.removeItem(STORAGE_MY_WHATSAPP_KEY);
    } else {
      localStorage.setItem(STORAGE_MY_WHATSAPP_KEY, trimmed);
    }
  } catch {
    // Ignore storage error
  }
}

export function loadLocalCommunicationMessages(): CommunicationMessage[] {
  try {
    const raw = localStorage.getItem(STORAGE_COMM_MESSAGES_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as CommunicationMessage[];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveLocalCommunicationMessages(items: CommunicationMessage[]): void {
  try {
    localStorage.setItem(STORAGE_COMM_MESSAGES_KEY, JSON.stringify(items));
  } catch {
    // Ignore storage quota errors
  }
}

export function loadLocalCommunicationReplies(): Record<string, CommunicationReply[]> {
  try {
    const raw = localStorage.getItem(STORAGE_COMM_REPLIES_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as Record<string, CommunicationReply[]>;
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

export function saveLocalCommunicationReplies(
  repliesByMessage: Record<string, CommunicationReply[]>
): void {
  try {
    localStorage.setItem(STORAGE_COMM_REPLIES_KEY, JSON.stringify(repliesByMessage));
  } catch {
    // Ignore storage quota errors
  }
}

function mapDocToCommunicationMessage(
  id: string,
  d: Record<string, unknown>
): CommunicationMessage {
  const rawArea = d.area;
  const area: CommunicationArea =
    rawArea === 'empresa' ||
    rawArea === 'rede' ||
    rawArea === 'mapa' ||
    rawArea === 'atividades' ||
    rawArea === 'orgaos' ||
    rawArea === 'cultura'
      ? rawArea
      : 'empresa';

  const rawRole = d.senderRole;
  const senderRole: CommunicationSenderRole =
    rawRole === 'cliente' ||
    rawRole === 'empresa' ||
    rawRole === 'rede' ||
    rawRole === 'instituicao'
      ? rawRole
      : 'cliente';

  return {
    id,
    authorId: String(d.authorId ?? ''),
    authorName: String(d.authorName ?? 'Participante IAI'),
    senderRole,
    area,
    subject: String(d.subject ?? ''),
    message: String(d.message ?? ''),
    whatsappPhone: typeof d.whatsappPhone === 'string' ? d.whatsappPhone : undefined,
    allowPeerWhatsapp: Boolean(d.allowPeerWhatsapp),
    regionLabel: typeof d.regionLabel === 'string' ? d.regionLabel : undefined,
    referenceTab: typeof d.referenceTab === 'string' ? d.referenceTab : undefined,
    visibility: 'comunidade_iai',
    status: d.status === 'encerrado' ? 'encerrado' : 'ativo',
    createdAt: timestampToIso(d.createdAt),
    updatedAt: timestampToIso(d.updatedAt),
  };
}

export function subscribeCommunicationMessages(
  onData: (items: CommunicationMessage[]) => void,
  onFatalError?: (err: Error) => void
): Unsubscribe {
  const path = 'communication_messages';
  const q = query(
    collection(db, 'communication_messages'),
    where('visibility', '==', 'comunidade_iai'),
    where('status', '==', 'ativo'),
    limit(80)
  );

  return onSnapshot(
    q,
    (snapshot) => {
      const items = snapshot.docs.map((docSnap) =>
        mapDocToCommunicationMessage(docSnap.id, docSnap.data() as Record<string, unknown>)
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

export function subscribeCommunicationReplies(
  messageId: string,
  onData: (replies: CommunicationReply[]) => void,
  onFatalError?: (err: Error) => void
): Unsubscribe {
  const path = `communication_messages/${messageId}/replies`;
  const q = query(
    collection(db, 'communication_messages', messageId, 'replies'),
    where('visibility', '==', 'comunidade_iai'),
    where('messageId', '==', messageId),
    limit(50)
  );

  return onSnapshot(
    q,
    (snapshot) => {
      const items: CommunicationReply[] = snapshot.docs.map((docSnap) => {
        const d = docSnap.data();
        const rawRole = d.senderRole;
        const senderRole: CommunicationSenderRole =
          rawRole === 'cliente' ||
          rawRole === 'empresa' ||
          rawRole === 'rede' ||
          rawRole === 'instituicao'
            ? rawRole
            : 'cliente';
        return {
          id: docSnap.id,
          messageId: String(d.messageId ?? messageId),
          authorId: String(d.authorId ?? ''),
          authorName: String(d.authorName ?? 'Participante IAI'),
          senderRole,
          replyText: String(d.replyText ?? ''),
          whatsappPhone: typeof d.whatsappPhone === 'string' ? d.whatsappPhone : undefined,
          visibility: 'comunidade_iai',
          createdAt: timestampToIso(d.createdAt),
        };
      });
      items.sort((a, b) => a.createdAt.localeCompare(b.createdAt));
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

export interface PublishCommunicationMessageInput {
  authorId: string;
  authorName: string;
  senderRole: CommunicationSenderRole;
  area: CommunicationArea;
  subject: string;
  message: string;
  whatsappPhone?: string;
  allowPeerWhatsapp: boolean;
  regionLabel?: string;
  referenceTab?: string;
}

export async function publishCommunicationMessageRemote(
  input: PublishCommunicationMessageInput
): Promise<string> {
  const cleanAuthor =
    input.authorName.trim().length >= 2
      ? input.authorName.trim().slice(0, 100)
      : 'Participante IAI';
  const cleanSubject = input.subject.trim().slice(0, 140);
  const cleanMessage = input.message.trim().slice(0, 1000);
  const cleanRegion = input.regionLabel?.trim().slice(0, 120) ?? '';
  const cleanRefTab = input.referenceTab?.trim().slice(0, 40) ?? '';
  const { cleanPhone, error: phoneErr } = sanitizeWhatsappForStorage(input.whatsappPhone);

  if (cleanSubject.length < 2) {
    throw new Error('Informe um assunto ou destinatário com pelo menos 2 caracteres.');
  }
  if (cleanMessage.length < 3) {
    throw new Error('Escreva sua mensagem (mínimo 3 caracteres).');
  }
  if (phoneErr) {
    throw new Error(phoneErr);
  }
  if (input.allowPeerWhatsapp && !cleanPhone) {
    throw new Error(
      'Para liberar contato direto pelo WhatsApp, preencha seu número com DDD ou desmarque a opção.'
    );
  }

  const messageId = crypto.randomUUID();
  const path = `communication_messages/${messageId}`;
  const payload: Record<string, unknown> = {
    authorId: input.authorId,
    authorName: cleanAuthor,
    senderRole: input.senderRole,
    area: input.area,
    subject: cleanSubject,
    message: cleanMessage,
    allowPeerWhatsapp: Boolean(input.allowPeerWhatsapp && cleanPhone),
    visibility: 'comunidade_iai',
    status: 'ativo',
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  if (cleanPhone) payload.whatsappPhone = cleanPhone;
  if (cleanRegion) payload.regionLabel = cleanRegion;
  if (cleanRefTab) payload.referenceTab = cleanRefTab;

  try {
    await setDoc(doc(db, 'communication_messages', messageId), payload);
    return messageId;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function closeCommunicationMessageRemote(messageId: string): Promise<void> {
  const path = `communication_messages/${messageId}`;
  try {
    await updateDoc(doc(db, 'communication_messages', messageId), {
      status: 'encerrado',
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteCommunicationMessageRemote(messageId: string): Promise<void> {
  const repliesPath = `communication_messages/${messageId}/replies`;
  try {
    const snap = await getDocs(
      query(
        collection(db, 'communication_messages', messageId, 'replies'),
        where('visibility', '==', 'comunidade_iai'),
        where('messageId', '==', messageId)
      )
    );
    for (const rDoc of snap.docs) {
      try {
        await deleteDoc(rDoc.ref);
      } catch {
        // Non-owner replies remain skipped if restricted
      }
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, repliesPath);
  }

  const path = `communication_messages/${messageId}`;
  try {
    await deleteDoc(doc(db, 'communication_messages', messageId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function publishCommunicationReplyRemote(params: {
  messageId: string;
  authorId: string;
  authorName: string;
  senderRole: CommunicationSenderRole;
  replyText: string;
  whatsappPhone?: string;
}): Promise<void> {
  const cleanAuthor =
    params.authorName.trim().length >= 2
      ? params.authorName.trim().slice(0, 100)
      : 'Participante IAI';
  const cleanReply = params.replyText.trim().slice(0, 600);
  const { cleanPhone, error: phoneErr } = sanitizeWhatsappForStorage(params.whatsappPhone);

  if (!cleanReply) {
    throw new Error('Digite uma resposta antes de enviar.');
  }
  if (phoneErr) {
    throw new Error(phoneErr);
  }

  const replyId = crypto.randomUUID();
  const path = `communication_messages/${params.messageId}/replies/${replyId}`;
  const payload: Record<string, unknown> = {
    messageId: params.messageId,
    authorId: params.authorId,
    authorName: cleanAuthor,
    senderRole: params.senderRole,
    replyText: cleanReply,
    visibility: 'comunidade_iai',
    createdAt: serverTimestamp(),
  };
  if (cleanPhone) {
    payload.whatsappPhone = cleanPhone;
  }

  try {
    await setDoc(
      doc(db, 'communication_messages', params.messageId, 'replies', replyId),
      payload
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function deleteCommunicationReplyRemote(
  messageId: string,
  replyId: string
): Promise<void> {
  const path = `communication_messages/${messageId}/replies/${replyId}`;
  try {
    await deleteDoc(doc(db, 'communication_messages', messageId, 'replies', replyId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}
