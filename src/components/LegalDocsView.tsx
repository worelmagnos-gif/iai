import {
  Check,
  Copy,
  ExternalLink,
  FileText,
  Globe,
  Scale,
  ShieldCheck,
} from 'lucide-react';
import { useState } from 'react';
import {
  LEGAL_META,
  PRIVACY_POLICY_SECTIONS,
  TERMS_OF_USE_SECTIONS,
  getGoogleComplianceChecklist,
} from '../data/legalDocsContent';

export type LegalDocTab = 'privacidade' | 'termos' | 'google';

interface LegalDocsViewProps {
  initialTab?: LegalDocTab;
  onClose?: () => void;
  compact?: boolean;
}

export function LegalDocsView({
  initialTab = 'privacidade',
  onClose,
  compact = false,
}: LegalDocsViewProps) {
  const [activeTab, setActiveTab] = useState<LegalDocTab>(initialTab);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const origin =
    typeof window !== 'undefined' && window.location.origin
      ? window.location.origin
      : LEGAL_META.sharedDomain;

  const googleChecklist = getGoogleComplianceChecklist(origin);

  const handleCopy = async (id: string, value: string) => {
    try {
      await navigator.clipboard.writeText(value);
      setCopiedId(id);
      setTimeout(() => setCopiedId(null), 1800);
    } catch {
      // Ignore clipboard failure
    }
  };

  const currentSections =
    activeTab === 'privacidade' ? PRIVACY_POLICY_SECTIONS : TERMS_OF_USE_SECTIONS;

  const publicUrl =
    activeTab === 'privacidade'
      ? `${origin}/privacidade`
      : activeTab === 'termos'
        ? `${origin}/termos`
        : `${origin}/google-docs`;

  return (
    <div className={compact ? 'space-y-4' : 'h-full overflow-y-auto bg-slate-50 px-4 py-6 sm:px-8 sm:py-8'}>
      <div className={compact ? 'space-y-4' : 'mx-auto max-w-4xl space-y-6'}>
        <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-200 pb-4">
          <div>
            <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-blue-800">
              <Scale className="h-4 w-4" aria-hidden="true" />
              <span>Conformidade Google · LGPD · Uso do Aplicativo</span>
            </div>
            <h1 className="mt-1 text-xl sm:text-2xl font-semibold tracking-tight text-slate-900">
              Termos de Uso, Política de Privacidade e Documentação Google
            </h1>
            <p className="mt-1 text-xs text-slate-500">
              Vigência: {LEGAL_META.effectiveDate} · Controlador e Contato: {LEGAL_META.contactEmail}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <a
              href={publicUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-blue-200 bg-blue-50 px-3 py-1.5 text-xs font-semibold text-blue-800 hover:bg-blue-100 whitespace-nowrap"
            >
              <Globe className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Abrir Página Pública HTML</span>
              <ExternalLink className="h-3 w-3" aria-hidden="true" />
            </a>
            {onClose && (
              <button
                type="button"
                onClick={onClose}
                className="min-h-[38px] rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                Fechar
              </button>
            )}
          </div>
        </div>

        <div className="inline-flex flex-wrap rounded-xl bg-slate-100 p-1 gap-1">
          <button
            type="button"
            onClick={() => setActiveTab('privacidade')}
            className={`inline-flex min-h-[38px] items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
              activeTab === 'privacidade'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <ShieldCheck className="h-3.5 w-3.5 text-blue-700" aria-hidden="true" />
            <span>Política de Privacidade</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('termos')}
            className={`inline-flex min-h-[38px] items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
              activeTab === 'termos'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <FileText className="h-3.5 w-3.5 text-blue-700" aria-hidden="true" />
            <span>Termos de Uso</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('google')}
            className={`inline-flex min-h-[38px] items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
              activeTab === 'google'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Globe className="h-3.5 w-3.5 text-blue-700" aria-hidden="true" />
            <span>Documentação Google (OAuth / Maps / Play)</span>
          </button>
        </div>

        {activeTab !== 'google' ? (
          <div className="space-y-4">
            {currentSections.map((sec) => (
              <section
                key={sec.id}
                className="rounded-xl border border-slate-200 bg-white p-5 space-y-2.5"
              >
                <h2 className="text-sm sm:text-base font-semibold text-slate-900">
                  {sec.title}
                </h2>
                {sec.paragraphs.map((p, idx) => (
                  <p key={idx} className="text-xs sm:text-sm text-slate-700 leading-relaxed">
                    {p}
                  </p>
                ))}
                {sec.bullets && sec.bullets.length > 0 && (
                  <ul className="list-disc pl-5 space-y-1.5 text-xs sm:text-sm text-slate-700 leading-relaxed pt-1">
                    {sec.bullets.map((b, bIdx) => (
                      <li key={bIdx}>{b}</li>
                    ))}
                  </ul>
                )}
              </section>
            ))}
          </div>
        ) : (
          <div className="space-y-4">
            <section className="rounded-xl border border-slate-200 bg-white p-5 space-y-3">
              <h2 className="text-sm sm:text-base font-semibold text-slate-900">
                URLs Públicas e Parâmetros para Console Google Cloud, Firebase e Play Console
              </h2>
              <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
                As rotas <code className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-xs">/privacidade</code>,{' '}
                <code className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-xs">/termos</code> e{' '}
                <code className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-xs">/google-docs</code> são servidas diretamente pelo servidor em HTML público (sem exigir senha ou bloqueio), atendendo aos requisitos de verificação do Google OAuth e Google Play.
              </p>

              <div className="space-y-2.5 pt-1">
                {googleChecklist.map((item, idx) => {
                  const itemId = `google-doc-${idx}`;
                  return (
                    <div
                      key={itemId}
                      className="rounded-lg border border-slate-200 bg-slate-50/70 p-3.5 space-y-1.5"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="text-xs font-semibold text-slate-900">
                          {item.surface} · <span className="text-blue-800">{item.fieldLabel}</span>
                        </div>
                        <button
                          type="button"
                          onClick={() => void handleCopy(itemId, item.recommendedValue)}
                          className="inline-flex min-h-[30px] items-center gap-1 rounded-md border border-slate-200 bg-white px-2.5 text-[11px] font-medium text-slate-700 hover:bg-slate-100 whitespace-nowrap"
                        >
                          {copiedId === itemId ? (
                            <>
                              <Check className="h-3 w-3 text-emerald-700" aria-hidden="true" />
                              <span className="text-emerald-700">Copiado</span>
                            </>
                          ) : (
                            <>
                              <Copy className="h-3 w-3" aria-hidden="true" />
                              <span>Copiar valor</span>
                            </>
                          )}
                        </button>
                      </div>
                      <code className="block break-all rounded border border-slate-200 bg-white px-2.5 py-1.5 font-mono text-xs text-slate-900">
                        {item.recommendedValue}
                      </code>
                      <p className="text-[11px] text-slate-600">{item.notes}</p>
                    </div>
                  );
                })}
              </div>
            </section>
          </div>
        )}
      </div>
    </div>
  );
}
