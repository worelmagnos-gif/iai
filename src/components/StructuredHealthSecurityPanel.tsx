import {
  AlertTriangle,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  Crosshair,
  Phone,
  Scale,
  Send,
  ShieldAlert,
  Siren,
  Stethoscope,
  Trash2,
} from 'lucide-react';
import { useMemo, useState, type FormEvent } from 'react';
import {
  DOMAIN_LABELS,
  SEVERITY_LABELS,
  formatStructuredHealthSecurityPrompt,
} from '../services/tjeEmergencyService';
import type {
  ContactHubEntry,
  EmergencyProtocolRecord,
  HealthSecurityDomain,
  SectorRecord,
  StructuredChatMode,
  TjeAuthorization,
  TriageSeverity,
  UserCoordinates,
} from '../types';

export interface StructuredProtocolSubmitPayload {
  domain: HealthSecurityDomain;
  severity: TriageSeverity;
  title: string;
  situation: string;
  background?: string;
  assessment?: string;
  recommendation: string;
  networkTarget: string;
  alsoSaveUrgency: boolean;
  formattedPrompt: string;
}

interface StructuredHealthSecurityPanelProps {
  structuredMode: StructuredChatMode;
  activeTjeAuth: TjeAuthorization | null;
  emergencyProtocols: EmergencyProtocolRecord[];
  sectorRecords: SectorRecord[];
  contacts: ContactHubEntry[];
  userLocation: UserCoordinates | null;
  referenceRegion: string;
  isLoading: boolean;
  onSubmitProtocol: (payload: StructuredProtocolSubmitPayload) => Promise<void> | void;
  onUpdateProtocolStatus: (id: string, status: EmergencyProtocolRecord['status']) => void;
  onDeleteProtocol: (id: string) => void;
  onOpenTjeModal: () => void;
  onOpenGpsEmergencySearch?: (query: string, categoryId?: string) => void;
}

const QUICK_PRESETS: Array<{
  id: string;
  label: string;
  domain: HealthSecurityDomain;
  severity: TriageSeverity;
  networkTarget: string;
  titlePlaceholder: string;
  situationTemplate: string;
  recommendationTemplate: string;
}> = [
  {
    id: 'medica',
    label: 'Emergência Médica (SAMU 192 / UPA)',
    domain: 'saude',
    severity: 'vermelho',
    networkTarget: 'SAMU 192 / Pronto-Socorro / UPA',
    titlePlaceholder: 'Atendimento médico imediato — suporte básico ou avançado',
    situationTemplate: 'Vítima / paciente apresentando quadro agudo com necessidade de triagem e encaminhamento à rede de saúde.',
    recommendationTemplate: 'Acionar unidade de saúde / SAMU 192 mais próxima, informar rota GPS e orientar estabilização segura até chegada do socorro.',
  },
  {
    id: 'seguranca',
    label: 'Ocorrência Segurança (PM 190 / Delegacia)',
    domain: 'seguranca',
    severity: 'laranja',
    networkTarget: 'Polícia Militar 190 / Polícia Civil 197',
    titlePlaceholder: 'Ocorrência de segurança / proteção imediata no perímetro',
    situationTemplate: 'Ocorrência de segurança em andamento ou risco patrimonial/pessoal exigindo apoio policial e registro estruturado.',
    recommendationTemplate: 'Articular acionamento com Polícia Militar 190 / delegacia mais próxima e indicar medidas seguras de proteção e preservação.',
  },
  {
    id: 'integrado',
    label: 'Resgate Integrado (Bombeiros 193)',
    domain: 'integrada',
    severity: 'vermelho',
    networkTarget: 'Corpo de Bombeiros 193 / SAMU 192 / PM 190',
    titlePlaceholder: 'Ocorrência integrada com risco à saúde e necessidade de resgate',
    situationTemplate: 'Evento envolvendo risco simultâneo à integridade física e segurança ambiental (acidente, incêndio, desabamento ou resgate).',
    recommendationTemplate: 'Coordenar atuação conjunta Bombeiros 193 + SAMU 192 + Polícia Militar 190 / Defesa Civil 199 e mapear pontos de apoio próximos.',
  },
  {
    id: 'setorial',
    label: 'Apoio Rede Setorial (Saúde / Segurança)',
    domain: 'integrada',
    severity: 'amarelo',
    networkTarget: 'Rede Setorial de Saúde e Segurança',
    titlePlaceholder: 'Articulação de suprimentos hospitalares, ambulância privada ou segurança',
    situationTemplate: 'Demanda operacional articulada entre entidades da rede de saúde, clínicas, farmácias ou empresas de segurança/defesa.',
    recommendationTemplate: 'Localizar entidades compatíveis na Rede Setorial e Google Maps com contatos diretos para resposta rápida.',
  },
];

