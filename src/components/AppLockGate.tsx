import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  ExternalLink,
  Eye,
  EyeOff,
  Fingerprint,
  GitBranch,
  KeyRound,
  Lock,
  Mail,
  Monitor,
  RotateCcw,
  ShieldCheck,
  Smartphone,
  UserPlus,
  X,
} from 'lucide-react';
import { useEffect, useState, type FormEvent } from 'react';
import type { SavedIaSummary, UserPrivateDetails, UserProfile } from '../types';
import {
  enrollPlatformBiometric,
  generateSaltHex,
  hashAccessSecret,
  hashPattern,
  isPlatformBiometricsSupported,
  saveAccessLockConfig,
  verifyPatternNodes,
  verifyPlatformBiometric,
  verifySitePassword,
  type AccessLockConfig,
} from '../services/accessLockService';
import {
  loginWithCpfAndPassword,
  loginWithGithub,
  loginWithGoogle,
  mapAuthError,
  type AuthActionError,
} from '../services/userService';
import { formatCpf, isValidCpf, normalizeCpf } from '../utils/cpf';
import type { AuthModalMode } from './AuthModal';
import { FederalCpfPolicyBox } from './FederalCpfPolicyBox';
import { LegalDocsView, type LegalDocTab } from './LegalDocsView';
import { PatternLockPad } from './PatternLockPad';
import { PWAInstallButton } from './PWAInstallButton';
import { UniquePatternPolicyBox } from './UniquePatternPolicyBox';

interface AppLockGateProps {
  existingConfig: AccessLockConfig | null;
  lockScopeKey: string;
  activeIaSummary: SavedIaSummary | null;
  savedIaList: SavedIaSummary[];
  userDisplayName?: string;
  isReconfiguring?: boolean;
  exitNotice?: string | null;
  activeSurface?: 'site' | 'mobile';
  onSwitchSurface?: (surface: 'site' | 'mobile') => void;
  onDismissExitNotice?: () => void;
  onSelectIaScope: (scopeKey: string) => void;
  onOpenAuthModal: (mode: AuthModalMode) => void;
  onCancelReconfigure?: () => void;
  onCpfAuthenticated: (
    profile: UserProfile,
    privateDetails: UserPrivateDetails | null
  ) => void;
  onUnlocked: (config: AccessLockConfig) => void;
}

type GateTab = 'pattern' | 'cpf' | 'site-password';
type SetupStage = 'draw-1' | 'draw-2' | 'enroll-digital';

