import {
  BarChart3,
  BookmarkPlus,
  Check,
  ChevronDown,
  ChevronRight,
  Code2,
  Compass,
  Copy,
  Database,
  ExternalLink,
  Globe,
  Link2,
  MapPin,
  MessagesSquare,
  Play,
  RotateCcw,
  Scale,
  Send,
  ShieldAlert,
  Siren,
  Stethoscope,
  Terminal,
} from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { AtlasMapsNetworkPanel } from './AtlasMapsNetworkPanel';
import { ConversationManagerPanel } from './ConversationManagerPanel';
import { RagAgentsApiPanel } from './RagAgentsApiPanel';
import {
  StructuredHealthSecurityPanel,
  type StructuredProtocolSubmitPayload,
} from './StructuredHealthSecurityPanel';
import type { PublishAtlasNodeInput } from '../services/atlasNetworkService';
import type {
  AtlasAccessNode,
  ChatMessage,
  CommunicationMessage,
  ContactHubEntry,
  Conversation,
  EmergencyProtocolRecord,
  GroundingLink,
  InteractionStep,
  PersonaConfig,
  QueuedAiQuestion,
  RagAgent,
  RagCitation,
  RagKnowledgeDoc,
  SectorRecord,
  StructuredChatMode,
  ThinkingLevelOption,
  TjeAuthorization,
  UrgencyModalPrefill,
  UserCoordinates,
} from '../types';

const EMBLEM_URL = '/src/assets/images/iai_magnos_emblem_1796311734953.jpg';

interface ChatWorkspaceProps {
  messages: ChatMessage[];
  persona: PersonaConfig;
  isLoading: boolean;
  userLocation: UserCoordinates | null;
  activeSurface?: 'site' | 'mobile';
  locationError?: string | null;
  isLocating?: boolean;
  liveTrackingEnabled?: boolean;
  regionLocatorEnabled?: boolean;
  detectedRegionLabel?: string | null;
  onLocateMyRegion?: () => void;
  onToggleRegionLocator?: () => void;
  onRequestLocation?: () => void;
  onToggleLiveTracking?: () => void;
  onClearLocation?: () => void;
  onSendMessage: (text: string) => void;
  onRetryMessage: (messageIndex: number) => void;
  onUpdatePersona: (updater: (prev: PersonaConfig) => PersonaConfig) => void;
  onSaveLinkToHub: (entry: Omit<ContactHubEntry, 'id' | 'createdAt'>) => void;
  onOpenContactsHub?: () => void;
  onOpenNetworkLaunch?: () => void;
  onOpenUrgencyModal?: (prefill?: UrgencyModalPrefill) => void;
  structuredMode: StructuredChatMode;
  onChangeStructuredMode: (mode: StructuredChatMode) => void;
  activeTjeAuth: TjeAuthorization | null;
  emergencyProtocols: EmergencyProtocolRecord[];
  sectorRecords: SectorRecord[];
  contacts: ContactHubEntry[];
  onOpenTjeModal: () => void;
  onSubmitStructuredProtocol: (payload: StructuredProtocolSubmitPayload) => Promise<void> | void;
  onUpdateProtocolStatus: (id: string, status: EmergencyProtocolRecord['status']) => void;
  onDeleteProtocol: (id: string) => void;
  onOpenGpsEmergencySearch?: (query: string, categoryId?: string) => void;
  authUid?: string | null;
  atlasNodes?: AtlasAccessNode[];
  onAskAtlas?: (prompt: string) => void;
  onPublishAtlasNode?: (
    input: Omit<PublishAtlasNodeInput, 'authorId' | 'authorName'>
  ) => Promise<void>;
  onCloseAtlasNode?: (nodeId: string) => void;
  onDeleteAtlasNode?: (nodeId: string) => void;
  onFocusAtlasNodeOnMap?: (node: AtlasAccessNode) => void;
  onOpenAtlasWorkspace?: () => void;
  onOpenGpsMap?: () => void;
  conversations: Conversation[];
  activeConversationId: string;
  queuedQuestions: QueuedAiQuestion[];
  communicationMessages: CommunicationMessage[];
  isProcessingQueue: boolean;
  onSelectConversation: (id: string) => void;
  onCreateConversation: (title?: string) => string;
  onRenameConversation: (id: string, newTitle: string) => void;
  onDeleteConversation: (id: string) => void;
  onAnswerPendingInConversation: (conversationId: string) => void;
  onAddQueuedQuestions: (conversationId: string, questions: string[]) => void;
  onUpdateQueuedQuestion: (id: string, text: string) => void;
  onRemoveQueuedQuestion: (id: string) => void;
  onClearAnsweredQuestions: () => void;
  onRunSingleQueuedQuestion: (questionId: string) => void;
  onRunAllPendingQuestions: (conversationId?: string) => void;
  onAskAiAboutCommMessage: (msg: CommunicationMessage, targetConversationId: string) => void;
  ragEnabled: boolean;
  ragUseEmbeddings: boolean;
  ragAgents: RagAgent[];
  ragDocuments: RagKnowledgeDoc[];
  onToggleRagEnabled: (enabled: boolean) => void;
  onToggleUseEmbeddings: (use: boolean) => void;
  onSaveRagAgent: (
    agent: Omit<RagAgent, 'createdAt' | 'updatedAt' | 'ownerId'>,
    isExisting: boolean
  ) => Promise<void> | void;
  onDeleteRagAgent: (agentId: string) => Promise<void> | void;
  onSaveRagDocument: (
    doc: Omit<RagKnowledgeDoc, 'createdAt' | 'updatedAt' | 'ownerId'>,
    isExisting: boolean
  ) => Promise<void> | void;
  onDeleteRagDocument: (docId: string) => Promise<void> | void;
  showRagButtonInChat?: boolean;
  onToggleShowRagButton?: (show: boolean) => void;
  onOpenApiStudio?: () => void;
}

