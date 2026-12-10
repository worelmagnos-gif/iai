import crypto from 'crypto';
import type { GoogleGenAI } from '@google/genai';

export type RagTargetScope = 'ambos' | 'padrao' | 'chatbot';

export interface ServerRagAgent {
  id: string;
  name: string;
  description: string;
  roleInstruction: string;
  targetScope: RagTargetScope;
  enabled: boolean;
  isStarter?: boolean;
  updatedAt: string;
}

export interface ServerRagDocument {
  id: string;
  agentId: string;
  title: string;
  category: string;
  content: string;
  sourceKind?: string;
  updatedAt: string;
}

export interface RagChunkRecord {
  chunkId: string;
  docId: string;
  agentId: string;
  agentName: string;
  docTitle: string;
  category: string;
  chunkIndex: number;
  text: string;
  normalizedTokens: string[];
  embedding?: number[];
}

export interface RagCitationResult {
  chunkId: string;
  docId: string;
  agentId: string;
  agentName: string;
  docTitle: string;
  category: string;
  score: number;
  lexicalScore: number;
  semanticScore: number | null;
  excerpt: string;
}

export interface RagRetrieveOptions {
  query: string;
  scope?: 'padrao' | 'chatbot' | 'ambos';
  agentIds?: string[];
  topK?: number;
  useEmbeddings?: boolean;
  customAgents?: ServerRagAgent[];
  customDocuments?: ServerRagDocument[];
  ai?: GoogleGenAI;
  withRetry?: <T>(fn: () => Promise<T>, maxRetries?: number) => Promise<T>;
}

const EMBEDDING_MODEL = 'gemini-embedding-2';
const MAX_EMBEDDING_CACHE_ENTRIES = 600;
const EMBEDDING_TTL_MS = 60 * 60 * 1000;

const PT_STOPWORDS = new Set([
  'a',
  'ao',
  'aos',
  'as',
  'com',
  'como',
  'da',
  'das',
  'de',
  'do',
  'dos',
  'e',
  'em',
  'entre',
  'era',
  'essa',
  'esse',
  'esta',
  'este',
  'eu',
  'foi',
  'ha',
  'isso',
  'isto',
  'ja',
  'la',
  'lhe',
  'mais',
  'mas',
  'me',
  'meu',
  'minha',
  'na',
  'nao',
  'nas',
  'nem',
  'no',
  'nos',
  'nossa',
  'nosso',
  'num',
  'numa',
  'o',
  'os',
  'ou',
  'para',
  'pela',
  'pelas',
  'pelo',
  'pelos',
  'por',
  'qual',
  'quando',
  'que',
  'quem',
  'se',
  'sem',
  'ser',
  'seu',
  'sua',
  'sao',
  'so',
  'sobre',
  'tambem',
  'te',
  'tem',
  'ter',
  'um',
  'uma',
  'uns',
  'umas',
  'voce',
  'voces',
]);

const embeddingVectorCache = new Map<string, { vector: number[]; expiresAt: number }>();
const serverAgentsRegistry = new Map<string, ServerRagAgent>();
const serverDocumentsRegistry = new Map<string, ServerRagDocument>();

function hashText(text: string): string {
  return crypto.createHash('sha256').update(text).digest('hex');
}

function getCachedEmbedding(text: string): number[] | undefined {
  const key = hashText(text);
  const entry = embeddingVectorCache.get(key);
  if (!entry) return undefined;
  if (Date.now() > entry.expiresAt) {
    embeddingVectorCache.delete(key);
    return undefined;
  }
  return entry.vector;
}

function setCachedEmbedding(text: string, vector: number[]): void {
  if (vector.length === 0) return;
  if (embeddingVectorCache.size >= MAX_EMBEDDING_CACHE_ENTRIES) {
    const oldest = embeddingVectorCache.keys().next().value;
    if (oldest !== undefined) {
      embeddingVectorCache.delete(oldest);
    }
  }
  embeddingVectorCache.set(hashText(text), {
    vector,
    expiresAt: Date.now() + EMBEDDING_TTL_MS,
  });
}

export function normalizePortugueseTokens(raw: string): string[] {
  const folded = raw
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ');
  return folded
    .split(/\s+/)
    .map((token) => token.trim())
    .filter((token) => token.length >= 2 && !PT_STOPWORDS.has(token));
}

