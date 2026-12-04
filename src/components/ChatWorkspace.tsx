import {
  BedDouble,
  BookmarkPlus,
  Briefcase,
  CarTaxiFront,
  Check,
  ChevronDown,
  ChevronRight,
  Code2,
  Copy,
  Crosshair,
  ExternalLink,
  Fuel,
  Globe,
  GraduationCap,
  Hospital,
  Link2,
  MapPin,
  Navigation,
  Phone,
  Pill,
  Radio,
  RotateCcw,
  Send,
  ShieldAlert,
  Terminal,
  Users,
  X,
} from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import type {
  ChatMessage,
  ContactHubEntry,
  GroundingLink,
  InteractionStep,
  PersonaConfig,
  ThinkingLevelOption,
  UserCoordinates,
} from '../types';

const EMBLEM_URL = '/src/assets/images/iai_magnos_emblem_1796311734953.jpg';

interface ChatWorkspaceProps {
  messages: ChatMessage[];
  persona: PersonaConfig;
  isLoading: boolean;
  userLocation: UserCoordinates | null;
  locationError: string | null;
  isLocating: boolean;
  liveTrackingEnabled?: boolean;
  regionLocatorEnabled?: boolean;
  detectedRegionLabel?: string | null;
  onLocateMyRegion?: () => void;
  onToggleRegionLocator?: () => void;
  onRequestLocation: () => void;
  onToggleLiveTracking?: () => void;
  onClearLocation: () => void;
  onSendMessage: (text: string) => void;
  onRetryMessage: (messageIndex: number) => void;
  onUpdatePersona: (updater: (prev: PersonaConfig) => PersonaConfig) => void;
  onSaveLinkToHub: (entry: Omit<ContactHubEntry, 'id' | 'createdAt'>) => void;
  onOpenContactsHub: () => void;
  onOpenNetworkLaunch?: () => void;
}

const QUICK_SERVICE_CATEGORIES = [
  {
    id: 'telefones',
    label: 'Telefones Úteis',
    icon: Phone,
    query: 'Liste os principais telefones de emergência e contatos úteis de utilidade pública',
    requiresRegionIfNoGps: false,
  },
  {
    id: 'taxis',
    label: 'Táxis na Área',
    icon: CarTaxiFront,
    query: 'Busque pontos de táxi, cooperativas e centrais de rádio táxi na área com endereço e número de telefone para contato',
    requiresRegionIfNoGps: true,
  },
  {
    id: 'socorro',
    label: 'Locais de Socorro',
    icon: ShieldAlert,
    query: 'Busque locais de socorro, pronto-socorros, bombeiros e delegacias',
    requiresRegionIfNoGps: true,
  },
  {
    id: 'abastecimento',
    label: 'Abastecimento e Conveniência',
    icon: Fuel,
    query: 'Busque postos de combustível, lojas de conveniência e pontos de abastecimento',
    requiresRegionIfNoGps: true,
  },
  {
    id: 'hospitais',
    label: 'Hospitais',
    icon: Hospital,
    query: 'Busque hospitais e centros médicos com endereço e telefone se disponível',
    requiresRegionIfNoGps: true,
  },
  {
    id: 'farmacias',
    label: 'Farmácias',
    icon: Pill,
    query: 'Busque farmácias e drogarias (destacando unidades 24 horas se houver)',
    requiresRegionIfNoGps: true,
  },
  {
    id: 'escolas',
    label: 'Escolas',
    icon: GraduationCap,
    query: 'Busque escolas, colégios e instituições de ensino',
    requiresRegionIfNoGps: true,
  },
  {
    id: 'hoteis',
    label: 'Descanso e Hotéis',
    icon: BedDouble,
    query: 'Busque hotéis, pousadas e locais de descanso para hospedagem',
    requiresRegionIfNoGps: true,
  },
  {
    id: 'empresarial',
    label: 'Empresas e Fornecedores',
    icon: Briefcase,
    query: 'Busque empresas, fornecedores de produtos e prestadores de serviços específicos com contato',
    requiresRegionIfNoGps: true,
  },
] as const;

