import {
  AlertTriangle,
  BookmarkPlus,
  Building2,
  Check,
  Clock,
  Copy,
  Crosshair,
  ExternalLink,
  Lock,
  MapPin,
  MessageCircle,
  MessageSquare,
  Phone,
  Plus,
  Radar,
  Radio,
  RefreshCw,
  Search,
  Send,
  Trash2,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import type { User as FirebaseUser } from 'firebase/auth';
import { useEffect, useMemo, useState, type FormEvent } from 'react';
import {
  calculateDistanceKm,
  closeNetworkPost,
  deleteNetworkPost,
  deletePostReply,
  publishNetworkPost,
  publishPostReply,
  renewNetworkPostWindow,
  subscribePostReplies,
} from '../services/networkService';
import {
  clampDemandDurationHours,
  formatDemandRemaining,
  isDemandExpired,
} from '../services/sectorNetworkService';
import {
  DEMAND_DURATION_MAX_HOURS,
  DEMAND_DURATION_MIN_HOURS,
  DEMAND_DURATION_PRESETS,
  type CommunicationComposerPrefill,
  type ContactHubEntry,
  type NetworkPost,
  type NetworkPostKind,
  type NetworkReply,
  type NetworkSenderType,
  type UserCoordinates,
  type UserProfile,
} from '../types';
import { buildWhatsappUrl, extractWhatsappFromText } from '../utils/whatsapp';
import type { AuthModalMode } from './AuthModal';

export interface NetworkComposerPrefill {
  senderType?: NetworkSenderType;
  groupName?: string;
  postKind?: NetworkPostKind;
  category?: string;
  title?: string;
  description?: string;
  contactChannel?: string;
  externalLink?: string;
  regionLabel?: string;
  openComposer?: boolean;
}

interface NetworkFeedViewProps {
  authUser: FirebaseUser | null;
  userProfile: UserProfile | null;
  personaUserName: string;
  referenceRegion: string;
  userLocation: UserCoordinates | null;
  isLocating: boolean;
  locationError: string | null;
  regionalPosts: NetworkPost[];
  myPosts: NetworkPost[];
  prefill?: NetworkComposerPrefill | null;
  onClearPrefill?: () => void;
  onRequestLocation: () => void;
  onOpenAuthModal: (mode: AuthModalMode) => void;
  onAddContact: (entry: Omit<ContactHubEntry, 'id' | 'createdAt'>) => void;
  onAskInChat: (prompt: string) => void;
  onOpenOnGpsMap: (post: NetworkPost) => void;
  onOpenCommunicationArea?: (prefill?: CommunicationComposerPrefill) => void;
}

const NETWORK_CATEGORIES = [
  'Empresarial B2B',
  'Órgãos Públicos',
  'Cultura e Eventos',
  'Serviços Gerais',
  'Comunidade / Grupo',
  'Abastecimento',
  'Hospitais',
  'Farmácias',
  'Escolas',
  'Hotéis e Descanso',
  'Socorro',
  'Acessibilidade',
];

function kindLabel(kind: NetworkPostKind): string {
  switch (kind) {
    case 'oferta':
      return 'Oferta';
    case 'demanda':
      return 'Demanda';
    case 'grupo':
      return 'Grupo';
    case 'utilidade':
      return 'Utilidade';
  }
}

function kindBadgeStyle(kind: NetworkPostKind): string {
  switch (kind) {
    case 'oferta':
      return 'border-blue-200 bg-blue-50 text-blue-800';
    case 'demanda':
      return 'border-amber-200 bg-amber-50 text-amber-900';
    case 'grupo':
      return 'border-emerald-200 bg-emerald-50 text-emerald-800';
    case 'utilidade':
      return 'border-red-200 bg-red-50 text-red-800';
  }
}

function formatDateTime(iso: string): string {
  try {
    return new Date(iso).toLocaleString('pt-BR', {
      day: '2-digit',
      month: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return '';
  }
}

function PostRepliesThread({
  post,
  authUser,
  defaultSenderType,
  defaultDisplayName,
}: {
  post: NetworkPost;
  authUser: FirebaseUser | null;
  defaultSenderType: NetworkSenderType;
  defaultDisplayName: string;
}) {
  const [replies, setReplies] = useState<NetworkReply[]>([]);
  const [message, setMessage] = useState('');
  const [contactHint, setContactHint] = useState('');
  const [senderType, setSenderType] = useState<NetworkSenderType>(defaultSenderType);
  const [isSending, setIsSending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!authUser) return;
    const unsub = subscribePostReplies(
      post.id,
      (items) => setReplies(items),
      (err) => setError(err.message)
    );
    return () => unsub();
  }, [authUser, post.id]);

  const handleSubmitReply = async (e: FormEvent) => {
    e.preventDefault();
    if (!authUser || !message.trim()) return;
    setError(null);
    setIsSending(true);
    try {
      await publishPostReply({
        postId: post.id,
        authorId: authUser.uid,
        authorName: defaultDisplayName,
        senderType,
        message,
        contactHint,
      });
      setMessage('');
      setContactHint('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Não foi possível enviar a resposta.');
    } finally {
      setIsSending(false);
    }
  };

  return (
    <div className="mt-3 border-t border-slate-100 pt-3 space-y-2.5">
      <div className="text-xs font-semibold text-slate-800">
        Conexões e respostas na rede ({replies.length})
      </div>

      {replies.length === 0 ? (
        <p className="text-xs text-slate-500">
          Nenhuma resposta ainda. Pessoas próximas ou grupos empresariais podem responder abaixo.
        </p>
      ) : (
        <ul className="space-y-2" role="list">
          {replies.map((reply) => {
            const isMine = authUser?.uid === reply.authorId;
            return (
              <li
                key={reply.id}
                className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="font-semibold text-slate-900">{reply.authorName}</span>
                    <span className="text-[11px] text-slate-500">
                      · {reply.senderType === 'grupo_empresarial' ? 'Grupo Empresarial' : 'Pessoa Próxima'}
                    </span>
                    <span className="text-[11px] text-slate-400 tabular-nums">
                      · {formatDateTime(reply.createdAt)}
                    </span>
                  </div>
                  {isMine && (
                    <button
                      type="button"
                      onClick={() => void deletePostReply(post.id, reply.id)}
                      aria-label="Excluir resposta"
                      className="text-slate-400 hover:text-red-600"
                    >
                      <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                  )}
                </div>
                <p className="mt-1 text-slate-700 leading-relaxed">{reply.message}</p>
                {reply.contactHint && (
                  <div className="mt-1 text-[11px] font-medium text-blue-700">
                    Contato informado: {reply.contactHint}
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      )}

      {authUser && post.status === 'ativo' && (
        <form onSubmit={(e) => void handleSubmitReply(e)} className="space-y-2 pt-1">
          {error && (
            <div className="rounded border border-red-200 bg-red-50 px-2.5 py-1.5 text-xs text-red-800">
              {error}
            </div>
          )}
          <div className="flex flex-wrap items-center gap-2">
            <select
              value={senderType}
              onChange={(e) => setSenderType(e.target.value as NetworkSenderType)}
              aria-label="Responder como"
              className="min-h-[34px] rounded-lg border border-slate-200 bg-white px-2 text-xs text-slate-700 focus:border-blue-600 focus:outline-none"
            >
              <option value="pessoa_proxima">Como Pessoa Próxima</option>
              <option value="grupo_empresarial">Como Grupo Empresarial</option>
            </select>
            <input
              type="text"
              value={contactHint}
              onChange={(e) => setContactHint(e.target.value)}
              placeholder="WhatsApp ou @ opcional para retorno"
              className="flex-1 min-w-[180px] min-h-[34px] rounded-lg border border-slate-200 bg-white px-2.5 text-xs text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none"
            />
          </div>
          <div className="flex gap-2">
            <input
              type="text"
              required
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              placeholder="Escreva sua mensagem para conectar na rede..."
              className="flex-1 min-h-[38px] rounded-lg border border-slate-200 bg-white px-3 text-xs text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none"
            />
            <button
              type="submit"
              disabled={isSending || !message.trim()}
              className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg bg-slate-900 px-3.5 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-50 shrink-0"
            >
              <Send className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{isSending ? 'Enviando...' : 'Responder'}</span>
            </button>
          </div>
        </form>
      )}
    </div>
  );
}

export function NetworkFeedView({
  authUser,
  userProfile,
  personaUserName,
  referenceRegion,
  userLocation,
  isLocating,
  locationError,
  regionalPosts,
  myPosts,
  prefill,
  onClearPrefill,
  onRequestLocation,
  onOpenAuthModal,
  onAddContact,
  onAskInChat,
  onOpenOnGpsMap,
  onOpenCommunicationArea,
}: NetworkFeedViewProps) {
  const defaultSenderType: NetworkSenderType =
    userProfile?.accountType === 'empresario' ? 'grupo_empresarial' : 'pessoa_proxima';
  const defaultDisplayName =
    userProfile?.aiName || userProfile?.fullName || personaUserName || 'Participante IAI';

  const [showComposer, setShowComposer] = useState(true);
  const [senderType, setSenderType] = useState<NetworkSenderType>(defaultSenderType);
  const [authorName, setAuthorName] = useState(defaultDisplayName);
  const [groupName, setGroupName] = useState('');
  const [postKind, setPostKind] = useState<NetworkPostKind>('oferta');
  const [category, setCategory] = useState('Empresarial B2B');
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [regionLabel, setRegionLabel] = useState(referenceRegion);
  const [attachGps, setAttachGps] = useState(true);
  const [radiusKm, setRadiusKm] = useState(20);
  const [durationHours, setDurationHours] = useState(48);
  const [contactChannel, setContactChannel] = useState('');
  const [externalLink, setExternalLink] = useState('');

  const [isPublishing, setIsPublishing] = useState(false);
  const [publishError, setPublishError] = useState<string | null>(null);
  const [publishSuccess, setPublishSuccess] = useState<string | null>(null);

  const [scopeFilter, setScopeFilter] = useState<
    'todos' | 'grupo_empresarial' | 'pessoa_proxima' | 'meus'
  >('todos');
  const [kindFilter, setKindFilter] = useState<'todos' | NetworkPostKind>('todos');
  const [onlyWithin20Km, setOnlyWithin20Km] = useState(false);
  const [searchText, setSearchText] = useState('');
  const [expandedPostId, setExpandedPostId] = useState<string | null>(null);
  const [savedHubIds, setSavedHubIds] = useState<Record<string, boolean>>({});
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [renewHoursById, setRenewHoursById] = useState<Record<string, number>>({});
  const [renewingPostId, setRenewingPostId] = useState<string | null>(null);
  const [removingPostId, setRemovingPostId] = useState<string | null>(null);

  useEffect(() => {
    const id = window.setInterval(() => {
      setNowMs(Date.now());
    }, 60_000);
    return () => window.clearInterval(id);
  }, []);

  useEffect(() => {
    setAuthorName((prev) => (prev.trim() ? prev : defaultDisplayName));
  }, [defaultDisplayName]);

  useEffect(() => {
    if (!prefill) return;
    if (prefill.senderType) setSenderType(prefill.senderType);
    if (prefill.groupName !== undefined) setGroupName(prefill.groupName);
    if (prefill.postKind) setPostKind(prefill.postKind);
    if (prefill.category) setCategory(prefill.category);
    if (prefill.title) setTitle(prefill.title);
    if (prefill.description) setDescription(prefill.description);
    if (prefill.contactChannel) setContactChannel(prefill.contactChannel);
    if (prefill.externalLink) setExternalLink(prefill.externalLink);
    if (prefill.regionLabel) setRegionLabel(prefill.regionLabel);
    if (prefill.openComposer !== false) setShowComposer(true);
    onClearPrefill?.();
  }, [prefill, onClearPrefill]);

  const activeRegionalPosts = useMemo(
    () => regionalPosts.filter((post) => !isDemandExpired(post.expiresAt, nowMs)),
    [regionalPosts, nowMs]
  );

  const activeSourceList = useMemo(
    () => (scopeFilter === 'meus' ? myPosts : activeRegionalPosts),
    [scopeFilter, myPosts, activeRegionalPosts]
  );

  const enrichedPosts = useMemo(() => {
    const q = searchText.trim().toLowerCase();
    return activeSourceList
      .map((post) => {
        const distanceKm =
          userLocation && post.latitude != null && post.longitude != null
            ? calculateDistanceKm(
                userLocation.latitude,
                userLocation.longitude,
                post.latitude,
                post.longitude
              )
            : null;
        return { post, distanceKm };
      })
      .filter(({ post, distanceKm }) => {
        if (scopeFilter === 'grupo_empresarial' && post.senderType !== 'grupo_empresarial') {
          return false;
        }
        if (scopeFilter === 'pessoa_proxima' && post.senderType !== 'pessoa_proxima') {
          return false;
        }
        if (kindFilter !== 'todos' && post.postKind !== kindFilter) {
          return false;
        }
        if (onlyWithin20Km && userLocation) {
          if (distanceKm === null || distanceKm > 20) return false;
        }
        if (!q) return true;
        return (
          post.title.toLowerCase().includes(q) ||
          post.description.toLowerCase().includes(q) ||
          post.authorName.toLowerCase().includes(q) ||
          (post.groupName ?? '').toLowerCase().includes(q) ||
          post.category.toLowerCase().includes(q) ||
          (post.regionLabel ?? '').toLowerCase().includes(q)
        );
      });
  }, [activeSourceList, userLocation, scopeFilter, kindFilter, onlyWithin20Km, searchText]);

  const counts = useMemo(() => {
    const grupos = activeRegionalPosts.filter((p) => p.senderType === 'grupo_empresarial').length;
    const pessoas = activeRegionalPosts.filter((p) => p.senderType === 'pessoa_proxima').length;
    return {
      total: activeRegionalPosts.length,
      grupos,
      pessoas,
      meus: myPosts.length,
    };
  }, [activeRegionalPosts, myPosts]);

  const demandExpirationPreview = useMemo(() => {
    const safeHours = clampDemandDurationHours(durationHours);
    try {
      return new Date(nowMs + safeHours * 3600_000).toLocaleString('pt-BR', {
        day: '2-digit',
        month: '2-digit',
        hour: '2-digit',
        minute: '2-digit',
      });
    } catch {
      return '';
    }
  }, [durationHours, nowMs]);

  const handleRenewPostWindow = async (post: NetworkPost) => {
    const targetHours = clampDemandDurationHours(
      renewHoursById[post.id] ?? post.durationHours ?? 48
    );
    setRenewingPostId(post.id);
    setPublishError(null);
    try {
      await renewNetworkPostWindow(post.id, targetHours);
    } catch (err) {
      setPublishError(
        err instanceof Error ? err.message : 'Não foi possível renovar o prazo da demanda.'
      );
    } finally {
      setRenewingPostId(null);
    }
  };

  const handleRemoveDemandPost = async (postId: string) => {
    setRemovingPostId(postId);
    setPublishError(null);
    try {
      await deleteNetworkPost(postId);
    } catch (err) {
      setPublishError(
        err instanceof Error ? err.message : 'Não foi possível remover a demanda da rede.'
      );
    } finally {
      setRemovingPostId(null);
    }
  };

  const handlePublish = async (e: FormEvent) => {
    e.preventDefault();
    if (!authUser) {
      onOpenAuthModal('register');
      return;
    }

    setPublishError(null);
    setPublishSuccess(null);
    setIsPublishing(true);

    try {
      await publishNetworkPost({
        authorId: authUser.uid,
        authorName,
        senderType,
        groupName: senderType === 'grupo_empresarial' ? groupName : undefined,
        postKind,
        category,
        title,
        description,
        regionLabel,
        latitude: attachGps && userLocation ? userLocation.latitude : undefined,
        longitude: attachGps && userLocation ? userLocation.longitude : undefined,
        radiusKm,
        contactChannel,
        externalLink,
        durationHours: postKind === 'demanda' ? clampDemandDurationHours(durationHours) : undefined,
      });

      setTitle('');
      setDescription('');
      setContactChannel('');
      setExternalLink('');
      setDurationHours(48);
      setPublishSuccess('Lançamento publicado ao vivo na rede regional!');
      setShowComposer(false);
    } catch (err) {
      setPublishError(
        err instanceof Error ? err.message : 'Não foi possível lançar na rede.'
      );
    } finally {
      setIsPublishing(false);
    }
  };

  const handleCopyContact = async (id: string, value: string) => {
    try {
      await navigator.clipboard.writeText(value);
      setCopiedId(id);
      setTimeout(() => setCopiedId(null), 1600);
    } catch {
      // Clipboard unavailable
    }
  };

  const handleSaveToHub = (post: NetworkPost) => {
    onAddContact({
      name: post.groupName ? `${post.groupName} (${post.authorName})` : post.authorName,
      category: post.category,
      intent: post.postKind === 'demanda' ? 'demanda' : post.postKind === 'utilidade' ? 'utilidade' : 'oferta',
      scale: post.senderType === 'grupo_empresarial' ? 'maior' : 'menor',
      phone: post.contactChannel,
      websiteOrMap: post.externalLink,
      region: post.regionLabel || `Raio ${post.radiusKm} km`,
      notes: `${post.title} — ${post.description}`,
    });
    setSavedHubIds((prev) => ({ ...prev, [post.id]: true }));
  };

  return (
    <div className="h-full overflow-y-auto bg-slate-50 px-4 py-6 sm:px-8 sm:py-8">
      <div className="mx-auto max-w-5xl space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-200 pb-5">
          <div>
            <h1 className="text-xl sm:text-2xl font-semibold tracking-tight text-slate-900 flex items-center gap-2">
              <Radio className="h-5 w-5 text-blue-700 shrink-0" aria-hidden="true" />
              <span>Lançar na Rede — Grupos Empresariais e Pessoas Próximas</span>
            </h1>
            <p className="mt-1 text-sm text-slate-500">
              Canal regional em tempo real para empresas, grupos comerciais e pessoas próximas publicarem ofertas, demandas, mutirões e avisos no raio de 20 km.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={onRequestLocation}
              disabled={isLocating}
              className={`inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border px-3 py-2 text-xs font-medium transition-colors ${
                userLocation
                  ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                  : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-100'
              }`}
            >
              <Crosshair className="h-3.5 w-3.5" aria-hidden="true" />
              <span>
                {isLocating
                  ? 'Obtendo GPS...'
                  : userLocation
                  ? `GPS Ativo (${userLocation.latitude.toFixed(2)}, ${userLocation.longitude.toFixed(2)})`
                  : 'Ativar GPS 20 km'}
              </span>
            </button>

            {onOpenCommunicationArea && (
              <button
                type="button"
                onClick={() =>
                  onOpenCommunicationArea({
                    area: 'rede',
                    regionLabel: referenceRegion || undefined,
                    referenceTab: 'Rede',
                  })
                }
                className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-emerald-200 bg-emerald-50 px-3.5 py-2 text-xs font-semibold text-emerald-900 hover:bg-emerald-100 whitespace-nowrap shrink-0"
              >
                <MessageCircle className="h-3.5 w-3.5 text-emerald-700" aria-hidden="true" />
                <span>Comunicar & WhatsApp</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => setShowComposer((prev) => !prev)}
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg bg-blue-700 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-800 whitespace-nowrap shrink-0"
            >
              {showComposer ? (
                <>
                  <X className="h-4 w-4" aria-hidden="true" />
                  <span>Ocultar Formulário</span>
                </>
              ) : (
                <>
                  <Plus className="h-4 w-4" aria-hidden="true" />
                  <span>Lançar na Rede</span>
                </>
              )}
            </button>
          </div>
        </div>

        {!authUser && (
          <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-start gap-3">
              <Lock className="h-5 w-5 text-amber-700 shrink-0 mt-0.5" aria-hidden="true" />
              <div className="text-xs text-amber-950 space-y-1">
                <p className="font-semibold text-sm">
                  Conecte uma conta IA para publicar e acompanhar a rede compartilhada
                </p>
                <p className="leading-relaxed text-amber-900">
                  Grupos empresariais e pessoas próximas utilizam a autenticação da IAI Magnos (CPF, Gmail, Telefone ou GitHub) para lançar na rede com segurança e sem exposição de dados privados.
                </p>
              </div>
            </div>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => onOpenAuthModal('login')}
                className="min-h-[38px] rounded-lg border border-amber-300 bg-white px-3.5 text-xs font-semibold text-amber-950 hover:bg-amber-100"
              >
                Entrar na IA
              </button>
              <button
                type="button"
                onClick={() => onOpenAuthModal('register')}
                className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg bg-slate-900 px-3.5 text-xs font-semibold text-white hover:bg-slate-800"
              >
                <UserPlus className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Criar IA (CPF)</span>
              </button>
            </div>
          </div>
        )}

        {locationError && (
          <div className="rounded-lg border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-xs text-amber-900">
            {locationError} Você ainda pode lançar na rede informando sua cidade/bairro manualmente.
          </div>
        )}

        {publishSuccess && (
          <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs font-medium text-emerald-900 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Check className="h-4 w-4 text-emerald-700 shrink-0" aria-hidden="true" />
              <span>{publishSuccess}</span>
            </div>
            <button
              type="button"
              onClick={() => setPublishSuccess(null)}
              className="text-emerald-800 hover:text-emerald-950"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        )}

        {showComposer && (
          <form
            onSubmit={(e) => void handlePublish(e)}
            className="rounded-xl border border-slate-200 bg-white p-5 space-y-4 shadow-xs"
          >
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
              <div>
                <h2 className="text-sm font-semibold text-slate-900">
                  Novo Lançamento na Rede Regional
                </h2>
                <p className="text-xs text-slate-500">
                  Escolha se está lançando como Grupo Empresarial ou Pessoa Próxima.
                </p>
              </div>
              <span className="inline-flex items-center gap-1.5 rounded-md bg-slate-100 px-2.5 py-1 text-[11px] font-medium text-slate-700 tabular-nums">
                <Radar className="h-3.5 w-3.5 text-blue-700" aria-hidden="true" />
                <span>Alcance: {radiusKm} km</span>
              </span>
            </div>

            {publishError && (
              <div
                role="alert"
                className="flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 p-3 text-xs text-red-900"
              >
                <AlertTriangle className="h-4 w-4 text-red-700 shrink-0 mt-0.5" aria-hidden="true" />
                <span>{publishError}</span>
              </div>
            )}

            {/* Emissor: Grupo Empresarial vs Pessoa Próxima */}
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              <button
                type="button"
                onClick={() => setSenderType('grupo_empresarial')}
                className={`flex items-start gap-3 rounded-xl border p-3.5 text-left transition-colors ${
                  senderType === 'grupo_empresarial'
                    ? 'border-blue-600 bg-blue-50/50'
                    : 'border-slate-200 bg-slate-50 hover:bg-slate-100/60'
                }`}
              >
                <Building2
                  className={`mt-0.5 h-5 w-5 shrink-0 ${
                    senderType === 'grupo_empresarial' ? 'text-blue-700' : 'text-slate-500'
                  }`}
                  aria-hidden="true"
                />
                <div>
                  <div className="text-xs font-semibold text-slate-900">Grupo Empresarial</div>
                  <div className="mt-0.5 text-[11px] text-slate-600">
                    Empresas, cooperativas, fornecedores, redes comerciais ou associações.
                  </div>
                </div>
              </button>

              <button
                type="button"
                onClick={() => setSenderType('pessoa_proxima')}
                className={`flex items-start gap-3 rounded-xl border p-3.5 text-left transition-colors ${
                  senderType === 'pessoa_proxima'
                    ? 'border-emerald-600 bg-emerald-50/50'
                    : 'border-slate-200 bg-slate-50 hover:bg-slate-100/60'
                }`}
              >
                <Users
                  className={`mt-0.5 h-5 w-5 shrink-0 ${
                    senderType === 'pessoa_proxima' ? 'text-emerald-700' : 'text-slate-500'
                  }`}
                  aria-hidden="true"
                />
                <div>
                  <div className="text-xs font-semibold text-slate-900">Pessoa Próxima</div>
                  <div className="mt-0.5 text-[11px] text-slate-600">
                    Cidadão, vizinho, prestador autônomo ou colaborador próximo na região.
                  </div>
                </div>
              </button>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Nome Público de Exibição *
                </label>
                <input
                  type="text"
                  required
                  minLength={2}
                  maxLength={100}
                  value={authorName}
                  onChange={(e) => setAuthorName(e.target.value)}
                  placeholder="Ex: Magnos / Equipe Sul"
                  className="w-full min-h-[40px] rounded-lg border border-slate-200 bg-slate-50 px-3 text-sm focus:border-blue-600 focus:bg-white focus:outline-none"
                />
              </div>

              {senderType === 'grupo_empresarial' ? (
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Nome do Grupo Empresarial / Empresa
                  </label>
                  <input
                    type="text"
                    maxLength={100}
                    value={groupName}
                    onChange={(e) => setGroupName(e.target.value)}
                    placeholder="Ex: Grupo Logístico Centro-Oeste"
                    className="w-full min-h-[40px] rounded-lg border border-slate-200 bg-slate-50 px-3 text-sm focus:border-blue-600 focus:bg-white focus:outline-none"
                  />
                </div>
              ) : (
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Bairro ou Cidade de Referência
                  </label>
                  <input
                    type="text"
                    maxLength={120}
                    value={regionLabel}
                    onChange={(e) => setRegionLabel(e.target.value)}
                    placeholder="Ex: Setor Bueno, Goiânia - GO"
                    className="w-full min-h-[40px] rounded-lg border border-slate-200 bg-slate-50 px-3 text-sm focus:border-blue-600 focus:bg-white focus:outline-none"
                  />
                </div>
              )}

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Tipo de Lançamento na Rede
                </label>
                <select
                  value={postKind}
                  onChange={(e) => setPostKind(e.target.value as NetworkPostKind)}
                  className="w-full min-h-[40px] rounded-lg border border-slate-200 bg-slate-50 px-3 text-sm focus:border-blue-600 focus:bg-white focus:outline-none"
                >
                  <option value="oferta">Oferta de Produto ou Serviço</option>
                  <option value="demanda">Demanda / Estou Procurando</option>
                  <option value="grupo">Grupo Aberto / Rede / Mutirão</option>
                  <option value="utilidade">Utilidade Pública / Aviso Local</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Categoria
                </label>
                <select
                  value={category}
                  onChange={(e) => setCategory(e.target.value)}
                  className="w-full min-h-[40px] rounded-lg border border-slate-200 bg-slate-50 px-3 text-sm focus:border-blue-600 focus:bg-white focus:outline-none"
                >
                  {NETWORK_CATEGORIES.map((cat) => (
                    <option key={cat} value={cat}>
                      {cat}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Título do Lançamento *
              </label>
              <input
                type="text"
                required
                minLength={3}
                maxLength={120}
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Ex: Compra coletiva de embalagens térmicas / Preciso de eletricista próximo"
                className="w-full min-h-[40px] rounded-lg border border-slate-200 bg-slate-50 px-3 text-sm focus:border-blue-600 focus:bg-white focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Detalhes para a Rede Regional *
              </label>
              <textarea
                rows={3}
                required
                minLength={5}
                maxLength={800}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Descreva o produto, serviço, grupo empresarial ou ajuda necessária na região..."
                className="w-full rounded-lg border border-slate-200 bg-slate-50 p-3 text-sm focus:border-blue-600 focus:bg-white focus:outline-none"
              />
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
              {senderType === 'grupo_empresarial' && (
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Cidade / Região de Atuação
                  </label>
                  <input
                    type="text"
                    maxLength={120}
                    value={regionLabel}
                    onChange={(e) => setRegionLabel(e.target.value)}
                    placeholder="Ex: Região Metropolitana"
                    className="w-full min-h-[40px] rounded-lg border border-slate-200 bg-slate-50 px-3 text-sm focus:border-blue-600 focus:bg-white focus:outline-none"
                  />
                </div>
              )}

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Telefone / WhatsApp Público (opcional)
                </label>
                <input
                  type="text"
                  maxLength={80}
                  value={contactChannel}
                  onChange={(e) => setContactChannel(e.target.value)}
                  placeholder="(62) 99999-0000"
                  className="w-full min-h-[40px] rounded-lg border border-slate-200 bg-slate-50 px-3 text-sm focus:border-blue-600 focus:bg-white focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Link HTTPS (opcional)
                </label>
                <input
                  type="url"
                  maxLength={300}
                  value={externalLink}
                  onChange={(e) => setExternalLink(e.target.value)}
                  placeholder="https://..."
                  className="w-full min-h-[40px] rounded-lg border border-slate-200 bg-slate-50 px-3 text-sm focus:border-blue-600 focus:bg-white focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Raio de Alcance GPS (km)
                </label>
                <select
                  value={radiusKm}
                  onChange={(e) => setRadiusKm(Number(e.target.value))}
                  className="w-full min-h-[40px] rounded-lg border border-slate-200 bg-slate-50 px-3 text-sm focus:border-blue-600 focus:bg-white focus:outline-none"
                >
                  <option value={5}>5 km (Bairro próximo)</option>
                  <option value={10}>10 km (Zona local)</option>
                  <option value={20}>20 km (Padrão regional)</option>
                  <option value={50}>50 km (Região ampliada)</option>
                </select>
              </div>
            </div>

            {postKind === 'demanda' && (
              <div className="space-y-2.5 rounded-lg border border-slate-200 bg-slate-50/70 p-3.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-800">
                    <Clock className="h-3.5 w-3.5 text-blue-700" aria-hidden="true" />
                    <span>Permanência da Demanda na Rede (24h até 120h)</span>
                  </div>
                  <span className="text-[11px] font-medium text-blue-700 tabular-nums">
                    Ativa até {demandExpirationPreview} ({durationHours}h)
                  </span>
                </div>

                <div className="flex flex-wrap items-center gap-1.5">
                  {DEMAND_DURATION_PRESETS.map((presetHours) => (
                    <button
                      key={presetHours}
                      type="button"
                      onClick={() => setDurationHours(presetHours)}
                      className={`min-h-[32px] rounded-md border px-2.5 text-xs font-semibold tabular-nums transition-colors ${
                        durationHours === presetHours
                          ? 'border-blue-600 bg-blue-700 text-white'
                          : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-100'
                      }`}
                    >
                      {presetHours}h ({presetHours / 24}d)
                    </button>
                  ))}
                </div>

                <div className="flex flex-wrap items-center gap-3">
                  <input
                    type="range"
                    min={DEMAND_DURATION_MIN_HOURS}
                    max={DEMAND_DURATION_MAX_HOURS}
                    step={1}
                    value={durationHours}
                    onChange={(e) =>
                      setDurationHours(clampDemandDurationHours(Number(e.target.value)))
                    }
                    aria-label="Selecionar duração da demanda regional em horas (24h a 120h)"
                    className="flex-1 min-w-[160px] accent-blue-700"
                  />
                  <div className="flex items-center gap-1.5">
                    <input
                      type="number"
                      min={DEMAND_DURATION_MIN_HOURS}
                      max={DEMAND_DURATION_MAX_HOURS}
                      value={durationHours}
                      onChange={(e) =>
                        setDurationHours(clampDemandDurationHours(Number(e.target.value)))
                      }
                      aria-label="Horas de permanência na rede regional"
                      className="w-20 min-h-[34px] rounded-lg border border-slate-200 bg-white px-2 text-center text-xs font-semibold text-slate-900 tabular-nums focus:border-blue-600 focus:outline-none"
                    />
                    <span className="text-xs text-slate-600">horas</span>
                  </div>
                </div>
              </div>
            )}

            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-3">
              <label className="inline-flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={attachGps}
                  onChange={(e) => {
                    const checked = e.target.checked;
                    setAttachGps(checked);
                    if (checked && !userLocation) {
                      onRequestLocation();
                    }
                  }}
                  className="rounded border-slate-300 text-blue-700"
                />
                <span>
                  Vincular coordenadas GPS ao lançamento{' '}
                  {userLocation
                    ? `(${userLocation.latitude.toFixed(4)}, ${userLocation.longitude.toFixed(4)})`
                    : '(usará seu GPS assim que ativado)'}
                </span>
              </label>

              <button
                type="submit"
                disabled={isPublishing}
                className="inline-flex min-h-[42px] items-center gap-2 rounded-lg bg-slate-900 px-5 py-2 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-50"
              >
                <Radio className="h-4 w-4" aria-hidden="true" />
                <span>{isPublishing ? 'Lançando na Rede...' : 'Lançar na Rede Agora'}</span>
              </button>
            </div>
          </form>
        )}

        {/* Filtros do Radar Regional */}
        <section className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-1 rounded-lg bg-slate-200/70 p-1">
              {(
                [
                  { id: 'todos', label: `Toda a Rede (${counts.total})` },
                  { id: 'grupo_empresarial', label: `Grupos Empresariais (${counts.grupos})` },
                  { id: 'pessoa_proxima', label: `Pessoas Próximas (${counts.pessoas})` },
                  { id: 'meus', label: `Meus (${counts.meus})` },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setScopeFilter(tab.id)}
                  className={`min-h-[34px] rounded-md px-3 py-1 text-xs font-medium transition-colors whitespace-nowrap tabular-nums ${
                    scopeFilter === tab.id
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <select
                value={kindFilter}
                onChange={(e) => setKindFilter(e.target.value as 'todos' | NetworkPostKind)}
                aria-label="Filtrar por tipo de lançamento"
                className="min-h-[38px] rounded-lg border border-slate-200 bg-white px-2.5 text-xs text-slate-700 focus:border-blue-600 focus:outline-none"
              >
                <option value="todos">Todos os tipos</option>
                <option value="oferta">Ofertas</option>
                <option value="demanda">Demandas</option>
                <option value="grupo">Grupos</option>
                <option value="utilidade">Utilidade Pública</option>
              </select>

              {userLocation && (
                <button
                  type="button"
                  onClick={() => setOnlyWithin20Km((prev) => !prev)}
                  className={`inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border px-3 text-xs font-medium transition-colors ${
                    onlyWithin20Km
                      ? 'border-blue-600 bg-blue-50 text-blue-800'
                      : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                  }`}
                >
                  <Radar className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Até 20 km</span>
                </button>
              )}

              <div className="relative w-full sm:w-56">
                <Search
                  className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-slate-400"
                  aria-hidden="true"
                />
                <input
                  type="text"
                  value={searchText}
                  onChange={(e) => setSearchText(e.target.value)}
                  placeholder="Filtrar rede..."
                  className="w-full min-h-[38px] rounded-lg border border-slate-200 bg-white pl-9 pr-3 text-xs text-slate-900 focus:border-blue-600 focus:outline-none"
                />
              </div>
            </div>
          </div>

          {enrichedPosts.length === 0 ? (
            <div className="rounded-xl border border-slate-200 bg-white p-8 text-center space-y-2">
              <Radio className="mx-auto h-6 w-6 text-slate-300" aria-hidden="true" />
              <p className="text-sm font-medium text-slate-700">
                {authUser
                  ? 'Nenhum lançamento encontrado para este filtro na rede.'
                  : 'Entre com sua conta IA para visualizar os lançamentos ao vivo da rede regional.'}
              </p>
              <p className="text-xs text-slate-500">
                Use o formulário acima para lançar uma oferta, demanda, grupo empresarial ou aviso para pessoas próximas.
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              {enrichedPosts.map(({ post, distanceKm }) => {
                const isMine = authUser?.uid === post.authorId;
                const isExpanded = expandedPostId === post.id;
                const isSaved = Boolean(savedHubIds[post.id]);
                const within20 = distanceKm !== null && distanceKm <= 20;
                const isExpired = isDemandExpired(post.expiresAt, nowMs);
                const remainingLabel =
                  post.postKind === 'demanda' || post.expiresAt
                    ? formatDemandRemaining(post.expiresAt, post.durationHours, nowMs)
                    : '';
                const selectedRenewHours = clampDemandDurationHours(
                  renewHoursById[post.id] ?? post.durationHours ?? 48
                );

                return (
                  <article
                    key={post.id}
                    className={`rounded-xl border bg-white p-4 sm:p-5 transition-colors ${
                      post.status === 'encerrado' || isExpired
                        ? 'border-slate-200 bg-slate-50/70 opacity-90'
                        : 'border-slate-200 hover:border-slate-300'
                    }`}
                  >
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div className="space-y-1 min-w-0">
                        <div className="flex flex-wrap items-center gap-2 text-xs">
                          <span
                            className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[11px] font-semibold ${
                              post.senderType === 'grupo_empresarial'
                                ? 'border-slate-300 bg-slate-100 text-slate-800'
                                : 'border-emerald-200 bg-emerald-50 text-emerald-800'
                            }`}
                          >
                            {post.senderType === 'grupo_empresarial' ? (
                              <Building2 className="h-3 w-3" aria-hidden="true" />
                            ) : (
                              <Users className="h-3 w-3" aria-hidden="true" />
                            )}
                            <span>
                              {post.senderType === 'grupo_empresarial'
                                ? 'Grupo Empresarial'
                                : 'Pessoa Próxima'}
                            </span>
                          </span>

                          <span
                            className={`inline-flex items-center rounded-md border px-2 py-0.5 text-[11px] font-semibold ${kindBadgeStyle(
                              post.postKind
                            )}`}
                          >
                            {kindLabel(post.postKind)}
                          </span>

                          <span className="text-[11px] font-medium text-slate-600">
                            {post.category}
                          </span>

                          {post.status === 'encerrado' && (
                            <span className="rounded bg-slate-200 px-2 py-0.5 text-[11px] font-semibold text-slate-700">
                              Encerrado
                            </span>
                          )}
                        </div>

                        <h3 className="text-base font-semibold text-slate-900">{post.title}</h3>
                        <div className="flex flex-wrap items-center gap-1.5 text-xs text-slate-500 tabular-nums">
                          <span className="font-medium text-slate-700">
                            {post.groupName ? `${post.groupName} · ${post.authorName}` : post.authorName}
                          </span>
                          {post.regionLabel && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span>{post.regionLabel}</span>
                            </>
                          )}
                          <span aria-hidden="true">·</span>
                          <span>{formatDateTime(post.createdAt)}</span>
                          {post.durationHours && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span>Prazo {post.durationHours}h</span>
                            </>
                          )}
                          {remainingLabel && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span
                                className={
                                  isExpired
                                    ? 'font-semibold text-amber-800'
                                    : 'font-medium text-emerald-700'
                                }
                              >
                                {remainingLabel}
                              </span>
                            </>
                          )}
                        </div>
                      </div>

                      <div className="flex flex-col items-end gap-1 shrink-0">
                        {distanceKm !== null ? (
                          <span
                            className={`rounded-md px-2.5 py-1 text-xs font-semibold tabular-nums ${
                              within20
                                ? 'bg-blue-50 text-blue-800 border border-blue-200'
                                : 'bg-slate-100 text-slate-700'
                            }`}
                          >
                            a {distanceKm.toFixed(1)} km
                          </span>
                        ) : (
                          <span className="rounded-md bg-slate-100 px-2.5 py-1 text-[11px] font-medium text-slate-600 tabular-nums">
                            Raio {post.radiusKm} km
                          </span>
                        )}
                      </div>
                    </div>

                    <p className="mt-3 text-sm text-slate-700 leading-relaxed whitespace-pre-wrap">
                      {post.description}
                    </p>

                    <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-slate-100 pt-3">
                      <button
                        type="button"
                        onClick={() =>
                          setExpandedPostId((prev) => (prev === post.id ? null : post.id))
                        }
                        className={`inline-flex min-h-[34px] items-center gap-1.5 rounded-lg px-3 text-xs font-semibold transition-colors ${
                          isExpanded
                            ? 'bg-slate-900 text-white'
                            : 'border border-slate-200 bg-slate-50 text-slate-800 hover:bg-slate-100'
                        }`}
                      >
                        <MessageSquare className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>{isExpanded ? 'Ocultar Respostas' : 'Responder / Conectar'}</span>
                      </button>

                      {post.contactChannel && (
                        <>
                          <a
                            href={`tel:${post.contactChannel.replace(/[^\d+]/g, '')}`}
                            className="inline-flex min-h-[34px] items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-medium text-slate-800 hover:bg-slate-50 tabular-nums"
                          >
                            <Phone className="h-3.5 w-3.5 text-blue-700" aria-hidden="true" />
                            <span>{post.contactChannel}</span>
                          </a>
                          {(() => {
                            const extracted = extractWhatsappFromText(post.contactChannel);
                            const waUrl = buildWhatsappUrl(
                              extracted,
                              `Olá ${post.groupName || post.authorName}! Vi sua publicação "${post.title}" na Rede Regional do IAI Magnos.`
                            );
                            return waUrl ? (
                              <a
                                href={waUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex min-h-[34px] items-center gap-1 rounded-lg bg-emerald-700 px-2.5 text-xs font-semibold text-white hover:bg-emerald-800"
                              >
                                <MessageCircle className="h-3.5 w-3.5" aria-hidden="true" />
                                <span>WhatsApp</span>
                              </a>
                            ) : null;
                          })()}
                          <button
                            type="button"
                            onClick={() => void handleCopyContact(post.id, post.contactChannel!)}
                            aria-label="Copiar contato"
                            className="inline-flex min-h-[34px] items-center justify-center rounded-lg border border-slate-200 bg-white px-2 text-xs text-slate-600 hover:bg-slate-50"
                          >
                            {copiedId === post.id ? (
                              <Check className="h-3.5 w-3.5 text-emerald-600" aria-hidden="true" />
                            ) : (
                              <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                            )}
                          </button>
                        </>
                      )}

                      {onOpenCommunicationArea && (
                        <button
                          type="button"
                          onClick={() =>
                            onOpenCommunicationArea({
                              area: 'rede',
                              subject: post.title,
                              message: post.description,
                              regionLabel: post.regionLabel || referenceRegion || undefined,
                              whatsappPhone: extractWhatsappFromText(post.contactChannel) || undefined,
                              referenceTab: 'Rede',
                            })
                          }
                          className="inline-flex min-h-[34px] items-center gap-1 rounded-lg border border-emerald-200 bg-emerald-50 px-2.5 text-xs font-semibold text-emerald-800 hover:bg-emerald-100"
                        >
                          <MessageCircle className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>Comunicar</span>
                        </button>
                      )}

                      {post.externalLink && (
                        <a
                          href={post.externalLink}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex min-h-[34px] items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-medium text-blue-700 hover:bg-blue-50"
                        >
                          <span>Link</span>
                          <ExternalLink className="h-3 w-3" aria-hidden="true" />
                        </a>
                      )}

                      {post.latitude != null && post.longitude != null && (
                        <button
                          type="button"
                          onClick={() => onOpenOnGpsMap(post)}
                          className="inline-flex min-h-[34px] items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-medium text-blue-700 hover:bg-blue-50"
                        >
                          <MapPin className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>Mapa 20 km</span>
                        </button>
                      )}

                      <button
                        type="button"
                        onClick={() => handleSaveToHub(post)}
                        disabled={isSaved}
                        className="inline-flex min-h-[34px] items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:border-emerald-200 disabled:bg-emerald-50 disabled:text-emerald-800"
                      >
                        {isSaved ? (
                          <>
                            <Check className="h-3.5 w-3.5" aria-hidden="true" />
                            <span>Salvo</span>
                          </>
                        ) : (
                          <>
                            <BookmarkPlus className="h-3.5 w-3.5" aria-hidden="true" />
                            <span>Hub</span>
                          </>
                        )}
                      </button>

                      <button
                        type="button"
                        onClick={() =>
                          onAskInChat(
                            `Analise este lançamento na rede regional (${
                              post.senderType === 'grupo_empresarial'
                                ? 'Grupo Empresarial'
                                : 'Pessoa Próxima'
                            } - ${post.groupName || post.authorName}): "${post.title}" (${
                              post.description
                            }). Como posso responder, conectar ou encontrar opções complementares na região?`
                          )
                        }
                        className="inline-flex min-h-[34px] items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                      >
                        <span>IAI</span>
                      </button>

                      {isMine && (
                        <div className="ml-auto flex flex-wrap items-center gap-1.5">
                          {post.status === 'ativo' && (post.postKind === 'demanda' || post.expiresAt) && (
                            <>
                              <select
                                value={selectedRenewHours}
                                onChange={(e) =>
                                  setRenewHoursById((prev) => ({
                                    ...prev,
                                    [post.id]: clampDemandDurationHours(Number(e.target.value)),
                                  }))
                                }
                                aria-label={`Prazo de renovação para ${post.title}`}
                                className="min-h-[34px] rounded-lg border border-slate-200 bg-slate-50 px-2 text-xs font-semibold text-slate-800 tabular-nums"
                              >
                                {DEMAND_DURATION_PRESETS.map((h) => (
                                  <option key={h} value={h}>
                                    {h}h
                                  </option>
                                ))}
                              </select>
                              <button
                                type="button"
                                disabled={renewingPostId === post.id}
                                onClick={() => void handleRenewPostWindow(post)}
                                className="inline-flex min-h-[34px] items-center gap-1 rounded-lg border border-blue-200 bg-blue-50 px-2.5 text-xs font-semibold text-blue-800 hover:bg-blue-100 disabled:opacity-50"
                              >
                                <RefreshCw
                                  className={`h-3.5 w-3.5 ${renewingPostId === post.id ? 'animate-spin' : ''}`}
                                  aria-hidden="true"
                                />
                                <span>Renovar</span>
                              </button>
                              <button
                                type="button"
                                disabled={removingPostId === post.id}
                                onClick={() => void handleRemoveDemandPost(post.id)}
                                className="inline-flex min-h-[34px] items-center gap-1 rounded-lg border border-red-200 bg-red-50 px-2.5 text-xs font-semibold text-red-700 hover:bg-red-100 disabled:opacity-50"
                              >
                                <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                                <span>
                                  {removingPostId === post.id ? 'Removendo...' : 'Remover demanda'}
                                </span>
                              </button>
                            </>
                          )}
                          {post.status === 'ativo' && (
                            <button
                              type="button"
                              onClick={() => void closeNetworkPost(post.id)}
                              className="inline-flex min-h-[34px] items-center rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-medium text-slate-700 hover:bg-slate-100"
                            >
                              Encerrar
                            </button>
                          )}
                          {!(post.status === 'ativo' && (post.postKind === 'demanda' || post.expiresAt)) && (
                            <button
                              type="button"
                              onClick={() => void deleteNetworkPost(post.id)}
                              aria-label={`Excluir ${post.title}`}
                              className="inline-flex min-h-[34px] items-center justify-center rounded-lg border border-slate-200 bg-white px-2.5 text-xs text-red-600 hover:bg-red-50"
                            >
                              <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                            </button>
                          )}
                        </div>
                      )}
                    </div>

                    {isExpanded && (
                      <PostRepliesThread
                        post={post}
                        authUser={authUser}
                        defaultSenderType={defaultSenderType}
                        defaultDisplayName={defaultDisplayName}
                      />
                    )}
                  </article>
                );
              })}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