export function chunkDocumentText(
  content: string,
  maxChars = 680,
  overlapChars = 110
): string[] {
  const cleaned = content.replace(/\r\n/g, '\n').trim();
  if (!cleaned) return [];
  if (cleaned.length <= maxChars) return [cleaned];

  const paragraphs = cleaned
    .split(/\n{2,}/)
    .map((p) => p.trim())
    .filter(Boolean);

  const chunks: string[] = [];
  let buffer = '';

  const pushChunk = (value: string) => {
    const trimmed = value.trim();
    if (trimmed) {
      chunks.push(trimmed);
    }
  };

  for (const para of paragraphs) {
    if (para.length > maxChars) {
      if (buffer) {
        pushChunk(buffer);
        buffer = '';
      }
      let cursor = 0;
      while (cursor < para.length) {
        let end = Math.min(para.length, cursor + maxChars);
        if (end < para.length) {
          const lastSpace = para.lastIndexOf(' ', end);
          if (lastSpace > cursor + Math.floor(maxChars * 0.55)) {
            end = lastSpace;
          }
        }
        pushChunk(para.slice(cursor, end));
        if (end >= para.length) break;
        cursor = Math.max(cursor + 1, end - overlapChars);
      }
      continue;
    }

    const candidate = buffer ? `${buffer}\n\n${para}` : para;
    if (candidate.length <= maxChars) {
      buffer = candidate;
    } else {
      pushChunk(buffer);
      const tail = overlapChars > 0 ? buffer.slice(-overlapChars).trim() : '';
      buffer = tail && tail.length + para.length + 2 <= maxChars ? `${tail}\n\n${para}` : para;
    }
  }

  if (buffer) {
    pushChunk(buffer);
  }

  return chunks.slice(0, 32);
}

export function cosineSimilarity(a: number[], b: number[]): number {
  const len = Math.min(a.length, b.length);
  if (len === 0) return 0;
  let dot = 0;
  let normA = 0;
  let normB = 0;
  for (let i = 0; i < len; i++) {
    const va = a[i];
    const vb = b[i];
    dot += va * vb;
    normA += va * va;
    normB += vb * vb;
  }
  const denom = Math.sqrt(normA) * Math.sqrt(normB);
  if (!denom) return 0;
  return Math.max(0, Math.min(1, dot / denom));
}

function computeLexicalScore(
  queryTokens: string[],
  normalizedQueryText: string,
  chunkTokens: string[],
  titleTokens: string[],
  rawChunkText: string
): number {
  if (queryTokens.length === 0 || chunkTokens.length === 0) {
    return 0;
  }

  const chunkFreq = new Map<string, number>();
  for (const token of chunkTokens) {
    chunkFreq.set(token, (chunkFreq.get(token) ?? 0) + 1);
  }
  const titleSet = new Set(titleTokens);

  let matchedWeight = 0;
  let matchedDistinct = 0;
  for (const qToken of queryTokens) {
    const freq = chunkFreq.get(qToken) ?? 0;
    const inTitle = titleSet.has(qToken);
    if (freq > 0 || inTitle) {
      matchedDistinct += 1;
      const tfSaturation = freq > 0 ? Math.min(1.6, 1 + Math.log1p(freq) * 0.45) : 0;
      const titleBoost = inTitle ? 0.55 : 0;
      matchedWeight += tfSaturation + titleBoost;
    } else {
      // Partial prefix match for Portuguese inflections (min 4 chars)
      if (qToken.length >= 4) {
        const prefix = qToken.slice(0, 4);
        const partial = chunkTokens.some((ct) => ct.startsWith(prefix));
        if (partial) {
          matchedWeight += 0.45;
          matchedDistinct += 0.4;
        }
      }
    }
  }

  const coverage = Math.min(1, matchedDistinct / queryTokens.length);
  const density = Math.min(1, matchedWeight / (queryTokens.length * 1.45));

  let phraseBoost = 0;
  if (normalizedQueryText.length >= 6) {
    const chunkFolded = rawChunkText
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase();
    if (chunkFolded.includes(normalizedQueryText)) {
      phraseBoost = 0.25;
    }
  }

  return Math.max(0, Math.min(1, coverage * 0.55 + density * 0.35 + phraseBoost));
}