const THINKING_OPTIONS: Array<{ value: ThinkingLevelOption; label: string }> = [
  { value: 'low', label: 'Baixo' },
  { value: 'medium', label: 'Médio' },
  { value: 'high', label: 'Alto' },
  { value: 'xhigh', label: 'Máximo' },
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
}: {
  links: GroundingLink[];
  region: string;
  onSaveLinkToHub: (entry: Omit<ContactHubEntry, 'id' | 'createdAt'>) => void;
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
            {link.snippets && link.snippets.length > 0 && (
              <p className="mt-1 text-slate-600 leading-relaxed">{link.snippets[0]}</p>
            )}
          </li>
        ))}
      </ul>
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
  locationError,
  isLocating,
  liveTrackingEnabled = false,
  regionLocatorEnabled = true,
  detectedRegionLabel = null,
  onLocateMyRegion,
  onToggleRegionLocator,
  onRequestLocation,
  onToggleLiveTracking,
  onClearLocation,
  onSendMessage,
  onRetryMessage,
  onUpdatePersona,
  onSaveLinkToHub,
  onOpenContactsHub,
  onOpenNetworkLaunch,
}: ChatWorkspaceProps) {
  const [input, setInput] = useState('');
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [imgFailed, setImgFailed] = useState(false);
  const scrollEndRef = useRef<HTMLDivElement>(null);
  const composerRef = useRef<HTMLTextAreaElement>(null);

  const activeRegionText = (detectedRegionLabel || persona.referenceRegion).trim();
  const trimmedInput = input.trim();
  const googleMapsShortcutUrl = trimmedInput
    ? userLocation
      ? `https://www.google.com/maps/search/${encodeURIComponent(
          activeRegionText ? `${trimmedInput} ${activeRegionText}` : trimmedInput
        )}/@${userLocation.latitude},${userLocation.longitude},15z`
      : `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(
          activeRegionText ? `${trimmedInput}, ${activeRegionText}` : trimmedInput
        )}`
    : userLocation
    ? `https://www.google.com/maps/search/?api=1&query=${userLocation.latitude},${userLocation.longitude}`
    : activeRegionText
    ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(activeRegionText)}`
    : 'https://www.google.com/maps';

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

  const handleQuickCategory = (category: (typeof QUICK_SERVICE_CATEGORIES)[number]) => {
    if (isLoading) return;

    if (!persona.tools.googleMaps && category.id !== 'telefones') {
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

    const region = persona.referenceRegion.trim();
    if (userLocation) {
      const prompt = region
        ? `${category.query} perto da minha localização atual (região de ${region}).`
        : `${category.query} perto da minha localização atual.`;
      onSendMessage(prompt);
      return;
    }

    if (region) {
      onSendMessage(`${category.query} em ${region}.`);
      return;
    }

    if (!category.requiresRegionIfNoGps) {
      onSendMessage(`${category.query}.`);
      return;
    }

    setInput(`${category.query} em `);
    composerRef.current?.focus();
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
      <div className="flex-1 overflow-y-auto px-4 py-6 sm:px-8">
        <div className="mx-auto max-w-3xl">
          {messages.length === 0 ? (
            <div className="py-4 sm:py-6">
              <div className="flex flex-col items-center text-center">
                <div className="mb-4 h-16 w-16 overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xs">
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
                  className="text-2xl sm:text-3xl font-semibold tracking-tight text-slate-900"
                  style={{ textWrap: 'balance' }}
                >
                  IAI Magnos
                </h1>
                <p className="mt-1.5 text-sm text-slate-500">
                  Inteligência Artificial Internacional · Usuário ativo: {persona.userName || 'Magnos'}
                </p>

                {persona.greetingEnabled && persona.greetingPhrase.trim() && (
                  <blockquote className="mt-5 max-w-xl rounded-xl border border-slate-200 bg-white px-5 py-3.5 text-sm sm:text-base text-slate-800 leading-relaxed">
                    “{persona.greetingPhrase}”
                  </blockquote>
                )}
              </div>

              <div className="mt-7">
                <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                  <h2 className="text-xs font-semibold text-slate-700">
                    Busca rápida de serviços, empresas e contatos úteis
                  </h2>
                  <div className="flex flex-wrap items-center gap-2 text-xs text-slate-600">
                    <span>
                      {detectedRegionLabel
                        ? `Minha região ativa: ${detectedRegionLabel}`
                        : userLocation && persona.referenceRegion.trim()
                        ? `Minha região: ${persona.referenceRegion.trim()}`
                        : userLocation
                        ? 'GPS ativo para busca próxima'
                        : persona.referenceRegion.trim()
                        ? `Região: ${persona.referenceRegion.trim()}`
                        : 'Informe a cidade abaixo ou ative o localizador'}
                    </span>
                    {onLocateMyRegion && (
                      <button
                        type="button"
                        onClick={onLocateMyRegion}
                        disabled={isLocating}
                        className="inline-flex min-h-[28px] items-center gap-1 rounded-md border border-blue-200 bg-blue-50 px-2 py-0.5 text-[11px] font-semibold text-blue-800 hover:bg-blue-100 disabled:opacity-50"
                      >
                        <Crosshair className="h-3 w-3" aria-hidden="true" />
                        <span>{isLocating ? 'Localizando...' : 'Localizar Minha Região'}</span>
                      </button>
                    )}
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                  {QUICK_SERVICE_CATEGORIES.map((cat) => {
                    const IconComponent = cat.icon;
                    return (
                      <button
                        key={cat.id}
                        type="button"
                        onClick={() => handleQuickCategory(cat)}
                        className="group flex min-h-[46px] items-center gap-3 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-left transition-colors hover:border-blue-300 hover:bg-blue-50/30 focus-visible:outline-2 focus-visible:outline-blue-600"
                      >
                        <IconComponent
                          className="h-4 w-4 shrink-0 text-blue-700"
                          aria-hidden="true"
                        />
                        <span className="text-sm font-medium text-slate-900 group-hover:text-blue-800">
                          {cat.label}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="mt-6 grid grid-cols-1 gap-3 sm:grid-cols-2">
                <button
                  type="button"
                  onClick={() => onSendMessage('Olá, quem é você e como pode me ajudar hoje?')}
                  className="flex flex-col items-start rounded-xl border border-slate-200 bg-white p-4 text-left transition-colors hover:border-blue-300 hover:bg-blue-50/30 focus-visible:outline-2 focus-visible:outline-blue-600"
                >
                  <span className="text-sm font-semibold text-slate-900">
                    Confirmar identidade da IAI Magnos
                  </span>
                  <span className="mt-1 text-xs text-slate-500">
                    Testa a saudação oficial configurada para {persona.userName || 'Magnos'}.
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() =>
                    onSendMessage(
                      'Preciso encontrar fornecedores de embalagens e serviços logísticos na região com telefone de contato.'
                    )
                  }
                  className="flex flex-col items-start rounded-xl border border-slate-200 bg-white p-4 text-left transition-colors hover:border-blue-300 hover:bg-blue-50/30 focus-visible:outline-2 focus-visible:outline-blue-600"
                >
                  <span className="text-sm font-semibold text-slate-900">
                    Auxílio empresarial B2B e contatos
                  </span>
                  <span className="mt-1 text-xs text-slate-500">
                    Localiza empresas, produtos e contatos diretos das entidades.
                  </span>
                </button>
              </div>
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
                        />
                      )}

                      {!isUser && !msg.error && msg.steps && msg.steps.length > 0 && (
                        <StepDisclosure steps={msg.steps} />
                      )}

                      {!isUser && !msg.error && (
                        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-2 text-xs text-slate-400">
                          <div className="flex items-center gap-2 tabular-nums">
                            <span>gemini-4-hydrogen</span>
                            {msg.usage?.total_tokens != null && (
                              <>
                                <span aria-hidden="true">·</span>
                                <span>{msg.usage.total_tokens} tokens</span>
                              </>
                            )}
                          </div>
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
                      )}
                    </div>
                  </div>
                );
              })}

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

      <div className="border-t border-slate-200 bg-white px-4 py-3 sm:px-8 sm:py-4">
        <form onSubmit={handleSubmit} className="mx-auto max-w-3xl space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <div className="flex flex-wrap items-center gap-2">
              <div className="relative flex items-center">
                <MapPin
                  className="pointer-events-none absolute left-2.5 h-3.5 w-3.5 text-slate-400"
                  aria-hidden="true"
                />
                <input
                  type="text"
                  value={persona.referenceRegion}
                  onChange={(e) =>
                    onUpdatePersona((prev) => ({
                      ...prev,
                      referenceRegion: e.target.value,
                    }))
                  }
                  placeholder="Cidade ou bairro (ex: Goiânia, GO)"
                  aria-label="Cidade ou região de referência"
                  className="min-h-[36px] w-52 sm:w-60 rounded-lg border border-slate-200 bg-slate-50 pl-8 pr-2.5 text-xs text-slate-800 placeholder:text-slate-400 focus:border-blue-600 focus:bg-white focus:outline-none"
                />
              </div>

              {onLocateMyRegion && (
                <button
                  type="button"
                  onClick={onLocateMyRegion}
                  disabled={isLocating}
                  className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-blue-200 bg-blue-50 px-2.5 py-1 text-xs font-semibold text-blue-800 hover:bg-blue-100 disabled:opacity-50 whitespace-nowrap shrink-0"
                >
                  <Crosshair className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>{isLocating ? 'Localizando região...' : 'Localizar Minha Região'}</span>
                </button>
              )}

              {onToggleRegionLocator && (
                <button
                  type="button"
                  onClick={onToggleRegionLocator}
                  aria-pressed={regionLocatorEnabled}
                  className={`inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs font-medium whitespace-nowrap shrink-0 transition-colors ${
                    regionLocatorEnabled
                      ? 'border-emerald-300 bg-emerald-50 text-emerald-800'
                      : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                  }`}
                >
                  <MapPin className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>{regionLocatorEnabled ? 'Auto-região: Ativa' : 'Auto-região: Manual'}</span>
                </button>
              )}

              {userLocation ? (
                <button
                  type="button"
                  onClick={onClearLocation}
                  className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0"
                >
                  <Crosshair className="h-3.5 w-3.5 text-blue-700" aria-hidden="true" />
                  <span className="tabular-nums">
                    GPS ({userLocation.latitude.toFixed(3)}, {userLocation.longitude.toFixed(3)})
                  </span>
                  <X className="h-3 w-3 ml-0.5" aria-hidden="true" />
                </button>
              ) : (
                <button
                  type="button"
                  onClick={onRequestLocation}
                  disabled={isLocating}
                  className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50 whitespace-nowrap shrink-0"
                >
                  <Crosshair className="h-3.5 w-3.5 text-slate-500" aria-hidden="true" />
                  <span>{isLocating ? 'Obtendo GPS...' : 'Usar meu GPS'}</span>
                </button>
              )}

              {onToggleLiveTracking && (
                <button
                  type="button"
                  onClick={onToggleLiveTracking}
                  aria-pressed={liveTrackingEnabled}
                  className={`inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs font-medium whitespace-nowrap shrink-0 transition-colors ${
                    liveTrackingEnabled
                      ? 'border-emerald-300 bg-emerald-50 text-emerald-800'
                      : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                  }`}
                >
                  <Navigation className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>{liveTrackingEnabled ? 'GPS ao Vivo Ativo' : 'GPS ao Vivo'}</span>
                </button>
              )}

              <a
                href={googleMapsShortcutUrl}
                target="_blank"
                rel="noopener noreferrer"
                onClick={() => {
                  if (!userLocation && !isLocating) {
                    onRequestLocation();
                  }
                }}
                title={
                  userLocation
                    ? `Abrir localização atual (${userLocation.latitude.toFixed(5)}, ${userLocation.longitude.toFixed(5)}) no Google Maps`
                    : 'Abrir atalho direto no Google Maps'
                }
                className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-blue-200 bg-white px-2.5 py-1 text-xs font-semibold text-blue-700 hover:bg-blue-50 whitespace-nowrap shrink-0"
              >
                <MapPin className="h-3.5 w-3.5" aria-hidden="true" />
                <span>
                  {trimmedInput
                    ? 'Buscar no Google Maps'
                    : userLocation
                    ? 'Google Maps · Localização atual'
                    : 'Google Maps'}
                </span>
                <ExternalLink className="h-3 w-3" aria-hidden="true" />
              </a>

              {onOpenNetworkLaunch && (
                <button
                  type="button"
                  onClick={onOpenNetworkLaunch}
                  className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-blue-200 bg-blue-50/70 px-2.5 py-1 text-xs font-semibold text-blue-800 hover:bg-blue-100 whitespace-nowrap shrink-0"
                >
                  <Radio className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Lançar na Rede</span>
                </button>
              )}
            </div>

            <button
              type="button"
              onClick={onOpenContactsHub}
              className="inline-flex xl:hidden min-h-[36px] items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-medium text-slate-800 hover:bg-slate-100 whitespace-nowrap shrink-0"
            >
              <Users className="h-3.5 w-3.5 text-blue-700" aria-hidden="true" />
              <span>Hub de Contatos</span>
            </button>
          </div>

          {detectedRegionLabel && (
            <div className="text-xs text-slate-600">
              Região identificada pelo Localizador Minha Região:{' '}
              <span className="font-semibold text-slate-900">{detectedRegionLabel}</span>
            </div>
          )}

          {locationError && (
            <div className="text-xs text-red-600">{locationError}</div>
          )}

          <div className="rounded-xl border border-slate-200 bg-slate-50 p-2.5 focus-within:border-blue-600 focus-within:bg-white transition-colors">
            <label htmlFor="chat-composer" className="sr-only">
              Mensagem para IAI Magnos
            </label>
            <textarea
              ref={composerRef}
              id="chat-composer"
              rows={2}
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.shiftKey) {
                  e.preventDefault();
                  handleSubmit();
                }
              }}
              placeholder="Peça produtos, serviços para empresas, telefones úteis, socorro, hospitais, escolas, farmácias ou hotéis..."
              className="w-full resize-none bg-transparent px-2 py-1 text-sm sm:text-[15px] text-slate-900 placeholder:text-slate-400 focus:outline-none"
            />

            <div className="mt-2 flex flex-wrap items-center justify-between gap-2 border-t border-slate-200/80 pt-2">
              <div className="flex flex-wrap items-center gap-1.5">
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
                  className={`inline-flex min-h-[36px] items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-blue-600 ${
                    persona.tools.googleMaps
                      ? 'bg-blue-50 text-blue-800 border border-blue-200'
                      : 'text-slate-600 hover:bg-slate-200/60 border border-transparent'
                  }`}
                  title="Ativa pesquisa em tempo real conectada ao Google Maps"
                >
                  <MapPin className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Google Maps (Tempo Real)</span>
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
                  className={`inline-flex min-h-[36px] items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-blue-600 ${
                    persona.tools.googleSearch
                      ? 'bg-blue-50 text-blue-800 border border-blue-200'
                      : 'text-slate-600 hover:bg-slate-200/60 border border-transparent'
                  }`}
                >
                  <Globe className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Pesquisa Web</span>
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
                  className={`inline-flex min-h-[36px] items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-blue-600 ${
                    persona.tools.codeExecution
                      ? 'bg-blue-50 text-blue-800 border border-blue-200'
                      : 'text-slate-600 hover:bg-slate-200/60 border border-transparent'
                  }`}
                >
                  <Code2 className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Código Python</span>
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
                  className={`inline-flex min-h-[36px] items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-blue-600 ${
                    persona.tools.urlContext
                      ? 'bg-blue-50 text-blue-800 border border-blue-200'
                      : 'text-slate-600 hover:bg-slate-200/60 border border-transparent'
                  }`}
                >
                  <Link2 className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Contexto URL</span>
                </button>

                <label htmlFor="thinking-select" className="sr-only">
                  Nível de raciocínio
                </label>
                <select
                  id="thinking-select"
                  value={persona.thinkingLevel}
                  onChange={(e) =>
                    onUpdatePersona((prev) => ({
                      ...prev,
                      thinkingLevel: e.target.value as ThinkingLevelOption,
                    }))
                  }
                  className="min-h-[36px] rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 focus:border-blue-600 focus:outline-none"
                >
                  {THINKING_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      Raciocínio: {opt.label}
                    </option>
                  ))}
                </select>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="submit"
                  disabled={!input.trim() || isLoading}
                  className="inline-flex min-h-[40px] items-center gap-2 rounded-lg bg-blue-700 px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-blue-800 disabled:cursor-not-allowed disabled:bg-slate-300 whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-blue-600 focus-visible:outline-offset-2"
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
