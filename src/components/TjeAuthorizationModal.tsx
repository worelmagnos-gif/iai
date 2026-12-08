import {
  AlertTriangle,
  CheckCircle2,
  FileCheck2,
  Scale,
  ShieldAlert,
  Trash2,
  X,
  XCircle,
} from 'lucide-react';
import { useEffect, useState, type FormEvent } from 'react';
import {
  isTjeAuthorizationActive,
  isTjeExpired,
} from '../services/tjeEmergencyService';
import type {
  TjeAuthorization,
  TjeAuthorizationScope,
} from '../types';

interface TjeAuthorizationModalProps {
  isOpen: boolean;
  authorizations: TjeAuthorization[];
  selectedAuthId: string | null;
  onClose: () => void;
  onSelectAuth: (authId: string) => void;
  onCreateAuth: (payload: {
    tribunalCode: string;
    processOrActNumber: string;
    issuingAuthority: string;
    scope: TjeAuthorizationScope;
    validFrom: string;
    validUntil: string;
    notes?: string;
  }) => Promise<TjeAuthorization>;
  onRevokeAuth: (authId: string) => void;
  onDeleteAuth: (authId: string) => void;
  onActivateEmergencyChat: (authId: string) => void;
}

const TRIBUNAL_OPTIONS = [
  'TJSP',
  'TJGO',
  'TJRJ',
  'TJMG',
  'TJPR',
  'TJRS',
  'TJBA',
  'TJPE',
  'TJCE',
  'TJSC',
  'TJDF',
  'TJES',
  'TJMT',
  'TJMS',
  'TJPA',
  'TJE-Outro',
];

const SCOPE_LABELS: Record<TjeAuthorizationScope, string> = {
  saude: 'Área Médica / Saúde',
  seguranca: 'Segurança Pública / Patrimonial',
  saude_e_seguranca: 'Integrada (Saúde e Segurança)',
};

function getTodayDateString(): string {
  return new Date().toISOString().slice(0, 10);
}

function getDefaultExpiryDateString(): string {
  const d = new Date();
  d.setDate(d.getDate() + 30);
  return d.toISOString().slice(0, 10);
}

