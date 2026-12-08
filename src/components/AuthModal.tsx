import {
  AlertTriangle,
  Building2,
  CheckCircle2,
  ExternalLink,
  Eye,
  EyeOff,
  GitBranch,
  KeyRound,
  Lock,
  Mail,
  Phone,
  RotateCcw,
  ShieldCheck,
  User,
  X,
} from 'lucide-react';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import type { ConfirmationResult, RecaptchaVerifier, User as FirebaseUser } from 'firebase/auth';
import type { AccountType, UserPrivateDetails, UserProfile } from '../types';
import {
  changeIaPassword,
  confirmPhoneRecoveryOtp,
  connectGithubToCurrentIa,
  connectGoogleEmailToCurrentIa,
  createPhoneRecaptcha,
  createUserProfileAndPrivateInfo,
  loginWithCpfAndPassword,
  loginWithGithub,
  loginWithGoogle,
  mapAuthError,
  reauthenticateViaCurrentPassword,
  reauthenticateViaGithub,
  reauthenticateViaGoogleEmail,
  registerWithCpfAndPassword,
  saveConnectedEmailAddress,
  saveGithubHandleOnly,
  sendPhoneRecoveryOtp,
  updateIaPatternInCloud,
  type AuthActionError,
} from '../services/userService';
import {
  enrollPlatformBiometric,
  isPlatformBiometricsSupported,
  type AccessLockConfig,
} from '../services/accessLockService';
import { formatCpf, isValidCpf, normalizeCpf } from '../utils/cpf';
import { formatPhoneInput, isValidE164Phone, maskPhoneDisplay, toE164Phone } from '../utils/phone';
import { FederalCpfPolicyBox } from './FederalCpfPolicyBox';
import { PatternLockPad } from './PatternLockPad';
import { UniquePatternPolicyBox } from './UniquePatternPolicyBox';

export type AuthModalMode = 'register' | 'login' | 'recover' | 'complete-google';

interface AuthModalProps {
  isOpen: boolean;
  initialMode?: AuthModalMode;
  activeSurface?: 'site' | 'mobile';
  pendingGoogleUser?: FirebaseUser | null;
  currentAuthUser?: FirebaseUser | null;
  currentProfile?: UserProfile | null;
  currentPrivateDetails?: UserPrivateDetails | null;
  onClose: () => void;
  onAuthenticated: (
    profile: UserProfile,
    privateDetails: UserPrivateDetails | null,
    options?: { unlockImmediately?: boolean; updatedLockConfig?: AccessLockConfig }
  ) => void;
}

