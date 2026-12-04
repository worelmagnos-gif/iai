import 'dotenv/config';
import express from 'express';
import type { Request, Response } from 'express';
import path from 'path';
import { execFile } from 'child_process';
import { promisify } from 'util';
import { fileURLToPath } from 'url';
import { GoogleGenAI, ThinkingLevel } from '@google/genai';

const execFileAsync = promisify(execFile);

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const MODEL_NAME = 'gemini-4-hydrogen';
const VALID_THINKING_LEVELS = new Set(['low', 'medium', 'high', 'xhigh']);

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
  switch (level) {
    case 'low':
      return ThinkingLevel.LOW;
    case 'medium':
      return ThinkingLevel.MEDIUM;
    case 'xhigh':
      return 'XHIGH' as ThinkingLevel;
    case 'high':
    default:
      return ThinkingLevel.HIGH;
  }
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

async function withRetry<T>(fn: () => Promise<T>, maxRetries = 2): Promise<T> {
  let lastError: unknown;
  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    try {
      return await fn();
    } catch (err: unknown) {
      lastError = err;
      const errObj = err as { status?: number };
      const status = errObj?.status;
      const isRetryable = status === 503 || status === 500 || status === 429;
      if (!isRetryable || attempt === maxRetries) {
        throw err;
      }
      const delayMs = 500 * Math.pow(2, attempt);
      await new Promise((resolve) => setTimeout(resolve, delayMs));
    }
  }
  throw lastError;
}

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
      const useGoogleMaps = Boolean(body.tools?.googleMaps);
      const thinkingLevel =
        typeof body.thinkingLevel === 'string' && VALID_THINKING_LEVELS.has(body.thinkingLevel)
          ? body.thinkingLevel
          : 'high';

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

        if (typeof body.systemInstruction === 'string' && body.systemInstruction.trim()) {
          config.systemInstruction = body.systemInstruction.trim();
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

      if (typeof body.systemInstruction === 'string' && body.systemInstruction.trim()) {
        requestParams.system_instruction = body.systemInstruction.trim();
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
        usage: interactionObj.usage ?? null,
      });
    } catch (err: unknown) {
      const errorObj = err as { status?: number; message?: string };
      const status =
        typeof errorObj?.status === 'number' && errorObj.status >= 400 ? errorObj.status : 500;
      const rawMessage = errorObj?.message || 'Erro ao comunicar com a API do Gemini.';

      let friendlyMessage = rawMessage;
      if (
        rawMessage.includes('API_KEY_INVALID') ||
        (status === 400 && rawMessage.includes('API key'))
      ) {
        friendlyMessage =
          'Chave de API inválida. Verifique a configuração em Settings > Secrets.';
      } else if (status === 403 || rawMessage.includes('PERMISSION_DENIED')) {
        friendlyMessage =
          'Permissão negada pela API do Gemini. Verifique sua chave em Settings > Secrets.';
      } else if (status === 429 || rawMessage.includes('RESOURCE_EXHAUSTED')) {
        friendlyMessage =
          'Limite de requisições atingido (429). Aguarde alguns instantes ou verifique sua cota em Settings > Secrets.';
      }

      res.status(status).json({ error: friendlyMessage });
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

      const webPromise = withRetry(() =>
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

      const mapsPromise = includeMapsGrounding
        ? withRetry(() =>
            ai.models.generateContent({
              model: MODEL_NAME,
              contents: mapsPrompt,
              config: mapsConfig as Parameters<typeof ai.models.generateContent>[0]['config'],
            })
          )
        : Promise.resolve(null);

      const [webSettled, mapsSettled] = await Promise.allSettled([webPromise, mapsPromise]);

      if (webSettled.status === 'rejected' && mapsSettled.status === 'rejected') {
        throw webSettled.reason;
      }

      const webLinks =
        webSettled.status === 'fulfilled'
          ? extractGroundingLinks(webSettled.value.candidates?.[0]?.groundingMetadata?.groundingChunks)
          : [];
      const mapsLinks =
        mapsSettled.status === 'fulfilled' && mapsSettled.value
          ? extractGroundingLinks(
              mapsSettled.value.candidates?.[0]?.groundingMetadata?.groundingChunks
            )
          : [];

      const seenUris = new Set<string>();
      const groundingLinks: GroundingLink[] = [];
      for (const link of [...mapsLinks, ...webLinks]) {
        if (!seenUris.has(link.uri)) {
          seenUris.add(link.uri);
          groundingLinks.push(link);
        }
      }

      const webText = webSettled.status === 'fulfilled' ? (webSettled.value.text ?? '').trim() : '';
      const mapsText =
        mapsSettled.status === 'fulfilled' && mapsSettled.value
          ? (mapsSettled.value.text ?? '').trim()
          : '';

      const combinedText = [
        webText,
        mapsText ? `--- Locais verificados no Google Maps (tempo real) ---\n${mapsText}` : '',
      ]
        .filter(Boolean)
        .join('\n\n');

      res.json({
        summaryText: combinedText,
        groundingLinks,
        generatedAt: new Date().toISOString(),
        dateIso,
      });
    } catch (err: unknown) {
      const errorObj = err as { status?: number; message?: string };
      const status =
        typeof errorObj?.status === 'number' && errorObj.status >= 400 ? errorObj.status : 500;
      const rawMessage =
        errorObj?.message || 'Erro ao buscar agenda de órgãos públicos e eventos culturais.';
      res.status(status).json({ error: rawMessage });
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
      const ghRes = await fetch(`https://api.github.com/repos/${owner}/${repo}`, {
        headers: {
          Accept: 'application/vnd.github+json',
          'User-Agent': 'iai-magnos-studio',
        },
      });
      if (!ghRes.ok) {
        if (ghRes.status === 404) {
          res.status(404).json({
            error:
              'Repositório não encontrado ou privado no GitHub. Crie o repositório no GitHub ou verifique o nome.',
          });
          return;
        }
        res.status(ghRes.status).json({
          error: `GitHub API retornou status ${ghRes.status}.`,
        });
        return;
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

      res.json({
        fullName: repoData.full_name,
        description: repoData.description,
        htmlUrl: repoData.html_url,
        defaultBranch: repoData.default_branch,
        private: repoData.private,
        stars: repoData.stargazers_count,
        forks: repoData.forks_count,
        updatedAt: repoData.updated_at,
        rootFiles,
      });
    } catch (err: unknown) {
      const msg =
        err instanceof Error ? err.message : 'Erro ao consultar GitHub API.';
      res.status(500).json({ error: msg });
    }
  });

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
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

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`IAI Magnos server running at http://localhost:${PORT}`);
  });
}

startServer();
