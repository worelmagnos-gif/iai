import { Crosshair, Fingerprint, KeyRound, Lock, Mail, MapPin, Play, RotateCcw } from 'lucide-react';
import type { AccessLockConfig } from '../services/accessLockService';
import { DEFAULT_PERSONA_CONFIG } from '../types';
import type {
  PersonaConfig,
  UserCoordinates,
  UserPrivateDetails,
  UserProfile,
} from '../types';
import { FederalCpfPolicyBox } from './FederalCpfPolicyBox';
import { UniquePatternPolicyBox } from './UniquePatternPolicyBox';

interface PersonaEditorProps {
  persona: PersonaConfig;
  userProfile?: UserProfile | null;
  privateDetails?: UserPrivateDetails | null;
  lockConfig?: AccessLockConfig | null;
  activeSurface?: 'site' | 'mobile';
  userLocation?: UserCoordinates | null;
  isLocating?: boolean;
  regionLocatorEnabled?: boolean;
  detectedRegionLabel?: string | null;
  onLocateMyRegion?: () => void;
  onToggleRegionLocator?: () => void;
  onUpdatePersona: (updater: (prev: PersonaConfig) => PersonaConfig) => void;
  onTestPromptInChat: (prompt: string) => void;
  onReconfigureLock: () => void;
  onOpenPatternSettings: () => void;
  onLockApp: () => void;
  onOpenEmailRecovery: () => void;
  onOpenIaSwitcher: () => void;
}

