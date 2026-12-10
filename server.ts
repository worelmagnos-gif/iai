import 'dotenv/config';
import express from 'express';
import type { Request, Response } from 'express';
import crypto from 'crypto';
import http from 'http';
import path from 'path';
import { execFile } from 'child_process';
import { promisify } from 'util';
import { fileURLToPath } from 'url';
import { GoogleGenAI, ThinkingLevel } from '@google/genai';
import { renderStandaloneLegalHtml } from './src/data/legalDocsContent.ts';
import {
  buildRagSystemAppendix,
  chunkDocumentText,
  deleteServerRagAgent,
  embedTextsBatch,
  listServerRagAgents,
  listServerRagDocuments,
  retrieveRagContext,
  upsertServerRagAgent,
} from './server/ragEngine.ts';
import type {
  RagCitationResult,
  ServerRagAgent,
  ServerRagDocument,
} from './server/ragEngine.ts';
import {
  buildAnalyticalPromptAppendix,
  calibrateAnalyticalReasoningLevel,
  computeAnalyticalSummary,
  normalizeMagnosThinkingLevel,
} from './server/analyticsEngine.ts';
import type {
  AnalyticalReasoningMode,
  AnalyticalSnapshotInput,
  AnalyticalSummaryReport,
} from './server/analyticsEngine.ts';

const execFileAsync = promisify(execFile);

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const MODEL_NAME = 'gemini-4-hydrogen';
const VALID_THINKING_LEVELS = new Set(['low', 'medium']);

interface HistoryTurn {
  role: 'user' | 'model';
  text: string;
}

interface InteractionRequestBody {
  input?: unknown;
  previousInteractionId?: unknown;
  history?: unknown;
  systemInstruction?: unknown;
  thinkingLevel?: unknown;
  structuredMode?: unknown;
  tjeAuthorization?: {
    id?: unknown;
    tribunalCode?: unknown;
    processOrActNumber?: unknown;
    issuingAuthority?: unknown;
    scope?: unknown;
    validUntil?: unknown;
    status?: unknown;
  };
  healthSecurityContext?: {
    domain?: unknown;
    severity?: unknown;
    networkTarget?: unknown;
  };
  atlasContext?: {
    regionLabel?: unknown;
    activeNodesCount?: unknown;
    focusTopic?: unknown;
  };
  location?: {
    latitude?: unknown;
    longitude?: unknown;
  };
  tools?: {
    codeExecution?: boolean;
    googleSearch?: boolean;
    urlContext?: boolean;
    googleMaps?: boolean;
  };
  rag?: {
    enabled?: boolean;
    scope?: 'padrao' | 'chatbot' | 'ambos';
    agentIds?: unknown;
    topK?: unknown;
    useEmbeddings?: unknown;
    agents?: unknown;
    documents?: unknown;
  };
  analyticalBaseEnabled?: boolean;
  analyticsSnapshot?: AnalyticalSnapshotInput;
}

type ServerStructuredMode = 'padrao' | 'atlas_maps' | 'saude_seguranca' | 'emergencia_tje';

function parseExpiryTimestamp(raw: string): number {
  const trimmed = raw.trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) {
    return Date.parse(`${trimmed}T23:59:59.999Z`);
  }
  return Date.parse(trimmed);
}

function validateTjeAuthorizationPayload(
  raw: InteractionRequestBody['tjeAuthorization'],
  requestedDomain?: string
): {
  valid: boolean;
  reason?: string;
  tribunalCode?: string;
  processOrActNumber?: string;
  issuingAuthority?: string;
  scope?: string;
  validUntil?: string;
} {
  if (!raw || typeof raw !== 'object') {
    return {
      valid: false,
      reason: 'Autorização do TJE obrigatória para ativar o chatbot em modo de emergência.',
    };
  }

  const status = typeof raw.status === 'string' ? raw.status.trim() : '';
  const tribunalCode = typeof raw.tribunalCode === 'string' ? raw.tribunalCode.trim().slice(0, 30) : '';
  const processOrActNumber =
    typeof raw.processOrActNumber === 'string' ? raw.processOrActNumber.trim().slice(0, 80) : '';
  const issuingAuthority =
    typeof raw.issuingAuthority === 'string' ? raw.issuingAuthority.trim().slice(0, 140) : '';
  const scope = typeof raw.scope === 'string' ? raw.scope.trim() : '';
  const validUntil = typeof raw.validUntil === 'string' ? raw.validUntil.trim().slice(0, 40) : '';

  if (status !== 'autorizado') {
    return {
      valid: false,
      reason: 'A autorização TJE informada está revogada ou inativa.',
    };
  }
  if (tribunalCode.length < 2 || processOrActNumber.length < 3 || issuingAuthority.length < 3) {
    return {
      valid: false,
      reason: 'Informe Tribunal Estadual (TJE), número do ato/processo e autoridade emissora válidos.',
    };
  }
  if (!['saude', 'seguranca', 'saude_e_seguranca'].includes(scope)) {
    return {
      valid: false,
      reason: 'Escopo da autorização TJE inválido.',
    };
  }

  if (validUntil) {
    const expiryMs = parseExpiryTimestamp(validUntil);
    if (!Number.isFinite(expiryMs) || expiryMs < Date.now()) {
      return {
        valid: false,
        reason: 'A autorização TJE está vencida. Atualize ou cadastre um novo ato autorizador.',
      };
    }
  }

  if (requestedDomain === 'saude' && scope === 'seguranca') {
    return {
      valid: false,
      reason: 'A autorização TJE atual cobre apenas Segurança e não abrange a área de Saúde.',
    };
  }
  if (requestedDomain === 'seguranca' && scope === 'saude') {
    return {
      valid: false,
      reason: 'A autorização TJE atual cobre apenas Saúde e não abrange a área de Segurança.',
    };
  }

  return {
    valid: true,
    tribunalCode,
    processOrActNumber,
    issuingAuthority,
    scope,
    validUntil,
  };
}

function buildStructuredHealthSecurityAppendix(
  mode: ServerStructuredMode,
  tjeInfo: ReturnType<typeof validateTjeAuthorizationPayload>,
  ctx: InteractionRequestBody['healthSecurityContext']
): string {
  if (mode === 'padrao') return '';

  const domainLabel =
    ctx?.domain === 'saude'
      ? 'Área Médica / Rede de Saúde'
      : ctx?.domain === 'seguranca'
      ? 'Segurança Pública / Patrimonial'
      : 'Articulação Integrada (Saúde + Segurança)';
  const severityLabel =
    typeof ctx?.severity === 'string' && ctx.severity.trim() ? ctx.severity.trim().toUpperCase() : 'AVALIAR';
  const networkTarget =
    typeof ctx?.networkTarget === 'string' && ctx.networkTarget.trim()
      ? ctx.networkTarget.trim().slice(0, 100)
      : 'Redes de Saúde e Segurança';

  const lines = [
    'PROTOCOLO DE LINGUAGEM ESTRUTURADA IAI — SAÚDE E SEGURANÇA:',
    `Domínio prioritário: ${domainLabel} · Risco inicial: ${severityLabel} · Rede alvo: ${networkTarget}.`,
    'Responda SEMPRE em português do Brasil utilizando exatamente esta estrutura objetiva (sem markdown decorativo, sem propagandas e sem inventar telefones ou diagnósticos fechados):',
    '1. CLASSIFICAÇÃO OPERACIONAL — Área (Saúde, Segurança ou Integrada), Classificação de Risco (Vermelho / Laranja / Amarelo / Verde) e estado da autorização.',
    '2. S (SITUAÇÃO) — Síntese objetiva do quadro médico ou ocorrência de segurança relatada.',
    '3. B (CONTEXTO E LOCALIZAÇÃO) — Fatores relevantes, envolvidos, região ou coordenadas informadas.',
    '4. A (AVALIAÇÃO TÉCNICA ESTRUTURADA) — Riscos imediatos, sinais de alerta e medidas seguras de preservação/primeiros cuidados enquanto a equipe especializada atua (sem prescrever medicamentos).',
    '5. R (ARTICULAÇÃO COM AS REDES DE SAÚDE E SEGURANÇA) — Acionamento objetivo indicando os canais oficiais cabíveis (SAMU 192, Bombeiros 193, Polícia Militar 190, Defesa Civil 199, Disque Saúde 136, Polícia Civil 197) e as unidades reais encontradas no mapa ou cadastradas na rede do usuário.',
  ];

  if (mode === 'emergencia_tje' && tjeInfo.valid) {
    lines.push(
      `MODO EMERGÊNCIA CHATBOT AUTORIZADO PELO TJE ATIVO: Tribunal ${tjeInfo.tribunalCode} · Ato/Processo ${tjeInfo.processOrActNumber} · Autoridade: ${tjeInfo.issuingAuthority} · Escopo: ${tjeInfo.scope}${
        tjeInfo.validUntil ? ` · Vigência até: ${tjeInfo.validUntil}` : ''
      }.`,
      'Diretriz de Emergência TJE: Priorize objetividade máxima, checklist imediato de ação por segundos/minutos e lembre expressamente que o canal via chatbot é auxiliar sob autorização TJE e não substitui a discagem direta para 192, 193 ou 190 em risco iminente à vida.'
    );
  }

  return lines.join('\n');
}

