import { CheckCircle2, ExternalLink, Landmark, ShieldCheck } from 'lucide-react';
import {
  FEDERAL_CPF_PORTAL_URL,
  getCpfFiscalRegion,
  isValidCpf,
  normalizeCpf,
} from '../utils/cpf';

interface FederalCpfPolicyBoxProps {
  cpfValue?: string;
  cpfMasked?: string;
  aiName?: string;
  compact?: boolean;
  showPortalLink?: boolean;
}

export function FederalCpfPolicyBox({
  cpfValue,
  cpfMasked,
  aiName,
  compact = false,
  showPortalLink = true,
}: FederalCpfPolicyBoxProps) {
  const digits = cpfValue ? normalizeCpf(cpfValue) : '';
  const hasCompleteInput = digits.length === 11;
  const isInputValid = hasCompleteInput && isValidCpf(digits);
  const fiscalRegion = isInputValid ? getCpfFiscalRegion(digits) : null;

  const toneClass = cpfMasked
    ? 'border-emerald-200 bg-emerald-50/70 text-emerald-950'
    : hasCompleteInput && !isInputValid
      ? 'border-amber-200 bg-amber-50/80 text-amber-950'
      : isInputValid
        ? 'border-emerald-200 bg-emerald-50/70 text-emerald-950'
        : 'border-blue-200 bg-blue-50/70 text-slate-900';

  return (
    <div
      className={`rounded-lg border ${compact ? 'p-3' : 'p-3.5'} text-xs leading-relaxed ${toneClass}`}
      data-policy="one-ai-per-federal-cpf"
    >
      <div className="flex items-start gap-2.5">
        <div className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-md border border-current/15 bg-white/80 text-blue-700">
          {cpfMasked || isInputValid ? (
            <CheckCircle2 className="h-3.5 w-3.5 text-emerald-700" aria-hidden="true" />
          ) : (
            <Landmark className="h-3.5 w-3.5 text-blue-700" aria-hidden="true" />
          )}
        </div>

        <div className="min-w-0 flex-1 space-y-1">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="font-semibold text-slate-900">
              Apenas 1 IA por CPF · CPF oficial do Governo Federal
            </span>
            <span className="inline-flex items-center gap-1 text-[11px] font-medium text-slate-600">
              <ShieldCheck className="h-3 w-3 text-blue-700" aria-hidden="true" />
              <span>Receita Federal / Gov.br</span>
            </span>
          </div>

          <p className="text-[11px] text-slate-700">
            O CPF vinculado deve e sempre será o CPF oficial emitido pelo{' '}
            <strong className="font-semibold text-slate-900">Governo Federal</strong>. Cada CPF
            pode manter somente <strong className="font-semibold text-slate-900">uma única IA</strong>{' '}
            ativa no sistema.
          </p>

          {cpfMasked && (
            <div className="rounded-md border border-emerald-200/80 bg-white/80 px-2.5 py-1.5 text-[11px] font-medium text-emerald-900 tabular-nums">
              IA única ativa{aiName ? `: ${aiName}` : ''} · CPF vinculado (Governo Federal):{' '}
              <span className="font-semibold">{cpfMasked}</span>
            </div>
          )}

          {!cpfMasked && cpfValue !== undefined && (
            <div className="text-[11px] font-medium tabular-nums">
              {digits.length === 0 ? (
                <span className="text-slate-600">
                  Informe os 11 dígitos do seu CPF oficial do Governo Federal.
                </span>
              ) : !hasCompleteInput ? (
                <span className="text-slate-600">
                  Digitando CPF do Governo Federal ({digits.length}/11 dígitos).
                </span>
              ) : isInputValid && fiscalRegion ? (
                <span className="text-emerald-800">
                  CPF válido (Receita Federal · {fiscalRegion.code}ª Região Fiscal: {fiscalRegion.states}) — liberado para 1 única IA.
                </span>
              ) : (
                <span className="text-amber-900">
                  Dígitos verificadores inválidos. Utilize exclusivamente seu CPF oficial do Governo Federal.
                </span>
              )}
            </div>
          )}

          {showPortalLink && (
            <div className="pt-0.5">
              <a
                href={FEDERAL_CPF_PORTAL_URL}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 text-[11px] font-semibold text-blue-700 underline hover:text-blue-800"
              >
                <span>Consultar CPF na Receita Federal (Governo Federal)</span>
                <ExternalLink className="h-3 w-3" aria-hidden="true" />
              </a>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