export function AuthModal({
  isOpen,
  initialMode = 'register',
  activeSurface = 'site',
  pendingGoogleUser = null,
  currentAuthUser = null,
  currentProfile = null,
  currentPrivateDetails = null,
  onClose,
  onAuthenticated,
}: AuthModalProps) {
  const isSiteSurface = activeSurface === 'site';
  const [mode, setMode] = useState<AuthModalMode>(
    pendingGoogleUser ? 'complete-google' : initialMode
  );

  const [registerStep, setRegisterStep] = useState<'details' | 'pattern'>('details');
  const [aiName, setAiName] = useState('');
  const [fullName, setFullName] = useState(pendingGoogleUser?.displayName ?? '');
  const [cpfInput, setCpfInput] = useState('');
  const [connectedEmail, setConnectedEmail] = useState('');
  const [recoveryPhoneInput, setRecoveryPhoneInput] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [accountType, setAccountType] = useState<AccountType>('pessoa');
  const [region, setRegion] = useState('');
  const [patternNodes, setPatternNodes] = useState<number[]>([]);
  const [patternStatus, setPatternStatus] = useState<'idle' | 'error' | 'verified'>('idle');

  const [showPassword, setShowPassword] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [authError, setAuthError] = useState<AuthActionError | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [googleUserRef, setGoogleUserRef] = useState<FirebaseUser | null>(pendingGoogleUser);

  // Recovery state (Gmail, Phone SMS, or GitHub)
  const [recoveryMethod, setRecoveryMethod] = useState<'gmail' | 'phone' | 'github'>('gmail');
  const [recoveryVerified, setRecoveryVerified] = useState(false);
  const [currentPasswordInput, setCurrentPasswordInput] = useState('');
  const [newPasswordInput, setNewPasswordInput] = useState('');
  const [confirmNewPasswordInput, setConfirmNewPasswordInput] = useState('');
  const [newPatternNodes, setNewPatternNodes] = useState<number[]>([]);
  const [newPatternStatus, setNewPatternStatus] = useState<'idle' | 'error' | 'verified'>('idle');
  const [emailToSave, setEmailToSave] = useState(currentPrivateDetails?.connectedEmail ?? '');
  const [githubToSave, setGithubToSave] = useState(currentPrivateDetails?.connectedGithub ?? '');

  // Phone OTP state
  const [recoverPhone, setRecoverPhone] = useState(
    currentPrivateDetails?.recoveryPhone ? formatPhoneInput(currentPrivateDetails.recoveryPhone) : ''
  );
  const [recoverOtpCode, setRecoverOtpCode] = useState('');
  const [phoneConfirmation, setPhoneConfirmation] = useState<ConfirmationResult | null>(null);
  const recaptchaRef = useRef<RecaptchaVerifier | null>(null);

  useEffect(() => {
    return () => {
      if (recaptchaRef.current) {
        recaptchaRef.current.clear();
        recaptchaRef.current = null;
      }
    };
  }, []);

  if (!isOpen) return null;

  const cpfDigits = normalizeCpf(cpfInput);
  const cpfReady = cpfDigits.length === 11;
  const cpfValid = cpfReady && isValidCpf(cpfDigits);

  const resetFeedback = () => {
    setAuthError(null);
    setSuccessMsg(null);
  };

  const getRecaptcha = () => {
    if (recaptchaRef.current) {
      recaptchaRef.current.clear();
      recaptchaRef.current = null;
    }
    const verifier = createPhoneRecaptcha('modal-phone-recaptcha');
    recaptchaRef.current = verifier;
    return verifier;
  };

  const handleRegisterStepOne = async (e: FormEvent) => {
    e.preventDefault();
    resetFeedback();

    const effectiveAiName = aiName.trim() || fullName.trim();
    if (effectiveAiName.length < 2) {
      setAuthError({ message: 'Informe o nome da IA (mínimo 2 caracteres).' });
      return;
    }
    if (fullName.trim().length < 2) {
      setAuthError({ message: 'Informe o nome do responsável (mínimo 2 caracteres).' });
      return;
    }
    if (!cpfValid) {
      setAuthError({ message: 'Digite um CPF válido com 11 dígitos.' });
      return;
    }
    if (password.length < 6) {
      setAuthError({ message: 'A senha da IA deve ter pelo menos 6 caracteres.' });
      return;
    }
    if (password !== confirmPassword) {
      setAuthError({ message: 'As senhas informadas não conferem.' });
      return;
    }
    if (connectedEmail.trim() && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(connectedEmail.trim())) {
      setAuthError({ message: 'Informe um endereço de Gmail/e-mail válido.' });
      return;
    }
    if (recoveryPhoneInput.trim() && !isValidE164Phone(toE164Phone(recoveryPhoneInput))) {
      setAuthError({ message: 'Telefone de recuperação inválido. Informe DDD + número.' });
      return;
    }

    if (isSiteSurface) {
      setIsSubmitting(true);
      try {
        const result = await registerWithCpfAndPassword({
          aiName: effectiveAiName,
          fullName,
          cpf: cpfDigits,
          password,
          accountType,
          region,
          connectedEmail: connectedEmail.trim() || undefined,
          recoveryPhone: recoveryPhoneInput.trim() || undefined,
          digitalMethod: 'password_only',
        });

        onAuthenticated(result.profile, result.privateDetails, {
          unlockImmediately: true,
        });
        onClose();
      } catch (err) {
        setAuthError(mapAuthError(err));
      } finally {
        setIsSubmitting(false);
      }
      return;
    }

    setRegisterStep('pattern');
  };

  const handleCompleteRegistration = async () => {
    resetFeedback();
    if (patternNodes.length < 4) {
      setPatternStatus('error');
      setAuthError({ message: 'Desenhe o padrão exclusivo desta IA ligando ao menos 4 pontos.' });
      return;
    }

    setIsSubmitting(true);
    try {
      let digitalMethod: 'webauthn' | 'pattern_only' = 'pattern_only';
      let credentialId: string | undefined;

      const bioSupported = await isPlatformBiometricsSupported();
      if (bioSupported) {
        const bioResult = await enrollPlatformBiometric(aiName.trim() || fullName.trim());
        if (bioResult.ok && bioResult.credentialId) {
          digitalMethod = 'webauthn';
          credentialId = bioResult.credentialId;
        }
      }

      const result = await registerWithCpfAndPassword({
        aiName: aiName.trim() || fullName.trim(),
        fullName,
        cpf: cpfDigits,
        password,
        accountType,
        region,
        connectedEmail: connectedEmail.trim() || undefined,
        recoveryPhone: recoveryPhoneInput.trim() || undefined,
        patternNodes,
        digitalMethod,
        credentialId,
      });

      onAuthenticated(result.profile, result.privateDetails, {
        unlockImmediately: true,
      });
      onClose();
    } catch (err) {
      setAuthError(mapAuthError(err));
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleLoginSubmit = async (e: FormEvent) => {
    e.preventDefault();
    resetFeedback();

    if (!cpfValid) {
      setAuthError({ message: 'Digite um CPF válido com 11 dígitos.' });
      return;
    }
    if (!password) {
      setAuthError({ message: 'Informe a senha desta IA.' });
      return;
    }

    setIsSubmitting(true);
    try {
      const result = await loginWithCpfAndPassword(cpfDigits, password);
      if (result.profile) {
        onAuthenticated(result.profile, result.privateDetails, {
          unlockImmediately: true,
        });
        onClose();
      } else {
        setGoogleUserRef(result.user);
        setMode('complete-google');
      }
    } catch (err) {
      setAuthError(mapAuthError(err));
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleCompleteGoogleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    resetFeedback();
    if (!googleUserRef) return;

    if (!cpfValid) {
      setAuthError({ message: 'Digite um CPF válido com 11 dígitos.' });
      return;
    }
    if (recoveryPhoneInput.trim() && !isValidE164Phone(toE164Phone(recoveryPhoneInput))) {
      setAuthError({ message: 'Telefone de recuperação inválido. Informe DDD + número.' });
      return;
    }
    if (!isSiteSurface && patternNodes.length < 4) {
      setPatternStatus('error');
      setAuthError({ message: 'Desenhe o padrão exclusivo desta IA (mínimo 4 pontos).' });
      return;
    }

    setIsSubmitting(true);
    try {
      const ghProvider = googleUserRef.providerData.find((p) => p.providerId === 'github.com');
      const resolvedGithub =
        githubToSave.trim() ||
        (ghProvider
          ? ghProvider.displayName || ghProvider.email || 'GitHub'
          : '');
      const { profile, privateDetails } = await createUserProfileAndPrivateInfo({
        uid: googleUserRef.uid,
        aiName: aiName.trim() || fullName.trim() || googleUserRef.displayName || 'IAI Magnos',
        fullName: fullName.trim() || googleUserRef.displayName || 'Usuário IAI Magnos',
        cpfDigits,
        accountType,
        region,
        connectedEmail: googleUserRef.email ?? undefined,
        recoveryPhone: recoveryPhoneInput.trim() || undefined,
        connectedGithub: resolvedGithub || undefined,
        githubVerifiedLinked: Boolean(ghProvider),
        patternNodes: isSiteSurface ? undefined : patternNodes,
        digitalMethod: isSiteSurface ? 'password_only' : 'pattern_only',
      });
      onAuthenticated(profile, privateDetails, { unlockImmediately: true });
      onClose();
    } catch (err) {
      setAuthError(mapAuthError(err));
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleGmailSignIn = async () => {
    resetFeedback();
    setIsSubmitting(true);
    try {
      const result = await loginWithGoogle();
      if (result.profile) {
        onAuthenticated(result.profile, result.privateDetails, {
          unlockImmediately: true,
        });
        if (mode === 'recover') {
          setRecoveryVerified(true);
          setSuccessMsg(
            `Conexão Gmail confirmada (${result.user.email ?? 'Google'}). Agora você pode alterar a senha e o padrão desta IA.`
          );
        } else {
          onClose();
        }
      } else {
        setGoogleUserRef(result.user);
        setFullName(result.user.displayName ?? '');
        setMode('complete-google');
      }
    } catch (err) {
      setAuthError(mapAuthError(err));
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleConnectGmailToActiveIa = async () => {
    resetFeedback();
    setIsSubmitting(true);
    try {
      const res = await connectGoogleEmailToCurrentIa();
      setEmailToSave(res.connectedEmail);
      setRecoveryVerified(true);
      setSuccessMsg(`Gmail ${res.connectedEmail} conectado e verificado com sucesso nesta IA.`);
      if (currentProfile) {
        onAuthenticated(currentProfile, {
          ...currentPrivateDetails,
          connectedEmail: res.connectedEmail,
          emailVerifiedLinked: true,
        });
      }
    } catch (err) {
      setAuthError(mapAuthError(err));
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleVerifyGmailConnectionForReset = async () => {
    resetFeedback();
    setIsSubmitting(true);
    try {
      if (!currentAuthUser) {
        await handleGmailSignIn();
        return;
      }

      const hasGoogleProvider = currentAuthUser.providerData.some(
        (p) => p.providerId === 'google.com'
      );
      if (hasGoogleProvider) {
        await reauthenticateViaGoogleEmail();
        setRecoveryVerified(true);
        setSuccessMsg('Conexão via Gmail confirmada. Defina a nova senha e/ou o novo padrão.');
      } else {
        await handleConnectGmailToActiveIa();
      }
    } catch (err) {
      setAuthError(mapAuthError(err));
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleGithubSignIn = async () => {
    resetFeedback();
    setIsSubmitting(true);
    try {
      const result = await loginWithGithub();
      if (result.profile) {
        onAuthenticated(result.profile, result.privateDetails, {
          unlockImmediately: true,
        });
        if (mode === 'recover') {
          setRecoveryVerified(true);
          setSuccessMsg(
            `Recuperador GitHub confirmado (${result.githubHandle}). Agora você pode alterar a senha e o padrão desta IA.`
          );
        } else {
          onClose();
        }
      } else {
        setGoogleUserRef(result.user);
        setFullName(result.user.displayName ?? '');
        setGithubToSave(result.githubHandle);
        setMode('complete-google');
      }
    } catch (err) {
      setAuthError(mapAuthError(err));
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleConnectGithubToActiveIa = async () => {
    resetFeedback();
    setIsSubmitting(true);
    try {
      const res = await connectGithubToCurrentIa();
      setGithubToSave(res.connectedGithub);
      setRecoveryVerified(true);
      setSuccessMsg(`GitHub ${res.connectedGithub} conectado como recuperador desta IA.`);
      if (currentProfile) {
        onAuthenticated(currentProfile, {
          ...currentPrivateDetails,
          connectedGithub: res.connectedGithub,
          githubVerifiedLinked: true,
        });
      }
    } catch (err) {
      setAuthError(mapAuthError(err));
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleVerifyGithubConnectionForReset = async () => {
    resetFeedback();
    setIsSubmitting(true);
    try {
      if (!currentAuthUser) {
        await handleGithubSignIn();
        return;
      }

      const hasGithubProvider = currentAuthUser.providerData.some(
        (p) => p.providerId === 'github.com'
      );
      if (hasGithubProvider) {
        await reauthenticateViaGithub();
        setRecoveryVerified(true);
        setSuccessMsg('Recuperador GitHub confirmado. Defina a nova senha e/ou o novo padrão.');
      } else {
        await handleConnectGithubToActiveIa();
      }
    } catch (err) {
      setAuthError(mapAuthError(err));
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleSaveRecoveryGithub = async () => {
    resetFeedback();
    if (!currentAuthUser) return;
    setIsSubmitting(true);
    try {
      const saved = await saveGithubHandleOnly(currentAuthUser.uid, githubToSave);
      setGithubToSave(saved);
      setSuccessMsg(`GitHub ${saved} salvo para esta IA.`);
      if (currentProfile) {
        onAuthenticated(currentProfile, {
          ...currentPrivateDetails,
          connectedGithub: saved,
          githubVerifiedLinked: false,
        });
      }
    } catch (err) {
      setAuthError(mapAuthError(err));
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleSendRecoverySms = async () => {
    resetFeedback();
    setIsSubmitting(true);
    try {
      const verifier = getRecaptcha();
      const { confirmationResult, e164 } = await sendPhoneRecoveryOtp(recoverPhone, verifier);
      setPhoneConfirmation(confirmationResult);
      setSuccessMsg(
        `Código SMS enviado para ${maskPhoneDisplay(e164)}. Digite os 6 dígitos abaixo.`
      );
    } catch (err) {
      setAuthError(mapAuthError(err));
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleConfirmRecoverySms = async () => {
    if (!phoneConfirmation) return;
    resetFeedback();
    setIsSubmitting(true);
    try {
      const result = await confirmPhoneRecoveryOtp(phoneConfirmation, recoverOtpCode);
      setPhoneConfirmation(null);
      setRecoverOtpCode('');
      if (result.profile) {
        onAuthenticated(result.profile, result.privateDetails, {
          unlockImmediately: true,
        });
        setRecoveryVerified(true);
        setSuccessMsg(
          'Telefone confirmado via SMS. Agora defina uma nova senha e/ou novo padrão abaixo.'
        );
      } else {
        setGoogleUserRef(result.user);
        setMode('complete-google');
      }
    } catch (err) {
      setAuthError(mapAuthError(err));
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleVerifyWithCurrentPassword = async () => {
    resetFeedback();
    if (!currentPasswordInput) {
      setAuthError({ message: 'Digite a senha atual desta IA para confirmar.' });
      return;
    }
    setIsSubmitting(true);
    try {
      await reauthenticateViaCurrentPassword(currentPasswordInput);
      setRecoveryVerified(true);
      setSuccessMsg('Identidade confirmada. Agora altere a senha, o padrão ou conecte Gmail/Telefone.');
    } catch (err) {
      setAuthError(mapAuthError(err));
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleSaveRecoveryEmail = async () => {
    resetFeedback();
    if (!currentAuthUser) return;
    setIsSubmitting(true);
    try {
      const saved = await saveConnectedEmailAddress(currentAuthUser.uid, emailToSave);
      setSuccessMsg(`Gmail ${saved} salvo para esta IA.`);
      if (currentProfile) {
        onAuthenticated(currentProfile, {
          ...currentPrivateDetails,
          connectedEmail: saved,
        });
      }
    } catch (err) {
      setAuthError(mapAuthError(err));
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleApplyNewCredentials = async (e: FormEvent) => {
    e.preventDefault();
    resetFeedback();

    const wantsPasswordChange = newPasswordInput.length > 0;
    const wantsPatternChange = !isSiteSurface && newPatternNodes.length > 0;

    if (!wantsPasswordChange && !wantsPatternChange) {
      setAuthError({
        message: isSiteSurface
          ? 'Informe a nova senha da IA (mínimo 6 caracteres) para atualizar.'
          : 'Informe uma nova senha ou desenhe um novo padrão para atualizar.',
      });
      return;
    }

    if (wantsPasswordChange) {
      if (newPasswordInput.length < 6) {
        setAuthError({ message: 'A nova senha deve ter pelo menos 6 caracteres.' });
        return;
      }
      if (newPasswordInput !== confirmNewPasswordInput) {
        setAuthError({ message: 'As novas senhas informadas não conferem.' });
        return;
      }
    }

    if (wantsPatternChange && newPatternNodes.length < 4) {
      setNewPatternStatus('error');
      setAuthError({ message: 'O novo padrão deve ligar pelo menos 4 pontos.' });
      return;
    }

    setIsSubmitting(true);
    try {
      if (wantsPasswordChange) {
        await changeIaPassword(newPasswordInput);
      }

      let updatedLock: AccessLockConfig | undefined;
      if (wantsPatternChange && currentAuthUser) {
        updatedLock = await updateIaPatternInCloud(
          currentAuthUser.uid,
          newPatternNodes,
          currentPrivateDetails?.digitalMethod ?? 'pattern_only',
          currentPrivateDetails?.credentialId
        );
      }

      if (currentProfile) {
        onAuthenticated(
          currentProfile,
          {
            ...currentPrivateDetails,
            ...(updatedLock
              ? {
                  patternHash: updatedLock.patternHash,
                  patternSalt: updatedLock.patternSalt,
                  digitalMethod: updatedLock.digitalMethod,
                }
              : {}),
          },
          { unlockImmediately: true, updatedLockConfig: updatedLock }
        );
      }

      setSuccessMsg('Credenciais da IA atualizadas com sucesso.');
      setNewPasswordInput('');
      setConfirmNewPasswordInput('');
      setNewPatternNodes([]);
      setNewPatternStatus('idle');
    } catch (err) {
      setAuthError(mapAuthError(err));
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-labelledby="auth-modal-title"
    >
      <div id="modal-phone-recaptcha" />
      <div className="w-full max-w-lg rounded-xl border border-slate-200 bg-white shadow-xl my-auto">
        <div className="flex items-start justify-between border-b border-slate-200 px-6 py-4">
          <div>
            <h2 id="auth-modal-title" className="text-base font-bold text-slate-900">
              {mode === 'register'
                ? 'Cadastrar IA (CPF do Governo Federal)'
                : mode === 'login'
                  ? 'Acessar IA via CPF, Gmail ou GitHub'
                  : mode === 'recover'
                    ? 'Recuperação via Gmail, Telefone ou GitHub'
                    : 'Concluir cadastro com CPF do Governo Federal'}
            </h2>
            <p className="mt-0.5 text-xs text-slate-500">
              Apenas 1 IA por CPF · O CPF deve e sempre será o oficial do Governo Federal
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar janela de conta da IA"
            className="flex h-9 w-9 items-center justify-center rounded-lg text-slate-400 hover:bg-slate-100 hover:text-slate-700 focus-visible:outline-2 focus-visible:outline-blue-600"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        {mode !== 'complete-google' && (
          <div className="grid grid-cols-3 border-b border-slate-200 bg-slate-50 px-6 pt-3">
            <button
              type="button"
              onClick={() => {
                setMode('register');
                setRegisterStep('details');
                resetFeedback();
              }}
              className={`min-h-[40px] border-b-2 pb-2 text-xs font-semibold transition-colors ${
                mode === 'register'
                  ? 'border-blue-700 text-blue-700'
                  : 'border-transparent text-slate-600 hover:text-slate-900'
              }`}
            >
              Cadastrar IA
            </button>
            <button
              type="button"
              onClick={() => {
                setMode('login');
                resetFeedback();
              }}
              className={`min-h-[40px] border-b-2 pb-2 text-xs font-semibold transition-colors ${
                mode === 'login'
                  ? 'border-blue-700 text-blue-700'
                  : 'border-transparent text-slate-600 hover:text-slate-900'
              }`}
            >
              Entrar
            </button>
            <button
              type="button"
              onClick={() => {
                setMode('recover');
                resetFeedback();
              }}
              className={`min-h-[40px] border-b-2 pb-2 text-xs font-semibold transition-colors ${
                mode === 'recover'
                  ? 'border-blue-700 text-blue-700'
                  : 'border-transparent text-slate-600 hover:text-slate-900'
              }`}
            >
              Recuperar
            </button>
          </div>
        )}

        <div className="px-6 py-5 space-y-4">
          {authError && (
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
                  <p className="font-medium">{authError.message}</p>
                  {authError.isProviderDisabled && authError.consoleProvidersUrl && (
                    <div className="mt-2 space-y-1.5 text-amber-900">
                      <p>
                        No Firebase Console: <strong>Authentication</strong> →{' '}
                        <strong>Sign-in method</strong> → ative <strong>E-mail/senha</strong>,{' '}
                        <strong>Telefone</strong> ou <strong>GitHub</strong> e salve.
                      </p>
                      <a
                        href={authError.consoleProvidersUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 font-semibold text-blue-700 underline hover:text-blue-800"
                      >
                        <span>Abrir provedores no Firebase Console</span>
                        <ExternalLink className="h-3 w-3" aria-hidden="true" />
                      </a>
                    </div>
                  )}
                  {authError.isUnauthorizedDomain && authError.consoleAuthSettingsUrl && (
                    <div className="mt-2 space-y-1.5 text-amber-900">
                      <p>
                        No Firebase Console: <strong>Authentication</strong> →{' '}
                        <strong>Settings</strong> → <strong>Authorized domains</strong> → clique em{' '}
                        <strong>Add domain</strong> e adicione{' '}
                        {authError.unauthorizedHost ? (
                          <code className="rounded bg-amber-100 px-1 py-0.5 font-mono text-[11px]">
                            {authError.unauthorizedHost}
                          </code>
                        ) : (
                          'este domínio'
                        )}
                        .
                      </p>
                      <a
                        href={authError.consoleAuthSettingsUrl}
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

          {successMsg && (
            <div
              role="status"
              className="flex items-start gap-2 rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-xs leading-relaxed text-emerald-950"
            >
              <CheckCircle2
                className="mt-0.5 h-4 w-4 shrink-0 text-emerald-700"
                aria-hidden="true"
              />
              <span>{successMsg}</span>
            </div>
          )}

          {mode === 'register' && registerStep === 'details' && (
            <form onSubmit={(e) => void handleRegisterStepOne(e)} className="space-y-3.5">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label htmlFor="auth-ainame" className="block text-xs font-medium text-slate-700">
                    Nome da IA
                  </label>
                  <input
                    id="auth-ainame"
                    type="text"
                    required
                    minLength={2}
                    maxLength={100}
                    value={aiName}
                    onChange={(e) => setAiName(e.target.value)}
                    placeholder="Ex.: IAI Magnos Principal"
                    className="mt-1 w-full min-h-[40px] rounded-lg border border-slate-200 bg-white px-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none"
                  />
                </div>
                <div>
                  <label htmlFor="auth-fullname" className="block text-xs font-medium text-slate-700">
                    Responsável
                  </label>
                  <input
                    id="auth-fullname"
                    type="text"
                    required
                    minLength={2}
                    maxLength={100}
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    placeholder="Ex.: Magnos"
                    className="mt-1 w-full min-h-[40px] rounded-lg border border-slate-200 bg-white px-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between">
                  <label htmlFor="auth-cpf-reg" className="block text-xs font-medium text-slate-700">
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
                  id="auth-cpf-reg"
                  type="text"
                  inputMode="numeric"
                  required
                  value={cpfInput}
                  onChange={(e) => setCpfInput(formatCpf(e.target.value))}
                  placeholder="000.000.000-00"
                  className="mt-1 w-full min-h-[40px] rounded-lg border border-slate-200 bg-white px-3 text-sm text-slate-900 tabular-nums placeholder:text-slate-400 focus:border-blue-600 focus:outline-none"
                />
                <div className="mt-2">
                  <FederalCpfPolicyBox cpfValue={cpfInput} compact />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label
                    htmlFor="auth-email-reg"
                    className="block text-xs font-medium text-slate-700"
                  >
                    Gmail conectado (opcional)
                  </label>
                  <div className="relative mt-1">
                    <Mail
                      className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-slate-400"
                      aria-hidden="true"
                    />
                    <input
                      id="auth-email-reg"
                      type="email"
                      maxLength={160}
                      value={connectedEmail}
                      onChange={(e) => setConnectedEmail(e.target.value)}
                      placeholder="seuemail@gmail.com"
                      className="w-full min-h-[40px] rounded-lg border border-slate-200 bg-white pl-8 pr-3 text-xs text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none"
                    />
                  </div>
                </div>
                <div>
                  <label
                    htmlFor="auth-phone-reg"
                    className="block text-xs font-medium text-slate-700"
                  >
                    Telefone de recuperação (DDD)
                  </label>
                  <div className="relative mt-1">
                    <Phone
                      className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-slate-400"
                      aria-hidden="true"
                    />
                    <input
                      id="auth-phone-reg"
                      type="tel"
                      inputMode="tel"
                      value={recoveryPhoneInput}
                      onChange={(e) => setRecoveryPhoneInput(formatPhoneInput(e.target.value))}
                      placeholder="(11) 99999-8888"
                      className="w-full min-h-[40px] rounded-lg border border-slate-200 bg-white pl-8 pr-3 text-xs text-slate-900 tabular-nums placeholder:text-slate-400 focus:border-blue-600 focus:outline-none"
                    />
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={() => setAccountType('pessoa')}
                  className={`flex min-h-[40px] items-center justify-center gap-2 rounded-lg border px-3 text-xs font-medium transition-colors ${
                    accountType === 'pessoa'
                      ? 'border-blue-700 bg-blue-50 text-blue-800'
                      : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                  }`}
                >
                  <User className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Pessoa física</span>
                </button>
                <button
                  type="button"
                  onClick={() => setAccountType('empresario')}
                  className={`flex min-h-[40px] items-center justify-center gap-2 rounded-lg border px-3 text-xs font-medium transition-colors ${
                    accountType === 'empresario'
                      ? 'border-blue-700 bg-blue-50 text-blue-800'
                      : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                  }`}
                >
                  <Building2 className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Empresário</span>
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label htmlFor="auth-pass-reg" className="block text-xs font-medium text-slate-700">
                    Senha desta IA
                  </label>
                  <div className="relative mt-1">
                    <input
                      id="auth-pass-reg"
                      type={showPassword ? 'text' : 'password'}
                      autoComplete="new-password"
                      required
                      minLength={6}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="Mínimo 6 caracteres"
                      className="w-full min-h-[40px] rounded-lg border border-slate-200 bg-white px-3 pr-9 text-sm text-slate-900 focus:border-blue-600 focus:outline-none"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((prev) => !prev)}
                      aria-label={showPassword ? 'Ocultar senha' : 'Mostrar senha'}
                      className="absolute right-1.5 top-1/2 -translate-y-1/2 flex h-8 w-8 items-center justify-center rounded text-slate-400 hover:text-slate-700"
                    >
                      {showPassword ? (
                        <EyeOff className="h-4 w-4" aria-hidden="true" />
                      ) : (
                        <Eye className="h-4 w-4" aria-hidden="true" />
                      )}
                    </button>
                  </div>
                </div>
                <div>
                  <label
                    htmlFor="auth-confirm-reg"
                    className="block text-xs font-medium text-slate-700"
                  >
                    Confirmar senha
                  </label>
                  <input
                    id="auth-confirm-reg"
                    type={showPassword ? 'text' : 'password'}
                    autoComplete="new-password"
                    required
                    minLength={6}
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    placeholder="Repita a senha"
                    className="mt-1 w-full min-h-[40px] rounded-lg border border-slate-200 bg-white px-3 text-sm text-slate-900 focus:border-blue-600 focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label htmlFor="auth-region-reg" className="block text-xs font-medium text-slate-700">
                  Cidade / Região padrão (opcional)
                </label>
                <input
                  id="auth-region-reg"
                  type="text"
                  maxLength={100}
                  value={region}
                  onChange={(e) => setRegion(e.target.value)}
                  placeholder="Ex.: São Paulo, SP"
                  className="mt-1 w-full min-h-[40px] rounded-lg border border-slate-200 bg-white px-3 text-sm text-slate-900 focus:border-blue-600 focus:outline-none"
                />
              </div>

              <button
                type="submit"
                disabled={isSubmitting}
                className="flex w-full min-h-[42px] items-center justify-center gap-2 rounded-lg bg-slate-900 px-4 py-2 text-sm font-semibold text-white hover:bg-slate-800 disabled:opacity-60"
              >
                <span>
                  {isSiteSurface
                    ? isSubmitting
                      ? 'Criando IA...'
                      : 'Finalizar criação da IA (CPF e Senha)'
                    : 'Avançar para desenhar o padrão da IA'}
                </span>
              </button>
            </form>
          )}

          {!isSiteSurface && mode === 'register' && registerStep === 'pattern' && (
            <div className="space-y-4">
              <div className="text-center">
                <h3 className="text-sm font-semibold text-slate-900">
                  Desenhe o padrão de acesso de {aiName.trim() || fullName.trim()}
                </h3>
                <p className="mt-1 text-xs text-slate-500">
                  Conecte pelo menos 4 pontos. Se a digital estiver disponível no dispositivo, ela
                  será vinculada ao finalizar.
                </p>
              </div>

              <UniquePatternPolicyBox
                accountLabel={aiName.trim() || fullName.trim() || 'Nova conta'}
                compact
              />

              <PatternLockPad
                status={patternStatus}
                disabled={isSubmitting}
                onComplete={(nodes) => {
                  resetFeedback();
                  if (nodes.length < 4) {
                    setPatternStatus('error');
                    setAuthError({
                      message: 'Conecte pelo menos 4 pontos para o padrão desta conta.',
                    });
                    return;
                  }
                  setPatternNodes(nodes);
                  setPatternStatus('verified');
                }}
              />

              <div className="flex items-center gap-2.5">
                <button
                  type="button"
                  onClick={() => {
                    setRegisterStep('details');
                    setPatternNodes([]);
                    setPatternStatus('idle');
                    resetFeedback();
                  }}
                  className="min-h-[42px] rounded-lg border border-slate-200 bg-white px-4 text-xs font-medium text-slate-700 hover:bg-slate-50"
                >
                  Voltar
                </button>
                <button
                  type="button"
                  disabled={isSubmitting || patternNodes.length < 4}
                  onClick={() => void handleCompleteRegistration()}
                  className="flex-1 min-h-[42px] rounded-lg bg-slate-900 px-4 text-sm font-semibold text-white hover:bg-slate-800 disabled:opacity-60"
                >
                  {isSubmitting ? 'Criando IA...' : 'Finalizar criação da IA'}
                </button>
              </div>
            </div>
          )}

          {mode === 'login' && (
            <form onSubmit={(e) => void handleLoginSubmit(e)} className="space-y-4">
              <div>
                <label htmlFor="auth-cpf-login" className="block text-xs font-medium text-slate-700">
                  CPF do Governo Federal (IA única)
                </label>
                <input
                  id="auth-cpf-login"
                  type="text"
                  inputMode="numeric"
                  autoComplete="username"
                  required
                  value={cpfInput}
                  onChange={(e) => setCpfInput(formatCpf(e.target.value))}
                  placeholder="000.000.000-00"
                  className="mt-1 w-full min-h-[42px] rounded-lg border border-slate-200 bg-white px-3 text-sm text-slate-900 tabular-nums focus:border-blue-600 focus:outline-none"
                />
              </div>
              <FederalCpfPolicyBox cpfValue={cpfInput} compact showPortalLink={false} />

              <div>
                <label htmlFor="auth-pass-login" className="block text-xs font-medium text-slate-700">
                  Senha da IA
                </label>
                <div className="relative mt-1">
                  <Lock
                    className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400"
                    aria-hidden="true"
                  />
                  <input
                    id="auth-pass-login"
                    type={showPassword ? 'text' : 'password'}
                    autoComplete="current-password"
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Digite a senha desta IA"
                    className="w-full min-h-[42px] rounded-lg border border-slate-200 bg-white pl-9 pr-10 text-sm text-slate-900 focus:border-blue-600 focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((prev) => !prev)}
                    aria-label={showPassword ? 'Ocultar senha' : 'Mostrar senha'}
                    className="absolute right-2 top-1/2 -translate-y-1/2 flex h-8 w-8 items-center justify-center rounded text-slate-400 hover:text-slate-700"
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
                disabled={isSubmitting}
                className="flex w-full min-h-[44px] items-center justify-center gap-2 rounded-lg bg-slate-900 px-4 text-sm font-semibold text-white hover:bg-slate-800 disabled:opacity-60"
              >
                <ShieldCheck className="h-4 w-4" aria-hidden="true" />
                <span>{isSubmitting ? 'Autenticando...' : 'Abrir app com CPF'}</span>
              </button>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <button
                  type="button"
                  disabled={isSubmitting}
                  onClick={() => void handleGmailSignIn()}
                  className="flex w-full min-h-[42px] items-center justify-center gap-2 rounded-lg border border-blue-200 bg-blue-50 px-3 text-xs font-semibold text-blue-800 hover:bg-blue-100 disabled:opacity-60"
                >
                  <Mail className="h-4 w-4" aria-hidden="true" />
                  <span>Conectar via Gmail</span>
                </button>
                <button
                  type="button"
                  disabled={isSubmitting}
                  onClick={() => void handleGithubSignIn()}
                  className="flex w-full min-h-[42px] items-center justify-center gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3 text-xs font-semibold text-slate-800 hover:bg-slate-100 disabled:opacity-60"
                >
                  <GitBranch className="h-4 w-4" aria-hidden="true" />
                  <span>Conectar via GitHub</span>
                </button>
              </div>

              <div className="text-center pt-1">
                <button
                  type="button"
                  onClick={() => {
                    setMode('recover');
                    resetFeedback();
                  }}
                  className="text-xs font-medium text-blue-700 hover:underline"
                >
                  {isSiteSurface
                    ? 'Esqueci a senha · Recuperar por Gmail, Telefone ou GitHub'
                    : 'Esqueci senha ou padrão · Recuperar por Gmail, Telefone ou GitHub'}
                </button>
              </div>
            </form>
          )}

          {mode === 'recover' && (
            <div className="space-y-4">
              {currentProfile && (
                <div className="rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-xs text-slate-700 tabular-nums space-y-0.5">
                  <div className="font-semibold text-slate-900">
                    {currentProfile.aiName || currentProfile.fullName} · {currentProfile.cpfMasked}
                  </div>
                  <div>
                    Gmail: {currentPrivateDetails?.connectedEmail || 'Não conectado'} · Tel:{' '}
                    {currentPrivateDetails?.recoveryPhone
                      ? maskPhoneDisplay(currentPrivateDetails.recoveryPhone)
                      : 'Não configurado'}{' '}
                    · GitHub: {currentPrivateDetails?.connectedGithub || 'Não conectado'}
                  </div>
                </div>
              )}

              <div className="grid grid-cols-3 gap-1 rounded-lg bg-slate-100 p-1">
                <button
                  type="button"
                  onClick={() => {
                    setRecoveryMethod('gmail');
                    resetFeedback();
                  }}
                  className={`min-h-[36px] rounded-md px-2 text-xs font-semibold transition-colors ${
                    recoveryMethod === 'gmail'
                      ? 'bg-white text-slate-900 shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Gmail
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setRecoveryMethod('phone');
                    resetFeedback();
                  }}
                  className={`min-h-[36px] rounded-md px-2 text-xs font-semibold transition-colors ${
                    recoveryMethod === 'phone'
                      ? 'bg-white text-slate-900 shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Telefone
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setRecoveryMethod('github');
                    resetFeedback();
                  }}
                  className={`min-h-[36px] rounded-md px-2 text-xs font-semibold transition-colors ${
                    recoveryMethod === 'github'
                      ? 'bg-white text-slate-900 shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  GitHub
                </button>
              </div>

              {recoveryMethod === 'gmail' && (
                <div className="space-y-3">
                  {currentAuthUser && (
                    <div className="flex gap-2">
                      <input
                        type="email"
                        value={emailToSave}
                        onChange={(e) => setEmailToSave(e.target.value)}
                        placeholder="seuemail@gmail.com"
                        className="flex-1 min-h-[38px] rounded-lg border border-slate-200 bg-slate-50 px-3 text-xs text-slate-900 focus:border-blue-600 focus:bg-white focus:outline-none"
                      />
                      <button
                        type="button"
                        disabled={isSubmitting}
                        onClick={() => void handleSaveRecoveryEmail()}
                        className="min-h-[38px] rounded-lg border border-slate-200 bg-white px-3 text-xs font-medium text-slate-800 hover:bg-slate-50 whitespace-nowrap"
                      >
                        Salvar Gmail
                      </button>
                    </div>
                  )}

                  <button
                    type="button"
                    disabled={isSubmitting}
                    onClick={() => void handleVerifyGmailConnectionForReset()}
                    className="flex w-full min-h-[42px] items-center justify-center gap-2 rounded-lg border border-blue-200 bg-blue-50 px-4 text-xs font-semibold text-blue-800 hover:bg-blue-100"
                  >
                    <Mail className="h-4 w-4" aria-hidden="true" />
                    <span>
                      {currentAuthUser
                        ? currentAuthUser.providerData.some((p) => p.providerId === 'google.com')
                          ? 'Confirmar conta via Gmail'
                          : 'Conectar e verificar via Gmail'
                        : 'Entrar e recuperar conta via Gmail'}
                    </span>
                  </button>
                </div>
              )}

              {recoveryMethod === 'phone' && (
                <div className="rounded-lg border border-slate-200 bg-slate-50 p-3.5 space-y-2.5">
                  <div className="text-xs font-medium text-slate-700">
                    Informe o telefone vinculado à conta para receber o código SMS:
                  </div>
                  <div className="flex gap-2">
                    <input
                      type="tel"
                      inputMode="tel"
                      value={recoverPhone}
                      onChange={(e) => setRecoverPhone(formatPhoneInput(e.target.value))}
                      placeholder="(11) 99999-8888"
                      className="flex-1 min-h-[40px] rounded-lg border border-slate-200 bg-white px-3 text-xs text-slate-900 tabular-nums focus:border-blue-600 focus:outline-none"
                    />
                    <button
                      type="button"
                      disabled={isSubmitting}
                      onClick={() => void handleSendRecoverySms()}
                      className="min-h-[40px] rounded-lg bg-slate-900 px-3.5 text-xs font-semibold text-white hover:bg-slate-800 whitespace-nowrap"
                    >
                      Enviar SMS
                    </button>
                  </div>

                  {phoneConfirmation && (
                    <div className="flex gap-2 pt-1">
                      <input
                        type="text"
                        inputMode="numeric"
                        maxLength={6}
                        value={recoverOtpCode}
                        onChange={(e) => setRecoverOtpCode(e.target.value.replace(/\D/g, ''))}
                        placeholder="Código SMS (6 dígitos)"
                        className="flex-1 min-h-[40px] rounded-lg border border-slate-200 bg-white px-3 text-xs text-slate-900 tabular-nums focus:border-blue-600 focus:outline-none"
                      />
                      <button
                        type="button"
                        disabled={isSubmitting}
                        onClick={() => void handleConfirmRecoverySms()}
                        className="min-h-[40px] rounded-lg bg-emerald-700 px-4 text-xs font-semibold text-white hover:bg-emerald-800 whitespace-nowrap"
                      >
                        Confirmar
                      </button>
                    </div>
                  )}
                </div>
              )}

              {recoveryMethod === 'github' && (
                <div className="space-y-3">
                  {currentAuthUser && (
                    <div className="flex gap-2">
                      <input
                        type="text"
                        value={githubToSave}
                        onChange={(e) => setGithubToSave(e.target.value)}
                        placeholder="@seuusuario-github"
                        className="flex-1 min-h-[38px] rounded-lg border border-slate-200 bg-slate-50 px-3 text-xs text-slate-900 focus:border-blue-600 focus:bg-white focus:outline-none"
                      />
                      <button
                        type="button"
                        disabled={isSubmitting}
                        onClick={() => void handleSaveRecoveryGithub()}
                        className="min-h-[38px] rounded-lg border border-slate-200 bg-white px-3 text-xs font-medium text-slate-800 hover:bg-slate-50 whitespace-nowrap"
                      >
                        Salvar GitHub
                      </button>
                    </div>
                  )}

                  <button
                    type="button"
                    disabled={isSubmitting}
                    onClick={() => void handleVerifyGithubConnectionForReset()}
                    className="flex w-full min-h-[42px] items-center justify-center gap-2 rounded-lg bg-slate-900 px-4 text-xs font-semibold text-white hover:bg-slate-800"
                  >
                    <GitBranch className="h-4 w-4" aria-hidden="true" />
                    <span>
                      {currentAuthUser
                        ? currentAuthUser.providerData.some((p) => p.providerId === 'github.com')
                          ? 'Confirmar conta via GitHub'
                          : 'Conectar GitHub como recuperador'
                        : 'Entrar e recuperar conta via GitHub'}
                    </span>
                  </button>
                </div>
              )}

              {currentAuthUser && !recoveryVerified && (
                <div className="rounded-lg border border-slate-200 bg-slate-50 p-3.5 space-y-2">
                  <div className="text-xs font-medium text-slate-700">
                    Ou confirme com a senha atual para liberar alteração:
                  </div>
                  <div className="flex gap-2">
                    <input
                      type="password"
                      value={currentPasswordInput}
                      onChange={(e) => setCurrentPasswordInput(e.target.value)}
                      placeholder="Senha atual da IA"
                      className="flex-1 min-h-[38px] rounded-lg border border-slate-200 bg-white px-3 text-xs text-slate-900 focus:border-blue-600 focus:outline-none"
                    />
                    <button
                      type="button"
                      disabled={isSubmitting}
                      onClick={() => void handleVerifyWithCurrentPassword()}
                      className="min-h-[38px] rounded-lg bg-slate-900 px-3 text-xs font-semibold text-white hover:bg-slate-800 whitespace-nowrap"
                    >
                      Confirmar
                    </button>
                  </div>
                </div>
              )}

              {currentAuthUser && recoveryVerified && (
                <form
                  onSubmit={(e) => void handleApplyNewCredentials(e)}
                  className="space-y-3.5 border-t border-slate-200 pt-4"
                >
                  <div className="flex items-center gap-2 text-xs font-semibold text-slate-900">
                    <KeyRound className="h-4 w-4 text-blue-700" aria-hidden="true" />
                    <span>
                      {isSiteSurface
                        ? 'Definir nova senha da IA (Versão Site)'
                        : 'Definir nova senha e novo padrão da IA'}
                    </span>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label
                        htmlFor="auth-new-pass"
                        className="block text-xs font-medium text-slate-700"
                      >
                        {isSiteSurface ? 'Nova senha obrigatória' : 'Nova senha (opcional)'}
                      </label>
                      <input
                        id="auth-new-pass"
                        type="password"
                        minLength={6}
                        required={isSiteSurface}
                        value={newPasswordInput}
                        onChange={(e) => setNewPasswordInput(e.target.value)}
                        placeholder="Mínimo 6 caracteres"
                        className="mt-1 w-full min-h-[40px] rounded-lg border border-slate-200 bg-white px-3 text-sm text-slate-900 focus:border-blue-600 focus:outline-none"
                      />
                    </div>
                    <div>
                      <label
                        htmlFor="auth-new-pass-confirm"
                        className="block text-xs font-medium text-slate-700"
                      >
                        Confirmar nova senha
                      </label>
                      <input
                        id="auth-new-pass-confirm"
                        type="password"
                        minLength={6}
                        required={isSiteSurface}
                        value={confirmNewPasswordInput}
                        onChange={(e) => setConfirmNewPasswordInput(e.target.value)}
                        placeholder="Repita a nova senha"
                        className="mt-1 w-full min-h-[40px] rounded-lg border border-slate-200 bg-white px-3 text-sm text-slate-900 focus:border-blue-600 focus:outline-none"
                      />
                    </div>
                  </div>

                  {!isSiteSurface && (
                    <div>
                      <div className="mb-2 flex items-center justify-between">
                        <span className="text-xs font-medium text-slate-700">
                          Novo padrão da IA (opcional)
                        </span>
                        {newPatternNodes.length > 0 && (
                          <button
                            type="button"
                            onClick={() => {
                              setNewPatternNodes([]);
                              setNewPatternStatus('idle');
                            }}
                            className="inline-flex items-center gap-1 text-[11px] font-medium text-slate-600 hover:text-slate-900"
                          >
                            <RotateCcw className="h-3 w-3" aria-hidden="true" />
                            <span>Limpar desenho</span>
                          </button>
                        )}
                      </div>
                      <PatternLockPad
                        status={newPatternStatus}
                        disabled={isSubmitting}
                        onComplete={(nodes) => {
                          resetFeedback();
                          if (nodes.length < 4) {
                            setNewPatternStatus('error');
                            setAuthError({ message: 'O padrão precisa conectar pelo menos 4 pontos.' });
                            return;
                          }
                          setNewPatternNodes(nodes);
                          setNewPatternStatus('verified');
                        }}
                      />
                    </div>
                  )}

                  <button
                    type="submit"
                    disabled={isSubmitting}
                    className="flex w-full min-h-[42px] items-center justify-center rounded-lg bg-slate-900 px-4 text-sm font-semibold text-white hover:bg-slate-800 disabled:opacity-60"
                  >
                    {isSubmitting
                      ? 'Salvando alterações...'
                      : isSiteSurface
                        ? 'Salvar nova senha'
                        : 'Salvar nova senha e padrão'}
                  </button>
                </form>
              )}
            </div>
          )}

          {mode === 'complete-google' && (
            <form onSubmit={(e) => void handleCompleteGoogleSubmit(e)} className="space-y-3.5">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label htmlFor="cg-ainame" className="block text-xs font-medium text-slate-700">
                    Nome da IA
                  </label>
                  <input
                    id="cg-ainame"
                    type="text"
                    required
                    minLength={2}
                    value={aiName}
                    onChange={(e) => setAiName(e.target.value)}
                    placeholder="Ex.: IAI Magnos"
                    className="mt-1 w-full min-h-[40px] rounded-lg border border-slate-200 bg-white px-3 text-sm text-slate-900 focus:border-blue-600 focus:outline-none"
                  />
                </div>
                <div>
                  <label htmlFor="cg-fullname" className="block text-xs font-medium text-slate-700">
                    Responsável
                  </label>
                  <input
                    id="cg-fullname"
                    type="text"
                    required
                    minLength={2}
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    className="mt-1 w-full min-h-[40px] rounded-lg border border-slate-200 bg-white px-3 text-sm text-slate-900 focus:border-blue-600 focus:outline-none"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label htmlFor="cg-cpf" className="block text-xs font-medium text-slate-700">
                    CPF do Governo Federal (1 IA por CPF)
                  </label>
                  <input
                    id="cg-cpf"
                    type="text"
                    inputMode="numeric"
                    required
                    value={cpfInput}
                    onChange={(e) => setCpfInput(formatCpf(e.target.value))}
                    placeholder="000.000.000-00"
                    className="mt-1 w-full min-h-[40px] rounded-lg border border-slate-200 bg-white px-3 text-sm text-slate-900 tabular-nums focus:border-blue-600 focus:outline-none"
                  />
                </div>
                <div>
                  <label htmlFor="cg-phone" className="block text-xs font-medium text-slate-700">
                    Telefone de recuperação (opcional)
                  </label>
                  <input
                    id="cg-phone"
                    type="tel"
                    inputMode="tel"
                    value={recoveryPhoneInput}
                    onChange={(e) => setRecoveryPhoneInput(formatPhoneInput(e.target.value))}
                    placeholder="(11) 99999-8888"
                    className="mt-1 w-full min-h-[40px] rounded-lg border border-slate-200 bg-white px-3 text-sm text-slate-900 tabular-nums focus:border-blue-600 focus:outline-none"
                  />
                </div>
              </div>

              <FederalCpfPolicyBox cpfValue={cpfInput} compact />

              {!isSiteSurface ? (
                <div>
                  <span className="mb-2 block text-xs font-medium text-slate-700">
                    Desenhe o padrão de acesso desta conta
                  </span>
                  <div className="mb-2.5">
                    <UniquePatternPolicyBox
                      accountLabel={
                        aiName.trim() || fullName.trim() || googleUserRef?.displayName || 'Nova conta'
                      }
                      compact
                    />
                  </div>
                  <PatternLockPad
                    status={patternStatus}
                    disabled={isSubmitting}
                    onComplete={(nodes) => {
                      resetFeedback();
                      if (nodes.length < 4) {
                        setPatternStatus('error');
                        setAuthError({ message: 'Conecte pelo menos 4 pontos.' });
                        return;
                      }
                      setPatternNodes(nodes);
                      setPatternStatus('verified');
                    }}
                  />
                </div>
              ) : (
                <div className="rounded-lg border border-blue-200 bg-blue-50/70 p-3 text-xs text-blue-900">
                  Na Versão Site, o acesso usa sua conta conectada e senha, dispensando o desenho de padrão 3×3.
                </div>
              )}

              <button
                type="submit"
                disabled={isSubmitting}
                className="flex w-full min-h-[42px] items-center justify-center rounded-lg bg-slate-900 px-4 text-sm font-semibold text-white hover:bg-slate-800 disabled:opacity-60"
              >
                {isSubmitting ? 'Salvando...' : 'Concluir cadastro da IA'}
              </button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