export function PersonaEditor({
  persona,
  userProfile,
  privateDetails,
  lockConfig,
  activeSurface = 'site',
  userLocation = null,
  isLocating = false,
  regionLocatorEnabled = true,
  detectedRegionLabel = null,
  onLocateMyRegion,
  onToggleRegionLocator,
  onUpdatePersona,
  onTestPromptInChat,
  onReconfigureLock,
  onOpenPatternSettings,
  onLockApp,
  onOpenEmailRecovery,
  onOpenIaSwitcher,
}: PersonaEditorProps) {
  const isSiteSurface = activeSurface === 'site';

  return (
    <div className="h-full overflow-y-auto bg-slate-50 px-4 py-6 sm:px-8 sm:py-8">
      <div className="mx-auto max-w-5xl">
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-200 pb-5">
          <div>
            <h1 className="text-xl sm:text-2xl font-semibold tracking-tight text-slate-900">
              Roteiro e Persona da IAI Magnos
            </h1>
            <p className="mt-1 text-sm text-slate-500">
              Ajuste o reconhecimento do usuário, a região de busca, serviços úteis e auxílio empresarial.
            </p>
          </div>
          <button
            type="button"
            onClick={() => onUpdatePersona(() => DEFAULT_PERSONA_CONFIG)}
            className="inline-flex min-h-[40px] items-center gap-2 rounded-lg border border-slate-200 bg-white px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-100 whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-blue-600"
          >
            <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Restaurar Padrão</span>
          </button>
        </div>

        <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-12 items-start">
          <div className="space-y-5 lg:col-span-7">
            <section className="rounded-xl border border-slate-200 bg-white p-5">
              <div className="flex items-center justify-between gap-4">
                <label htmlFor="active-user-input" className="text-sm font-semibold text-slate-900">
                  Usuário Ativo
                </label>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() =>
                      onUpdatePersona((prev) => ({ ...prev, userName: 'Magnos' }))
                    }
                    className={`min-h-[32px] rounded-md px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                      persona.userName === 'Magnos'
                        ? 'bg-slate-900 text-white'
                        : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                    }`}
                  >
                    Magnos
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      onUpdatePersona((prev) => ({ ...prev, userName: 'Visitante' }))
                    }
                    className={`min-h-[32px] rounded-md px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                      persona.userName === 'Visitante'
                        ? 'bg-slate-900 text-white'
                        : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                    }`}
                  >
                    Visitante
                  </button>
                </div>
              </div>
              <input
                id="active-user-input"
                type="text"
                value={persona.userName}
                onChange={(e) =>
                  onUpdatePersona((prev) => ({ ...prev, userName: e.target.value }))
                }
                placeholder="Ex: Magnos"
                className="mt-3 w-full min-h-[42px] rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:bg-white focus:outline-none"
              />
            </section>

            <section className="rounded-xl border border-slate-200 bg-white p-5 space-y-4">
              <div className="flex items-center justify-between gap-4">
                <div>
                  <h2 className="text-sm font-semibold text-slate-900">
                    Busca de Serviços Locais e Telefones Úteis
                  </h2>
                  <p className="text-xs text-slate-500">
                    Habilita socorro, abastecimento/conveniência, hospitais, escolas, farmácias, descanso e hotéis.
                  </p>
                </div>
                <label className="inline-flex cursor-pointer items-center gap-2 shrink-0">
                  <input
                    type="checkbox"
                    checked={persona.localServicesEnabled}
                    onChange={(e) =>
                      onUpdatePersona((prev) => ({
                        ...prev,
                        localServicesEnabled: e.target.checked,
                      }))
                    }
                    className="h-4 w-4 rounded border-slate-300 text-blue-700 focus:ring-blue-600"
                  />
                  <span className="text-xs font-medium text-slate-700">Ativa</span>
                </label>
              </div>

              <div className="flex items-center justify-between gap-4 border-t border-slate-100 pt-4">
                <div>
                  <h2 className="text-sm font-semibold text-slate-900">
                    Auxílio Empresarial e Conexão de Entidades
                  </h2>
                  <p className="text-xs text-slate-500">
                    Conecta empresários e pessoas diretamente ao contato de entidades que oferecem ou precisam do serviço/produto.
                  </p>
                </div>
                <label className="inline-flex cursor-pointer items-center gap-2 shrink-0">
                  <input
                    type="checkbox"
                    checked={persona.businessMatchingEnabled}
                    onChange={(e) =>
                      onUpdatePersona((prev) => ({
                        ...prev,
                        businessMatchingEnabled: e.target.checked,
                      }))
                    }
                    className="h-4 w-4 rounded border-slate-300 text-blue-700 focus:ring-blue-600"
                  />
                  <span className="text-xs font-medium text-slate-700">Ativa</span>
                </label>
              </div>

              <div className="border-t border-slate-100 pt-4 space-y-3">
                <div className="flex items-center justify-between gap-4">
                  <div>
                    <h2 className="text-sm font-semibold text-slate-900">
                      Base Analítica de Dados & Raciocínio Gemini (Baixo a Médio)
                    </h2>
                    <p className="text-xs text-slate-500">
                      Alimenta o modelo <span className="font-mono text-slate-700">gemini-4-hydrogen</span> com métricas agregadas da rede e limita o raciocínio entre Baixo (LOW) e Médio (MEDIUM).
                    </p>
                  </div>
                  <label className="inline-flex cursor-pointer items-center gap-2 shrink-0">
                    <input
                      type="checkbox"
                      checked={persona.analyticalBaseEnabled !== false}
                      onChange={(e) =>
                        onUpdatePersona((prev) => ({
                          ...prev,
                          analyticalBaseEnabled: e.target.checked,
                        }))
                      }
                      className="h-4 w-4 rounded border-slate-300 text-blue-700 focus:ring-blue-600"
                    />
                    <span className="text-xs font-medium text-slate-700">Ativa</span>
                  </label>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      onUpdatePersona((prev) => ({ ...prev, thinkingLevel: 'low' }))
                    }
                    className={`min-h-[34px] rounded-lg border px-3 text-xs font-semibold transition-colors whitespace-nowrap ${
                      persona.thinkingLevel === 'low'
                        ? 'border-blue-700 bg-blue-700 text-white'
                        : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100'
                    }`}
                  >
                    Raciocínio Baixo (LOW)
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      onUpdatePersona((prev) => ({ ...prev, thinkingLevel: 'medium' }))
                    }
                    className={`min-h-[34px] rounded-lg border px-3 text-xs font-semibold transition-colors whitespace-nowrap ${
                      persona.thinkingLevel !== 'low'
                        ? 'border-blue-700 bg-blue-700 text-white'
                        : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100'
                    }`}
                  >
                    Raciocínio Médio (MEDIUM)
                  </button>
                </div>
              </div>

              <div className="border-t border-slate-100 pt-4 space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <label
                    htmlFor="reference-region-input"
                    className="block text-xs font-medium text-slate-700"
                  >
                    Cidade ou Região de Referência (Localizador Minha Região)
                  </label>
                  {onToggleRegionLocator && (
                    <label className="inline-flex cursor-pointer items-center gap-2 shrink-0">
                      <input
                        type="checkbox"
                        checked={regionLocatorEnabled}
                        onChange={onToggleRegionLocator}
                        className="h-4 w-4 rounded border-slate-300 text-blue-700 focus:ring-blue-600"
                      />
                      <span className="text-xs font-medium text-slate-700">
                        Detecção automática via GPS
                      </span>
                    </label>
                  )}
                </div>

                <div className="flex flex-col sm:flex-row gap-2">
                  <input
                    id="reference-region-input"
                    type="text"
                    value={persona.referenceRegion}
                    onChange={(e) =>
                      onUpdatePersona((prev) => ({
                        ...prev,
                        referenceRegion: e.target.value,
                      }))
                    }
                    placeholder="Ex: Setor Bueno, Goiânia - GO"
                    className="flex-1 min-h-[42px] rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:bg-white focus:outline-none"
                  />
                  {onLocateMyRegion && (
                    <button
                      type="button"
                      onClick={onLocateMyRegion}
                      disabled={isLocating}
                      className="inline-flex min-h-[42px] items-center justify-center gap-1.5 rounded-lg border border-blue-200 bg-blue-50 px-3.5 py-2 text-xs font-semibold text-blue-800 hover:bg-blue-100 disabled:opacity-50 whitespace-nowrap shrink-0"
                    >
                      <Crosshair className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>
                        {isLocating ? 'Localizando...' : 'Localizar Minha Região'}
                      </span>
                    </button>
                  )}
                </div>

                {(detectedRegionLabel || userLocation) && (
                  <div className="flex flex-wrap items-center gap-x-4 gap-y-1 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-600">
                    {detectedRegionLabel && (
                      <span className="inline-flex items-center gap-1.5 font-medium text-slate-800">
                        <MapPin className="h-3.5 w-3.5 text-blue-700" aria-hidden="true" />
                        <span>Região atual: {detectedRegionLabel}</span>
                      </span>
                    )}
                    {userLocation && (
                      <span className="tabular-nums text-slate-500">
                        GPS: {userLocation.latitude.toFixed(4)}, {userLocation.longitude.toFixed(4)}
                      </span>
                    )}
                  </div>
                )}
              </div>
            </section>

            <section className="rounded-xl border border-slate-200 bg-white p-5">
              <div className="flex items-center justify-between gap-4">
                <div>
                  <h2 className="text-sm font-semibold text-slate-900">
                    Saudação de Identidade
                  </h2>
                  <p className="text-xs text-slate-500">
                    Resposta automática ao iniciar diálogo ou confirmar quem é a IA.
                  </p>
                </div>
                <label className="inline-flex cursor-pointer items-center gap-2 shrink-0">
                  <input
                    type="checkbox"
                    checked={persona.greetingEnabled}
                    onChange={(e) =>
                      onUpdatePersona((prev) => ({
                        ...prev,
                        greetingEnabled: e.target.checked,
                      }))
                    }
                    className="h-4 w-4 rounded border-slate-300 text-blue-700 focus:ring-blue-600"
                  />
                  <span className="text-xs font-medium text-slate-700">Ativa</span>
                </label>
              </div>
              <textarea
                rows={2}
                value={persona.greetingPhrase}
                disabled={!persona.greetingEnabled}
                onChange={(e) =>
                  onUpdatePersona((prev) => ({ ...prev, greetingPhrase: e.target.value }))
                }
                className="mt-3 w-full rounded-lg border border-slate-200 bg-slate-50 p-3 text-sm text-slate-900 focus:border-blue-600 focus:bg-white focus:outline-none disabled:opacity-50"
              />
            </section>

            <section className="rounded-xl border border-slate-200 bg-white p-5">
              <div className="flex items-center justify-between gap-4">
                <div>
                  <h2 className="text-sm font-semibold text-slate-900">
                    Regra de Esclarecimento Educado
                  </h2>
                  <p className="text-xs text-slate-500">
                    Quando o pedido for vago, questiona a finalidade antes de aprofundar.
                  </p>
                </div>
                <label className="inline-flex cursor-pointer items-center gap-2 shrink-0">
                  <input
                    type="checkbox"
                    checked={persona.clarificationEnabled}
                    onChange={(e) =>
                      onUpdatePersona((prev) => ({
                        ...prev,
                        clarificationEnabled: e.target.checked,
                      }))
                    }
                    className="h-4 w-4 rounded border-slate-300 text-blue-700 focus:ring-blue-600"
                  />
                  <span className="text-xs font-medium text-slate-700">Ativa</span>
                </label>
              </div>
              <textarea
                rows={2}
                value={persona.clarificationPhrase}
                disabled={!persona.clarificationEnabled}
                onChange={(e) =>
                  onUpdatePersona((prev) => ({
                    ...prev,
                    clarificationPhrase: e.target.value,
                  }))
                }
                className="mt-3 w-full rounded-lg border border-slate-200 bg-slate-50 p-3 text-sm text-slate-900 focus:border-blue-600 focus:bg-white focus:outline-none disabled:opacity-50"
              />
            </section>

            <section className="rounded-xl border border-slate-200 bg-white p-5">
              <label htmlFor="base-instruction" className="text-sm font-semibold text-slate-900">
                Diretrizes Gerais do Sistema
              </label>
              <textarea
                id="base-instruction"
                rows={3}
                value={persona.additionalInstruction}
                onChange={(e) =>
                  onUpdatePersona((prev) => ({
                    ...prev,
                    additionalInstruction: e.target.value,
                  }))
                }
                className="mt-3 w-full rounded-lg border border-slate-200 bg-slate-50 p-3 text-sm text-slate-900 focus:border-blue-600 focus:bg-white focus:outline-none"
              />
            </section>
          </div>

          <div className="space-y-5 lg:col-span-5">
            <section className="rounded-xl border border-slate-200 bg-white p-5">
              <h2 className="text-sm font-semibold text-slate-900">
                Cenários de Teste Rápido
              </h2>
              <p className="mt-1 text-xs text-slate-500">
                Dispare uma consulta diretamente na conversa para validar o comportamento.
              </p>
              <div className="mt-4 space-y-2.5">
                {[
                  {
                    label: 'Telefones úteis de emergência',
                    prompt:
                      'Quais são os principais telefones de emergência e contatos úteis de socorro no Brasil?',
                  },
                  {
                    label: 'Busca empresarial B2B',
                    prompt: persona.referenceRegion.trim()
                      ? `Sou empresário buscando fornecedores de embalagens e transporte em ${persona.referenceRegion.trim()} com contato.`
                      : 'Sou empresário buscando fornecedores de embalagens industriais em São Paulo, SP com contato.',
                  },
                  {
                    label: 'Hospitais, farmácias e abastecimento',
                    prompt: persona.referenceRegion.trim()
                      ? `Busque hospitais, farmácias e postos de abastecimento com conveniência em ${persona.referenceRegion.trim()}.`
                      : 'Busque hospitais, farmácias e postos com conveniência no centro de São Paulo, SP.',
                  },
                  {
                    label: 'Testar saudação direta',
                    prompt: 'Você é a IAI Magnos?',
                  },
                ].map((scenario) => (
                  <button
                    key={scenario.label}
                    type="button"
                    onClick={() => onTestPromptInChat(scenario.prompt)}
                    className="flex w-full min-h-[44px] items-center justify-between gap-3 rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-left transition-colors hover:border-blue-300 hover:bg-blue-50/40 focus-visible:outline-2 focus-visible:outline-blue-600"
                  >
                    <div className="min-w-0">
                      <div className="text-xs font-semibold text-slate-900">{scenario.label}</div>
                      <div className="truncate text-xs text-slate-500">{scenario.prompt}</div>
                    </div>
                    <Play className="h-3.5 w-3.5 shrink-0 text-blue-700" aria-hidden="true" />
                  </button>
                ))}
              </div>
            </section>

            <section className="rounded-xl border border-slate-200 bg-white p-5">
              <h2 className="text-sm font-semibold text-slate-900">
                {isSiteSurface
                  ? 'Credenciais desta IA, Senha e CPF'
                  : 'Credenciais desta IA, Padrão e CPF'}
              </h2>
              <p className="mt-1 text-xs leading-relaxed text-slate-500">
                {isSiteSurface
                  ? 'Apenas 1 IA por CPF oficial do Governo Federal, com senha obrigatória na Versão Site (sem necessidade de padrão 3×3).'
                  : 'Apenas 1 IA por CPF oficial do Governo Federal, protegida por senha e padrão 3×3 (com digital quando disponível).'}
              </p>

              <div className="mt-3">
                <FederalCpfPolicyBox
                  cpfMasked={userProfile?.cpfMasked}
                  aiName={userProfile?.aiName || userProfile?.fullName}
                  compact
                />
              </div>

              {!isSiteSurface && (
                <div className="mt-3">
                  <UniquePatternPolicyBox
                    accountLabel={
                      userProfile
                        ? `${userProfile.aiName || userProfile.fullName} · ${userProfile.cpfMasked}`
                        : 'Sessão local'
                    }
                    lockConfig={lockConfig}
                    compact
                    onOpenDefaultPatternSettings={onOpenPatternSettings}
                  />
                </div>
              )}

              {userProfile ? (
                <div className="mt-3 rounded-lg border border-slate-200 bg-slate-50 p-3 text-xs text-slate-700 space-y-1 tabular-nums">
                  <div className="font-semibold text-slate-900">
                    {userProfile.aiName || userProfile.fullName}
                  </div>
                  <div>CPF (Governo Federal): {userProfile.cpfMasked}</div>
                  <div className="flex items-center gap-1.5 text-slate-600">
                    <Mail className="h-3.5 w-3.5 shrink-0 text-slate-400" aria-hidden="true" />
                    <span className="truncate">
                      {privateDetails?.connectedEmail || 'Sem e-mail conectado'}
                    </span>
                  </div>
                </div>
              ) : (
                <div className="mt-3 rounded-lg border border-slate-200 bg-slate-50 p-3 text-xs text-slate-600">
                  Sessão local ativa. Cadastre ou acesse sua IA única com seu CPF oficial do Governo Federal.
                </div>
              )}

              <div className="mt-4 flex flex-col gap-2.5">
                <button
                  type="button"
                  onClick={onOpenPatternSettings}
                  className="flex w-full min-h-[40px] items-center justify-center gap-2 rounded-lg border border-blue-200 bg-blue-50 px-3 py-2 text-xs font-semibold text-blue-800 transition-colors hover:bg-blue-100 focus-visible:outline-2 focus-visible:outline-blue-600"
                >
                  <KeyRound className="h-4 w-4" aria-hidden="true" />
                  <span>
                    {isSiteSurface
                      ? 'Gerenciar senha do Site (Configurações)'
                      : 'Fazer novo padrão (Configurações Padrões)'}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={onOpenEmailRecovery}
                  className="flex w-full min-h-[40px] items-center justify-center gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-800 transition-colors hover:bg-slate-50 focus-visible:outline-2 focus-visible:outline-blue-600"
                >
                  <Mail className="h-4 w-4 text-blue-700" aria-hidden="true" />
                  <span>
                    {isSiteSurface
                      ? 'Mudar senha via Gmail, Telefone ou GitHub'
                      : 'Mudar senha e padrão via e-mail'}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={onOpenIaSwitcher}
                  className="flex w-full min-h-[40px] items-center justify-center gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-800 transition-colors hover:bg-slate-50 focus-visible:outline-2 focus-visible:outline-blue-600"
                >
                  <span>Entrar ou cadastrar com CPF (Governo Federal)</span>
                </button>
                <button
                  type="button"
                  onClick={onReconfigureLock}
                  className="flex w-full min-h-[40px] items-center justify-center gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-800 transition-colors hover:bg-slate-100 focus-visible:outline-2 focus-visible:outline-blue-600"
                >
                  {isSiteSurface ? (
                    <>
                      <KeyRound className="h-4 w-4 text-blue-700" aria-hidden="true" />
                      <span>Definir senha de bloqueio do Site</span>
                    </>
                  ) : (
                    <>
                      <Fingerprint className="h-4 w-4 text-blue-700" aria-hidden="true" />
                      <span>Redefinir padrão e digital no bloqueio</span>
                    </>
                  )}
                </button>
                <button
                  type="button"
                  onClick={onLockApp}
                  className="flex w-full min-h-[40px] items-center justify-center gap-2 rounded-lg bg-slate-900 px-3 py-2 text-xs font-semibold text-white transition-colors hover:bg-slate-800 focus-visible:outline-2 focus-visible:outline-blue-600"
                >
                  <Lock className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Bloquear app agora</span>
                </button>
              </div>
            </section>
          </div>
        </div>
      </div>
    </div>
  );
}
