import {
  AlertTriangle,
  Archive,
  BookmarkPlus,
  Building2,
  Check,
  Clock,
  Copy,
  Database,
  ExternalLink,
  FileBarChart2,
  Loader2,
  MapPin,
  MessageCircle,
  MessageSquare,
  Network,
  Phone,
  Plus,
  RefreshCw,
  Search,
  ShieldCheck,
  Siren,
  Trash2,
} from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import {
  STRENGTHENING_GOAL_PRESETS,
  archiveSectorNetwork,
  clampDemandDurationHours,
  closeSectorRecord,
  createSectorNetwork,
  createSectorRecord,
  deleteSectorNetwork,
  deleteSectorRecord,
  formatDemandRemaining,
  isDemandExpired,
  renewSectorRecordWindow,
  requestSectorDemandSummary,
  validateContactOnlyPolicy,
} from '../services/sectorNetworkService';
import {
  DEMAND_DURATION_MAX_HOURS,
  DEMAND_DURATION_MIN_HOURS,
  DEMAND_DURATION_PRESETS,
  SECTOR_RAMOS_CATALOG,
  type CommunicationComposerPrefill,
  type ContactHubEntry,
  type SectorDemandSummaryResponse,
  type SectorNetwork,
  type SectorRecord,
  type SectorRecordType,
  type UrgencyModalPrefill,
  type UserCoordinates,
  type UserProfile,
} from '../types';
import { buildWhatsappUrl } from '../utils/whatsapp';

interface SectorNetworkPanelProps {
  authUid: string | null;
  userProfile: UserProfile | null;
  personaUserName: string;
  referenceRegion: string;
  userLocation: UserCoordinates | null;
  contacts: ContactHubEntry[];
  networks: SectorNetwork[];
  records: SectorRecord[];
  onOpenAuthModal: (mode: 'login' | 'register') => void;
  onAddContact: (entry: Omit<ContactHubEntry, 'id' | 'createdAt'>) => void;
  onOpenSectorOnMap: (options: { networkId?: string; ramo?: string; setor?: string; focusRecord?: SectorRecord }) => void;
  onOpenUrgencyModal: (prefill: UrgencyModalPrefill) => void;
  onLaunchBusinessChatbot: (prompt: string, preferWebOnly?: boolean) => void;
  onOpenCommunicationArea?: (prefill?: CommunicationComposerPrefill) => void;
}

const RECORD_TYPE_LABEL: Record<SectorRecordType, string> = {
  demanda: 'Demanda no Setor',
  capacidade: 'Capacidade Operacional',
  contato_direto: 'Contato Direto',
};