const THINKING_OPTIONS: Array<{ value: ThinkingLevelOption; label: string }> = [
  { value: 'low', label: 'Baixo' },
  { value: 'medium', label: 'Médio' },
];

function formatTime(iso: string): string {
  try {
    return new Date(iso).toLocaleTimeString('pt-BR', {
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return '';
  }
}

function GroundingLinksList({
  links,
  region,
  onSaveLinkToHub,
  onOpenInGpsMap,
}: {
  links: GroundingLink[];
  region: string;
  onSaveLinkToHub: (entry: Omit<ContactHubEntry, 'id' | 'createdAt'>) => void;
  onOpenInGpsMap?: (query: string) => void;
}) {
  const [savedUris, setSavedUris] = useState<Record<string, boolean>>({});
  if (!links || links.length === 0) return null;

  const handleSave = (link: GroundingLink) => {
    onSaveLinkToHub({
      name: link.title,
      category: link.source === 'maps' ? 'Serviços Gerais' : 'Empresarial B2B',
      intent: 'oferta',
      scale: 'menor',
      websiteOrMap: link.uri,
      region: region.trim() || undefined,
      notes: link.snippets?.[0],
    });
    setSavedUris((prev) => ({ ...prev, [link.uri]: true }));
  };

  return (
    <div className="mt-3 border-t border-slate-100 pt-3">
      <div className="mb-2 text-xs font-semibold text-slate-700">
        Locais, entidades e fontes verificadas
      </div>
      <ul className="space-y-2" role="list">
        {links.map((link, idx) => (
          <li
            key={`${link.uri}-${idx}`}
            className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <a
                href={link.uri}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 font-medium text-blue-700 hover:text-blue-900 hover:underline min-w-0"
              >
                {link.source === 'maps' ? (
                  <MapPin className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                ) : (
                  <Globe className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                )}
                <span className="truncate">{link.title}</span>
                <ExternalLink className="h-3 w-3 shrink-0" aria-hidden="true" />
              </a>

              <div className="flex items-center gap-1.5 shrink-0">
                {link.source === 'maps' && onOpenInGpsMap && (
                  <button
                    type="button"
                    onClick={() => onOpenInGpsMap(link.title)}
                    className="inline-flex min-h-[28px] items-center gap-1 rounded border border-indigo-200 bg-indigo-50 px-2 py-0.5 text-[11px] font-medium text-indigo-800 hover:bg-indigo-100 shrink-0"
                  >
                    <Compass className="h-3 w-3" aria-hidden="true" />
                    <span>Ver no Mapa</span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => handleSave(link)}
                  disabled={Boolean(savedUris[link.uri])}
                  className="inline-flex min-h-[28px] items-center gap-1 rounded border border-slate-200 bg-white px-2 py-0.5 text-[11px] font-medium text-slate-700 hover:bg-slate-100 disabled:text-emerald-700 disabled:border-emerald-200 disabled:bg-emerald-50 shrink-0"
                >
                  {savedUris[link.uri] ? (
                    <>
                      <Check className="h-3 w-3" aria-hidden="true" />
                      <span>Salvo no Hub</span>
                    </>
                  ) : (
                    <>
                      <BookmarkPlus className="h-3 w-3" aria-hidden="true" />
                      <span>Salvar no Hub</span>
                    </>
                  )}
                </button>
              </div>
            </div>
            {link.snippets && link.snippets.length > 0 && (
              <p className="mt-1 text-slate-600 leading-relaxed">{link.snippets[0]}</p>
            )}
          </li>
        ))}
      </ul>
    </div>
  );
}

function RagCitationsDisclosure({ citations }: { citations: RagCitation[] }) {
  const [expanded, setExpanded] = useState(false);
  if (!citations || citations.length === 0) return null;

  return (
    <div className="mt-3 border-t border-slate-100 pt-2.5">
      <button
        type="button"
        onClick={() => setExpanded((prev) => !prev)}
        className="inline-flex min-h-[32px] items-center gap-1.5 text-xs font-medium text-blue-700 hover:text-blue-900 focus-visible:outline-2 focus-visible:outline-blue-600 rounded"
      >
        {expanded ? (
          <ChevronDown className="h-3.5 w-3.5 text-blue-600" aria-hidden="true" />
        ) : (
          <ChevronRight className="h-3.5 w-3.5 text-blue-600" aria-hidden="true" />
        )}
        <Database className="h-3.5 w-3.5" aria-hidden="true" />
        <span>Fontes RAG consultadas</span>
        <span className="text-slate-400 tabular-nums">({citations.length})</span>
      </button>

      {expanded && (
        <ul className="mt-2 space-y-2" role="list">
          {citations.map((cit) => (
            <li
              key={cit.chunkId}
              className="rounded-lg border border-slate-200 bg-slate-50 p-2.5 text-xs"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-semibold text-slate-900">
                  {cit.agentName} · {cit.docTitle}
                </span>
                <span className="text-[11px] font-medium text-blue-700 tabular-nums">
                  {cit.category} · {Math.round(cit.score * 100)}%
                </span>
              </div>
              <p className="mt-1 text-slate-600 leading-relaxed whitespace-pre-wrap">
                {cit.excerpt}
              </p>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function StepDisclosure({ steps }: { steps: InteractionStep[] }) {
  const [expanded, setExpanded] = useState(false);
  if (!steps || steps.length === 0) return null;

  return (
    <div className="mt-3 border-t border-slate-100 pt-2.5">
      <button
        type="button"
        onClick={() => setExpanded((prev) => !prev)}
        className="inline-flex min-h-[32px] items-center gap-1.5 text-xs font-medium text-slate-600 hover:text-slate-900 focus-visible:outline-2 focus-visible:outline-blue-600 rounded"
      >
        {expanded ? (
          <ChevronDown className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
        ) : (
          <ChevronRight className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
        )}
        <span>Raciocínio e ferramentas</span>
        <span className="text-slate-400 tabular-nums">({steps.length})</span>
      </button>

      {expanded && (
        <div className="mt-2.5 space-y-2.5">
          {steps.map((step, idx) => {
            if (step.type === 'thought' && step.summary) {
              return (
                <div
                  key={idx}
                  className="rounded-lg border border-slate-200 bg-slate-50 p-3 text-xs leading-relaxed text-slate-700"
                >
                  <div className="mb-1 font-medium text-slate-900">Raciocínio</div>
                  <p className="whitespace-pre-wrap">{step.summary}</p>
                </div>
              );
            }
            if (step.type === 'code_execution_call') {
              return (
                <div
                  key={idx}
                  className="rounded-lg border border-slate-200 bg-slate-900 p-3 text-xs text-slate-100"
                >
                  <div className="mb-1.5 flex items-center gap-1.5 text-slate-400">
                    <Terminal className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Código executado ({step.language || 'python'})</span>
                  </div>
                  <pre className="overflow-x-auto font-mono text-xs leading-relaxed">
                    <code>{step.code}</code>
                  </pre>
                </div>
              );
            }
            if (step.type === 'code_execution_result') {
              return (
                <div
                  key={idx}
                  className="rounded-lg border border-slate-200 bg-slate-50 p-3 text-xs text-slate-800"
                >
                  <div className="mb-1 font-medium text-slate-700">Saída da execução</div>
                  <pre className="overflow-x-auto font-mono text-xs whitespace-pre-wrap">
                    {step.result || '(Sem saída no console)'}
                  </pre>
                </div>
              );
            }
            if (step.type === 'google_search_call' && step.queries && step.queries.length > 0) {
              return (
                <div
                  key={idx}
                  className="rounded-lg border border-slate-200 bg-slate-50 p-3 text-xs text-slate-700"
                >
                  <div className="mb-1 font-medium text-slate-900">Consultas de pesquisa</div>
                  <ul className="list-disc pl-4 space-y-0.5">
                    {step.queries.map((q, qIdx) => (
                      <li key={qIdx}>{q}</li>
                    ))}
                  </ul>
                </div>
              );
            }
            if (step.type === 'google_search_result' && step.result) {
              return (
                <div
                  key={idx}
                  className="rounded-lg border border-slate-200 bg-slate-50 p-3 text-xs text-slate-700"
                >
                  <div className="mb-1 font-medium text-slate-900">Fontes consultadas</div>
                  <p className="whitespace-pre-wrap break-words">{step.result}</p>
                </div>
              );
            }
            if (step.type === 'url_context_call' && step.urls && step.urls.length > 0) {
              return (
                <div
                  key={idx}
                  className="rounded-lg border border-slate-200 bg-slate-50 p-3 text-xs text-slate-700"
                >
                  <div className="mb-1 font-medium text-slate-900">URLs analisadas</div>
                  <ul className="list-disc pl-4 space-y-0.5 break-all">
                    {step.urls.map((u, uIdx) => (
                      <li key={uIdx}>{u}</li>
                    ))}
                  </ul>
                </div>
              );
            }
            return null;
          })}
        </div>
      )}
    </div>
  );
}

export function ChatWorkspace({
  messages,
  persona,
  isLoading,
  userLocation,
  activeSurface = 'site',
  detectedRegionLabel = null,
  onSendMessage,
  onRetryMessage,
  onUpdatePersona,
  onSaveLinkToHub,
  onOpenUrgencyModal,
  structuredMode,
  onChangeStructuredMode,
  activeTjeAuth,
  emergencyProtocols,
  sectorRecords,
  contacts,
  onOpenTjeModal,
  onSubmitStructuredProtocol,
  onUpdateProtocolStatus,
  onDeleteProtocol,
  onOpenGpsEmergencySearch,
  onRequestLocation,
  isLocating,
  authUid = null,
  atlasNodes = [],
  onAskAtlas,
  onPublishAtlasNode,
  onCloseAtlasNode,
  onDeleteAtlasNode,
  onFocusAtlasNodeOnMap,
  onOpenAtlasWorkspace,
  onOpenGpsMap,
  conversations,
  activeConversationId,
  queuedQuestions,
  communicationMessages,
  isProcessingQueue,
  onSelectConversation,
  onCreateConversation,
  onRenameConversation,
  onDeleteConversation,
  onAnswerPendingInConversation,
  onAddQueuedQuestions,
  onUpdateQueuedQuestion,
  onRemoveQueuedQuestion,
  onClearAnsweredQuestions,
  onRunSingleQueuedQuestion,
  onRunAllPendingQuestions,
  onAskAiAboutCommMessage,
  ragEnabled,
  ragUseEmbeddings,
  ragAgents,
  ragDocuments,
  onToggleRagEnabled,
  onToggleUseEmbeddings,
  onSaveRagAgent,
  onDeleteRagAgent,
  onSaveRagDocument,
  onDeleteRagDocument,
  showRagButtonInChat = true,
  onToggleShowRagButton,
  onOpenApiStudio,
}: ChatWorkspaceProps) {
  const isMobileSurface = activeSurface === 'mobile';
  const [input, setInput] = useState('');
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [imgFailed, setImgFailed] = useState(false);
  const [managerOpen, setManagerOpen] = useState(false);
  const [ragPanelOpen, setRagPanelOpen] = useState(false);
  const scrollEndRef = useRef<HTMLDivElement>(null);
  const composerRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    if (!showRagButtonInChat) {
      setRagPanelOpen(false);
    }
  }, [showRagButtonInChat]);

  const activeRegionText = (detectedRegionLabel || persona.referenceRegion).trim();
  const pendingQueueCount = queuedQuestions.filter(
    (q) => q.status === 'pendente' || q.status === 'erro'
  ).length;
  const activeRagScope: 'padrao' | 'chatbot' =
    structuredMode === 'padrao' ? 'padrao' : 'chatbot';
  const activeRagAgentsForMode = ragAgents.filter(
    (a) =>
      a.enabled &&
      (a.targetScope === 'ambos' || a.targetScope === activeRagScope)
  ).length;
  const lastActiveMessage = messages[messages.length - 1];
  const hasUnansweredLastQuestion = Boolean(
    lastActiveMessage && lastActiveMessage.role === 'user'
  );

  useEffect(() => {
    scrollEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, isLoading]);

  const handleSubmit = (e?: React.FormEvent) => {
    e?.preventDefault();
    const trimmed = input.trim();
    if (!trimmed || isLoading) return;
    onSendMessage(trimmed);
    setInput('');
  };

  const handleCopy = async (id: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      setTimeout(() => setCopiedId(null), 1800);
    } catch {
      // Clipboard API unavailable
    }
  };

  return (
    <div className="flex h-full flex-col bg-slate-50">
      {/* Barra de Articulação Saúde & Segurança + Autorização TJE */}
      <div
        className={`border-b border-slate-200 bg-white ${
          isMobileSurface ? 'px-3 py-2' : 'px-4 py-2 sm:px-8'
        }`}
      >
        <div
          className={`mx-auto flex max-w-3xl items-center justify-between gap-2 ${
            isMobileSurface ? 'overflow-x-auto no-scrollbar flex-nowrap' : 'flex-wrap'
          }`}
        >
          <div
            className={`flex items-center gap-1.5 ${
              isMobileSurface ? 'flex-nowrap shrink-0' : 'flex-wrap'
            }`}
          >
            <button
              type="button"
              onClick={() => onChangeStructuredMode('padrao')}
              className={`inline-flex items-center rounded-lg border px-2.5 py-1 text-xs font-medium whitespace-nowrap shrink-0 transition-colors ${
                isMobileSurface ? 'min-h-[38px]' : 'min-h-[32px]'
              } ${
                structuredMode === 'padrao'
                  ? 'border-slate-900 bg-slate-900 text-white'
                  : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100'
              }`}
            >
              {isMobileSurface ? 'Padrão' : 'Conversa Padrão'}
            </button>

            <button
              type="button"
              onClick={() => {
                onChangeStructuredMode('atlas_maps');
                if (!persona.tools.googleMaps) {
                  onUpdatePersona((prev) => ({
                    ...prev,
                    tools: {
                      googleMaps: true,
                      codeExecution: false,
                      googleSearch: false,
                      urlContext: false,
                    },
                  }));
                }
              }}
              className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs font-semibold whitespace-nowrap shrink-0 transition-colors ${
                isMobileSurface ? 'min-h-[38px]' : 'min-h-[32px]'
              } ${
                structuredMode === 'atlas_maps'
                  ? 'border-indigo-700 bg-indigo-700 text-white'
                  : 'border-indigo-200 bg-indigo-50/70 text-indigo-900 hover:bg-indigo-100'
              }`}
            >
              <Compass className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{isMobileSurface ? 'IAI Atlas' : 'IAI Atlas (Maps)'}</span>
            </button>

            <button
              type="button"
              onClick={() => onChangeStructuredMode('saude_seguranca')}
              className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs font-semibold whitespace-nowrap shrink-0 transition-colors ${
                isMobileSurface ? 'min-h-[38px]' : 'min-h-[32px]'
              } ${
                structuredMode === 'saude_seguranca'
                  ? 'border-blue-700 bg-blue-700 text-white'
                  : 'border-blue-200 bg-blue-50/70 text-blue-800 hover:bg-blue-100'
              }`}
            >
              <Stethoscope className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{isMobileSurface ? 'Saúde & Seg. (SBAR)' : 'Saúde & Segurança (SBAR)'}</span>
            </button>

            <button
              type="button"
              onClick={() => {
                if (activeTjeAuth) {
                  onChangeStructuredMode('emergencia_tje');
                } else {
                  onOpenTjeModal();
                }
              }}
              className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs font-semibold whitespace-nowrap shrink-0 transition-colors ${
                isMobileSurface ? 'min-h-[38px]' : 'min-h-[32px]'
              } ${
                structuredMode === 'emergencia_tje'
                  ? 'border-red-600 bg-red-600 text-white'
                  : 'border-red-200 bg-red-50/80 text-red-800 hover:bg-red-100'
              }`}
            >
              <ShieldAlert className="h-3.5 w-3.5" aria-hidden="true" />
              <span>
                {activeTjeAuth
                  ? isMobileSurface
                    ? 'Emergência TJE'
                    : 'Emergência Chatbot (TJE Ativo)'
                  : isMobileSurface
                    ? 'Emergência (TJE)'
                    : 'Emergência Chatbot (Requer TJE)'}
              </span>
            </button>
          </div>

          <div className="flex items-center gap-2 text-[11px] shrink-0">
            {showRagButtonInChat && (
              <button
                type="button"
                onClick={() => setRagPanelOpen((prev) => !prev)}
                aria-expanded={ragPanelOpen}
                className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-[11px] font-semibold whitespace-nowrap tabular-nums transition-colors ${
                  isMobileSurface ? 'min-h-[38px]' : 'min-h-[32px]'
                } ${
                  ragPanelOpen
                    ? 'border-blue-700 bg-blue-700 text-white'
                    : ragEnabled
                    ? 'border-blue-200 bg-blue-50 text-blue-800 hover:bg-blue-100'
                    : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100'
                }`}
              >
                <Database className="h-3.5 w-3.5" aria-hidden="true" />
                <span>
                  {isMobileSurface ? 'RAG' : 'Agentes RAG'} ({ragEnabled ? activeRagAgentsForMode : 0})
                </span>
              </button>
            )}

            <button
              type="button"
              onClick={() => setManagerOpen((prev) => !prev)}
              aria-expanded={managerOpen}
              className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-[11px] font-semibold whitespace-nowrap tabular-nums transition-colors ${
                isMobileSurface ? 'min-h-[38px]' : 'min-h-[32px]'
              } ${
                managerOpen
                  ? 'border-slate-900 bg-slate-900 text-white'
                  : 'border-slate-200 bg-slate-50 text-slate-800 hover:bg-slate-100'
              }`}
            >
              <MessagesSquare className="h-3.5 w-3.5" aria-hidden="true" />
              <span>
                {isMobileSurface ? 'Gerir' : 'Gerir Conversas'} ({conversations.length})
                {pendingQueueCount > 0 ? ` · ${pendingQueueCount}` : ''}
              </span>
            </button>
            {activeTjeAuth && !isMobileSurface && (
              <span className="hidden sm:inline text-slate-600 tabular-nums">
                {activeTjeAuth.tribunalCode} · {activeTjeAuth.processOrActNumber}
              </span>
            )}
            <button
              type="button"
              onClick={onOpenTjeModal}
              className={`inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-100 whitespace-nowrap ${
                isMobileSurface ? 'min-h-[38px]' : 'min-h-[30px]'
              }`}
            >
              <Scale className="h-3 w-3 text-blue-700" aria-hidden="true" />
              <span>{activeTjeAuth ? 'Gerir TJE' : 'TJE'}</span>
            </button>
          </div>
        </div>
      </div>

      <div
        className={`flex-1 overflow-y-auto ${
          isMobileSurface ? 'px-3.5 py-4' : 'px-4 py-6 sm:px-8'
        }`}
      >
        <div className="mx-auto max-w-3xl">
          {showRagButtonInChat && ragPanelOpen && (
            <RagAgentsApiPanel
              variant="embedded"
              activeSurface={activeSurface}
              structuredMode={structuredMode}
              ragEnabled={ragEnabled}
              ragUseEmbeddings={ragUseEmbeddings}
              ragAgents={ragAgents}
              ragDocuments={ragDocuments}
              contacts={contacts}
              sectorRecords={sectorRecords}
              atlasNodes={atlasNodes}
              communicationMessages={communicationMessages}
              onToggleRagEnabled={onToggleRagEnabled}
              onToggleUseEmbeddings={onToggleUseEmbeddings}
              onSaveAgent={onSaveRagAgent}
              onDeleteAgent={onDeleteRagAgent}
              onSaveDocument={onSaveRagDocument}
              onDeleteDocument={onDeleteRagDocument}
              showRagButtonInChat={showRagButtonInChat}
              onToggleShowRagButton={onToggleShowRagButton}
              onOpenApiStudio={onOpenApiStudio}
              onClose={() => setRagPanelOpen(false)}
            />
          )}
          {managerOpen && (
            <ConversationManagerPanel
              conversations={conversations}
              activeConversationId={activeConversationId}
              queuedQuestions={queuedQuestions}
              communicationMessages={communicationMessages}
              isLoading={isLoading}
              isProcessingQueue={isProcessingQueue}
              activeSurface={activeSurface}
              onClose={() => setManagerOpen(false)}
              onSelectConversation={(id) => onSelectConversation(id)}
              onCreateConversation={onCreateConversation}
              onRenameConversation={onRenameConversation}
              onDeleteConversation={onDeleteConversation}
              onAnswerPendingInConversation={(convId) => {
                onAnswerPendingInConversation(convId);
                setManagerOpen(false);
              }}
              onAddQueuedQuestions={onAddQueuedQuestions}
              onUpdateQueuedQuestion={onUpdateQueuedQuestion}
              onRemoveQueuedQuestion={onRemoveQueuedQuestion}
              onClearAnsweredQuestions={onClearAnsweredQuestions}
              onRunSingleQueuedQuestion={onRunSingleQueuedQuestion}
              onRunAllPendingQuestions={onRunAllPendingQuestions}
              onAskAiAboutCommMessage={onAskAiAboutCommMessage}
            />
          )}
          {structuredMode === 'atlas_maps' && onPublishAtlasNode && onFocusAtlasNodeOnMap && (
            <AtlasMapsNetworkPanel
              variant="embedded"
              activeSurface={activeSurface}
              authUid={authUid}
              authorName={persona.userName || 'Participante'}
              referenceRegion={persona.referenceRegion}
              detectedRegionLabel={detectedRegionLabel}
              userLocation={userLocation}
              isLocating={isLocating}
              atlasNodes={atlasNodes}
              messages={messages}
              isLoading={isLoading}
              onRequestLocation={() => onRequestLocation?.()}
              onAskAtlas={(prompt) => (onAskAtlas ? onAskAtlas(prompt) : onSendMessage(prompt))}
              onPublishNode={onPublishAtlasNode}
              onCloseNode={(id) => onCloseAtlasNode?.(id)}
              onDeleteNode={(id) => onDeleteAtlasNode?.(id)}
              onFocusNodeOnMap={onFocusAtlasNodeOnMap}
              onOpenGpsQuery={(q) => onOpenGpsEmergencySearch?.(q)}
              onSaveLinkToHub={onSaveLinkToHub}
              onOpenAtlasWorkspace={onOpenAtlasWorkspace}
              onOpenGpsMap={onOpenGpsMap}
            />
          )}
          {(structuredMode === 'saude_seguranca' || structuredMode === 'emergencia_tje') && (
            <StructuredHealthSecurityPanel
              structuredMode={structuredMode}
              activeTjeAuth={activeTjeAuth}
              emergencyProtocols={emergencyProtocols}
              sectorRecords={sectorRecords}
              contacts={contacts}
              userLocation={userLocation}
              referenceRegion={activeRegionText}
              isLoading={isLoading}
              onSubmitProtocol={onSubmitStructuredProtocol}
              onUpdateProtocolStatus={onUpdateProtocolStatus}
              onDeleteProtocol={onDeleteProtocol}
              onOpenTjeModal={onOpenTjeModal}
              onOpenGpsEmergencySearch={onOpenGpsEmergencySearch}
            />
          )}
          {messages.length === 0 ? (
            <div
              className={`flex flex-col items-center justify-center text-center ${
                isMobileSurface ? 'min-h-[34vh] py-4' : 'min-h-[52vh] py-8'
              }`}
            >
              <div
                className={`mb-4 overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xs ${
                  isMobileSurface ? 'h-14 w-14' : 'h-16 w-16'
                }`}
              >
                {!imgFailed ? (
                  <img
                    src={EMBLEM_URL}
                    alt="Emblema arquitetônico da IAI Magnos"
                    referrerPolicy="no-referrer"
                    onError={() => setImgFailed(true)}
                    className="h-full w-full object-cover"
                  />
                ) : (
                  <div className="flex h-full w-full items-center justify-center bg-slate-900 text-lg font-semibold tracking-tight text-white">
                    IAI
                  </div>
                )}
              </div>

              <h1
                className={`font-semibold tracking-tight text-slate-900 ${
                  isMobileSurface ? 'text-xl' : 'text-2xl sm:text-3xl'
                }`}
                style={{ textWrap: 'balance' }}
              >
                IAI Magnos
              </h1>
              <p className="mt-1.5 text-xs sm:text-sm text-slate-500">
                Inteligência Artificial Internacional · Usuário ativo: {persona.userName || 'Magnos'}
              </p>

              <blockquote
                className={`mt-4 max-w-xl rounded-xl border border-slate-200 bg-white text-slate-800 leading-relaxed shadow-xs ${
                  isMobileSurface ? 'px-4 py-3 text-sm' : 'px-5 py-3.5 text-sm sm:text-base'
                }`}
              >
                “{persona.greetingPhrase.trim() || 'Sim, sou a IAI Magnos. Como posso ajudar você hoje?'}”
              </blockquote>
            </div>
          ) : (
            <div className="space-y-5 pb-4">
              {messages.map((msg, index) => {
                const isUser = msg.role === 'user';
                return (
                  <div
                    key={msg.id}
                    className={`flex flex-col ${isUser ? 'items-end' : 'items-start'}`}
                  >
                    <div
                      className={`max-w-[94%] sm:max-w-[88%] rounded-xl px-4 py-3.5 ${
                        isUser
                          ? 'bg-slate-900 text-white'
                          : 'border border-slate-200 bg-white text-slate-900'
                      }`}
                    >
                      <div className="mb-1.5 flex items-center justify-between gap-4 text-xs">
                        <span
                          className={
                            isUser
                              ? 'font-medium text-slate-300'
                              : 'font-semibold text-slate-700'
                          }
                        >
                          {isUser ? persona.userName || 'Magnos' : 'IAI Magnos'}
                        </span>
                        <span className="tabular-nums text-slate-400">
                          {formatTime(msg.timestamp)}
                        </span>
                      </div>

                      {msg.error ? (
                        <div className="space-y-2.5 text-sm text-red-700">
                          <p>{msg.error}</p>
                          <button
                            type="button"
                            onClick={() => onRetryMessage(index)}
                            className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-red-200 bg-red-50 px-3 py-1.5 text-xs font-medium text-red-800 hover:bg-red-100 focus-visible:outline-2 focus-visible:outline-red-600"
                          >
                            <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                            <span>Tentar novamente</span>
                          </button>
                        </div>
                      ) : (
                        <div className="whitespace-pre-wrap text-sm sm:text-[15px] leading-relaxed">
                          {msg.content}
                        </div>
                      )}

                      {!isUser && !msg.error && msg.groundingLinks && msg.groundingLinks.length > 0 && (
                        <GroundingLinksList
                          links={msg.groundingLinks}
                          region={persona.referenceRegion}
                          onSaveLinkToHub={onSaveLinkToHub}
                          onOpenInGpsMap={
                            onOpenGpsEmergencySearch
                              ? (q) => onOpenGpsEmergencySearch(q)
                              : undefined
                          }
                        />
                      )}

                      {!isUser && !msg.error && msg.ragCitations && msg.ragCitations.length > 0 && (
                        <RagCitationsDisclosure citations={msg.ragCitations} />
                      )}

                      {!isUser && !msg.error && msg.steps && msg.steps.length > 0 && (
                        <StepDisclosure steps={msg.steps} />
                      )}

                      {!isUser && !msg.error && (
                        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-2 text-xs text-slate-400">
                          <div className="flex flex-wrap items-center gap-2 tabular-nums">
                            <span>gemini-4-hydrogen</span>
                            {msg.thinkingLevel && (
                              <>
                                <span aria-hidden="true">·</span>
                                <span>
                                  {msg.thinkingLevel === 'low'
                                    ? 'Raciocínio Baixo'
                                    : 'Raciocínio Médio'}
                                </span>
                              </>
                            )}
                            {msg.usage?.total_tokens != null && (
                              <>
                                <span aria-hidden="true">·</span>
                                <span>{msg.usage.total_tokens} tokens</span>
                              </>
                            )}
                          </div>
                          <div className="flex items-center gap-1.5">
                            {onOpenUrgencyModal && (
                              <button
                                type="button"
                                onClick={() =>
                                  onOpenUrgencyModal({
                                    kind: 'servico',
                                    title: msg.content.split('\n')[0]?.slice(0, 100) || 'Urgência do Chat',
                                    priority: structuredMode === 'emergencia_tje' ? 'critica' : 'hoje',
                                    details: msg.content.slice(0, 750),
                                    regionLabel: activeRegionText || undefined,
                                    latitude: userLocation?.latitude,
                                    longitude: userLocation?.longitude,
                                    sourceContext:
                                      structuredMode === 'emergencia_tje' ? 'emergencia_tje' : 'chat',
                                  })
                                }
                                className="inline-flex min-h-[30px] items-center gap-1 rounded px-2 py-1 text-xs font-medium text-red-700 hover:bg-red-50"
                              >
                                <Siren className="h-3.5 w-3.5" aria-hidden="true" />
                                <span>Urgência</span>
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => handleCopy(msg.id, msg.content)}
                              className="inline-flex min-h-[30px] items-center gap-1 rounded px-2 py-1 text-xs font-medium text-slate-500 hover:bg-slate-100 hover:text-slate-800 focus-visible:outline-2 focus-visible:outline-blue-600"
                            >
                              {copiedId === msg.id ? (
                                <>
                                  <Check className="h-3.5 w-3.5 text-emerald-600" aria-hidden="true" />
                                  <span className="text-emerald-700">Copiado</span>
                                </>
                              ) : (
                                <>
                                  <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                                  <span>Copiar</span>
                                </>
                              )}
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}

              {hasUnansweredLastQuestion && !isLoading && (
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs text-amber-950">
                  <span>
                    Esta pergunta ainda está aguardando resposta da IAI Magnos.
                  </span>
                  <button
                    type="button"
                    onClick={() => onAnswerPendingInConversation(activeConversationId)}
                    className="inline-flex min-h-[34px] items-center gap-1.5 rounded-lg bg-blue-700 px-3 text-xs font-semibold text-white hover:bg-blue-800"
                  >
                    <Play className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>IA Responder Agora</span>
                  </button>
                </div>
              )}

              {isLoading && (
                <div className="flex flex-col items-start">
                  <div className="w-full max-w-[85%] rounded-xl border border-slate-200 bg-white p-4">
                    <div className="mb-2 text-xs font-semibold text-slate-700">
                      IAI Magnos está buscando informações...
                    </div>
                    <div className="space-y-2 animate-pulse">
                      <div className="h-3.5 w-3/4 rounded bg-slate-100" />
                      <div className="h-3.5 w-1/2 rounded bg-slate-100" />
                    </div>
                  </div>
                </div>
              )}

              <div ref={scrollEndRef} />
            </div>
          )}
        </div>
      </div>

      <div
        className={`border-t border-slate-200 bg-white ${
          isMobileSurface ? 'px-3 py-2.5' : 'px-4 py-3 sm:px-8 sm:py-4'
        }`}
      >
        <form onSubmit={handleSubmit} className="mx-auto max-w-3xl">
          <div className="rounded-xl border border-slate-200 bg-slate-50 p-2 sm:p-2.5 focus-within:border-blue-600 focus-within:bg-white transition-colors">
            <label htmlFor="chat-composer" className="sr-only">
              Mensagem para IAI Magnos
            </label>
            <textarea
              ref={composerRef}
              id="chat-composer"
              rows={isMobileSurface ? 2 : 2}
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.shiftKey) {
                  e.preventDefault();
                  handleSubmit();
                }
              }}
              placeholder="Peça produtos, serviços, hospitais, táxis ou socorro..."
              className="w-full resize-none bg-transparent px-2 py-1 text-base sm:text-[15px] text-slate-900 placeholder:text-slate-400 focus:outline-none"
            />

            <div
              className={`mt-2 flex items-center justify-between gap-2 border-t border-slate-200/80 pt-2 ${
                isMobileSurface ? 'flex-nowrap' : 'flex-wrap'
              }`}
            >
              <div
                className={`flex items-center gap-1.5 min-w-0 ${
                  isMobileSurface ? 'flex-1 overflow-x-auto no-scrollbar flex-nowrap' : 'flex-wrap'
                }`}
              >
                <button
                  type="button"
                  onClick={() =>
                    onUpdatePersona((prev) => ({
                      ...prev,
                      tools: {
                        googleMaps: !prev.tools.googleMaps,
                        codeExecution: false,
                        googleSearch: false,
                        urlContext: false,
                      },
                    }))
                  }
                  className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-blue-600 ${
                    isMobileSurface ? 'min-h-[38px]' : 'min-h-[36px]'
                  } ${
                    persona.tools.googleMaps
                      ? 'bg-blue-50 text-blue-800 border border-blue-200'
                      : 'text-slate-600 hover:bg-slate-200/60 border border-transparent'
                  }`}
                  title="Ativa pesquisa em tempo real conectada ao Google Maps"
                >
                  <MapPin className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>{isMobileSurface ? 'Maps' : 'Google Maps (Tempo Real)'}</span>
                </button>

                <button
                  type="button"
                  onClick={() =>
                    onUpdatePersona((prev) => ({
                      ...prev,
                      tools: {
                        ...prev.tools,
                        googleMaps: false,
                        googleSearch: !prev.tools.googleSearch,
                      },
                    }))
                  }
                  className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-blue-600 ${
                    isMobileSurface ? 'min-h-[38px]' : 'min-h-[36px]'
                  } ${
                    persona.tools.googleSearch
                      ? 'bg-blue-50 text-blue-800 border border-blue-200'
                      : 'text-slate-600 hover:bg-slate-200/60 border border-transparent'
                  }`}
                >
                  <Globe className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>{isMobileSurface ? 'Web' : 'Pesquisa Web'}</span>
                </button>

                <button
                  type="button"
                  onClick={() =>
                    onUpdatePersona((prev) => ({
                      ...prev,
                      tools: {
                        ...prev.tools,
                        googleMaps: false,
                        codeExecution: !prev.tools.codeExecution,
                      },
                    }))
                  }
                  className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-blue-600 ${
                    isMobileSurface ? 'min-h-[38px]' : 'min-h-[36px]'
                  } ${
                    persona.tools.codeExecution
                      ? 'bg-blue-50 text-blue-800 border border-blue-200'
                      : 'text-slate-600 hover:bg-slate-200/60 border border-transparent'
                  }`}
                >
                  <Code2 className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>{isMobileSurface ? 'Python' : 'Código Python'}</span>
                </button>

                <button
                  type="button"
                  onClick={() =>
                    onUpdatePersona((prev) => ({
                      ...prev,
                      tools: {
                        ...prev.tools,
                        googleMaps: false,
                        urlContext: !prev.tools.urlContext,
                      },
                    }))
                  }
                  className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-blue-600 ${
                    isMobileSurface ? 'min-h-[38px]' : 'min-h-[36px]'
                  } ${
                    persona.tools.urlContext
                      ? 'bg-blue-50 text-blue-800 border border-blue-200'
                      : 'text-slate-600 hover:bg-slate-200/60 border border-transparent'
                  }`}
                >
                  <Link2 className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>{isMobileSurface ? 'URL' : 'Contexto URL'}</span>
                </button>

                <button
                  type="button"
                  onClick={() =>
                    onUpdatePersona((prev) => ({
                      ...prev,
                      analyticalBaseEnabled: !(prev.analyticalBaseEnabled !== false),
                    }))
                  }
                  title="Injeta indicadores agregados e tabelas da Base Analítica de Dados nas respostas da Gemini"
                  className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-blue-600 ${
                    isMobileSurface ? 'min-h-[38px]' : 'min-h-[36px]'
                  } ${
                    persona.analyticalBaseEnabled !== false
                      ? 'bg-blue-50 text-blue-800 border border-blue-200'
                      : 'text-slate-600 hover:bg-slate-200/60 border border-transparent'
                  }`}
                >
                  <BarChart3 className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>{isMobileSurface ? 'Analítica' : 'Base Analítica'}</span>
                </button>

                <label htmlFor="thinking-select" className="sr-only">
                  Nível de raciocínio Gemini (Baixo a Médio)
                </label>
                <select
                  id="thinking-select"
                  value={persona.thinkingLevel === 'low' ? 'low' : 'medium'}
                  onChange={(e) =>
                    onUpdatePersona((prev) => ({
                      ...prev,
                      thinkingLevel: (e.target.value === 'low' ? 'low' : 'medium') as ThinkingLevelOption,
                    }))
                  }
                  className={`rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 focus:border-blue-600 focus:outline-none shrink-0 ${
                    isMobileSurface ? 'min-h-[38px]' : 'min-h-[36px]'
                  }`}
                >
                  {THINKING_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {isMobileSurface ? opt.label : `Raciocínio: ${opt.label}`}
                    </option>
                  ))}
                </select>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="submit"
                  disabled={!input.trim() || isLoading}
                  className={`inline-flex items-center gap-2 rounded-lg bg-blue-700 px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-blue-800 disabled:cursor-not-allowed disabled:bg-slate-300 whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-blue-600 focus-visible:outline-offset-2 ${
                    isMobileSurface ? 'min-h-[44px]' : 'min-h-[40px]'
                  }`}
                >
                  <Send className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Enviar</span>
                </button>
              </div>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}
