import {
  collection,
  deleteDoc,
  doc,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
  type Unsubscribe,
} from 'firebase/firestore';
import { auth, db, handleFirestoreError, OperationType } from '../firebase';
import type {
  AtlasAccessNode,
  CommunicationMessage,
  ContactHubEntry,
  RagAgent,
  RagCitation,
  RagDocumentSource,
  RagKnowledgeDoc,
  RagTargetScope,
  SectorRecord,
} from '../types';
import { parseApiJsonResponse } from '../utils/apiResponse';

const LOCAL_RAG_AGENTS_KEY = 'iai_magnos_rag_agents_v1';
const LOCAL_RAG_DOCS_KEY = 'iai_magnos_rag_docs_v1';

export function getStarterRagAgents(): RagAgent[] {
  const now = '2026-12-01T00:00:00.000Z';
  return [
    {
      id: 'agent-magnos-padrao',
      name: 'Agente RAG Padrão IAI Magnos',
      description:
        'Atende a Conversa Padrão e o Chatbot com orientações operacionais da plataforma, fluxos de atendimento e contatos verificados.',
      roleInstruction:
        'Priorize respostas claras em português do Brasil usando os trechos recuperados da base RAG; cite o título da fonte quando útil e nunca invente dados não presentes.',
      targetScope: 'ambos',
      enabled: true,
      isStarter: true,
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'agent-rede-empresarial',
      name: 'Agente RAG Empresarial & Setorial',
      description:
        'Especialista em demandas B2B (24h a 120h), capacidades produtivas, suprimentos e contatos diretos sem propaganda.',
      roleInstruction:
        'Responda no estilo factual sem marketing, conectando demandas, capacidades e contatos reais da base setorial.',
      targetScope: 'chatbot',
      enabled: true,
      isStarter: true,
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'agent-atlas-cidadao',
      name: 'Agente RAG Atlas, Órgãos & Cultura',
      description:
        'Base de conhecimento regional para rotas no Google Maps, órgãos públicos, acessibilidade e protocolos de saúde/segurança.',
      roleInstruction:
        'Auxilie na localização de órgãos públicos, corredores regionais e acionamento correto (192 SAMU, 193 Bombeiros, 190 PM, 199 Defesa Civil).',
      targetScope: 'ambos',
      enabled: true,
      isStarter: true,
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'agent-base-analitica',
      name: 'Agente RAG Base Analítica de Dados',
      description:
        'Consolida KPIs, matrizes setoriais (demanda × capacidade 24h–120h), séries CSV/JSON e cruzamentos regionais em raciocínio Baixo a Médio.',
      roleInstruction:
        'Opere sobre a Base Analítica de Dados utilizando exclusivamente níveis de raciocínio Baixo (LOW) a Médio (MEDIUM) no modelo Gemini gemini-4-hydrogen. Apresente números exatos, proporções, médias e lacunas entre demandas e capacidades sem inventar valores.',
      targetScope: 'ambos',
      enabled: true,
      isStarter: true,
      createdAt: now,
      updatedAt: now,
    },
  ];
}

