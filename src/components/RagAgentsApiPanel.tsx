import {
  Bot,
  Check,
  Code2,
  Copy,
  Database,
  Eye,
  EyeOff,
  FileText,
  FileUp,
  Layers,
  Plus,
  RefreshCw,
  Search,
  Send,
  SlidersHorizontal,
  Trash2,
  X,
} from 'lucide-react';
import { useMemo, useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import type {
  AtlasAccessNode,
  CommunicationMessage,
  ContactHubEntry,
  RagAgent,
  RagCitation,
  RagKnowledgeDoc,
  RagTargetScope,
  SectorRecord,
  StructuredChatMode,
} from '../types';
import {
  buildLivePlatformRagSnapshot,
  chatRagApi,
  indexRagDocumentApi,
  queryRagApi,
  syncRagAgentToApiServer,
} from '../services/ragAgentService';

interface RagAgentsApiPanelProps {
  variant?: 'embedded' | 'workspace';
  activeSurface?: 'site' | 'mobile';
  structuredMode?: StructuredChatMode;
  ragEnabled: boolean;
  ragUseEmbeddings: boolean;
  ragAgents: RagAgent[];
  ragDocuments: RagKnowledgeDoc[];
  contacts: ContactHubEntry[];
  sectorRecords: SectorRecord[];
  atlasNodes: AtlasAccessNode[];
  communicationMessages: CommunicationMessage[];
  onToggleRagEnabled: (enabled: boolean) => void;
  onToggleUseEmbeddings: (use: boolean) => void;
  onSaveAgent: (
    agent: Omit<RagAgent, 'createdAt' | 'updatedAt' | 'ownerId'>,
    isExisting: boolean
  ) => Promise<void> | void;
  onDeleteAgent: (agentId: string) => Promise<void> | void;
  onSaveDocument: (
    doc: Omit<RagKnowledgeDoc, 'createdAt' | 'updatedAt' | 'ownerId'>,
    isExisting: boolean
  ) => Promise<void> | void;
  onDeleteDocument: (docId: string) => Promise<void> | void;
  showRagButtonInChat?: boolean;
  onToggleShowRagButton?: (show: boolean) => void;
  onOpenApiStudio?: () => void;
  onClose?: () => void;
}

const SCOPE_LABELS: Record<RagTargetScope, string> = {
  ambos: 'Conversa Padrão + Chatbot',
  padrao: 'Apenas Conversa Padrão',
  chatbot: 'Apenas Chatbot',
};

type SnippetLang = 'curl' | 'typescript' | 'python' | 'json';

export function RagAgentsApiPanel({
  variant = 'embedded',
  activeSurface = 'site',
  structuredMode = 'padrao',
  ragEnabled,
  ragUseEmbeddings,
  ragAgents,
  ragDocuments,
  contacts,
  sectorRecords,
  atlasNodes,
  communicationMessages,
  onToggleRagEnabled,
  onToggleUseEmbeddings,
  onSaveAgent,
  onDeleteAgent,
  onSaveDocument,
  onDeleteDocument,
  showRagButtonInChat = true,
  onToggleShowRagButton,
  onOpenApiStudio,
  onClose,
}: RagAgentsApiPanelProps) {
  const isMobileSurface = activeSurface === 'mobile';
  const currentChatScope: 'padrao' | 'chatbot' =
    structuredMode === 'padrao' ? 'padrao' : 'chatbot';

  const [selectedAgentId, setSelectedAgentId] = useState<string>(
    () => ragAgents[0]?.id ?? 'agent-magnos-padrao'
  );
  const [showNewAgentForm, setShowNewAgentForm] = useState(false);
  const [newAgentName, setNewAgentName] = useState('');
  const [newAgentScope, setNewAgentScope] = useState<RagTargetScope>('ambos');
  const [newAgentDesc, setNewAgentDesc] = useState('');
  const [newAgentInstruction, setNewAgentInstruction] = useState('');

  const [docTitle, setDocTitle] = useState('');
  const [docCategory, setDocCategory] = useState('Base Conhecimento');
  const [docContent, setDocContent] = useState('');
  const [docStatusMsg, setDocStatusMsg] = useState<string | null>(null);
  const [indexingDoc, setIndexingDoc] = useState(false);
  const [syncingAgentId, setSyncingAgentId] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // API Playground state (primarily used in workspace mode)
  const [apiEndpoint, setApiEndpoint] = useState<'chat' | 'query' | 'interaction'>('chat');
  const [apiTestMode, setApiTestMode] = useState<'padrao' | 'chatbot'>('padrao');
  const [apiThinkingLevel, setApiThinkingLevel] = useState<'low' | 'medium'>('medium');
  const [apiQueryText, setApiQueryText] = useState(
    'Como funciona a integração da API RAG na Conversa Padrão e no Chatbot da IAI Magnos?'
  );
  const [apiRunning, setApiRunning] = useState(false);
  const [apiError, setApiError] = useState<string | null>(null);
  const [apiLatencyMs, setApiLatencyMs] = useState<number | null>(null);
  const [apiResponseText, setApiResponseText] = useState<string>('');
  const [apiCitations, setApiCitations] = useState<RagCitation[]>([]);
  const [apiRawJson, setApiRawJson] = useState<string>('');
  const [snippetLang, setSnippetLang] = useState<SnippetLang>('curl');
  const [copiedCode, setCopiedCode] = useState(false);

  const effectiveSelectedAgent = useMemo(
    () => ragAgents.find((a) => a.id === selectedAgentId) ?? ragAgents[0] ?? null,
    [ragAgents, selectedAgentId]
  );

  const docsForSelectedAgent = useMemo(() => {
    if (!effectiveSelectedAgent) return [];
    return ragDocuments.filter((d) => d.agentId === effectiveSelectedAgent.id);
  }, [ragDocuments, effectiveSelectedAgent]);

  const activeMatchingCount = useMemo(
    () =>
      ragAgents.filter(
        (a) =>
          a.enabled &&
          (a.targetScope === 'ambos' || a.targetScope === currentChatScope)
      ).length,
    [ragAgents, currentChatScope]
  );

  const originUrl =
    typeof window !== 'undefined' ? window.location.origin : 'https://SEU-DOMINIO.run.app';

  const apiCodeSnippet = useMemo(() => {
    const activeIds = ragAgents
      .filter((a) => a.enabled)
      .map((a) => a.id);

    const endpointPath =
      apiEndpoint === 'query'
        ? '/api/rag/query'
        : apiEndpoint === 'interaction'
        ? '/api/interaction'
        : '/api/rag/chat';

    const samplePayload =
      apiEndpoint === 'interaction'
        ? {
            input: apiQueryText || 'Pergunta do usuário ou cliente',
            structuredMode: apiTestMode === 'chatbot' ? 'saude_seguranca' : 'padrao',
            thinkingLevel: apiThinkingLevel,
            rag: {
              enabled: true,
              scope: apiTestMode,
              agentIds: activeIds,
              topK: 4,
              useEmbeddings: ragUseEmbeddings,
            },
          }
        : apiEndpoint === 'query'
        ? {
            query: apiQueryText || 'Consulta semântica nos documentos RAG',
            scope: apiTestMode,
            agentIds: activeIds,
            topK: 4,
            useEmbeddings: ragUseEmbeddings,
          }
        : {
            input: apiQueryText || 'Como os agentes RAG atendem meu chatbot?',
            mode: apiTestMode,
            agentIds: activeIds,
            topK: 4,
            useEmbeddings: ragUseEmbeddings,
            thinkingLevel: apiThinkingLevel,
          };

    const jsonBody = JSON.stringify(samplePayload, null, 2);

    if (snippetLang === 'json') {
      return `POST ${originUrl}${endpointPath}\nContent-Type: application/json\n\n${jsonBody}`;
    }

    if (snippetLang === 'curl') {
      return `curl -X POST "${originUrl}${endpointPath}" \\\n  -H "Content-Type: application/json" \\\n  -d '${jsonBody.replace(/'/g, "'\\''")}'`;
    }

    if (snippetLang === 'python') {
      return `import requests\n\nurl = "${originUrl}${endpointPath}"\npayload = ${jsonBody
        .replace(/\btrue\b/g, 'True')
        .replace(/\bfalse\b/g, 'False')}\n\nresp = requests.post(url, json=payload, timeout=30)\nresp.raise_for_status()\ndata = resp.json()\nprint("Resposta:", data.get("outputText", ""))\nfor cit in data.get("citations", data.get("ragCitations", [])):\n    print("-", cit["agentName"], "|", cit["docTitle"], f"({round(cit['score']*100)}%)")`;
    }

    return `const response = await fetch("${originUrl}${endpointPath}", {\n  method: "POST",\n  headers: { "Content-Type": "application/json" },\n  body: JSON.stringify(${jsonBody}),\n});\n\nif (!response.ok) {\n  throw new Error(\`HTTP \${response.status}: \${await response.text()}\`);\n}\n\nconst data = await response.json();\nconsole.log("Resposta:", data.outputText);\nconsole.log("Fontes RAG:", data.citations ?? data.ragCitations ?? []);`;
  }, [apiEndpoint, apiQueryText, apiTestMode, apiThinkingLevel, originUrl, ragAgents, ragUseEmbeddings, snippetLang]);

  const handleCopySnippet = async () => {
    try {
      await navigator.clipboard.writeText(apiCodeSnippet);
      setCopiedCode(true);
      setTimeout(() => setCopiedCode(false), 1800);
    } catch {
      // Clipboard unavailable
    }
  };

  const handleCreateAgent = async (e: FormEvent) => {
    e.preventDefault();
    if (!newAgentName.trim()) return;
    const newId = `agent-${crypto.randomUUID().slice(0, 8)}`;
    const agentPayload: Omit<RagAgent, 'createdAt' | 'updatedAt' | 'ownerId'> = {
      id: newId,
      name: newAgentName.trim(),
      description: newAgentDesc.trim() || 'Agente RAG personalizado IAI Magnos.',
      roleInstruction:
        newAgentInstruction.trim() ||
        'Responda em português do Brasil com base nos documentos indexados para este agente.',
      targetScope: newAgentScope,
      enabled: true,
      isStarter: false,
    };

    await onSaveAgent(agentPayload, false);
    setSelectedAgentId(newId);
    setNewAgentName('');
    setNewAgentDesc('');
    setNewAgentInstruction('');
    setShowNewAgentForm(false);
    setDocStatusMsg(`Agente "${agentPayload.name}" criado e pronto para documentos.`);
  };

  const handleToggleAgentEnabled = async (agent: RagAgent) => {
    await onSaveAgent(
      {
        id: agent.id,
        name: agent.name,
        description: agent.description,
        roleInstruction: agent.roleInstruction,
        targetScope: agent.targetScope,
        enabled: !agent.enabled,
        isStarter: agent.isStarter,
      },
      true
    );
  };

  const handleChangeAgentScope = async (agent: RagAgent, nextScope: RagTargetScope) => {
    await onSaveAgent(
      {
        id: agent.id,
        name: agent.name,
        description: agent.description,
        roleInstruction: agent.roleInstruction,
        targetScope: nextScope,
        enabled: agent.enabled,
        isStarter: agent.isStarter,
      },
      true
    );
  };

  const handleAddDocument = async (e: FormEvent) => {
    e.preventDefault();
    if (!effectiveSelectedAgent || !docTitle.trim() || !docContent.trim()) return;
    setIndexingDoc(true);
    setDocStatusMsg(null);
    const docId = `doc-${crypto.randomUUID().slice(0, 8)}`;

    try {
      const idxResult = await indexRagDocumentApi({
        agentId: effectiveSelectedAgent.id,
        docId,
        title: docTitle.trim(),
        category: docCategory.trim() || 'Base Conhecimento',
        content: docContent.trim(),
        generateEmbeddings: ragUseEmbeddings,
        saveToAgent: true,
      });

      await onSaveDocument(
        {
          id: docId,
          agentId: effectiveSelectedAgent.id,
          title: docTitle.trim(),
          category: docCategory.trim() || 'Base Conhecimento',
          content: docContent.trim(),
          sourceKind: 'manual',
        },
        false
      );

      setDocTitle('');
      setDocContent('');
      setDocStatusMsg(
        `Indexado em ${idxResult.chunkCount} bloco(s)${
          idxResult.usedEmbeddings ? ' · Vetores gemini-embedding-2 ativos' : ' · Índice lexical ativo'
        }.`
      );
    } catch (err: unknown) {
      // Save document even if embedding service hits rate limit
      await onSaveDocument(
        {
          id: docId,
          agentId: effectiveSelectedAgent.id,
          title: docTitle.trim(),
          category: docCategory.trim() || 'Base Conhecimento',
          content: docContent.trim(),
          sourceKind: 'manual',
        },
        false
      );
      setDocTitle('');
      setDocContent('');
      setDocStatusMsg(
        err instanceof Error
          ? `Documento salvo com busca lexical (${err.message}).`
          : 'Documento salvo na base local do agente.'
      );
    } finally {
      setIndexingDoc(false);
    }
  };

  const handleFileUpload = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !effectiveSelectedAgent) return;
    try {
      const text = await file.text();
      if (!text.trim()) {
        setDocStatusMsg('O arquivo selecionado está vazio.');
        return;
      }
      setDocTitle(file.name.replace(/\.[^.]+$/, ''));
      setDocCategory('Arquivo Importado');
      setDocContent(text.slice(0, 23000));
      setDocStatusMsg(`Conteúdo de "${file.name}" carregado. Clique em "Indexar Documento" para concluir.`);
    } catch {
      setDocStatusMsg('Não foi possível ler o arquivo selecionado.');
    } finally {
      e.target.value = '';
    }
  };

  const handleSyncPlatformToAgent = async () => {
    if (!effectiveSelectedAgent) return;
    setSyncingAgentId(effectiveSelectedAgent.id);
    setDocStatusMsg(null);
    try {
      const snapshotDocs = buildLivePlatformRagSnapshot({
        agentId: effectiveSelectedAgent.id,
        contacts,
        sectorRecords,
        atlasNodes,
        communicationMessages,
      });

      if (snapshotDocs.length === 0) {
        setDocStatusMsg(
          'Nenhum registro ativo em Contatos, Rede Setorial, IAI Atlas ou Comunicar para importar.'
        );
        return;
      }

      for (const snap of snapshotDocs) {
        const already = ragDocuments.some((d) => d.id === snap.id);
        await onSaveDocument(snap, already);
      }

      const nowIso = new Date().toISOString();
      const mergedDocs: RagKnowledgeDoc[] = [
        ...ragDocuments.filter((d) => !snapshotDocs.some((s) => s.id === d.id)),
        ...snapshotDocs.map((s) => ({ ...s, createdAt: nowIso, updatedAt: nowIso })),
      ];

      await syncRagAgentToApiServer(effectiveSelectedAgent, mergedDocs, false);
      setDocStatusMsg(
        `${snapshotDocs.length} fonte(s) reais da IAI Magnos vinculadas ao agente "${effectiveSelectedAgent.name}".`
      );
    } catch (err: unknown) {
      setDocStatusMsg(
        err instanceof Error ? err.message : 'Erro ao sincronizar base viva da plataforma.'
      );
    } finally {
      setSyncingAgentId(null);
    }
  };

  const handleRunApiTest = async (e: FormEvent) => {
    e.preventDefault();
    if (!apiQueryText.trim()) return;
    setApiRunning(true);
    setApiError(null);
    setApiLatencyMs(null);
    const started = performance.now();

    const activeIds = ragAgents.filter((a) => a.enabled).map((a) => a.id);

    try {
      if (apiEndpoint === 'query') {
        const res = await queryRagApi({
          query: apiQueryText.trim(),
          scope: apiTestMode,
          agentIds: activeIds,
          topK: 4,
          useEmbeddings: ragUseEmbeddings,
          agents: ragAgents,
          documents: ragDocuments,
        });
        setApiLatencyMs(Math.round(performance.now() - started));
        setApiCitations(res.citations ?? []);
        setApiResponseText(
          res.citations.length > 0
            ? `${res.citations.length} trecho(s) recuperado(s) em ${res.totalChunksSearched} blocos avaliados (${
                res.usedEmbeddings ? 'gemini-embedding-2 + lexical' : 'híbrido lexical'
              }).`
            : 'Nenhum trecho ultrapassou o limiar mínimo para esta consulta.'
        );
        setApiRawJson(JSON.stringify(res, null, 2));
      } else if (apiEndpoint === 'interaction') {
        const res = await fetch('/api/interaction', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            input: apiQueryText.trim(),
            structuredMode: apiTestMode === 'chatbot' ? 'saude_seguranca' : 'padrao',
            thinkingLevel: apiThinkingLevel,
            rag: {
              enabled: true,
              scope: apiTestMode,
              agentIds: activeIds,
              topK: 4,
              useEmbeddings: ragUseEmbeddings,
              agents: ragAgents,
              documents: ragDocuments,
            },
          }),
        });
        const data = (await res.json()) as {
          outputText?: string;
          ragCitations?: RagCitation[];
          error?: string;
        };
        if (!res.ok) throw new Error(data.error || `HTTP ${res.status}`);
        setApiLatencyMs(Math.round(performance.now() - started));
        setApiCitations(data.ragCitations ?? []);
        setApiResponseText(data.outputText ?? '');
        setApiRawJson(JSON.stringify(data, null, 2));
      } else {
        const res = await chatRagApi({
          input: apiQueryText.trim(),
          mode: apiTestMode,
          agentIds: activeIds,
          topK: 4,
          useEmbeddings: ragUseEmbeddings,
          agents: ragAgents,
          documents: ragDocuments,
          thinkingLevel: apiThinkingLevel,
        });
        setApiLatencyMs(Math.round(performance.now() - started));
        setApiCitations(res.citations ?? []);
        setApiResponseText(res.outputText ?? '');
        setApiRawJson(JSON.stringify(res, null, 2));
      }
    } catch (err: unknown) {
      setApiError(err instanceof Error ? err.message : 'Erro ao executar chamada na API RAG.');
    } finally {
      setApiRunning(false);
    }
  };

  if (variant === 'embedded') {
    return (
      <section
        aria-label="Agentes RAG para Conversa Padrão e Chatbot"
        className="mb-4 rounded-xl border border-slate-200 bg-white p-4 space-y-4"
      >
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-3">
          <div>
            <div className="flex items-center gap-2">
              <Database className="h-4 w-4 text-blue-700" aria-hidden="true" />
              <h2 className="text-sm font-semibold text-slate-900">
                Agentes RAG · Conversa Padrão & Chatbot
              </h2>
            </div>
            <p className="mt-0.5 text-xs text-slate-500 tabular-nums">
              Modo atual:{' '}
              <span className="font-medium text-slate-700">
                {currentChatScope === 'padrao' ? 'Conversa Padrão' : 'Chatbot'}
              </span>{' '}
              · {activeMatchingCount} agente(s) ativo(s) neste modo · {ragDocuments.length}{' '}
              documento(s)
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => onToggleRagEnabled(!ragEnabled)}
              className={`inline-flex min-h-[34px] items-center gap-1.5 rounded-lg border px-2.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                ragEnabled
                  ? 'border-blue-700 bg-blue-700 text-white'
                  : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100'
              }`}
            >
              <Bot className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{ragEnabled ? 'RAG Ativo no Chat' : 'RAG Pausado'}</span>
            </button>

            <button
              type="button"
              onClick={() => onToggleUseEmbeddings(!ragUseEmbeddings)}
              title="Combina vetores gemini-embedding-2 com busca lexical em português"
              className={`inline-flex min-h-[34px] items-center gap-1.5 rounded-lg border px-2.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                ragUseEmbeddings
                  ? 'border-indigo-200 bg-indigo-50 text-indigo-800'
                  : 'border-slate-200 bg-white text-slate-600'
              }`}
            >
              <SlidersHorizontal className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{ragUseEmbeddings ? 'gemini-embedding-2' : 'Busca Lexical'}</span>
            </button>

            {onToggleShowRagButton && (
              <button
                type="button"
                onClick={() => {
                  onToggleShowRagButton(false);
                  onClose?.();
                }}
                title="Ocultar o botão Agentes RAG da barra do chat (reativável em Configurações ou Estúdio API)"
                className="inline-flex min-h-[34px] items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0"
              >
                <EyeOff className="h-3.5 w-3.5 text-slate-500" aria-hidden="true" />
                <span>Ocultar Botão</span>
              </button>
            )}

            {onOpenApiStudio && (
              <button
                type="button"
                onClick={onOpenApiStudio}
                className="inline-flex min-h-[34px] items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-semibold text-slate-800 hover:bg-slate-50 whitespace-nowrap shrink-0"
              >
                <Code2 className="h-3.5 w-3.5 text-blue-700" aria-hidden="true" />
                <span>Estúdio API</span>
              </button>
            )}

            {onClose && (
              <button
                type="button"
                onClick={onClose}
                aria-label="Fechar painel Agentes RAG"
                className="flex h-8 w-8 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            )}
          </div>
        </div>

        {/* Lista enxuta de agentes com escopo individual */}
        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
          {ragAgents.map((agent) => {
            const docCount = ragDocuments.filter((d) => d.agentId === agent.id).length;
            const isSelected = effectiveSelectedAgent?.id === agent.id;
            const appliesHere =
              agent.enabled &&
              (agent.targetScope === 'ambos' || agent.targetScope === currentChatScope);

            return (
              <div
                key={agent.id}
                className={`rounded-lg border p-3 transition-colors ${
                  isSelected
                    ? 'border-blue-600 bg-blue-50/40'
                    : 'border-slate-200 bg-slate-50/60 hover:bg-slate-50'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => setSelectedAgentId(agent.id)}
                    className="min-w-0 flex-1 text-left"
                  >
                    <div className="truncate text-xs font-semibold text-slate-900">
                      {agent.name}
                    </div>
                    <div className="mt-0.5 text-[11px] text-slate-500 tabular-nums">
                      {docCount} doc(s) ·{' '}
                      {appliesHere ? 'Aplicado neste modo' : 'Fora do modo atual'}
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={() => void handleToggleAgentEnabled(agent)}
                    className={`min-h-[28px] rounded border px-2 text-[11px] font-semibold whitespace-nowrap shrink-0 ${
                      agent.enabled
                        ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                        : 'border-slate-200 bg-white text-slate-500'
                    }`}
                  >
                    {agent.enabled ? 'Ativo' : 'Inativo'}
                  </button>
                </div>

                <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2">
                  <select
                    aria-label={`Escopo do agente ${agent.name}`}
                    value={agent.targetScope}
                    onChange={(e) =>
                      void handleChangeAgentScope(agent, e.target.value as RagTargetScope)
                    }
                    className="min-h-[30px] rounded border border-slate-200 bg-white px-2 text-[11px] font-medium text-slate-700 focus:border-blue-600 focus:outline-none"
                  >
                    <option value="ambos">{SCOPE_LABELS.ambos}</option>
                    <option value="padrao">{SCOPE_LABELS.padrao}</option>
                    <option value="chatbot">{SCOPE_LABELS.chatbot}</option>
                  </select>

                  {!agent.isStarter && (
                    <button
                      type="button"
                      onClick={() => void onDeleteAgent(agent.id)}
                      className="inline-flex min-h-[28px] items-center gap-1 rounded px-2 text-[11px] text-red-700 hover:bg-red-50"
                    >
                      <Trash2 className="h-3 w-3" aria-hidden="true" />
                      <span>Remover</span>
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>

        {/* Ações rápidas do agente selecionado */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setShowNewAgentForm((prev) => !prev)}
              className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-800 hover:bg-slate-50 whitespace-nowrap"
            >
              <Plus className="h-3.5 w-3.5 text-blue-700" aria-hidden="true" />
              <span>Novo Agente RAG</span>
            </button>

            {effectiveSelectedAgent && (
              <button
                type="button"
                onClick={() => void handleSyncPlatformToAgent()}
                disabled={syncingAgentId === effectiveSelectedAgent.id}
                className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-blue-200 bg-blue-50 px-3 text-xs font-semibold text-blue-800 hover:bg-blue-100 disabled:opacity-60 whitespace-nowrap"
              >
                <RefreshCw
                  className={`h-3.5 w-3.5 ${
                    syncingAgentId === effectiveSelectedAgent.id ? 'animate-spin' : ''
                  }`}
                  aria-hidden="true"
                />
                <span>Importar Base IAI para este Agente</span>
              </button>
            )}
          </div>

          <span className="text-[11px] text-slate-500">
            API pronta: <code className="font-mono text-slate-700">/api/rag/chat</code>
          </span>
        </div>

        {showNewAgentForm && (
          <form
            onSubmit={(e) => void handleCreateAgent(e)}
            className="rounded-lg border border-slate-200 bg-slate-50 p-3 space-y-2.5"
          >
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              <input
                type="text"
                required
                value={newAgentName}
                onChange={(e) => setNewAgentName(e.target.value)}
                placeholder="Nome do agente (ex: Atendimento Comercial)"
                className="min-h-[38px] rounded-lg border border-slate-200 bg-white px-3 text-xs text-slate-900 focus:border-blue-600 focus:outline-none"
              />
              <select
                value={newAgentScope}
                onChange={(e) => setNewAgentScope(e.target.value as RagTargetScope)}
                className="min-h-[38px] rounded-lg border border-slate-200 bg-white px-3 text-xs text-slate-900 focus:border-blue-600 focus:outline-none"
              >
                <option value="ambos">{SCOPE_LABELS.ambos}</option>
                <option value="padrao">{SCOPE_LABELS.padrao}</option>
                <option value="chatbot">{SCOPE_LABELS.chatbot}</option>
              </select>
            </div>
            <input
              type="text"
              value={newAgentInstruction}
              onChange={(e) => setNewAgentInstruction(e.target.value)}
              placeholder="Instrução do agente (opcional, ex: responda com foco técnico e cite prazos)"
              className="w-full min-h-[38px] rounded-lg border border-slate-200 bg-white px-3 text-xs text-slate-900 focus:border-blue-600 focus:outline-none"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowNewAgentForm(false)}
                className="min-h-[34px] rounded-lg border border-slate-200 bg-white px-3 text-xs font-medium text-slate-700"
              >
                Cancelar
              </button>
              <button
                type="submit"
                className="min-h-[34px] rounded-lg bg-blue-700 px-3.5 text-xs font-semibold text-white hover:bg-blue-800"
              >
                Salvar Agente
              </button>
            </div>
          </form>
        )}

        {effectiveSelectedAgent && (
          <div className="rounded-lg border border-slate-200 bg-slate-50/70 p-3 space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-semibold text-slate-800">
                Documentos de “{effectiveSelectedAgent.name}” ({docsForSelectedAgent.length})
              </span>
              <div className="flex items-center gap-2">
                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".txt,.md,.csv,.json"
                  onChange={(e) => void handleFileUpload(e)}
                  className="hidden"
                />
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="inline-flex min-h-[32px] items-center gap-1 rounded border border-slate-200 bg-white px-2.5 text-[11px] font-medium text-slate-700 hover:bg-slate-100"
                >
                  <FileUp className="h-3.5 w-3.5 text-blue-700" aria-hidden="true" />
                  <span>Carregar .txt / .md / .csv</span>
                </button>
              </div>
            </div>

            {docsForSelectedAgent.length > 0 && (
              <ul className="space-y-1.5 max-h-36 overflow-y-auto" role="list">
                {docsForSelectedAgent.map((d) => (
                  <li
                    key={d.id}
                    className="flex items-center justify-between gap-2 rounded border border-slate-200 bg-white px-2.5 py-1.5 text-xs"
                  >
                    <div className="min-w-0 flex-1">
                      <span className="font-medium text-slate-900 truncate block">{d.title}</span>
                      <span className="text-[11px] text-slate-500 tabular-nums">
                        {d.category} · {d.content.length} caracteres
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => void onDeleteDocument(d.id)}
                      aria-label={`Remover documento ${d.title}`}
                      className="flex h-7 w-7 items-center justify-center rounded text-slate-400 hover:bg-red-50 hover:text-red-700 shrink-0"
                    >
                      <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                  </li>
                ))}
              </ul>
            )}

            <form onSubmit={(e) => void handleAddDocument(e)} className="space-y-2">
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                <input
                  type="text"
                  required
                  value={docTitle}
                  onChange={(e) => setDocTitle(e.target.value)}
                  placeholder="Título do documento ou FAQ"
                  className="min-h-[36px] rounded-lg border border-slate-200 bg-white px-3 text-xs text-slate-900 focus:border-blue-600 focus:outline-none"
                />
                <input
                  type="text"
                  value={docCategory}
                  onChange={(e) => setDocCategory(e.target.value)}
                  placeholder="Categoria (ex: Manual, Catálogo, Órgão)"
                  className="min-h-[36px] rounded-lg border border-slate-200 bg-white px-3 text-xs text-slate-900 focus:border-blue-600 focus:outline-none"
                />
              </div>
              <textarea
                rows={isMobileSurface ? 2 : 3}
                required
                value={docContent}
                onChange={(e) => setDocContent(e.target.value)}
                placeholder="Cole o texto, procedimentos, tabela ou diretrizes que o agente RAG deve consultar..."
                className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900 focus:border-blue-600 focus:outline-none"
              />
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-[11px] text-slate-500">
                  {docStatusMsg || 'Indexação automática em blocos com gemini-embedding-2 + busca lexical.'}
                </span>
                <button
                  type="submit"
                  disabled={indexingDoc || !docTitle.trim() || !docContent.trim()}
                  className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg bg-slate-900 px-3 text-xs font-semibold text-white hover:bg-slate-800 disabled:bg-slate-300 whitespace-nowrap"
                >
                  <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>{indexingDoc ? 'Indexando...' : 'Indexar Documento'}</span>
                </button>
              </div>
            </form>
          </div>
        )}
      </section>
    );
  }

  // WORKSPACE VARIANT (Estúdio completo de Comunicação API + Agentes RAG)
  return (
    <div className="space-y-6">
      {/* Barra de status operacional */}
      <section className="rounded-xl border border-slate-200 bg-white p-5">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              Comunicação API com Agentes RAG · Chatbot & Conversa Padrão
            </h2>
            <p className="mt-1 text-xs sm:text-sm text-slate-500">
              Configure bases de conhecimento vetorial e conecte o mesmo motor RAG tanto na Conversa Padrão quanto nos Chatbots e APIs REST externas.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => onToggleRagEnabled(!ragEnabled)}
              className={`inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border px-3.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                ragEnabled
                  ? 'border-blue-700 bg-blue-700 text-white'
                  : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100'
              }`}
            >
              <Bot className="h-4 w-4" aria-hidden="true" />
              <span>{ragEnabled ? 'RAG Ativo no Sistema' : 'RAG Desativado'}</span>
            </button>

            <button
              type="button"
              onClick={() => onToggleUseEmbeddings(!ragUseEmbeddings)}
              className={`inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border px-3.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                ragUseEmbeddings
                  ? 'border-indigo-200 bg-indigo-50 text-indigo-800'
                  : 'border-slate-200 bg-white text-slate-700'
              }`}
            >
              <Layers className="h-4 w-4" aria-hidden="true" />
              <span>{ragUseEmbeddings ? 'Vetores gemini-embedding-2' : 'Somente Busca Lexical'}</span>
            </button>

            {onToggleShowRagButton && (
              <button
                type="button"
                onClick={() => onToggleShowRagButton(!showRagButtonInChat)}
                className={`inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border px-3.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                  showRagButtonInChat
                    ? 'border-emerald-200 bg-emerald-50 text-emerald-800 hover:bg-emerald-100'
                    : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100'
                }`}
              >
                {showRagButtonInChat ? (
                  <Eye className="h-4 w-4" aria-hidden="true" />
                ) : (
                  <EyeOff className="h-4 w-4" aria-hidden="true" />
                )}
                <span>
                  {showRagButtonInChat
                    ? 'Botão Agentes RAG: Ativo no Chat'
                    : 'Botão Agentes RAG: Oculto'}
                </span>
              </button>
            )}
          </div>
        </div>

        <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4 border-t border-slate-100 pt-4">
          <div className="rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-2.5">
            <div className="text-[11px] font-medium text-slate-500">Agentes RAG</div>
            <div className="mt-0.5 text-lg font-semibold text-slate-900 tabular-nums">
              {ragAgents.length}
            </div>
          </div>
          <div className="rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-2.5">
            <div className="text-[11px] font-medium text-slate-500">Documentos Indexados</div>
            <div className="mt-0.5 text-lg font-semibold text-slate-900 tabular-nums">
              {ragDocuments.length}
            </div>
          </div>
          <div className="rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-2.5">
            <div className="text-[11px] font-medium text-slate-500">Endpoint RAG Chat</div>
            <div className="mt-1 truncate font-mono text-xs font-semibold text-blue-700">
              POST /api/rag/chat
            </div>
          </div>
          <div className="rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-2.5">
            <div className="text-[11px] font-medium text-slate-500">Endpoint Consulta</div>
            <div className="mt-1 truncate font-mono text-xs font-semibold text-blue-700">
              POST /api/rag/query
            </div>
          </div>
        </div>
      </section>

      {/* Gestão de Agentes e Documentos */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Coluna Esquerda: Lista e Criação de Agentes */}
        <section className="lg:col-span-5 rounded-xl border border-slate-200 bg-white p-5 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-sm font-semibold text-slate-900">Agentes RAG Configurados</h3>
            <button
              type="button"
              onClick={() => setShowNewAgentForm((prev) => !prev)}
              className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg bg-blue-700 px-3 text-xs font-semibold text-white hover:bg-blue-800 whitespace-nowrap"
            >
              <Plus className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Criar Agente</span>
            </button>
          </div>

          {showNewAgentForm && (
            <form
              onSubmit={(e) => void handleCreateAgent(e)}
              className="rounded-lg border border-slate-200 bg-slate-50 p-3.5 space-y-3"
            >
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Nome do Agente RAG
                </label>
                <input
                  type="text"
                  required
                  value={newAgentName}
                  onChange={(e) => setNewAgentName(e.target.value)}
                  placeholder="Ex: Agente Suporte Técnico"
                  className="w-full min-h-[38px] rounded-lg border border-slate-200 bg-white px-3 text-xs text-slate-900 focus:border-blue-600 focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Onde este agente atua
                </label>
                <select
                  value={newAgentScope}
                  onChange={(e) => setNewAgentScope(e.target.value as RagTargetScope)}
                  className="w-full min-h-[38px] rounded-lg border border-slate-200 bg-white px-3 text-xs text-slate-900 focus:border-blue-600 focus:outline-none"
                >
                  <option value="ambos">{SCOPE_LABELS.ambos}</option>
                  <option value="padrao">{SCOPE_LABELS.padrao}</option>
                  <option value="chatbot">{SCOPE_LABELS.chatbot}</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Descrição curta
                </label>
                <input
                  type="text"
                  value={newAgentDesc}
                  onChange={(e) => setNewAgentDesc(e.target.value)}
                  placeholder="Resumo do conhecimento coberto por este agente"
                  className="w-full min-h-[38px] rounded-lg border border-slate-200 bg-white px-3 text-xs text-slate-900 focus:border-blue-600 focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Diretriz de resposta
                </label>
                <textarea
                  rows={2}
                  value={newAgentInstruction}
                  onChange={(e) => setNewAgentInstruction(e.target.value)}
                  placeholder="Instrução específica ao gerar respostas fundamentadas"
                  className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900 focus:border-blue-600 focus:outline-none"
                />
              </div>
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowNewAgentForm(false)}
                  className="min-h-[36px] rounded-lg border border-slate-200 bg-white px-3 text-xs font-medium text-slate-700"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="min-h-[36px] rounded-lg bg-slate-900 px-3.5 text-xs font-semibold text-white hover:bg-slate-800"
                >
                  Salvar Agente
                </button>
              </div>
            </form>
          )}

          <div className="space-y-2.5">
            {ragAgents.map((agent) => {
              const docCount = ragDocuments.filter((d) => d.agentId === agent.id).length;
              const isSelected = effectiveSelectedAgent?.id === agent.id;
              return (
                <div
                  key={agent.id}
                  className={`rounded-lg border p-3.5 transition-colors ${
                    isSelected
                      ? 'border-blue-600 bg-blue-50/40'
                      : 'border-slate-200 bg-white hover:bg-slate-50'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <button
                      type="button"
                      onClick={() => setSelectedAgentId(agent.id)}
                      className="min-w-0 flex-1 text-left"
                    >
                      <div className="text-sm font-semibold text-slate-900 truncate">
                        {agent.name}
                      </div>
                      <p className="mt-0.5 text-xs text-slate-500 line-clamp-2">
                        {agent.description || 'Sem descrição'}
                      </p>
                      <div className="mt-1.5 font-mono text-[11px] text-slate-400">
                        ID: {agent.id} · {docCount} doc(s)
                      </div>
                    </button>

                    <button
                      type="button"
                      onClick={() => void handleToggleAgentEnabled(agent)}
                      className={`min-h-[30px] rounded-md border px-2.5 text-xs font-semibold whitespace-nowrap shrink-0 ${
                        agent.enabled
                          ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                          : 'border-slate-200 bg-slate-50 text-slate-500'
                      }`}
                    >
                      {agent.enabled ? 'Ativo' : 'Pausado'}
                    </button>
                  </div>

                  <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-2.5">
                    <select
                      aria-label={`Modo de atuação de ${agent.name}`}
                      value={agent.targetScope}
                      onChange={(e) =>
                        void handleChangeAgentScope(agent, e.target.value as RagTargetScope)
                      }
                      className="min-h-[32px] rounded border border-slate-200 bg-white px-2.5 text-xs font-medium text-slate-700 focus:border-blue-600 focus:outline-none"
                    >
                      <option value="ambos">{SCOPE_LABELS.ambos}</option>
                      <option value="padrao">{SCOPE_LABELS.padrao}</option>
                      <option value="chatbot">{SCOPE_LABELS.chatbot}</option>
                    </select>

                    {!agent.isStarter && (
                      <button
                        type="button"
                        onClick={() => void onDeleteAgent(agent.id)}
                        className="inline-flex min-h-[30px] items-center gap-1 rounded px-2 text-xs text-red-700 hover:bg-red-50"
                      >
                        <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Excluir</span>
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </section>

        {/* Coluna Direita: Base de Documentos do Agente */}
        <section className="lg:col-span-7 rounded-xl border border-slate-200 bg-white p-5 space-y-4">
          {effectiveSelectedAgent ? (
            <>
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-3">
                <div>
                  <h3 className="text-sm font-semibold text-slate-900">
                    Base de Conhecimento · {effectiveSelectedAgent.name}
                  </h3>
                  <p className="mt-0.5 text-xs text-slate-500">
                    Adicione textos manuais, arquivos (.txt, .md, .csv, .json) ou sincronize registros ativos do sistema.
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept=".txt,.md,.csv,.json"
                    onChange={(e) => void handleFileUpload(e)}
                    className="hidden"
                  />
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
                  >
                    <FileUp className="h-3.5 w-3.5 text-blue-700" aria-hidden="true" />
                    <span>Carregar Arquivo</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => void handleSyncPlatformToAgent()}
                    disabled={syncingAgentId === effectiveSelectedAgent.id}
                    className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-blue-200 bg-blue-50 px-3 text-xs font-semibold text-blue-800 hover:bg-blue-100 whitespace-nowrap"
                  >
                    <RefreshCw
                      className={`h-3.5 w-3.5 ${
                        syncingAgentId === effectiveSelectedAgent.id ? 'animate-spin' : ''
                      }`}
                      aria-hidden="true"
                    />
                    <span>Importar Base IAI</span>
                  </button>
                </div>
              </div>

              {docsForSelectedAgent.length > 0 ? (
                <ul className="space-y-2 max-h-60 overflow-y-auto pr-1" role="list">
                  {docsForSelectedAgent.map((d) => (
                    <li
                      key={d.id}
                      className="rounded-lg border border-slate-200 bg-slate-50 p-3 text-xs"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-1.5 font-semibold text-slate-900">
                            <FileText className="h-3.5 w-3.5 text-blue-700 shrink-0" aria-hidden="true" />
                            <span className="truncate">{d.title}</span>
                          </div>
                          <div className="mt-0.5 text-[11px] text-slate-500 tabular-nums">
                            {d.category} · {d.content.length} caracteres · Origem: {d.sourceKind}
                          </div>
                          <p className="mt-1.5 text-slate-600 line-clamp-2 leading-relaxed">
                            {d.content}
                          </p>
                        </div>

                        <button
                          type="button"
                          onClick={() => void onDeleteDocument(d.id)}
                          aria-label={`Remover ${d.title}`}
                          className="flex h-8 w-8 items-center justify-center rounded-lg text-slate-400 hover:bg-red-50 hover:text-red-700 shrink-0"
                        >
                          <Trash2 className="h-4 w-4" aria-hidden="true" />
                        </button>
                      </div>
                    </li>
                  ))}
                </ul>
              ) : (
                <div className="rounded-lg border border-dashed border-slate-200 bg-slate-50 p-4 text-center text-xs text-slate-500">
                  Nenhum documento cadastrado neste agente ainda. Adicione um texto ou importe dados da plataforma abaixo.
                </div>
              )}

              <form onSubmit={(e) => void handleAddDocument(e)} className="space-y-3 border-t border-slate-100 pt-3">
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      Título do Documento
                    </label>
                    <input
                      type="text"
                      required
                      value={docTitle}
                      onChange={(e) => setDocTitle(e.target.value)}
                      placeholder="Ex: Tabela de Serviços 2026"
                      className="w-full min-h-[38px] rounded-lg border border-slate-200 bg-slate-50 px-3 text-xs text-slate-900 focus:border-blue-600 focus:bg-white focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      Categoria
                    </label>
                    <input
                      type="text"
                      value={docCategory}
                      onChange={(e) => setDocCategory(e.target.value)}
                      placeholder="Ex: Operacional, Comercial, Jurídico"
                      className="w-full min-h-[38px] rounded-lg border border-slate-200 bg-slate-50 px-3 text-xs text-slate-900 focus:border-blue-600 focus:bg-white focus:outline-none"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Conteúdo para Indexação RAG
                  </label>
                  <textarea
                    rows={4}
                    required
                    value={docContent}
                    onChange={(e) => setDocContent(e.target.value)}
                    placeholder="Cole informações de produtos, normas internas, roteiros, contatos ou respostas para os agentes RAG consultarem..."
                    className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-900 focus:border-blue-600 focus:bg-white focus:outline-none"
                  />
                </div>

                {docStatusMsg && (
                  <div className="rounded-lg border border-blue-200 bg-blue-50 px-3 py-2 text-xs text-blue-900">
                    {docStatusMsg}
                  </div>
                )}

                <div className="flex justify-end">
                  <button
                    type="submit"
                    disabled={indexingDoc || !docTitle.trim() || !docContent.trim()}
                    className="inline-flex min-h-[40px] items-center gap-2 rounded-lg bg-slate-900 px-4 text-xs font-semibold text-white hover:bg-slate-800 disabled:bg-slate-300"
                  >
                    <Plus className="h-4 w-4" aria-hidden="true" />
                    <span>{indexingDoc ? 'Indexando Blocos...' : 'Indexar Documento no Agente'}</span>
                  </button>
                </div>
              </form>
            </>
          ) : null}
        </section>
      </div>

      {/* Laboratório de Comunicação API ao Vivo + Snippets */}
      <section className="rounded-xl border border-slate-200 bg-white p-5 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-4">
          <div>
            <h3 className="text-sm font-semibold text-slate-900">
              Testador Ao Vivo da API & Integração Externa (Chatbot e Conversa Padrão)
            </h3>
            <p className="mt-0.5 text-xs text-slate-500">
              Execute chamadas HTTP reais contra os endpoints do servidor Node/Express e copie o contrato pronto para seu sistema ou chatbot.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-1 rounded-lg bg-slate-100 p-1">
            {(
              [
                { id: 'chat', label: 'POST /api/rag/chat' },
                { id: 'query', label: 'POST /api/rag/query' },
                { id: 'interaction', label: 'POST /api/interaction' },
              ] as const
            ).map((ep) => (
              <button
                key={ep.id}
                type="button"
                onClick={() => setApiEndpoint(ep.id)}
                className={`min-h-[34px] rounded-md px-2.5 text-xs font-mono font-medium transition-colors whitespace-nowrap ${
                  apiEndpoint === ep.id
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {ep.label}
              </button>
            ))}
          </div>
        </div>

        <form onSubmit={(e) => void handleRunApiTest(e)} className="space-y-3">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-12">
            <div className="sm:col-span-3">
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Modo de Comunicação
              </label>
              <select
                value={apiTestMode}
                onChange={(e) => setApiTestMode(e.target.value as 'padrao' | 'chatbot')}
                className="w-full min-h-[40px] rounded-lg border border-slate-200 bg-slate-50 px-3 text-xs font-medium text-slate-900 focus:border-blue-600 focus:bg-white focus:outline-none"
              >
                <option value="padrao">Conversa Padrão (padrao)</option>
                <option value="chatbot">Chatbot API (chatbot)</option>
              </select>
            </div>

            <div className="sm:col-span-3">
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Raciocínio Gemini (Baixo–Médio)
              </label>
              <select
                value={apiThinkingLevel}
                disabled={apiEndpoint === 'query'}
                onChange={(e) => setApiThinkingLevel(e.target.value === 'low' ? 'low' : 'medium')}
                className="w-full min-h-[40px] rounded-lg border border-slate-200 bg-slate-50 px-3 text-xs font-medium text-slate-900 focus:border-blue-600 focus:bg-white focus:outline-none disabled:opacity-50"
              >
                <option value="low">Raciocínio: Baixo (low)</option>
                <option value="medium">Raciocínio: Médio (medium)</option>
              </select>
            </div>

            <div className="sm:col-span-4">
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Pergunta / Payload de Entrada
              </label>
              <input
                type="text"
                required
                value={apiQueryText}
                onChange={(e) => setApiQueryText(e.target.value)}
                placeholder="Digite a pergunta enviada à API RAG..."
                className="w-full min-h-[40px] rounded-lg border border-slate-200 bg-slate-50 px-3 text-xs sm:text-sm text-slate-900 focus:border-blue-600 focus:bg-white focus:outline-none"
              />
            </div>

            <div className="sm:col-span-2 flex items-end">
              <button
                type="submit"
                disabled={apiRunning || !apiQueryText.trim()}
                className="inline-flex w-full min-h-[40px] items-center justify-center gap-1.5 rounded-lg bg-blue-700 px-3 text-xs font-semibold text-white hover:bg-blue-800 disabled:bg-slate-300 whitespace-nowrap"
              >
                {apiEndpoint === 'query' ? (
                  <Search className="h-3.5 w-3.5" aria-hidden="true" />
                ) : (
                  <Send className="h-3.5 w-3.5" aria-hidden="true" />
                )}
                <span>{apiRunning ? 'Enviando...' : 'Executar API'}</span>
              </button>
            </div>
          </div>
        </form>

        {apiError && (
          <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-xs text-red-800">
            {apiError}
          </div>
        )}

        {(apiResponseText || apiCitations.length > 0) && (
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
            <div className="lg:col-span-7 rounded-lg border border-slate-200 bg-slate-50 p-4 space-y-3">
              <div className="flex items-center justify-between text-xs text-slate-500 tabular-nums">
                <span className="font-semibold text-slate-800">Resposta da API</span>
                {apiLatencyMs !== null && <span>Tempo: {apiLatencyMs} ms</span>}
              </div>
              <div className="whitespace-pre-wrap text-xs sm:text-sm text-slate-900 leading-relaxed">
                {apiResponseText}
              </div>

              {apiCitations.length > 0 && (
                <div className="border-t border-slate-200 pt-3 space-y-2">
                  <div className="text-xs font-semibold text-slate-700">
                    Trechos RAG recuperados ({apiCitations.length})
                  </div>
                  {apiCitations.map((cit) => (
                    <div
                      key={cit.chunkId}
                      className="rounded border border-slate-200 bg-white p-2.5 text-xs"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2 font-medium text-slate-900">
                        <span>
                          {cit.agentName} · {cit.docTitle}
                        </span>
                        <span className="text-blue-700 tabular-nums">
                          Relevância {Math.round(cit.score * 100)}%
                        </span>
                      </div>
                      <p className="mt-1 text-slate-600 line-clamp-3 leading-relaxed">
                        {cit.excerpt}
                      </p>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="lg:col-span-5 overflow-hidden rounded-lg border border-slate-200 bg-slate-900 text-slate-100">
              <div className="border-b border-slate-800 px-3.5 py-2 text-[11px] font-mono text-slate-400">
                Resposta JSON Bruta
              </div>
              <pre className="max-h-80 overflow-auto p-3.5 font-mono text-[11px] leading-relaxed">
                <code>{apiRawJson}</code>
              </pre>
            </div>
          </div>
        )}

        {/* Snippets prontos de consumo da API */}
        <div className="overflow-hidden rounded-xl border border-slate-200 bg-slate-900 text-slate-100">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 px-4 py-2.5">
            <div className="flex items-center gap-1">
              {(
                [
                  { id: 'curl', label: 'cURL' },
                  { id: 'typescript', label: 'TypeScript / JS' },
                  { id: 'python', label: 'Python' },
                  { id: 'json', label: 'Contrato JSON' },
                ] as const
              ).map((lang) => (
                <button
                  key={lang.id}
                  type="button"
                  onClick={() => setSnippetLang(lang.id)}
                  className={`min-h-[30px] rounded px-2.5 text-xs font-medium transition-colors whitespace-nowrap ${
                    snippetLang === lang.id
                      ? 'bg-slate-700 text-white'
                      : 'text-slate-400 hover:text-white'
                  }`}
                >
                  {lang.label}
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={() => void handleCopySnippet()}
              className="inline-flex min-h-[30px] items-center gap-1.5 rounded border border-slate-700 bg-slate-800 px-3 text-xs font-medium text-slate-200 hover:bg-slate-700"
            >
              {copiedCode ? (
                <>
                  <Check className="h-3.5 w-3.5 text-emerald-400" aria-hidden="true" />
                  <span>Copiado</span>
                </>
              ) : (
                <>
                  <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Copiar Integração</span>
                </>
              )}
            </button>
          </div>
          <pre className="max-h-72 overflow-auto p-4 font-mono text-xs leading-relaxed">
            <code>{apiCodeSnippet}</code>
          </pre>
        </div>
      </section>
    </div>
  );
}