export function TjeAuthorizationModal({
  isOpen,
  authorizations,
  selectedAuthId,
  onClose,
  onSelectAuth,
  onCreateAuth,
  onRevokeAuth,
  onDeleteAuth,
  onActivateEmergencyChat,
}: TjeAuthorizationModalProps) {
  const [tribunalCode, setTribunalCode] = useState('TJGO');
  const [customTribunal, setCustomTribunal] = useState('');
  const [processOrActNumber, setProcessOrActNumber] = useState('');
  const [issuingAuthority, setIssuingAuthority] = useState('');
  const [scope, setScope] = useState<TjeAuthorizationScope>('saude_e_seguranca');
  const [validFrom, setValidFrom] = useState(getTodayDateString);
  const [validUntil, setValidUntil] = useState(getDefaultExpiryDateString);
  const [notes, setNotes] = useState('');
  const [confirmedDisclaimer, setConfirmedDisclaimer] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (isOpen) {
      setErrorMsg(null);
      setConfirmedDisclaimer(false);
    }
  }, [isOpen]);

  if (!isOpen) return null;

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    const effectiveTribunal =
      tribunalCode === 'TJE-Outro' ? customTribunal.trim() : tribunalCode;

    if (effectiveTribunal.length < 2) {
      setErrorMsg('Informe a sigla do Tribunal de Justiça Estadual (TJE).');
      return;
    }
    if (processOrActNumber.trim().length < 3) {
      setErrorMsg('Informe o número do processo, portaria ou ato autorizador do TJE.');
      return;
    }
    if (issuingAuthority.trim().length < 3) {
      setErrorMsg('Informe a vara, comarca ou autoridade emissora do TJE.');
      return;
    }
    if (!confirmedDisclaimer) {
      setErrorMsg(
        'Confirme a ciência operacional de que o chatbot atua como apoio autorizado pelo TJE e não substitui ligação direta para 192, 193 ou 190.'
      );
      return;
    }

    setIsSaving(true);
    try {
      const created = await onCreateAuth({
        tribunalCode: effectiveTribunal,
        processOrActNumber: processOrActNumber.trim(),
        issuingAuthority: issuingAuthority.trim(),
        scope,
        validFrom,
        validUntil,
        notes: notes.trim() || undefined,
      });
      setProcessOrActNumber('');
      setIssuingAuthority('');
      setNotes('');
      setConfirmedDisclaimer(false);
      onActivateEmergencyChat(created.id);
      onClose();
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Não foi possível registrar a autorização TJE.'
      );
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="tje-modal-title"
    >
      <div className="max-h-[92vh] w-full max-w-2xl overflow-y-auto rounded-xl border border-slate-200 bg-white shadow-xl">
        <div className="flex items-start justify-between gap-4 border-b border-slate-200 px-6 py-4">
          <div className="min-w-0">
            <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-blue-800">
              <Scale className="h-4 w-4" aria-hidden="true" />
              <span>Autorização TJE · Modo Emergência do Chatbot</span>
            </div>
            <h2
              id="tje-modal-title"
              className="mt-1 text-lg font-semibold tracking-tight text-slate-900"
            >
              Autorização do Tribunal de Justiça Estadual (TJE)
            </h2>
            <p className="mt-0.5 text-xs text-slate-500">
              O modo de emergência do chatbot só pode ser ativado mediante registro de ato, portaria ou decisão autorizadora válida do TJE.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar janela de autorização TJE"
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 hover:text-slate-900"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <div className="space-y-6 px-6 py-5">
          <div className="rounded-lg border border-amber-200 bg-amber-50 p-3.5 text-xs text-amber-950 leading-relaxed">
            <div className="flex items-start gap-2">
              <AlertTriangle className="h-4 w-4 shrink-0 text-amber-700 mt-0.5" aria-hidden="true" />
              <div>
                <strong>Salvaguarda Operacional:</strong> O registro de autorização TJE habilita o protocolo estruturado de emergência no chatbot da IAI Magnos para triagem SBAR e articulação com as redes de saúde e segurança. Em risco imediato à vida ou ocorrência em curso, acione diretamente <strong>SAMU 192</strong>, <strong>Bombeiros 193</strong> ou <strong>Polícia Militar 190</strong>.
              </div>
            </div>
          </div>

          {authorizations.length > 0 && (
            <section className="space-y-2.5">
              <h3 className="text-xs font-semibold text-slate-700">
                Autorizações TJE registradas ({authorizations.length})
              </h3>
              <div className="space-y-2">
                {authorizations.map((item) => {
                  const active = isTjeAuthorizationActive(item);
                  const expired = isTjeExpired(item.validUntil);
                  const isSelected = selectedAuthId === item.id;

                  return (
                    <div
                      key={item.id}
                      className={`rounded-lg border p-3.5 text-xs transition-colors ${
                        active && isSelected
                          ? 'border-blue-300 bg-blue-50/40'
                          : 'border-slate-200 bg-slate-50/60'
                      }`}
                    >
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <div className="min-w-0 space-y-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-semibold text-slate-900">
                              {item.tribunalCode} · {item.processOrActNumber}
                            </span>
                            <span aria-hidden="true" className="text-slate-300">
                              ·
                            </span>
                            <span
                              className={`inline-flex items-center gap-1 font-semibold ${
                                active
                                  ? 'text-emerald-700'
                                  : expired
                                  ? 'text-amber-700'
                                  : 'text-red-700'
                              }`}
                            >
                              {active ? (
                                <>
                                  <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                                  <span>Autorizado ativo</span>
                                </>
                              ) : expired ? (
                                <>
                                  <AlertTriangle className="h-3.5 w-3.5" aria-hidden="true" />
                                  <span>Prazo vencido</span>
                                </>
                              ) : (
                                <>
                                  <XCircle className="h-3.5 w-3.5" aria-hidden="true" />
                                  <span>Revogado</span>
                                </>
                              )}
                            </span>
                          </div>
                          <div className="text-slate-600">
                            {item.issuingAuthority} · Escopo: {SCOPE_LABELS[item.scope]}
                          </div>
                          <div className="text-slate-500 tabular-nums">
                            Vigência: {item.validFrom} até {item.validUntil}
                          </div>
                          {item.notes && (
                            <p className="text-slate-600 leading-relaxed">{item.notes}</p>
                          )}
                        </div>

                        <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                          {active && (
                            <button
                              type="button"
                              onClick={() => {
                                onSelectAuth(item.id);
                                onActivateEmergencyChat(item.id);
                                onClose();
                              }}
                              className="inline-flex min-h-[34px] items-center gap-1.5 rounded-lg bg-red-600 px-3 py-1 text-xs font-semibold text-white hover:bg-red-700"
                            >
                              <ShieldAlert className="h-3.5 w-3.5" aria-hidden="true" />
                              <span>{isSelected ? 'Usar no Chatbot' : 'Ativar no Chatbot'}</span>
                            </button>
                          )}
                          {item.status === 'autorizado' && (
                            <button
                              type="button"
                              onClick={() => onRevokeAuth(item.id)}
                              className="inline-flex min-h-[34px] items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-100"
                            >
                              Revogar
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => onDeleteAuth(item.id)}
                            aria-label={`Excluir autorização ${item.processOrActNumber}`}
                            className="flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-500 hover:bg-red-50 hover:text-red-700"
                          >
                            <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                          </button>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>
          )}

          <form onSubmit={handleSubmit} className="space-y-4 border-t border-slate-200 pt-5">
            <div className="flex items-center gap-2 text-sm font-semibold text-slate-900">
              <FileCheck2 className="h-4 w-4 text-blue-700" aria-hidden="true" />
              <span>Registrar Nova Autorização do TJE</span>
            </div>

            {errorMsg && (
              <div className="rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-medium text-red-800">
                {errorMsg}
              </div>
            )}

            <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
              <div>
                <label htmlFor="tje-tribunal" className="block text-xs font-medium text-slate-700 mb-1">
                  Tribunal de Justiça Estadual *
                </label>
                <select
                  id="tje-tribunal"
                  value={tribunalCode}
                  onChange={(e) => setTribunalCode(e.target.value)}
                  className="w-full min-h-[40px] rounded-lg border border-slate-200 bg-slate-50 px-3 text-sm text-slate-900 focus:border-blue-600 focus:bg-white focus:outline-none"
                >
                  {TRIBUNAL_OPTIONS.map((t) => (
                    <option key={t} value={t}>
                      {t}
                    </option>
                  ))}
                </select>
              </div>

              {tribunalCode === 'TJE-Outro' ? (
                <div>
                  <label htmlFor="tje-custom" className="block text-xs font-medium text-slate-700 mb-1">
                    Sigla do TJE *
                  </label>
                  <input
                    id="tje-custom"
                    type="text"
                    required
                    maxLength={30}
                    value={customTribunal}
                    onChange={(e) => setCustomTribunal(e.target.value)}
                    placeholder="Ex: TJAM, TJPA, TJRN"
                    className="w-full min-h-[40px] rounded-lg border border-slate-200 bg-slate-50 px-3 text-sm text-slate-900 focus:border-blue-600 focus:bg-white focus:outline-none"
                  />
                </div>
              ) : (
                <div>
                  <label htmlFor="tje-scope" className="block text-xs font-medium text-slate-700 mb-1">
                    Escopo Autorizado *
                  </label>
                  <select
                    id="tje-scope"
                    value={scope}
                    onChange={(e) => setScope(e.target.value as TjeAuthorizationScope)}
                    className="w-full min-h-[40px] rounded-lg border border-slate-200 bg-slate-50 px-3 text-sm text-slate-900 focus:border-blue-600 focus:bg-white focus:outline-none"
                  >
                    <option value="saude_e_seguranca">Saúde e Segurança (Integrado)</option>
                    <option value="saude">Somente Área Médica / Saúde</option>
                    <option value="seguranca">Somente Segurança</option>
                  </select>
                </div>
              )}

              <div>
                <label htmlFor="tje-process" className="block text-xs font-medium text-slate-700 mb-1">
                  Número do Processo, Portaria ou Ato TJE *
                </label>
                <input
                  id="tje-process"
                  type="text"
                  required
                  maxLength={80}
                  value={processOrActNumber}
                  onChange={(e) => setProcessOrActNumber(e.target.value)}
                  placeholder="Ex: Portaria nº 042/2026 ou 0000000-00.2026.8.09.0051"
                  className="w-full min-h-[40px] rounded-lg border border-slate-200 bg-slate-50 px-3 text-sm text-slate-900 tabular-nums focus:border-blue-600 focus:bg-white focus:outline-none"
                />
              </div>

              <div>
                <label htmlFor="tje-authority" className="block text-xs font-medium text-slate-700 mb-1">
                  Vara, Comarca ou Autoridade Emissora *
                </label>
                <input
                  id="tje-authority"
                  type="text"
                  required
                  maxLength={140}
                  value={issuingAuthority}
                  onChange={(e) => setIssuingAuthority(e.target.value)}
                  placeholder="Ex: 1ª Vara da Fazenda / Plantão Judicial Estadual"
                  className="w-full min-h-[40px] rounded-lg border border-slate-200 bg-slate-50 px-3 text-sm text-slate-900 focus:border-blue-600 focus:bg-white focus:outline-none"
                />
              </div>

              {tribunalCode === 'TJE-Outro' && (
                <div>
                  <label htmlFor="tje-scope-alt" className="block text-xs font-medium text-slate-700 mb-1">
                    Escopo Autorizado *
                  </label>
                  <select
                    id="tje-scope-alt"
                    value={scope}
                    onChange={(e) => setScope(e.target.value as TjeAuthorizationScope)}
                    className="w-full min-h-[40px] rounded-lg border border-slate-200 bg-slate-50 px-3 text-sm text-slate-900 focus:border-blue-600 focus:bg-white focus:outline-none"
                  >
                    <option value="saude_e_seguranca">Saúde e Segurança (Integrado)</option>
                    <option value="saude">Somente Área Médica / Saúde</option>
                    <option value="seguranca">Somente Segurança</option>
                  </select>
                </div>
              )}

              <div>
                <label htmlFor="tje-valid-from" className="block text-xs font-medium text-slate-700 mb-1">
                  Início da Vigência *
                </label>
                <input
                  id="tje-valid-from"
                  type="date"
                  required
                  value={validFrom}
                  onChange={(e) => setValidFrom(e.target.value)}
                  className="w-full min-h-[40px] rounded-lg border border-slate-200 bg-slate-50 px-3 text-sm text-slate-900 tabular-nums focus:border-blue-600 focus:bg-white focus:outline-none"
                />
              </div>

              <div>
                <label htmlFor="tje-valid-until" className="block text-xs font-medium text-slate-700 mb-1">
                  Validade até *
                </label>
                <input
                  id="tje-valid-until"
                  type="date"
                  required
                  value={validUntil}
                  onChange={(e) => setValidUntil(e.target.value)}
                  className="w-full min-h-[40px] rounded-lg border border-slate-200 bg-slate-50 px-3 text-sm text-slate-900 tabular-nums focus:border-blue-600 focus:bg-white focus:outline-none"
                />
              </div>
            </div>

            <div>
              <label htmlFor="tje-notes" className="block text-xs font-medium text-slate-700 mb-1">
                Parâmetros operacionais ou observações do ato TJE
              </label>
              <textarea
                id="tje-notes"
                rows={2}
                maxLength={500}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Ex: Autorizado uso do canal estruturado de triagem e comunicação integrada com SAMU/PM na comarca."
                className="w-full rounded-lg border border-slate-200 bg-slate-50 p-3 text-sm text-slate-900 focus:border-blue-600 focus:bg-white focus:outline-none"
              />
            </div>

            <label className="flex items-start gap-2.5 rounded-lg border border-slate-200 bg-slate-50 p-3 text-xs text-slate-700 cursor-pointer">
              <input
                type="checkbox"
                checked={confirmedDisclaimer}
                onChange={(e) => setConfirmedDisclaimer(e.target.checked)}
                className="mt-0.5 h-4 w-4 rounded border-slate-300 text-blue-700 focus:ring-blue-600"
              />
              <span>
                Declaro que este ato/processo do Tribunal de Justiça Estadual (TJE) autoriza a operação do chatbot como canal auxiliar de emergência estruturada com as redes de saúde e segurança, sem substituir chamadas diretas a 192, 193 ou 190.
              </span>
            </label>

            <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={onClose}
                className="min-h-[40px] rounded-lg border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={isSaving}
                className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg bg-red-600 px-5 py-2 text-xs font-semibold text-white hover:bg-red-700 disabled:opacity-50"
              >
                <ShieldAlert className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{isSaving ? 'Registrando...' : 'Registrar Autorização TJE e Ativar Emergência'}</span>
              </button>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
}