export function getStarterRagDocuments(): RagKnowledgeDoc[] {
  const now = '2026-12-01T00:00:00.000Z';
  return [
    {
      id: 'doc-starter-plataforma',
      agentId: 'agent-magnos-padrao',
      title: 'Arquitetura Operacional e API IAI Magnos',
      category: 'Plataforma & API',
      sourceKind: 'manual',
      createdAt: now,
      updatedAt: now,
      content:
        'A plataforma IAI Magnos integra Conversa Padrão com memória contextual, modos estruturados de Chatbot (IAI Atlas Maps, Saúde & Segurança SBAR e Emergência TJE), Mapa GPS regional de até 20 km, Rede Setorial B2B e Comunicar multi-área com WhatsApp.\n\n' +
        'Para integração externa via API REST, os endpoints disponíveis são POST /api/rag/chat (resposta completa de IA com recuperação RAG em conversa padrão ou chatbot), POST /api/rag/query (consulta direta aos blocos indexados), POST /api/rag/index (chunking e embeddings gemini-embedding-2) e POST /api/interaction (conversa completa compatível com Google Maps Grounding e ferramentas web).',
    },
    {
      id: 'doc-starter-setorial',
      agentId: 'agent-rede-empresarial',
      title: 'Diretrizes da Rede Setorial B2B e Demandas 24h–120h',
      category: 'Rede Setorial',
      sourceKind: 'manual',
      createdAt: now,
      updatedAt: now,
      content:
        'Na Rede Setorial da IAI Magnos as empresas publicam exclusivamente dados operacionais: demandas próprias para fortalecimento da área (com janela de permanência entre 24h e 120h renovável ou removível), capacidades disponíveis e contatos diretos por telefone ou WhatsApp.\n\n' +
        'Ramos catalogados incluem Saúde e Suprimentos, Segurança e Defesa, Logística e Transporte, Indústria e Manutenção, Comércio e Abastecimento, Serviços Corporativos e Agronegócio. É proibido conteúdo promocional ou propaganda; a conexão entre empresas ocorre por contato direto.',
    },
    {
      id: 'doc-starter-emergencia',
      agentId: 'agent-atlas-cidadao',
      title: 'Protocolos Cidadãos, IAI Atlas e Acionamento Oficial',
      category: 'Órgãos & Emergência',
      sourceKind: 'manual',
      createdAt: now,
      updatedAt: now,
      content:
        'Canais oficiais de emergência no Brasil integrados aos protocolos SBAR da IAI Magnos: SAMU 192 (urgência médica), Corpo de Bombeiros 193 (incêndios, resgates e salvamentos), Polícia Militar 190 (ocorrências policiais imediatas), Defesa Civil 199 (desastres e alertas climáticos), Disque Saúde 136 e Polícia Civil 197.\n\n' +
        'A aba IAI Atlas organiza pontos de acesso, corredores de rota e polos regionais integrados ao Google Maps, permitindo abrir rotas reais e compartilhar referências com a comunidade na aba Comunicar.',
    },
    {
      id: 'doc-starter-base-analitica',
      agentId: 'agent-base-analitica',
      title: 'Metodologia Analítica e Calibração Baixo–Médio (Gemini)',
      category: 'Base Analítica',
      sourceKind: 'manual',
      createdAt: now,
      updatedAt: now,
      content:
        'A Base Analítica de Dados da IAI Magnos (motor Gemini gemini-4-hydrogen) consolida em tempo real indicadores de Contatos (oferta, demanda, utilidade), Rede Setorial (demandas 24h–120h, capacidades, saldo demanda-capacidade e prazo médio), Urgências abertas, Nós Atlas e Tópicos do Comunicar.\n\n' +
        'Calibração de raciocínio Gemini: o nível Baixo (ThinkingLevel.LOW) atende consultas objetivas de KPIs, totais e contagens com menor latência; o nível Médio (ThinkingLevel.MEDIUM) executa cruzamentos entre ramos, regiões e lacunas operacionais. Endpoints analíticos: GET /api/analytics/summary, POST /api/analytics/summary e POST /api/analytics/query.',
    },
  ];
}

function toIsoString(val: unknown): string {
  if (val instanceof Timestamp) {
    return val.toDate().toISOString();
  }
  if (typeof val === 'string' && val.trim()) {
    return val;
  }
  return new Date().toISOString();
}

export function loadLocalRagAgents(): RagAgent[] {
  const starters = getStarterRagAgents();
  try {
    const raw = localStorage.getItem(LOCAL_RAG_AGENTS_KEY);
    if (!raw) return starters;
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed) || parsed.length === 0) {
      return starters;
    }
    const existing = parsed as RagAgent[];
    const seenIds = new Set(existing.map((a) => a.id));
    return [...existing, ...starters.filter((s) => !seenIds.has(s.id))];
  } catch {
    return starters;
  }
}

export function saveLocalRagAgents(agents: RagAgent[]): void {
  try {
    localStorage.setItem(LOCAL_RAG_AGENTS_KEY, JSON.stringify(agents));
  } catch {
    // Ignore storage error
  }
}

export function loadLocalRagDocuments(): RagKnowledgeDoc[] {
  const starters = getStarterRagDocuments();
  try {
    const raw = localStorage.getItem(LOCAL_RAG_DOCS_KEY);
    if (!raw) return starters;
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed) || parsed.length === 0) {
      return starters;
    }
    const existing = parsed as RagKnowledgeDoc[];
    const seenIds = new Set(existing.map((d) => d.id));
    return [...existing, ...starters.filter((s) => !seenIds.has(s.id))];
  } catch {
    return starters;
  }
}

