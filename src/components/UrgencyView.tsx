import {
  CheckCircle2,
  Clock,
  ExternalLink,
  MapPin,
  MessageSquare,
  Package,
  Phone,
  Plus,
  RotateCcw,
  Scale,
  Search,
  Siren,
  Trash2,
  Wrench,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import { calculateDistanceKm } from '../services/networkService';
import type {
  UrgencyModalPrefill,
  UrgentItem,
  UrgentItemKind,
  UrgentPriority,
  UrgentStatus,
  UserCoordinates,
} from '../types';

interface UrgencyViewProps {
  items: UrgentItem[];
  userLocation: UserCoordinates | null;
  referenceRegion: string;
  isSignedIn: boolean;
  onOpenAddModal: (prefill?: UrgencyModalPrefill) => void;
  onUpdateStatus: (id: string, status: UrgentStatus) => void;
  onDeleteItem: (id: string) => void;
  onOpenUrgencyOnMap: (item: UrgentItem) => void;
  onAskInChat: (prompt: string) => void;
  onOpenStructuredHealthSecurity?: () => void;
}

const PRIORITY_LABEL: Record<UrgentPriority, string> = {
  critica: 'Crítica',
  hoje: 'Hoje',
  '48h': '48h',
};

const STATUS_LABEL: Record<UrgentStatus, string> = {
  em_aberto: 'Em aberto',
  em_atendimento: 'Em atendimento',
  resolvido: 'Resolvido',
};

export function UrgencyView({
  items,
  userLocation,
  referenceRegion,
  isSignedIn,
  onOpenAddModal,
  onUpdateStatus,
  onDeleteItem,
  onOpenUrgencyOnMap,
  onAskInChat,
  onOpenStructuredHealthSecurity,
}: UrgencyViewProps) {
  const [statusFilter, setStatusFilter] = useState<'em_aberto' | 'em_atendimento' | 'resolvido' | 'todos'>(
    'em_aberto'
  );
  const [kindFilter, setKindFilter] = useState<'todos' | UrgentItemKind>('todos');
  const [searchQuery, setSearchQuery] = useState('');

  const counts = useMemo(() => {
    let open = 0;
    let criticalOpen = 0;
    let inProgress = 0;
    let resolved = 0;
    for (const item of items) {
      if (item.status === 'em_aberto') {
        open++;
        if (item.priority === 'critica') criticalOpen++;
      } else if (item.status === 'em_atendimento') {
        inProgress++;
      } else if (item.status === 'resolvido') {
        resolved++;
      }
    }
    return { open, criticalOpen, inProgress, resolved };
  }, [items]);

  const filteredItems = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return items.filter((item) => {
      if (statusFilter !== 'todos' && item.status !== statusFilter) return false;
      if (kindFilter !== 'todos' && item.kind !== kindFilter) return false;
      if (!q) return true;
      return (
        item.title.toLowerCase().includes(q) ||
        (item.details ?? '').toLowerCase().includes(q) ||
        (item.ramo ?? '').toLowerCase().includes(q) ||
        (item.setor ?? '').toLowerCase().includes(q) ||
        (item.contactInfo ?? '').toLowerCase().includes(q) ||
        (item.regionLabel ?? '').toLowerCase().includes(q)
      );
    });
  }, [items, statusFilter, kindFilter, searchQuery]);

  return (
    <div className="h-full overflow-y-auto bg-slate-50 px-4 py-6 sm:px-8 sm:py-8">
      <div className="mx-auto max-w-5xl space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-200 pb-5">
          <div>
            <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-red-700">
              <Siren className="h-4 w-4" aria-hidden="true" />
              <span>Central de Pontos de Urgência</span>
            </div>
            <h1 className="mt-1 text-xl sm:text-2xl font-semibold tracking-tight text-slate-900">
              Urgência — Pontos de Urgência em Aberto
            </h1>
            <p className="mt-1 text-sm text-slate-500">
              Salve serviços ou produtos urgentes em qualquer momento, acompanhe pontos em aberto no mapa e acione atendimento imediato.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {onOpenStructuredHealthSecurity && (
              <button
                type="button"
                onClick={onOpenStructuredHealthSecurity}
                className="inline-flex min-h-[42px] items-center gap-2 rounded-lg border border-blue-200 bg-blue-50 px-3.5 py-2 text-xs font-semibold text-blue-800 hover:bg-blue-100 whitespace-nowrap"
              >
                <Scale className="h-4 w-4" aria-hidden="true" />
                <span>Modo Saúde & Segurança (TJE)</span>
              </button>
            )}
            <button
              type="button"
              onClick={() =>
                onOpenAddModal({
                  sourceContext: 'manual',
                  regionLabel: referenceRegion || undefined,
                })
              }
              className="inline-flex min-h-[42px] items-center gap-2 rounded-lg bg-red-600 px-4 py-2 text-xs font-semibold text-white hover:bg-red-700 whitespace-nowrap"
            >
              <Plus className="h-4 w-4" aria-hidden="true" />
              <span>Adicionar Urgência na Lista</span>
            </button>
          </div>
        </div>

        {/* Painel de Métricas dos Pontos de Urgência */}
        <section className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          <div className="rounded-xl border border-slate-200 bg-white p-3.5">
            <div className="text-[11px] font-medium text-slate-500">Pontos em Aberto</div>
            <div className="mt-1 text-xl font-semibold text-red-700 tabular-nums">
              {counts.open}
            </div>
          </div>
          <div className="rounded-xl border border-slate-200 bg-white p-3.5">
            <div className="text-[11px] font-medium text-slate-500">Críticos em Aberto</div>
            <div className="mt-1 text-xl font-semibold text-slate-900 tabular-nums">
              {counts.criticalOpen}
            </div>
          </div>
          <div className="rounded-xl border border-slate-200 bg-white p-3.5">
            <div className="text-[11px] font-medium text-slate-500">Em Atendimento</div>
            <div className="mt-1 text-xl font-semibold text-amber-700 tabular-nums">
              {counts.inProgress}
            </div>
          </div>
          <div className="rounded-xl border border-slate-200 bg-white p-3.5">
            <div className="text-[11px] font-medium text-slate-500">Resolvidos</div>
            <div className="mt-1 text-xl font-semibold text-emerald-700 tabular-nums">
              {counts.resolved}
            </div>
          </div>
        </section>

        {!isSignedIn && (
          <div className="rounded-lg border border-slate-200 bg-white px-4 py-2.5 text-xs text-slate-600">
            Modo local ativo: seus pontos de urgência estão salvos neste dispositivo. Ao entrar na sua conta, os novos registros sincronizam automaticamente na nuvem.
          </div>
        )}

        {/* Filtros de Pontos em Aberto, Tipo e Busca */}
        <section className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white p-3.5">
          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex rounded-lg bg-slate-100 p-1">
              {(
                [
                  { id: 'em_aberto', label: `Em Aberto (${counts.open})` },
                  { id: 'em_atendimento', label: `Em Atendimento (${counts.inProgress})` },
                  { id: 'resolvido', label: `Resolvidos (${counts.resolved})` },
                  { id: 'todos', label: 'Todos' },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setStatusFilter(tab.id)}
                  className={`min-h-[34px] rounded-md px-3 py-1 text-xs font-medium transition-colors whitespace-nowrap tabular-nums ${
                    statusFilter === tab.id
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            <div className="inline-flex rounded-lg bg-slate-100 p-1">
              {(
                [
                  { id: 'todos', label: 'Serviços & Produtos' },
                  { id: 'servico', label: 'Serviços' },
                  { id: 'produto', label: 'Produtos' },
                ] as const
              ).map((k) => (
                <button
                  key={k.id}
                  type="button"
                  onClick={() => setKindFilter(k.id)}
                  className={`min-h-[34px] rounded-md px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap ${
                    kindFilter === k.id
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {k.label}
                </button>
              ))}
            </div>
          </div>

          <div className="relative w-full sm:w-64">
            <Search
              className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-slate-400"
              aria-hidden="true"
            />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Filtrar urgências salvas..."
              className="w-full min-h-[38px] rounded-lg border border-slate-200 bg-slate-50 pl-9 pr-3 text-xs text-slate-900 focus:border-red-600 focus:bg-white focus:outline-none"
            />
          </div>
        </section>

        {/* Lista de Pontos de Urgência */}
        {filteredItems.length === 0 ? (
          <div className="rounded-xl border border-slate-200 bg-white p-10 text-center space-y-3">
            <Siren className="mx-auto h-7 w-7 text-slate-400" aria-hidden="true" />
            <div className="text-sm font-semibold text-slate-900">
              {statusFilter === 'em_aberto'
                ? 'Nenhum ponto de urgência em aberto no momento'
                : 'Nenhum registro encontrado para este filtro'}
            </div>
            <p className="text-xs text-slate-500 max-w-md mx-auto">
              Use o botão <strong>+ Urgência</strong> no topo de qualquer aba do aplicativo ou clique abaixo para adicionar um serviço ou produto urgente na lista.
            </p>
            <div>
              <button
                type="button"
                onClick={() =>
                  onOpenAddModal({
                    sourceContext: 'manual',
                    regionLabel: referenceRegion || undefined,
                  })
                }
                className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg bg-red-600 px-4 text-xs font-semibold text-white hover:bg-red-700"
              >
                <Plus className="h-4 w-4" aria-hidden="true" />
                <span>Adicionar Primeiro Ponto de Urgência</span>
              </button>
            </div>
          </div>
        ) : (
          <div className="space-y-3">
            {filteredItems.map((item) => {
              const distanceKm =
                userLocation && item.latitude != null && item.longitude != null
                  ? calculateDistanceKm(
                      userLocation.latitude,
                      userLocation.longitude,
                      item.latitude,
                      item.longitude
                    )
                  : null;
              const isPhoneLike = Boolean(
                item.contactInfo && /[\d]{4,}/.test(item.contactInfo)
              );
              const mapsSearchUrl =
                item.latitude != null && item.longitude != null
                  ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(
                      `${item.latitude},${item.longitude}`
                    )}`
                  : `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(
                      [item.title, item.regionLabel || referenceRegion].filter(Boolean).join(' ')
                    )}`;

              return (
                <article
                  key={item.id}
                  className="rounded-xl border border-slate-200 bg-white p-4 sm:p-5 space-y-3"
                >
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="inline-flex items-center gap-1 text-xs font-semibold text-slate-800">
                          {item.kind === 'servico' ? (
                            <Wrench className="h-3.5 w-3.5 text-blue-700" aria-hidden="true" />
                          ) : (
                            <Package className="h-3.5 w-3.5 text-blue-700" aria-hidden="true" />
                          )}
                          <span>{item.kind === 'servico' ? 'Serviço' : 'Produto'}</span>
                        </span>
                        <span aria-hidden="true" className="text-slate-300">
                          ·
                        </span>
                        <span
                          className={`text-xs font-semibold ${
                            item.priority === 'critica'
                              ? 'text-red-700'
                              : item.priority === 'hoje'
                              ? 'text-amber-700'
                              : 'text-slate-600'
                          }`}
                        >
                          Prioridade {PRIORITY_LABEL[item.priority]}
                        </span>
                        <span aria-hidden="true" className="text-slate-300">
                          ·
                        </span>
                        <span
                          className={`text-xs font-semibold ${
                            item.status === 'em_aberto'
                              ? 'text-red-700'
                              : item.status === 'em_atendimento'
                              ? 'text-amber-700'
                              : 'text-emerald-700'
                          }`}
                        >
                          {STATUS_LABEL[item.status]}
                        </span>
                        {(item.ramo || item.setor) && (
                          <>
                            <span aria-hidden="true" className="text-slate-300">
                              ·
                            </span>
                            <span className="text-xs text-slate-600">
                              {[item.ramo, item.setor].filter(Boolean).join(' / ')}
                            </span>
                          </>
                        )}
                        {item.sourceContext === 'emergencia_tje' && (
                          <>
                            <span aria-hidden="true" className="text-slate-300">
                              ·
                            </span>
                            <span className="text-xs font-semibold text-blue-800">
                              Emergência TJE
                            </span>
                          </>
                        )}
                      </div>

                      <h2 className="mt-1.5 text-base font-semibold text-slate-900">
                        {item.title}
                      </h2>

                      {item.details && (
                        <p className="mt-1 text-xs text-slate-700 leading-relaxed">
                          {item.details}
                        </p>
                      )}

                      <div className="mt-2 flex flex-wrap items-center gap-3 text-[11px] text-slate-500 tabular-nums">
                        {item.regionLabel && <span>{item.regionLabel}</span>}
                        {item.latitude != null && item.longitude != null && (
                          <span>
                            GPS: {item.latitude.toFixed(4)}, {item.longitude.toFixed(4)}
                          </span>
                        )}
                        {distanceKm != null && (
                          <span className="font-semibold text-blue-700">
                            {distanceKm.toFixed(1)} km da posição atual
                          </span>
                        )}
                        <span>
                          Salvo em{' '}
                          {new Date(item.createdAt).toLocaleString('pt-BR', {
                            day: '2-digit',
                            month: '2-digit',
                            hour: '2-digit',
                            minute: '2-digit',
                          })}
                        </span>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => onDeleteItem(item.id)}
                      aria-label={`Excluir urgência ${item.title}`}
                      className="flex h-8 w-8 items-center justify-center rounded-lg text-slate-400 hover:bg-red-50 hover:text-red-600 shrink-0"
                    >
                      <Trash2 className="h-4 w-4" aria-hidden="true" />
                    </button>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 border-t border-slate-100 pt-3">
                    {item.status !== 'em_atendimento' && item.status !== 'resolvido' && (
                      <button
                        type="button"
                        onClick={() => onUpdateStatus(item.id, 'em_atendimento')}
                        className="inline-flex min-h-[34px] items-center gap-1.5 rounded-lg border border-amber-200 bg-amber-50 px-3 text-xs font-semibold text-amber-900 hover:bg-amber-100"
                      >
                        <Clock className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Iniciar Atendimento</span>
                      </button>
                    )}

                    {item.status !== 'resolvido' ? (
                      <button
                        type="button"
                        onClick={() => onUpdateStatus(item.id, 'resolvido')}
                        className="inline-flex min-h-[34px] items-center gap-1.5 rounded-lg border border-emerald-200 bg-emerald-50 px-3 text-xs font-semibold text-emerald-800 hover:bg-emerald-100"
                      >
                        <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Marcar Resolvido</span>
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => onUpdateStatus(item.id, 'em_aberto')}
                        className="inline-flex min-h-[34px] items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 text-xs font-medium text-slate-700 hover:bg-slate-50"
                      >
                        <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Reabrir Ponto</span>
                      </button>
                    )}

                    {item.contactInfo && (
                      isPhoneLike ? (
                        <a
                          href={`tel:${item.contactInfo.replace(/[^\d+]/g, '')}`}
                          className="inline-flex min-h-[34px] items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-3 text-xs font-semibold text-slate-800 hover:bg-slate-100 tabular-nums"
                        >
                          <Phone className="h-3.5 w-3.5 text-blue-700" aria-hidden="true" />
                          <span>{item.contactInfo}</span>
                        </a>
                      ) : (
                        <span className="inline-flex min-h-[34px] items-center rounded-lg border border-slate-200 bg-slate-50 px-3 text-xs text-slate-700">
                          Contato: {item.contactInfo}
                        </span>
                      )
                    )}

                    <button
                      type="button"
                      onClick={() => onOpenUrgencyOnMap(item)}
                      className="inline-flex min-h-[34px] items-center gap-1.5 rounded-lg border border-blue-200 bg-blue-50 px-3 text-xs font-semibold text-blue-800 hover:bg-blue-100"
                    >
                      <MapPin className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Ver no Mapa GPS</span>
                    </button>

                    <a
                      href={mapsSearchUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex min-h-[34px] items-center gap-1 rounded-lg border border-slate-200 bg-white px-3 text-xs font-medium text-blue-700 hover:bg-blue-50"
                    >
                      <span>Google Maps</span>
                      <ExternalLink className="h-3 w-3" aria-hidden="true" />
                    </a>

                    <button
                      type="button"
                      onClick={() =>
                        onAskInChat(
                          `URGÊNCIA (${item.kind === 'servico' ? 'Serviço' : 'Produto'} · ${PRIORITY_LABEL[item.priority]}): "${item.title}"${
                            item.regionLabel ? ` em ${item.regionLabel}` : ''
                          }. ${item.details ? `Detalhes: ${item.details}. ` : ''}Localize contatos diretos e opções imediatas disponíveis.`
                        )
                      }
                      className="ml-auto inline-flex min-h-[34px] items-center gap-1.5 rounded-lg bg-slate-900 px-3 text-xs font-semibold text-white hover:bg-slate-800"
                    >
                      <MessageSquare className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Buscar Solução no Chat</span>
                    </button>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