export async function embedTextsBatch(
  ai: GoogleGenAI,
  texts: string[],
  withRetry: <T>(fn: () => Promise<T>, maxRetries?: number) => Promise<T>
): Promise<{ vectors: Array<number[] | undefined>; usedModel: boolean; warning?: string }> {
  const cleanTexts = texts.map((t) => t.trim().slice(0, 2000));
  const result: Array<number[] | undefined> = cleanTexts.map((t) =>
    t ? getCachedEmbedding(t) : undefined
  );

  const missingIndices: number[] = [];
  const missingTexts: string[] = [];
  for (let i = 0; i < cleanTexts.length; i++) {
    if (cleanTexts[i] && !result[i]) {
      missingIndices.push(i);
      missingTexts.push(cleanTexts[i]);
    }
  }

  if (missingTexts.length === 0) {
    return { vectors: result, usedModel: true };
  }

  try {
    const batchSize = 24;
    for (let offset = 0; offset < missingTexts.length; offset += batchSize) {
      const sliceTexts = missingTexts.slice(offset, offset + batchSize);
      const sliceIndices = missingIndices.slice(offset, offset + batchSize);

      const response = await withRetry(
        () =>
          ai.models.embedContent({
            model: EMBEDDING_MODEL,
            contents: sliceTexts,
          }),
        1
      );

      const embeddingsList = Array.isArray((response as { embeddings?: unknown }).embeddings)
        ? ((response as { embeddings: Array<{ values?: number[] }> }).embeddings)
        : [];

      for (let j = 0; j < sliceIndices.length; j++) {
        const vec = embeddingsList[j]?.values;
        if (Array.isArray(vec) && vec.length > 0) {
          const origIdx = sliceIndices[j];
          result[origIdx] = vec;
          setCachedEmbedding(cleanTexts[origIdx], vec);
        }
      }
    }
    return { vectors: result, usedModel: true };
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : 'Embeddings indisponíveis no momento.';
    return { vectors: result, usedModel: false, warning: msg };
  }
}

function seedStarterRagRegistry(): void {
  if (serverAgentsRegistry.size > 0) return;

  const now = '2026-12-01T00:00:00.000Z';
  const starterAgents: ServerRagAgent[] = [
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
      updatedAt: now,
    },
  ];

  const starterDocuments: ServerRagDocument[] = [
    {
      id: 'doc-starter-plataforma',
      agentId: 'agent-magnos-padrao',
      title: 'Arquitetura Operacional e API IAI Magnos',
      category: 'Plataforma & API',
      sourceKind: 'manual',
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
      updatedAt: now,
      content:
        'A Base Analítica de Dados da IAI Magnos (motor Gemini gemini-4-hydrogen) consolida em tempo real indicadores de Contatos (oferta, demanda, utilidade), Rede Setorial (demandas 24h–120h, capacidades, saldo demanda-capacidade e prazo médio), Urgências abertas, Nós Atlas e Tópicos do Comunicar.\n\n' +
        'Calibração de raciocínio Gemini: o nível Baixo (ThinkingLevel.LOW) atende consultas objetivas de KPIs, totais e contagens com menor latência; o nível Médio (ThinkingLevel.MEDIUM) executa cruzamentos entre ramos, regiões e lacunas operacionais. Endpoints analíticos: GET /api/analytics/summary, POST /api/analytics/summary e POST /api/analytics/query.',
    },
  ];

  for (const agent of starterAgents) {
    serverAgentsRegistry.set(agent.id, agent);
  }
  for (const doc of starterDocuments) {
    serverDocumentsRegistry.set(doc.id, doc);
  }
}

seedStarterRagRegistry();

export function listServerRagAgents(): Array<ServerRagAgent & { documentCount: number }> {
  seedStarterRagRegistry();
  const docs = Array.from(serverDocumentsRegistry.values());
  return Array.from(serverAgentsRegistry.values()).map((agent) => ({
    ...agent,
    documentCount: docs.filter((d) => d.agentId === agent.id).length,
  }));
}

export function listServerRagDocuments(agentId?: string): ServerRagDocument[] {
  seedStarterRagRegistry();
  const docs = Array.from(serverDocumentsRegistry.values());
  return agentId ? docs.filter((d) => d.agentId === agentId) : docs;
}