export function SectorNetworkPanel({
  authUid,
  userProfile,
  personaUserName,
  referenceRegion,
  userLocation,
  contacts,
  networks,
  records,
  onOpenAuthModal,
  onAddContact,
  onOpenSectorOnMap,
  onOpenUrgencyModal,
  onLaunchBusinessChatbot,
  onOpenCommunicationArea,
}: SectorNetworkPanelProps) {
  const [ramoFilter, setRamoFilter] = useState<string>('todos');
  const [setorFilter, setSetorFilter] = useState<string>('todos');
  const [textFilter, setTextFilter] = useState('');
  const [selectedNetworkId, setSelectedNetworkId] = useState<string>('all');

  const [showCreateNetwork, setShowCreateNetwork] = useState(false);
  const [netName, setNetName] = useState('');
  const [netRamoSelect, setNetRamoSelect] = useState(SECTOR_RAMOS_CATALOG[0].ramo);
  const [netCustomRamo, setNetCustomRamo] = useState('');
  const [netSetorSelect, setNetSetorSelect] = useState(SECTOR_RAMOS_CATALOG[0].setores[0]);
  const [netCustomSetor, setNetCustomSetor] = useState('');
  const [netDesc, setNetDesc] = useState('');
  const [netRegion, setNetRegion] = useState(referenceRegion);
  const [netUseGps, setNetUseGps] = useState(Boolean(userLocation));
  const [netSubmitting, setNetSubmitting] = useState(false);
  const [netError, setNetError] = useState<string | null>(null);

  const [showAddRecord, setShowAddRecord] = useState(false);
  const [recNetworkId, setRecNetworkId] = useState('');
  const [recEntityName, setRecEntityName] = useState('');
  const [recType, setRecType] = useState<SectorRecordType>('demanda');
  const [recItem, setRecItem] = useState('');
  const [recStrengtheningGoal, setRecStrengtheningGoal] = useState('');
  const [recDurationHours, setRecDurationHours] = useState<number>(48);
  const [recIsUrgent, setRecIsUrgent] = useState(false);
  const [recPhone, setRecPhone] = useState('');
  const [recChannel, setRecChannel] = useState('');
  const [recWebsite, setRecWebsite] = useState('');
  const [recRegion, setRecRegion] = useState(referenceRegion);
  const [recUseGps, setRecUseGps] = useState(Boolean(userLocation));
  const [recSubmitting, setRecSubmitting] = useState(false);
  const [recError, setRecError] = useState<string | null>(null);

  const [recordTypeFilter, setRecordTypeFilter] = useState<'todos' | SectorRecordType>('todos');
  const [onlyUrgentRecords, setOnlyUrgentRecords] = useState(false);
  const [showExpiredRecords, setShowExpiredRecords] = useState(false);
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [renewHoursById, setRenewHoursById] = useState<Record<string, number>>({});
  const [renewingRecordId, setRenewingRecordId] = useState<string | null>(null);
  const [removingRecordId, setRemovingRecordId] = useState<string | null>(null);
  const [recordActionError, setRecordActionError] = useState<string | null>(null);
  const [savedHubIds, setSavedHubIds] = useState<Record<string, boolean>>({});
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const [demandSummary, setDemandSummary] = useState<SectorDemandSummaryResponse | null>(null);
  const [isGeneratingSummary, setIsGeneratingSummary] = useState(false);
  const [summaryError, setSummaryError] = useState<string | null>(null);
  const [summaryCopied, setSummaryCopied] = useState(false);
  const recordFormRef = useRef<HTMLFormElement | null>(null);

  useEffect(() => {
    const id = window.setInterval(() => {
      setNowMs(Date.now());
    }, 60_000);
    return () => window.clearInterval(id);
  }, []);

  const availableRamos = useMemo(() => {
    const set = new Set<string>(SECTOR_RAMOS_CATALOG.map((c) => c.ramo));
    networks.forEach((n) => set.add(n.ramo));
    records.forEach((r) => set.add(r.ramo));
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [networks, records]);

  const availableSetores = useMemo(() => {
    const set = new Set<string>();
    SECTOR_RAMOS_CATALOG.forEach((c) => {
      if (ramoFilter === 'todos' || c.ramo === ramoFilter) {
        c.setores.forEach((s) => set.add(s));
      }
    });
    networks.forEach((n) => {
      if (ramoFilter === 'todos' || n.ramo === ramoFilter) {
        set.add(n.setor);
      }
    });
    records.forEach((r) => {
      if (ramoFilter === 'todos' || r.ramo === ramoFilter) {
        set.add(r.setor);
      }
    });
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [networks, records, ramoFilter]);

  const filteredNetworks = useMemo(() => {
    const q = textFilter.trim().toLowerCase();
    return networks.filter((net) => {
      if (ramoFilter !== 'todos' && net.ramo !== ramoFilter) return false;
      if (setorFilter !== 'todos' && net.setor !== setorFilter) return false;
      if (!q) return true;
      return (
        net.name.toLowerCase().includes(q) ||
        net.ramo.toLowerCase().includes(q) ||
        net.setor.toLowerCase().includes(q) ||
        net.description.toLowerCase().includes(q) ||
        (net.regionLabel ?? '').toLowerCase().includes(q)
      );
    });
  }, [networks, ramoFilter, setorFilter, textFilter]);

  const activeNetwork = useMemo(
    () =>
      selectedNetworkId === 'all'
        ? null
        : networks.find((n) => n.id === selectedNetworkId) ?? null,
    [networks, selectedNetworkId]
  );

  const activeNonExpiredRecords = useMemo(
    () => records.filter((rec) => !isDemandExpired(rec.expiresAt, nowMs)),
    [records, nowMs]
  );

  const expiredRecordsCount = useMemo(
    () => records.filter((rec) => isDemandExpired(rec.expiresAt, nowMs)).length,
    [records, nowMs]
  );

  const filteredRecords = useMemo(() => {
    const q = textFilter.trim().toLowerCase();
    return records.filter((rec) => {
      const expired = isDemandExpired(rec.expiresAt, nowMs);
      if (!showExpiredRecords && expired) return false;
      if (selectedNetworkId !== 'all' && rec.networkId !== selectedNetworkId) return false;
      if (ramoFilter !== 'todos' && rec.ramo !== ramoFilter) return false;
      if (setorFilter !== 'todos' && rec.setor !== setorFilter) return false;
      if (recordTypeFilter !== 'todos' && rec.recordType !== recordTypeFilter) return false;
      if (onlyUrgentRecords && !rec.isUrgent) return false;
      if (!q) return true;
      return (
        rec.entityName.toLowerCase().includes(q) ||
        rec.itemOrActivity.toLowerCase().includes(q) ||
        (rec.strengtheningGoal ?? '').toLowerCase().includes(q) ||
        rec.ramo.toLowerCase().includes(q) ||
        rec.setor.toLowerCase().includes(q) ||
        (rec.regionLabel ?? '').toLowerCase().includes(q) ||
        (rec.contactPhone ?? '').toLowerCase().includes(q)
      );
    });
  }, [
    records,
    nowMs,
    showExpiredRecords,
    selectedNetworkId,
    ramoFilter,
    setorFilter,
    recordTypeFilter,
    onlyUrgentRecords,
    textFilter,
  ]);

  const effectiveNetRamo = netRamoSelect === '__custom__' ? netCustomRamo.trim() : netRamoSelect;
  const effectiveNetSetor = netSetorSelect === '__custom__' ? netCustomSetor.trim() : netSetorSelect;

  const netPolicyWarning = useMemo(() => {
    const check = validateContactOnlyPolicy([netName, netDesc, effectiveNetRamo, effectiveNetSetor]);
    return check.valid ? null : check.matchedTerm ?? 'termo promocional';
  }, [netName, netDesc, effectiveNetRamo, effectiveNetSetor]);

  const recPolicyWarning = useMemo(() => {
    const check = validateContactOnlyPolicy([
      recEntityName,
      recItem,
      recStrengtheningGoal,
      recChannel,
    ]);
    return check.valid ? null : check.matchedTerm ?? 'termo promocional';
  }, [recEntityName, recItem, recStrengtheningGoal, recChannel]);

  const demandExpirationPreview = useMemo(() => {
    const hours = clampDemandDurationHours(recDurationHours);
    try {
      return new Date(nowMs + hours * 3600_000).toLocaleString('pt-BR', {
        day: '2-digit',
        month: '2-digit',
        hour: '2-digit',
        minute: '2-digit',
      });
    } catch {
      return '';
    }
  }, [recDurationHours, nowMs]);

  const selectedCatalogSetores = useMemo(() => {
    const found = SECTOR_RAMOS_CATALOG.find((c) => c.ramo === netRamoSelect);
    return found ? found.setores : [];
  }, [netRamoSelect]);

  const handleCreateNetwork = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!authUid) {
      onOpenAuthModal('register');
      return;
    }
    setNetError(null);
    setNetSubmitting(true);
    try {
      const ownerName =
        userProfile?.aiName || userProfile?.fullName || personaUserName || 'Entidade';
      const newId = await createSectorNetwork({
        ownerId: authUid,
        ownerName,
        name: netName,
        ramo: effectiveNetRamo,
        setor: effectiveNetSetor,
        description: netDesc,
        regionLabel: netRegion.trim() || referenceRegion.trim() || undefined,
        latitude: netUseGps && userLocation ? userLocation.latitude : undefined,
        longitude: netUseGps && userLocation ? userLocation.longitude : undefined,
      });
      setSelectedNetworkId(newId);
      setRecNetworkId(newId);
      setNetName('');
      setNetDesc('');
      setShowCreateNetwork(false);
    } catch (err: unknown) {
      setNetError(err instanceof Error ? err.message : 'Não foi possível criar a rede setorial.');
    } finally {
      setNetSubmitting(false);
    }
  };

  const openDemandForNetwork = (network: SectorNetwork) => {
    if (!authUid) {
      onOpenAuthModal('register');
      return;
    }
    setSelectedNetworkId(network.id);
    setRecNetworkId(network.id);
    setRecType('demanda');
    setRecDurationHours(48);
    if (!recRegion.trim() && network.regionLabel) {
      setRecRegion(network.regionLabel);
    }
    setRecError(null);
    setShowCreateNetwork(false);
    setShowAddRecord(true);
    window.requestAnimationFrame(() => {
      recordFormRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    });
  };

  const handleRenewDemandWindow = async (record: SectorRecord) => {
    const targetHours = clampDemandDurationHours(
      renewHoursById[record.id] ?? record.durationHours ?? 48
    );
    setRenewingRecordId(record.id);
    setRecError(null);
    setRecordActionError(null);
    try {
      await renewSectorRecordWindow(record.id, targetHours);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Não foi possível renovar o prazo da demanda.';
      setRecError(msg);
      setRecordActionError(msg);
    } finally {
      setRenewingRecordId(null);
    }
  };

  const handleRemoveDemandRecord = async (recordId: string) => {
    setRemovingRecordId(recordId);
    setRecordActionError(null);
    try {
      await deleteSectorRecord(recordId);
    } catch (err: unknown) {
      setRecordActionError(
        err instanceof Error ? err.message : 'Não foi possível remover a demanda da rede.'
      );
    } finally {
      setRemovingRecordId(null);
    }
  };

  const handleCreateRecord = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!authUid) {
      onOpenAuthModal('register');
      return;
    }
    const targetNetId = recNetworkId || (selectedNetworkId !== 'all' ? selectedNetworkId : networks[0]?.id);
    const targetNet = networks.find((n) => n.id === targetNetId);
    if (!targetNet) {
      setRecError('Crie ou selecione uma rede setorial ativa antes de registrar dados.');
      return;
    }

    setRecError(null);
    setRecSubmitting(true);
    try {
      const authorName =
        userProfile?.aiName || userProfile?.fullName || personaUserName || 'Entidade';
      await createSectorRecord({
        networkId: targetNet.id,
        authorId: authUid,
        authorName,
        entityName: recEntityName,
        ramo: targetNet.ramo,
        setor: targetNet.setor,
        recordType: recType,
        itemOrActivity: recItem,
        strengtheningGoal: recType === 'demanda' ? recStrengtheningGoal.trim() || undefined : undefined,
        durationHours: recType === 'demanda' ? clampDemandDurationHours(recDurationHours) : undefined,
        isUrgent: recIsUrgent,
        contactPhone: recPhone.trim() || undefined,
        contactChannel: recChannel.trim() || undefined,
        websiteOrMap: recWebsite.trim() || undefined,
        regionLabel: recRegion.trim() || targetNet.regionLabel || referenceRegion.trim() || undefined,
        latitude: recUseGps && userLocation ? userLocation.latitude : undefined,
        longitude: recUseGps && userLocation ? userLocation.longitude : undefined,
      });
      setRecEntityName('');
      setRecItem('');
      setRecStrengtheningGoal('');
      setRecDurationHours(48);
      setRecPhone('');
      setRecChannel('');
      setRecWebsite('');
      setRecIsUrgent(false);
      setShowAddRecord(false);
    } catch (err: unknown) {
      setRecError(err instanceof Error ? err.message : 'Não foi possível registrar na rede setorial.');
    } finally {
      setRecSubmitting(false);
    }
  };

  const handlePrefillFromExistingContact = (contactId: string) => {
    const found = contacts.find((c) => c.id === contactId);
    if (!found) return;
    setRecEntityName(found.name);
    setRecPhone(found.phone ?? '');
    setRecWebsite(found.websiteOrMap?.startsWith('https://') ? found.websiteOrMap : '');
    setRecRegion(found.region ?? referenceRegion);
    setRecType(found.intent === 'demanda' ? 'demanda' : found.intent === 'oferta' ? 'capacidade' : 'contato_direto');
    if (found.notes) {
      setRecItem(found.notes);
    }
  };

  const handleGenerateDemandSummary = async () => {
    if (isGeneratingSummary) return;
    setSummaryError(null);
    const activeFilteredForSummary = filteredRecords.filter(
      (rec) => !isDemandExpired(rec.expiresAt, nowMs)
    );
    if (activeFilteredForSummary.length === 0) {
      setSummaryError('Não há registros ativos no filtro atual para gerar o resumo de demanda.');
      return;
    }
    setIsGeneratingSummary(true);
    try {
      const summary = await requestSectorDemandSummary({
        networkName: activeNetwork?.name || 'Base Setorial Consolidada',
        ramo:
          activeNetwork?.ramo ||
          (ramoFilter !== 'todos' ? ramoFilter : 'Múltiplos Ramos'),
        setor:
          activeNetwork?.setor ||
          (setorFilter !== 'todos' ? setorFilter : 'Todos os Setores'),
        region: activeNetwork?.regionLabel || referenceRegion || undefined,
        records: activeFilteredForSummary,
      });
      setDemandSummary(summary);
    } catch (err: unknown) {
      setSummaryError(err instanceof Error ? err.message : 'Erro ao gerar resumo de demanda.');
    } finally {
      setIsGeneratingSummary(false);
    }
  };

  const handleCopyText = async (id: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      window.setTimeout(() => {
        setCopiedId((prev) => (prev === id ? null : prev));
      }, 2000);
    } catch {
      // Ignore clipboard failures
    }
  };

  return (
    <div className="space-y-6">
      {/* Cabeçalho da Política Apenas Contato + Contadores Setoriais */}
      <section className="rounded-xl border border-slate-200 bg-white p-5">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-1">
            <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-blue-700">
              <ShieldCheck className="h-4 w-4" aria-hidden="true" />
              <span>Política Estrita: Apenas Contato Direto · Zero Marketing</span>
            </div>
            <h2 className="text-base font-semibold text-slate-900">
              Rede Setorial do Mapa e Banco de Dados das Entidades
            </h2>
            <p className="text-xs text-slate-600 max-w-2xl leading-relaxed">
              Conecte empresas do mesmo ramo e setor em redes compartilhadas, crie novas redes setoriais, acesse contatos no mapa sem propaganda e gere resumos automáticos da demanda do setor.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() =>
                onOpenSectorOnMap({
                  networkId: selectedNetworkId !== 'all' ? selectedNetworkId : undefined,
                  ramo: ramoFilter !== 'todos' ? ramoFilter : activeNetwork?.ramo,
                  setor: setorFilter !== 'todos' ? setorFilter : activeNetwork?.setor,
                })
              }
              className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-blue-200 bg-blue-50 px-3 py-1.5 text-xs font-semibold text-blue-800 hover:bg-blue-100 whitespace-nowrap shrink-0"
            >
              <MapPin className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Ver Rede Setorial no Mapa</span>
            </button>

            <button
              type="button"
              onClick={() => {
                if (!authUid) {
                  onOpenAuthModal('register');
                  return;
                }
                setShowCreateNetwork((prev) => !prev);
                setShowAddRecord(false);
              }}
              className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg bg-slate-900 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-slate-800 whitespace-nowrap shrink-0"
            >
              <Plus className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{showCreateNetwork ? 'Fechar Nova Rede' : 'Criar Nova Rede'}</span>
            </button>

            <button
              type="button"
              onClick={() => {
                if (!authUid) {
                  onOpenAuthModal('register');
                  return;
                }
                if (!recNetworkId) {
                  setRecNetworkId(
                    selectedNetworkId !== 'all' ? selectedNetworkId : networks[0]?.id ?? ''
                  );
                }
                setShowAddRecord((prev) => !prev);
                setShowCreateNetwork(false);
              }}
              className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg bg-blue-700 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-blue-800 whitespace-nowrap shrink-0"
            >
              <Database className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{showAddRecord ? 'Cancelar Registro' : 'Compartilhar Dados na Rede'}</span>
            </button>
          </div>
        </div>

        {/* Métricas objetivas em tabela compacta */}
        <div className="mt-4 grid grid-cols-2 gap-3 border-t border-slate-100 pt-4 sm:grid-cols-4">
          <div className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2">
            <div className="text-[11px] font-medium text-slate-500">Redes Setoriais Ativas</div>
            <div className="mt-0.5 text-lg font-semibold text-slate-900 tabular-nums">
              {networks.length}
            </div>
          </div>
          <div className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2">
            <div className="text-[11px] font-medium text-slate-500">Registros Ativos</div>
            <div className="mt-0.5 text-lg font-semibold text-slate-900 tabular-nums">
              {activeNonExpiredRecords.length}
            </div>
          </div>
          <div className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2">
            <div className="text-[11px] font-medium text-slate-500">Demandas Abertas (24h–120h)</div>
            <div className="mt-0.5 text-lg font-semibold text-blue-700 tabular-nums">
              {activeNonExpiredRecords.filter((r) => r.recordType === 'demanda').length}
            </div>
          </div>
          <div className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2">
            <div className="text-[11px] font-medium text-slate-500">Urgências no Setor</div>
            <div className="mt-0.5 text-lg font-semibold text-red-700 tabular-nums">
              {activeNonExpiredRecords.filter((r) => r.isUrgent).length}
            </div>
          </div>
        </div>

        {!authUid && (
          <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-xs text-amber-950">
            <span>
              Entre com sua conta IAI Magnos (CPF ou Google) para visualizar e publicar na base compartilhada das redes setoriais em tempo real.
            </span>
            <button
              type="button"
              onClick={() => onOpenAuthModal('login')}
              className="rounded-md bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-slate-800 whitespace-nowrap"
            >
              Entrar na Conta
            </button>
          </div>
        )}
      </section>

      {/* Formulário: Criar Nova Rede Setorial */}
      {showCreateNetwork && (
        <form
          onSubmit={handleCreateNetwork}
          className="rounded-xl border border-slate-300 bg-white p-5 space-y-4"
        >
          <div className="flex items-center justify-between gap-2 border-b border-slate-100 pb-3">
            <h3 className="text-sm font-semibold text-slate-900">
              Criar Nova Rede Setorial (Mesmo Ramo e Setor · Apenas Contato)
            </h3>
            <span className="text-[11px] font-medium text-slate-500">Zero Marketing</span>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Nome da Rede Setorial *
              </label>
              <input
                type="text"
                required
                maxLength={120}
                value={netName}
                onChange={(e) => setNetName(e.target.value)}
                placeholder="Ex: Rede de Transportadoras e Cargas do Centro-Oeste"
                className="w-full min-h-[40px] rounded-lg border border-slate-200 bg-slate-50 px-3 text-sm focus:border-blue-600 focus:bg-white focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Ramo de Atuação *
              </label>
              <select
                value={netRamoSelect}
                onChange={(e) => {
                  const val = e.target.value;
                  setNetRamoSelect(val);
                  const found = SECTOR_RAMOS_CATALOG.find((c) => c.ramo === val);
                  if (found && found.setores.length > 0) {
                    setNetSetorSelect(found.setores[0]);
                  } else {
                    setNetSetorSelect('__custom__');
                  }
                }}
                className="w-full min-h-[40px] rounded-lg border border-slate-200 bg-slate-50 px-3 text-sm focus:border-blue-600 focus:bg-white focus:outline-none"
              >
                {SECTOR_RAMOS_CATALOG.map((item) => (
                  <option key={item.ramo} value={item.ramo}>
                    {item.ramo}
                  </option>
                ))}
                <option value="__custom__">Outro ramo (digitar)...</option>
              </select>
              {netRamoSelect === '__custom__' && (
                <input
                  type="text"
                  required
                  maxLength={60}
                  value={netCustomRamo}
                  onChange={(e) => setNetCustomRamo(e.target.value)}
                  placeholder="Digite o ramo econômico"
                  className="mt-2 w-full min-h-[38px] rounded-lg border border-slate-200 bg-slate-50 px-3 text-xs focus:border-blue-600 focus:bg-white focus:outline-none"
                />
              )}
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Setor Específico *
              </label>
              {selectedCatalogSetores.length > 0 && netRamoSelect !== '__custom__' ? (
                <select
                  value={netSetorSelect}
                  onChange={(e) => setNetSetorSelect(e.target.value)}
                  className="w-full min-h-[40px] rounded-lg border border-slate-200 bg-slate-50 px-3 text-sm focus:border-blue-600 focus:bg-white focus:outline-none"
                >
                  {selectedCatalogSetores.map((s) => (
                    <option key={s} value={s}>
                      {s}
                    </option>
                  ))}
                  <option value="__custom__">Outro setor (digitar)...</option>
                </select>
              ) : null}
              {(netSetorSelect === '__custom__' ||
                netRamoSelect === '__custom__' ||
                selectedCatalogSetores.length === 0) && (
                <input
                  type="text"
                  required
                  maxLength={60}
                  value={netCustomSetor}
                  onChange={(e) => setNetCustomSetor(e.target.value)}
                  placeholder="Digite o setor específico"
                  className="mt-2 w-full min-h-[38px] rounded-lg border border-slate-200 bg-slate-50 px-3 text-xs focus:border-blue-600 focus:bg-white focus:outline-none"
                />
              )}
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Região / Cidade Base
              </label>
              <input
                type="text"
                maxLength={120}
                value={netRegion}
                onChange={(e) => setNetRegion(e.target.value)}
                placeholder="Ex: Goiânia, GO"
                className="w-full min-h-[40px] rounded-lg border border-slate-200 bg-slate-50 px-3 text-sm focus:border-blue-600 focus:bg-white focus:outline-none"
              />
            </div>

            <div className="flex items-end">
              <label className="inline-flex min-h-[40px] items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3 text-xs text-slate-700 w-full cursor-pointer">
                <input
                  type="checkbox"
                  checked={netUseGps}
                  onChange={(e) => setNetUseGps(e.target.checked)}
                  disabled={!userLocation}
                  className="rounded border-slate-300 text-blue-700"
                />
                <span className="truncate tabular-nums">
                  {userLocation
                    ? `Ancorar GPS (${userLocation.latitude.toFixed(3)}, ${userLocation.longitude.toFixed(3)})`
                    : 'GPS atual não detectado'}
                </span>
              </label>
            </div>

            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Objetivo Operacional da Rede (apenas fatos e contato, sem propaganda) *
              </label>
              <textarea
                required
                rows={2}
                maxLength={500}
                value={netDesc}
                onChange={(e) => setNetDesc(e.target.value)}
                placeholder="Ex: Compartilhamento de demandas de frete retorno, disponibilidade de docas e contato direto com despachantes."
                className="w-full rounded-lg border border-slate-200 bg-slate-50 p-3 text-sm focus:border-blue-600 focus:bg-white focus:outline-none"
              />
            </div>
          </div>

          {netPolicyWarning && (
            <div className="flex items-center gap-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-800">
              <AlertTriangle className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>
                Termo promocional bloqueado ({netPolicyWarning}). Esta rede permite apenas informações operacionais e de contato.
              </span>
            </div>
          )}

          {netError && (
            <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-800">
              {netError}
            </div>
          )}

          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setShowCreateNetwork(false)}
              className="min-h-[40px] rounded-lg border border-slate-200 bg-white px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={netSubmitting || Boolean(netPolicyWarning)}
              className="inline-flex min-h-[40px] items-center gap-2 rounded-lg bg-slate-900 px-5 py-2 text-xs font-semibold text-white hover:bg-slate-800 disabled:bg-slate-300"
            >
              {netSubmitting && <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />}
              <span>Criar Rede Setorial</span>
            </button>
          </div>
        </form>
      )}

      {/* Formulário: Compartilhar Dados ou Abrir Demanda Própria da Rede (24h–120h) */}
      {showAddRecord && (
        <form
          ref={recordFormRef}
          onSubmit={handleCreateRecord}
          className="rounded-xl border border-blue-200 bg-white p-5 space-y-4"
        >
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
            <h3 className="text-sm font-semibold text-slate-900">
              Registrar Dados da Empresa no Database Setorial (Apenas Contato)
            </h3>
            {contacts.length > 0 && (
              <select
                defaultValue=""
                onChange={(e) => {
                  if (e.target.value) handlePrefillFromExistingContact(e.target.value);
                }}
                className="min-h-[34px] rounded-lg border border-slate-200 bg-slate-50 px-2.5 text-xs text-slate-700"
              >
                <option value="">Importar de empresa já cadastrada...</option>
                {contacts.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name} ({c.category})
                  </option>
                ))}
              </select>
            )}
          </div>

          {networks.length === 0 ? (
            <div className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs text-amber-950">
              Nenhuma rede setorial criada ainda. Clique em <strong>Criar Nova Rede</strong> acima para iniciar a primeira rede do seu ramo/setor.
            </div>
          ) : (
            <>
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Rede Setorial de Destino *
                  </label>
                  <select
                    required
                    value={recNetworkId || networks[0]?.id || ''}
                    onChange={(e) => setRecNetworkId(e.target.value)}
                    className="w-full min-h-[40px] rounded-lg border border-slate-200 bg-slate-50 px-3 text-sm focus:border-blue-600 focus:bg-white focus:outline-none"
                  >
                    {networks.map((n) => (
                      <option key={n.id} value={n.id}>
                        {n.name} ({n.ramo} · {n.setor})
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Tipo de Registro Operacional *
                  </label>
                  <select
                    value={recType}
                    onChange={(e) => setRecType(e.target.value as SectorRecordType)}
                    className="w-full min-h-[40px] rounded-lg border border-slate-200 bg-slate-50 px-3 text-sm focus:border-blue-600 focus:bg-white focus:outline-none"
                  >
                    <option value="demanda">Demanda (precisa de insumo/serviço)</option>
                    <option value="capacidade">Capacidade Operacional / Fornecimento</option>
                    <option value="contato_direto">Ponto de Contato Direto no Setor</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Nome da Empresa / Entidade *
                  </label>
                  <input
                    type="text"
                    required
                    maxLength={140}
                    value={recEntityName}
                    onChange={(e) => setRecEntityName(e.target.value)}
                    placeholder="Ex: Metalúrgica Cerrado Ltda"
                    className="w-full min-h-[40px] rounded-lg border border-slate-200 bg-slate-50 px-3 text-sm focus:border-blue-600 focus:bg-white focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Telefone Direto / WhatsApp Operacional *
                  </label>
                  <input
                    type="text"
                    maxLength={40}
                    value={recPhone}
                    onChange={(e) => setRecPhone(e.target.value)}
                    placeholder="Ex: (62) 3200-1100"
                    className="w-full min-h-[40px] rounded-lg border border-slate-200 bg-slate-50 px-3 text-sm focus:border-blue-600 focus:bg-white focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    E-mail Corporativo ou Ramal (sem propaganda)
                  </label>
                  <input
                    type="text"
                    maxLength={120}
                    value={recChannel}
                    onChange={(e) => setRecChannel(e.target.value)}
                    placeholder="Ex: compras@empresa.com.br"
                    className="w-full min-h-[40px] rounded-lg border border-slate-200 bg-slate-50 px-3 text-sm focus:border-blue-600 focus:bg-white focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Cidade / Região
                  </label>
                  <input
                    type="text"
                    maxLength={120}
                    value={recRegion}
                    onChange={(e) => setRecRegion(e.target.value)}
                    placeholder="Ex: Aparecida de Goiânia, GO"
                    className="w-full min-h-[40px] rounded-lg border border-slate-200 bg-slate-50 px-3 text-sm focus:border-blue-600 focus:bg-white focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Link Institucional ou Google Maps (https://)
                  </label>
                  <input
                    type="url"
                    maxLength={300}
                    value={recWebsite}
                    onChange={(e) => setRecWebsite(e.target.value)}
                    placeholder="https://..."
                    className="w-full min-h-[40px] rounded-lg border border-slate-200 bg-slate-50 px-3 text-sm focus:border-blue-600 focus:bg-white focus:outline-none"
                  />
                </div>

                <div className="flex flex-col justify-end gap-2">
                  <label className="inline-flex min-h-[40px] items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3 text-xs text-slate-700 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={recUseGps}
                      onChange={(e) => setRecUseGps(e.target.checked)}
                      disabled={!userLocation}
                      className="rounded border-slate-300 text-blue-700"
                    />
                    <span className="truncate tabular-nums">
                      {userLocation
                        ? `Exibir no Mapa (${userLocation.latitude.toFixed(3)}, ${userLocation.longitude.toFixed(3)})`
                        : 'Ative o GPS para marcar no mapa'}
                    </span>
                  </label>
                </div>

                <div className="sm:col-span-2">
                  <div className="flex flex-wrap items-center justify-between gap-2 mb-1">
                    <label className="block text-xs font-medium text-slate-700">
                      Dados Técnicos / Serviço ou Produto Necessário ou Disponível *
                    </label>
                    <label className="inline-flex items-center gap-1.5 text-xs font-semibold text-red-700 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={recIsUrgent}
                        onChange={(e) => setRecIsUrgent(e.target.checked)}
                        className="rounded border-red-300 text-red-600"
                      />
                      <span>Sinalizar como Urgência no Setor</span>
                    </label>
                  </div>
                  <textarea
                    required
                    rows={2}
                    maxLength={600}
                    value={recItem}
                    onChange={(e) => setRecItem(e.target.value)}
                    placeholder="Ex: Urgência na reposição de 40 rolamentos 6205 ou transporte refrigerado 3 toneladas."
                    className="w-full rounded-lg border border-slate-200 bg-slate-50 p-3 text-sm focus:border-blue-600 focus:bg-white focus:outline-none"
                  />
                </div>

                {recType === 'demanda' && (
                  <>
                    <div className="sm:col-span-2 space-y-2 border-t border-slate-100 pt-3">
                      <label className="block text-xs font-medium text-slate-700">
                        Objetivo de Fortalecimento da Área (opcional · apenas operacional)
                      </label>
                      <div className="flex flex-wrap gap-1.5">
                        {STRENGTHENING_GOAL_PRESETS.map((preset) => (
                          <button
                            key={preset}
                            type="button"
                            onClick={() => setRecStrengtheningGoal(preset)}
                            className={`rounded-md border px-2.5 py-1 text-[11px] font-medium transition-colors ${
                              recStrengtheningGoal === preset
                                ? 'border-blue-600 bg-blue-50 text-blue-800'
                                : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100'
                            }`}
                          >
                            {preset}
                          </button>
                        ))}
                      </div>
                      <input
                        type="text"
                        maxLength={160}
                        value={recStrengtheningGoal}
                        onChange={(e) => setRecStrengtheningGoal(e.target.value)}
                        placeholder="Ex: Garantir continuidade de suprimentos críticos na região"
                        className="w-full min-h-[38px] rounded-lg border border-slate-200 bg-slate-50 px-3 text-xs focus:border-blue-600 focus:bg-white focus:outline-none"
                      />
                    </div>

                    <div className="sm:col-span-2 space-y-2.5 rounded-lg border border-slate-200 bg-slate-50/70 p-3.5">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-800">
                          <Clock className="h-3.5 w-3.5 text-blue-700" aria-hidden="true" />
                          <span>Permanência da Demanda na Rede (24h até 120h)</span>
                        </div>
                        <span className="text-[11px] font-medium text-blue-700 tabular-nums">
                          Ativa até {demandExpirationPreview} ({recDurationHours}h)
                        </span>
                      </div>

                      <div className="flex flex-wrap items-center gap-1.5">
                        {DEMAND_DURATION_PRESETS.map((presetHours) => (
                          <button
                            key={presetHours}
                            type="button"
                            onClick={() => setRecDurationHours(presetHours)}
                            className={`min-h-[32px] rounded-md border px-2.5 text-xs font-semibold tabular-nums transition-colors ${
                              recDurationHours === presetHours
                                ? 'border-blue-600 bg-blue-700 text-white'
                                : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-100'
                            }`}
                          >
                            {presetHours}h ({presetHours / 24}d)
                          </button>
                        ))}
                      </div>

                      <div className="flex flex-wrap items-center gap-3">
                        <input
                          type="range"
                          min={DEMAND_DURATION_MIN_HOURS}
                          max={DEMAND_DURATION_MAX_HOURS}
                          step={1}
                          value={recDurationHours}
                          onChange={(e) =>
                            setRecDurationHours(clampDemandDurationHours(Number(e.target.value)))
                          }
                          aria-label="Selecionar duração da demanda em horas (24h a 120h)"
                          className="flex-1 min-w-[160px] accent-blue-700"
                        />
                        <div className="flex items-center gap-1.5">
                          <input
                            type="number"
                            min={DEMAND_DURATION_MIN_HOURS}
                            max={DEMAND_DURATION_MAX_HOURS}
                            value={recDurationHours}
                            onChange={(e) =>
                              setRecDurationHours(clampDemandDurationHours(Number(e.target.value)))
                            }
                            aria-label="Horas de permanência na rede"
                            className="w-20 min-h-[34px] rounded-lg border border-slate-200 bg-white px-2 text-center text-xs font-semibold text-slate-900 tabular-nums focus:border-blue-600 focus:outline-none"
                          />
                          <span className="text-xs text-slate-600">horas</span>
                        </div>
                      </div>
                    </div>
                  </>
                )}
              </div>

              {recPolicyWarning && (
                <div className="flex items-center gap-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-800">
                  <AlertTriangle className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>
                    Termo de marketing detectado ({recPolicyWarning}). Use apenas dados objetivos de contato, demanda ou capacidade (o termo &quot;urgência&quot; é permitido).
                  </span>
                </div>
              )}

              {recError && (
                <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-800">
                  {recError}
                </div>
              )}

              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowAddRecord(false)}
                  className="min-h-[40px] rounded-lg border border-slate-200 bg-white px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={recSubmitting || Boolean(recPolicyWarning)}
                  className="inline-flex min-h-[40px] items-center gap-2 rounded-lg bg-blue-700 px-5 py-2 text-xs font-semibold text-white hover:bg-blue-800 disabled:bg-slate-300"
                >
                  {recSubmitting && <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />}
                  <span>Salvar no Database Setorial</span>
                </button>
              </div>
            </>
          )}
        </form>
      )}

      {/* Filtros por Ramo, Setor e Busca + Botão Gerar Resumo de Demanda */}
      <section className="rounded-xl border border-slate-200 bg-white p-4 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2 flex-1 min-w-[260px]">
            <select
              value={ramoFilter}
              onChange={(e) => {
                setRamoFilter(e.target.value);
                setSetorFilter('todos');
                setSelectedNetworkId('all');
              }}
              aria-label="Filtrar por ramo"
              className="min-h-[38px] rounded-lg border border-slate-200 bg-slate-50 px-3 text-xs font-medium text-slate-800 focus:border-blue-600 focus:bg-white focus:outline-none"
            >
              <option value="todos">Todos os Ramos</option>
              {availableRamos.map((r) => (
                <option key={r} value={r}>
                  {r}
                </option>
              ))}
            </select>

            <select
              value={setorFilter}
              onChange={(e) => {
                setSetorFilter(e.target.value);
                setSelectedNetworkId('all');
              }}
              aria-label="Filtrar por setor"
              className="min-h-[38px] rounded-lg border border-slate-200 bg-slate-50 px-3 text-xs font-medium text-slate-800 focus:border-blue-600 focus:bg-white focus:outline-none"
            >
              <option value="todos">Todos os Setores</option>
              {availableSetores.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>

            <div className="relative flex-1 min-w-[180px]">
              <Search
                className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-slate-400"
                aria-hidden="true"
              />
              <input
                type="text"
                value={textFilter}
                onChange={(e) => setTextFilter(e.target.value)}
                placeholder="Buscar rede, empresa, demanda ou contato..."
                className="w-full min-h-[38px] rounded-lg border border-slate-200 bg-slate-50 pl-9 pr-3 text-xs text-slate-900 focus:border-blue-600 focus:bg-white focus:outline-none"
              />
            </div>
          </div>

          <button
            type="button"
            onClick={() => void handleGenerateDemandSummary()}
            disabled={isGeneratingSummary || filteredRecords.length === 0}
            className="inline-flex min-h-[38px] items-center gap-2 rounded-lg bg-slate-900 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-slate-800 disabled:bg-slate-300 whitespace-nowrap shrink-0"
          >
            {isGeneratingSummary ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
            ) : (
              <FileBarChart2 className="h-3.5 w-3.5" aria-hidden="true" />
            )}
            <span>Gerar Resumo de Demanda do Setor</span>
          </button>
        </div>

        {/* Lista horizontal/grade das Redes Setoriais */}
        <div className="space-y-2">
          <div className="flex items-center justify-between text-xs font-semibold text-slate-700">
            <span className="flex items-center gap-1.5">
              <Network className="h-3.5 w-3.5 text-blue-700" aria-hidden="true" />
              <span>Redes Setoriais Disponíveis ({filteredNetworks.length})</span>
            </span>
            {selectedNetworkId !== 'all' && (
              <button
                type="button"
                onClick={() => setSelectedNetworkId('all')}
                className="text-xs font-medium text-blue-700 hover:underline"
              >
                Mostrar todas as redes
              </button>
            )}
          </div>

          {filteredNetworks.length === 0 ? (
            <div className="rounded-lg border border-dashed border-slate-300 bg-slate-50 p-4 text-center text-xs text-slate-600">
              Nenhuma rede setorial encontrada para este filtro.{' '}
              <button
                type="button"
                onClick={() => {
                  if (!authUid) {
                    onOpenAuthModal('register');
                  } else {
                    setShowCreateNetwork(true);
                  }
                }}
                className="font-semibold text-blue-700 hover:underline"
              >
                Criar primeira rede do setor
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-2.5 md:grid-cols-2">
              {filteredNetworks.map((net) => {
                const isSelected = selectedNetworkId === net.id;
                const networkRecords = activeNonExpiredRecords.filter((r) => r.networkId === net.id);
                const count = networkRecords.length;
                const activeDemandCount = networkRecords.filter(
                  (r) => r.recordType === 'demanda'
                ).length;
                const isOwner = Boolean(authUid && net.ownerId === authUid);
                return (
                  <div
                    key={net.id}
                    className={`flex flex-col justify-between rounded-lg border p-3.5 transition-colors ${
                      isSelected
                        ? 'border-blue-600 bg-blue-50/40'
                        : 'border-slate-200 bg-white hover:border-slate-300'
                    }`}
                  >
                    <div>
                      <div className="flex items-start justify-between gap-2">
                        <button
                          type="button"
                          onClick={() =>
                            setSelectedNetworkId((prev) => (prev === net.id ? 'all' : net.id))
                          }
                          className="text-left min-w-0 flex-1"
                        >
                          <div className="text-xs font-semibold text-slate-900 truncate">
                            {net.name}
                          </div>
                          <div className="mt-0.5 text-[11px] font-medium text-blue-700">
                            {net.ramo} · {net.setor}
                          </div>
                        </button>
                        <span className="shrink-0 text-[11px] font-semibold text-slate-600 tabular-nums">
                          {count} reg. · {activeDemandCount} dem.
                        </span>
                      </div>
                      <p className="mt-1.5 text-xs text-slate-600 line-clamp-2">
                        {net.description}
                      </p>
                    </div>

                    <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-2.5 text-[11px]">
                      <span className="text-slate-500 truncate">
                        {net.regionLabel || 'Abrangência setorial'}
                      </span>
                      <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => openDemandForNetwork(net)}
                          className="inline-flex min-h-[28px] items-center gap-1 rounded bg-blue-700 px-2.5 text-white font-semibold hover:bg-blue-800 whitespace-nowrap"
                        >
                          <Plus className="h-3 w-3" aria-hidden="true" />
                          <span>Abrir Demanda</span>
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            onOpenSectorOnMap({
                              networkId: net.id,
                              ramo: net.ramo,
                              setor: net.setor,
                            })
                          }
                          className="inline-flex min-h-[28px] items-center gap-1 rounded border border-slate-200 bg-white px-2 text-blue-700 font-medium hover:bg-blue-50"
                        >
                          <MapPin className="h-3 w-3" aria-hidden="true" />
                          <span>Mapa</span>
                        </button>
                        {isOwner && (
                          <>
                            <button
                              type="button"
                              onClick={() => void archiveSectorNetwork(net.id)}
                              title="Arquivar rede"
                              className="inline-flex h-7 w-7 items-center justify-center rounded border border-slate-200 bg-white text-slate-500 hover:bg-slate-100"
                            >
                              <Archive className="h-3 w-3" aria-hidden="true" />
                            </button>
                            <button
                              type="button"
                              onClick={() => void deleteSectorNetwork(net.id)}
                              title="Excluir rede"
                              className="inline-flex h-7 w-7 items-center justify-center rounded border border-slate-200 bg-white text-slate-500 hover:bg-red-50 hover:text-red-600"
                            >
                              <Trash2 className="h-3 w-3" aria-hidden="true" />
                            </button>
                          </>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </section>

      {/* Painel do Resumo de Demanda do Setor (Gerado via IA sem Marketing) */}
      {(summaryError || demandSummary || isGeneratingSummary) && (
        <section className="rounded-xl border border-slate-300 bg-white p-5 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-3">
            <div>
              <h3 className="text-sm font-semibold text-slate-900">
                Resumo de Demanda das Empresas no Setor
              </h3>
              <p className="text-[11px] text-slate-500">
                Síntese operacional baseada nos registros reais da rede selecionada (zero conteúdo promocional).
              </p>
            </div>
            {demandSummary && (
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={async () => {
                    try {
                      await navigator.clipboard.writeText(demandSummary.summaryText);
                      setSummaryCopied(true);
                      window.setTimeout(() => setSummaryCopied(false), 2000);
                    } catch {
                      // Ignore
                    }
                  }}
                  className="inline-flex min-h-[32px] items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 px-2.5 text-xs font-medium text-slate-700 hover:bg-slate-100"
                >
                  {summaryCopied ? (
                    <>
                      <Check className="h-3.5 w-3.5 text-emerald-700" aria-hidden="true" />
                      <span>Copiado</span>
                    </>
                  ) : (
                    <>
                      <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Copiar Resumo</span>
                    </>
                  )}
                </button>
                <button
                  type="button"
                  onClick={() =>
                    onLaunchBusinessChatbot(
                      `Com base neste resumo de demanda do setor, ajude a conectar os contatos diretos listados:\n\n${demandSummary.summaryText}`,
                      true
                    )
                  }
                  className="inline-flex min-h-[32px] items-center gap-1 rounded-lg bg-slate-900 px-3 text-xs font-semibold text-white hover:bg-slate-800"
                >
                  <MessageSquare className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Analisar no Chatbot</span>
                </button>
              </div>
            )}
          </div>

          {isGeneratingSummary && (
            <div className="flex items-center gap-2 py-4 text-xs text-slate-600">
              <Loader2 className="h-4 w-4 animate-spin text-blue-700" aria-hidden="true" />
              <span>Consolidando demandas, capacidades e contatos do setor...</span>
            </div>
          )}

          {summaryError && (
            <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-800">
              {summaryError}
            </div>
          )}

          {demandSummary && !isGeneratingSummary && (
            <div className="space-y-3">
              <div className="flex flex-wrap gap-3 text-xs text-slate-700 tabular-nums">
                <span>
                  Registros analisados: <strong>{demandSummary.stats.totalRecords}</strong>
                </span>
                <span>·</span>
                <span>
                  Demandas: <strong className="text-blue-700">{demandSummary.stats.demandas}</strong>
                </span>
                <span>·</span>
                <span>
                  Capacidades: <strong className="text-emerald-700">{demandSummary.stats.capacidades}</strong>
                </span>
                <span>·</span>
                <span>
                  Em urgência: <strong className="text-red-700">{demandSummary.stats.urgentes}</strong>
                </span>
              </div>
              <div className="whitespace-pre-wrap rounded-lg border border-slate-200 bg-slate-50 p-4 text-xs leading-relaxed text-slate-800">
                {demandSummary.summaryText}
              </div>
            </div>
          )}
        </section>
      )}

      {/* Database de Dados Setoriais Compartilhados (Apenas Contato) */}
      <section className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-1 rounded-lg bg-slate-200/70 p-1">
            {(
              [
                { id: 'todos', label: 'Todos' },
                { id: 'demanda', label: 'Demandas' },
                { id: 'capacidade', label: 'Capacidades' },
                { id: 'contato_direto', label: 'Contato Direto' },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setRecordTypeFilter(tab.id)}
                className={`min-h-[32px] rounded-md px-3 py-1 text-xs font-medium transition-colors whitespace-nowrap ${
                  recordTypeFilter === tab.id
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {expiredRecordsCount > 0 && (
              <label className="inline-flex min-h-[34px] items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 text-xs font-medium text-slate-700 cursor-pointer tabular-nums">
                <input
                  type="checkbox"
                  checked={showExpiredRecords}
                  onChange={(e) => setShowExpiredRecords(e.target.checked)}
                  className="rounded border-slate-300 text-blue-700"
                />
                <span>Mostrar expiradas ({expiredRecordsCount})</span>
              </label>
            )}
            <label className="inline-flex min-h-[34px] items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 text-xs font-medium text-slate-700 cursor-pointer">
              <input
                type="checkbox"
                checked={onlyUrgentRecords}
                onChange={(e) => setOnlyUrgentRecords(e.target.checked)}
                className="rounded border-red-300 text-red-600"
              />
              <span>Somente marcados com Urgência</span>
            </label>
          </div>
        </div>

        {recordActionError && (
          <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
            {recordActionError}
          </div>
        )}

        {filteredRecords.length === 0 ? (
          <div className="rounded-xl border border-slate-200 bg-white p-8 text-center space-y-2">
            <Database className="mx-auto h-6 w-6 text-slate-400" aria-hidden="true" />
            <div className="text-sm font-semibold text-slate-900">
              Nenhum registro compartilhado neste recorte setorial
            </div>
            <p className="text-xs text-slate-500 max-w-md mx-auto">
              Adicione os dados operacionais e o contato direto da sua empresa para disponibilizar à rede deste ramo e setor.
            </p>
            <div className="pt-2">
              <button
                type="button"
                onClick={() => {
                  if (!authUid) {
                    onOpenAuthModal('register');
                  } else {
                    setShowAddRecord(true);
                  }
                }}
                className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg bg-blue-700 px-4 text-xs font-semibold text-white hover:bg-blue-800"
              >
                <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Registrar Primeiro Contato no Setor</span>
              </button>
            </div>
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
            {filteredRecords.map((rec) => {
              const isAuthor = Boolean(authUid && rec.authorId === authUid);
              const isSaved = Boolean(savedHubIds[rec.id]);
              const isExpired = isDemandExpired(rec.expiresAt, nowMs);
              const remainingLabel =
                rec.recordType === 'demanda' || rec.expiresAt
                  ? formatDemandRemaining(rec.expiresAt, rec.durationHours, nowMs)
                  : '';
              const selectedRenewHours = clampDemandDurationHours(
                renewHoursById[rec.id] ?? rec.durationHours ?? 48
              );
              return (
                <article
                  key={rec.id}
                  className={`flex flex-col justify-between rounded-xl border bg-white p-4 ${
                    isExpired ? 'border-amber-200 bg-amber-50/20' : 'border-slate-200'
                  }`}
                >
                  <div>
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <Building2 className="h-4 w-4 shrink-0 text-slate-400" aria-hidden="true" />
                          <h4 className="text-sm font-semibold text-slate-900 truncate">
                            {rec.entityName}
                          </h4>
                        </div>
                        <div className="mt-1 flex flex-wrap items-center gap-1.5 text-[11px] text-slate-500 tabular-nums">
                          <span className="font-medium text-blue-700">
                            {rec.ramo} · {rec.setor}
                          </span>
                          <span aria-hidden="true">·</span>
                          <span>{RECORD_TYPE_LABEL[rec.recordType]}</span>
                          {rec.durationHours && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span>Prazo {rec.durationHours}h</span>
                            </>
                          )}
                          {remainingLabel && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span
                                className={
                                  isExpired
                                    ? 'font-semibold text-amber-800'
                                    : 'font-medium text-emerald-700'
                                }
                              >
                                {remainingLabel}
                              </span>
                            </>
                          )}
                          {rec.isUrgent && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span className="font-semibold text-red-700">Urgência</span>
                            </>
                          )}
                        </div>
                      </div>

                      {isAuthor && (
                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            type="button"
                            onClick={() => void closeSectorRecord(rec.id)}
                            title="Encerrar registro"
                            className="rounded border border-slate-200 px-2 py-1 text-[11px] font-medium text-slate-600 hover:bg-slate-100"
                          >
                            Encerrar
                          </button>
                          <button
                            type="button"
                            onClick={() => void deleteSectorRecord(rec.id)}
                            aria-label={`Excluir ${rec.entityName}`}
                            className="flex h-7 w-7 items-center justify-center rounded text-slate-400 hover:bg-red-50 hover:text-red-600"
                          >
                            <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                          </button>
                        </div>
                      )}
                    </div>

                    {rec.strengtheningGoal && (
                      <div className="mt-2 text-[11px] font-medium text-slate-600">
                        Fortalecimento: {rec.strengtheningGoal}
                      </div>
                    )}

                    <p className="mt-2 text-xs text-slate-700 leading-relaxed">
                      {rec.itemOrActivity}
                    </p>

                    {(rec.regionLabel || (rec.latitude != null && rec.longitude != null)) && (
                      <div className="mt-2 text-[11px] text-slate-500 tabular-nums">
                        {rec.regionLabel ? `${rec.regionLabel} ` : ''}
                        {rec.latitude != null && rec.longitude != null
                          ? `(${rec.latitude.toFixed(4)}, ${rec.longitude.toFixed(4)})`
                          : ''}
                      </div>
                    )}

                    {isAuthor && rec.recordType === 'demanda' && (
                      <div className="mt-2.5 flex flex-wrap items-center gap-2 border-t border-slate-100 pt-2 text-[11px]">
                        <span className="text-slate-500 font-medium">
                          {isExpired ? 'Prazo expirado — renovar na rede:' : 'Ajustar prazo (24h–120h):'}
                        </span>
                        <select
                          value={selectedRenewHours}
                          onChange={(e) =>
                            setRenewHoursById((prev) => ({
                              ...prev,
                              [rec.id]: clampDemandDurationHours(Number(e.target.value)),
                            }))
                          }
                          aria-label={`Prazo de renovação para ${rec.entityName}`}
                          className="min-h-[28px] rounded border border-slate-200 bg-slate-50 px-2 text-[11px] font-semibold text-slate-800 tabular-nums"
                        >
                          {DEMAND_DURATION_PRESETS.map((h) => (
                            <option key={h} value={h}>
                              {h}h ({h / 24}d)
                            </option>
                          ))}
                        </select>
                        <button
                          type="button"
                          disabled={renewingRecordId === rec.id}
                          onClick={() => void handleRenewDemandWindow(rec)}
                          className="inline-flex min-h-[28px] items-center gap-1 rounded border border-blue-200 bg-blue-50 px-2 text-[11px] font-semibold text-blue-800 hover:bg-blue-100 disabled:opacity-50"
                        >
                          <RefreshCw
                            className={`h-3 w-3 ${renewingRecordId === rec.id ? 'animate-spin' : ''}`}
                            aria-hidden="true"
                          />
                          <span>Renovar</span>
                        </button>
                        <button
                          type="button"
                          disabled={removingRecordId === rec.id}
                          onClick={() => void handleRemoveDemandRecord(rec.id)}
                          className="inline-flex min-h-[28px] items-center gap-1 rounded border border-red-200 bg-red-50 px-2 text-[11px] font-semibold text-red-700 hover:bg-red-100 disabled:opacity-50"
                        >
                          <Trash2 className="h-3 w-3" aria-hidden="true" />
                          <span>{removingRecordId === rec.id ? 'Removendo...' : 'Remover demanda'}</span>
                        </button>
                      </div>
                    )}
                  </div>

                  <div className="mt-4 flex flex-wrap items-center gap-1.5 border-t border-slate-100 pt-3">
                    {rec.contactPhone && (
                      <>
                        <a
                          href={`tel:${rec.contactPhone.replace(/[^\d+]/g, '')}`}
                          className="inline-flex min-h-[32px] items-center gap-1 rounded-lg border border-emerald-200 bg-emerald-50 px-2.5 text-xs font-semibold text-emerald-800 hover:bg-emerald-100 tabular-nums"
                        >
                          <Phone className="h-3 w-3" aria-hidden="true" />
                          <span>{rec.contactPhone}</span>
                        </a>
                        {(() => {
                          const waUrl = buildWhatsappUrl(
                            rec.contactPhone,
                            `Olá ${rec.entityName}! Vi seu registro (${rec.ramo} · ${rec.setor}) no IAI Magnos.`
                          );
                          return waUrl ? (
                            <a
                              href={waUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex min-h-[32px] items-center gap-1 rounded-lg bg-emerald-700 px-2.5 text-xs font-semibold text-white hover:bg-emerald-800"
                            >
                              <MessageCircle className="h-3 w-3" aria-hidden="true" />
                              <span>WhatsApp</span>
                            </a>
                          ) : null;
                        })()}
                        <button
                          type="button"
                          onClick={() => void handleCopyText(rec.id, rec.contactPhone!)}
                          className="inline-flex min-h-[32px] items-center gap-1 rounded-lg border border-slate-200 bg-white px-2 text-[11px] font-medium text-slate-700 hover:bg-slate-50"
                        >
                          {copiedId === rec.id ? (
                            <>
                              <Check className="h-3 w-3 text-emerald-700" aria-hidden="true" />
                              <span>Copiado</span>
                            </>
                          ) : (
                            <>
                              <Copy className="h-3 w-3" aria-hidden="true" />
                              <span>Copiar</span>
                            </>
                          )}
                        </button>
                      </>
                    )}

                    {onOpenCommunicationArea && (
                      <button
                        type="button"
                        onClick={() =>
                          onOpenCommunicationArea({
                            area: 'empresa',
                            subject: `${rec.entityName} (${rec.setor})`,
                            message: rec.itemOrActivity,
                            regionLabel: rec.regionLabel || referenceRegion || undefined,
                            whatsappPhone: rec.contactPhone,
                            referenceTab: 'Rede Setorial',
                          })
                        }
                        className="inline-flex min-h-[32px] items-center gap-1 rounded-lg border border-emerald-200 bg-white px-2.5 text-[11px] font-semibold text-emerald-800 hover:bg-emerald-50"
                      >
                        <MessageCircle className="h-3 w-3" aria-hidden="true" />
                        <span>Comunicar</span>
                      </button>
                    )}

                    {rec.contactChannel && (
                      <button
                        type="button"
                        onClick={() => void handleCopyText(`${rec.id}-ch`, rec.contactChannel!)}
                        className="inline-flex min-h-[32px] items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 px-2.5 text-[11px] font-medium text-slate-700 hover:bg-slate-100"
                      >
                        <span>
                          {copiedId === `${rec.id}-ch` ? 'Canal copiado' : rec.contactChannel}
                        </span>
                      </button>
                    )}

                    {rec.websiteOrMap && (
                      <a
                        href={rec.websiteOrMap}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex min-h-[32px] items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 text-[11px] font-medium text-blue-700 hover:bg-blue-50"
                      >
                        <span>Link</span>
                        <ExternalLink className="h-3 w-3" aria-hidden="true" />
                      </a>
                    )}

                    {rec.latitude != null && rec.longitude != null && (
                      <button
                        type="button"
                        onClick={() =>
                          onOpenSectorOnMap({
                            networkId: rec.networkId,
                            ramo: rec.ramo,
                            setor: rec.setor,
                            focusRecord: rec,
                          })
                        }
                        className="inline-flex min-h-[32px] items-center gap-1 rounded-lg border border-blue-200 bg-blue-50 px-2.5 text-[11px] font-semibold text-blue-800 hover:bg-blue-100"
                      >
                        <MapPin className="h-3 w-3" aria-hidden="true" />
                        <span>No Mapa</span>
                      </button>
                    )}

                    <button
                      type="button"
                      disabled={isSaved}
                      onClick={() => {
                        onAddContact({
                          name: rec.entityName,
                          category: `${rec.ramo} · ${rec.setor}`.slice(0, 60),
                          intent: rec.recordType === 'demanda' ? 'demanda' : 'oferta',
                          scale: 'maior',
                          phone: rec.contactPhone,
                          websiteOrMap: rec.websiteOrMap,
                          region: rec.regionLabel,
                          notes: rec.itemOrActivity,
                        });
                        setSavedHubIds((prev) => ({ ...prev, [rec.id]: true }));
                      }}
                      className="inline-flex min-h-[32px] items-center gap-1 rounded-lg border border-slate-200 bg-white px-2 text-[11px] font-medium text-slate-700 hover:bg-slate-50 disabled:border-emerald-200 disabled:bg-emerald-50 disabled:text-emerald-800"
                    >
                      <BookmarkPlus className="h-3 w-3" aria-hidden="true" />
                      <span>{isSaved ? 'Salvo' : 'Hub'}</span>
                    </button>

                    <button
                      type="button"
                      onClick={() =>
                        onOpenUrgencyModal({
                          kind: rec.recordType === 'capacidade' ? 'produto' : 'servico',
                          title: `${rec.entityName}: ${rec.itemOrActivity.slice(0, 80)}`,
                          priority: rec.isUrgent ? 'critica' : 'hoje',
                          ramo: rec.ramo,
                          setor: rec.setor,
                          details: rec.itemOrActivity,
                          contactInfo: [rec.contactPhone, rec.contactChannel].filter(Boolean).join(' · '),
                          regionLabel: rec.regionLabel,
                          latitude: rec.latitude,
                          longitude: rec.longitude,
                          sourceContext: 'rede_setorial',
                        })
                      }
                      className="inline-flex min-h-[32px] items-center gap-1 rounded-lg border border-red-200 bg-red-50 px-2.5 text-[11px] font-semibold text-red-700 hover:bg-red-100 ml-auto"
                    >
                      <Siren className="h-3 w-3" aria-hidden="true" />
                      <span>Urgência</span>
                    </button>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