function buildAtlasMapsAppendix(ctx: InteractionRequestBody['atlasContext']): string {
  const regionLabel =
    typeof ctx?.regionLabel === 'string' && ctx.regionLabel.trim()
      ? ctx.regionLabel.trim().slice(0, 120)
      : 'região configurada / GPS atual';
  const activeNodes =
    typeof ctx?.activeNodesCount === 'number' && Number.isFinite(ctx.activeNodesCount)
      ? Math.max(0, Math.round(ctx.activeNodesCount))
      : 0;
  const focusTopic =
    typeof ctx?.focusTopic === 'string' && ctx.focusTopic.trim()
      ? ctx.focusTopic.trim().slice(0, 160)
      : '';

  const lines = [
    'IDENTIDADE OPERACIONAL — IAI ATLAS (REDE DE ACESSO AO GOOGLE MAPS):',
    'Você está atuando como IAI Atlas, a inteligência geográfica conectada ao Google Maps da plataforma IAI Magnos.',
    `Contexto ativo: Região "${regionLabel}" · Nós já compartilhados na Rede IAI Atlas: ${activeNodes}${
      focusTopic ? ` · Foco da consulta: ${focusTopic}` : ''
    }.`,
    'Regras obrigatórias de fidelidade e utilidade:',
    '1. Responda sempre em português do Brasil, de forma estruturada, prática e direta (zero marketing).',
    '2. Utilize EXCLUSIVAMENTE os lugares, endereços e informações reais obtidos pela ferramenta Google Maps Grounding nesta requisição. NUNCA invente coordenadas, telefones, horários ou nomes de locais.',
    '3. Organize os resultados sugerindo como o usuário pode formar ou ampliar a Rede de Acesso ao Google Maps (indicando pontos de acesso, corredores de rota, polos regionais ou utilidades verificadas) para abrir direto no Google Maps ou fixar no Mapa GPS interativo.',
    '4. Quando o usuário solicitar uma rota ou corredor entre áreas, destaque referências viárias reais e oriente o usuário a usar os botões "Ver no Mapa" ou "Registrar na Rede Atlas" nos links verificados retornados abaixo da resposta.',
  ];
  return lines.join('\n');
}

interface FormattedStep {
  type: string;
  summary?: string;
  code?: string;
  language?: string;
  result?: string;
  queries?: string[];
  urls?: string[];
}

interface GroundingLink {
  title: string;
  uri: string;
  source: 'maps' | 'web';
  placeId?: string;
  snippets?: string[];
}

function getGenAIClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    throw Object.assign(
      new Error('Chave GEMINI_API_KEY não configurada. Verifique o painel Settings > Secrets.'),
      { status: 500 }
    );
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

function mapThinkingLevel(level: string): ThinkingLevel {
  return level === 'low' ? ThinkingLevel.LOW : ThinkingLevel.MEDIUM;
}

function extractTextFromSteps(steps: unknown[]): string {
  let combined = '';
  for (const rawStep of steps) {
    const step = rawStep as Record<string, unknown>;
    if (step.type === 'model_output' && Array.isArray(step.content)) {
      for (const part of step.content) {
        const contentPart = part as Record<string, unknown>;
        if (contentPart.type === 'text' && typeof contentPart.text === 'string') {
          combined += contentPart.text;
        }
      }
    }
  }
  return combined;
}

function formatStepsForClient(steps: unknown[]): FormattedStep[] {
  const formatted: FormattedStep[] = [];
  for (const rawStep of steps) {
    const step = rawStep as Record<string, unknown>;
    const type = typeof step.type === 'string' ? step.type : 'unknown';

    if (type === 'thought') {
      let summaryText = '';
      if (Array.isArray(step.summary)) {
        summaryText = step.summary
          .map((item) => {
            const part = item as Record<string, unknown>;
            return typeof part.text === 'string' ? part.text : '';
          })
          .filter(Boolean)
          .join('\n');
      }
      if (summaryText.trim()) {
        formatted.push({ type: 'thought', summary: summaryText.trim() });
      }
    } else if (type === 'code_execution_call') {
      const args = (step.arguments ?? {}) as Record<string, unknown>;
      const code =
        typeof args.code === 'string'
          ? args.code
          : typeof step.code === 'string'
          ? step.code
          : '';
      const language = typeof args.language === 'string' ? args.language : 'python';
      formatted.push({ type: 'code_execution_call', code, language });
    } else if (type === 'code_execution_result') {
      let resultText = '';
      if (typeof step.result === 'string') {
        resultText = step.result;
      } else if (Array.isArray(step.result)) {
        resultText = step.result
          .map((item) => {
            const part = item as Record<string, unknown>;
            if (typeof part.text === 'string') return part.text;
            if (typeof part.output === 'string') return part.output;
            return JSON.stringify(part);
          })
          .join('\n');
      } else if (step.result != null) {
        resultText = JSON.stringify(step.result, null, 2);
      }
      formatted.push({ type: 'code_execution_result', result: resultText });
    } else if (type === 'google_search_call') {
      const args = (step.arguments ?? {}) as Record<string, unknown>;
      const queries = Array.isArray(args.queries)
        ? args.queries.filter((q): q is string => typeof q === 'string')
        : typeof args.query === 'string'
        ? [args.query]
        : [];
      formatted.push({ type: 'google_search_call', queries });
    } else if (type === 'google_search_result') {
      let resultText = '';
      if (typeof step.result === 'string') {
        resultText = step.result;
      } else if (Array.isArray(step.result)) {
        resultText = step.result
          .map((item) => {
            const r = item as Record<string, unknown>;
            const title = typeof r.title === 'string' ? r.title : '';
            const url = typeof r.url === 'string' ? r.url : '';
            return title || url ? `${title}${url ? ` (${url})` : ''}` : JSON.stringify(r);
          })
          .join('\n');
      }
      formatted.push({ type: 'google_search_result', result: resultText });
    } else if (type === 'url_context_call') {
      const args = (step.arguments ?? {}) as Record<string, unknown>;
      const urls = Array.isArray(args.urls)
        ? args.urls.filter((u): u is string => typeof u === 'string')
        : typeof args.url === 'string'
        ? [args.url]
        : [];
      formatted.push({ type: 'url_context_call', urls });
    } else if (type === 'url_context_result') {
      const resultText =
        typeof step.result === 'string'
          ? step.result
          : step.result != null
          ? JSON.stringify(step.result)
          : '';
      formatted.push({ type: 'url_context_result', result: resultText });
    }
  }
  return formatted;
}

function extractGroundingLinks(chunks: unknown): GroundingLink[] {
  if (!Array.isArray(chunks)) return [];
  const links: GroundingLink[] = [];
  const seenUris = new Set<string>();

  for (const rawChunk of chunks) {
    const chunk = rawChunk as Record<string, unknown>;
    const maps = chunk.maps as Record<string, unknown> | undefined;
    if (maps && typeof maps.uri === 'string' && !seenUris.has(maps.uri)) {
      seenUris.add(maps.uri);
      const snippets: string[] = [];
      const placeSources = maps.placeAnswerSources as Record<string, unknown> | undefined;
      if (placeSources && Array.isArray(placeSources.reviewSnippets)) {
        for (const snippet of placeSources.reviewSnippets) {
          const s = snippet as Record<string, unknown>;
          if (typeof s.content === 'string' && s.content.trim()) {
            snippets.push(s.content.trim());
          } else if (typeof s.text === 'string' && s.text.trim()) {
            snippets.push(s.text.trim());
          }
        }
      }
      links.push({
        title: typeof maps.title === 'string' && maps.title.trim() ? maps.title : 'Ver no Google Maps',
        uri: maps.uri,
        source: 'maps',
        placeId: typeof maps.placeId === 'string' && maps.placeId.trim() ? maps.placeId.trim() : undefined,
        snippets: snippets.length > 0 ? snippets : undefined,
      });
      continue;
    }

    const web = chunk.web as Record<string, unknown> | undefined;
    if (web && typeof web.uri === 'string' && !seenUris.has(web.uri)) {
      seenUris.add(web.uri);
      links.push({
        title: typeof web.title === 'string' && web.title.trim() ? web.title : web.uri,
        uri: web.uri,
        source: 'web',
      });
    }
  }
  return links;
}

interface ExtractedApiError {
  httpStatus: number;
  isRateLimit: boolean;
  isDailyOrBillingQuota: boolean;
  isTransientServerError: boolean;
  retryAfterMs?: number;
  rawMessage: string;
}

function collectErrorStrings(err: unknown, depth = 0, out: string[] = []): string[] {
  if (err == null || depth > 3) return out;
  if (typeof err === 'string') {
    out.push(err);
    return out;
  }
  if (typeof err !== 'object') return out;
  const obj = err as Record<string, unknown>;
  for (const key of ['message', 'statusText', 'code', 'reason', 'details']) {
    const val = obj[key];
    if (typeof val === 'string' && val.trim()) {
      out.push(val);
    } else if (Array.isArray(val)) {
      for (const item of val) {
        collectErrorStrings(item, depth + 1, out);
      }
    } else if (val && typeof val === 'object') {
      collectErrorStrings(val, depth + 1, out);
    }
  }
  for (const nestedKey of ['cause', 'error', 'response', 'data']) {
    if (obj[nestedKey] && typeof obj[nestedKey] === 'object') {
      collectErrorStrings(obj[nestedKey], depth + 1, out);
    }
  }
  return out;
}