export function upsertServerRagAgent(
  rawAgent: Partial<ServerRagAgent> & { id: string; name: string },
  rawDocs?: Array<Partial<ServerRagDocument> & { id: string; title: string; content: string }>
): { agent: ServerRagAgent; documents: ServerRagDocument[] } {
  seedStarterRagRegistry();
  const now = new Date().toISOString();
  const scope: RagTargetScope =
    rawAgent.targetScope === 'padrao' || rawAgent.targetScope === 'chatbot'
      ? rawAgent.targetScope
      : 'ambos';

  const agent: ServerRagAgent = {
    id: rawAgent.id.trim().slice(0, 100),
    name: rawAgent.name.trim().slice(0, 120),
    description: (rawAgent.description ?? '').trim().slice(0, 400),
    roleInstruction: (rawAgent.roleInstruction ?? '').trim().slice(0, 1200),
    targetScope: scope,
    enabled: rawAgent.enabled !== false,
    isStarter: Boolean(rawAgent.isStarter),
    updatedAt: rawAgent.updatedAt || now,
  };
  serverAgentsRegistry.set(agent.id, agent);

  const savedDocs: ServerRagDocument[] = [];
  if (Array.isArray(rawDocs)) {
    for (const item of rawDocs.slice(0, 40)) {
      const content = (item.content ?? '').trim().slice(0, 24000);
      const title = (item.title ?? '').trim().slice(0, 160);
      if (!content || !title) continue;
      const docRecord: ServerRagDocument = {
        id: item.id.trim().slice(0, 100),
        agentId: agent.id,
        title,
        category: (item.category ?? 'Geral').trim().slice(0, 80) || 'Geral',
        content,
        sourceKind: item.sourceKind || 'api',
        updatedAt: item.updatedAt || now,
      };
      serverDocumentsRegistry.set(docRecord.id, docRecord);
      savedDocs.push(docRecord);
    }
  }

  return { agent, documents: savedDocs };
}

export function deleteServerRagAgent(agentId: string): boolean {
  seedStarterRagRegistry();
  const existing = serverAgentsRegistry.get(agentId);
  if (!existing) return false;
  serverAgentsRegistry.delete(agentId);
  for (const [docId, doc] of serverDocumentsRegistry.entries()) {
    if (doc.agentId === agentId) {
      serverDocumentsRegistry.delete(docId);
    }
  }
  return true;
}

function agentMatchesScope(
  agentScope: RagTargetScope,
  requestedScope?: 'padrao' | 'chatbot' | 'ambos'
): boolean {
  if (!requestedScope || requestedScope === 'ambos') return true;
  if (agentScope === 'ambos') return true;
  return agentScope === requestedScope;
}