const OFFICIAL_HOTLINES = [
  { label: 'SAMU', number: '192', role: 'Saúde' },
  { label: 'Bombeiros', number: '193', role: 'Resgate' },
  { label: 'Polícia Militar', number: '190', role: 'Segurança' },
  { label: 'Polícia Civil', number: '197', role: 'Delegacia' },
  { label: 'Defesa Civil', number: '199', role: 'Contingência' },
  { label: 'Disque Saúde', number: '136', role: 'SUS' },
];

const NETWORK_TARGETS = [
  'SAMU 192 / Pronto-Socorro / UPA',
  'Corpo de Bombeiros 193 / SAMU 192 / PM 190',
  'Polícia Militar 190 / Polícia Civil 197',
  'Defesa Civil 199 / Contingência Regional',
  'Disque Saúde 136 / Rede Hospitalar SUS',
  'Rede Setorial de Saúde e Segurança',
];

export function StructuredHealthSecurityPanel({
  structuredMode,
  activeTjeAuth,
  emergencyProtocols,
  sectorRecords,
  contacts,
  userLocation,
  referenceRegion,
  isLoading,
  onSubmitProtocol,
  onUpdateProtocolStatus,
  onDeleteProtocol,
  onOpenTjeModal,
  onOpenGpsEmergencySearch,
}: StructuredHealthSecurityPanelProps) {
  const isEmergencyMode = structuredMode === 'emergencia_tje';

  const [domain, setDomain] = useState<HealthSecurityDomain>('integrada');
  const [severity, setSeverity] = useState<TriageSeverity>(
    isEmergencyMode ? 'vermelho' : 'laranja'
  );
  const [networkTarget, setNetworkTarget] = useState(NETWORK_TARGETS[0]);
  const [title, setTitle] = useState('');
  const [situation, setSituation] = useState('');
  const [background, setBackground] = useState('');
  const [assessment, setAssessment] = useState('');
  const [recommendation, setRecommendation] = useState('');
  const [alsoSaveUrgency, setAlsoSaveUrgency] = useState(true);
  const [panelCollapsed, setPanelCollapsed] = useState(false);
  const [showHistory, setShowHistory] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const healthSecuritySectorContacts = useMemo(() => {
    const matchedSector = sectorRecords.filter((r) => {
      const hay = `${r.ramo} ${r.setor} ${r.entityName}`.toLowerCase();
      return (
        hay.includes('saúde') ||
        hay.includes('saude') ||
        hay.includes('médic') ||
        hay.includes('medic') ||
        hay.includes('hospital') ||
        hay.includes('segurança') ||
        hay.includes('seguranca') ||
        hay.includes('defesa') ||
        hay.includes('bombeiro') ||
        hay.includes('socorro')
      );
    });
    const matchedHub = contacts.filter(
      (c) => !c.isSystem && (c.category === 'Socorro' || c.category === 'Hospitais')
    );
    return { matchedSector: matchedSector.slice(0, 6), matchedHub: matchedHub.slice(0, 4) };
  }, [sectorRecords, contacts]);

  const applyPreset = (preset: (typeof QUICK_PRESETS)[number]) => {
    setDomain(preset.domain);
    setSeverity(preset.severity);
    setNetworkTarget(preset.networkTarget);
    if (!title.trim()) setTitle(preset.titlePlaceholder);
    setSituation(preset.situationTemplate);
    setRecommendation(preset.recommendationTemplate);
    setFormError(null);
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setFormError(null);

    if (isEmergencyMode && !activeTjeAuth) {
      onOpenTjeModal();
      return;
    }

    if (
      isEmergencyMode &&
      activeTjeAuth &&
      ((domain === 'saude' && activeTjeAuth.scope === 'seguranca') ||
        (domain === 'seguranca' && activeTjeAuth.scope === 'saude'))
    ) {
      setFormError(
        `A autorização TJE ativa (${activeTjeAuth.tribunalCode}) tem escopo restrito. Ajuste a área ou registre autorização compatível.`
      );
      return;
    }

    if (title.trim().length < 3 || situation.trim().length < 3 || recommendation.trim().length < 3) {
      setFormError('Preencha Título da ocorrência, S (Situação) e R (Encaminhamento).');
      return;
    }

    const formattedPrompt = formatStructuredHealthSecurityPrompt({
      domain,
      severity,
      title,
      situation,
      background,
      assessment,
      recommendation,
      networkTarget,
      regionLabel: referenceRegion,
      userLocation,
      tjeAuth: activeTjeAuth,
      isEmergencyMode,
    });

    setIsSubmitting(true);
    try {
      await onSubmitProtocol({
        domain,
        severity,
        title: title.trim(),
        situation: situation.trim(),
        background: background.trim() || undefined,
        assessment: assessment.trim() || undefined,
        recommendation: recommendation.trim(),
        networkTarget,
        alsoSaveUrgency,
        formattedPrompt,
      });
      setTitle('');
      setSituation('');
      setBackground('');
      setAssessment('');
      setRecommendation('');
    } catch (err) {
      setFormError(
        err instanceof Error ? err.message : 'Erro ao enviar protocolo estruturado.'
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <section
      aria-label="Protocolo estruturado de Saúde, Segurança e Emergência TJE"
      className={`mb-5 rounded-xl border bg-white ${
        isEmergencyMode ? 'border-red-300' : 'border-blue-200'
      }`}
    >
      <div
        className={`flex flex-wrap items-center justify-between gap-3 rounded-t-xl border-b px-4 py-3 ${
          isEmergencyMode
            ? 'border-red-200 bg-red-50/70'
            : 'border-blue-100 bg-blue-50/50'
        }`}
      >
        <div className="flex items-center gap-2.5 min-w-0">
          {isEmergencyMode ? (
            <ShieldAlert className="h-4 w-4 shrink-0 text-red-700" aria-hidden="true" />
          ) : (
            <Stethoscope className="h-4 w-4 shrink-0 text-blue-700" aria-hidden="true" />
          )}
          <div className="min-w-0">
            <h2 className="text-xs sm:text-sm font-semibold text-slate-900">
              {isEmergencyMode
                ? 'Chatbot em Emergência Estruturada — Autorizado pelo TJE'
                : 'Comunicação Estruturada (SBAR) · Saúde e Segurança'}
            </h2>
            <p className="text-[11px] text-slate-600">
              {isEmergencyMode && activeTjeAuth
                ? `${activeTjeAuth.tribunalCode} · ${activeTjeAuth.processOrActNumber} · Vigência até ${activeTjeAuth.validUntil}`
                : 'Articulação direta em linguagem padronizada SBAR com redes de saúde, segurança e unidades no GPS.'}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={onOpenTjeModal}
            className="inline-flex min-h-[32px] items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-800 hover:bg-slate-50 whitespace-nowrap"
          >
            <Scale className="h-3.5 w-3.5 text-blue-700" aria-hidden="true" />
            <span>{activeTjeAuth ? 'Gerir TJE' : 'Autorizar TJE'}</span>
          </button>
          <button
            type="button"
            onClick={() => setPanelCollapsed((prev) => !prev)}
            className="inline-flex min-h-[32px] items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
          >
            {panelCollapsed ? (
              <>
                <ChevronDown className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Abrir Formulário</span>
              </>
            ) : (
              <>
                <ChevronUp className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Recolher</span>
              </>
            )}
          </button>
        </div>
      </div>

      {/* Salvaguarda e Acionamento Direto das Redes Oficiais */}
      <div className="border-b border-slate-100 bg-slate-50/70 px-4 py-2.5 space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-start gap-1.5 text-[11px] text-slate-700">
            <AlertTriangle className="h-3.5 w-3.5 shrink-0 text-amber-600 mt-0.5" aria-hidden="true" />
            <span>
              Canal auxiliar estruturado: em risco imediato à vida ou ocorrência ativa, ligue diretamente para os serviços oficiais abaixo.
            </span>
          </div>
          {onOpenGpsEmergencySearch && (
            <button
              type="button"
              onClick={() =>
                onOpenGpsEmergencySearch('hospital pronto socorro bombeiros delegacia', 'emergency')
              }
              className="inline-flex min-h-[30px] items-center gap-1 rounded-lg border border-blue-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-blue-800 hover:bg-blue-50 whitespace-nowrap shrink-0"
            >
              <Crosshair className="h-3 w-3" aria-hidden="true" />
              <span>Unidades Saúde/Segurança no GPS 20 km</span>
            </button>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {OFFICIAL_HOTLINES.map((h) => (
            <a
              key={h.number}
              href={`tel:${h.number}`}
              className="inline-flex min-h-[30px] items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-800 hover:border-red-300 hover:bg-red-50/40 whitespace-nowrap tabular-nums"
            >
              <Phone className="h-3 w-3 text-red-700" aria-hidden="true" />
              <span>{h.label}</span>
              <span className="text-red-700">{h.number}</span>
            </a>
          ))}
        </div>
      </div>

      {!panelCollapsed && (
        <form onSubmit={handleSubmit} className="p-4 space-y-3.5">
          <div className="flex flex-wrap items-center gap-1.5">
            {QUICK_PRESETS.map((preset) => (
              <button
                key={preset.id}
                type="button"
                onClick={() => applyPreset(preset)}
                className="inline-flex min-h-[32px] items-center rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-[11px] font-medium text-slate-700 hover:border-blue-300 hover:bg-blue-50/40 hover:text-blue-900 whitespace-nowrap"
              >
                {preset.label}
              </button>
            ))}
          </div>

          {formError && (
            <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs font-medium text-red-800">
              {formError}
            </div>
          )}

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div>
              <label htmlFor="sbar-domain" className="block text-[11px] font-medium text-slate-700 mb-1">
                Área de Articulação
              </label>
              <select
                id="sbar-domain"
                value={domain}
                onChange={(e) => setDomain(e.target.value as HealthSecurityDomain)}
                className="w-full min-h-[38px] rounded-lg border border-slate-200 bg-slate-50 px-2.5 text-xs text-slate-900 focus:border-blue-600 focus:bg-white focus:outline-none"
              >
                {Object.entries(DOMAIN_LABELS).map(([value, label]) => (
                  <option key={value} value={value}>
                    {label}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="sbar-severity" className="block text-[11px] font-medium text-slate-700 mb-1">
                Classificação de Risco
              </label>
              <select
                id="sbar-severity"
                value={severity}
                onChange={(e) => setSeverity(e.target.value as TriageSeverity)}
                className="w-full min-h-[38px] rounded-lg border border-slate-200 bg-slate-50 px-2.5 text-xs text-slate-900 focus:border-blue-600 focus:bg-white focus:outline-none"
              >
                {Object.entries(SEVERITY_LABELS).map(([value, label]) => (
                  <option key={value} value={value}>
                    {label}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="sbar-target" className="block text-[11px] font-medium text-slate-700 mb-1">
                Rede Alvo
              </label>
              <select
                id="sbar-target"
                value={networkTarget}
                onChange={(e) => setNetworkTarget(e.target.value)}
                className="w-full min-h-[38px] rounded-lg border border-slate-200 bg-slate-50 px-2.5 text-xs text-slate-900 focus:border-blue-600 focus:bg-white focus:outline-none"
              >
                {NETWORK_TARGETS.map((target) => (
                  <option key={target} value={target}>
                    {target}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label htmlFor="sbar-title" className="block text-[11px] font-medium text-slate-700 mb-1">
              Título / Resumo da Ocorrência *
            </label>
            <input
              id="sbar-title"
              type="text"
              required
              maxLength={140}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Ex: Trauma em via pública com necessidade de SAMU 192 e isolamento PM 190"
              className="w-full min-h-[38px] rounded-lg border border-slate-200 bg-slate-50 px-3 text-xs text-slate-900 focus:border-blue-600 focus:bg-white focus:outline-none"
            />
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label htmlFor="sbar-situation" className="block text-[11px] font-medium text-slate-700 mb-1">
                S — Situação Atual *
              </label>
              <textarea
                id="sbar-situation"
                rows={2}
                required
                maxLength={600}
                value={situation}
                onChange={(e) => setSituation(e.target.value)}
                placeholder="O que está acontecendo agora, estado clínico ou risco observado."
                className="w-full rounded-lg border border-slate-200 bg-slate-50 p-2.5 text-xs text-slate-900 focus:border-blue-600 focus:bg-white focus:outline-none"
              />
            </div>

            <div>
              <label htmlFor="sbar-background" className="block text-[11px] font-medium text-slate-700 mb-1">
                B — Contexto e Localização
              </label>
              <textarea
                id="sbar-background"
                rows={2}
                maxLength={500}
                value={background}
                onChange={(e) => setBackground(e.target.value)}
                placeholder="Ponto de referência, número de pessoas, histórico clínico ou acessibilidade."
                className="w-full rounded-lg border border-slate-200 bg-slate-50 p-2.5 text-xs text-slate-900 focus:border-blue-600 focus:bg-white focus:outline-none"
              />
            </div>

            <div>
              <label htmlFor="sbar-assessment" className="block text-[11px] font-medium text-slate-700 mb-1">
                A — Avaliação Preliminar
              </label>
              <textarea
                id="sbar-assessment"
                rows={2}
                maxLength={500}
                value={assessment}
                onChange={(e) => setAssessment(e.target.value)}
                placeholder="Sinais vitais visíveis, nível de consciência, ameaça ativa ou contenção."
                className="w-full rounded-lg border border-slate-200 bg-slate-50 p-2.5 text-xs text-slate-900 focus:border-blue-600 focus:bg-white focus:outline-none"
              />
            </div>

            <div>
              <label htmlFor="sbar-recommendation" className="block text-[11px] font-medium text-slate-700 mb-1">
                R — Encaminhamento Solicitado *
              </label>
              <textarea
                id="sbar-recommendation"
                rows={2}
                required
                maxLength={600}
                value={recommendation}
                onChange={(e) => setRecommendation(e.target.value)}
                placeholder="Qual unidade acionar, apoio médico/segurança necessário ou triagem imediata."
                className="w-full rounded-lg border border-slate-200 bg-slate-50 p-2.5 text-xs text-slate-900 focus:border-blue-600 focus:bg-white focus:outline-none"
              />
            </div>
          </div>

          {(healthSecuritySectorContacts.matchedSector.length > 0 ||
            healthSecuritySectorContacts.matchedHub.length > 0) && (
            <div className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-[11px] text-slate-700 space-y-1">
              <div className="font-semibold text-slate-800">
                Entidades de Saúde/Segurança disponíveis na Rede Setorial e Hub:
              </div>
              <div className="flex flex-wrap gap-2">
                {healthSecuritySectorContacts.matchedSector.map((rec) => (
                  <span key={rec.id} className="text-slate-700">
                    {rec.entityName} ({rec.setor}
                    {rec.contactPhone ? ` · ${rec.contactPhone}` : ''})
                  </span>
                ))}
                {healthSecuritySectorContacts.matchedHub.map((c) => (
                  <span key={c.id} className="text-slate-700">
                    {c.name}
                    {c.phone ? ` · ${c.phone}` : ''}
                  </span>
                ))}
              </div>
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
            <label className="inline-flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
              <input
                type="checkbox"
                checked={alsoSaveUrgency}
                onChange={(e) => setAlsoSaveUrgency(e.target.checked)}
                className="h-4 w-4 rounded border-slate-300 text-red-600 focus:ring-red-600"
              />
              <span>Salvar ponto também na aba global de Urgência</span>
            </label>

            <div className="flex items-center gap-2">
              {emergencyProtocols.length > 0 && (
                <button
                  type="button"
                  onClick={() => setShowHistory((prev) => !prev)}
                  className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 tabular-nums"
                >
                  <Siren className="h-3.5 w-3.5 text-red-700" aria-hidden="true" />
                  <span>Protocolos ({emergencyProtocols.length})</span>
                </button>
              )}

              <button
                type="submit"
                disabled={isLoading || isSubmitting}
                className={`inline-flex min-h-[38px] items-center gap-1.5 rounded-lg px-4 py-1.5 text-xs font-semibold text-white transition-colors disabled:opacity-50 ${
                  isEmergencyMode
                    ? 'bg-red-600 hover:bg-red-700'
                    : 'bg-blue-700 hover:bg-blue-800'
                }`}
              >
                <Send className="h-3.5 w-3.5" aria-hidden="true" />
                <span>
                  {isSubmitting
                    ? 'Enviando...'
                    : isEmergencyMode
                    ? 'Enviar Emergência TJE ao Chatbot'
                    : 'Articular Saúde & Segurança no Chat'}
                </span>
              </button>
            </div>
          </div>
        </form>
      )}

      {showHistory && emergencyProtocols.length > 0 && (
        <div className="border-t border-slate-200 bg-slate-50/70 p-4 space-y-2.5">
          <div className="text-xs font-semibold text-slate-700">
            Histórico de Protocolos Estruturados ({emergencyProtocols.length})
          </div>
          <div className="space-y-2 max-h-60 overflow-y-auto">
            {emergencyProtocols.map((p) => (
              <div
                key={p.id}
                className="rounded-lg border border-slate-200 bg-white p-3 text-xs space-y-1.5"
              >
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="font-semibold text-slate-900">{p.title}</div>
                    <div className="text-[11px] text-slate-500 tabular-nums">
                      {DOMAIN_LABELS[p.domain]} · {SEVERITY_LABELS[p.severity]} · Alvo: {p.networkTarget}
                      {p.tjeActSummary ? ` · ${p.tjeActSummary}` : ''}
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <span
                      className={`font-semibold ${
                        p.status === 'encerrado'
                          ? 'text-emerald-700'
                          : p.status === 'encaminhado'
                          ? 'text-amber-700'
                          : 'text-red-700'
                      }`}
                    >
                      {p.status === 'encerrado'
                        ? 'Encerrado'
                        : p.status === 'encaminhado'
                        ? 'Encaminhado'
                        : 'Aberto'}
                    </span>
                    {p.status === 'aberto' && (
                      <button
                        type="button"
                        onClick={() => onUpdateProtocolStatus(p.id, 'encaminhado')}
                        className="inline-flex min-h-[26px] items-center gap-1 rounded border border-amber-200 bg-amber-50 px-2 text-[11px] font-medium text-amber-900 hover:bg-amber-100"
                      >
                        <Clock className="h-3 w-3" aria-hidden="true" />
                        <span>Encaminhar</span>
                      </button>
                    )}
                    {p.status !== 'encerrado' && (
                      <button
                        type="button"
                        onClick={() => onUpdateProtocolStatus(p.id, 'encerrado')}
                        className="inline-flex min-h-[26px] items-center gap-1 rounded border border-emerald-200 bg-emerald-50 px-2 text-[11px] font-medium text-emerald-800 hover:bg-emerald-100"
                      >
                        <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
                        <span>Encerrar</span>
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => onDeleteProtocol(p.id)}
                      aria-label={`Excluir protocolo ${p.title}`}
                      className="flex h-7 w-7 items-center justify-center rounded border border-slate-200 bg-white text-slate-500 hover:bg-red-50 hover:text-red-700"
                    >
                      <Trash2 className="h-3 w-3" aria-hidden="true" />
                    </button>
                  </div>
                </div>
                <p className="text-slate-700 leading-relaxed">{p.situation}</p>
              </div>
            ))}
          </div>
        </div>
      )}
    </section>
  );
}
