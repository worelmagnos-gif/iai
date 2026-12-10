import {
  AlertTriangle,
  Check,
  CheckCircle2,
  Copy,
  ExternalLink,
  Eye,
  EyeOff,
  FileText,
  Fingerprint,
  GitBranch,
  Globe,
  KeyRound,
  Lock,
  Mail,
  Monitor,
  Phone,
  RotateCcw,
  ShieldCheck,
  Smartphone,
  UserPlus,
} from 'lucide-react';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import type { ConfirmationResult, RecaptchaVerifier, User as FirebaseUser } from 'firebase/auth';
import type { AppSurfaceMode, UserPrivateDetails, UserProfile } from '../types';
import {
  enrollPlatformBiometric,
  generateSaltHex,
  hashAccessSecret,
  hashPattern,
  isPlatformBiometricsSupported,
  matchesCurrentAccountPattern,
  saveAccessLockConfig,
  type AccessLockConfig,
} from '../services/accessLockService';
import {
  changeIaPassword,
  confirmPhoneLinkOtp,
  confirmPhoneRecoveryOtp,
  connectGithubToCurrentIa,
  connectGoogleEmailToCurrentIa,
  createPhoneRecaptcha,
  getFirebaseAuthSettingsUrl,
  mapAuthError,
  reauthenticateViaCurrentPassword,
  reauthenticateViaGithub,
  reauthenticateViaGoogleEmail,
  saveConnectedEmailAddress,
  saveGithubHandleOnly,
  saveRecoveryPhoneNumber,
  sendPhoneLinkOtp,
  sendPhoneRecoveryOtp,
  updateIaPatternInCloud,
  type AuthActionError,
} from '../services/userService';
import { formatPhoneInput, maskPhoneDisplay } from '../utils/phone';
import type { AuthModalMode } from './AuthModal';
import { FederalCpfPolicyBox } from './FederalCpfPolicyBox';
import type { LegalDocTab } from './LegalDocsView';
import { PatternLockPad } from './PatternLockPad';
import { PWAInstallButton } from './PWAInstallButton';
import { UniquePatternPolicyBox } from './UniquePatternPolicyBox';

type SettingsMsgState = {
  type: 'ok' | 'err';
  text: string;
  consoleUrl?: string;
  consoleLabel?: string;
};

function toConsoleErrorMsg(err: unknown): SettingsMsgState {
  const mapped: AuthActionError = mapAuthError(err);
  if (mapped.isUnauthorizedDomain && mapped.consoleAuthSettingsUrl) {
    return {
      type: 'err',
      text: mapped.message,
      consoleUrl: mapped.consoleAuthSettingsUrl,
      consoleLabel: 'Abrir domínios autorizados no Firebase Console',
    };
  }
  if (mapped.isProviderDisabled && mapped.consoleProvidersUrl) {
    return {
      type: 'err',
      text: mapped.message,
      consoleUrl: mapped.consoleProvidersUrl,
      consoleLabel: 'Abrir provedores no Firebase Console',
    };
  }
  return { type: 'err', text: mapped.message };
}

interface SettingsViewProps {
  authUser: FirebaseUser | null;
  userProfile: UserProfile | null;
  privateDetails: UserPrivateDetails | null;
  lockConfig: AccessLockConfig | null;
  lockScopeKey: string;
  focusPatternSection?: boolean;
  onClearFocusPatternSection?: () => void;
  onUpdateLockConfig: (cfg: AccessLockConfig) => void;
  onUpdatePrivateDetails: (details: UserPrivateDetails) => void;
  onOpenAuthModal: (mode: AuthModalMode) => void;
  onLockApp: () => void;
  surfacePreference?: AppSurfaceMode;
  activeSurface?: 'site' | 'mobile';
  onChangeSurfacePreference?: (mode: AppSurfaceMode) => void;
  onOpenLegal?: (docTab?: LegalDocTab) => void;
  showRagButtonInChat?: boolean;
  onToggleShowRagButton?: (show: boolean) => void;
}

