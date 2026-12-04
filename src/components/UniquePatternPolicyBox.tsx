import { ArrowRight, CheckCircle2, Fingerprint, KeyRound, ShieldCheck } from 'lucide-react';
import type { AccessLockConfig } from '../services/accessLockService';

interface UniquePatternPolicyBoxProps {
  accountLabel: string;
  lockConfig?: AccessLockConfig | null;
  compact?: boolean;
  insideDefaultSettings?: boolean;
  onOpenDefaultPatternSettings?: () => void;
}

function formatUpdatedAt(iso?: string): string | null {
  if (!iso) return null;
  try {
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return null;
    return d.toLocaleString('pt-BR', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return null;
  }
}

export function UniquePatternPolicyBox({
  accountLabel,
  lockConfig,
  compact = false,
  insideDefaultSettings = false,
  onOpenDefaultPatternSettings,
}: UniquePatternPolicyBoxProps) {
  const hasPattern = Boolean(lockConfig?.enabled && lockConfig.patternHash);
  const hasBiometric =
    lockConfig?.digitalMethod === 'webauthn' && Boolean(lockConfig?.credentialId);
  const formattedUpdate = formatUpdatedAt(lockConfig?.updatedAt);

  return (
    <div
      className={`rounded-lg border ${
        hasPattern
          ? 'border-blue-200 bg-blue-50/60 text-slate-900'
          : 'border-slate-200 bg-slate-50 text-slate-900'
      } ${compact ? 'p-3' : 'p-3.5'} text-xs leading-relaxed`}
      data-policy="unique-pattern-per-account"
    >
      <div className="flex items-start gap-2.5">
        <div className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-md border border-blue-200 bg-white text-blue-700">
          {hasPattern ? (
            <CheckCircle2 className="h-3.5 w-3.5 text-emerald-700" aria-hidden="true" />
          ) : (
            <KeyRound className="h-3.5 w-3.5 text-blue-700" aria-hidden="true" />
          )}
        </div>

        <div className="min-w-0 flex-1 space-y-1.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="font-semibold text-slate-900">
              Padrão único por conta · Configurações Padrões
            </span>
            <span className="inline-flex items-center gap-1 text-[11px] font-medium text-blue-800">
              <ShieldCheck className="h-3 w-3" aria-hidden="true" />
              <span>Isolado por CPF · 3×3</span>
            </span>
          </div>

          <p className="text-[11px] text-slate-700">
            Cada conta mantém seu próprio padrão isolado, podendo usar{' '}
            <strong className="font-semibold text-slate-900">
              o mesmo desenho de outra conta desde que não seja o mesmo CPF
            </strong>{' '}
            (1 IA por CPF do Governo Federal). Você pode criar um{' '}
            <strong className="font-semibold text-slate-900">novo padrão</strong> sempre que
            precisar através das{' '}
            <strong className="font-semibold text-slate-900">Configurações Padrões</strong>.
          </p>

          <div className="flex flex-wrap items-center gap-x-2 gap-y-1 rounded-md border border-slate-200/80 bg-white/90 px-2.5 py-1.5 text-[11px] text-slate-700 tabular-nums">
            <span className="font-semibold text-slate-900 truncate max-w-full">
              Conta: {accountLabel}
            </span>
            <span aria-hidden="true">·</span>
            <span className={hasPattern ? 'font-medium text-emerald-800' : 'text-slate-600'}>
              {hasPattern ? 'Padrão ativo (isolado por CPF)' : 'Aguardando definição do padrão'}
            </span>
            {hasBiometric && (
              <>
                <span aria-hidden="true">·</span>
                <span className="inline-flex items-center gap-1 text-blue-700 font-medium">
                  <Fingerprint className="h-3 w-3" aria-hidden="true" />
                  <span>Digital vinculada</span>
                </span>
              </>
            )}
            {formattedUpdate && (
              <>
                <span aria-hidden="true">·</span>
                <span className="text-slate-500">Atualizado em {formattedUpdate}</span>
              </>
            )}
          </div>

          {!insideDefaultSettings && onOpenDefaultPatternSettings && (
            <div className="pt-0.5">
              <button
                type="button"
                onClick={onOpenDefaultPatternSettings}
                className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-blue-700 underline hover:text-blue-800 focus-visible:outline-2 focus-visible:outline-blue-600"
              >
                <span>Fazer novo padrão nas Configurações Padrões</span>
                <ArrowRight className="h-3 w-3" aria-hidden="true" />
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
