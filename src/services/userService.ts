import {
  EmailAuthProvider,
  GithubAuthProvider,
  GoogleAuthProvider,
  RecaptchaVerifier,
  createUserWithEmailAndPassword,
  deleteUser,
  getAdditionalUserInfo,
  linkWithPhoneNumber,
  linkWithPopup,
  reauthenticateWithCredential,
  reauthenticateWithPhoneNumber,
  reauthenticateWithPopup,
  signInWithEmailAndPassword,
  signInWithPhoneNumber,
  signInWithPopup,
  signOut,
  updatePassword,
  updateProfile,
  type ConfirmationResult,
  type User,
  type UserCredential,
} from 'firebase/auth';
import { doc, getDoc, serverTimestamp, updateDoc, writeBatch } from 'firebase/firestore';
import { FIREBASE_PROJECT_ID, OperationType, auth, db, handleFirestoreError } from '../firebase';
import type { AccountType, UserPrivateDetails, UserProfile } from '../types';
import {
  cpfToAuthEmail,
  hashCpfSha256,
  isValidCpf,
  maskCpf,
  normalizeCpf,
} from '../utils/cpf';
import { isValidE164Phone, toE164Phone } from '../utils/phone';
import {
  generateSaltHex,
  hashPattern,
  loadAccessLockConfig,
  saveAccessLockConfig,
  upsertSavedIaSummary,
  type AccessLockConfig,
  type DigitalMethod,
} from './accessLockService';

export interface RegisterWithCpfInput {
  aiName?: string;
  fullName: string;
  cpf: string;
  password: string;
  accountType: AccountType;
  region?: string;
  connectedEmail?: string;
  recoveryPhone?: string;
  patternNodes?: number[];
  digitalMethod?: DigitalMethod;
  credentialId?: string;
}

export interface AuthActionError {
  message: string;
  isProviderDisabled?: boolean;
  disabledProviderHint?: 'email' | 'phone' | 'google' | 'github';
  consoleProvidersUrl?: string;
  isUnauthorizedDomain?: boolean;
  consoleAuthSettingsUrl?: string;
  unauthorizedHost?: string;
}

export function getFirebaseAuthProvidersUrl(): string {
  return `https://console.firebase.google.com/project/${FIREBASE_PROJECT_ID}/authentication/providers`;
}

export function getFirebaseAuthSettingsUrl(): string {
  return `https://console.firebase.google.com/project/${FIREBASE_PROJECT_ID}/authentication/settings`;
}