export function AppLockGate({
  existingConfig,
  lockScopeKey,
  activeIaSummary,
  savedIaList,
  userDisplayName,
  isReconfiguring = false,
  exitNotice = null,
  activeSurface = 'site',
  onSwitchSurface,
  onDismissExitNotice,
  onSelectIaScope,
  onOpenAuthModal,
  onCancelReconfigure,
  onCpfAuthenticated,
  onUnlocked,
}: AppLockGateProps) {
  const isSiteSurface = activeSurface === 'site';
  const hasExistingPattern = Boolean(
    existingConfig?.enabled && existingConfig?.patternHash && existingConfig?.patternSalt
  );
  const hasExistingSitePassword = Boolean(
    existingConfig?.enabled && existingConfig?.passwordHash && existingConfig?.passwordSalt
  );
  const isSetupMode = isReconfiguring || !hasExistingPattern;

  const [activeTab, setActiveTab] = useState<GateTab>(() =>
    isSiteSurface ? (hasExistingSitePassword ? 'site-password' : 'cpf') : 'pattern'
  );
  const [setupStage, setSetupStage] = useState<SetupStage>('draw-1');
  const [firstPattern, setFirstPattern] = useState<number[]>([]);
  const [confirmedPattern, setConfirmedPattern] = useState<number[]>([]);
  const [patternStatus, setPatternStatus] = useState<'idle' | 'error' | 'verified'>('idle');
  const [patternVerified, setPatternVerified] = useState(false);

  const [bioSupported, setBioSupported] = useState<boolean | null>(null);
  const [digitalVerified, setDigitalVerified] = useState(false);
  const [biometricUnavailableInSession, setBiometricUnavailableInSession] = useState(false);
  const [enrolledCredentialId, setEnrolledCredentialId] = useState<string | undefined>(undefined);

  // CPF + Senha tab state
  const [cpfInput, setCpfInput] = useState('');
  const [passwordInput, setPasswordInput] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [cpfAuthError, setCpfAuthError] = useState<AuthActionError | null>(null);

  // Site local password tab state (used on Versão Site)
  const [sitePasswordInput, setSitePasswordInput] = useState('');
  const [siteConfirmPasswordInput, setSiteConfirmPasswordInput] = useState('');
  const [showSitePassword, setShowSitePassword] = useState(false);

  const [isBusy, setIsBusy] = useState(false);
  const [feedbackError, setFeedbackError] = useState<string | null>(null);
  const [legalDocModal, setLegalDocModal] = useState<LegalDocTab | null>(null);

  useEffect(() => {
    let active = true;
    void isPlatformBiometricsSupported().then((supported) => {
      if (active) setBioSupported(supported);
    });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    setSetupStage('draw-1');
    setFirstPattern([]);
    setConfirmedPattern([]);
    setPatternStatus('idle');
    setPatternVerified(false);
    setDigitalVerified(false);
    setEnrolledCredentialId(undefined);
    setSitePasswordInput('');
    setSiteConfirmPasswordInput('');
    setFeedbackError(null);
    setBiometricUnavailableInSession(false);
  }, [lockScopeKey]);

  useEffect(() => {
    setFeedbackError(null);
    setCpfAuthError(null);
    if (isSiteSurface) {
      if (isReconfiguring) {
        setActiveTab('site-password');
      } else {
        setActiveTab((prev) =>
          prev === 'pattern' ? (hasExistingSitePassword ? 'site-password' : 'cpf') : prev
        );
      }
    } else if (activeTab === 'site-password') {
      setActiveTab('pattern');
    }
  }, [isSiteSurface, isReconfiguring, hasExistingSitePassword, activeTab]);

  const buildAndSaveSetupConfig = async (
    nodes: number[],
    method: 'webauthn' | 'pattern_only',
    credentialId?: string
  ): Promise<AccessLockConfig> => {
    const salt = generateSaltHex();
    const patternHash = await hashPattern(nodes, salt);
    const nextConfig: AccessLockConfig = {
      enabled: true,
      patternHash,
      patternSalt: salt,
      passwordHash: existingConfig?.passwordHash,
      passwordSalt: existingConfig?.passwordSalt,
      digitalMethod: method,
      credentialId: credentialId ?? existingConfig?.credentialId,
      updatedAt: new Date().toISOString(),
    };
    saveAccessLockConfig(nextConfig, lockScopeKey);
    return nextConfig;
  };

  const handleSitePasswordSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setFeedbackError(null);

    const isCreatingOrUpdating = isReconfiguring || !hasExistingSitePassword;

    if (isCreatingOrUpdating) {
      if (sitePasswordInput.length < 6) {
        setFeedbackError('A senha de acesso na Versão Site deve ter no mínimo 6 caracteres.');
        return;
      }
      if (sitePasswordInput !== siteConfirmPasswordInput) {
        setFeedbackError('As senhas informadas não conferem.');
        return;
      }

      setIsBusy(true);
      try {
        const salt = generateSaltHex();
        const passwordHash = await hashAccessSecret(sitePasswordInput, salt);
        const nextConfig: AccessLockConfig = {
          enabled: true,
          patternHash: existingConfig?.patternHash ?? '',
          patternSalt: existingConfig?.patternSalt ?? '',
          passwordHash,
          passwordSalt: salt,
          digitalMethod:
            existingConfig?.digitalMethod === 'webauthn' && existingConfig?.credentialId
              ? 'webauthn'
              : 'password_only',
          credentialId: existingConfig?.credentialId,
          updatedAt: new Date().toISOString(),
        };
        saveAccessLockConfig(nextConfig, lockScopeKey);
        onUnlocked(nextConfig);
      } finally {
        setIsBusy(false);
      }
      return;
    }

    if (!sitePasswordInput) {
      setFeedbackError('Digite a senha obrigatória para abrir a Versão Site.');
      return;
    }

    setIsBusy(true);
    try {
      const ok = await verifySitePassword(sitePasswordInput, existingConfig);
      if (!ok) {
        setFeedbackError('Senha incorreta para este acesso. Tente novamente ou entre com CPF e Senha.');
        return;
      }
      if (existingConfig) {
        onUnlocked(existingConfig);
      }
    } finally {
      setIsBusy(false);
    }
  };

  const handlePatternComplete = async (nodes: number[]) => {
    setFeedbackError(null);

    if (isSetupMode) {
      if (nodes.length < 4) {
        setPatternStatus('error');
        setFeedbackError('O padrão deve ligar pelo menos 4 pontos.');
        setTimeout(() => setPatternStatus('idle'), 500);
        return;
      }

      if (setupStage === 'draw-1') {
        setFirstPattern(nodes);
        setPatternStatus('verified');
        setTimeout(() => {
          setPatternStatus('idle');
          setSetupStage('draw-2');
        }, 350);
        return;
      }

      if (setupStage === 'draw-2') {
        const matches =
          nodes.length === firstPattern.length &&
          nodes.every((val, idx) => val === firstPattern[idx]);
        if (!matches) {
          setPatternStatus('error');
          setFeedbackError('Os desenhos não coincidem. Desenhe novamente para confirmar.');
          setTimeout(() => setPatternStatus('idle'), 600);
          return;
        }
        setConfirmedPattern(nodes);
        setPatternStatus('verified');
        setSetupStage('enroll-digital');
      }
      return;
    }

    if (!existingConfig) return;
    if (nodes.length < 4) {
      setPatternStatus('error');
      setFeedbackError('Desenhe o padrão completo desta IA (mínimo 4 pontos).');
      setTimeout(() => setPatternStatus('idle'), 500);
      return;
    }

    const ok = await verifyPatternNodes(nodes, existingConfig);
    if (!ok) {
      setPatternStatus('error');
      setFeedbackError('Padrão incorreto para esta IA. Tente novamente.');
      setTimeout(() => setPatternStatus('idle'), 600);
      return;
    }

    setPatternStatus('verified');
    setPatternVerified(true);
  };

  const handleEnrollWebAuthn = async () => {
    setIsBusy(true);
    setFeedbackError(null);
    const result = await enrollPlatformBiometric(
      activeIaSummary?.aiName || userDisplayName || 'IAI Magnos'
    );
    setIsBusy(false);

    if (result.ok && result.credentialId) {
      setEnrolledCredentialId(result.credentialId);
      setDigitalVerified(true);
      return;
    }

    setBiometricUnavailableInSession(true);
    setFeedbackError(
      result.errorReason ||
        'Não foi possível ativar a digital nesta janela. Clique em "Abrir app" para continuar com o padrão.'
    );
  };

  const handleVerifyWebAuthn = async () => {
    if (!existingConfig?.credentialId) {
      setDigitalVerified(true);
      return;
    }
    setIsBusy(true);
    setFeedbackError(null);
    const result = await verifyPlatformBiometric(existingConfig.credentialId);
    setIsBusy(false);

    if (result.ok) {
      setDigitalVerified(true);
      return;
    }

    setBiometricUnavailableInSession(true);
    setFeedbackError(
      result.errorReason ||
        'A leitura biométrica não está disponível neste momento. Clique em "Abrir app" para prosseguir com o padrão.'
    );
  };

  const handleOpenAppFromPattern = async () => {
    if (isSetupMode) {
      if (confirmedPattern.length < 4) return;
      setIsBusy(true);
      try {
        const cfg = await buildAndSaveSetupConfig(
          confirmedPattern,
          enrolledCredentialId ? 'webauthn' : 'pattern_only',
          enrolledCredentialId
        );
        onUnlocked(cfg);
      } finally {
        setIsBusy(false);
      }
      return;
    }

    if (existingConfig && patternVerified) {
      onUnlocked(existingConfig);
    }
  };

  const handleCpfLoginSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setCpfAuthError(null);

    const cpfDigits = normalizeCpf(cpfInput);
    if (!isValidCpf(cpfDigits)) {
      setCpfAuthError({ message: 'Digite um CPF válido com 11 dígitos.' });
      return;
    }
    if (!passwordInput) {
      setCpfAuthError({ message: 'Digite a senha desta IA para abrir o aplicativo.' });
      return;
    }

    setIsBusy(true);
    try {
      const result = await loginWithCpfAndPassword(cpfDigits, passwordInput);
      if (result.profile) {
        onCpfAuthenticated(result.profile, result.privateDetails);
      } else {
        setCpfAuthError({
          message: 'Cadastro desta IA incompleto. Finalize em "Nova IA (CPF)".',
        });
      }
    } catch (err) {
      setCpfAuthError(mapAuthError(err));
    } finally {
      setIsBusy(false);
    }
  };

  const handleGateGmailLogin = async () => {
    setCpfAuthError(null);
    setIsBusy(true);
    try {
      const result = await loginWithGoogle();
      if (result.profile) {
        onCpfAuthenticated(result.profile, result.privateDetails);
      } else {
        onOpenAuthModal('complete-google');
      }
    } catch (err) {
      setCpfAuthError(mapAuthError(err));
    } finally {
      setIsBusy(false);
    }
  };

  const handleGateGithubLogin = async () => {
    setCpfAuthError(null);
    setIsBusy(true);
    try {
      const result = await loginWithGithub();
      if (result.profile) {
        onCpfAuthenticated(result.profile, result.privateDetails);
      } else {
        onOpenAuthModal('complete-google');
      }
    } catch (err) {
      setCpfAuthError(mapAuthError(err));
    } finally {
      setIsBusy(false);
    }
  };

  const resetSetupPattern = () => {
    setFirstPattern([]);
    setConfirmedPattern([]);
    setPatternStatus('idle');
    setPatternVerified(false);
    setDigitalVerified(false);
    setEnrolledCredentialId(undefined);
    setSetupStage('draw-1');
    setFeedbackError(null);
    setBiometricUnavailableInSession(false);
  };

  const digitalAvailable = bioSupported === true;
  const digitalRequiredOnUnlock =
    !isSetupMode &&
    existingConfig?.digitalMethod === 'webauthn' &&
    Boolean(existingConfig.credentialId) &&
    digitalAvailable &&
    !biometricUnavailableInSession;

  const showPatternConfirmedStep = isSetupMode
    ? setupStage === 'enroll-digital'
    : patternVerified;

  const canOpenAppWithPattern = isSetupMode
    ? setupStage === 'enroll-digital' && confirmedPattern.length >= 4
    : patternVerified && (!digitalRequiredOnUnlock || digitalVerified);

  const activeLabel = activeIaSummary
    ? `${activeIaSummary.aiName} · ${activeIaSummary.cpfMasked}`
    : 'Acesso local';

  const cpfDigits = normalizeCpf(cpfInput);
  const cpfReady = cpfDigits.length === 11;
  const cpfValid = cpfReady && isValidCpf(cpfDigits);

  return (
    <div className="flex min-h-[100dvh] w-full items-center justify-center bg-slate-50 px-3 py-5 text-slate-900 sm:px-4 sm:py-8">
      <div className="w-full max-w-md rounded-xl border border-slate-200 bg-white p-4 shadow-sm sm:p-7">
        <div className="flex items-start justify-between gap-3 border-b border-slate-200 pb-4">
          <div>
            <h1 className="text-lg font-bold tracking-tight text-slate-900">IAI Magnos</h1>
            <p className="mt-0.5 text-xs text-slate-500 tabular-nums">{activeLabel}</p>
          </div>
          <ShieldCheck className="h-5 w-5 shrink-0 text-blue-700" aria-hidden="true" />
        </div>

        {exitNotice && !isReconfiguring && (
          <div
            role="status"
            className="mt-4 flex items-center justify-between gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2.5 text-xs text-emerald-950"
          >
            <div className="flex items-center gap-2 min-w-0">
              <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-700" aria-hidden="true" />
              <span className="font-medium">{exitNotice}</span>
            </div>
            {onDismissExitNotice && (
              <button
                type="button"
                onClick={onDismissExitNotice}
                aria-label="Fechar aviso de saída"
                className="flex h-6 w-6 shrink-0 items-center justify-center rounded text-emerald-700 hover:bg-emerald-100"
              >
                <X className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            )}
          </div>
        )}

        {!isReconfiguring && (
          <div
            className="mt-4 grid grid-cols-2 gap-1 rounded-lg bg-slate-100 p-1"
            role="tablist"
            aria-label="Modo de acesso ao aplicativo"
          >
            {isSiteSurface ? (
              <>
                <button
                  type="button"
                  role="tab"
                  aria-selected={activeTab === 'cpf'}
                  onClick={() => {
                    setActiveTab('cpf');
                    setFeedbackError(null);
                  }}
                  className={`min-h-[38px] rounded-md px-3 text-xs font-semibold transition-colors ${
                    activeTab === 'cpf'
                      ? 'bg-white text-slate-900 shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  CPF e Senha
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={activeTab === 'site-password'}
                  onClick={() => {
                    setActiveTab('site-password');
                    setCpfAuthError(null);
                  }}
                  className={`min-h-[38px] rounded-md px-3 text-xs font-semibold transition-colors ${
                    activeTab === 'site-password'
                      ? 'bg-white text-slate-900 shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {hasExistingSitePassword ? 'Senha do Site' : 'Definir Senha Local'}
                </button>
              </>
            ) : (
              <>
                <button
                  type="button"
                  role="tab"
                  aria-selected={activeTab === 'pattern'}
                  onClick={() => {
                    setActiveTab('pattern');
                    setCpfAuthError(null);
                  }}
                  className={`min-h-[38px] rounded-md px-3 text-xs font-semibold transition-colors ${
                    activeTab === 'pattern'
                      ? 'bg-white text-slate-900 shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Padrão e Digital
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={activeTab === 'cpf'}
                  onClick={() => {
                    setActiveTab('cpf');
                    setFeedbackError(null);
                  }}
                  className={`min-h-[38px] rounded-md px-3 text-xs font-semibold transition-colors ${
                    activeTab === 'cpf'
                      ? 'bg-white text-slate-900 shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  CPF e Senha
                </button>
              </>
            )}
          </div>
        )}

        {isSiteSurface && activeTab === 'site-password' && (
          <form onSubmit={(e) => void handleSitePasswordSubmit(e)} className="mt-4 space-y-4">
            {savedIaList.length > 0 && !isReconfiguring && (
              <div>
                <label
                  htmlFor="ia-scope-select-site"
                  className="block text-xs font-medium text-slate-700"
                >
                  Selecionar conta deste navegador
                </label>
                <select
                  id="ia-scope-select-site"
                  value={lockScopeKey}
                  onChange={(e) => onSelectIaScope(e.target.value)}
                  className="mt-1.5 w-full min-h-[40px] rounded-lg border border-slate-200 bg-slate-50 px-3 text-xs font-medium text-slate-900 focus:border-blue-600 focus:bg-white focus:outline-none"
                >
                  {savedIaList.map((ia) => (
                    <option key={ia.uid} value={ia.uid}>
                      {ia.aiName} ({ia.cpfMasked})
                    </option>
                  ))}
                  <option value="local">Sessão local sem CPF</option>
                </select>
              </div>
            )}

            <div className="rounded-lg border border-blue-200 bg-blue-50/70 p-3 text-xs text-blue-950 leading-relaxed">
              <div className="font-semibold text-blue-900">
                Versão Site · Senha obrigatória (sem desenho de padrão)
              </div>
              <p className="mt-0.5 text-blue-800">
                {isReconfiguring || !hasExistingSitePassword
                  ? 'Defina uma senha de acesso para proteger este portal no computador. O desenho de padrão 3×3 fica restrito à Versão Mobile.'
                  : 'Digite a senha cadastrada para desbloquear o portal. O padrão 3×3 não é exigido na Versão Site.'}
              </p>
            </div>

            {feedbackError && (
              <div
                role="alert"
                className="flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs leading-relaxed text-amber-950"
              >
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-700" aria-hidden="true" />
                <span>{feedbackError}</span>
              </div>
            )}

            <div>
              <label
                htmlFor="site-gate-pass-input"
                className="block text-xs font-medium text-slate-700"
              >
                {isReconfiguring || !hasExistingSitePassword
                  ? 'Nova senha do Site (mínimo 6 caracteres)'
                  : 'Senha de acesso do Site'}
              </label>
              <div className="relative mt-1.5">
                <Lock
                  className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400"
                  aria-hidden="true"
                />
                <input
                  id="site-gate-pass-input"
                  type={showSitePassword ? 'text' : 'password'}
                  autoComplete={
                    isReconfiguring || !hasExistingSitePassword ? 'new-password' : 'current-password'
                  }
                  required
                  minLength={isReconfiguring || !hasExistingSitePassword ? 6 : 1}
                  value={sitePasswordInput}
                  onChange={(e) => setSitePasswordInput(e.target.value)}
                  placeholder="Digite a senha obrigatória"
                  className="w-full min-h-[42px] rounded-lg border border-slate-200 bg-white pl-9 pr-10 text-base sm:text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none"
                />
                <button
                  type="button"
                  onClick={() => setShowSitePassword((prev) => !prev)}
                  aria-label={showSitePassword ? 'Ocultar senha' : 'Mostrar senha'}
                  className="absolute right-2 top-1/2 -translate-y-1/2 flex h-8 w-8 items-center justify-center rounded-md text-slate-400 hover:bg-slate-100 hover:text-slate-700"
                >
                  {showSitePassword ? (
                    <EyeOff className="h-4 w-4" aria-hidden="true" />
                  ) : (
                    <Eye className="h-4 w-4" aria-hidden="true" />
                  )}
                </button>
              </div>
            </div>

            {(isReconfiguring || !hasExistingSitePassword) && (
              <div>
                <label
                  htmlFor="site-gate-confirm-pass-input"
                  className="block text-xs font-medium text-slate-700"
                >
                  Confirmar senha do Site
                </label>
                <div className="relative mt-1.5">
                  <KeyRound
                    className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400"
                    aria-hidden="true"
                  />
                  <input
                    id="site-gate-confirm-pass-input"
                    type={showSitePassword ? 'text' : 'password'}
                    autoComplete="new-password"
                    required
                    minLength={6}
                    value={siteConfirmPasswordInput}
                    onChange={(e) => setSiteConfirmPasswordInput(e.target.value)}
                    placeholder="Repita a senha"
                    className="w-full min-h-[42px] rounded-lg border border-slate-200 bg-white pl-9 pr-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none"
                  />
                </div>
              </div>
            )}

            <button
              type="submit"
              disabled={isBusy}
              className="flex w-full min-h-[46px] items-center justify-center gap-2 rounded-lg bg-slate-900 px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-60 focus-visible:outline-2 focus-visible:outline-blue-600 focus-visible:outline-offset-2"
            >
              <span>
                {isBusy
                  ? 'Validando...'
                  : isReconfiguring || !hasExistingSitePassword
                    ? 'Salvar senha e abrir Site'
                    : 'Entrar no Site'}
              </span>
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </button>
          </form>
        )}

        {!isSiteSurface && activeTab === 'pattern' && (
          <>
            {savedIaList.length > 0 && !isReconfiguring && (
              <div className="mt-4">
                <label
                  htmlFor="ia-scope-select"
                  className="block text-xs font-medium text-slate-700"
                >
                  Selecionar IA deste dispositivo
                </label>
                <select
                  id="ia-scope-select"
                  value={lockScopeKey}
                  onChange={(e) => onSelectIaScope(e.target.value)}
                  className="mt-1.5 w-full min-h-[40px] rounded-lg border border-slate-200 bg-slate-50 px-3 text-xs font-medium text-slate-900 focus:border-blue-600 focus:bg-white focus:outline-none"
                >
                  {savedIaList.map((ia) => (
                    <option key={ia.uid} value={ia.uid}>
                      {ia.aiName} ({ia.cpfMasked})
                    </option>
                  ))}
                  <option value="local">Sessão local sem CPF</option>
                </select>
              </div>
            )}

            <div className="mt-4 flex flex-wrap items-center gap-2 text-xs text-slate-600 tabular-nums">
              <span
                className={
                  showPatternConfirmedStep
                    ? 'font-semibold text-emerald-700'
                    : 'font-semibold text-blue-700'
                }
              >
                {showPatternConfirmedStep ? 'Padrão confirmado' : '1. Padrão da IA'}
              </span>
              <span aria-hidden="true">·</span>
              <span
                className={
                  digitalVerified
                    ? 'font-semibold text-emerald-700'
                    : digitalAvailable
                      ? 'text-slate-500'
                      : 'text-slate-400'
                }
              >
                {digitalVerified
                  ? 'Digital confirmada'
                  : digitalAvailable
                    ? '2. Digital (disponível)'
                    : 'Digital indisponível neste ambiente'}
              </span>
            </div>

            {feedbackError && (
              <div
                role="alert"
                className="mt-4 flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs leading-relaxed text-amber-950"
              >
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-700" aria-hidden="true" />
                <span>{feedbackError}</span>
              </div>
            )}

            {!showPatternConfirmedStep ? (
              <div className="mt-5">
                <div className="mb-4 text-center">
                  <h2 className="text-sm font-semibold text-slate-900">
                    {isSetupMode
                      ? setupStage === 'draw-1'
                        ? 'Desenhe o padrão desta IA'
                        : 'Desenhe novamente para confirmar'
                      : 'Desenhe o padrão desta IA'}
                  </h2>
                  <p className="mt-1 text-xs text-slate-500">
                    {isSetupMode
                      ? 'Conecte ao menos 4 pontos na grade abaixo.'
                      : 'Após validar o padrão, clique em Abrir app.'}
                  </p>
                </div>

                <PatternLockPad
                  status={patternStatus}
                  disabled={isBusy}
                  onComplete={(nodes) => void handlePatternComplete(nodes)}
                />

                {isSetupMode && setupStage === 'draw-2' && (
                  <div className="mt-4 flex justify-center">
                    <button
                      type="button"
                      onClick={resetSetupPattern}
                      className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 text-xs font-medium text-slate-700 hover:bg-slate-50"
                    >
                      <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Refazer primeiro padrão</span>
                    </button>
                  </div>
                )}
              </div>
            ) : (
              <div className="mt-5 space-y-4">
                <div className="flex items-center justify-between gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-xs font-medium text-emerald-900">
                  <div className="flex items-center gap-2">
                    <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-700" aria-hidden="true" />
                    <span>Padrão validado</span>
                  </div>
                  <button
                    type="button"
                    onClick={resetSetupPattern}
                    className="text-[11px] font-semibold text-emerald-800 underline hover:text-emerald-950"
                  >
                    Redesenhar
                  </button>
                </div>

                {((isSetupMode && digitalAvailable && !digitalVerified) ||
                  (digitalRequiredOnUnlock && !digitalVerified)) && (
                  <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 text-center space-y-3">
                    <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full border border-blue-200 bg-white text-blue-700">
                      <Fingerprint className="h-6 w-6" aria-hidden="true" />
                    </div>
                    <div>
                      <h2 className="text-sm font-semibold text-slate-900">
                        {isSetupMode
                          ? 'Vincular Digital (opcional)'
                          : 'Confirmar Digital do dispositivo'}
                      </h2>
                      <p className="mt-0.5 text-xs text-slate-500">
                        {isSetupMode
                          ? 'Dispositivo com biometria detectada. Você pode ativar a digital ou abrir o app só com o padrão.'
                          : 'Confirme sua digital antes de abrir o app.'}
                      </p>
                    </div>
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() =>
                        void (isSetupMode ? handleEnrollWebAuthn() : handleVerifyWebAuthn())
                      }
                      className="flex w-full min-h-[42px] items-center justify-center gap-2 rounded-lg border border-blue-200 bg-white px-4 text-xs font-semibold text-blue-800 transition-colors hover:bg-blue-50 disabled:opacity-60"
                    >
                      <Fingerprint className="h-4 w-4" aria-hidden="true" />
                      <span>
                        {isBusy
                          ? 'Aguardando leitor...'
                          : isSetupMode
                            ? 'Ativar Digital do dispositivo'
                            : 'Verificar Digital'}
                      </span>
                    </button>
                  </div>
                )}

                {digitalVerified && (
                  <div className="flex items-center gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-xs font-medium text-emerald-900">
                    <Fingerprint className="h-4 w-4 shrink-0 text-emerald-700" aria-hidden="true" />
                    <span>Digital confirmada</span>
                  </div>
                )}

                <button
                  type="button"
                  disabled={!canOpenAppWithPattern || isBusy}
                  onClick={() => void handleOpenAppFromPattern()}
                  className="flex w-full min-h-[46px] items-center justify-center gap-2 rounded-lg bg-slate-900 px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-blue-600 focus-visible:outline-offset-2"
                >
                  <span>{isBusy ? 'Abrindo...' : 'Abrir app'}</span>
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>
            )}

            <div className="mt-4">
              <UniquePatternPolicyBox
                accountLabel={activeLabel}
                lockConfig={existingConfig}
                compact
              />
            </div>
          </>
        )}

        {activeTab === 'cpf' && (
          <form onSubmit={(e) => void handleCpfLoginSubmit(e)} className="mt-5 space-y-4">
            {cpfAuthError && (
              <div
                role="alert"
                className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs leading-relaxed text-amber-950"
              >
                <div className="flex items-start gap-2">
                  <AlertTriangle
                    className="mt-0.5 h-4 w-4 shrink-0 text-amber-700"
                    aria-hidden="true"
                  />
                  <div>
                    <p className="font-medium">{cpfAuthError.message}</p>
                    {cpfAuthError.isProviderDisabled && cpfAuthError.consoleProvidersUrl && (
                      <div className="mt-2 space-y-1.5 text-amber-900">
                        <p>
                          No Firebase Console: <strong>Authentication</strong> →{' '}
                          <strong>Sign-in method</strong> → ative <strong>E-mail/senha</strong>,{' '}
                          <strong>Telefone</strong> ou <strong>GitHub</strong> e salve.
                        </p>
                        <a
                          href={cpfAuthError.consoleProvidersUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 font-semibold text-blue-700 underline hover:text-blue-800"
                        >
                          <span>Abrir provedores no Firebase Console</span>
                          <ExternalLink className="h-3 w-3" aria-hidden="true" />
                        </a>
                      </div>
                    )}
                    {cpfAuthError.isUnauthorizedDomain && cpfAuthError.consoleAuthSettingsUrl && (
                      <div className="mt-2 space-y-1.5 text-amber-900">
                        <p>
                          No Firebase Console: <strong>Authentication</strong> →{' '}
                          <strong>Settings</strong> → <strong>Authorized domains</strong> → adicione{' '}
                          {cpfAuthError.unauthorizedHost ? (
                            <code className="rounded bg-amber-100 px-1 py-0.5 font-mono text-[11px]">
                              {cpfAuthError.unauthorizedHost}
                            </code>
                          ) : (
                            'este domínio'
                          )}
                          .
                        </p>
                        <a
                          href={cpfAuthError.consoleAuthSettingsUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 font-semibold text-blue-700 underline hover:text-blue-800"
                        >
                          <span>Abrir domínios autorizados no Firebase Console</span>
                          <ExternalLink className="h-3 w-3" aria-hidden="true" />
                        </a>
                      </div>
                    )}
                  </div>
                </div>
              </div>
            )}

            <div>
              <div className="flex items-center justify-between">
                <label htmlFor="gate-cpf-input" className="block text-xs font-medium text-slate-700">
                  CPF do Governo Federal (1 IA por CPF)
                </label>
                {cpfReady && (
                  <span
                    className={`text-[11px] font-medium ${
                      cpfValid ? 'text-emerald-700' : 'text-red-600'
                    }`}
                  >
                    {cpfValid ? 'CPF válido' : 'CPF inválido'}
                  </span>
                )}
              </div>
              <input
                id="gate-cpf-input"
                type="text"
                inputMode="numeric"
                autoComplete="username"
                required
                value={cpfInput}
                onChange={(e) => setCpfInput(formatCpf(e.target.value))}
                placeholder="000.000.000-00"
                className="mt-1.5 w-full min-h-[42px] rounded-lg border border-slate-200 bg-white px-3 text-base sm:text-sm text-slate-900 tabular-nums placeholder:text-slate-400 focus:border-blue-600 focus:outline-none"
              />
            </div>

            <div>
              <label htmlFor="gate-pass-input" className="block text-xs font-medium text-slate-700">
                Senha da IA
              </label>
              <div className="relative mt-1.5">
                <Lock
                  className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400"
                  aria-hidden="true"
                />
                <input
                  id="gate-pass-input"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="current-password"
                  required
                  value={passwordInput}
                  onChange={(e) => setPasswordInput(e.target.value)}
                  placeholder="Digite a senha desta IA"
                  className="w-full min-h-[42px] rounded-lg border border-slate-200 bg-white pl-9 pr-10 text-base sm:text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  aria-label={showPassword ? 'Ocultar senha' : 'Mostrar senha'}
                  className="absolute right-2 top-1/2 -translate-y-1/2 flex h-8 w-8 items-center justify-center rounded-md text-slate-400 hover:bg-slate-100 hover:text-slate-700"
                >
                  {showPassword ? (
                    <EyeOff className="h-4 w-4" aria-hidden="true" />
                  ) : (
                    <Eye className="h-4 w-4" aria-hidden="true" />
                  )}
                </button>
              </div>
            </div>

            <button
              type="submit"
              disabled={isBusy}
              className="flex w-full min-h-[46px] items-center justify-center gap-2 rounded-lg bg-slate-900 px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-60 focus-visible:outline-2 focus-visible:outline-blue-600 focus-visible:outline-offset-2"
            >
              <span>{isBusy ? 'Verificando...' : 'Abrir app'}</span>
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </button>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <button
                type="button"
                disabled={isBusy}
                onClick={() => void handleGateGmailLogin()}
                className="flex w-full min-h-[42px] items-center justify-center gap-2 rounded-lg border border-blue-200 bg-blue-50 px-3 text-xs font-semibold text-blue-800 transition-colors hover:bg-blue-100 disabled:opacity-60"
              >
                <Mail className="h-4 w-4" aria-hidden="true" />
                <span>Conectar via Gmail</span>
              </button>
              <button
                type="button"
                disabled={isBusy}
                onClick={() => void handleGateGithubLogin()}
                className="flex w-full min-h-[42px] items-center justify-center gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3 text-xs font-semibold text-slate-800 transition-colors hover:bg-slate-100 disabled:opacity-60"
              >
                <GitBranch className="h-4 w-4" aria-hidden="true" />
                <span>Conectar via GitHub</span>
              </button>
            </div>
          </form>
        )}

        {!isReconfiguring && (
          <div className="mt-5 border-t border-slate-200 pt-4 space-y-2.5">
            <FederalCpfPolicyBox
              cpfValue={activeTab === 'cpf' ? cpfInput : undefined}
              cpfMasked={activeTab !== 'cpf' ? activeIaSummary?.cpfMasked : undefined}
              aiName={activeIaSummary?.aiName}
              compact
              showPortalLink={false}
            />
            <div className="grid grid-cols-1 gap-2">
              <button
                type="button"
                onClick={() => onOpenAuthModal('register')}
                className="flex w-full min-h-[38px] items-center justify-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-3 text-xs font-medium text-slate-800 hover:bg-slate-100"
              >
                <UserPlus className="h-3.5 w-3.5 text-blue-700" aria-hidden="true" />
                <span>Cadastrar IA única (CPF do Governo Federal)</span>
              </button>
              <button
                type="button"
                onClick={() => onOpenAuthModal('recover')}
                className="flex w-full min-h-[38px] items-center justify-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 text-xs font-medium text-blue-700 hover:bg-blue-50/40"
              >
                <KeyRound className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Recuperar conta via Gmail, Telefone ou GitHub</span>
              </button>
            </div>
          </div>
        )}

        {isReconfiguring && onCancelReconfigure && (
          <div className="mt-4 border-t border-slate-100 pt-3 text-center">
            <button
              type="button"
              onClick={onCancelReconfigure}
              className="min-h-[38px] px-3 text-xs font-medium text-slate-600 hover:text-slate-900"
            >
              Cancelar alteração e voltar ao app
            </button>
          </div>
        )}

        <div className="mt-5 border-t border-slate-100 pt-3.5 flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
            <button
              type="button"
              onClick={() => setLegalDocModal('privacidade')}
              className="hover:text-slate-900 hover:underline"
            >
              Política de Privacidade
            </button>
            <span aria-hidden="true">·</span>
            <button
              type="button"
              onClick={() => setLegalDocModal('termos')}
              className="hover:text-slate-900 hover:underline"
            >
              Termos de Uso
            </button>
            <span aria-hidden="true">·</span>
            <button
              type="button"
              onClick={() => setLegalDocModal('google')}
              className="hover:text-slate-900 hover:underline"
            >
              Docs Google
            </button>
            {onSwitchSurface && (
              <>
                <span aria-hidden="true">·</span>
                <button
                  type="button"
                  onClick={() => onSwitchSurface(isSiteSurface ? 'mobile' : 'site')}
                  className="inline-flex items-center gap-1 font-medium text-blue-700 hover:underline"
                >
                  {isSiteSurface ? (
                    <>
                      <Smartphone className="h-3 w-3" aria-hidden="true" />
                      <span>Versão Mobile</span>
                    </>
                  ) : (
                    <>
                      <Monitor className="h-3 w-3" aria-hidden="true" />
                      <span>Versão Site</span>
                    </>
                  )}
                </button>
              </>
            )}
          </div>
          <PWAInstallButton compact />
        </div>
      </div>

      {legalDocModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Documentação legal e Google"
          onClick={(e) => {
            if (e.target === e.currentTarget) setLegalDocModal(null);
          }}
        >
          <div className="max-h-[90vh] w-full max-w-4xl overflow-y-auto rounded-2xl border border-slate-200 bg-slate-50 p-5 sm:p-6 shadow-2xl">
            <LegalDocsView
              compact
              initialTab={legalDocModal}
              onClose={() => setLegalDocModal(null)}
            />
          </div>
        </div>
      )}
    </div>
  );
}
