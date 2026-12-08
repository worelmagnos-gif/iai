import { Crosshair, Loader2, Siren, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import {
  SECTOR_RAMOS_CATALOG,
  type UrgencyModalPrefill,
  type UrgentItemKind,
  type UrgentPriority,
  type UrgentSourceContext,
  type UserCoordinates,
} from '../types';

interface UrgencyModalProps {
  isOpen: boolean;
  prefill: UrgencyModalPrefill | null;
  referenceRegion: string;
  userLocation: UserCoordinates | null;
  isLocating: boolean;
  onRequestLocation: () => void;
  onClose: () => void;
  onSaveUrgency: (payload: {
    kind: UrgentItemKind;
    title: string;
    priority: UrgentPriority;
    ramo?: string;
    setor?: string;
    details?: string;
    contactInfo?: string;
    regionLabel?: string;
    latitude?: number;
    longitude?: number;
    sourceContext: UrgentSourceContext;
  }) => Promise<void> | void;
}

export function UrgencyModal({
  isOpen,
  prefill,
  referenceRegion,
  userLocation,
  isLocating,
  onRequestLocation,
  onClose,
  onSaveUrgency,
}: UrgencyModalProps) {
  const [kind, setKind] = useState<UrgentItemKind>('servico');
  const [title, setTitle] = useState('');
  const [priority, setPriority] = useState<UrgentPriority>('critica');
  const [ramo, setRamo] = useState('');
  const [setor, setSetor] = useState('');
  const [details, setDetails] = useState('');
  const [contactInfo, setContactInfo] = useState('');
  const [regionLabel, setRegionLabel] = useState('');
  const [attachGps, setAttachGps] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    setKind(prefill?.kind ?? 'servico');
    setTitle(prefill?.title ?? '');
    setPriority(prefill?.priority ?? 'critica');
    setRamo(prefill?.ramo ?? '');
    setSetor(prefill?.setor ?? '');
    setDetails(prefill?.details ?? '');
    setContactInfo(prefill?.contactInfo ?? '');
    setRegionLabel(prefill?.regionLabel ?? referenceRegion ?? '');
    setAttachGps(
      Boolean(
        (prefill?.latitude != null && prefill?.longitude != null) || userLocation
      )
    );
    setError(null);
  }, [isOpen, prefill, referenceRegion, userLocation]);

  useEffect(() => {
    if (!isOpen) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const targetLat = prefill?.latitude ?? (attachGps ? userLocation?.latitude : undefined);
  const targetLng = prefill?.longitude ?? (attachGps ? userLocation?.longitude : undefined);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanTitle = title.trim();
    if (cleanTitle.length < 2) {
      setError('Informe o nome do serviço ou produto de urgência (mínimo 2 caracteres).');
      return;
    }

    setError(null);
    setIsSaving(true);
    try {
      await onSaveUrgency({
        kind,
        title: cleanTitle.slice(0, 140),
        priority,
        ramo: ramo.trim() || undefined,
        setor: setor.trim() || undefined,
        details: details.trim() || undefined,
        contactInfo: contactInfo.trim() || undefined,
        regionLabel: regionLabel.trim() || undefined,
        latitude: attachGps ? targetLat : undefined,
        longitude: attachGps ? targetLng : undefined,
        sourceContext: prefill?.sourceContext ?? 'manual',
      });
      onClose();
    } catch (err: unknown) {
      setError(
        err instanceof Error ? err.message : 'Não foi possível adicionar a urgência na lista.'
      );
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-[1px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="urgency-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-xl rounded-2xl border border-slate-200 bg-white shadow-xl overflow-hidden">
        <div className="flex items-center justify-between gap-3 border-b border-slate-200 bg-red-50/70 px-5 py-4">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-red-600 text-white shrink-0">
              <Siren className="h-4 w-4" aria-hidden="true" />
            </div>
            <div>
              <h2 id="urgency-modal-title" className="text-sm font-semibold text-slate-900">
                Adicionar Urgência na Lista
              </h2>
              <p className="text-[11px] text-slate-600">
                Salve um serviço, produto ou ponto de urgência em aberto a qualquer momento.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar janela de urgência"
            className="flex h-8 w-8 items-center justify-center rounded-lg text-slate-500 hover:bg-white hover:text-slate-900"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 space-y-4 max-h-[82vh] overflow-y-auto">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <span className="block text-xs font-medium text-slate-700 mb-1.5">
                Tipo de Urgência *
              </span>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setKind('servico')}
                  className={`min-h-[38px] rounded-lg border text-xs font-semibold transition-colors ${
                    kind === 'servico'
                      ? 'border-red-600 bg-red-50 text-red-800'
                      : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100'
                  }`}
                >
                  Serviço
                </button>
                <button
                  type="button"
                  onClick={() => setKind('produto')}
                  className={`min-h-[38px] rounded-lg border text-xs font-semibold transition-colors ${
                    kind === 'produto'
                      ? 'border-red-600 bg-red-50 text-red-800'
                      : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100'
                  }`}
                >
                  Produto
                </button>
              </div>
            </div>

            <div>
              <label htmlFor="urg-priority" className="block text-xs font-medium text-slate-700 mb-1.5">
                Nível de Prioridade *
              </label>
              <select
                id="urg-priority"
                value={priority}
                onChange={(e) => setPriority(e.target.value as UrgentPriority)}
                className="w-full min-h-[38px] rounded-lg border border-slate-200 bg-slate-50 px-3 text-xs font-medium text-slate-900 focus:border-red-600 focus:bg-white focus:outline-none"
              >
                <option value="critica">Crítica (Imediata)</option>
                <option value="hoje">Para Hoje</option>
                <option value="48h">Prazo até 48h</option>
              </select>
            </div>
          </div>

          <div>
            <label htmlFor="urg-title" className="block text-xs font-medium text-slate-700 mb-1">
              Serviço, Produto ou Ponto de Urgência *
            </label>
            <input
              id="urg-title"
              type="text"
              required
              autoFocus
              maxLength={140}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder={
                kind === 'servico'
                  ? 'Ex: Manutenção elétrica urgente no painel principal / Guincho 24h'
                  : 'Ex: Reposição urgente de compressor 5HP / Insumo médico'
              }
              className="w-full min-h-[42px] rounded-lg border border-slate-200 bg-slate-50 px-3 text-sm text-slate-900 focus:border-red-600 focus:bg-white focus:outline-none"
            />
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="urg-ramo" className="block text-xs font-medium text-slate-700 mb-1">
                Ramo (opcional)
              </label>
              <input
                id="urg-ramo"
                type="text"
                list="urgency-ramo-options"
                maxLength={60}
                value={ramo}
                onChange={(e) => setRamo(e.target.value)}
                placeholder="Ex: Indústria e Manutenção"
                className="w-full min-h-[38px] rounded-lg border border-slate-200 bg-slate-50 px-3 text-xs text-slate-900 focus:border-red-600 focus:bg-white focus:outline-none"
              />
              <datalist id="urgency-ramo-options">
                {SECTOR_RAMOS_CATALOG.map((item) => (
                  <option key={item.ramo} value={item.ramo} />
                ))}
              </datalist>
            </div>

            <div>
              <label htmlFor="urg-setor" className="block text-xs font-medium text-slate-700 mb-1">
                Setor (opcional)
              </label>
              <input
                id="urg-setor"
                type="text"
                maxLength={60}
                value={setor}
                onChange={(e) => setSetor(e.target.value)}
                placeholder="Ex: Manutenção Elétrica"
                className="w-full min-h-[38px] rounded-lg border border-slate-200 bg-slate-50 px-3 text-xs text-slate-900 focus:border-red-600 focus:bg-white focus:outline-none"
              />
            </div>

            <div>
              <label htmlFor="urg-contact" className="block text-xs font-medium text-slate-700 mb-1">
                Contato de Referência / Telefone
              </label>
              <input
                id="urg-contact"
                type="text"
                maxLength={140}
                value={contactInfo}
                onChange={(e) => setContactInfo(e.target.value)}
                placeholder="Ex: (62) 99999-0000 ou responsável"
                className="w-full min-h-[38px] rounded-lg border border-slate-200 bg-slate-50 px-3 text-xs text-slate-900 focus:border-red-600 focus:bg-white focus:outline-none"
              />
            </div>

            <div>
              <label htmlFor="urg-region" className="block text-xs font-medium text-slate-700 mb-1">
                Região / Endereço do Ponto
              </label>
              <input
                id="urg-region"
                type="text"
                maxLength={120}
                value={regionLabel}
                onChange={(e) => setRegionLabel(e.target.value)}
                placeholder="Ex: Goiânia, GO"
                className="w-full min-h-[38px] rounded-lg border border-slate-200 bg-slate-50 px-3 text-xs text-slate-900 focus:border-red-600 focus:bg-white focus:outline-none"
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2.5 text-xs">
            <label className="inline-flex items-center gap-2 cursor-pointer text-slate-700 font-medium">
              <input
                type="checkbox"
                checked={attachGps && Boolean(targetLat != null && targetLng != null)}
                onChange={(e) => setAttachGps(e.target.checked)}
                disabled={targetLat == null || targetLng == null}
                className="rounded border-slate-300 text-red-600"
              />
              <span className="tabular-nums">
                {targetLat != null && targetLng != null
                  ? `Vincular ponto no Mapa GPS (${targetLat.toFixed(4)}, ${targetLng.toFixed(4)})`
                  : 'Coordenadas GPS ainda não capturadas'}
              </span>
            </label>
            {targetLat == null && (
              <button
                type="button"
                onClick={onRequestLocation}
                disabled={isLocating}
                className="inline-flex items-center gap-1 font-semibold text-blue-700 hover:underline disabled:opacity-50"
              >
                {isLocating ? (
                  <Loader2 className="h-3 w-3 animate-spin" aria-hidden="true" />
                ) : (
                  <Crosshair className="h-3 w-3" aria-hidden="true" />
                )}
                <span>Capturar GPS</span>
              </button>
            )}
          </div>

          <div>
            <label htmlFor="urg-details" className="block text-xs font-medium text-slate-700 mb-1">
              Detalhes Técnicos / Descrição da Urgência
            </label>
            <textarea
              id="urg-details"
              rows={3}
              maxLength={800}
              value={details}
              onChange={(e) => setDetails(e.target.value)}
              placeholder="Descreva especificações, quantidade, ponto de referência ou necessidade imediata."
              className="w-full rounded-lg border border-slate-200 bg-slate-50 p-3 text-xs text-slate-900 focus:border-red-600 focus:bg-white focus:outline-none"
            />
          </div>

          {error && (
            <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-800">
              {error}
            </div>
          )}

          <div className="flex items-center justify-end gap-2 border-t border-slate-100 pt-3">
            <button
              type="button"
              onClick={onClose}
              className="min-h-[40px] rounded-lg border border-slate-200 bg-white px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={isSaving}
              className="inline-flex min-h-[40px] items-center gap-2 rounded-lg bg-red-600 px-5 py-2 text-xs font-semibold text-white hover:bg-red-700 disabled:bg-slate-300"
            >
              {isSaving && <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />}
              <span>Salvar na Lista de Urgência</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