export async function retrieveRagContext(options: RagRetrieveOptions): Promise<{
  citations: RagCitationResult[];
  consultedAgents: ServerRagAgent[];
  totalChunksSearched: number;
  usedEmbeddings: boolean;
  embeddingWarning?: string;
}> {
  seedStarterRagRegistry();

  const query = options.query.trim();
  const topK = Math.min(8, Math.max(1, options.topK ?? 4));
  if (!query) {
    return {
      citations: [],
      consultedAgents: [],
      totalChunksSearched: 0,
      usedEmbeddings: false,
    };
  }

  // Merge server registry with inline custom agents/docs passed by UI or API client
  const agentMap = new Map<string, ServerRagAgent>();
  for (const agent of serverAgentsRegistry.values()) {
    agentMap.set(agent.id, agent);
  }
  if (Array.isArray(options.customAgents)) {
    for (const raw of options.customAgents) {
      if (raw && typeof raw.id === 'string' && typeof raw.name === 'string') {
        agentMap.set(raw.id, {
          id: raw.id.slice(0, 100),
          name: raw.name.slice(0, 120),
          description: (raw.description ?? '').slice(0, 400),
          roleInstruction: (raw.roleInstruction ?? '').slice(0, 1200),
          targetScope:
            raw.targetScope === 'padrao' || raw.targetScope === 'chatbot'
              ? raw.targetScope
              : 'ambos',
          enabled: raw.enabled !== false,
          isStarter: Boolean(raw.isStarter),
          updatedAt: raw.updatedAt || new Date().toISOString(),
        });
      }
    }
  }

  const docMap = new Map<string, ServerRagDocument>();
  for (const doc of serverDocumentsRegistry.values()) {
    docMap.set(doc.id, doc);
  }
  if (Array.isArray(options.customDocuments)) {
    for (const rawDoc of options.customDocuments) {
      if (
        rawDoc &&
        typeof rawDoc.id === 'string' &&
        typeof rawDoc.title === 'string' &&
        typeof rawDoc.content === 'string' &&
        rawDoc.content.trim()
      ) {
        docMap.set(rawDoc.id, {
          id: rawDoc.id.slice(0, 100),
          agentId: (rawDoc.agentId || 'agent-inline').slice(0, 100),
          title: rawDoc.title.slice(0, 160),
          category: (rawDoc.category || 'Documento').slice(0, 80),
          content: rawDoc.content.slice(0, 24000),
          sourceKind: rawDoc.sourceKind || 'inline',
          updatedAt: rawDoc.updatedAt || new Date().toISOString(),
        });
      }
    }
  }

  const explicitIds =
    Array.isArray(options.agentIds) && options.agentIds.length > 0
      ? new Set(options.agentIds.map((id) => String(id)))
      : null;

  const eligibleAgents = Array.from(agentMap.values()).filter((agent) => {
    if (explicitIds) {
      return explicitIds.has(agent.id) && agentMatchesScope(agent.targetScope, options.scope);
    }
    return agent.enabled && agentMatchesScope(agent.targetScope, options.scope);
  });

  // Support inline documents belonging to an implicit inline agent when no explicit agent exists
  const inlineAgentIds = new Set(
    Array.from(docMap.values())
      .filter((d) => d.agentId === 'agent-inline')
      .map((d) => d.agentId)
  );
  if (inlineAgentIds.has('agent-inline') && !agentMap.has('agent-inline')) {
    eligibleAgents.push({
      id: 'agent-inline',
      name: 'Base RAG da Requisição API',
      description: 'Documentos enviados diretamente na chamada da API.',
      roleInstruction: 'Considere os documentos enviados na requisição API.',
      targetScope: 'ambos',
      enabled: true,
      updatedAt: new Date().toISOString(),
    });
  }

  const eligibleAgentMap = new Map(eligibleAgents.map((a) => [a.id, a]));
  const eligibleDocs = Array.from(docMap.values()).filter((doc) =>
    eligibleAgentMap.has(doc.agentId)
  );

  const chunks: RagChunkRecord[] = [];
  for (const doc of eligibleDocs) {
    const agent = eligibleAgentMap.get(doc.agentId);
    if (!agent) continue;
    const textPieces = chunkDocumentText(doc.content, 680, 110);
    for (let idx = 0; idx < textPieces.length; idx++) {
      const piece = textPieces[idx];
      chunks.push({
        chunkId: `${doc.id}::${idx}`,
        docId: doc.id,
        agentId: agent.id,
        agentName: agent.name,
        docTitle: doc.title,
        category: doc.category,
        chunkIndex: idx,
        text: piece,
        normalizedTokens: normalizePortugueseTokens(`${doc.title} ${doc.category} ${piece}`),
      });
    }
  }

  if (chunks.length === 0) {
    return {
      citations: [],
      consultedAgents: eligibleAgents,
      totalChunksSearched: 0,
      usedEmbeddings: false,
    };
  }

  const queryTokens = normalizePortugueseTokens(query);
  const normalizedQueryText = query
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();

  // Compute lexical scores first so we can shortlist top chunks before embedding if there are many
  const lexicallyScored = chunks.map((chunk) => {
    const titleTokens = normalizePortugueseTokens(`${chunk.docTitle} ${chunk.category}`);
    const lexicalScore = computeLexicalScore(
      queryTokens,
      normalizedQueryText,
      chunk.normalizedTokens,
      titleTokens,
      chunk.text
    );
    return { chunk, lexicalScore };
  });

  let usedEmbeddings = false;
  let embeddingWarning: string | undefined;
  let queryEmbedding: number[] | undefined;

  if (options.useEmbeddings !== false && options.ai && options.withRetry) {
    // Only embed top 20 candidates + query (or cached ones) to respect API rate limits
    const candidatesForEmbed = [...lexicallyScored]
      .sort((a, b) => b.lexicalScore - a.lexicalScore)
      .slice(0, 18)
      .map((item) => item.chunk);

    const textsToEmbed = [
      query,
      ...candidatesForEmbed.map((c) => `${c.docTitle} (${c.category})\n${c.text}`),
    ];

    const embedRes = await embedTextsBatch(options.ai, textsToEmbed, options.withRetry);
    embeddingWarning = embedRes.warning;
    if (embedRes.vectors[0] && embedRes.vectors[0].length > 0) {
      queryEmbedding = embedRes.vectors[0];
      usedEmbeddings = true;
      for (let i = 0; i < candidatesForEmbed.length; i++) {
        const vec = embedRes.vectors[i + 1];
        if (vec && vec.length > 0) {
          candidatesForEmbed[i].embedding = vec;
        }
      }
    }
  }

  const scoredResults: RagCitationResult[] = lexicallyScored
    .map(({ chunk, lexicalScore }) => {
      let semanticScore: number | null = null;
      if (queryEmbedding && chunk.embedding) {
        semanticScore = cosineSimilarity(queryEmbedding, chunk.embedding);
      }

      const finalScore =
        semanticScore !== null
          ? Number((semanticScore * 0.68 + lexicalScore * 0.32).toFixed(4))
          : Number(lexicalScore.toFixed(4));

      return {
        chunkId: chunk.chunkId,
        docId: chunk.docId,
        agentId: chunk.agentId,
        agentName: chunk.agentName,
        docTitle: chunk.docTitle,
        category: chunk.category,
        score: finalScore,
        lexicalScore: Number(lexicalScore.toFixed(4)),
        semanticScore: semanticScore !== null ? Number(semanticScore.toFixed(4)) : null,
        excerpt: chunk.text,
      };
    })
    .filter((item) => item.score >= 0.08 || (lexicallyScored.length <= topK && item.score > 0))
    .sort((a, b) => b.score - a.score)
    .slice(0, topK);

  // If query is broad/generic and nothing met 0.08 threshold, return top starter snippets gently if lexical >= 0.02 or top 2 chunks of explicit agents
  const finalCitations =
    scoredResults.length > 0
      ? scoredResults
      : lexicallyScored
          .sort((a, b) => b.lexicalScore - a.lexicalScore)
          .slice(0, Math.min(2, topK))
          .filter((item) => item.lexicalScore > 0 || explicitIds !== null)
          .map(({ chunk, lexicalScore }) => ({
            chunkId: chunk.chunkId,
            docId: chunk.docId,
            agentId: chunk.agentId,
            agentName: chunk.agentName,
            docTitle: chunk.docTitle,
            category: chunk.category,
            score: Number(lexicalScore.toFixed(4)),
            lexicalScore: Number(lexicalScore.toFixed(4)),
            semanticScore: null,
            excerpt: chunk.text,
          }));

  return {
    citations: finalCitations,
    consultedAgents: eligibleAgents,
    totalChunksSearched: chunks.length,
    usedEmbeddings,
    embeddingWarning,
  };
}

