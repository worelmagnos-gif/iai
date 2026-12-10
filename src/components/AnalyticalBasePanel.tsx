import {
  BarChart3,
  Database,
  FileSpreadsheet,
  FileUp,
  Layers,
  MessageSquarePlus,
  Play,
  Plus,
  SlidersHorizontal,
  Trash2,
} from 'lucide-react';
import { useMemo, useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import {
  buildAnalyticalSnapshotPayload,
  computeLocalAnalyticalSummary,
  queryAnalyticalBaseApi,
} from '../services/analyticsService';
import { indexRagDocumentApi } from '../services/ragAgentService';
import type {
  AnalyticalQueryResult,
  AnalyticalReasoningMode,
  AtlasAccessNode,
  CommunicationMessage,
  ContactHubEntry,
  PersonaConfig,
  RagKnowledgeDoc,
  SectorRecord,
  ThinkingLevelOption,
  UrgentItem,
} from '../types';

interface AnalyticalBasePanelProps {
  contacts: ContactHubEntry[];
  sectorRecords: SectorRecord[];
  urgentItems: UrgentItem[];
  atlasNodes: AtlasAccessNode[];
  communicationMessages: CommunicationMessage[];
  ragDocuments: RagKnowledgeDoc[];
  referenceRegion: string;
  persona: PersonaConfig;
  onUpdatePersona: (updater: (prev: PersonaConfig) => PersonaConfig) => void;
  onSaveDocument: (
    doc: Omit<RagKnowledgeDoc, 'createdAt' | 'updatedAt' | 'ownerId'>,
    isExisting: boolean
  ) => Promise<void> | void;
  onDeleteDocument?: (docId: string) => Promise<void> | void;
  onAskInChat?: (prompt: string) => void;
}

const QUICK_ANALYTICAL_PROMPTS: Array<{
  label: string;
  suggestedMode: AnalyticalReasoningMode;
  prompt: string;
}> = [
  {
    label: 'Resumo rápido de KPIs',
    suggestedMode: 'low',
    prompt:
      'Apresente um resumo objetivo dos KPIs da Base Analítica: total de registros, contatos por intenção, demandas vs capacidades e urgências abertas.',
  },
  {
    label: 'Cruzamento setorial e lacunas',
    suggestedMode: 'medium',
    prompt:
      'Compare demandas e capacidades por ramo setorial, identifique onde há maior déficit ou excesso de prazo (24h–120h) e sugira prioridades operacionais.',
  },
  {
    label: 'Concentração regional e Atlas',
    suggestedMode: 'medium',
    prompt:
      'Cruze a distribuição regional entre registros setoriais, urgências abertas e nós ativos no IAI Atlas para apontar polos críticos.',
  },
  {
    label: 'Auditar séries importadas',
    suggestedMode: 'auto',
    prompt:
      'Analise os datasets analíticos anexados ao agente Base Analítica de Dados e destaque indicadores, tendências e inconsistências.',
  },
];

export function AnalyticalBasePanel({
  contacts,
  sectorRecords,
  urgentItems,
  atlasNodes,
  communicationMessages,
  ragDocuments,
  referenceRegion,
  persona,
  onUpdatePersona,
  onSaveDocument,
  onDeleteDocument,
  onAskInChat,
}: AnalyticalBasePanelProps) {
  const analyticalEnabledInChat = persona.analyticalBaseEnabled !== false;
  const activeThinkingLevel: ThinkingLevelOption =
    persona.thinkingLevel === 'low' ? 'low' : 'medium';

  const snapshot = useMemo(
    () =>
      buildAnalyticalSnapshotPayload({
        regionLabel: referenceRegion,
        contacts,
        sectorRecords,
        urgentItems,
        atlasNodes,
        communicationMessages,
        ragDocuments,
      }),
    [
      atlasNodes,
      communicationMessages,
      contacts,
      ragDocuments,
      referenceRegion,
      sectorRecords,
      urgentItems,
    ]
  );

  const summary = useMemo(() => computeLocalAnalyticalSummary(snapshot), [snapshot]);

  const analyticalDocs = useMemo(
    () =>
      ragDocuments.filter(
        (d) =>
          d.agentId === 'agent-base-analitica' ||
          d.category.toLowerCase().includes('analit')
      ),
    [ragDocuments]
  );

  const [reasoningMode, setReasoningMode] = useState<AnalyticalReasoningMode>('auto');
  const [question, setQuestion] = useState(
    'Compare o saldo entre demandas e capacidades setoriais (24h–120h), indique os ramos com urgência crítica e relacione com a cobertura regional.'
  );
  const [queryLoading, setQueryLoading] = useState(false);
  const [queryError, setQueryError] = useState<string | null>(null);
  const [queryResult, setQueryResult] = useState<AnalyticalQueryResult | null>(null);

  // Importador rápido de tabelas CSV / JSON / Séries Analíticas
  const [datasetTitle, setDatasetTitle] = useState('');
  const [datasetCategory, setDatasetCategory] = useState('Base Analítica CSV/JSON');
  const [datasetContent, setDatasetContent] = useState('');
  const [datasetSaving, setDatasetSaving] = useState(false);
  const [datasetStatus, setDatasetStatus] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const handleRunAnalyticalQuery = async (e?: FormEvent) => {
    e?.preventDefault();
    const trimmed = question.trim();
    if (!trimmed || queryLoading) return;
    setQueryLoading(true);
    setQueryError(null);
    try {
      const result = await queryAnalyticalBaseApi({
        question: trimmed,
        reasoningMode,
        snapshot,
      });
      setQueryResult(result);
    } catch (err: unknown) {
      setQueryError(
        err instanceof Error
          ? err.message
          : 'Erro ao consultar a Base Analítica de Dados.'
      );
    } finally {
      setQueryLoading(false);
    }
  };

  const handleFileUpload = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      if (!text.trim()) {
        setDatasetStatus('O arquivo selecionado está vazio.');
        return;
      }
      setDatasetTitle(file.name.replace(/\.[^.]+$/, ''));
      setDatasetCategory(
        file.name.toLowerCase().endsWith('.csv')
          ? 'Base Analítica CSV'
          : file.name.toLowerCase().endsWith('.json')
          ? 'Base Analítica JSON'
          : 'Base Analítica Série'
      );
      setDatasetContent(text.slice(0, 23000));
      setDatasetStatus(
        `Arquivo "${file.name}" carregado. Clique em "Salvar na Base Analítica" para disponibilizar ao Gemini.`
      );
    } catch {
      setDatasetStatus('Não foi possível ler o arquivo selecionado.');
    } finally {
      e.target.value = '';
    }
  };

  const handleSaveDataset = async (e: FormEvent) => {
    e.preventDefault();
    if (!datasetTitle.trim() || !datasetContent.trim() || datasetSaving) return;
    setDatasetSaving(true);
    setDatasetStatus(null);
    const docId = `doc-analitica-${crypto.randomUUID().slice(0, 8)}`;

    try {
      await indexRagDocumentApi({
        agentId: 'agent-base-analitica',
        docId,
        title: datasetTitle.trim(),
        category: datasetCategory.trim() || 'Base Analítica',
        content: datasetContent.trim(),
        generateEmbeddings: true,
        saveToAgent: true,
      });
      await onSaveDocument(
        {
          id: docId,
          agentId: 'agent-base-analitica',
          title: datasetTitle.trim(),
          category: datasetCategory.trim() || 'Base Analítica',
          content: datasetContent.trim(),
          sourceKind: 'manual',
        },
        false
      );
      setDatasetTitle('');
      setDatasetContent('');
      setDatasetStatus(
        'Série analítica salva e indexada no Agente Base Analítica de Dados.'
      );
    } catch (err: unknown) {
      await onSaveDocument(
        {
          id: docId,
          agentId: 'agent-base-analitica',
          title: datasetTitle.trim(),
          category: datasetCategory.trim() || 'Base Analítica',
          content: datasetContent.trim(),
          sourceKind: 'manual',
        },
        false
      );
      setDatasetTitle('');
      setDatasetContent('');
      setDatasetStatus(
        err instanceof Error
          ? `Dataset salvo localmente (${err.message}).`
          : 'Dataset salvo na Base Analítica.'
      );
    } finally {
      setDatasetSaving(false);
    }
  };

  const gapValue = summary.overview.demandCapacityGap;
  const gapLabel =
    gapValue > 0
      ? `+${gapValue} demandas acima da capacidade`
      : gapValue < 0
      ? `${Math.abs(gapValue)} capacidades disponíveis`
      : 'Equilíbrio exato (0)';

  return (
    <div className="mx-auto max-w-5xl px-4 py-6 sm:px-8 space-y-6">
      {/* Cabeçalho de Política e Calibração Gemini */}
      <section className="rounded-xl border border-slate-200 bg-white p-5">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2">
              <BarChart3 className="h-4 w-4 text-blue-700" aria-hidden="true" />
              <h2 className="text-base font-semibold text-slate-900">
                Base Analítica de Dados · IAI Magnos (Gemini)
              </h2>
            </div>
            <p className="mt-1 text-xs sm:text-sm text-slate-500">
              Motor <span className="font-mono font-medium text-slate-700">gemini-4-hydrogen</span>{' '}
              calibrado exclusivamente em níveis de raciocínio de{' '}
              <span className="font-semibold text-slate-800">Baixo (LOW)</span> a{' '}
              <span className="font-semibold text-slate-800">Médio (MEDIUM)</span> sobre dados reais da rede e tabelas importadas.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() =>
                onUpdatePersona((prev) => ({
                  ...prev,
                  analyticalBaseEnabled: !(prev.analyticalBaseEnabled !== false),
                }))
              }
              className={`inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border px-3.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                analyticalEnabledInChat
                  ? 'border-blue-700 bg-blue-700 text-white'
                  : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100'
              }`}
            >
              <Database className="h-4 w-4" aria-hidden="true" />
              <span>
                {analyticalEnabledInChat
                  ? 'Base Analítica Ativa no Chat'
                  : 'Base Analítica Pausada no Chat'}
              </span>
            </button>

            <div className="flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1">
              <SlidersHorizontal className="h-3.5 w-3.5 text-blue-700" aria-hidden="true" />
              <label htmlFor="analytical-persona-level" className="text-xs font-medium text-slate-700 whitespace-nowrap">
                Padrão Chat:
              </label>
              <select
                id="analytical-persona-level"
                value={activeThinkingLevel}
                onChange={(e) =>
                  onUpdatePersona((prev) => ({
                    ...prev,
                    thinkingLevel: e.target.value === 'low' ? 'low' : 'medium',
                  }))
                }
                className="min-h-[30px] rounded border border-slate-200 bg-white px-2 text-xs font-semibold text-slate-900 focus:border-blue-600 focus:outline-none"
              >
                <option value="low">Baixo (LOW)</option>
                <option value="medium">Médio (MEDIUM)</option>
              </select>
            </div>
          </div>
        </div>

        {/* KPIs Analíticos em Tempo Real */}
        <div className="mt-4 grid grid-cols-2 gap-3 lg:grid-cols-4 border-t border-slate-100 pt-4">
          <div className="rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-3">
            <div className="text-[11px] font-medium text-slate-500">Registros na Base</div>
            <div className="mt-0.5 text-xl font-semibold text-slate-900 tabular-nums">
              {summary.overview.totalAnalyticalRecords}
            </div>
            <div className="mt-1 text-[11px] text-slate-500 tabular-nums">
              {summary.overview.contactsCount} contatos ({summary.overview.contactsOferta} oferta ·{' '}
              {summary.overview.contactsDemanda} demanda)
            </div>
          </div>

          <div className="rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-3">
            <div className="text-[11px] font-medium text-slate-500">Setorial 24h–120h</div>
            <div className="mt-0.5 text-xl font-semibold text-slate-900 tabular-nums">
              {summary.overview.sectorDemandas} / {summary.overview.sectorCapacidades}
            </div>
            <div className="mt-1 text-[11px] text-slate-600 tabular-nums">
              {gapLabel}
              {summary.overview.avgDemandWindowHours !== null
                ? ` · média ${summary.overview.avgDemandWindowHours}h`
                : ''}
            </div>
          </div>

          <div className="rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-3">
            <div className="text-[11px] font-medium text-slate-500">Urgências Abertas</div>
            <div className="mt-0.5 text-xl font-semibold text-slate-900 tabular-nums">
              {summary.overview.openUrgenciesCount}
            </div>
            <div className="mt-1 text-[11px] text-slate-600 tabular-nums">
              {summary.overview.criticalUrgenciesCount} crítica(s) ·{' '}
              {summary.overview.sectorUrgentes} setoriais urgentes
            </div>
          </div>

          <div className="rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-3">
            <div className="text-[11px] font-medium text-slate-500">Atlas, Comunicar & Datasets</div>
            <div className="mt-0.5 text-xl font-semibold text-slate-900 tabular-nums">
              {summary.overview.activeAtlasNodesCount} / {summary.overview.activeCommThreadsCount} /{' '}
              {summary.overview.analyticalDocsCount}
            </div>
            <div className="mt-1 text-[11px] text-slate-500 tabular-nums">
              {summary.overview.whatsappEnabledCommCount} com WhatsApp · {summary.overview.ragDocumentsCount} docs RAG
            </div>
          </div>
        </div>
      </section>

      {/* Consultor Analítico Gemini (Baixo a Médio) */}
      <section className="rounded-xl border border-slate-200 bg-white p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-3">
          <div>
            <h3 className="text-sm font-semibold text-slate-900">
              Consulta Analítica Gemini (Calibração Baixo → Médio)
            </h3>
            <p className="mt-0.5 text-xs text-slate-500">
              Consulte KPIs objetivos em nível Baixo ou cruzamentos setoriais, lacunas e tendências regionais em nível Médio via{' '}
              <code className="font-mono text-slate-700">POST /api/analytics/query</code>.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-1 rounded-lg bg-slate-100 p-1">
            {(
              [
                { id: 'auto', label: 'Auto (Baixo → Médio)' },
                { id: 'low', label: 'Baixo (LOW)' },
                { id: 'medium', label: 'Médio (MEDIUM)' },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setReasoningMode(opt.id)}
                className={`min-h-[34px] rounded-md px-2.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                  reasoningMode === opt.id
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        <div className="flex flex-wrap gap-2">
          {QUICK_ANALYTICAL_PROMPTS.map((preset) => (
            <button
              key={preset.label}
              type="button"
              onClick={() => {
                setQuestion(preset.prompt);
                setReasoningMode(preset.suggestedMode);
              }}
              className="inline-flex min-h-[34px] items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-3 text-xs font-medium text-slate-700 hover:bg-slate-100 whitespace-nowrap"
            >
              <Layers className="h-3.5 w-3.5 text-blue-700" aria-hidden="true" />
              <span>{preset.label}</span>
            </button>
          ))}
        </div>

        <form onSubmit={(e) => void handleRunAnalyticalQuery(e)} className="space-y-3">
          <div className="flex flex-col sm:flex-row gap-2.5">
            <label htmlFor="analytical-query-input" className="sr-only">
              Pergunta analítica para IAI Magnos Gemini
            </label>
            <input
              id="analytical-query-input"
              type="text"
              required
              value={question}
              onChange={(e) => setQuestion(e.target.value)}
              placeholder="Pergunte sobre KPIs, saldos por ramo, prazos, regiões ou tabelas importadas..."
              className="flex-1 min-h-[42px] rounded-lg border border-slate-200 bg-slate-50 px-3.5 text-xs sm:text-sm text-slate-900 focus:border-blue-600 focus:bg-white focus:outline-none"
            />
            <button
              type="submit"
              disabled={queryLoading || !question.trim()}
              className="inline-flex min-h-[42px] items-center justify-center gap-2 rounded-lg bg-blue-700 px-4 text-xs font-semibold text-white hover:bg-blue-800 disabled:bg-slate-300 whitespace-nowrap shrink-0"
            >
              <Play className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{queryLoading ? 'Analisando...' : 'Analisar com Gemini'}</span>
            </button>
          </div>
        </form>

        {queryError && (
          <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-xs text-red-800">
            {queryError}
          </div>
        )}

        {queryResult && (
          <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-2.5 text-xs">
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-mono font-semibold text-slate-900">
                  {queryResult.model}
                </span>
                <span className="rounded border border-blue-200 bg-blue-50 px-2 py-0.5 font-semibold text-blue-800">
                  {queryResult.reasoningLevel === 'low'
                    ? 'Raciocínio Baixo (LOW)'
                    : 'Raciocínio Médio (MEDIUM)'}
                </span>
              </div>

              <div className="flex items-center gap-3 text-slate-500 tabular-nums">
                {queryResult.usage?.total_tokens != null && (
                  <span>{queryResult.usage.total_tokens} tokens</span>
                )}
                {onAskInChat && (
                  <button
                    type="button"
                    onClick={() =>
                      onAskInChat(
                        `Com base na Base Analítica de Dados:\n${question.trim()}\n\nSíntese inicial (${queryResult.reasoningLevel}): ${queryResult.answer.slice(0, 450)}`
                      )
                    }
                    className="inline-flex min-h-[32px] items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-semibold text-slate-800 hover:bg-slate-100 whitespace-nowrap"
                  >
                    <MessageSquarePlus className="h-3.5 w-3.5 text-blue-700" aria-hidden="true" />
                    <span>Enviar Análise ao Chat</span>
                  </button>
                )}
              </div>
            </div>

            <div className="text-[11px] text-slate-600">
              {queryResult.reasoningReason}
            </div>

            <div className="whitespace-pre-wrap text-xs sm:text-sm leading-relaxed text-slate-900">
              {queryResult.answer}
            </div>
          </div>
        )}
      </section>

      {/* Tabelas Cruzadas da Base Analítica + Importação de Séries */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Matriz Setorial & Regional */}
        <section className="lg:col-span-7 rounded-xl border border-slate-200 bg-white p-5 space-y-5">
          <div>
            <h3 className="text-sm font-semibold text-slate-900">
              Matriz Setorial Cruzada (Demanda × Capacidade)
            </h3>
            <p className="mt-0.5 text-xs text-slate-500">
              Distribuição consolidada em tempo real dos registros ativos por ramo e janela operacional.
            </p>

            {summary.byRamo.length > 0 ? (
              <div className="mt-3 overflow-x-auto rounded-lg border border-slate-200">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-slate-200 bg-slate-50 text-slate-600">
                    <tr>
                      <th className="px-3 py-2 font-semibold">Ramo Setorial</th>
                      <th className="px-2.5 py-2 font-semibold text-right tabular-nums">Dem.</th>
                      <th className="px-2.5 py-2 font-semibold text-right tabular-nums">Cap.</th>
                      <th className="px-2.5 py-2 font-semibold text-right tabular-nums">Dir.</th>
                      <th className="px-2.5 py-2 font-semibold text-right tabular-nums">Urg.</th>
                      <th className="px-2.5 py-2 font-semibold text-right tabular-nums">Média h</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {summary.byRamo.map((row) => (
                      <tr key={row.ramo} className="hover:bg-slate-50">
                        <td className="px-3 py-2 font-medium text-slate-900">{row.ramo}</td>
                        <td className="px-2.5 py-2 text-right tabular-nums text-slate-700">
                          {row.demandas}
                        </td>
                        <td className="px-2.5 py-2 text-right tabular-nums text-slate-700">
                          {row.capacidades}
                        </td>
                        <td className="px-2.5 py-2 text-right tabular-nums text-slate-700">
                          {row.contatosDiretos}
                        </td>
                        <td className="px-2.5 py-2 text-right tabular-nums text-red-700 font-medium">
                          {row.urgentes}
                        </td>
                        <td className="px-2.5 py-2 text-right tabular-nums text-slate-500">
                          {row.avgDurationHours !== null ? `${row.avgDurationHours}h` : '—'}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <div className="mt-3 rounded-lg border border-dashed border-slate-200 bg-slate-50 p-4 text-xs text-slate-500">
                Nenhum registro setorial ativo cadastrado até o momento.
              </div>
            )}
          </div>

          <div className="border-t border-slate-100 pt-4">
            <h3 className="text-sm font-semibold text-slate-900">
              Concentração Regional & Canais de Comunicação
            </h3>

            <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="rounded-lg border border-slate-200 bg-slate-50 p-3">
                <div className="mb-2 text-xs font-semibold text-slate-700">
                  Regiões com maior atividade
                </div>
                {summary.byRegion.length > 0 ? (
                  <ul className="space-y-1.5 text-xs" role="list">
                    {summary.byRegion.slice(0, 6).map((reg) => (
                      <li
                        key={reg.region}
                        className="flex items-center justify-between gap-2 text-slate-700"
                      >
                        <span className="truncate font-medium">{reg.region}</span>
                        <span className="shrink-0 tabular-nums text-slate-500">
                          {reg.totalRegistros} reg · {reg.urgenciasAbertas} urg · {reg.nosAtlas} atlas
                        </span>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <div className="text-xs text-slate-500">Sem concentração regional registrada.</div>
                )}
              </div>

              <div className="rounded-lg border border-slate-200 bg-slate-50 p-3">
                <div className="mb-2 text-xs font-semibold text-slate-700">
                  Tópicos por Área (Comunicar)
                </div>
                {summary.byCommunicationArea.length > 0 ? (
                  <ul className="space-y-1.5 text-xs" role="list">
                    {summary.byCommunicationArea.map((area) => (
                      <li
                        key={area.area}
                        className="flex items-center justify-between gap-2 text-slate-700"
                      >
                        <span className="truncate font-medium capitalize">{area.area}</span>
                        <span className="shrink-0 tabular-nums text-slate-500">
                          {area.totalMensagens} tópico(s) · {area.comWhatsapp} WhatsApp
                        </span>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <div className="text-xs text-slate-500">Sem tópicos ativos no Comunicar.</div>
                )}
              </div>
            </div>
          </div>
        </section>

        {/* Datasets & Importação CSV / JSON / Tabelas */}
        <section className="lg:col-span-5 rounded-xl border border-slate-200 bg-white p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
            <div>
              <h3 className="text-sm font-semibold text-slate-900">
                Datasets da Base Analítica
              </h3>
              <p className="mt-0.5 text-xs text-slate-500">
                Importe tabelas CSV, JSON ou séries numéricas para a IAI Magnos analisar.
              </p>
            </div>

            <div>
              <input
                ref={fileInputRef}
                type="file"
                accept=".csv,.json,.txt,.md"
                onChange={(e) => void handleFileUpload(e)}
                className="hidden"
              />
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
              >
                <FileUp className="h-3.5 w-3.5 text-blue-700" aria-hidden="true" />
                <span>Carregar CSV / JSON</span>
              </button>
            </div>
          </div>

          {analyticalDocs.length > 0 ? (
            <ul className="space-y-2 max-h-52 overflow-y-auto pr-1" role="list">
              {analyticalDocs.map((doc) => (
                <li
                  key={doc.id}
                  className="flex items-start justify-between gap-2 rounded-lg border border-slate-200 bg-slate-50 p-2.5 text-xs"
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5 font-semibold text-slate-900">
                      <FileSpreadsheet className="h-3.5 w-3.5 text-blue-700 shrink-0" aria-hidden="true" />
                      <span className="truncate">{doc.title}</span>
                    </div>
                    <div className="mt-0.5 text-[11px] text-slate-500 tabular-nums">
                      {doc.category} · {doc.content.length} caracteres
                    </div>
                  </div>
                  {onDeleteDocument && doc.id !== 'doc-starter-base-analitica' && (
                    <button
                      type="button"
                      onClick={() => void onDeleteDocument(doc.id)}
                      aria-label={`Remover dataset ${doc.title}`}
                      className="flex h-7 w-7 items-center justify-center rounded text-slate-400 hover:bg-red-50 hover:text-red-700 shrink-0"
                    >
                      <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                  )}
                </li>
              ))}
            </ul>
          ) : null}

          <form onSubmit={(e) => void handleSaveDataset(e)} className="space-y-2.5 border-t border-slate-100 pt-3">
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              <input
                type="text"
                required
                value={datasetTitle}
                onChange={(e) => setDatasetTitle(e.target.value)}
                placeholder="Nome da tabela ou série"
                className="min-h-[38px] rounded-lg border border-slate-200 bg-slate-50 px-3 text-xs text-slate-900 focus:border-blue-600 focus:bg-white focus:outline-none"
              />
              <input
                type="text"
                value={datasetCategory}
                onChange={(e) => setDatasetCategory(e.target.value)}
                placeholder="Categoria analítica"
                className="min-h-[38px] rounded-lg border border-slate-200 bg-slate-50 px-3 text-xs text-slate-900 focus:border-blue-600 focus:bg-white focus:outline-none"
              />
            </div>

            <textarea
              rows={4}
              required
              value={datasetContent}
              onChange={(e) => setDatasetContent(e.target.value)}
              placeholder="Cole linhas CSV, JSON ou indicadores mensais para a IAI Magnos (níveis Baixo a Médio)..."
              className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 font-mono text-xs text-slate-900 focus:border-blue-600 focus:bg-white focus:outline-none"
            />

            {datasetStatus && (
              <div className="rounded-lg border border-blue-200 bg-blue-50 px-3 py-2 text-xs text-blue-900">
                {datasetStatus}
              </div>
            )}

            <button
              type="submit"
              disabled={datasetSaving || !datasetTitle.trim() || !datasetContent.trim()}
              className="inline-flex w-full min-h-[40px] items-center justify-center gap-1.5 rounded-lg bg-slate-900 px-3 text-xs font-semibold text-white hover:bg-slate-800 disabled:bg-slate-300"
            >
              <Plus className="h-4 w-4" aria-hidden="true" />
              <span>
                {datasetSaving ? 'Salvando Base...' : 'Salvar na Base Analítica'}
              </span>
            </button>
          </form>
        </section>
      </div>
    </div>
  );
}