export function mapAuthError(error: unknown): AuthActionError {
  const code =
    typeof error === 'object' && error !== null && 'code' in error
      ? String((error as { code?: unknown }).code)
      : '';

  const providersUrl = getFirebaseAuthProvidersUrl();
  const authSettingsUrl = getFirebaseAuthSettingsUrl();
  const currentHost = typeof window !== 'undefined' ? window.location.hostname : '';

  if (code === 'auth/unauthorized-domain') {
    return {
      message: currentHost
        ? `O domínio atual (${currentHost}) não está autorizado no Firebase Authentication deste projeto.`
        : 'Este domínio não está autorizado no Firebase Authentication deste projeto.',
      isUnauthorizedDomain: true,
      consoleAuthSettingsUrl: authSettingsUrl,
      unauthorizedHost: currentHost || undefined,
    };
  }
  if (code === 'auth/operation-not-allowed') {
    return {
      message:
        'Este método de autenticação (E-mail/senha, Telefone ou GitHub) ainda precisa ser ativado no Firebase Console do projeto.',
      isProviderDisabled: true,
      disabledProviderHint: 'github',
      consoleProvidersUrl: providersUrl,
    };
  }
  if (code === 'auth/account-exists-with-different-credential') {
    return {
      message:
        'O e-mail desta conta GitHub já está associado a outra conta (Gmail ou CPF). Entre com o método original e conecte o GitHub nas Configurações para usar como recuperador.',
    };
  }
  if (code === 'auth/cancelled-popup-request' || code === 'auth/popup-blocked') {
    return {
      message:
        'A janela de autenticação foi bloqueada ou cancelada pelo navegador. Permita pop-ups e tente novamente.',
    };
  }
  if (code === 'auth/billing-not-enabled') {
    return {
      message:
        'O envio real de SMS exige faturamento ativo no projeto Firebase ou uso de números de teste em Authentication > Sign-in method > Telefone.',
      isProviderDisabled: true,
      disabledProviderHint: 'phone',
      consoleProvidersUrl: providersUrl,
    };
  }
  if (code === 'auth/invalid-phone-number' || code === 'auth/missing-phone-number') {
    return {
      message: 'Número de telefone inválido. Informe DDD + número (ex.: (11) 99999-8888).',
    };
  }
  if (code === 'auth/invalid-verification-code') {
    return { message: 'Código SMS incorreto. Confira os 6 dígitos recebidos e tente novamente.' };
  }
  if (code === 'auth/code-expired') {
    return { message: 'O código SMS expirou. Solicite um novo envio.' };
  }
  if (code === 'auth/quota-exceeded') {
    return { message: 'Limite temporário de envios de SMS atingido. Aguarde antes de reenviar.' };
  }
  if (code === 'auth/captcha-check-failed' || code === 'auth/invalid-app-credential') {
    return {
      message: currentHost
        ? `A verificação reCAPTCHA falhou. Confira se o domínio ${currentHost} está em Authentication > Settings > Authorized domains.`
        : 'A verificação reCAPTCHA não pôde ser concluída nesta janela. Confira os domínios autorizados no Firebase Console.',
      isUnauthorizedDomain: true,
      consoleAuthSettingsUrl: authSettingsUrl,
      unauthorizedHost: currentHost || undefined,
    };
  }
  if (code === 'auth/email-already-in-use') {
    return {
      message:
        'Este CPF do Governo Federal já possui uma IA vinculada (limite: apenas 1 IA por CPF). Entre com este CPF ou recupere o acesso.',
    };
  }
  if (
    code === 'auth/invalid-credential' ||
    code === 'auth/wrong-password' ||
    code === 'auth/user-not-found'
  ) {
    return { message: 'CPF ou senha incorretos. Verifique os dados e tente novamente.' };
  }
  if (code === 'auth/weak-password') {
    return { message: 'A senha deve ter pelo menos 6 caracteres.' };
  }
  if (code === 'auth/requires-recent-login') {
    return {
      message:
        'Por segurança, confirme via Gmail, Telefone (SMS) ou senha atual antes de salvar a nova senha.',
    };
  }
  if (code === 'auth/credential-already-in-use') {
    return {
      message:
        'Esta conta Gmail ou este telefone já está vinculado a outra IA. Use outro e-mail/número ou entre diretamente por ela.',
    };
  }
  if (code === 'auth/provider-already-linked') {
    return { message: 'Esta IA já possui este provedor de recuperação vinculado.' };
  }
  if (code === 'auth/user-mismatch') {
    return {
      message: 'A conta Gmail ou o telefone informado não corresponde ao vínculo desta IA.',
    };
  }
  if (code === 'auth/too-many-requests') {
    return {
      message: 'Muitas tentativas seguidas. Aguarde alguns instantes antes de tentar novamente.',
    };
  }
  if (code === 'auth/popup-closed-by-user') {
    return { message: 'A janela de autenticação foi fechada antes de concluir.' };
  }
  if (code === 'auth/network-request-failed') {
    return { message: 'Falha de conexão com o servidor de autenticação. Verifique sua internet.' };
  }

  if (error instanceof Error) {
    return { message: error.message };
  }
  return { message: 'Não foi possível concluir a autenticação. Tente novamente.' };
}