export function buildRagSystemAppendix(
  agents: ServerRagAgent[],
  citations: RagCitationResult[],
  mode: 'padrao' | 'chatbot'
): string {
  if (agents.length === 0 && citations.length === 0) return '';

  const modeLabel =
    mode === 'padrao'
      ? 'Conversa Padrão (IAI Magnos)'
      : 'Chatbot / Atendimento Estruturado';

  const lines: string[] = [
    `AGENTES RAG ATIVOS (${modeLabel}):`,
    ...agents.map(
      (a) =>
        `- ${a.name}${a.roleInstruction ? `: ${a.roleInstruction}` : ''}`
    ),
  ];

  if (citations.length > 0) {
    lines.push(
      '',
      'TRECHOS RECUPERADOS DA BASE DE CONHECIMENTO RAG (PRIORIZE ESTES FATOS AO RESPONDER):'
    );
    citations.forEach((c, idx) => {
      const pct = Math.round(c.score * 100);
      lines.push(
        `[Fonte RAG ${idx + 1} · ${c.agentName} · "${c.docTitle}" (${c.category}) · Relevância ${pct}%]\n${c.excerpt}`
      );
    });
    lines.push(
      'Diretriz RAG: Fundamente sua resposta nos trechos recuperados acima sempre que forem pertinentes à pergunta, mencionando o título da fonte quando ajudar o usuário. Se faltar alguma informação na base RAG, informe com transparência sem inventar dados.'
    );
  }

  return lines.join('\n');
}