function parseRetryAfterMsFromText(text: string): number | undefined {
  const secMatch =
    text.match(/"retryDelay"\s*:\s*"(\d+(?:\.\d+)?)s"/i) ||
    text.match(/retry\s+(?:in|after)\s+(\d+(?:\.\d+)?)\s*s(?:ec(?:ond)?s?)?/i);
  if (secMatch) {
    const secs = Number(secMatch[1]);
    if (Number.isFinite(secs) && secs > 0) {
      return Math.ceil(secs * 1000);
    }
  }
  const msMatch = text.match(/retryDelay["\s:=]+(\d+)ms/i);
  if (msMatch) {
    const ms = Number(msMatch[1]);
    if (Number.isFinite(ms) && ms > 0) {
      return ms;
    }
  }
  return undefined;
}

function extractApiErrorDetails(err: unknown): ExtractedApiError {
  const errObj = (err && typeof err === 'object' ? err : {}) as Record<string, unknown>;
  const causeObj = (errObj.cause && typeof errObj.cause === 'object'
    ? errObj.cause
    : {}) as Record<string, unknown>;
  const respObj = (errObj.response && typeof errObj.response === 'object'
    ? errObj.response
    : {}) as Record<string, unknown>;
  const innerErrorObj = (errObj.error && typeof errObj.error === 'object'
    ? errObj.error
    : {}) as Record<string, unknown>;

  const statusCandidates = [
    errObj.status,
    errObj.statusCode,
    errObj.code,
    respObj.status,
    causeObj.status,
    causeObj.statusCode,
    innerErrorObj.code,
    innerErrorObj.status,
  ];

  let numericStatus = 0;
  for (const cand of statusCandidates) {
    if (typeof cand === 'number' && Number.isInteger(cand) && cand >= 400 && cand <= 599) {
      numericStatus = cand;
      break;
    }
  }

  const allText = collectErrorStrings(err).join(' | ');
  const rawMessage =
    (typeof errObj.message === 'string' && errObj.message.trim()) ||
    allText ||
    'Erro ao comunicar com a API do Gemini.';

  if (!numericStatus) {
    const statusFromText =
      allText.match(/(?:got status|status|code|HTTP)\s*[:=]?\s*(4\d\d|5\d\d)\b/i) ||
      allText.match(/\b(429|503|502|504|403|401|400)\b/);
    if (statusFromText) {
      numericStatus = Number(statusFromText[1]);
    }
  }

  const upper = allText.toUpperCase();
  const isRateLimit =
    numericStatus === 429 ||
    upper.includes('RESOURCE_EXHAUSTED') ||
    upper.includes('TOO MANY REQUESTS') ||
    upper.includes('RATE_LIMIT') ||
    upper.includes('RATE LIMIT') ||
    upper.includes('QUOTA EXCEEDED') ||
    upper.includes('EXCEEDED YOUR CURRENT QUOTA');

  const isDailyOrBillingQuota =
    isRateLimit &&
    (upper.includes('LIMIT: 0') ||
      upper.includes('BILLING') ||
      upper.includes('PER_DAY') ||
      upper.includes('FREE_TIER') ||
      upper.includes('EXCEEDED YOUR CURRENT QUOTA'));

  if (isRateLimit) {
    numericStatus = 429;
  } else if (!numericStatus || numericStatus < 400) {
    numericStatus = 500;
  }

  let retryAfterMs: number | undefined;
  const headersObj = respObj.headers as
    | { get?: (name: string) => string | null }
    | Record<string, unknown>
    | undefined;
  if (headersObj) {
    const headerVal =
      typeof (headersObj as { get?: (name: string) => string | null }).get === 'function'
        ? (headersObj as { get: (name: string) => string | null }).get('retry-after')
        : (headersObj as Record<string, unknown>)['retry-after'];
    if (typeof headerVal === 'string' && headerVal.trim()) {
      const asSeconds = Number(headerVal.trim());
      if (Number.isFinite(asSeconds) && asSeconds > 0) {
        retryAfterMs = Math.ceil(asSeconds * 1000);
      } else {
        const parsedDate = Date.parse(headerVal.trim());
        if (Number.isFinite(parsedDate) && parsedDate > Date.now()) {
          retryAfterMs = parsedDate - Date.now();
        }
      }
    }
  }
  if (!retryAfterMs) {
    retryAfterMs = parseRetryAfterMsFromText(allText);
  }

  const isTransientServerError =
    numericStatus === 500 || numericStatus === 502 || numericStatus === 503 || numericStatus === 504;

  return {
    httpStatus: numericStatus,
    isRateLimit,
    isDailyOrBillingQuota,
    isTransientServerError,
    retryAfterMs,
    rawMessage,
  };
}

function formatFriendlyGeminiError(
  details: ExtractedApiError,
  fallbackMessage: string
): { status: number; message: string; retryAfterSeconds?: number } {
  const { httpStatus, isRateLimit, isDailyOrBillingQuota, retryAfterMs, rawMessage } = details;
  const upper = rawMessage.toUpperCase();

  if (
    upper.includes('API_KEY_INVALID') ||
    (httpStatus === 400 && rawMessage.toLowerCase().includes('api key'))
  ) {
    return {
      status: 400,
      message: 'Chave de API inválida. Verifique a configuração em Settings > Secrets.',
    };
  }

  if (httpStatus === 403 || upper.includes('PERMISSION_DENIED')) {
    return {
      status: 403,
      message: 'Permissão negada pela API do Gemini. Verifique sua chave em Settings > Secrets.',
    };
  }

  if (isRateLimit) {
    const retryAfterSeconds = retryAfterMs ? Math.max(2, Math.ceil(retryAfterMs / 1000)) : 12;
    if (isDailyOrBillingQuota) {
      return {
        status: 429,
        retryAfterSeconds,
        message:
          'Cota da API Gemini esgotada (429 — RESOURCE_EXHAUSTED). Verifique o plano/faturamento da chave Gemini ou aguarde a renovação da cota antes de tentar novamente.',
      };
    }
    return {
      status: 429,
      retryAfterSeconds,
      message: `Limite temporário de requisições da API Gemini atingido (429). Aguarde cerca de ${retryAfterSeconds}s e tente novamente.`,
    };
  }

  if (details.isTransientServerError) {
    return {
      status: httpStatus,
      message:
        rawMessage.trim() ||
        'Serviço da API Gemini temporariamente instável. Tente novamente em alguns instantes.',
    };
  }

  return {
    status: httpStatus,
    message: rawMessage.trim() || fallbackMessage,
  };
}

function sendGeminiErrorResponse(res: Response, err: unknown, fallbackMessage: string): void {
  const details = extractApiErrorDetails(err);
  const formatted = formatFriendlyGeminiError(details, fallbackMessage);
  if (formatted.status === 429 && formatted.retryAfterSeconds) {
    res.setHeader('Retry-After', String(formatted.retryAfterSeconds));
  }
  res.status(formatted.status).json({
    error: formatted.message,
    code: details.isRateLimit ? 'RATE_LIMIT_429' : undefined,
    retryAfterSeconds: formatted.retryAfterSeconds,
  });
}

const GEMINI_MIN_SPACING_MS = 650;
let geminiQueueTail: Promise<void> = Promise.resolve();
let nextGeminiSlotAt = 0;
let globalRateLimitUntilMs = 0;

function enqueueGeminiTask<T>(task: () => Promise<T>): Promise<T> {
  const run = async (): Promise<T> => {
    const now = Date.now();
    if (globalRateLimitUntilMs - now > 18_000) {
      const waitSecs = Math.ceil((globalRateLimitUntilMs - now) / 1000);
      throw Object.assign(
        new Error(`Limite de requisições atingido (429). Retry in ${waitSecs}s`),
        { status: 429 }
      );
    }

    const waitUntil = Math.max(now, nextGeminiSlotAt, globalRateLimitUntilMs);
    const delay = waitUntil - now;
    if (delay > 0) {
      await new Promise((resolve) => setTimeout(resolve, delay));
    }
    nextGeminiSlotAt = Date.now() + GEMINI_MIN_SPACING_MS;
    return await task();
  };

  const resultPromise = geminiQueueTail.then(run, run);
  geminiQueueTail = resultPromise.then(
    () => undefined,
    () => undefined
  );
  return resultPromise;
}

async function withRetry<T>(fn: () => Promise<T>, maxRetries = 3): Promise<T> {
  let lastError: unknown;
  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    try {
      return await enqueueGeminiTask(fn);
    } catch (err: unknown) {
      lastError = err;
      const details = extractApiErrorDetails(err);

      if (details.isRateLimit) {
        const cooldownMs = Math.min(20_000, Math.max(2500, details.retryAfterMs ?? 3500));
        globalRateLimitUntilMs = Math.max(globalRateLimitUntilMs, Date.now() + cooldownMs);
      }

      if (details.isDailyOrBillingQuota && details.rawMessage.toUpperCase().includes('LIMIT: 0')) {
        throw err;
      }

      if (details.retryAfterMs && details.retryAfterMs > 16_000) {
        throw err;
      }

      const isRetryable = details.isRateLimit || details.isTransientServerError;
      if (!isRetryable || attempt === maxRetries) {
        throw err;
      }

      const baseDelayMs = details.isRateLimit
        ? Math.min(10_000, 1500 * Math.pow(2, attempt))
        : Math.min(6_000, 750 * Math.pow(2, attempt));
      const hintedDelay =
        details.retryAfterMs && details.retryAfterMs <= 14_000
          ? Math.max(baseDelayMs, details.retryAfterMs)
          : baseDelayMs;
      const jitterMs = Math.floor(Math.random() * 450);
      await new Promise((resolve) => setTimeout(resolve, hintedDelay + jitterMs));
    }
  }
  throw lastError;
}

class SimpleTtlCache<T> {
  private readonly store = new Map<string, { value: T; expiresAt: number }>();
  private readonly inFlight = new Map<string, Promise<T>>();
  private readonly ttlMs: number;
  private readonly maxEntries: number;

  constructor(ttlMs: number, maxEntries = 60) {
    this.ttlMs = ttlMs;
    this.maxEntries = maxEntries;
  }

  get(key: string): T | undefined {
    const entry = this.store.get(key);
    if (!entry) return undefined;
    if (Date.now() > entry.expiresAt) {
      this.store.delete(key);
      return undefined;
    }
    return entry.value;
  }

  set(key: string, value: T): void {
    if (this.store.size >= this.maxEntries) {
      const oldestKey = this.store.keys().next().value;
      if (oldestKey !== undefined) {
        this.store.delete(oldestKey);
      }
    }
    this.store.set(key, {
      value,
      expiresAt: Date.now() + this.ttlMs,
    });
  }

  async getOrCompute(key: string, compute: () => Promise<T>): Promise<T> {
    const cached = this.get(key);
    if (cached !== undefined) return cached;

    const pending = this.inFlight.get(key);
    if (pending) return await pending;

    const promise = compute().then((val) => {
      this.set(key, val);
      return val;
    });

    this.inFlight.set(key, promise);
    try {
      return await promise;
    } finally {
      this.inFlight.delete(key);
    }
  }
}

const civicGuideCache = new SimpleTtlCache<{
  summaryText: string;
  groundingLinks: GroundingLink[];
  generatedAt: string;
  dateIso: string;
}>(8 * 60 * 1000, 50);

const sectorDemandCache = new SimpleTtlCache<{
  summaryText: string;
  stats: {
    totalRecords: number;
    demandas: number;
    capacidades: number;
    contatosDiretos: number;
    urgentes: number;
  };
  generatedAt: string;
}>(5 * 60 * 1000, 40);

const githubRepoCache = new SimpleTtlCache<Record<string, unknown>>(2 * 60 * 1000, 30);

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '2mb' }));

  app.use('/api/interaction', (req: Request, res: Response, next) => {
    res.header('Access-Control-Allow-Origin', '*');
    res.header('Access-Control-Allow-Methods', 'POST, OPTIONS');
    res.header('Access-Control-Allow-Headers', 'Content-Type');
    if (req.method === 'OPTIONS') {
      res.sendStatus(204);
      return;
    }
    next();
  });

  app.post('/api/interaction', async (req: Request, res: Response) => {
    try {
      const body = req.body as InteractionRequestBody;
      const input = typeof body.input === 'string' ? body.input.trim() : '';
      if (!input) {
        res.status(400).json({ error: 'A mensagem não pode estar vazia.' });
        return;
      }

      const ai = getGenAIClient();
      const thinkingLevel = normalizeMagnosThinkingLevel(body.thinkingLevel, 'medium');

      const requestedMode: ServerStructuredMode =
        body.structuredMode === 'emergencia_tje'
          ? 'emergencia_tje'
          : body.structuredMode === 'saude_seguranca'
          ? 'saude_seguranca'
          : body.structuredMode === 'atlas_maps'
          ? 'atlas_maps'
          : 'padrao';

      const useGoogleMaps = requestedMode === 'atlas_maps' || Boolean(body.tools?.googleMaps);

      const requestedDomain =
        typeof body.healthSecurityContext?.domain === 'string'
          ? body.healthSecurityContext.domain
          : undefined;

      const tjeCheck =
        requestedMode === 'emergencia_tje'
          ? validateTjeAuthorizationPayload(body.tjeAuthorization, requestedDomain)
          : { valid: false };

      if (requestedMode === 'emergencia_tje' && !tjeCheck.valid) {
        res.status(403).json({
          error:
            tjeCheck.reason ||
            'Autorização do TJE válida é obrigatória para usar o chatbot em modo de emergência.',
        });
        return;
      }

      const structuredAppendix =
        requestedMode === 'atlas_maps'
          ? buildAtlasMapsAppendix(body.atlasContext)
          : buildStructuredHealthSecurityAppendix(
              requestedMode,
              tjeCheck,
              body.healthSecurityContext
            );

      const ragScope: 'padrao' | 'chatbot' =
        body.rag?.scope === 'padrao' || body.rag?.scope === 'chatbot'
          ? body.rag.scope
          : requestedMode === 'padrao'
          ? 'padrao'
          : 'chatbot';

      const requestedRagAgentIds = Array.isArray(body.rag?.agentIds)
        ? body.rag.agentIds.filter((id): id is string => typeof id === 'string' && id.trim().length > 0)
        : undefined;
      const customRagAgents = Array.isArray(body.rag?.agents)
        ? (body.rag.agents as ServerRagAgent[])
        : undefined;
      const customRagDocs = Array.isArray(body.rag?.documents)
        ? (body.rag.documents as ServerRagDocument[])
        : undefined;

      const shouldRunRag =
        Boolean(body.rag?.enabled) &&
        ((requestedRagAgentIds && requestedRagAgentIds.length > 0) ||
          (customRagAgents && customRagAgents.length > 0) ||
          (customRagDocs && customRagDocs.length > 0));

      let ragCitations: RagCitationResult[] = [];
      let ragAppendix = '';
      let ragUsedEmbeddings = false;

      if (shouldRunRag) {
        const ragResult = await retrieveRagContext({
          query: input,
          scope: ragScope,
          agentIds: requestedRagAgentIds,
          topK:
            typeof body.rag?.topK === 'number' && Number.isFinite(body.rag.topK)
              ? body.rag.topK
              : 4,
          useEmbeddings: body.rag?.useEmbeddings !== false,
          customAgents: customRagAgents,
          customDocuments: customRagDocs,
          ai,
          withRetry,
        });
        ragCitations = ragResult.citations;
        ragUsedEmbeddings = ragResult.usedEmbeddings;
        ragAppendix = buildRagSystemAppendix(
          ragResult.consultedAgents,
          ragResult.citations,
          ragScope
        );
      }

      const useAnalyticalBase =
        body.analyticalBaseEnabled !== false &&
        Boolean(body.analyticsSnapshot && typeof body.analyticsSnapshot === 'object');
      const analyticalAppendix = useAnalyticalBase
        ? buildAnalyticalPromptAppendix(
            computeAnalyticalSummary(body.analyticsSnapshot),
            thinkingLevel,
            body.analyticsSnapshot
          )
        : '';

      const baseSystemInstruction =
        typeof body.systemInstruction === 'string' ? body.systemInstruction.trim() : '';
      const effectiveSystemInstruction = [
        baseSystemInstruction,
        structuredAppendix,
        analyticalAppendix,
        ragAppendix,
      ]
        .filter(Boolean)
        .join('\n\n');

      if (useGoogleMaps) {
        const historyTurns: HistoryTurn[] = Array.isArray(body.history)
          ? body.history
              .filter(
                (item): item is HistoryTurn =>
                  typeof item === 'object' &&
                  item !== null &&
                  ((item as HistoryTurn).role === 'user' || (item as HistoryTurn).role === 'model') &&
                  typeof (item as HistoryTurn).text === 'string' &&
                  (item as HistoryTurn).text.trim().length > 0
              )
              .slice(-12)
          : [];

        const contents = [
          ...historyTurns.map((turn) => ({
            role: turn.role,
            parts: [{ text: turn.text }],
          })),
          {
            role: 'user' as const,
            parts: [{ text: input }],
          },
        ];

        const config: Record<string, unknown> = {
          tools: [{ googleMaps: {} }],
          thinkingConfig: {
            thinkingLevel: mapThinkingLevel(thinkingLevel),
          },
        };

        if (effectiveSystemInstruction) {
          config.systemInstruction = effectiveSystemInstruction;
        }

        const lat = body.location?.latitude;
        const lng = body.location?.longitude;
        if (typeof lat === 'number' && typeof lng === 'number' && Number.isFinite(lat) && Number.isFinite(lng)) {
          config.toolConfig = {
            retrievalConfig: {
              latLng: {
                latitude: lat,
                longitude: lng,
              },
            },
          };
        }

        const response = await withRetry(() =>
          ai.models.generateContent({
            model: MODEL_NAME,
            contents,
            config: config as Parameters<typeof ai.models.generateContent>[0]['config'],
          })
        );

        const candidate = response.candidates?.[0];
        const groundingChunks = candidate?.groundingMetadata?.groundingChunks;
        const groundingLinks = extractGroundingLinks(groundingChunks);
        const usageMeta = response.usageMetadata;

        res.json({
          outputText: response.text ?? '',
          steps: [],
          groundingLinks,
          ragCitations,
          ragUsedEmbeddings,
          thinkingLevel,
          structuredMode: requestedMode,
          tjeVerified: requestedMode === 'emergencia_tje' && tjeCheck.valid,
          usage: usageMeta?.totalTokenCount
            ? {
                total_tokens: usageMeta.totalTokenCount,
                input_tokens: usageMeta.promptTokenCount,
                output_tokens: usageMeta.candidatesTokenCount,
              }
            : null,
        });
        return;
      }

      const tools: Array<{ type: string }> = [];
      if (body.tools?.codeExecution) {
        tools.push({ type: 'code_execution' });
      }
      if (body.tools?.googleSearch) {
        tools.push({ type: 'google_search' });
      }
      if (body.tools?.urlContext) {
        tools.push({ type: 'url_context' });
      }

      const requestParams: Record<string, unknown> = {
        model: MODEL_NAME,
        input,
      };

      if (effectiveSystemInstruction) {
        requestParams.system_instruction = effectiveSystemInstruction;
      }

      if (typeof body.previousInteractionId === 'string' && body.previousInteractionId.trim()) {
        requestParams.previous_interaction_id = body.previousInteractionId.trim();
      }

      if (tools.length > 0) {
        requestParams.tools = tools;
      }

      if (VALID_THINKING_LEVELS.has(thinkingLevel)) {
        requestParams.generation_config = {
          thinking_level: thinkingLevel,
        };
      }

      const interaction = await withRetry(() =>
        ai.interactions.create(requestParams as Parameters<typeof ai.interactions.create>[0])
      );
      const interactionObj = interaction as unknown as Record<string, unknown>;
      const steps = Array.isArray(interactionObj.steps) ? interactionObj.steps : [];

      const outputText =
        typeof interactionObj.output_text === 'string' && interactionObj.output_text.trim()
          ? interactionObj.output_text
          : extractTextFromSteps(steps);

      const formattedSteps = formatStepsForClient(steps);

      res.json({
        id: typeof interactionObj.id === 'string' ? interactionObj.id : undefined,
        outputText,
        steps: formattedSteps,
        groundingLinks: [],
        ragCitations,
        ragUsedEmbeddings,
        thinkingLevel,
        structuredMode: requestedMode,
        tjeVerified: requestedMode === 'emergencia_tje' && tjeCheck.valid,
        usage: interactionObj.usage ?? null,
      });
    } catch (err: unknown) {
      sendGeminiErrorResponse(res, err, 'Erro ao comunicar com a API do Gemini.');
    }
  });

  app.use('/api/rag', (req: Request, res: Response, next) => {
    res.header('Access-Control-Allow-Origin', '*');
    res.header('Access-Control-Allow-Methods', 'GET, POST, DELETE, OPTIONS');
    res.header('Access-Control-Allow-Headers', 'Content-Type, Authorization');
    if (req.method === 'OPTIONS') {
      res.sendStatus(204);
      return;
    }
    next();
  });

  app.get('/api/rag/agents', (req: Request, res: Response) => {
    const includeDocs = req.query.includeDocs === '1' || req.query.includeDocs === 'true';
    const agentId = typeof req.query.agentId === 'string' ? req.query.agentId.trim() : undefined;
    const agents = listServerRagAgents();
    const docs = listServerRagDocuments(agentId);
    res.json({
      agents,
      documentsCount: docs.length,
      documents: includeDocs ? docs : undefined,
      endpoints: {
        agents: '/api/rag/agents',
        index: '/api/rag/index',
        query: '/api/rag/query',
        chat: '/api/rag/chat',
        interaction: '/api/interaction',
      },
    });
  });

  app.post('/api/rag/agents', async (req: Request, res: Response) => {
    try {
      const body = (req.body ?? {}) as {
        agent?: Partial<ServerRagAgent>;
        documents?: Array<Partial<ServerRagDocument>>;
        embedImmediately?: boolean;
      };

      const rawAgent = body.agent;
      if (!rawAgent || typeof rawAgent.name !== 'string' || !rawAgent.name.trim()) {
        res.status(400).json({ error: 'Informe agent.name válido para registrar o agente RAG.' });
        return;
      }

      const agentId =
        typeof rawAgent.id === 'string' && rawAgent.id.trim()
          ? rawAgent.id.trim()
          : `agent-${crypto.randomUUID().slice(0, 8)}`;

      const normalizedDocs = Array.isArray(body.documents)
        ? body.documents
            .filter(
              (d): d is Partial<ServerRagDocument> & { title: string; content: string } =>
                Boolean(
                  d &&
                    typeof d.title === 'string' &&
                    d.title.trim() &&
                    typeof d.content === 'string' &&
                    d.content.trim()
                )
            )
            .map((d) => ({
              id:
                typeof d.id === 'string' && d.id.trim()
                  ? d.id.trim()
                  : `doc-${crypto.randomUUID().slice(0, 8)}`,
              title: d.title,
              category: d.category || 'Base RAG',
              content: d.content,
              sourceKind: d.sourceKind || 'api',
            }))
        : undefined;

      const saved = upsertServerRagAgent(
        {
          id: agentId,
          name: rawAgent.name,
          description: rawAgent.description,
          roleInstruction: rawAgent.roleInstruction,
          targetScope: rawAgent.targetScope,
          enabled: rawAgent.enabled,
          isStarter: rawAgent.isStarter,
        },
        normalizedDocs
      );

      let embeddedChunks = 0;
      let usedEmbeddings = false;
      if (body.embedImmediately && saved.documents.length > 0) {
        const chunkTexts: string[] = [];
        for (const doc of saved.documents) {
          for (const piece of chunkDocumentText(doc.content, 680, 110)) {
            chunkTexts.push(`${doc.title} (${doc.category})\n${piece}`);
          }
        }
        if (chunkTexts.length > 0) {
          const ai = getGenAIClient();
          const embedRes = await embedTextsBatch(ai, chunkTexts.slice(0, 24), withRetry);
          usedEmbeddings = embedRes.usedModel;
          embeddedChunks = embedRes.vectors.filter(Boolean).length;
        }
      }

      res.json({
        agent: saved.agent,
        documents: saved.documents,
        usedEmbeddings,
        embeddedChunks,
      });
    } catch (err: unknown) {
      sendGeminiErrorResponse(res, err, 'Erro ao registrar agente RAG na API.');
    }
  });

  app.delete('/api/rag/agents/:agentId', (req: Request, res: Response) => {
    const agentId = typeof req.params.agentId === 'string' ? req.params.agentId.trim() : '';
    if (!agentId) {
      res.status(400).json({ error: 'Identificador do agente ausente.' });
      return;
    }
    const deleted = deleteServerRagAgent(agentId);
    if (!deleted) {
      res.status(404).json({ error: 'Agente RAG não encontrado no servidor.' });
      return;
    }
    res.json({ deleted: true, agentId });
  });

  app.post('/api/rag/index', async (req: Request, res: Response) => {
    try {
      const body = (req.body ?? {}) as {
        agentId?: unknown;
        docId?: unknown;
        title?: unknown;
        category?: unknown;
        content?: unknown;
        generateEmbeddings?: unknown;
        saveToAgent?: unknown;
      };

      const content = typeof body.content === 'string' ? body.content.trim() : '';
      const title =
        typeof body.title === 'string' && body.title.trim()
          ? body.title.trim().slice(0, 160)
          : 'Documento RAG';
      const category =
        typeof body.category === 'string' && body.category.trim()
          ? body.category.trim().slice(0, 80)
          : 'Conhecimento';

      if (!content) {
        res.status(400).json({ error: 'Informe o conteúdo textual para indexação RAG.' });
        return;
      }

      const chunks = chunkDocumentText(content, 680, 110);
      let usedEmbeddings = false;
      let warning: string | undefined;
      let embeddedFlags: boolean[] = chunks.map(() => false);

      if (body.generateEmbeddings !== false && chunks.length > 0) {
        const ai = getGenAIClient();
        const embedRes = await embedTextsBatch(
          ai,
          chunks.map((c) => `${title} (${category})\n${c}`),
          withRetry
        );
        usedEmbeddings = embedRes.usedModel;
        warning = embedRes.warning;
        embeddedFlags = embedRes.vectors.map((v) => Array.isArray(v) && v.length > 0);
      }

      if (body.saveToAgent && typeof body.agentId === 'string' && body.agentId.trim()) {
        const existingAgent =
          listServerRagAgents().find((a) => a.id === body.agentId) ?? {
            id: body.agentId.trim(),
            name: 'Agente RAG API',
          };
        upsertServerRagAgent(existingAgent, [
          {
            id:
              typeof body.docId === 'string' && body.docId.trim()
                ? body.docId.trim()
                : `doc-${crypto.randomUUID().slice(0, 8)}`,
            title,
            category,
            content,
            sourceKind: 'api',
          },
        ]);
      }

      res.json({
        title,
        category,
        chunkCount: chunks.length,
        embeddingModel: 'gemini-embedding-2',
        usedEmbeddings,
        warning,
        chunks: chunks.map((text, idx) => ({
          index: idx,
          chars: text.length,
          embedded: embeddedFlags[idx],
          preview: text.slice(0, 220),
        })),
      });
    } catch (err: unknown) {
      sendGeminiErrorResponse(res, err, 'Erro ao indexar documento para RAG.');
    }
  });

  app.post('/api/rag/query', async (req: Request, res: Response) => {
    try {
      const body = (req.body ?? {}) as {
        query?: unknown;
        input?: unknown;
        scope?: unknown;
        agentIds?: unknown;
        topK?: unknown;
        useEmbeddings?: unknown;
        agents?: unknown;
        documents?: unknown;
      };

      const query =
        typeof body.query === 'string' && body.query.trim()
          ? body.query.trim()
          : typeof body.input === 'string'
          ? body.input.trim()
          : '';

      if (!query) {
        res.status(400).json({ error: 'Informe o campo query para consultar os agentes RAG.' });
        return;
      }

      const scope =
        body.scope === 'padrao' || body.scope === 'chatbot' ? body.scope : 'ambos';
      const agentIds = Array.isArray(body.agentIds)
        ? body.agentIds.filter((id): id is string => typeof id === 'string' && id.trim().length > 0)
        : undefined;

      const ai = body.useEmbeddings !== false ? getGenAIClient() : undefined;

      const ragRes = await retrieveRagContext({
        query,
        scope,
        agentIds,
        topK:
          typeof body.topK === 'number' && Number.isFinite(body.topK)
            ? body.topK
            : 4,
        useEmbeddings: body.useEmbeddings !== false,
        customAgents: Array.isArray(body.agents) ? (body.agents as ServerRagAgent[]) : undefined,
        customDocuments: Array.isArray(body.documents)
          ? (body.documents as ServerRagDocument[])
          : undefined,
        ai,
        withRetry,
      });

      res.json({
        query,
        scope,
        citations: ragRes.citations,
        consultedAgents: ragRes.consultedAgents,
        totalChunksSearched: ragRes.totalChunksSearched,
        usedEmbeddings: ragRes.usedEmbeddings,
        embeddingWarning: ragRes.embeddingWarning,
      });
    } catch (err: unknown) {
      sendGeminiErrorResponse(res, err, 'Erro ao consultar agentes RAG.');
    }
  });

  app.post('/api/rag/chat', async (req: Request, res: Response) => {
    try {
      const body = (req.body ?? {}) as {
        query?: unknown;
        input?: unknown;
        mode?: unknown;
        agentIds?: unknown;
        topK?: unknown;
        useEmbeddings?: unknown;
        agents?: unknown;
        documents?: unknown;
        systemInstruction?: unknown;
        history?: unknown;
        previousInteractionId?: unknown;
        thinkingLevel?: unknown;
        analyticalBaseEnabled?: boolean;
        analyticsSnapshot?: AnalyticalSnapshotInput;
      };

      const userQuery =
        typeof body.input === 'string' && body.input.trim()
          ? body.input.trim()
          : typeof body.query === 'string'
          ? body.query.trim()
          : '';

      if (!userQuery) {
        res.status(400).json({ error: 'Informe input ou query para conversar com os agentes RAG.' });
        return;
      }

      const mode: 'padrao' | 'chatbot' = body.mode === 'chatbot' ? 'chatbot' : 'padrao';
      const thinkingLevel = normalizeMagnosThinkingLevel(body.thinkingLevel, 'medium');

      const ai = getGenAIClient();
      const agentIds = Array.isArray(body.agentIds)
        ? body.agentIds.filter((id): id is string => typeof id === 'string' && id.trim().length > 0)
        : undefined;

      const ragRes = await retrieveRagContext({
        query: userQuery,
        scope: mode,
        agentIds,
        topK:
          typeof body.topK === 'number' && Number.isFinite(body.topK)
            ? body.topK
            : 4,
        useEmbeddings: body.useEmbeddings !== false,
        customAgents: Array.isArray(body.agents) ? (body.agents as ServerRagAgent[]) : undefined,
        customDocuments: Array.isArray(body.documents)
          ? (body.documents as ServerRagDocument[])
          : undefined,
        ai,
        withRetry,
      });

      const ragAppendix = buildRagSystemAppendix(ragRes.consultedAgents, ragRes.citations, mode);
      const analyticalAppendix =
        body.analyticalBaseEnabled !== false &&
        body.analyticsSnapshot &&
        typeof body.analyticsSnapshot === 'object'
          ? buildAnalyticalPromptAppendix(
              computeAnalyticalSummary(body.analyticsSnapshot),
              thinkingLevel,
              body.analyticsSnapshot
            )
          : '';
      const baseInstruction =
        typeof body.systemInstruction === 'string' && body.systemInstruction.trim()
          ? body.systemInstruction.trim()
          : mode === 'chatbot'
          ? 'Você é o Chatbot API da plataforma IAI Magnos (Gemini). Responda em português do Brasil com objetividade, zero propaganda e fidelidade às fontes RAG e Base Analítica.'
          : 'Você é a IAI Magnos na Conversa Padrão com agentes RAG e Base Analítica integrados. Responda em português do Brasil de forma natural, útil e fundamentada nos dados recuperados.';

      const effectiveSystemInstruction = [baseInstruction, analyticalAppendix, ragAppendix]
        .filter(Boolean)
        .join('\n\n');

      const historyTurns: HistoryTurn[] = Array.isArray(body.history)
        ? body.history
            .filter(
              (item): item is HistoryTurn =>
                typeof item === 'object' &&
                item !== null &&
                ((item as HistoryTurn).role === 'user' || (item as HistoryTurn).role === 'model') &&
                typeof (item as HistoryTurn).text === 'string' &&
                (item as HistoryTurn).text.trim().length > 0
            )
            .slice(-12)
        : [];

      if (historyTurns.length > 0) {
        const contents = [
          ...historyTurns.map((t) => ({ role: t.role, parts: [{ text: t.text }] })),
          { role: 'user' as const, parts: [{ text: userQuery }] },
        ];
        const response = await withRetry(() =>
          ai.models.generateContent({
            model: MODEL_NAME,
            contents,
            config: {
              systemInstruction: effectiveSystemInstruction,
              thinkingConfig: {
                thinkingLevel: mapThinkingLevel(thinkingLevel),
              },
            },
          })
        );
        const usageMeta = response.usageMetadata;
        res.json({
          mode,
          thinkingLevel,
          outputText: response.text ?? '',
          citations: ragRes.citations,
          consultedAgents: ragRes.consultedAgents,
          totalChunksSearched: ragRes.totalChunksSearched,
          usedEmbeddings: ragRes.usedEmbeddings,
          embeddingWarning: ragRes.embeddingWarning,
          usage: usageMeta?.totalTokenCount
            ? {
                total_tokens: usageMeta.totalTokenCount,
                input_tokens: usageMeta.promptTokenCount,
                output_tokens: usageMeta.candidatesTokenCount,
              }
            : null,
        });
        return;
      }

      const interactionParams: Record<string, unknown> = {
        model: MODEL_NAME,
        input: userQuery,
        system_instruction: effectiveSystemInstruction,
        generation_config: {
          thinking_level: thinkingLevel,
        },
      };
      if (typeof body.previousInteractionId === 'string' && body.previousInteractionId.trim()) {
        interactionParams.previous_interaction_id = body.previousInteractionId.trim();
      }

      const interaction = await withRetry(() =>
        ai.interactions.create(interactionParams as Parameters<typeof ai.interactions.create>[0])
      );
      const interactionObj = interaction as unknown as Record<string, unknown>;
      const steps = Array.isArray(interactionObj.steps) ? interactionObj.steps : [];
      const outputText =
        typeof interactionObj.output_text === 'string' && interactionObj.output_text.trim()
          ? interactionObj.output_text
          : extractTextFromSteps(steps);

      res.json({
        id: typeof interactionObj.id === 'string' ? interactionObj.id : undefined,
        mode,
        thinkingLevel,
        outputText,
        citations: ragRes.citations,
        consultedAgents: ragRes.consultedAgents,
        totalChunksSearched: ragRes.totalChunksSearched,
        usedEmbeddings: ragRes.usedEmbeddings,
        embeddingWarning: ragRes.embeddingWarning,
        usage: interactionObj.usage ?? null,
      });
    } catch (err: unknown) {
      sendGeminiErrorResponse(res, err, 'Erro ao executar conversa via API RAG.');
    }
  });

  const analyticalQueryCache = new SimpleTtlCache<{
    answer: string;
    model: 'gemini-4-hydrogen';
    reasoningLevel: 'low' | 'medium';
    reasoningReason: string;
    summary: AnalyticalSummaryReport;
    usage: { total_tokens?: number; input_tokens?: number; output_tokens?: number } | null;
  }>(4 * 60 * 1000, 45);

  app.use('/api/analytics', (req: Request, res: Response, next) => {
    res.header('Access-Control-Allow-Origin', '*');
    res.header('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
    res.header('Access-Control-Allow-Headers', 'Content-Type');
    if (req.method === 'OPTIONS') {
      res.sendStatus(204);
      return;
    }
    next();
  });

  app.get('/api/analytics/summary', (_req: Request, res: Response) => {
    const ragDocs = listServerRagDocuments();
    const summary = computeAnalyticalSummary({
      ragDocuments: ragDocs,
    });
    res.json(summary);
  });

  app.post('/api/analytics/summary', (req: Request, res: Response) => {
    const body = (req.body ?? {}) as { snapshot?: AnalyticalSnapshotInput };
    const snapshot = body.snapshot && typeof body.snapshot === 'object' ? body.snapshot : {};
    const serverRagDocs = listServerRagDocuments();
    const mergedDocs = Array.isArray(snapshot.ragDocuments)
      ? snapshot.ragDocuments
      : serverRagDocs;
    const summary = computeAnalyticalSummary({
      ...snapshot,
      ragDocuments: mergedDocs,
    });
    res.json(summary);
  });

  app.post('/api/analytics/query', async (req: Request, res: Response) => {
    try {
      const body = (req.body ?? {}) as {
        question?: unknown;
        reasoningMode?: unknown;
        snapshot?: AnalyticalSnapshotInput;
      };

      const question = typeof body.question === 'string' ? body.question.trim() : '';
      if (!question) {
        res.status(400).json({ error: 'Informe uma pergunta analítica para consultar a Base Analítica.' });
        return;
      }

      const requestedMode: AnalyticalReasoningMode =
        body.reasoningMode === 'low' || body.reasoningMode === 'medium'
          ? body.reasoningMode
          : 'auto';
      const calibration = calibrateAnalyticalReasoningLevel(question, requestedMode);

      const snapshot = body.snapshot && typeof body.snapshot === 'object' ? body.snapshot : {};
      const mergedDocs = Array.isArray(snapshot.ragDocuments)
        ? snapshot.ragDocuments
        : listServerRagDocuments();
      const effectiveSnapshot: AnalyticalSnapshotInput = {
        ...snapshot,
        ragDocuments: mergedDocs,
      };
      const summary = computeAnalyticalSummary(effectiveSnapshot);
      const analyticalAppendix = buildAnalyticalPromptAppendix(
        summary,
        calibration.level,
        effectiveSnapshot
      );

      const cacheKey = crypto
        .createHash('sha256')
        .update(JSON.stringify({ q: question.toLowerCase(), lvl: calibration.level, fp: summary.fingerprint }))
        .digest('hex');

      const result = await analyticalQueryCache.getOrCompute(cacheKey, async () => {
        const ai = getGenAIClient();
        const response = await withRetry(() =>
          ai.models.generateContent({
            model: MODEL_NAME,
            contents: question,
            config: {
              systemInstruction: [
                'Você é a IA Magnos (pertencente ao ecossistema Gemini), operando em modo analítico de dados em português do Brasil.',
                'Regras: responda apenas com números, percentuais, matrizes e fatos verificáveis na Base Analítica de Dados fornecida abaixo, sem propaganda e sem inventar registros ausentes.',
                analyticalAppendix,
              ].join('\n\n'),
              thinkingConfig: {
                thinkingLevel: mapThinkingLevel(calibration.level),
              },
            },
          })
        );

        const usageMeta = response.usageMetadata;
        return {
          answer: (response.text ?? '').trim() || '(Sem resposta analítica do modelo)',
          model: MODEL_NAME as 'gemini-4-hydrogen',
          reasoningLevel: calibration.level,
          reasoningReason: calibration.reason,
          summary,
          usage: usageMeta?.totalTokenCount
            ? {
                total_tokens: usageMeta.totalTokenCount,
                input_tokens: usageMeta.promptTokenCount,
                output_tokens: usageMeta.candidatesTokenCount,
              }
            : null,
        };
      });

      res.json(result);
    } catch (err: unknown) {
      sendGeminiErrorResponse(res, err, 'Erro ao processar consulta na Base Analítica de Dados.');
    }
  });

  app.post('/api/civic-cultural-guide', async (req: Request, res: Response) => {
    try {
      const body = (req.body ?? {}) as {
        region?: unknown;
        focus?: unknown;
        dateIso?: unknown;
        query?: unknown;
        useMaps?: unknown;
        location?: { latitude?: unknown; longitude?: unknown };
      };

      const ai = getGenAIClient();
      const region = typeof body.region === 'string' ? body.region.trim() : '';
      const focus =
        body.focus === 'orgaos_publicos' || body.focus === 'cultural' ? body.focus : 'todas';
      const dateIso =
        typeof body.dateIso === 'string' && body.dateIso.trim()
          ? body.dateIso.trim()
          : new Date().toISOString().slice(0, 10);
      const customQuery = typeof body.query === 'string' ? body.query.trim() : '';
      const includeMapsGrounding = body.useMaps !== false;

      const lat = body.location?.latitude;
      const lng = body.location?.longitude;
      const hasCoords =
        typeof lat === 'number' &&
        typeof lng === 'number' &&
        Number.isFinite(lat) &&
        Number.isFinite(lng);

      const locationContext = region
        ? `na região/cidade de "${region}" (Brasil)`
        : hasCoords
          ? `próximo às coordenadas (${(lat as number).toFixed(4)}, ${(lng as number).toFixed(4)}) no Brasil`
          : 'no Brasil (principais capitais e programas nacionais/estaduais)';

      const focusInstruction =
        focus === 'orgaos_publicos'
          ? 'Foque em atividades, mutirões e serviços de órgãos públicos (Poupatempo/SAC, Defensoria Pública, CRAS, UBS/vacinação, SINE, Procon, Receita Federal).'
          : focus === 'cultural'
            ? 'Foque em atividades culturais gratuitas ou populares (museus, bibliotecas, teatros, centros culturais, exposições, música e cinema).'
            : 'Inclua tanto atividades e atendimentos de órgãos públicos quanto atividades culturais abertas ao público.';

      const webPrompt = [
        `Data de referência: ${dateIso}.`,
        `Pesquise e organize em português do Brasil ${locationContext}.`,
        focusInstruction,
        customQuery ? `Tema específico solicitado pelo usuário: "${customQuery}".` : '',
        'Estruture a resposta de forma objetiva em 3 blocos curtos:',
        '1. Dica de Evento do Dia (1 destaque principal para hoje com local/órgão, horário típico ou como conferir e por que vale participar).',
        '2. Atividades de Órgãos Públicos (até 3 serviços ou mutirões úteis em andamento).',
        '3. Atividades Culturais (até 3 opções culturais abertas ou gratuitas).',
        'Não invente horários ou endereços específicos que não constem nas fontes encontradas; quando variar por unidade, indique como confirmar no portal oficial.',
      ]
        .filter(Boolean)
        .join('\n');

      const mapsPrompt = [
        `Data de referência: ${dateIso}.`,
        `Via Google Maps em tempo real, liste locais reais ${locationContext}.`,
        focus === 'orgaos_publicos'
          ? 'Busque órgãos públicos próximos (Prefeitura, Poupatempo/SAC, CRAS, Defensoria Pública, UBS, Procon, SINE) com endereço e avaliação quando disponível.'
          : focus === 'cultural'
            ? 'Busque espaços culturais ativos próximos (museus, bibliotecas públicas, centros culturais, teatros, galerias e espaços de eventos) com endereço e avaliação.'
            : 'Busque principais órgãos públicos de atendimento ao cidadão e espaços culturais ativos próximos com endereço.',
        customQuery ? `Priorize resultados relacionados a: "${customQuery}".` : '',
      ]
        .filter(Boolean)
        .join('\n');

      const cacheKey = [
        region.toLowerCase(),
        focus,
        dateIso,
        customQuery.toLowerCase(),
        includeMapsGrounding ? 'maps1' : 'maps0',
        hasCoords ? `${(lat as number).toFixed(2)},${(lng as number).toFixed(2)}` : 'nocoords',
      ].join('|');

      const result = await civicGuideCache.getOrCompute(cacheKey, async () => {
        let webSettledValue: Awaited<ReturnType<typeof ai.models.generateContent>> | null = null;
        let webFailure: unknown = null;
        try {
          webSettledValue = await withRetry(() =>
            ai.models.generateContent({
              model: MODEL_NAME,
              contents: webPrompt,
              config: {
                tools: [{ googleSearch: {} }],
                thinkingConfig: {
                  thinkingLevel: ThinkingLevel.LOW,
                },
              },
            })
          );
        } catch (err) {
          webFailure = err;
        }

        let mapsSettledValue: Awaited<ReturnType<typeof ai.models.generateContent>> | null = null;
        let mapsFailure: unknown = null;
        if (includeMapsGrounding) {
          const webDetails = webFailure ? extractApiErrorDetails(webFailure) : null;
          if (!webDetails?.isRateLimit) {
            try {
              const mapsConfig: Record<string, unknown> = {
                tools: [{ googleMaps: {} }],
                thinkingConfig: {
                  thinkingLevel: ThinkingLevel.LOW,
                },
              };
              if (hasCoords) {
                mapsConfig.toolConfig = {
                  retrievalConfig: {
                    latLng: {
                      latitude: lat as number,
                      longitude: lng as number,
                    },
                  },
                };
              }

              mapsSettledValue = await withRetry(() =>
                ai.models.generateContent({
                  model: MODEL_NAME,
                  contents: mapsPrompt,
                  config: mapsConfig as Parameters<typeof ai.models.generateContent>[0]['config'],
                })
              );
            } catch (err) {
              mapsFailure = err;
            }
          } else {
            mapsFailure = webFailure;
          }
        }

        if (!webSettledValue && !mapsSettledValue) {
          throw webFailure ?? mapsFailure ?? new Error('Não foi possível consultar a agenda regional.');
        }

        const webLinks = webSettledValue
          ? extractGroundingLinks(webSettledValue.candidates?.[0]?.groundingMetadata?.groundingChunks)
          : [];
        const mapsLinks = mapsSettledValue
          ? extractGroundingLinks(mapsSettledValue.candidates?.[0]?.groundingMetadata?.groundingChunks)
          : [];

        const seenUris = new Set<string>();
        const groundingLinks: GroundingLink[] = [];
        for (const link of [...mapsLinks, ...webLinks]) {
          if (!seenUris.has(link.uri)) {
            seenUris.add(link.uri);
            groundingLinks.push(link);
          }
        }

        const webText = webSettledValue ? (webSettledValue.text ?? '').trim() : '';
        const mapsText = mapsSettledValue ? (mapsSettledValue.text ?? '').trim() : '';

        const combinedText = [
          webText,
          mapsText ? `--- Locais verificados no Google Maps (tempo real) ---\n${mapsText}` : '',
        ]
          .filter(Boolean)
          .join('\n\n');

        return {
          summaryText: combinedText,
          groundingLinks,
          generatedAt: new Date().toISOString(),
          dateIso,
        };
      });

      res.json(result);
    } catch (err: unknown) {
      sendGeminiErrorResponse(
        res,
        err,
        'Erro ao buscar agenda de órgãos públicos e eventos culturais.'
      );
    }
  });

  app.post('/api/sector-demand-summary', async (req: Request, res: Response) => {
    try {
      const body = (req.body ?? {}) as {
        networkName?: unknown;
        ramo?: unknown;
        setor?: unknown;
        region?: unknown;
        records?: unknown;
      };

      const rawRecords = Array.isArray(body.records) ? body.records : [];
      if (rawRecords.length === 0) {
        res.status(400).json({
          error: 'Selecione ou cadastre ao menos 1 registro empresarial no setor para gerar o resumo de demanda.',
        });
        return;
      }

      const sanitized = rawRecords
        .slice(0, 60)
        .map((item) => {
          const r = (item ?? {}) as Record<string, unknown>;
          return {
            entityName: typeof r.entityName === 'string' ? r.entityName.trim().slice(0, 140) : 'Entidade',
            recordType:
              r.recordType === 'demanda' || r.recordType === 'capacidade' || r.recordType === 'contato_direto'
                ? r.recordType
                : 'contato_direto',
            itemOrActivity:
              typeof r.itemOrActivity === 'string' ? r.itemOrActivity.trim().slice(0, 400) : '',
            strengtheningGoal:
              typeof r.strengtheningGoal === 'string' ? r.strengtheningGoal.trim().slice(0, 160) : '',
            durationHours:
              typeof r.durationHours === 'number' && Number.isFinite(r.durationHours)
                ? Math.min(120, Math.max(24, Math.round(r.durationHours)))
                : undefined,
            isUrgent: Boolean(r.isUrgent),
            contactPhone: typeof r.contactPhone === 'string' ? r.contactPhone.trim().slice(0, 40) : '',
            contactChannel: typeof r.contactChannel === 'string' ? r.contactChannel.trim().slice(0, 100) : '',
            regionLabel: typeof r.regionLabel === 'string' ? r.regionLabel.trim().slice(0, 100) : '',
          };
        })
        .filter((r) => r.entityName && r.itemOrActivity);

      if (sanitized.length === 0) {
        res.status(400).json({
          error: 'Os registros enviados não contêm dados operacionais suficientes para o resumo.',
        });
        return;
      }

      const networkName =
        typeof body.networkName === 'string' && body.networkName.trim()
          ? body.networkName.trim().slice(0, 120)
          : 'Rede Setorial';
      const ramo =
        typeof body.ramo === 'string' && body.ramo.trim()
          ? body.ramo.trim().slice(0, 60)
          : 'Geral';
      const setor =
        typeof body.setor === 'string' && body.setor.trim()
          ? body.setor.trim().slice(0, 60)
          : 'Operacional';
      const region =
        typeof body.region === 'string' && body.region.trim()
          ? body.region.trim().slice(0, 100)
          : '';

      const stats = {
        totalRecords: sanitized.length,
        demandas: sanitized.filter((r) => r.recordType === 'demanda').length,
        capacidades: sanitized.filter((r) => r.recordType === 'capacidade').length,
        contatosDiretos: sanitized.filter((r) => r.recordType === 'contato_direto').length,
        urgentes: sanitized.filter((r) => r.isUrgent).length,
      };

      const recordsText = sanitized
        .map((r, idx) => {
          const contactParts = [r.contactPhone, r.contactChannel].filter(Boolean).join(' | ');
          const windowPart = r.durationHours ? ` · Prazo ${r.durationHours}h` : '';
          const goalPart = r.strengtheningGoal ? ` — Fortalecimento: ${r.strengtheningGoal}` : '';
          return `${idx + 1}. [${r.recordType.toUpperCase()}${r.isUrgent ? ' · URGÊNCIA' : ''}${windowPart}] ${r.entityName}${
            r.regionLabel ? ` (${r.regionLabel})` : ''
          } — Necessidade/Dados: ${r.itemOrActivity}${goalPart}${
            contactParts ? ` — Contato direto: ${contactParts}` : ''
          }`;
        })
        .join('\n');

      const prompt = [
        `Você é o analista operacional B2B da rede "${networkName}" (Ramo: ${ramo} | Setor: ${setor}${
          region ? ` | Região de referência: ${region}` : ''
        }).`,
        'Analise os registros reais compartilhados abaixo e gere um RESUMO DE DEMANDA DO SETOR objetivo em português do Brasil.',
        'REGRAS OBRIGATÓRIAS:',
        '- PROIBIDO qualquer texto de marketing, propaganda, adjetivos promocionais, descontos ou chamadas comerciais.',
        '- Foque exclusivamente em fatos operacionais, necessidades de produtos/serviços, capacidade disponível, urgências abertas e conexão direta entre contatos.',
        '- Estruture em 4 tópicos curtos e práticos:',
        '  1. Panorama da Demanda no Setor (o que as empresas mais precisam e volumes/padrões observados)',
        '  2. Pontos de Urgência no Setor (itens sinalizados como urgentes ou gargalos imediatos)',
        '  3. Conexões Diretas Compatíveis (quais entidades/contatos podem atender demandas existentes no mesmo ramo/setor)',
        '  4. Próximos Contatos Recomendados (lista direta de contato objetivo para fechamento operacional)',
        '',
        `Estatísticas do recorte: ${stats.totalRecords} registros (${stats.demandas} demandas, ${stats.capacidades} capacidades, ${stats.contatosDiretos} contatos diretos, ${stats.urgentes} em urgência).`,
        '',
        'Registros da base setorial:',
        recordsText,
      ].join('\n');

      const summaryCacheKey = crypto
        .createHash('sha256')
        .update(JSON.stringify({ networkName, ramo, setor, region, sanitized }))
        .digest('hex');

      const summaryResult = await sectorDemandCache.getOrCompute(summaryCacheKey, async () => {
        const ai = getGenAIClient();
        const response = await withRetry(() =>
          ai.models.generateContent({
            model: MODEL_NAME,
            contents: prompt,
            config: {
              thinkingConfig: {
                thinkingLevel: ThinkingLevel.LOW,
              },
            },
          })
        );

        return {
          summaryText: (response.text ?? '').trim(),
          stats,
          generatedAt: new Date().toISOString(),
        };
      });

      res.json(summaryResult);
    } catch (err: unknown) {
      sendGeminiErrorResponse(
        res,
        err,
        'Erro ao gerar resumo de demanda das empresas no setor.'
      );
    }
  });

  async function runGit(cwd: string, args: string[]) {
    return execFileAsync('git', ['-c', `safe.directory=${cwd}`, ...args], { cwd });
  }

  app.get('/api/git/status', async (_req: Request, res: Response) => {
    try {
      const cwd = __dirname;
      let initialized = true;
      let branch = 'main';
      let remoteUrl = '';
      let files: Array<{ status: string; path: string }> = [];

      try {
        const { stdout: branchOut } = await runGit(cwd, [
          'rev-parse',
          '--abbrev-ref',
          'HEAD',
        ]);
        branch = branchOut.trim() || 'main';
      } catch {
        try {
          await runGit(cwd, ['rev-parse', '--git-dir']);
        } catch {
          initialized = false;
        }
      }

      if (initialized) {
        try {
          const { stdout: remoteOut } = await runGit(cwd, [
            'remote',
            'get-url',
            'origin',
          ]);
          remoteUrl = remoteOut.trim();
        } catch {
          remoteUrl = '';
        }

        try {
          const { stdout: statusOut } = await runGit(cwd, ['status', '--short']);
          files = statusOut
            .split('\n')
            .map((line) => line.trimEnd())
            .filter(Boolean)
            .map((line) => ({
              status: line.slice(0, 2).trim() || '??',
              path: line.slice(3).trim(),
            }));
        } catch {
          files = [];
        }
      }

      res.json({ initialized, branch, remoteUrl, files });
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Erro ao consultar status do Git.';
      res.status(500).json({ error: msg });
    }
  });

  app.post('/api/git/remote', async (req: Request, res: Response) => {
    try {
      const rawUrl = typeof req.body?.url === 'string' ? req.body.url.trim() : '';
      const cleanUrl = rawUrl.replace(/\/$/, '');
      const githubRegex =
        /^https:\/\/github\.com\/([a-zA-Z0-9._-]+)\/([a-zA-Z0-9._-]+?)(\.git)?$/;
      if (!githubRegex.test(cleanUrl)) {
        res.status(400).json({
          error:
            'Informe uma URL válida do GitHub (ex: https://github.com/usuario/repositorio).',
        });
        return;
      }

      const cwd = __dirname;
      try {
        await runGit(cwd, ['rev-parse', '--git-dir']);
      } catch {
        await runGit(cwd, ['init']);
        await runGit(cwd, ['branch', '-M', 'main']);
      }

      try {
        await runGit(cwd, ['remote', 'get-url', 'origin']);
        await runGit(cwd, ['remote', 'set-url', 'origin', cleanUrl]);
      } catch {
        await runGit(cwd, ['remote', 'add', 'origin', cleanUrl]);
      }

      await runGit(cwd, ['add', '.']);

      const { stdout: statusOut } = await runGit(cwd, ['status', '--short']);
      const files = statusOut
        .split('\n')
        .map((line) => line.trimEnd())
        .filter(Boolean)
        .map((line) => ({
          status: line.slice(0, 2).trim() || '??',
          path: line.slice(3).trim(),
        }));

      res.json({
        initialized: true,
        branch: 'main',
        remoteUrl: cleanUrl,
        files,
      });
    } catch (err: unknown) {
      const msg =
        err instanceof Error ? err.message : 'Erro ao configurar repositório Git.';
      res.status(500).json({ error: msg });
    }
  });

  app.get('/api/github/repo', async (req: Request, res: Response) => {
    try {
      const rawRepo = typeof req.query.repo === 'string' ? req.query.repo.trim() : '';
      const match = rawRepo.match(
        /^(?:https?:\/\/github\.com\/)?([a-zA-Z0-9._-]+)\/([a-zA-Z0-9._-]+?)(?:\.git|\/.*)?$/
      );
      if (!match) {
        res.status(400).json({
          error: 'Informe no formato usuario/repositorio ou URL do GitHub.',
        });
        return;
      }
      const [, owner, repo] = match;
      const ghKey = `${owner.toLowerCase()}/${repo.toLowerCase()}`;
      const payload = await githubRepoCache.getOrCompute(ghKey, async () => {
        const ghRes = await fetch(`https://api.github.com/repos/${owner}/${repo}`, {
          headers: {
            Accept: 'application/vnd.github+json',
            'User-Agent': 'iai-magnos-studio',
          },
        });
        if (!ghRes.ok) {
          if (ghRes.status === 404) {
            throw Object.assign(
              new Error(
                'Repositório não encontrado ou privado no GitHub. Crie o repositório no GitHub ou verifique o nome.'
              ),
              { status: 404 }
            );
          }
          const isGhRateLimit =
            ghRes.status === 429 ||
            (ghRes.status === 403 && ghRes.headers.get('x-ratelimit-remaining') === '0');
          if (isGhRateLimit) {
            const retryAfter = ghRes.headers.get('retry-after') || '60';
            throw Object.assign(
              new Error(
                `Limite de consultas à API do GitHub atingido (429). Aguarde ${retryAfter}s e tente novamente.`
              ),
              { status: 429 }
            );
          }
          throw Object.assign(new Error(`GitHub API retornou status ${ghRes.status}.`), {
            status: ghRes.status,
          });
        }

        const repoData = (await ghRes.json()) as Record<string, unknown>;
        let rootFiles: Array<{ name: string; type: string; html_url: string }> = [];
        try {
          const contentsRes = await fetch(
            `https://api.github.com/repos/${owner}/${repo}/contents`,
            {
              headers: {
                Accept: 'application/vnd.github+json',
                'User-Agent': 'iai-magnos-studio',
              },
            }
          );
          if (contentsRes.ok) {
            const items = (await contentsRes.json()) as Array<Record<string, unknown>>;
            if (Array.isArray(items)) {
              rootFiles = items.slice(0, 15).map((item) => ({
                name: String(item.name ?? ''),
                type: String(item.type ?? 'file'),
                html_url: String(item.html_url ?? ''),
              }));
            }
          }
        } catch {
          // Repo may be empty
        }

        return {
          fullName: repoData.full_name,
          description: repoData.description,
          htmlUrl: repoData.html_url,
          defaultBranch: repoData.default_branch,
          private: repoData.private,
          stars: repoData.stargazers_count,
          forks: repoData.forks_count,
          updatedAt: repoData.updated_at,
          rootFiles,
        };
      });

      res.json(payload);
    } catch (err: unknown) {
      const errObj = err as { status?: number; message?: string };
      const status =
        typeof errObj?.status === 'number' && errObj.status >= 400 ? errObj.status : 500;
      const msg =
        errObj?.message || (err instanceof Error ? err.message : 'Erro ao consultar GitHub API.');
      res.status(status).json({ error: msg });
    }
  });

  const sendLegalPage = (
    req: Request,
    res: Response,
    docType: 'privacidade' | 'termos' | 'google-docs'
  ) => {
    const forwardedProto = req.get('x-forwarded-proto');
    const proto = forwardedProto ? forwardedProto.split(',')[0].trim() : req.protocol;
    const host = req.get('x-forwarded-host') || req.get('host') || `localhost:${PORT}`;
    const baseUrl = `${proto}://${host}`;
    res.setHeader('Content-Type', 'text/html; charset=utf-8');
    res.send(renderStandaloneLegalHtml(docType, baseUrl));
  };

  app.get(['/privacidade', '/privacy-policy'], (req: Request, res: Response) => {
    sendLegalPage(req, res, 'privacidade');
  });

  app.get(['/termos', '/terms'], (req: Request, res: Response) => {
    sendLegalPage(req, res, 'termos');
  });

  app.get('/google-docs', (req: Request, res: Response) => {
    sendLegalPage(req, res, 'google-docs');
  });

  const httpServer = http.createServer(app);

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        allowedHosts: true,
        ws: { server: httpServer },
        hmr: process.env.DISABLE_HMR === 'true' ? false : { server: httpServer },
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req: Request, res: Response) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(`IAI Magnos server running at http://localhost:${PORT}`);
  });
}

startServer();