export function SettingsView({
  authUser,
  userProfile,
  privateDetails,
  lockConfig,
  lockScopeKey,
  focusPatternSection = false,
  onClearFocusPatternSection,
  onUpdateLockConfig,
  onUpdatePrivateDetails,
  onOpenAuthModal,
  onLockApp,
  surfacePreference = 'auto',
  activeSurface = 'site',
  onChangeSurfacePreference,
  onOpenLegal,
  showRagButtonInChat = true,
  onToggleShowRagButton,
}: SettingsViewProps) {
  const isSiteSurface = activeSurface === 'site';

  // Site access password state (Versão Site)
  const [siteLockPass, setSiteLockPass] = useState('');
  const [siteLockConfirm, setSiteLockConfirm] = useState('');
  const [showSiteLockPass, setShowSiteLockPass] = useState(false);
  const [siteLockMsg, setSiteLockMsg] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [isSavingSiteLock, setIsSavingSiteLock] = useState(false);

  // Pattern change state (Versão Mobile)
  const [patternStage, setPatternStage] = useState<'draw-1' | 'draw-2'>('draw-1');
  const [firstPattern, setFirstPattern] = useState<number[]>([]);
  const [confirmedPattern, setConfirmedPattern] = useState<number[]>([]);
  const [patternStatus, setPatternStatus] = useState<'idle' | 'error' | 'verified'>('idle');
  const [patternMsg, setPatternMsg] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [isSavingPattern, setIsSavingPattern] = useState(false);

  // Digital / biometrics state
  const [bioSupported, setBioSupported] = useState<boolean | null>(null);
  const [bioMsg, setBioMsg] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [isUpdatingBio, setIsUpdatingBio] = useState(false);

  // Password change state
  const [verifyMethod, setVerifyMethod] = useState<'password' | 'gmail' | 'phone' | 'github'>(
    'password'
  );
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmNewPassword, setConfirmNewPassword] = useState('');
  const [showPasswords, setShowPasswords] = useState(false);
  const [reauthConfirmed, setReauthConfirmed] = useState(false);
  const [passwordMsg, setPasswordMsg] = useState<SettingsMsgState | null>(null);
  const [isSavingPassword, setIsSavingPassword] = useState(false);

  // Phone OTP for password reauth
  const [passPhoneInput, setPassPhoneInput] = useState(privateDetails?.recoveryPhone ?? '');
  const [passOtpCode, setPassOtpCode] = useState('');
  const [passPhoneConfirm, setPassPhoneConfirm] = useState<ConfirmationResult | null>(null);

  // Gmail connection state
  const [emailInput, setEmailInput] = useState(privateDetails?.connectedEmail ?? '');
  const [emailMsg, setEmailMsg] = useState<SettingsMsgState | null>(null);
  const [isSavingEmail, setIsSavingEmail] = useState(false);

  // Recovery Phone link state
  const [phoneInput, setPhoneInput] = useState(privateDetails?.recoveryPhone ?? '');
  const [phoneOtpCode, setPhoneOtpCode] = useState('');
  const [phoneConfirmResult, setPhoneConfirmResult] = useState<ConfirmationResult | null>(null);
  const [pendingPhoneE164, setPendingPhoneE164] = useState('');
  const [phoneMsg, setPhoneMsg] = useState<SettingsMsgState | null>(null);
  const [isSavingPhone, setIsSavingPhone] = useState(false);

  // GitHub recovery connection state
  const [githubInput, setGithubInput] = useState(privateDetails?.connectedGithub ?? '');
  const [githubMsg, setGithubMsg] = useState<SettingsMsgState | null>(null);
  const [isSavingGithub, setIsSavingGithub] = useState(false);
  const [copiedDomain, setCopiedDomain] = useState<string | null>(null);
  const [customDomainInput, setCustomDomainInput] = useState('');
  const [customDomains, setCustomDomains] = useState<string[]>(() => {
    if (typeof window === 'undefined') return [];
    try {
      const raw = window.localStorage.getItem('iai_custom_auth_domains');
      const parsed = raw ? JSON.parse(raw) : [];
      return Array.isArray(parsed)
        ? parsed.filter((item): item is string => typeof item === 'string' && Boolean(item.trim()))
        : [];
    } catch {
      return [];
    }
  });

  const recaptchaRef = useRef<RecaptchaVerifier | null>(null);
  const patternSectionRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    if (!focusPatternSection) return;
    patternSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    onClearFocusPatternSection?.();
  }, [focusPatternSection, onClearFocusPatternSection]);

  useEffect(() => {
    setEmailInput(privateDetails?.connectedEmail ?? '');
    setGithubInput(privateDetails?.connectedGithub ?? '');
    if (privateDetails?.recoveryPhone) {
      setPhoneInput(formatPhoneInput(privateDetails.recoveryPhone));
      setPassPhoneInput(formatPhoneInput(privateDetails.recoveryPhone));
    }
  }, [
    privateDetails?.connectedEmail,
    privateDetails?.connectedGithub,
    privateDetails?.recoveryPhone,
  ]);

  useEffect(() => {
    let active = true;
    void isPlatformBiometricsSupported().then((supported) => {
      if (active) setBioSupported(supported);
    });
    return () => {
      active = false;
      if (recaptchaRef.current) {
        recaptchaRef.current.clear();
        recaptchaRef.current = null;
      }
    };
  }, []);

  const getRecaptcha = (): RecaptchaVerifier => {
    if (recaptchaRef.current) {
      recaptchaRef.current.clear();
      recaptchaRef.current = null;
    }
    const verifier = createPhoneRecaptcha('settings-phone-recaptcha');
    recaptchaRef.current = verifier;
    return verifier;
  };

  const resetPatternForm = () => {
    setPatternStage('draw-1');
    setFirstPattern([]);
    setConfirmedPattern([]);
    setPatternStatus('idle');
    setPatternMsg(null);
  };

  const handlePatternComplete = async (nodes: number[]) => {
    setPatternMsg(null);
    if (nodes.length < 4) {
      setPatternStatus('error');
      setPatternMsg({ type: 'err', text: 'Conecte pelo menos 4 pontos na grade.' });
      setTimeout(() => setPatternStatus('idle'), 500);
      return;
    }

    if (patternStage === 'draw-1') {
      const sameAsCurrent = await matchesCurrentAccountPattern(nodes, lockConfig);
      if (sameAsCurrent) {
        setPatternStatus('error');
        setPatternMsg({
          type: 'err',
          text: 'Você desenhou o padrão atual deste mesmo CPF. Para fazer um novo padrão, desenhe um caminho diferente.',
        });
        setTimeout(() => setPatternStatus('idle'), 700);
        return;
      }

      setFirstPattern(nodes);
      setPatternStatus('verified');
      setTimeout(() => {
        setPatternStatus('idle');
        setPatternStage('draw-2');
      }, 350);
      return;
    }

    const matches =
      nodes.length === firstPattern.length &&
      nodes.every((val, idx) => val === firstPattern[idx]);
    if (!matches) {
      setPatternStatus('error');
      setPatternMsg({
        type: 'err',
        text: 'Os dois desenhos não coincidem. Desenhe novamente para confirmar.',
      });
      setTimeout(() => setPatternStatus('idle'), 600);
      return;
    }

    setConfirmedPattern(nodes);
    setPatternStatus('verified');
  };

  const handleSaveNewPattern = async () => {
    if (confirmedPattern.length < 4) {
      setPatternMsg({ type: 'err', text: 'Desenhe e confirme o novo padrão antes de salvar.' });
      return;
    }

    setIsSavingPattern(true);
    setPatternMsg(null);
    try {
      const digitalMethod = lockConfig?.digitalMethod ?? 'pattern_only';
      const credentialId = lockConfig?.credentialId;

      if (authUser) {
        const updated = await updateIaPatternInCloud(
          authUser.uid,
          confirmedPattern,
          digitalMethod,
          credentialId
        );
        onUpdateLockConfig(updated);
        onUpdatePrivateDetails({
          ...privateDetails,
          patternHash: updated.patternHash,
          patternSalt: updated.patternSalt,
          digitalMethod: updated.digitalMethod,
          credentialId: updated.credentialId,
        });
      } else {
        const salt = generateSaltHex();
        const patternHash = await hashPattern(confirmedPattern, salt);
        const updated: AccessLockConfig = {
          enabled: true,
          patternHash,
          patternSalt: salt,
          digitalMethod,
          credentialId,
          updatedAt: new Date().toISOString(),
        };
        saveAccessLockConfig(updated, lockScopeKey);
        onUpdateLockConfig(updated);
      }

      resetPatternForm();
      setPatternMsg({ type: 'ok', text: 'Novo padrão salvo com sucesso.' });
    } catch (err) {
      setPatternMsg({ type: 'err', text: mapAuthError(err).message });
    } finally {
      setIsSavingPattern(false);
    }
  };

  const handleSaveSiteLockPassword = async (e: FormEvent) => {
    e.preventDefault();
    setSiteLockMsg(null);
    if (siteLockPass.length < 6) {
      setSiteLockMsg({
        type: 'err',
        text: 'A senha de acesso do Site deve ter no mínimo 6 caracteres.',
      });
      return;
    }
    if (siteLockPass !== siteLockConfirm) {
      setSiteLockMsg({
        type: 'err',
        text: 'As senhas informadas não conferem.',
      });
      return;
    }

    setIsSavingSiteLock(true);
    try {
      const salt = generateSaltHex();
      const passwordHash = await hashAccessSecret(siteLockPass, salt);
      const nextCfg: AccessLockConfig = {
        enabled: true,
        patternHash: lockConfig?.patternHash ?? '',
        patternSalt: lockConfig?.patternSalt ?? '',
        passwordHash,
        passwordSalt: salt,
        digitalMethod:
          lockConfig?.digitalMethod === 'webauthn' && lockConfig.credentialId
            ? 'webauthn'
            : 'password_only',
        credentialId: lockConfig?.credentialId,
        updatedAt: new Date().toISOString(),
      };
      saveAccessLockConfig(nextCfg, authUser?.uid || lockScopeKey);
      onUpdateLockConfig(nextCfg);
      setSiteLockPass('');
      setSiteLockConfirm('');
      setSiteLockMsg({
        type: 'ok',
        text: 'Senha obrigatória da Versão Site salva com sucesso.',
      });
    } finally {
      setIsSavingSiteLock(false);
    }
  };

  const handleToggleDigital = async () => {
    setBioMsg(null);
    if (!lockConfig?.patternHash || !lockConfig?.patternSalt) {
      setBioMsg({
        type: 'err',
        text: 'Defina e salve um padrão na grade antes de vincular a digital.',
      });
      return;
    }

    setIsUpdatingBio(true);
    try {
      const currentlyEnabled =
        lockConfig.digitalMethod === 'webauthn' && Boolean(lockConfig.credentialId);

      if (currentlyEnabled) {
        const nextCfg: AccessLockConfig = {
          ...lockConfig,
          digitalMethod: 'pattern_only',
          credentialId: undefined,
          updatedAt: new Date().toISOString(),
        };
        saveAccessLockConfig(nextCfg, authUser?.uid || lockScopeKey);
        onUpdateLockConfig(nextCfg);
        setBioMsg({ type: 'ok', text: 'Digital desativada. O acesso usará apenas o padrão.' });
        return;
      }

      const enroll = await enrollPlatformBiometric(
        userProfile?.aiName || userProfile?.fullName || 'IAI Magnos'
      );
      if (!enroll.ok || !enroll.credentialId) {
        setBioMsg({
          type: 'err',
          text:
            enroll.errorReason ||
            'A biometria não está disponível nesta janela ou dispositivo.',
        });
        return;
      }

      const nextCfg: AccessLockConfig = {
        ...lockConfig,
        digitalMethod: 'webauthn',
        credentialId: enroll.credentialId,
        updatedAt: new Date().toISOString(),
      };
      saveAccessLockConfig(nextCfg, authUser?.uid || lockScopeKey);
      onUpdateLockConfig(nextCfg);
      setBioMsg({ type: 'ok', text: 'Digital vinculada ao padrão com sucesso.' });
    } finally {
      setIsUpdatingBio(false);
    }
  };

  const handleConnectGmail = async () => {
    if (!authUser) return;
    setEmailMsg(null);
    setIsSavingEmail(true);
    try {
      const res = await connectGoogleEmailToCurrentIa();
      setEmailInput(res.connectedEmail);
      onUpdatePrivateDetails({
        ...privateDetails,
        connectedEmail: res.connectedEmail,
        emailVerifiedLinked: true,
      });
      setEmailMsg({
        type: 'ok',
        text: `Gmail ${res.connectedEmail} conectado e verificado nesta IA.`,
      });
    } catch (err) {
      setEmailMsg(toConsoleErrorMsg(err));
    } finally {
      setIsSavingEmail(false);
    }
  };

  const handleSaveEmail = async (e: FormEvent) => {
    e.preventDefault();
    if (!authUser) return;
    setEmailMsg(null);
    setIsSavingEmail(true);
    try {
      const saved = await saveConnectedEmailAddress(authUser.uid, emailInput);
      onUpdatePrivateDetails({
        ...privateDetails,
        connectedEmail: saved,
        emailVerifiedLinked: false,
      });
      setEmailMsg({ type: 'ok', text: `E-mail ${saved} salvo para esta IA.` });
    } catch (err) {
      setEmailMsg({ type: 'err', text: mapAuthError(err).message });
    } finally {
      setIsSavingEmail(false);
    }
  };

  const handleSendPhoneLinkSms = async () => {
    if (!authUser) return;
    setPhoneMsg(null);
    setIsSavingPhone(true);
    try {
      const verifier = getRecaptcha();
      const { confirmationResult, e164 } = await sendPhoneLinkOtp(phoneInput, verifier);
      setPhoneConfirmResult(confirmationResult);
      setPendingPhoneE164(e164);
      setPhoneMsg({
        type: 'ok',
        text: `Código SMS enviado para ${maskPhoneDisplay(e164)}. Digite os 6 dígitos abaixo.`,
      });
    } catch (err) {
      setPhoneMsg(toConsoleErrorMsg(err));
    } finally {
      setIsSavingPhone(false);
    }
  };

  const handleConfirmPhoneLinkSms = async () => {
    if (!authUser || !phoneConfirmResult) return;
    setPhoneMsg(null);
    setIsSavingPhone(true);
    try {
      const linkedE164 = await confirmPhoneLinkOtp(
        authUser.uid,
        phoneConfirmResult,
        phoneOtpCode,
        pendingPhoneE164
      );
      setPhoneConfirmResult(null);
      setPhoneOtpCode('');
      onUpdatePrivateDetails({
        ...privateDetails,
        recoveryPhone: linkedE164,
        phoneVerifiedLinked: true,
      });
      setPhoneMsg({
        type: 'ok',
        text: `Telefone ${maskPhoneDisplay(linkedE164)} verificado por SMS e conectado à recuperação.`,
      });
    } catch (err) {
      setPhoneMsg({ type: 'err', text: mapAuthError(err).message });
    } finally {
      setIsSavingPhone(false);
    }
  };

  const handleSavePhoneOnly = async () => {
    if (!authUser) return;
    setPhoneMsg(null);
    setIsSavingPhone(true);
    try {
      const e164 = await saveRecoveryPhoneNumber(authUser.uid, phoneInput);
      onUpdatePrivateDetails({
        ...privateDetails,
        recoveryPhone: e164,
        phoneVerifiedLinked: false,
      });
      setPhoneMsg({
        type: 'ok',
        text: `Telefone ${maskPhoneDisplay(e164)} salvo. Você também pode confirmar via SMS quando o provedor Telefone estiver ativo.`,
      });
    } catch (err) {
      setPhoneMsg({ type: 'err', text: mapAuthError(err).message });
    } finally {
      setIsSavingPhone(false);
    }
  };

  const handleVerifyGmailForPassword = async () => {
    if (!authUser) return;
    setPasswordMsg(null);
    setIsSavingPassword(true);
    try {
      const hasGoogle = authUser.providerData.some((p) => p.providerId === 'google.com');
      if (hasGoogle) {
        await reauthenticateViaGoogleEmail();
        setReauthConfirmed(true);
        setPasswordMsg({
          type: 'ok',
          text: 'Conexão Gmail confirmada. Digite a nova senha abaixo e salve.',
        });
      } else {
        const linked = await connectGoogleEmailToCurrentIa();
        setEmailInput(linked.connectedEmail);
        onUpdatePrivateDetails({
          ...privateDetails,
          connectedEmail: linked.connectedEmail,
          emailVerifiedLinked: true,
        });
        setReauthConfirmed(true);
        setPasswordMsg({
          type: 'ok',
          text: `Gmail ${linked.connectedEmail} conectado e confirmado. Defina sua nova senha.`,
        });
      }
    } catch (err) {
      setPasswordMsg(toConsoleErrorMsg(err));
    } finally {
      setIsSavingPassword(false);
    }
  };

  const handleSendPassPhoneSms = async () => {
    setPasswordMsg(null);
    setIsSavingPassword(true);
    try {
      const verifier = getRecaptcha();
      const { confirmationResult, e164 } = await sendPhoneRecoveryOtp(passPhoneInput, verifier);
      setPassPhoneConfirm(confirmationResult);
      setPasswordMsg({
        type: 'ok',
        text: `Código SMS enviado para ${maskPhoneDisplay(e164)}. Confirme os 6 dígitos.`,
      });
    } catch (err) {
      setPasswordMsg(toConsoleErrorMsg(err));
    } finally {
      setIsSavingPassword(false);
    }
  };

  const handleConfirmPassPhoneSms = async () => {
    if (!passPhoneConfirm) return;
    setPasswordMsg(null);
    setIsSavingPassword(true);
    try {
      await confirmPhoneRecoveryOtp(passPhoneConfirm, passOtpCode);
      setPassPhoneConfirm(null);
      setPassOtpCode('');
      setReauthConfirmed(true);
      setPasswordMsg({
        type: 'ok',
        text: 'Telefone confirmado via SMS. Agora digite e salve a nova senha.',
      });
    } catch (err) {
      setPasswordMsg({ type: 'err', text: mapAuthError(err).message });
    } finally {
      setIsSavingPassword(false);
    }
  };

  const handleConnectGithub = async () => {
    if (!authUser) return;
    setGithubMsg(null);
    setIsSavingGithub(true);
    try {
      const res = await connectGithubToCurrentIa();
      setGithubInput(res.connectedGithub);
      onUpdatePrivateDetails({
        ...privateDetails,
        connectedGithub: res.connectedGithub,
        githubVerifiedLinked: true,
      });
      setGithubMsg({
        type: 'ok',
        text: `GitHub ${res.connectedGithub} conectado e verificado como recuperador desta IA.`,
      });
    } catch (err) {
      setGithubMsg(toConsoleErrorMsg(err));
    } finally {
      setIsSavingGithub(false);
    }
  };

  const handleSaveGithubHandle = async () => {
    if (!authUser) return;
    setGithubMsg(null);
    setIsSavingGithub(true);
    try {
      const saved = await saveGithubHandleOnly(authUser.uid, githubInput);
      setGithubInput(saved);
      onUpdatePrivateDetails({
        ...privateDetails,
        connectedGithub: saved,
        githubVerifiedLinked: false,
      });
      setGithubMsg({
        type: 'ok',
        text: `GitHub ${saved} salvo. Vincule via OAuth GitHub quando o provedor estiver ativo no Firebase.`,
      });
    } catch (err) {
      setGithubMsg({ type: 'err', text: mapAuthError(err).message });
    } finally {
      setIsSavingGithub(false);
    }
  };

  const handleVerifyGithubForPassword = async () => {
    if (!authUser) return;
    setPasswordMsg(null);
    setIsSavingPassword(true);
    try {
      const hasGithub = authUser.providerData.some((p) => p.providerId === 'github.com');
      if (hasGithub) {
        await reauthenticateViaGithub();
        setReauthConfirmed(true);
        setPasswordMsg({
          type: 'ok',
          text: 'Recuperador GitHub confirmado. Digite a nova senha abaixo e salve.',
        });
      } else {
        const linked = await connectGithubToCurrentIa();
        setGithubInput(linked.connectedGithub);
        onUpdatePrivateDetails({
          ...privateDetails,
          connectedGithub: linked.connectedGithub,
          githubVerifiedLinked: true,
        });
        setReauthConfirmed(true);
        setPasswordMsg({
          type: 'ok',
          text: `GitHub ${linked.connectedGithub} conectado e confirmado. Defina sua nova senha.`,
        });
      }
    } catch (err) {
      setPasswordMsg(toConsoleErrorMsg(err));
    } finally {
      setIsSavingPassword(false);
    }
  };

  const handleSaveNewPassword = async (e: FormEvent) => {
    e.preventDefault();
    setPasswordMsg(null);
    if (!authUser) return;

    if (newPassword.length < 6) {
      setPasswordMsg({ type: 'err', text: 'A nova senha deve ter pelo menos 6 caracteres.' });
      return;
    }
    if (newPassword !== confirmNewPassword) {
      setPasswordMsg({ type: 'err', text: 'As novas senhas informadas não conferem.' });
      return;
    }

    setIsSavingPassword(true);
    try {
      if (verifyMethod === 'password') {
        if (!currentPassword) {
          setPasswordMsg({ type: 'err', text: 'Informe a senha atual para confirmar.' });
          setIsSavingPassword(false);
          return;
        }
        await reauthenticateViaCurrentPassword(currentPassword);
      } else if (!reauthConfirmed) {
        setPasswordMsg({
          type: 'err',
          text:
            verifyMethod === 'gmail'
              ? 'Confirme sua conta Gmail acima antes de salvar a nova senha.'
              : verifyMethod === 'github'
                ? 'Confirme seu recuperador GitHub acima antes de salvar a nova senha.'
                : 'Confirme o código SMS do telefone acima antes de salvar a nova senha.',
        });
        setIsSavingPassword(false);
        return;
      }

      await changeIaPassword(newPassword);
      setCurrentPassword('');
      setNewPassword('');
      setConfirmNewPassword('');
      setReauthConfirmed(false);
      setPasswordMsg({ type: 'ok', text: 'Senha da IA alterada com sucesso.' });
    } catch (err) {
      setPasswordMsg({ type: 'err', text: mapAuthError(err).message });
    } finally {
      setIsSavingPassword(false);
    }
  };

  const hasWebAuthnLinked =
    lockConfig?.digitalMethod === 'webauthn' && Boolean(lockConfig?.credentialId);
  const isGoogleLinked = Boolean(
    authUser?.providerData.some((p) => p.providerId === 'google.com')
  );
  const isPhoneLinked = Boolean(
    authUser?.providerData.some((p) => p.providerId === 'phone') ||
      privateDetails?.phoneVerifiedLinked
  );
  const isGithubLinked = Boolean(
    authUser?.providerData.some((p) => p.providerId === 'github.com') ||
      privateDetails?.githubVerifiedLinked
  );

  const DEV_APP_DOMAIN = 'ais-dev-24pzitto6hxdhjfzllr7ep-781905070963.us-west2.run.app';
  const SHARED_APP_DOMAIN = 'ais-pre-24pzitto6hxdhjfzllr7ep-781905070963.us-west2.run.app';
  const activeHost = typeof window !== 'undefined' ? window.location.hostname : '';
  const companionHost = activeHost.startsWith('ais-dev-')
    ? activeHost.replace(/^ais-dev-/, 'ais-pre-')
    : activeHost.startsWith('ais-pre-')
      ? activeHost.replace(/^ais-pre-/, 'ais-dev-')
      : '';
  const domainsToAuthorize = Array.from(
    new Set(
      [DEV_APP_DOMAIN, SHARED_APP_DOMAIN, activeHost, companionHost, ...customDomains].filter(
        (host) => Boolean(host)
      )
    )
  );
  const authSettingsUrl = getFirebaseAuthSettingsUrl();

  const handleCopyDomain = (domain: string) => {
    if (typeof navigator !== 'undefined' && navigator.clipboard) {
      void navigator.clipboard.writeText(domain).then(() => {
        setCopiedDomain(domain);
        window.setTimeout(() => {
          setCopiedDomain((prev) => (prev === domain ? null : prev));
        }, 2000);
      });
    }
  };

  const handleAddCustomDomain = (e: FormEvent) => {
    e.preventDefault();
    const cleaned = customDomainInput
      .trim()
      .toLowerCase()
      .replace(/^https?:\/\//, '')
      .replace(/\/.*$/, '');
    if (!cleaned || !/^[a-z0-9.-]+$/.test(cleaned)) return;
    setCustomDomains((prev) => {
      if (prev.includes(cleaned)) return prev;
      const next = [...prev, cleaned];
      try {
        window.localStorage.setItem('iai_custom_auth_domains', JSON.stringify(next));
      } catch {
        // Ignore storage errors
      }
      return next;
    });
    setCustomDomainInput('');
  };

  const handleRemoveCustomDomain = (domain: string) => {
    setCustomDomains((prev) => {
      const next = prev.filter((item) => item !== domain);
      try {
        window.localStorage.setItem('iai_custom_auth_domains', JSON.stringify(next));
      } catch {
        // Ignore storage errors
      }
      return next;
    });
  };

  return (
    <div className="h-full overflow-y-auto bg-slate-50 px-4 py-6 sm:px-8 sm:py-8">
      <div id="settings-phone-recaptcha" />
      <div className="mx-auto max-w-5xl">
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-200 pb-5">
          <div>
            <h1 className="text-xl sm:text-2xl font-semibold tracking-tight text-slate-900">
              {isSiteSurface
                ? 'Configurações de Segurança e Senha (Versão Site)'
                : 'Configurações Padrões e Segurança'}
            </h1>
            <p className="mt-1 text-sm text-slate-500">
              {isSiteSurface
                ? 'Na Versão Site o acesso exige senha obrigatória (desenho de padrão 3×3 desnecessário). Gerencie também Gmail, telefone e GitHub.'
                : 'Crie um novo padrão único para esta conta, altere a senha e gerencie Gmail, telefone e GitHub.'}
            </p>
          </div>
          <button
            type="button"
            onClick={onLockApp}
            className="inline-flex min-h-[40px] items-center gap-2 rounded-lg bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800 whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-blue-600"
          >
            <Lock className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Bloquear app agora</span>
          </button>
        </div>

        {(onChangeSurfacePreference || onOpenLegal || onToggleShowRagButton) && (
          <section className="mt-6 rounded-xl border border-slate-200 bg-white p-5 space-y-4">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <h2 className="text-sm font-semibold text-slate-900">
                  Organização de Versão Mobile e Versão Site + Documentação Google
                </h2>
                <p className="mt-0.5 text-xs text-slate-500">
                  Alterne entre o aplicativo móvel (barra inferior ergonômica e PWA instalável) e o portal web completo para desktop, ou consulte os documentos oficiais exigidos pelo Google.
                </p>
              </div>
              <PWAInstallButton />
            </div>

            {onChangeSurfacePreference && (
              <div className="flex flex-wrap items-center gap-2">
                {(
                  [
                    {
                      id: 'auto',
                      label: `Automático (${activeSurface === 'mobile' ? 'Mobile ativo' : 'Site ativo'})`,
                    },
                    { id: 'site', label: 'Versão Site (Desktop Web)' },
                    { id: 'mobile', label: 'Versão Mobile (App Touch)' },
                  ] as const
                ).map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => onChangeSurfacePreference(opt.id)}
                    className={`inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                      surfacePreference === opt.id
                        ? 'border-blue-700 bg-blue-700 text-white'
                        : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100'
                    }`}
                  >
                    {opt.id === 'mobile' ? (
                      <Smartphone className="h-3.5 w-3.5" aria-hidden="true" />
                    ) : (
                      <Monitor className="h-3.5 w-3.5" aria-hidden="true" />
                    )}
                    <span>{opt.label}</span>
                  </button>
                ))}
              </div>
            )}

            {onToggleShowRagButton && (
              <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-3">
                <div>
                  <p className="text-xs font-semibold text-slate-900">
                    Botão Agentes RAG na barra de Conversas
                  </p>
                  <p className="mt-0.5 text-[11px] text-slate-500">
                    Ative ou oculte o botão rápido de Agentes RAG e API no topo das conversas e do chatbot.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => onToggleShowRagButton(!showRagButtonInChat)}
                  aria-pressed={showRagButtonInChat}
                  className={`inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                    showRagButtonInChat
                      ? 'border-blue-700 bg-blue-700 text-white hover:bg-blue-800'
                      : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100'
                  }`}
                >
                  {showRagButtonInChat ? (
                    <>
                      <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Botão Agentes RAG: Ativo (Clique para ocultar)</span>
                    </>
                  ) : (
                    <>
                      <EyeOff className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Botão Agentes RAG: Oculto (Clique para ativar)</span>
                    </>
                  )}
                </button>
              </div>
            )}

            {onOpenLegal && (
              <div className="flex flex-wrap items-center gap-2 border-t border-slate-100 pt-3">
                <button
                  type="button"
                  onClick={() => onOpenLegal('privacidade')}
                  className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-3 text-xs font-medium text-slate-800 hover:bg-slate-100"
                >
                  <ShieldCheck className="h-3.5 w-3.5 text-blue-700" aria-hidden="true" />
                  <span>Política de Privacidade</span>
                </button>
                <button
                  type="button"
                  onClick={() => onOpenLegal('termos')}
                  className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-3 text-xs font-medium text-slate-800 hover:bg-slate-100"
                >
                  <FileText className="h-3.5 w-3.5 text-blue-700" aria-hidden="true" />
                  <span>Termos de Uso</span>
                </button>
                <button
                  type="button"
                  onClick={() => onOpenLegal('google')}
                  className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-blue-200 bg-blue-50 px-3 text-xs font-semibold text-blue-800 hover:bg-blue-100"
                >
                  <Globe className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Documentação Google (OAuth, Maps e Play)</span>
                </button>
              </div>
            )}
          </section>
        )}

        <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-12 items-start">
          {/* Coluna Esquerda: Senha do Site (Versão Site) ou Padrão e Digital (Versão Mobile) */}
          <div className="space-y-5 lg:col-span-6">
            {isSiteSurface ? (
              <section
                ref={patternSectionRef}
                id="config-padrao-unico"
                className="rounded-xl border border-slate-200 bg-white p-5 space-y-4"
              >
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <h2 className="text-sm font-semibold text-slate-900">
                      Senha Obrigatória de Acesso — Versão Site
                    </h2>
                    <p className="mt-0.5 text-xs text-slate-500 tabular-nums">
                      {userProfile
                        ? `${userProfile.aiName || userProfile.fullName} · ${userProfile.cpfMasked}`
                        : 'Sessão local neste navegador'}
                    </p>
                  </div>
                  <Lock className="h-4 w-4 shrink-0 text-blue-700" aria-hidden="true" />
                </div>

                <div className="rounded-lg border border-blue-200 bg-blue-50/70 p-3 text-xs leading-relaxed text-blue-950">
                  <div className="font-semibold text-blue-900">
                    {lockConfig?.passwordHash
                      ? 'Senha de bloqueio do Site ativa'
                      : 'Defina uma senha de bloqueio para este navegador'}
                  </div>
                  <p className="mt-0.5 text-blue-800">
                    Na Versão Site, o desbloqueio e o cadastro exigem senha. O desenho de padrão 3×3 é dispensado no portal web e fica disponível apenas na Versão Mobile.
                  </p>
                </div>

                {siteLockMsg && (
                  <div
                    role={siteLockMsg.type === 'err' ? 'alert' : 'status'}
                    className={`flex items-start gap-2 rounded-lg border p-3 text-xs ${
                      siteLockMsg.type === 'ok'
                        ? 'border-emerald-200 bg-emerald-50 text-emerald-950'
                        : 'border-amber-200 bg-amber-50 text-amber-950'
                    }`}
                  >
                    {siteLockMsg.type === 'ok' ? (
                      <CheckCircle2
                        className="mt-0.5 h-4 w-4 shrink-0 text-emerald-700"
                        aria-hidden="true"
                      />
                    ) : (
                      <AlertTriangle
                        className="mt-0.5 h-4 w-4 shrink-0 text-amber-700"
                        aria-hidden="true"
                      />
                    )}
                    <span>{siteLockMsg.text}</span>
                  </div>
                )}

                <form onSubmit={(e) => void handleSaveSiteLockPassword(e)} className="space-y-3">
                  <div>
                    <div className="flex items-center justify-between">
                      <label
                        htmlFor="cfg-site-lock-pass"
                        className="block text-xs font-medium text-slate-700"
                      >
                        {lockConfig?.passwordHash
                          ? 'Nova senha de bloqueio do Site'
                          : 'Senha obrigatória do Site (mín. 6 caracteres)'}
                      </label>
                      <button
                        type="button"
                        onClick={() => setShowSiteLockPass((prev) => !prev)}
                        className="inline-flex items-center gap-1 text-[11px] font-medium text-slate-500 hover:text-slate-900"
                      >
                        {showSiteLockPass ? (
                          <>
                            <EyeOff className="h-3 w-3" aria-hidden="true" />
                            <span>Ocultar</span>
                          </>
                        ) : (
                          <>
                            <Eye className="h-3 w-3" aria-hidden="true" />
                            <span>Mostrar</span>
                          </>
                        )}
                      </button>
                    </div>
                    <input
                      id="cfg-site-lock-pass"
                      type={showSiteLockPass ? 'text' : 'password'}
                      autoComplete="new-password"
                      required
                      minLength={6}
                      value={siteLockPass}
                      onChange={(e) => setSiteLockPass(e.target.value)}
                      placeholder="Mínimo 6 caracteres"
                      className="mt-1 w-full min-h-[40px] rounded-lg border border-slate-200 bg-slate-50 px-3 text-sm text-slate-900 focus:border-blue-600 focus:bg-white focus:outline-none"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="cfg-site-lock-confirm"
                      className="block text-xs font-medium text-slate-700"
                    >
                      Confirmar senha do Site
                    </label>
                    <input
                      id="cfg-site-lock-confirm"
                      type={showSiteLockPass ? 'text' : 'password'}
                      autoComplete="new-password"
                      required
                      minLength={6}
                      value={siteLockConfirm}
                      onChange={(e) => setSiteLockConfirm(e.target.value)}
                      placeholder="Repita a senha"
                      className="mt-1 w-full min-h-[40px] rounded-lg border border-slate-200 bg-slate-50 px-3 text-sm text-slate-900 focus:border-blue-600 focus:bg-white focus:outline-none"
                    />
                  </div>

                  <button
                    type="submit"
                    disabled={isSavingSiteLock}
                    className="flex w-full min-h-[40px] items-center justify-center gap-2 rounded-lg bg-slate-900 px-4 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-50"
                  >
                    <KeyRound className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>
                      {isSavingSiteLock
                        ? 'Salvando senha...'
                        : lockConfig?.passwordHash
                          ? 'Atualizar senha do Site'
                          : 'Salvar senha obrigatória do Site'}
                    </span>
                  </button>
                </form>
              </section>
            ) : (
              <>
                <section
                  ref={patternSectionRef}
                  id="config-padrao-unico"
                  className="rounded-xl border border-slate-200 bg-white p-5 space-y-4"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <h2 className="text-sm font-semibold text-slate-900">
                        Configurações Padrões — Novo Padrão Único da Conta (Grade 3×3)
                      </h2>
                      <p className="mt-0.5 text-xs text-slate-500 tabular-nums">
                        {userProfile
                          ? `${userProfile.aiName || userProfile.fullName} · ${userProfile.cpfMasked}`
                          : 'Sessão local neste dispositivo'}
                      </p>
                    </div>
                    <ShieldCheck className="h-4 w-4 shrink-0 text-blue-700" aria-hidden="true" />
                  </div>

                  <UniquePatternPolicyBox
                    accountLabel={
                      userProfile
                        ? `${userProfile.aiName || userProfile.fullName} · ${userProfile.cpfMasked}`
                        : 'Sessão local neste dispositivo'
                    }
                    lockConfig={lockConfig}
                    insideDefaultSettings
                    compact
                  />

                  {patternMsg && (
                    <div
                      role={patternMsg.type === 'err' ? 'alert' : 'status'}
                      className={`flex items-start gap-2 rounded-lg border p-3 text-xs ${
                        patternMsg.type === 'ok'
                          ? 'border-emerald-200 bg-emerald-50 text-emerald-950'
                          : 'border-amber-200 bg-amber-50 text-amber-950'
                      }`}
                    >
                      {patternMsg.type === 'ok' ? (
                        <CheckCircle2
                          className="mt-0.5 h-4 w-4 shrink-0 text-emerald-700"
                          aria-hidden="true"
                        />
                      ) : (
                        <AlertTriangle
                          className="mt-0.5 h-4 w-4 shrink-0 text-amber-700"
                          aria-hidden="true"
                        />
                      )}
                      <span>{patternMsg.text}</span>
                    </div>
                  )}

                  <div className="text-center">
                    <p className="text-xs font-medium text-slate-700">
                      {confirmedPattern.length >= 4
                        ? 'Novo padrão confirmado. Clique em Salvar novo padrão.'
                        : patternStage === 'draw-1'
                          ? '1. Desenhe o novo padrão desta conta/CPF (mínimo 4 pontos)'
                          : '2. Desenhe novamente para confirmar o novo padrão'}
                    </p>
                  </div>

                  <PatternLockPad
                    status={patternStatus}
                    disabled={isSavingPattern}
                    onComplete={(nodes) => void handlePatternComplete(nodes)}
                  />

                  <div className="flex items-center gap-2.5 pt-1">
                    <button
                      type="button"
                      onClick={resetPatternForm}
                      className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                    >
                      <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Limpar</span>
                    </button>
                    <button
                      type="button"
                      disabled={confirmedPattern.length < 4 || isSavingPattern}
                      onClick={() => void handleSaveNewPattern()}
                      className="flex-1 min-h-[40px] items-center justify-center rounded-lg bg-slate-900 px-4 text-xs font-semibold text-white hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      {isSavingPattern ? 'Salvando padrão...' : 'Salvar novo padrão'}
                    </button>
                  </div>
                </section>

                <section className="rounded-xl border border-slate-200 bg-white p-5 space-y-3">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <h2 className="text-sm font-semibold text-slate-900">
                        Biometria / Digital (quando disponível)
                      </h2>
                      <p className="mt-0.5 text-xs text-slate-500">
                        {bioSupported === false
                          ? 'Leitor biométrico não detectado nesta janela/dispositivo.'
                          : hasWebAuthnLinked
                            ? 'Digital vinculada ao padrão atual.'
                            : 'Opcional: combine sua digital com o padrão para abrir o app.'}
                      </p>
                    </div>
                    <Fingerprint className="h-4 w-4 shrink-0 text-blue-700" aria-hidden="true" />
                  </div>

                  {bioMsg && (
                    <div
                      role={bioMsg.type === 'err' ? 'alert' : 'status'}
                      className={`rounded-lg border p-3 text-xs ${
                        bioMsg.type === 'ok'
                          ? 'border-emerald-200 bg-emerald-50 text-emerald-950'
                          : 'border-amber-200 bg-amber-50 text-amber-950'
                      }`}
                    >
                      {bioMsg.text}
                    </div>
                  )}

                  <button
                    type="button"
                    disabled={isUpdatingBio || (bioSupported === false && !hasWebAuthnLinked)}
                    onClick={() => void handleToggleDigital()}
                    className="flex w-full min-h-[40px] items-center justify-center gap-2 rounded-lg border border-slate-200 bg-slate-50 px-4 text-xs font-semibold text-slate-800 hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    <Fingerprint className="h-4 w-4 text-blue-700" aria-hidden="true" />
                    <span>
                      {isUpdatingBio
                        ? 'Processando...'
                        : hasWebAuthnLinked
                          ? 'Desativar Digital'
                          : 'Vincular Digital deste dispositivo'}
                    </span>
                  </button>
                </section>
              </>
            )}

            <section className="rounded-xl border border-slate-200 bg-white p-5 space-y-3">
              <div>
                <h2 className="text-sm font-semibold text-slate-900">
                  Identidade Única por CPF (Governo Federal)
                </h2>
                <p className="mt-0.5 text-xs text-slate-500">
                  Cada CPF emitido pelo Governo Federal dá direito a exatamente uma IA cadastrada.
                </p>
              </div>
              <FederalCpfPolicyBox
                cpfMasked={userProfile?.cpfMasked}
                aiName={userProfile?.aiName || userProfile?.fullName}
              />
            </section>
          </div>

          {/* Coluna Direita: Gmail, Telefone e Senha */}
          <div className="space-y-5 lg:col-span-6">
            {authUser && userProfile ? (
              <>
                <section className="rounded-xl border border-slate-200 bg-white p-5 space-y-4">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <h2 className="text-sm font-semibold text-slate-900">
                        Conexão via Gmail e Recuperação por Telefone
                      </h2>
                      <p className="mt-0.5 text-xs text-slate-500">
                        {isGoogleLinked
                          ? `Gmail conectado: ${privateDetails?.connectedEmail || authUser.email}`
                          : 'Conecte um Gmail e um telefone com DDD para recuperar sua conta.'}
                      </p>
                    </div>
                    <Mail className="h-4 w-4 shrink-0 text-blue-700" aria-hidden="true" />
                  </div>

                  {emailMsg && (
                    <div
                      role={emailMsg.type === 'err' ? 'alert' : 'status'}
                      className={`rounded-lg border p-3 text-xs leading-relaxed ${
                        emailMsg.type === 'ok'
                          ? 'border-emerald-200 bg-emerald-50 text-emerald-950'
                          : 'border-amber-200 bg-amber-50 text-amber-950'
                      }`}
                    >
                      <p>{emailMsg.text}</p>
                      {emailMsg.consoleUrl && (
                        <a
                          href={emailMsg.consoleUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="mt-1.5 inline-flex items-center gap-1 font-semibold text-blue-700 underline"
                        >
                          <span>
                            {emailMsg.consoleLabel || 'Abrir configurações no Firebase Console'}
                          </span>
                          <ExternalLink className="h-3 w-3" aria-hidden="true" />
                        </a>
                      )}
                    </div>
                  )}

                  <button
                    type="button"
                    disabled={isSavingEmail}
                    onClick={() => void handleConnectGmail()}
                    className="flex w-full min-h-[42px] items-center justify-center gap-2 rounded-lg border border-blue-200 bg-blue-50 px-4 text-xs font-semibold text-blue-800 hover:bg-blue-100 disabled:opacity-60"
                  >
                    <Mail className="h-4 w-4" aria-hidden="true" />
                    <span>
                      {isGoogleLinked ? 'Gmail conectado via Google' : 'Conectar conta via Gmail'}
                    </span>
                  </button>

                  <form onSubmit={(e) => void handleSaveEmail(e)} className="flex gap-2">
                    <input
                      type="email"
                      value={emailInput}
                      onChange={(e) => setEmailInput(e.target.value)}
                      placeholder="seuemail@gmail.com"
                      className="flex-1 min-h-[40px] rounded-lg border border-slate-200 bg-slate-50 px-3 text-xs text-slate-900 focus:border-blue-600 focus:bg-white focus:outline-none"
                    />
                    <button
                      type="submit"
                      disabled={isSavingEmail}
                      className="min-h-[40px] rounded-lg border border-slate-200 bg-white px-3.5 text-xs font-semibold text-slate-800 hover:bg-slate-50 whitespace-nowrap"
                    >
                      Salvar Gmail
                    </button>
                  </form>

                  <div className="border-t border-slate-100 pt-4 space-y-3">
                    <div className="flex items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-900">
                        <Phone className="h-3.5 w-3.5 text-blue-700" aria-hidden="true" />
                        <span>Telefone de recuperação (SMS)</span>
                      </span>
                      <span className="text-[11px] text-slate-500 tabular-nums">
                        {isPhoneLinked
                          ? `Verificado · ${maskPhoneDisplay(privateDetails?.recoveryPhone ?? '')}`
                          : privateDetails?.recoveryPhone
                            ? `Salvo · ${maskPhoneDisplay(privateDetails.recoveryPhone)}`
                            : 'Não configurado'}
                      </span>
                    </div>

                    {phoneMsg && (
                      <div
                        role={phoneMsg.type === 'err' ? 'alert' : 'status'}
                        className={`rounded-lg border p-3 text-xs leading-relaxed ${
                          phoneMsg.type === 'ok'
                            ? 'border-emerald-200 bg-emerald-50 text-emerald-950'
                            : 'border-amber-200 bg-amber-50 text-amber-950'
                        }`}
                      >
                        <p>{phoneMsg.text}</p>
                        {phoneMsg.consoleUrl && (
                          <a
                            href={phoneMsg.consoleUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="mt-1.5 inline-flex items-center gap-1 font-semibold text-blue-700 underline"
                          >
                            <span>
                              {phoneMsg.consoleLabel || 'Ativar Telefone no Firebase Console'}
                            </span>
                            <ExternalLink className="h-3 w-3" aria-hidden="true" />
                          </a>
                        )}
                      </div>
                    )}

                    <div className="flex gap-2">
                      <input
                        type="tel"
                        inputMode="tel"
                        value={phoneInput}
                        onChange={(e) => setPhoneInput(formatPhoneInput(e.target.value))}
                        placeholder="(11) 99999-8888"
                        className="flex-1 min-h-[40px] rounded-lg border border-slate-200 bg-slate-50 px-3 text-xs text-slate-900 tabular-nums focus:border-blue-600 focus:bg-white focus:outline-none"
                      />
                      <button
                        type="button"
                        disabled={isSavingPhone}
                        onClick={() => void handleSavePhoneOnly()}
                        className="min-h-[40px] rounded-lg border border-slate-200 bg-white px-3 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
                      >
                        Salvar número
                      </button>
                    </div>

                    <button
                      type="button"
                      disabled={isSavingPhone}
                      onClick={() => void handleSendPhoneLinkSms()}
                      className="flex w-full min-h-[40px] items-center justify-center gap-2 rounded-lg bg-slate-900 px-4 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-60"
                    >
                      <Phone className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>
                        {isSavingPhone ? 'Enviando SMS...' : 'Verificar telefone via código SMS'}
                      </span>
                    </button>

                    {phoneConfirmResult && (
                      <div className="flex gap-2 pt-1">
                        <input
                          type="text"
                          inputMode="numeric"
                          maxLength={6}
                          value={phoneOtpCode}
                          onChange={(e) => setPhoneOtpCode(e.target.value.replace(/\D/g, ''))}
                          placeholder="Código SMS (6 dígitos)"
                          className="flex-1 min-h-[40px] rounded-lg border border-slate-200 bg-white px-3 text-xs text-slate-900 tabular-nums focus:border-blue-600 focus:outline-none"
                        />
                        <button
                          type="button"
                          disabled={isSavingPhone}
                          onClick={() => void handleConfirmPhoneLinkSms()}
                          className="min-h-[40px] rounded-lg bg-emerald-700 px-4 text-xs font-semibold text-white hover:bg-emerald-800"
                        >
                          Confirmar código
                        </button>
                      </div>
                    )}
                  </div>

                  <div className="border-t border-slate-100 pt-4 space-y-3">
                    <div className="flex items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-900">
                        <GitBranch className="h-3.5 w-3.5 text-blue-700" aria-hidden="true" />
                        <span>Recuperador GitHub</span>
                      </span>
                      <span className="text-[11px] text-slate-500">
                        {isGithubLinked
                          ? `Verificado · ${privateDetails?.connectedGithub || 'GitHub'}`
                          : privateDetails?.connectedGithub
                            ? `Salvo · ${privateDetails.connectedGithub}`
                            : 'Não configurado'}
                      </span>
                    </div>

                    {githubMsg && (
                      <div
                        role={githubMsg.type === 'err' ? 'alert' : 'status'}
                        className={`rounded-lg border p-3 text-xs leading-relaxed ${
                          githubMsg.type === 'ok'
                            ? 'border-emerald-200 bg-emerald-50 text-emerald-950'
                            : 'border-amber-200 bg-amber-50 text-amber-950'
                        }`}
                      >
                        <p>{githubMsg.text}</p>
                        {githubMsg.consoleUrl && (
                          <a
                            href={githubMsg.consoleUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="mt-1.5 inline-flex items-center gap-1 font-semibold text-blue-700 underline"
                          >
                            <span>
                              {githubMsg.consoleLabel || 'Ativar GitHub no Firebase Console'}
                            </span>
                            <ExternalLink className="h-3 w-3" aria-hidden="true" />
                          </a>
                        )}
                      </div>
                    )}

                    <button
                      type="button"
                      disabled={isSavingGithub}
                      onClick={() => void handleConnectGithub()}
                      className="flex w-full min-h-[40px] items-center justify-center gap-2 rounded-lg bg-slate-900 px-4 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-60"
                    >
                      <GitBranch className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>
                        {isGithubLinked
                          ? 'GitHub conectado como recuperador'
                          : 'Conectar GitHub como recuperador'}
                      </span>
                    </button>

                    <div className="flex gap-2">
                      <input
                        type="text"
                        value={githubInput}
                        onChange={(e) => setGithubInput(e.target.value)}
                        placeholder="@seuusuario-github"
                        className="flex-1 min-h-[40px] rounded-lg border border-slate-200 bg-slate-50 px-3 text-xs text-slate-900 focus:border-blue-600 focus:bg-white focus:outline-none"
                      />
                      <button
                        type="button"
                        disabled={isSavingGithub}
                        onClick={() => void handleSaveGithubHandle()}
                        className="min-h-[40px] rounded-lg border border-slate-200 bg-white px-3 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
                      >
                        Salvar GitHub
                      </button>
                    </div>
                  </div>
                </section>

                <section className="rounded-xl border border-slate-200 bg-white p-5 space-y-4">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <h2 className="text-sm font-semibold text-slate-900">Alterar Senha da IA</h2>
                      <p className="mt-0.5 text-xs text-slate-500 tabular-nums">
                        Conta: {userProfile.aiName || userProfile.fullName} ·{' '}
                        {userProfile.cpfMasked}
                      </p>
                    </div>
                    <KeyRound className="h-4 w-4 shrink-0 text-blue-700" aria-hidden="true" />
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-1 rounded-lg bg-slate-100 p-1">
                    <button
                      type="button"
                      onClick={() => {
                        setVerifyMethod('password');
                        setReauthConfirmed(false);
                        setPasswordMsg(null);
                      }}
                      className={`min-h-[36px] rounded-md px-2 text-xs font-semibold transition-colors ${
                        verifyMethod === 'password'
                          ? 'bg-white text-slate-900 shadow-sm'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      Senha atual
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setVerifyMethod('gmail');
                        setReauthConfirmed(false);
                        setPasswordMsg(null);
                      }}
                      className={`min-h-[36px] rounded-md px-2 text-xs font-semibold transition-colors ${
                        verifyMethod === 'gmail'
                          ? 'bg-white text-slate-900 shadow-sm'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      Gmail
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setVerifyMethod('phone');
                        setReauthConfirmed(false);
                        setPasswordMsg(null);
                      }}
                      className={`min-h-[36px] rounded-md px-2 text-xs font-semibold transition-colors ${
                        verifyMethod === 'phone'
                          ? 'bg-white text-slate-900 shadow-sm'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      Telefone
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setVerifyMethod('github');
                        setReauthConfirmed(false);
                        setPasswordMsg(null);
                      }}
                      className={`min-h-[36px] rounded-md px-2 text-xs font-semibold transition-colors ${
                        verifyMethod === 'github'
                          ? 'bg-white text-slate-900 shadow-sm'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      GitHub
                    </button>
                  </div>

                  {passwordMsg && (
                    <div
                      role={passwordMsg.type === 'err' ? 'alert' : 'status'}
                      className={`rounded-lg border p-3 text-xs leading-relaxed ${
                        passwordMsg.type === 'ok'
                          ? 'border-emerald-200 bg-emerald-50 text-emerald-950'
                          : 'border-amber-200 bg-amber-50 text-amber-950'
                      }`}
                    >
                      <p>{passwordMsg.text}</p>
                      {passwordMsg.consoleUrl && (
                        <a
                          href={passwordMsg.consoleUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="mt-1.5 inline-flex items-center gap-1 font-semibold text-blue-700 underline"
                        >
                          <span>
                            {passwordMsg.consoleLabel || 'Abrir provedores no Firebase Console'}
                          </span>
                          <ExternalLink className="h-3 w-3" aria-hidden="true" />
                        </a>
                      )}
                    </div>
                  )}

                  <form onSubmit={(e) => void handleSaveNewPassword(e)} className="space-y-3.5">
                    {verifyMethod === 'password' && (
                      <div>
                        <label
                          htmlFor="cfg-cur-pass"
                          className="block text-xs font-medium text-slate-700"
                        >
                          Senha atual
                        </label>
                        <input
                          id="cfg-cur-pass"
                          type={showPasswords ? 'text' : 'password'}
                          autoComplete="current-password"
                          value={currentPassword}
                          onChange={(e) => setCurrentPassword(e.target.value)}
                          placeholder="Digite a senha atual da IA"
                          className="mt-1 w-full min-h-[40px] rounded-lg border border-slate-200 bg-slate-50 px-3 text-sm text-slate-900 focus:border-blue-600 focus:bg-white focus:outline-none"
                        />
                      </div>
                    )}

                    {verifyMethod === 'gmail' && (
                      <div className="rounded-lg border border-slate-200 bg-slate-50 p-3 space-y-2">
                        <div className="text-xs text-slate-600">
                          {reauthConfirmed
                            ? 'Conexão via Gmail confirmada.'
                            : 'Confirme sua conexão via Gmail antes de salvar a nova senha.'}
                        </div>
                        <button
                          type="button"
                          disabled={isSavingPassword}
                          onClick={() => void handleVerifyGmailForPassword()}
                          className="flex w-full min-h-[38px] items-center justify-center gap-2 rounded-lg border border-blue-200 bg-white px-3 text-xs font-semibold text-blue-800 hover:bg-blue-50"
                        >
                          <Mail className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>
                            {reauthConfirmed ? 'Gmail confirmado' : 'Confirmar via Gmail'}
                          </span>
                        </button>
                      </div>
                    )}

                    {verifyMethod === 'phone' && (
                      <div className="rounded-lg border border-slate-200 bg-slate-50 p-3 space-y-2.5">
                        <div className="flex gap-2">
                          <input
                            type="tel"
                            inputMode="tel"
                            value={passPhoneInput}
                            onChange={(e) => setPassPhoneInput(formatPhoneInput(e.target.value))}
                            placeholder="(11) 99999-8888"
                            className="flex-1 min-h-[38px] rounded-lg border border-slate-200 bg-white px-3 text-xs text-slate-900 tabular-nums focus:border-blue-600 focus:outline-none"
                          />
                          <button
                            type="button"
                            disabled={isSavingPassword}
                            onClick={() => void handleSendPassPhoneSms()}
                            className="min-h-[38px] rounded-lg bg-slate-900 px-3 text-xs font-semibold text-white hover:bg-slate-800 whitespace-nowrap"
                          >
                            Enviar SMS
                          </button>
                        </div>
                        {passPhoneConfirm && (
                          <div className="flex gap-2">
                            <input
                              type="text"
                              inputMode="numeric"
                              maxLength={6}
                              value={passOtpCode}
                              onChange={(e) => setPassOtpCode(e.target.value.replace(/\D/g, ''))}
                              placeholder="Código SMS"
                              className="flex-1 min-h-[38px] rounded-lg border border-slate-200 bg-white px-3 text-xs text-slate-900 tabular-nums focus:border-blue-600 focus:outline-none"
                            />
                            <button
                              type="button"
                              disabled={isSavingPassword}
                              onClick={() => void handleConfirmPassPhoneSms()}
                              className="min-h-[38px] rounded-lg bg-emerald-700 px-3 text-xs font-semibold text-white hover:bg-emerald-800 whitespace-nowrap"
                            >
                              Confirmar
                            </button>
                          </div>
                        )}
                      </div>
                    )}

                    {verifyMethod === 'github' && (
                      <div className="rounded-lg border border-slate-200 bg-slate-50 p-3 space-y-2">
                        <div className="text-xs text-slate-600">
                          {reauthConfirmed
                            ? 'Recuperador GitHub confirmado.'
                            : 'Confirme seu acesso via GitHub antes de salvar a nova senha.'}
                        </div>
                        <button
                          type="button"
                          disabled={isSavingPassword}
                          onClick={() => void handleVerifyGithubForPassword()}
                          className="flex w-full min-h-[38px] items-center justify-center gap-2 rounded-lg bg-slate-900 px-3 text-xs font-semibold text-white hover:bg-slate-800"
                        >
                          <GitBranch className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>
                            {reauthConfirmed ? 'GitHub confirmado' : 'Confirmar via GitHub'}
                          </span>
                        </button>
                      </div>
                    )}

                    <div>
                      <div className="flex items-center justify-between">
                        <label
                          htmlFor="cfg-new-pass"
                          className="block text-xs font-medium text-slate-700"
                        >
                          Nova senha
                        </label>
                        <button
                          type="button"
                          onClick={() => setShowPasswords((prev) => !prev)}
                          className="inline-flex items-center gap-1 text-[11px] font-medium text-slate-500 hover:text-slate-900"
                        >
                          {showPasswords ? (
                            <>
                              <EyeOff className="h-3 w-3" aria-hidden="true" />
                              <span>Ocultar</span>
                            </>
                          ) : (
                            <>
                              <Eye className="h-3 w-3" aria-hidden="true" />
                              <span>Mostrar</span>
                            </>
                          )}
                        </button>
                      </div>
                      <input
                        id="cfg-new-pass"
                        type={showPasswords ? 'text' : 'password'}
                        autoComplete="new-password"
                        required
                        minLength={6}
                        value={newPassword}
                        onChange={(e) => setNewPassword(e.target.value)}
                        placeholder="Mínimo 6 caracteres"
                        className="mt-1 w-full min-h-[40px] rounded-lg border border-slate-200 bg-slate-50 px-3 text-sm text-slate-900 focus:border-blue-600 focus:bg-white focus:outline-none"
                      />
                    </div>

                    <div>
                      <label
                        htmlFor="cfg-confirm-new-pass"
                        className="block text-xs font-medium text-slate-700"
                      >
                        Confirmar nova senha
                      </label>
                      <input
                        id="cfg-confirm-new-pass"
                        type={showPasswords ? 'text' : 'password'}
                        autoComplete="new-password"
                        required
                        minLength={6}
                        value={confirmNewPassword}
                        onChange={(e) => setConfirmNewPassword(e.target.value)}
                        placeholder="Repita a nova senha"
                        className="mt-1 w-full min-h-[40px] rounded-lg border border-slate-200 bg-slate-50 px-3 text-sm text-slate-900 focus:border-blue-600 focus:bg-white focus:outline-none"
                      />
                    </div>

                    <button
                      type="submit"
                      disabled={isSavingPassword}
                      className="flex w-full min-h-[42px] items-center justify-center rounded-lg bg-slate-900 px-4 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-60"
                    >
                      {isSavingPassword ? 'Alterando senha...' : 'Salvar nova senha'}
                    </button>
                  </form>
                </section>
              </>
            ) : (
              <section className="rounded-xl border border-slate-200 bg-white p-5 space-y-4">
                <div>
                  <h2 className="text-sm font-semibold text-slate-900">
                    Conexão Gmail, Telefone e Senha por IA
                  </h2>
                  <p className="mt-1 text-xs leading-relaxed text-slate-500">
                    Você está em uma sessão local. Entre com CPF/Gmail ou crie uma IA para
                    configurar recuperação por telefone e alteração de senha.
                  </p>
                </div>

                <div className="flex flex-col gap-2.5">
                  <button
                    type="button"
                    onClick={() => onOpenAuthModal('login')}
                    className="flex w-full min-h-[42px] items-center justify-center gap-2 rounded-lg bg-slate-900 px-4 text-xs font-semibold text-white hover:bg-slate-800"
                  >
                    <KeyRound className="h-4 w-4" aria-hidden="true" />
                    <span>Entrar com CPF, Senha ou Gmail</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => onOpenAuthModal('register')}
                    className="flex w-full min-h-[42px] items-center justify-center gap-2 rounded-lg border border-slate-200 bg-white px-4 text-xs font-semibold text-slate-800 hover:bg-slate-50"
                  >
                    <UserPlus className="h-4 w-4 text-blue-700" aria-hidden="true" />
                    <span>
                      {isSiteSurface
                        ? 'Cadastrar IA única (CPF Gov. Federal e senha)'
                        : 'Cadastrar IA única (CPF Gov. Federal, senha e padrão)'}
                    </span>
                  </button>
                </div>
              </section>
            )}

            <section className="rounded-xl border border-slate-200 bg-white p-5 space-y-3.5">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <h2 className="text-sm font-semibold text-slate-900">
                    Domínios Autorizados (Firebase Auth)
                  </h2>
                  <p className="mt-0.5 text-xs leading-relaxed text-slate-500">
                    Para publicar e autenticar via Gmail, GitHub ou SMS sem erro de domínio,
                    adicione os domínios abaixo no Firebase Console em{' '}
                    <strong className="font-medium text-slate-700">
                      Authentication → Settings → Authorized domains
                    </strong>
                    .
                  </p>
                </div>
                <Globe className="h-4 w-4 shrink-0 text-blue-700" aria-hidden="true" />
              </div>

              {domainsToAuthorize.length > 0 && (
                <div className="space-y-2">
                  {domainsToAuthorize.map((domain) => {
                    const isCustom = customDomains.includes(domain);
                    const label =
                      domain === DEV_APP_DOMAIN
                        ? 'Domínio do app (Desenvolvimento)'
                        : domain === SHARED_APP_DOMAIN
                          ? 'Domínio do app (Publicado / Compartilhado)'
                          : domain === activeHost
                            ? 'Domínio ativo desta janela'
                            : isCustom
                              ? 'Domínio personalizado'
                              : 'Domínio compartilhado / publicado';
                    return (
                      <div
                        key={domain}
                        className="flex items-center justify-between gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2"
                      >
                        <div className="min-w-0">
                          <div className="text-[11px] font-medium text-slate-500">
                            {label}
                            {domain === activeHost &&
                              (domain === DEV_APP_DOMAIN || domain === SHARED_APP_DOMAIN) &&
                              ' · ativo agora'}
                          </div>
                          <code className="block truncate font-mono text-xs text-slate-900">
                            {domain}
                          </code>
                        </div>
                        <div className="flex shrink-0 items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => handleCopyDomain(domain)}
                            className="inline-flex min-h-[34px] items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-medium text-slate-700 hover:bg-slate-100"
                          >
                            {copiedDomain === domain ? (
                              <>
                                <Check className="h-3.5 w-3.5 text-emerald-700" aria-hidden="true" />
                                <span className="text-emerald-700">Copiado</span>
                              </>
                            ) : (
                              <>
                                <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                                <span>Copiar</span>
                              </>
                            )}
                          </button>
                          {isCustom &&
                            domain !== DEV_APP_DOMAIN &&
                            domain !== SHARED_APP_DOMAIN && (
                              <button
                                type="button"
                                onClick={() => handleRemoveCustomDomain(domain)}
                                className="inline-flex min-h-[34px] items-center rounded-lg border border-slate-200 bg-white px-2 text-xs font-medium text-slate-500 hover:bg-slate-100 hover:text-slate-800"
                                aria-label={`Remover domínio ${domain}`}
                              >
                                ×
                              </button>
                            )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}

              <form onSubmit={handleAddCustomDomain} className="flex gap-2">
                <input
                  type="text"
                  value={customDomainInput}
                  onChange={(e) => setCustomDomainInput(e.target.value)}
                  placeholder="Adicionar outro domínio (ex.: app.seudominio.com)"
                  className="flex-1 min-h-[38px] rounded-lg border border-slate-200 bg-slate-50 px-3 text-xs text-slate-900 focus:border-blue-600 focus:bg-white focus:outline-none"
                />
                <button
                  type="submit"
                  className="min-h-[38px] rounded-lg border border-slate-200 bg-white px-3 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
                >
                  Adicionar
                </button>
              </form>

              <a
                href={authSettingsUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="flex w-full min-h-[40px] items-center justify-center gap-2 rounded-lg border border-blue-200 bg-blue-50 px-4 text-xs font-semibold text-blue-800 hover:bg-blue-100"
              >
                <span>Abrir Domínios Autorizados no Firebase Console</span>
                <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
              </a>
            </section>
          </div>
        </div>
      </div>
    </div>
  );
}