export function saveLocalRagDocuments(docs: RagKnowledgeDoc[]): void {
  try {
    localStorage.setItem(LOCAL_RAG_DOCS_KEY, JSON.stringify(docs));
  } catch {
    // Ignore storage error
  }
}

export function subscribeUserRagAgents(
  uid: string,
  onData: (agents: RagAgent[]) => void,
  onError?: (error: Error) => void
): Unsubscribe {
  const path = `users/${uid}/rag_agents`;
  const q = query(
    collection(db, path),
    where('ownerId', '==', uid),
    limit(40)
  );
  return onSnapshot(
    q,
    (snapshot) => {
      const list: RagAgent[] = [];
      snapshot.forEach((snap) => {
        const data = snap.data();
        const scope: RagTargetScope =
          data.targetScope === 'padrao' || data.targetScope === 'chatbot'
            ? data.targetScope
            : 'ambos';
        list.push({
          id: snap.id,
          ownerId: typeof data.ownerId === 'string' ? data.ownerId : uid,
          name: typeof data.name === 'string' ? data.name : 'Agente RAG',
          description: typeof data.description === 'string' ? data.description : '',
          roleInstruction: typeof data.roleInstruction === 'string' ? data.roleInstruction : '',
          targetScope: scope,
          enabled: data.enabled !== false,
          isStarter: Boolean(data.isStarter),
          createdAt: toIsoString(data.createdAt),
          updatedAt: toIsoString(data.updatedAt),
        });
      });
      onData(list);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, path);
      } catch (wrapped) {
        if (onError) {
          onError(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
        }
      }
    }
  );
}

export function subscribeUserRagDocuments(
  uid: string,
  onData: (docs: RagKnowledgeDoc[]) => void,
  onError?: (error: Error) => void
): Unsubscribe {
  const path = `users/${uid}/rag_documents`;
  const q = query(
    collection(db, path),
    where('ownerId', '==', uid),
    limit(80)
  );
  return onSnapshot(
    q,
    (snapshot) => {
      const list: RagKnowledgeDoc[] = [];
      snapshot.forEach((snap) => {
        const data = snap.data();
        const sourceKind: RagDocumentSource =
          data.sourceKind === 'arquivo' ||
          data.sourceKind === 'hub_contatos' ||
          data.sourceKind === 'rede_setorial' ||
          data.sourceKind === 'atlas' ||
          data.sourceKind === 'comunicar' ||
          data.sourceKind === 'api'
            ? data.sourceKind
            : 'manual';
        list.push({
          id: snap.id,
          ownerId: typeof data.ownerId === 'string' ? data.ownerId : uid,
          agentId: typeof data.agentId === 'string' ? data.agentId : '',
          title: typeof data.title === 'string' ? data.title : 'Documento',
          category: typeof data.category === 'string' ? data.category : 'Geral',
          content: typeof data.content === 'string' ? data.content : '',
          sourceKind,
          createdAt: toIsoString(data.createdAt),
          updatedAt: toIsoString(data.updatedAt),
        });
      });
      onData(list);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, path);
      } catch (wrapped) {
        if (onError) {
          onError(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
        }
      }
    }
  );
}