export async function fetchUserProfile(uid: string): Promise<UserProfile | null> {
  const path = `users/${uid}`;
  try {
    const snap = await getDoc(doc(db, 'users', uid));
    if (!snap.exists()) return null;
    const data = snap.data();
    return {
      uid: String(data.uid ?? uid),
      fullName: String(data.fullName ?? ''),
      aiName: typeof data.aiName === 'string' ? data.aiName : undefined,
      cpfMasked: String(data.cpfMasked ?? '***.000.000-**'),
      cpfOrigin: data.cpfOrigin === 'governo_federal_br' ? 'governo_federal_br' : undefined,
      accountType: data.accountType === 'empresario' ? 'empresario' : 'pessoa',
      role: 'user',
      region: typeof data.region === 'string' ? data.region : undefined,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function fetchUserPrivateDetails(uid: string): Promise<UserPrivateDetails | null> {
  const path = `users/${uid}/private/info`;
  try {
    const snap = await getDoc(doc(db, 'users', uid, 'private', 'info'));
    if (!snap.exists()) return null;
    const data = snap.data();
    return {
      connectedEmail: typeof data.connectedEmail === 'string' ? data.connectedEmail : undefined,
      emailVerifiedLinked:
        typeof data.emailVerifiedLinked === 'boolean' ? data.emailVerifiedLinked : undefined,
      recoveryPhone: typeof data.recoveryPhone === 'string' ? data.recoveryPhone : undefined,
      phoneVerifiedLinked:
        typeof data.phoneVerifiedLinked === 'boolean' ? data.phoneVerifiedLinked : undefined,
      connectedGithub: typeof data.connectedGithub === 'string' ? data.connectedGithub : undefined,
      githubVerifiedLinked:
        typeof data.githubVerifiedLinked === 'boolean' ? data.githubVerifiedLinked : undefined,
      patternHash: typeof data.patternHash === 'string' ? data.patternHash : undefined,
      patternSalt: typeof data.patternSalt === 'string' ? data.patternSalt : undefined,
      digitalMethod:
        data.digitalMethod === 'webauthn' ||
        data.digitalMethod === 'pattern_only' ||
        data.digitalMethod === 'touch_hold'
          ? data.digitalMethod
          : undefined,
      credentialId: typeof data.credentialId === 'string' ? data.credentialId : undefined,
      cpfOrigin: data.cpfOrigin === 'governo_federal_br' ? 'governo_federal_br' : undefined,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function checkFederalCpfAvailability(
  cpf: string,
  currentUid?: string
): Promise<{ available: boolean; cpfHash: string }> {
  const cleanCpf = normalizeCpf(cpf);
  if (!isValidCpf(cleanCpf)) {
    throw new Error(
      'CPF inválido. Informe os 11 dígitos oficiais do CPF emitido pelo Governo Federal.'
    );
  }
  const cpfHash = await hashCpfSha256(cleanCpf);
  if (!auth.currentUser) {
    return { available: true, cpfHash };
  }

  const registryPath = `cpf_registry/${cpfHash}`;
  try {
    const snap = await getDoc(doc(db, 'cpf_registry', cpfHash));
    if (!snap.exists()) {
      return { available: true, cpfHash };
    }
    const existingOwner = snap.data()?.ownerUid;
    const expectedUid = currentUid || auth.currentUser.uid;
    return { available: existingOwner === expectedUid, cpfHash };
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, registryPath);
  }
}

export function syncLocalIaLockCache(
  profile: UserProfile,
  privateDetails: UserPrivateDetails | null
): AccessLockConfig | null {
  upsertSavedIaSummary({
    uid: profile.uid,
    aiName: profile.aiName || profile.fullName,
    fullName: profile.fullName,
    cpfMasked: profile.cpfMasked,
    connectedEmail: privateDetails?.connectedEmail,
  });

  const existingLocal = loadAccessLockConfig(profile.uid);

  if (privateDetails?.patternHash && privateDetails?.patternSalt) {
    const config: AccessLockConfig = {
      enabled: true,
      patternHash: privateDetails.patternHash,
      patternSalt: privateDetails.patternSalt,
      passwordHash: existingLocal?.passwordHash,
      passwordSalt: existingLocal?.passwordSalt,
      digitalMethod: privateDetails.digitalMethod ?? 'pattern_only',
      credentialId: privateDetails.credentialId,
      updatedAt: new Date().toISOString(),
    };
    saveAccessLockConfig(config, profile.uid);
    return config;
  }

  return existingLocal;
}

export async function createUserProfileAndPrivateInfo(params: {
  uid: string;
  aiName?: string;
  fullName: string;
  cpfDigits: string;
  accountType: AccountType;
  region?: string;
  connectedEmail?: string;
  recoveryPhone?: string;
  connectedGithub?: string;
  githubVerifiedLinked?: boolean;
  patternNodes?: number[];
  digitalMethod?: DigitalMethod;
  credentialId?: string;
}): Promise<{ profile: UserProfile; privateDetails: UserPrivateDetails }> {
  const cleanName = params.fullName.trim().slice(0, 100);
  const cleanAiName = (params.aiName?.trim() || cleanName).slice(0, 100);
  const cleanCpf = normalizeCpf(params.cpfDigits);
  const cleanRegion = params.region?.trim().slice(0, 100) ?? '';
  const cleanEmail = params.connectedEmail?.trim().toLowerCase().slice(0, 160) ?? '';
  const cleanPhone = params.recoveryPhone?.trim()
    ? toE164Phone(params.recoveryPhone)
    : '';
  const cleanGithub = params.connectedGithub?.trim().slice(0, 120) ?? '';

  if (cleanName.length < 2) {
    throw new Error('Informe o nome completo do responsável (mínimo 2 caracteres).');
  }
  if (cleanAiName.length < 2) {
    throw new Error('Informe o nome da IA (mínimo 2 caracteres).');
  }
  if (!isValidCpf(cleanCpf)) {
    throw new Error(
      'CPF inválido. O CPF deve e sempre será o oficial emitido pelo Governo Federal.'
    );
  }
  if (cleanPhone && !isValidE164Phone(cleanPhone)) {
    throw new Error('Telefone de recuperação inválido. Use DDD + número.');
  }

  const cpfHash = await hashCpfSha256(cleanCpf);
  const registryPath = `cpf_registry/${cpfHash}`;
  let registryAlreadyOwnedByUser = false;
  try {
    const existingRegistry = await getDoc(doc(db, 'cpf_registry', cpfHash));
    if (existingRegistry.exists()) {
      if (existingRegistry.data()?.ownerUid === params.uid) {
        registryAlreadyOwnedByUser = true;
      } else {
        throw new Error(
          'Este CPF do Governo Federal já possui uma IA vinculada. É permitida apenas 1 IA por CPF.'
        );
      }
    }
  } catch (error) {
    if (error instanceof Error && error.message.includes('apenas 1 IA por CPF')) {
      throw error;
    }
    handleFirestoreError(error, OperationType.GET, registryPath);
  }

  const cpfMasked = maskCpf(cleanCpf);
  const profilePath = `users/${params.uid}`;
  const profilePayload: Record<string, unknown> = {
    uid: params.uid,
    fullName: cleanName,
    aiName: cleanAiName,
    cpfMasked,
    cpfOrigin: 'governo_federal_br',
    accountType: params.accountType,
    role: 'user',
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };
  if (cleanRegion) {
    profilePayload.region = cleanRegion;
  }

  let patternHash: string | undefined;
  let patternSalt: string | undefined;
  if (params.patternNodes && params.patternNodes.length >= 4) {
    patternSalt = generateSaltHex();
    patternHash = await hashPattern(params.patternNodes, patternSalt);
  }

  const privatePayload: Record<string, unknown> = {
    uid: params.uid,
    cpfDigits: cleanCpf,
    cpfHash,
    cpfOrigin: 'governo_federal_br',
    updatedAt: serverTimestamp(),
  };
  if (cleanEmail) {
    privatePayload.connectedEmail = cleanEmail;
  }
  if (cleanPhone) {
    privatePayload.recoveryPhone = cleanPhone;
    privatePayload.phoneVerifiedLinked = false;
  }
  if (cleanGithub) {
    privatePayload.connectedGithub = cleanGithub;
    privatePayload.githubVerifiedLinked = Boolean(params.githubVerifiedLinked);
  }
  if (patternHash && patternSalt) {
    privatePayload.patternHash = patternHash;
    privatePayload.patternSalt = patternSalt;
    privatePayload.digitalMethod =
      params.digitalMethod === 'webauthn' || params.digitalMethod === 'touch_hold'
        ? params.digitalMethod
        : 'pattern_only';
    if (params.credentialId) {
      privatePayload.credentialId = params.credentialId;
    }
  }

  const batch = writeBatch(db);
  if (!registryAlreadyOwnedByUser) {
    batch.set(doc(db, 'cpf_registry', cpfHash), {
      cpfHash,
      ownerUid: params.uid,
      cpfOrigin: 'governo_federal_br',
      createdAt: serverTimestamp(),
    });
  }
  batch.set(doc(db, 'users', params.uid), profilePayload);
  batch.set(doc(db, 'users', params.uid, 'private', 'info'), privatePayload);

  try {
    await batch.commit();
  } catch (error) {
    const rawMsg = error instanceof Error ? error.message.toLowerCase() : '';
    if (rawMsg.includes('permission') || rawMsg.includes('already exists')) {
      throw new Error(
        'Este CPF do Governo Federal já possui uma IA vinculada ou os dados não puderam ser validados. É permitida apenas 1 IA por CPF.'
      );
    }
    handleFirestoreError(error, OperationType.WRITE, profilePath);
  }

  const profile: UserProfile = {
    uid: params.uid,
    fullName: cleanName,
    aiName: cleanAiName,
    cpfMasked,
    cpfOrigin: 'governo_federal_br',
    accountType: params.accountType,
    role: 'user',
    region: cleanRegion || undefined,
  };

  const privateDetails: UserPrivateDetails = {
    connectedEmail: cleanEmail || undefined,
    recoveryPhone: cleanPhone || undefined,
    phoneVerifiedLinked: cleanPhone ? false : undefined,
    connectedGithub: cleanGithub || undefined,
    githubVerifiedLinked: cleanGithub ? Boolean(params.githubVerifiedLinked) : undefined,
    patternHash,
    patternSalt,
    digitalMethod: patternHash ? params.digitalMethod ?? 'pattern_only' : undefined,
    credentialId: params.credentialId,
    cpfOrigin: 'governo_federal_br',
  };

  syncLocalIaLockCache(profile, privateDetails);
  return { profile, privateDetails };
}

export async function updateUserProfileRecord(
  uid: string,
  updates: { fullName?: string; aiName?: string; accountType?: AccountType; region?: string }
): Promise<void> {
  const path = `users/${uid}`;
  const payload: Record<string, unknown> = {
    updatedAt: serverTimestamp(),
  };
  if (typeof updates.fullName === 'string' && updates.fullName.trim().length >= 2) {
    payload.fullName = updates.fullName.trim().slice(0, 100);
  }
  if (typeof updates.aiName === 'string' && updates.aiName.trim().length >= 2) {
    payload.aiName = updates.aiName.trim().slice(0, 100);
  }
  if (updates.accountType) {
    payload.accountType = updates.accountType;
  }
  if (typeof updates.region === 'string') {
    payload.region = updates.region.trim().slice(0, 100);
  }

  try {
    await updateDoc(doc(db, 'users', uid), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function registerWithCpfAndPassword(
  input: RegisterWithCpfInput
): Promise<{ user: User; profile: UserProfile; privateDetails: UserPrivateDetails }> {
  const cleanName = input.fullName.trim().slice(0, 100);
  const cleanAiName = (input.aiName?.trim() || cleanName).slice(0, 100);
  const cleanCpf = normalizeCpf(input.cpf);

  if (cleanName.length < 2) {
    throw new Error('Informe o nome completo (mínimo 2 caracteres).');
  }
  if (cleanAiName.length < 2) {
    throw new Error('Informe o nome da IA (mínimo 2 caracteres).');
  }
  if (!isValidCpf(cleanCpf)) {
    throw new Error('CPF inválido. Confira os dígitos verificadores.');
  }
  if (input.password.length < 6) {
    throw new Error('A senha deve conter no mínimo 6 caracteres.');
  }
  if (input.patternNodes && input.patternNodes.length < 4) {
    throw new Error('O padrão da IA deve conectar pelo menos 4 pontos.');
  }

  const email = cpfToAuthEmail(cleanCpf);
  const credential = await createUserWithEmailAndPassword(auth, email, input.password);
  try {
    await updateProfile(credential.user, { displayName: cleanAiName });

    const { profile, privateDetails } = await createUserProfileAndPrivateInfo({
      uid: credential.user.uid,
      aiName: cleanAiName,
      fullName: cleanName,
      cpfDigits: cleanCpf,
      accountType: input.accountType,
      region: input.region,
      connectedEmail: input.connectedEmail,
      recoveryPhone: input.recoveryPhone,
      patternNodes: input.patternNodes,
      digitalMethod: input.digitalMethod,
      credentialId: input.credentialId,
    });

    return { user: credential.user, profile, privateDetails };
  } catch (err) {
    try {
      await deleteUser(credential.user);
    } catch {
      // Ignore cleanup failure if session already ended
    }
    throw err;
  }
}

export async function loginWithCpfAndPassword(
  cpf: string,
  password: string
): Promise<{
  user: User;
  profile: UserProfile | null;
  privateDetails: UserPrivateDetails | null;
}> {
  const cleanCpf = normalizeCpf(cpf);
  if (!isValidCpf(cleanCpf)) {
    throw new Error('CPF inválido. Verifique os 11 dígitos.');
  }
  if (!password) {
    throw new Error('Informe sua senha.');
  }

  const email = cpfToAuthEmail(cleanCpf);
  const credential = await signInWithEmailAndPassword(auth, email, password);
  const profile = await fetchUserProfile(credential.user.uid);
  const privateDetails = await fetchUserPrivateDetails(credential.user.uid);
  if (profile) {
    syncLocalIaLockCache(profile, privateDetails);
  }
  return { user: credential.user, profile, privateDetails };
}

export async function loginWithGoogle(): Promise<{
  user: User;
  profile: UserProfile | null;
  privateDetails: UserPrivateDetails | null;
}> {
  const provider = new GoogleAuthProvider();
  provider.setCustomParameters({ prompt: 'select_account' });
  const credential = await signInWithPopup(auth, provider);
  const profile = await fetchUserProfile(credential.user.uid);
  const privateDetails = await fetchUserPrivateDetails(credential.user.uid);
  if (profile) {
    syncLocalIaLockCache(profile, privateDetails);
  }
  return { user: credential.user, profile, privateDetails };
}

export async function connectGoogleEmailToCurrentIa(): Promise<{
  connectedEmail: string;
  emailVerifiedLinked: boolean;
}> {
  const user = auth.currentUser;
  if (!user) {
    throw new Error('Nenhuma IA conectada no momento.');
  }

  const provider = new GoogleAuthProvider();
  provider.setCustomParameters({ prompt: 'select_account' });
  const result = await linkWithPopup(user, provider);
  const googleInfo = result.user.providerData.find((p) => p.providerId === 'google.com');
  const connectedEmail = (googleInfo?.email || result.user.email || '').trim().toLowerCase();

  if (!connectedEmail) {
    throw new Error('Não foi possível obter o Gmail da conta selecionada.');
  }

  const path = `users/${user.uid}/private/info`;
  try {
    await updateDoc(doc(db, 'users', user.uid, 'private', 'info'), {
      connectedEmail: connectedEmail.slice(0, 160),
      emailVerifiedLinked: true,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }

  return { connectedEmail, emailVerifiedLinked: true };
}

function extractGithubHandle(credential: UserCredential): string {
  const additional = getAdditionalUserInfo(credential);
  const username = typeof additional?.username === 'string' ? additional.username.trim() : '';
  if (username) {
    return `@${username.replace(/^@+/, '')}`.slice(0, 120);
  }
  const ghInfo = credential.user.providerData.find((p) => p.providerId === 'github.com');
  const raw =
    ghInfo?.displayName || ghInfo?.email || credential.user.email || ghInfo?.uid || 'GitHub';
  return raw.trim().slice(0, 120);
}

export async function loginWithGithub(): Promise<{
  user: User;
  profile: UserProfile | null;
  privateDetails: UserPrivateDetails | null;
  githubHandle: string;
}> {
  const provider = new GithubAuthProvider();
  provider.addScope('read:user');
  provider.addScope('user:email');
  const credential = await signInWithPopup(auth, provider);
  const githubHandle = extractGithubHandle(credential);
  const profile = await fetchUserProfile(credential.user.uid);
  const privateDetails = await fetchUserPrivateDetails(credential.user.uid);
  if (profile) {
    syncLocalIaLockCache(profile, privateDetails);
  }
  return { user: credential.user, profile, privateDetails, githubHandle };
}

export async function connectGithubToCurrentIa(): Promise<{
  connectedGithub: string;
  githubVerifiedLinked: boolean;
}> {
  const user = auth.currentUser;
  if (!user) {
    throw new Error('Nenhuma IA conectada no momento.');
  }

  const provider = new GithubAuthProvider();
  provider.addScope('read:user');
  provider.addScope('user:email');
  const result = await linkWithPopup(user, provider);
  const connectedGithub = extractGithubHandle(result);

  const path = `users/${user.uid}/private/info`;
  try {
    await updateDoc(doc(db, 'users', user.uid, 'private', 'info'), {
      connectedGithub,
      githubVerifiedLinked: true,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }

  return { connectedGithub, githubVerifiedLinked: true };
}

export async function saveGithubHandleOnly(uid: string, githubInput: string): Promise<string> {
  const cleaned = githubInput
    .trim()
    .replace(/^https?:\/\/(www\.)?github\.com\//i, '')
    .replace(/^@+/, '')
    .replace(/\/.*$/, '')
    .slice(0, 100);

  if (!cleaned || !/^[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,38})$/.test(cleaned)) {
    throw new Error('Usuário GitHub inválido. Informe apenas o @usuario (ex.: @magnosdev).');
  }

  const normalized = `@${cleaned}`;
  const path = `users/${uid}/private/info`;
  try {
    await updateDoc(doc(db, 'users', uid, 'private', 'info'), {
      connectedGithub: normalized,
      githubVerifiedLinked: false,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }

  return normalized;
}

export async function saveConnectedEmailAddress(uid: string, email: string): Promise<string> {
  const cleanEmail = email.trim().toLowerCase().slice(0, 160);
  if (!cleanEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
    throw new Error('Informe um endereço de e-mail válido.');
  }

  const path = `users/${uid}/private/info`;
  try {
    await updateDoc(doc(db, 'users', uid, 'private', 'info'), {
      connectedEmail: cleanEmail,
      emailVerifiedLinked: false,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }

  return cleanEmail;
}

export async function saveRecoveryPhoneNumber(uid: string, phoneInput: string): Promise<string> {
  const e164 = toE164Phone(phoneInput);
  if (!isValidE164Phone(e164)) {
    throw new Error('Número de telefone inválido. Informe DDD + número (ex.: (11) 99999-8888).');
  }

  const path = `users/${uid}/private/info`;
  try {
    await updateDoc(doc(db, 'users', uid, 'private', 'info'), {
      recoveryPhone: e164,
      phoneVerifiedLinked: false,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }

  return e164;
}

export function createPhoneRecaptcha(containerId: string): RecaptchaVerifier {
  return new RecaptchaVerifier(auth, containerId, {
    size: 'invisible',
  });
}

export async function sendPhoneLinkOtp(
  phoneInput: string,
  recaptcha: RecaptchaVerifier
): Promise<{ confirmationResult: ConfirmationResult; e164: string }> {
  const user = auth.currentUser;
  if (!user) {
    throw new Error('Nenhuma IA ativa para vincular o telefone.');
  }
  const e164 = toE164Phone(phoneInput);
  if (!isValidE164Phone(e164)) {
    throw new Error('Número de telefone inválido. Informe DDD + número (ex.: (11) 99999-8888).');
  }
  const confirmationResult = await linkWithPhoneNumber(user, e164, recaptcha);
  return { confirmationResult, e164 };
}

export async function confirmPhoneLinkOtp(
  uid: string,
  confirmationResult: ConfirmationResult,
  otpCode: string,
  e164Phone: string
): Promise<string> {
  const cleanCode = otpCode.replace(/\D/g, '');
  if (cleanCode.length < 6) {
    throw new Error('Digite o código SMS de 6 dígitos.');
  }
  await confirmationResult.confirm(cleanCode);

  const path = `users/${uid}/private/info`;
  try {
    await updateDoc(doc(db, 'users', uid, 'private', 'info'), {
      recoveryPhone: e164Phone,
      phoneVerifiedLinked: true,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
  return e164Phone;
}

export async function sendPhoneRecoveryOtp(
  phoneInput: string,
  recaptcha: RecaptchaVerifier
): Promise<{ confirmationResult: ConfirmationResult; e164: string }> {
  const e164 = toE164Phone(phoneInput);
  if (!isValidE164Phone(e164)) {
    throw new Error('Número de telefone inválido. Informe DDD + número (ex.: (11) 99999-8888).');
  }
  const user = auth.currentUser;
  const confirmationResult = user
    ? await reauthenticateWithPhoneNumber(user, e164, recaptcha)
    : await signInWithPhoneNumber(auth, e164, recaptcha);
  return { confirmationResult, e164 };
}

export async function confirmPhoneRecoveryOtp(
  confirmationResult: ConfirmationResult,
  otpCode: string
): Promise<{
  user: User;
  profile: UserProfile | null;
  privateDetails: UserPrivateDetails | null;
}> {
  const cleanCode = otpCode.replace(/\D/g, '');
  if (cleanCode.length < 6) {
    throw new Error('Digite o código SMS de 6 dígitos.');
  }
  const credential = await confirmationResult.confirm(cleanCode);
  const profile = await fetchUserProfile(credential.user.uid);
  const privateDetails = await fetchUserPrivateDetails(credential.user.uid);
  if (profile) {
    syncLocalIaLockCache(profile, privateDetails);
  }
  return { user: credential.user, profile, privateDetails };
}

export async function updateIaPatternInCloud(
  uid: string,
  nodes: number[],
  digitalMethod: DigitalMethod,
  credentialId?: string
): Promise<AccessLockConfig> {
  if (nodes.length < 4) {
    throw new Error('O padrão deve conectar pelo menos 4 pontos.');
  }

  const salt = generateSaltHex();
  const patternHash = await hashPattern(nodes, salt);
  const path = `users/${uid}/private/info`;

  const payload: Record<string, unknown> = {
    patternHash,
    patternSalt: salt,
    digitalMethod,
    updatedAt: serverTimestamp(),
  };
  if (credentialId) {
    payload.credentialId = credentialId;
  }

  try {
    await updateDoc(doc(db, 'users', uid, 'private', 'info'), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }

  const lockCfg: AccessLockConfig = {
    enabled: true,
    patternHash,
    patternSalt: salt,
    digitalMethod,
    credentialId,
    updatedAt: new Date().toISOString(),
  };
  saveAccessLockConfig(lockCfg, uid);
  return lockCfg;
}

export async function reauthenticateViaGoogleEmail(): Promise<void> {
  const user = auth.currentUser;
  if (!user) throw new Error('Nenhuma IA ativa.');
  await reauthenticateWithPopup(user, new GoogleAuthProvider());
}

export async function reauthenticateViaGithub(): Promise<void> {
  const user = auth.currentUser;
  if (!user) throw new Error('Nenhuma IA ativa.');
  const provider = new GithubAuthProvider();
  provider.addScope('read:user');
  await reauthenticateWithPopup(user, provider);
}

export async function reauthenticateViaCurrentPassword(currentPassword: string): Promise<void> {
  const user = auth.currentUser;
  if (!user || !user.email) {
    throw new Error('Nenhuma IA ativa com senha configurada.');
  }
  const cred = EmailAuthProvider.credential(user.email, currentPassword);
  await reauthenticateWithCredential(user, cred);
}

export async function changeIaPassword(newPassword: string): Promise<void> {
  const user = auth.currentUser;
  if (!user) throw new Error('Nenhuma IA ativa.');
  if (newPassword.length < 6) {
    throw new Error('A nova senha deve ter no mínimo 6 caracteres.');
  }
  await updatePassword(user, newPassword);
}

export async function logoutUser(): Promise<void> {
  await signOut(auth);
}