export async function saveUserRagAgentToCloud(
  uid: string,
  agent: Omit<RagAgent, 'createdAt' | 'updatedAt' | 'ownerId'> & { isExisting?: boolean }
): Promise<void> {
  const currentUid = auth.currentUser?.uid;
  if (!currentUid || currentUid !== uid) return;

  const path = `users/${uid}/rag_agents`;
  const ref = doc(db, path, agent.id);
  try {
    if (agent.isExisting) {
      await updateDoc(ref, {
        name: agent.name.trim().slice(0, 120),
        description: agent.description.trim().slice(0, 400),
        roleInstruction: agent.roleInstruction.trim().slice(0, 1200),
        targetScope: agent.targetScope,
        enabled: agent.enabled,
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(ref, {
        ownerId: uid,
        name: agent.name.trim().slice(0, 120),
        description: agent.description.trim().slice(0, 400),
        roleInstruction: agent.roleInstruction.trim().slice(0, 1200),
        targetScope: agent.targetScope,
        enabled: agent.enabled,
        isStarter: Boolean(agent.isStarter),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(
      error,
      agent.isExisting ? OperationType.UPDATE : OperationType.CREATE,
      `${path}/${agent.id}`
    );
  }
}

export async function deleteUserRagAgentFromCloud(uid: string, agentId: string): Promise<void> {
  const currentUid = auth.currentUser?.uid;
  if (!currentUid || currentUid !== uid) return;
  const path = `users/${uid}/rag_agents/${agentId}`;
  try {
    await deleteDoc(doc(db, `users/${uid}/rag_agents`, agentId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function saveUserRagDocToCloud(
  uid: string,
  docInput: Omit<RagKnowledgeDoc, 'createdAt' | 'updatedAt' | 'ownerId'> & { isExisting?: boolean }
): Promise<void> {
  const currentUid = auth.currentUser?.uid;
  if (!currentUid || currentUid !== uid) return;

  const path = `users/${uid}/rag_documents`;
  const ref = doc(db, path, docInput.id);
  try {
    if (docInput.isExisting) {
      await updateDoc(ref, {
        agentId: docInput.agentId,
        title: docInput.title.trim().slice(0, 160),
        category: docInput.category.trim().slice(0, 80) || 'Geral',
        content: docInput.content.trim().slice(0, 24000),
        sourceKind: docInput.sourceKind,
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(ref, {
        ownerId: uid,
        agentId: docInput.agentId,
        title: docInput.title.trim().slice(0, 160),
        category: docInput.category.trim().slice(0, 80) || 'Geral',
        content: docInput.content.trim().slice(0, 24000),
        sourceKind: docInput.sourceKind,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(
      error,
      docInput.isExisting ? OperationType.UPDATE : OperationType.CREATE,
      `${path}/${docInput.id}`
    );
  }
}

export async function deleteUserRagDocFromCloud(uid: string, docId: string): Promise<void> {
  const currentUid = auth.currentUser?.uid;
  if (!currentUid || currentUid !== uid) return;
  const path = `users/${uid}/rag_documents/${docId}`;
  try {
    await deleteDoc(doc(db, `users/${uid}/rag_documents`, docId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export function buildLivePlatformRagSnapshot(params: {
  agentId: string;
  contacts: ContactHubEntry[];
  sectorRecords: SectorRecord[];
  atlasNodes: AtlasAccessNode[];
  communicationMessages: CommunicationMessage[];
}): Array<Omit<RagKnowledgeDoc, 'createdAt' | 'updatedAt'>> {
  const docs: Array<Omit<RagKnowledgeDoc, 'createdAt' | 'updatedAt'>> = [];

  if (params.contacts.length > 0) {
    const content = params.contacts
      .slice(0, 40)
      .map(
        (c) =>
          `• ${c.name} [${c.category} · ${c.intent}]${c.region ? ` — Região: ${c.region}` : ''}${
            c.phone ? ` — Fone/WhatsApp: ${c.phone}` : ''
          }${c.notes ? ` — Notas: ${c.notes}` : ''}`
      )
      .join('\n');
    docs.push({
      id: `doc-sync-contacts-${params.agentId.slice(0, 18)}`,
      agentId: params.agentId,
      title: `Hub de Contatos IAI (${params.contacts.length} registros)`,
      category: 'Hub de Contatos',
      sourceKind: 'hub_contatos',
      content: content.slice(0, 23000),
    });
  }

  const activeSector = params.sectorRecords.filter((r) => r.status === 'ativo');
  if (activeSector.length > 0) {
    const content = activeSector
      .slice(0, 40)
      .map(
        (r) =>
          `• [${r.recordType.toUpperCase()}] ${r.entityName} (${r.ramo} / ${r.setor}): ${
            r.itemOrActivity
          }${r.strengtheningGoal ? ` · Fortalecimento: ${r.strengtheningGoal}` : ''}${
            r.durationHours ? ` · Prazo: ${r.durationHours}h` : ''
          }${r.contactPhone ? ` · Fone: ${r.contactPhone}` : ''}${
            r.contactChannel ? ` · Canal: ${r.contactChannel}` : ''
          }`
      )
      .join('\n');
    docs.push({
      id: `doc-sync-sector-${params.agentId.slice(0, 18)}`,
      agentId: params.agentId,
      title: `Rede Setorial Ativa (${activeSector.length} registros)`,
      category: 'Rede Setorial',
      sourceKind: 'rede_setorial',
      content: content.slice(0, 23000),
    });
  }

  const activeAtlas = params.atlasNodes.filter((n) => n.status === 'ativo');
  if (activeAtlas.length > 0) {
    const content = activeAtlas
      .slice(0, 35)
      .map(
        (n) =>
          `• ${n.title} (${n.nodeKind} · ${n.accessCategory})${
            n.regionLabel ? ` — Região: ${n.regionLabel}` : ''
          }: ${n.notes}${n.googleMapsUri ? ` — Maps: ${n.googleMapsUri}` : ''}`
      )
      .join('\n');
    docs.push({
      id: `doc-sync-atlas-${params.agentId.slice(0, 18)}`,
      agentId: params.agentId,
      title: `Rede IAI Atlas & Maps (${activeAtlas.length} nós)`,
      category: 'IAI Atlas',
      sourceKind: 'atlas',
      content: content.slice(0, 23000),
    });
  }

  const activeComms = params.communicationMessages.filter((m) => m.status === 'ativo');
  if (activeComms.length > 0) {
    const content = activeComms
      .slice(0, 35)
      .map(
        (m) =>
          `• [${m.area.toUpperCase()} · ${m.senderRole}] ${m.subject} (por ${m.authorName}): ${
            m.message
          }${m.whatsappPhone ? ` · WhatsApp: ${m.whatsappPhone}` : ''}`
      )
      .join('\n');
    docs.push({
      id: `doc-sync-comms-${params.agentId.slice(0, 18)}`,
      agentId: params.agentId,
      title: `Mensagens Comunicar (${activeComms.length} tópicos)`,
      category: 'Comunicar',
      sourceKind: 'comunicar',
      content: content.slice(0, 23000),
    });
  }

  return docs;
}

export async function syncRagAgentToApiServer(
  agent: RagAgent,
  docs: RagKnowledgeDoc[],
  embedImmediately = false
): Promise<{ usedEmbeddings: boolean; embeddedChunks: number }> {
  const response = await fetch('/api/rag/agents', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      agent,
      documents: docs.filter((d) => d.agentId === agent.id),
      embedImmediately,
    }),
  });
  return parseApiJsonResponse<{ usedEmbeddings: boolean; embeddedChunks: number }>(
    response,
    'Falha ao sincronizar agente RAG com a API.'
  );
}

export async function indexRagDocumentApi(params: {
  agentId?: string;
  docId?: string;
  title: string;
  category: string;
  content: string;
  generateEmbeddings?: boolean;
  saveToAgent?: boolean;
}): Promise<{
  chunkCount: number;
  usedEmbeddings: boolean;
  embeddingModel: string;
  warning?: string;
}> {
  const response = await fetch('/api/rag/index', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(params),
  });
  return parseApiJsonResponse(response, 'Falha ao indexar documento RAG.');
}

export async function queryRagApi(params: {
  query: string;
  scope?: 'padrao' | 'chatbot' | 'ambos';
  agentIds?: string[];
  topK?: number;
  useEmbeddings?: boolean;
  agents?: RagAgent[];
  documents?: RagKnowledgeDoc[];
}): Promise<{
  citations: RagCitation[];
  consultedAgents: RagAgent[];
  totalChunksSearched: number;
  usedEmbeddings: boolean;
  embeddingWarning?: string;
}> {
  const response = await fetch('/api/rag/query', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(params),
  });
  return parseApiJsonResponse(response, 'Falha ao consultar base RAG.');
}

export async function chatRagApi(params: {
  input: string;
  mode: 'padrao' | 'chatbot';
  agentIds?: string[];
  topK?: number;
  useEmbeddings?: boolean;
  agents?: RagAgent[];
  documents?: RagKnowledgeDoc[];
  systemInstruction?: string;
  previousInteractionId?: string;
  thinkingLevel?: 'low' | 'medium';
}): Promise<{
  id?: string;
  mode: 'padrao' | 'chatbot';
  outputText: string;
  citations: RagCitation[];
  consultedAgents: RagAgent[];
  totalChunksSearched: number;
  usedEmbeddings: boolean;
  embeddingWarning?: string;
  usage?: { total_tokens?: number; input_tokens?: number; output_tokens?: number } | null;
}> {
  const response = await fetch('/api/rag/chat', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(params),
  });
  return parseApiJsonResponse(response, 'Falha na comunicação com API RAG.');
}
