import { APIProvider } from '@vis.gl/react-google-maps';
import { onAuthStateChanged, type User as FirebaseUser } from 'firebase/auth';
import { Users } from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ActivitiesView } from './components/ActivitiesView';
import { ApiRagWorkspaceView } from './components/ApiRagWorkspaceView';
import { AppLockGate } from './components/AppLockGate';
import { AtlasMapsNetworkPanel } from './components/AtlasMapsNetworkPanel';
import { AuthModal, type AuthModalMode } from './components/AuthModal';
import { BusinessHubView } from './components/BusinessHubView';
import { ChatWorkspace } from './components/ChatWorkspace';
import { CommunicationHubView } from './components/CommunicationHubView';
import { ContactsHubPanel } from './components/ContactsHubPanel';
import { LegalDocsView, type LegalDocTab } from './components/LegalDocsView';
import { MobileAppShell } from './components/layout/MobileAppShell';
import { SiteHeader } from './components/layout/SiteHeader';
import { NetworkFeedView, type NetworkComposerPrefill } from './components/NetworkFeedView';
import { PersonaEditor } from './components/PersonaEditor';
import { PublicCulturalActivitiesView } from './components/PublicCulturalActivitiesView';
import { OfflineStatusBanner } from './components/PWAInstallButton';
import {
  RegionGeocoderBridge,
  type DetectedRegionInfo,
} from './components/RegionGeocoderBridge';
import { RegionalGpsMapView } from './components/RegionalGpsMapView';
import { SettingsView } from './components/SettingsView';
import { Sidebar } from './components/Sidebar';
import type { StructuredProtocolSubmitPayload } from './components/StructuredHealthSecurityPanel';
import { TjeAuthorizationModal } from './components/TjeAuthorizationModal';
import { UrgencyModal } from './components/UrgencyModal';
import { UrgencyView } from './components/UrgencyView';
import { auth } from './firebase';
import { useViewportSurface } from './hooks/useViewportSurface';
import {
  loadAccessLockConfig,
  loadSavedIaList,
  type AccessLockConfig,
} from './services/accessLockService';
import { buildAnalyticalSnapshotPayload } from './services/analyticsService';
import {
  closeAtlasAccessNodeRemote,
  deleteAtlasAccessNodeRemote,
  loadLocalAtlasNodes,
  publishAtlasAccessNodeRemote,
  saveLocalAtlasNodes,
  subscribeAtlasAccessNodes,
  type PublishAtlasNodeInput,
} from './services/atlasNetworkService';
import {
  closeCommunicationMessageRemote,
  deleteCommunicationMessageRemote,
  loadLocalCommunicationMessages,
  loadLocalCommunicationReplies,
  publishCommunicationMessageRemote,
  saveLocalCommunicationMessages,
  saveLocalCommunicationReplies,
  subscribeCommunicationMessages,
} from './services/communicationService';
import {
  ensureConversationExists,
  removeConversationRecord,
  removeUserContact,
  saveConversationMessage,
  saveUserContact,
  subscribeConversationMessages,
  subscribeUserContacts,
  subscribeUserConversations,
  updateConversationRecord,
  type RemoteConversationMeta,
} from './services/firestoreSyncService';
import {
  subscribeMyNetworkPosts,
  subscribeRegionalNetworkPosts,
} from './services/networkService';
import {
  deleteUserRagAgentFromCloud,
  deleteUserRagDocFromCloud,
  getStarterRagAgents,
  getStarterRagDocuments,
  loadLocalRagAgents,
  loadLocalRagDocuments,
  saveLocalRagAgents,
  saveLocalRagDocuments,
  saveUserRagAgentToCloud,
  saveUserRagDocToCloud,
  subscribeUserRagAgents,
  subscribeUserRagDocuments,
  syncRagAgentToApiServer,
} from './services/ragAgentService';
import {
  subscribeSectorNetworks,
  subscribeSectorRecords,
} from './services/sectorNetworkService';
import {
  deleteEmergencyProtocolRemote,
  deleteTjeAuthorizationRemote,
  isTjeAuthorizationActive,
  loadLocalEmergencyProtocols,
  loadLocalTjeAuthorizations,
  revokeTjeAuthorizationRemote,
  saveEmergencyProtocolRemote,
  saveLocalEmergencyProtocols,
  saveLocalTjeAuthorizations,
  saveTjeAuthorizationRemote,
  subscribeEmergencyProtocols,
  subscribeTjeAuthorizations,
  updateEmergencyProtocolStatusRemote,
} from './services/tjeEmergencyService';
import {
  deleteUrgentItemRemote,
  loadLocalUrgentItems,
  saveLocalUrgentItems,
  saveUrgentItemRemote,
  subscribeUrgentItems,
  updateUrgentItemStatusRemote,
} from './services/urgencyService';
import {
  fetchUserPrivateDetails,
  fetchUserProfile,
  logoutUser,
  syncLocalIaLockCache,
} from './services/userService';
import { DEFAULT_PERSONA_CONFIG, DEFAULT_SYSTEM_CONTACTS } from './types';
import type {
  AtlasAccessNode,
  ChatMessage,
  CommunicationArea,
  CommunicationComposerPrefill,
  CommunicationMessage,
  CommunicationReply,
  CommunicationSenderRole,
  ContactHubEntry,
  Conversation,
  EmergencyProtocolRecord,
  HealthSecurityDomain,
  NetworkPost,
  PersonaConfig,
  QueuedAiQuestion,
  RagAgent,
  RagKnowledgeDoc,
  SavedIaSummary,
  SectorNetwork,
  SectorRecord,
  StructuredChatMode,
  ThinkingLevelOption,
  TjeAuthorization,
  TjeAuthorizationScope,
  TriageSeverity,
  UrgencyModalPrefill,
  UrgentItem,
  UrgentItemKind,
  UrgentPriority,
  UrgentSourceContext,
  UrgentStatus,
  UserCoordinates,
  UserPrivateDetails,
  UserProfile,
  WorkspaceTab,
} from './types';
import { COMMUNICATION_AREAS } from './services/communicationService';
import { ApiHttpError, parseApiJsonResponse } from './utils/apiResponse';
import { buildSystemInstruction } from './utils/promptBuilder';

const STORAGE_CONVS_KEY = 'iai_magnos_conversations_v1';
const STORAGE_PERSONA_KEY = 'iai_magnos_persona_v2';
const STORAGE_CONTACTS_KEY = 'iai_magnos_contacts_v1';
const STORAGE_REGION_LOCATOR_KEY = 'iai_magnos_region_locator_v1';
const STORAGE_QUEUED_QUESTIONS_KEY = 'iai_magnos_queued_questions_v1';
const STORAGE_RAG_ENABLED_KEY = 'iai_magnos_rag_enabled_v1';
const STORAGE_RAG_EMBEDDINGS_KEY = 'iai_magnos_rag_embeddings_v1';
const STORAGE_SHOW_RAG_BUTTON_KEY = 'iai_magnos_show_rag_button_v1';
const GOOGLE_MAPS_API_KEY = import.meta.env.VITE_GOOGLE_MAPS_API_KEY ?? '';

function createEmptyConversation(): Conversation {
  const now = new Date().toISOString();
  return {
    id: crypto.randomUUID(),
    title: 'Nova conversa',
    createdAt: now,
    updatedAt: now,
    messages: [],
  };
}

function loadInitialConversations(): Conversation[] {
  try {
    const raw = localStorage.getItem(STORAGE_CONVS_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Conversation[];
      if (Array.isArray(parsed) && parsed.length > 0) {
        return parsed;
      }
    }
  } catch {
    // Ignore invalid storage
  }
  return [createEmptyConversation()];
}

const PREVIOUS_DEFAULT_INSTRUCTION =
  'Você é a IAI Magnos (Inteligência Artificial Internacional). Comunique-se em português do Brasil com clareza, precisão e cordialidade.';

function loadInitialPersona(): PersonaConfig {
  try {
    const raw = localStorage.getItem(STORAGE_PERSONA_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<PersonaConfig>;
      const migratedInstruction =
        !parsed.additionalInstruction ||
        parsed.additionalInstruction === PREVIOUS_DEFAULT_INSTRUCTION
          ? DEFAULT_PERSONA_CONFIG.additionalInstruction
          : parsed.additionalInstruction;
      const rawThinking = (parsed.thinkingLevel as string | undefined)?.toLowerCase();
      const clampedThinkingLevel: ThinkingLevelOption =
        rawThinking === 'low' ? 'low' : 'medium';
      return {
        ...DEFAULT_PERSONA_CONFIG,
        ...parsed,
        thinkingLevel: clampedThinkingLevel,
        analyticalBaseEnabled: parsed.analyticalBaseEnabled ?? true,
        additionalInstruction: migratedInstruction,
        tools: {
          ...DEFAULT_PERSONA_CONFIG.tools,
          ...(parsed.tools ?? {}),
        },
      };
    }
  } catch {
    // Ignore invalid storage
  }
  return DEFAULT_PERSONA_CONFIG;
}

function loadInitialContacts(): ContactHubEntry[] {
  try {
    const raw = localStorage.getItem(STORAGE_CONTACTS_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as ContactHubEntry[];
      if (Array.isArray(parsed) && parsed.length > 0) {
        return parsed;
      }
    }
  } catch {
    // Ignore invalid storage
  }
  return DEFAULT_SYSTEM_CONTACTS;
}

function loadInitialQueuedQuestions(): QueuedAiQuestion[] {
  try {
    const raw = localStorage.getItem(STORAGE_QUEUED_QUESTIONS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as QueuedAiQuestion[];
    if (!Array.isArray(parsed)) return [];
    return parsed.map((q) =>
      q.status === 'respondendo' ? { ...q, status: 'pendente' } : q
    );
  } catch {
    return [];
  }
}

export default function App() {
  const [localConversations, setLocalConversations] =
    useState<Conversation[]>(loadInitialConversations);
  const [localContacts, setLocalContacts] = useState<ContactHubEntry[]>(loadInitialContacts);
  const [persona, setPersona] = useState<PersonaConfig>(loadInitialPersona);

  const [authUser, setAuthUser] = useState<FirebaseUser | null>(null);
  const [userProfile, setUserProfile] = useState<UserProfile | null>(null);
  const [privateDetails, setPrivateDetails] = useState<UserPrivateDetails | null>(null);
  const [pendingGoogleUser, setPendingGoogleUser] = useState<FirebaseUser | null>(null);
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [authModalMode, setAuthModalMode] = useState<AuthModalMode>('register');
  const [fatalError, setFatalError] = useState<Error | null>(null);

  const [remoteConvs, setRemoteConvs] = useState<RemoteConversationMeta[]>([]);
  const [draftConvs, setDraftConvs] = useState<Conversation[]>([]);
  const [remoteMessagesByConv, setRemoteMessagesByConv] = useState<Record<string, ChatMessage[]>>(
    {}
  );
  const [remoteContacts, setRemoteContacts] = useState<ContactHubEntry[]>([]);

  const messageExtrasRef = useRef<
    Map<
      string,
      {
        steps?: ChatMessage['steps'];
        groundingLinks?: ChatMessage['groundingLinks'];
        ragCitations?: ChatMessage['ragCitations'];
        thinkingLevel?: ChatMessage['thinkingLevel'];
        usage?: ChatMessage['usage'];
      }
    >
  >(new Map());
  const [transientErrorsByConv, setTransientErrorsByConv] = useState<
    Record<string, ChatMessage[]>
  >({});

  const [savedIaList, setSavedIaList] = useState<SavedIaSummary[]>(loadSavedIaList);
  const [lockScopeKey, setLockScopeKey] = useState<string>(
    () => loadSavedIaList()[0]?.uid || 'local'
  );
  const [lockConfig, setLockConfig] = useState<AccessLockConfig | null>(() =>
    loadAccessLockConfig(loadSavedIaList()[0]?.uid || 'local')
  );
  const [isAppUnlocked, setIsAppUnlocked] = useState(false);
  const [isReconfiguringLock, setIsReconfiguringLock] = useState(false);
  const [exitNotice, setExitNotice] = useState<string | null>(null);

  const [activeId, setActiveId] = useState<string>(() => localConversations[0]?.id ?? '');
  const [activeTab, setActiveTab] = useState<WorkspaceTab>('chat');
  const [isLoading, setIsLoading] = useState(false);
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [hubOpen, setHubOpen] = useState(false);

  const [userLocation, setUserLocation] = useState<UserCoordinates | null>(null);
  const [isLocating, setIsLocating] = useState(false);
  const [locationError, setLocationError] = useState<string | null>(null);
  const [liveTrackingEnabled, setLiveTrackingEnabled] = useState(false);
  const [regionLocatorEnabled, setRegionLocatorEnabled] = useState<boolean>(() => {
    try {
      return localStorage.getItem(STORAGE_REGION_LOCATOR_KEY) !== 'false';
    } catch {
      return true;
    }
  });
  const [detectedRegion, setDetectedRegion] = useState<DetectedRegionInfo | null>(null);
  const [regionForceToken, setRegionForceToken] = useState(0);
  const [mapsQuotaExceeded, setMapsQuotaExceeded] = useState(false);
  const watchPositionIdRef = useRef<number | null>(null);
  const autoLocateAttemptedRef = useRef(false);

  const [regionalNetworkPosts, setRegionalNetworkPosts] = useState<NetworkPost[]>([]);
  const [myNetworkPosts, setMyNetworkPosts] = useState<NetworkPost[]>([]);
  const [networkPrefill, setNetworkPrefill] = useState<NetworkComposerPrefill | null>(null);
  const [focusedNetworkPost, setFocusedNetworkPost] = useState<NetworkPost | null>(null);
  const [sectorNetworks, setSectorNetworks] = useState<SectorNetwork[]>([]);
  const [sectorRecords, setSectorRecords] = useState<SectorRecord[]>([]);
  const [requestedSectorFilter, setRequestedSectorFilter] = useState<{
    networkId?: string;
    ramo?: string;
    setor?: string;
    focusRecord?: SectorRecord;
  } | null>(null);
  const [localUrgentItems, setLocalUrgentItems] = useState<UrgentItem[]>(loadLocalUrgentItems);
  const [remoteUrgentItems, setRemoteUrgentItems] = useState<UrgentItem[]>([]);
  const [urgencyModalOpen, setUrgencyModalOpen] = useState(false);
  const [urgencyModalPrefill, setUrgencyModalPrefill] = useState<UrgencyModalPrefill | null>(null);
  const [focusedUrgentItem, setFocusedUrgentItem] = useState<UrgentItem | null>(null);
  const [requestedGpsCategory, setRequestedGpsCategory] = useState<string | null>(null);
  const [requestedGpsQuery, setRequestedGpsQuery] = useState<string | null>(null);
  const [focusPatternSection, setFocusPatternSection] = useState(false);
  const [legalInitialTab, setLegalInitialTab] = useState<LegalDocTab>('privacidade');
  const {
    preference: surfacePreference,
    setPreference: setSurfacePreference,
    activeSurface,
    isNarrowScreen,
  } = useViewportSurface();

  const [structuredMode, setStructuredMode] = useState<StructuredChatMode>('padrao');
  const [localTjeAuthorizations, setLocalTjeAuthorizations] = useState<TjeAuthorization[]>(
    loadLocalTjeAuthorizations
  );
  const [remoteTjeAuthorizations, setRemoteTjeAuthorizations] = useState<TjeAuthorization[]>([]);
  const [selectedTjeAuthId, setSelectedTjeAuthId] = useState<string | null>(null);
  const [tjeModalOpen, setTjeModalOpen] = useState(false);
  const [localEmergencyProtocols, setLocalEmergencyProtocols] = useState<
    EmergencyProtocolRecord[]
  >(loadLocalEmergencyProtocols);
  const [remoteEmergencyProtocols, setRemoteEmergencyProtocols] = useState<
    EmergencyProtocolRecord[]
  >([]);
  const [healthSecurityContext, setHealthSecurityContext] = useState<{
    domain: HealthSecurityDomain;
    severity: TriageSeverity;
    networkTarget: string;
  }>({
    domain: 'integrada',
    severity: 'laranja',
    networkTarget: 'Redes de Saúde e Segurança',
  });
  const [localAtlasNodes, setLocalAtlasNodes] = useState<AtlasAccessNode[]>(loadLocalAtlasNodes);
  const [remoteAtlasNodes, setRemoteAtlasNodes] = useState<AtlasAccessNode[]>([]);
  const [focusedAtlasNode, setFocusedAtlasNode] = useState<AtlasAccessNode | null>(null);
  const [localCommMessages, setLocalCommMessages] = useState<CommunicationMessage[]>(
    loadLocalCommunicationMessages
  );
  const [remoteCommMessages, setRemoteCommMessages] = useState<CommunicationMessage[]>([]);
  const [localCommReplies, setLocalCommReplies] = useState<
    Record<string, CommunicationReply[]>
  >(loadLocalCommunicationReplies);
  const [commPrefill, setCommPrefill] = useState<CommunicationComposerPrefill | null>(null);
  const [queuedQuestions, setQueuedQuestions] = useState<QueuedAiQuestion[]>(
    loadInitialQueuedQuestions
  );
  const [isProcessingQueue, setIsProcessingQueue] = useState(false);
  const [ragEnabled, setRagEnabled] = useState<boolean>(() => {
    try {
      return localStorage.getItem(STORAGE_RAG_ENABLED_KEY) !== 'false';
    } catch {
      return true;
    }
  });
  const [ragUseEmbeddings, setRagUseEmbeddings] = useState<boolean>(() => {
    try {
      return localStorage.getItem(STORAGE_RAG_EMBEDDINGS_KEY) !== 'false';
    } catch {
      return true;
    }
  });
  const [showRagButtonInChat, setShowRagButtonInChat] = useState<boolean>(() => {
    try {
      return localStorage.getItem(STORAGE_SHOW_RAG_BUTTON_KEY) !== 'false';
    } catch {
      return true;
    }
  });
  const [localRagAgents, setLocalRagAgents] = useState<RagAgent[]>(loadLocalRagAgents);
  const [remoteRagAgents, setRemoteRagAgents] = useState<RagAgent[]>([]);
  const [localRagDocs, setLocalRagDocs] = useState<RagKnowledgeDoc[]>(loadLocalRagDocuments);
  const [remoteRagDocs, setRemoteRagDocs] = useState<RagKnowledgeDoc[]>([]);

  useEffect(() => {
    const onQuotaExceeded = () => setMapsQuotaExceeded(true);
    window.addEventListener('gmp-quota-exceeded', onQuotaExceeded);
    return () => window.removeEventListener('gmp-quota-exceeded', onQuotaExceeded);
  }, []);

  if (fatalError) {
    throw fatalError;
  }

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_CONVS_KEY, JSON.stringify(localConversations));
    } catch {
      // Ignore storage quota error
    }
  }, [localConversations]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_PERSONA_KEY, JSON.stringify(persona));
    } catch {
      // Ignore storage quota error
    }
  }, [persona]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_CONTACTS_KEY, JSON.stringify(localContacts));
    } catch {
      // Ignore storage quota error
    }
  }, [localContacts]);

  useEffect(() => {
    saveLocalUrgentItems(localUrgentItems);
  }, [localUrgentItems]);

  useEffect(() => {
    saveLocalTjeAuthorizations(localTjeAuthorizations);
  }, [localTjeAuthorizations]);

  useEffect(() => {
    saveLocalEmergencyProtocols(localEmergencyProtocols);
  }, [localEmergencyProtocols]);

  useEffect(() => {
    saveLocalAtlasNodes(localAtlasNodes);
  }, [localAtlasNodes]);

  useEffect(() => {
    saveLocalCommunicationMessages(localCommMessages);
  }, [localCommMessages]);

  useEffect(() => {
    saveLocalCommunicationReplies(localCommReplies);
  }, [localCommReplies]);

  useEffect(() => {
    saveLocalRagAgents(localRagAgents);
  }, [localRagAgents]);

  useEffect(() => {
    saveLocalRagDocuments(localRagDocs);
  }, [localRagDocs]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_RAG_ENABLED_KEY, ragEnabled ? 'true' : 'false');
    } catch {
      // Ignore storage error
    }
  }, [ragEnabled]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_RAG_EMBEDDINGS_KEY, ragUseEmbeddings ? 'true' : 'false');
    } catch {
      // Ignore storage error
    }
  }, [ragUseEmbeddings]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_SHOW_RAG_BUTTON_KEY, showRagButtonInChat ? 'true' : 'false');
    } catch {
      // Ignore storage error
    }
  }, [showRagButtonInChat]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_QUEUED_QUESTIONS_KEY, JSON.stringify(queuedQuestions));
    } catch {
      // Ignore storage quota error
    }
  }, [queuedQuestions]);

  const applyProfileToPersona = useCallback((profile: UserProfile) => {
    setPersona((prev) => ({
      ...prev,
      userName: profile.aiName || profile.fullName || prev.userName,
      referenceRegion: profile.region || prev.referenceRegion,
    }));
  }, []);

  useEffect(() => {
    let cancelled = false;
    const unsubscribe = onAuthStateChanged(auth, async (user) => {
      if (cancelled) return;
      setAuthUser(user);

      if (!user) {
        setUserProfile(null);
        setPrivateDetails(null);
        setPendingGoogleUser(null);
        setRemoteConvs([]);
        setDraftConvs([]);
        setRemoteMessagesByConv({});
        setRemoteContacts([]);
        setTransientErrorsByConv({});
        setRegionalNetworkPosts([]);
        setMyNetworkPosts([]);
        setSectorNetworks([]);
        setSectorRecords([]);
        setRemoteUrgentItems([]);
        setRemoteTjeAuthorizations([]);
        setRemoteEmergencyProtocols([]);
        setRemoteAtlasNodes([]);
        setRemoteCommMessages([]);
        return;
      }

      try {
        let profile = await fetchUserProfile(user.uid);
        if (!profile && user.email?.endsWith('@cpf.iaimagnos.app')) {
          await new Promise((resolve) => setTimeout(resolve, 600));
          if (cancelled) return;
          profile = await fetchUserProfile(user.uid);
        }
        if (cancelled) return;

        if (profile) {
          const priv = await fetchUserPrivateDetails(user.uid);
          if (cancelled) return;
          setUserProfile(profile);
          setPrivateDetails(priv);
          setPendingGoogleUser(null);
          applyProfileToPersona(profile);

          const syncedLock = syncLocalIaLockCache(profile, priv);
          setSavedIaList(loadSavedIaList());
          setLockScopeKey(profile.uid);
          setLockConfig(syncedLock ?? loadAccessLockConfig(profile.uid));
        } else if (user.providerData.some((p) => p.providerId === 'google.com')) {
          setUserProfile(null);
          setPrivateDetails(null);
          setPendingGoogleUser(user);
          setAuthModalOpen(true);
        }
      } catch (err) {
        if (!cancelled && err instanceof Error) {
          setFatalError(err);
        }
      }
    });

    return () => {
      cancelled = true;
      unsubscribe();
    };
  }, [applyProfileToPersona]);

  useEffect(() => {
    if (!authUser) return;

    const unsubContacts = subscribeUserContacts(
      authUser.uid,
      (items) => setRemoteContacts(items),
      (err) => setFatalError(err)
    );

    const unsubConvs = subscribeUserConversations(
      authUser.uid,
      (metas) => {
        setRemoteConvs(metas);
        setDraftConvs((prev) => prev.filter((d) => !metas.some((m) => m.id === d.id)));
      },
      (err) => setFatalError(err)
    );

    const unsubRegionalNetwork = subscribeRegionalNetworkPosts(
      (posts) => setRegionalNetworkPosts(posts),
      (err) => setFatalError(err)
    );

    const unsubMyNetwork = subscribeMyNetworkPosts(
      authUser.uid,
      (posts) => setMyNetworkPosts(posts),
      (err) => setFatalError(err)
    );

    const unsubSectorNetworks = subscribeSectorNetworks(
      (items) => setSectorNetworks(items),
      (err) => setFatalError(err)
    );

    const unsubSectorRecords = subscribeSectorRecords(
      (items) => setSectorRecords(items),
      (err) => setFatalError(err)
    );

    const unsubUrgentItems = subscribeUrgentItems(
      authUser.uid,
      (items) => setRemoteUrgentItems(items),
      (err) => setFatalError(err)
    );

    const unsubTjeAuthorizations = subscribeTjeAuthorizations(
      authUser.uid,
      (items) => setRemoteTjeAuthorizations(items),
      (err) => setFatalError(err)
    );

    const unsubEmergencyProtocols = subscribeEmergencyProtocols(
      authUser.uid,
      (items) => setRemoteEmergencyProtocols(items),
      (err) => setFatalError(err)
    );

    const unsubAtlasNodes = subscribeAtlasAccessNodes(
      (nodes) => setRemoteAtlasNodes(nodes),
      (err) => setFatalError(err)
    );

    const unsubCommMessages = subscribeCommunicationMessages(
      (items) => setRemoteCommMessages(items),
      (err) => setFatalError(err)
    );

    const unsubRagAgents = subscribeUserRagAgents(
      authUser.uid,
      (items) => setRemoteRagAgents(items),
      (err) => setFatalError(err)
    );

    const unsubRagDocs = subscribeUserRagDocuments(
      authUser.uid,
      (items) => setRemoteRagDocs(items),
      (err) => setFatalError(err)
    );

    return () => {
      unsubContacts();
      unsubConvs();
      unsubRegionalNetwork();
      unsubMyNetwork();
      unsubSectorNetworks();
      unsubSectorRecords();
      unsubUrgentItems();
      unsubTjeAuthorizations();
      unsubEmergencyProtocols();
      unsubAtlasNodes();
      unsubCommMessages();
      unsubRagAgents();
      unsubRagDocs();
    };
  }, [authUser]);

  const isActiveRemoteConv = useMemo(
    () => Boolean(authUser && remoteConvs.some((c) => c.id === activeId)),
    [authUser, remoteConvs, activeId]
  );

  useEffect(() => {
    if (!authUser || !activeId || !isActiveRemoteConv) return;

    const unsubMessages = subscribeConversationMessages(
      authUser.uid,
      activeId,
      (msgs) => {
        const enriched = msgs.map((m) => {
          const extras = messageExtrasRef.current.get(m.id);
          return extras ? { ...m, ...extras } : m;
        });
        setRemoteMessagesByConv((prev) => ({
          ...prev,
          [activeId]: enriched,
        }));
      },
      (err) => setFatalError(err)
    );

    return () => {
      unsubMessages();
    };
  }, [authUser, activeId, isActiveRemoteConv]);

  useEffect(() => {
    if (!authUser) {
      if (!localConversations.some((c) => c.id === activeId) && localConversations[0]) {
        setActiveId(localConversations[0].id);
      }
      return;
    }

    const remoteIds = new Set(remoteConvs.map((c) => c.id));
    const draftIds = new Set(draftConvs.map((c) => c.id));

    if (!remoteIds.has(activeId) && !draftIds.has(activeId)) {
      if (remoteConvs.length > 0) {
        setActiveId(remoteConvs[0].id);
      } else if (draftConvs.length > 0) {
        setActiveId(draftConvs[0].id);
      } else {
        const fresh = createEmptyConversation();
        setDraftConvs([fresh]);
        setActiveId(fresh.id);
      }
    }
  }, [authUser, remoteConvs, draftConvs, activeId, localConversations]);

  const conversations: Conversation[] = useMemo(() => {
    if (!authUser) return localConversations;

    const mergedRemote: Conversation[] = remoteConvs.map((meta) => {
      const baseMsgs = remoteMessagesByConv[meta.id] ?? [];
      const transientErrs = transientErrorsByConv[meta.id] ?? [];
      return {
        id: meta.id,
        title: meta.title,
        createdAt: meta.createdAt,
        updatedAt: meta.updatedAt,
        lastInteractionId: meta.lastInteractionId,
        messages: [...baseMsgs, ...transientErrs],
      };
    });

    const remoteSet = new Set(remoteConvs.map((c) => c.id));
    const activeDrafts = draftConvs.filter((d) => !remoteSet.has(d.id));
    return [...activeDrafts, ...mergedRemote];
  }, [
    authUser,
    localConversations,
    remoteConvs,
    draftConvs,
    remoteMessagesByConv,
    transientErrorsByConv,
  ]);

  const contacts: ContactHubEntry[] = useMemo(() => {
    if (!authUser) return localContacts;
    const seen = new Set(remoteContacts.map((c) => c.id));
    return [...remoteContacts, ...DEFAULT_SYSTEM_CONTACTS.filter((s) => !seen.has(s.id))];
  }, [authUser, localContacts, remoteContacts]);

  const urgentItems: UrgentItem[] = useMemo(() => {
    if (!authUser) return localUrgentItems;
    const seen = new Set(remoteUrgentItems.map((u) => u.id));
    return [...remoteUrgentItems, ...localUrgentItems.filter((l) => !seen.has(l.id))].sort(
      (a, b) => b.createdAt.localeCompare(a.createdAt)
    );
  }, [authUser, remoteUrgentItems, localUrgentItems]);

  const openUrgencyCount = useMemo(
    () => urgentItems.filter((item) => item.status === 'em_aberto').length,
    [urgentItems]
  );

  const tjeAuthorizations: TjeAuthorization[] = useMemo(() => {
    if (!authUser) return localTjeAuthorizations;
    const seen = new Set(remoteTjeAuthorizations.map((t) => t.id));
    return [...remoteTjeAuthorizations, ...localTjeAuthorizations.filter((l) => !seen.has(l.id))].sort(
      (a, b) => b.createdAt.localeCompare(a.createdAt)
    );
  }, [authUser, remoteTjeAuthorizations, localTjeAuthorizations]);

  const activeTjeAuth = useMemo(() => {
    if (selectedTjeAuthId) {
      const match = tjeAuthorizations.find((item) => item.id === selectedTjeAuthId);
      if (match && isTjeAuthorizationActive(match)) return match;
    }
    return tjeAuthorizations.find((item) => isTjeAuthorizationActive(item)) ?? null;
  }, [tjeAuthorizations, selectedTjeAuthId]);

  useEffect(() => {
    if (structuredMode === 'emergencia_tje' && !activeTjeAuth) {
      setStructuredMode('saude_seguranca');
    }
  }, [structuredMode, activeTjeAuth]);

  const emergencyProtocols: EmergencyProtocolRecord[] = useMemo(() => {
    if (!authUser) return localEmergencyProtocols;
    const seen = new Set(remoteEmergencyProtocols.map((p) => p.id));
    return [
      ...remoteEmergencyProtocols,
      ...localEmergencyProtocols.filter((l) => !seen.has(l.id)),
    ].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }, [authUser, remoteEmergencyProtocols, localEmergencyProtocols]);

  const atlasNodes: AtlasAccessNode[] = useMemo(() => {
    if (!authUser) return localAtlasNodes;
    const seen = new Set(remoteAtlasNodes.map((n) => n.id));
    return [
      ...remoteAtlasNodes,
      ...localAtlasNodes.filter((l) => !seen.has(l.id)),
    ].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }, [authUser, remoteAtlasNodes, localAtlasNodes]);

  const communicationMessages: CommunicationMessage[] = useMemo(() => {
    if (!authUser) return localCommMessages;
    const seen = new Set(remoteCommMessages.map((m) => m.id));
    return [
      ...remoteCommMessages,
      ...localCommMessages.filter((l) => !seen.has(l.id)),
    ].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }, [authUser, remoteCommMessages, localCommMessages]);

  const ragAgents: RagAgent[] = useMemo(() => {
    if (!authUser) return localRagAgents;
    const seen = new Set(remoteRagAgents.map((a) => a.id));
    const starters = getStarterRagAgents().filter((s) => !seen.has(s.id));
    return [...remoteRagAgents, ...starters];
  }, [authUser, remoteRagAgents, localRagAgents]);

  const ragDocuments: RagKnowledgeDoc[] = useMemo(() => {
    if (!authUser) return localRagDocs;
    const seen = new Set(remoteRagDocs.map((d) => d.id));
    const starters = getStarterRagDocuments().filter((s) => !seen.has(s.id));
    return [...remoteRagDocs, ...starters];
  }, [authUser, remoteRagDocs, localRagDocs]);

  const activeConversation = useMemo(
    () => conversations.find((c) => c.id === activeId) ?? conversations[0],
    [conversations, activeId]
  );

  const conversationsRef = useRef<Conversation[]>(conversations);
  conversationsRef.current = conversations;

  const queuedQuestionsRef = useRef<QueuedAiQuestion[]>(queuedQuestions);
  queuedQuestionsRef.current = queuedQuestions;

  const isBusyRef = useRef(false);

  const handleRequestLocation = useCallback(() => {
    if (!('geolocation' in navigator)) {
      setLocationError('Geolocalização não suportada neste navegador.');
      return;
    }
    setIsLocating(true);
    setLocationError(null);
    navigator.geolocation.getCurrentPosition(
      (position) => {
        setUserLocation({
          latitude: position.coords.latitude,
          longitude: position.coords.longitude,
        });
        setIsLocating(false);
      },
      (err) => {
        setIsLocating(false);
        if (err.code === err.PERMISSION_DENIED) {
          setLocationError('Permissão de localização negada. Digite sua cidade ao lado.');
        } else {
          setLocationError('Não foi possível obter a localização atual.');
        }
      },
      { enableHighAccuracy: false, timeout: 10000 }
    );
  }, []);

  const handleClearLocation = useCallback(() => {
    setLiveTrackingEnabled(false);
    setUserLocation(null);
    setLocationError(null);
  }, []);

  const handleToggleLiveTracking = useCallback(() => {
    if (!('geolocation' in navigator)) {
      setLocationError('Geolocalização não suportada neste navegador.');
      return;
    }
    setLocationError(null);
    setLiveTrackingEnabled((prev) => !prev);
  }, []);

  useEffect(() => {
    if (!liveTrackingEnabled || !('geolocation' in navigator)) {
      if (watchPositionIdRef.current !== null && 'geolocation' in navigator) {
        navigator.geolocation.clearWatch(watchPositionIdRef.current);
        watchPositionIdRef.current = null;
      }
      return;
    }

    setIsLocating(true);
    watchPositionIdRef.current = navigator.geolocation.watchPosition(
      (position) => {
        setUserLocation({
          latitude: position.coords.latitude,
          longitude: position.coords.longitude,
        });
        setLocationError(null);
        setIsLocating(false);
      },
      (err) => {
        setIsLocating(false);
        setLiveTrackingEnabled(false);
        if (err.code === err.PERMISSION_DENIED) {
          setLocationError('Permissão de GPS ao vivo negada. Digite sua cidade ao lado.');
        } else {
          setLocationError('Não foi possível manter o rastreio GPS ao vivo.');
        }
      },
      { enableHighAccuracy: true, maximumAge: 5000, timeout: 15000 }
    );

    return () => {
      if (watchPositionIdRef.current !== null) {
        navigator.geolocation.clearWatch(watchPositionIdRef.current);
        watchPositionIdRef.current = null;
      }
    };
  }, [liveTrackingEnabled]);

  const handleUpdateCoordinates = useCallback((coords: UserCoordinates) => {
    setUserLocation(coords);
    setLocationError(null);
  }, []);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_REGION_LOCATOR_KEY, regionLocatorEnabled ? 'true' : 'false');
    } catch {
      // Ignore storage error
    }
  }, [regionLocatorEnabled]);

  useEffect(() => {
    if (
      isAppUnlocked &&
      !isReconfiguringLock &&
      regionLocatorEnabled &&
      !userLocation &&
      !autoLocateAttemptedRef.current
    ) {
      autoLocateAttemptedRef.current = true;
      handleRequestLocation();
    }
  }, [isAppUnlocked, isReconfiguringLock, regionLocatorEnabled, userLocation, handleRequestLocation]);

  const handleLocateMyRegion = useCallback(() => {
    setRegionLocatorEnabled(true);
    setRegionForceToken((prev) => prev + 1);
    handleRequestLocation();
  }, [handleRequestLocation]);

  const handleToggleRegionLocator = useCallback(() => {
    setRegionLocatorEnabled((prev) => {
      const next = !prev;
      if (next && !userLocation) {
        handleRequestLocation();
      }
      return next;
    });
  }, [userLocation, handleRequestLocation]);

  const handleRegionResolved = useCallback(
    (info: DetectedRegionInfo) => {
      setDetectedRegion(info);
      if (regionLocatorEnabled) {
        setPersona((prev) => ({
          ...prev,
          referenceRegion: info.label,
        }));
      }
    },
    [regionLocatorEnabled]
  );

  const handleRegionResolveError = useCallback((msg: string | null) => {
    if (msg) {
      setLocationError(msg);
    }
  }, []);

  const handleAddContact = useCallback(
    (entry: Omit<ContactHubEntry, 'id' | 'createdAt'>) => {
      const next: ContactHubEntry = {
        ...entry,
        id: crypto.randomUUID(),
        createdAt: new Date().toISOString(),
      };
      if (authUser) {
        void saveUserContact(authUser.uid, next).catch((err) => {
          setFatalError(err instanceof Error ? err : new Error(String(err)));
        });
      } else {
        setLocalContacts((prev) => [next, ...prev]);
      }
    },
    [authUser]
  );

  const handleDeleteContact = useCallback(
    (id: string) => {
      if (authUser) {
        if (DEFAULT_SYSTEM_CONTACTS.some((s) => s.id === id)) return;
        void removeUserContact(authUser.uid, id).catch((err) => {
          setFatalError(err instanceof Error ? err : new Error(String(err)));
        });
      } else {
        setLocalContacts((prev) => prev.filter((c) => c.id !== id));
      }
    },
    [authUser]
  );

  const handleOpenUrgencyModal = useCallback((prefill?: UrgencyModalPrefill) => {
    setUrgencyModalPrefill(prefill ?? null);
    setUrgencyModalOpen(true);
  }, []);

  const handleSaveUrgentItem = useCallback(
    async (payload: {
      kind: UrgentItemKind;
      title: string;
      priority: UrgentPriority;
      ramo?: string;
      setor?: string;
      details?: string;
      contactInfo?: string;
      regionLabel?: string;
      latitude?: number;
      longitude?: number;
      sourceContext: UrgentSourceContext;
    }) => {
      const now = new Date().toISOString();
      const item: UrgentItem = {
        id: crypto.randomUUID(),
        ownerId: authUser?.uid || 'local',
        kind: payload.kind,
        title: payload.title,
        priority: payload.priority,
        status: 'em_aberto',
        ramo: payload.ramo,
        setor: payload.setor,
        details: payload.details,
        contactInfo: payload.contactInfo,
        regionLabel: payload.regionLabel,
        latitude: payload.latitude,
        longitude: payload.longitude,
        sourceContext: payload.sourceContext,
        createdAt: now,
        updatedAt: now,
      };

      if (authUser) {
        await saveUrgentItemRemote(authUser.uid, item);
      } else {
        setLocalUrgentItems((prev) => [item, ...prev]);
      }
    },
    [authUser]
  );

  const handleUpdateUrgentStatus = useCallback(
    (id: string, status: UrgentStatus) => {
      const isRemote = Boolean(authUser && remoteUrgentItems.some((u) => u.id === id));
      if (isRemote && authUser) {
        void updateUrgentItemStatusRemote(authUser.uid, id, { status }).catch((err) => {
          setFatalError(err instanceof Error ? err : new Error(String(err)));
        });
      } else {
        const now = new Date().toISOString();
        setLocalUrgentItems((prev) =>
          prev.map((item) => (item.id === id ? { ...item, status, updatedAt: now } : item))
        );
      }
    },
    [authUser, remoteUrgentItems]
  );

  const handleDeleteUrgentItem = useCallback(
    (id: string) => {
      const isRemote = Boolean(authUser && remoteUrgentItems.some((u) => u.id === id));
      if (isRemote && authUser) {
        void deleteUrgentItemRemote(authUser.uid, id).catch((err) => {
          setFatalError(err instanceof Error ? err : new Error(String(err)));
        });
      } else {
        setLocalUrgentItems((prev) => prev.filter((item) => item.id !== id));
      }
    },
    [authUser, remoteUrgentItems]
  );

  const handlePublishAtlasNode = useCallback(
    async (input: Omit<PublishAtlasNodeInput, 'authorId' | 'authorName'>) => {
      const displayName =
        userProfile?.aiName || userProfile?.fullName || persona.userName || 'Participante';
      if (authUser) {
        await publishAtlasAccessNodeRemote({
          ...input,
          authorId: authUser.uid,
          authorName: displayName,
        });
        return;
      }
      const now = new Date().toISOString();
      const localNode: AtlasAccessNode = {
        id: crypto.randomUUID(),
        authorId: 'local',
        authorName: displayName,
        title: input.title,
        nodeKind: input.nodeKind,
        accessCategory: input.accessCategory,
        queryContext: input.queryContext,
        googleMapsUri: input.googleMapsUri,
        placeId: input.placeId,
        regionLabel: input.regionLabel,
        latitude: input.latitude,
        longitude: input.longitude,
        notes: input.notes,
        visibility: 'rede_atlas',
        status: 'ativo',
        createdAt: now,
        updatedAt: now,
      };
      setLocalAtlasNodes((prev) => [localNode, ...prev]);
    },
    [authUser, persona.userName, userProfile?.aiName, userProfile?.fullName]
  );

  const handleCloseAtlasNode = useCallback(
    (nodeId: string) => {
      const isRemote = Boolean(authUser && remoteAtlasNodes.some((n) => n.id === nodeId));
      if (isRemote && authUser) {
        void closeAtlasAccessNodeRemote(nodeId).catch((err) => {
          setFatalError(err instanceof Error ? err : new Error(String(err)));
        });
      } else {
        const now = new Date().toISOString();
        setLocalAtlasNodes((prev) =>
          prev.map((node) =>
            node.id === nodeId ? { ...node, status: 'encerrado', updatedAt: now } : node
          )
        );
      }
    },
    [authUser, remoteAtlasNodes]
  );

  const handleDeleteAtlasNode = useCallback(
    (nodeId: string) => {
      const isRemote = Boolean(authUser && remoteAtlasNodes.some((n) => n.id === nodeId));
      if (isRemote && authUser) {
        void deleteAtlasAccessNodeRemote(nodeId).catch((err) => {
          setFatalError(err instanceof Error ? err : new Error(String(err)));
        });
      } else {
        setLocalAtlasNodes((prev) => prev.filter((node) => node.id !== nodeId));
      }
    },
    [authUser, remoteAtlasNodes]
  );

  const handlePublishCommunicationMessage = useCallback(
    async (input: {
      senderRole: CommunicationSenderRole;
      area: CommunicationArea;
      subject: string;
      message: string;
      whatsappPhone?: string;
      allowPeerWhatsapp: boolean;
      regionLabel?: string;
      referenceTab?: string;
    }) => {
      const displayName =
        userProfile?.aiName || userProfile?.fullName || persona.userName || 'Participante IAI';
      if (authUser) {
        await publishCommunicationMessageRemote({
          ...input,
          authorId: authUser.uid,
          authorName: displayName,
        });
        return;
      }
      const now = new Date().toISOString();
      const localItem: CommunicationMessage = {
        id: crypto.randomUUID(),
        authorId: 'local',
        authorName: displayName,
        senderRole: input.senderRole,
        area: input.area,
        subject: input.subject,
        message: input.message,
        whatsappPhone: input.whatsappPhone,
        allowPeerWhatsapp: input.allowPeerWhatsapp,
        regionLabel: input.regionLabel,
        referenceTab: input.referenceTab,
        visibility: 'comunidade_iai',
        status: 'ativo',
        createdAt: now,
        updatedAt: now,
      };
      setLocalCommMessages((prev) => [localItem, ...prev]);
    },
    [authUser, persona.userName, userProfile?.aiName, userProfile?.fullName]
  );

  const handleCloseCommunicationMessage = useCallback(
    (messageId: string) => {
      const isRemote = Boolean(authUser && remoteCommMessages.some((m) => m.id === messageId));
      if (isRemote && authUser) {
        void closeCommunicationMessageRemote(messageId).catch((err) => {
          setFatalError(err instanceof Error ? err : new Error(String(err)));
        });
      } else {
        const now = new Date().toISOString();
        setLocalCommMessages((prev) =>
          prev.map((m) => (m.id === messageId ? { ...m, status: 'encerrado', updatedAt: now } : m))
        );
      }
    },
    [authUser, remoteCommMessages]
  );

  const handleDeleteCommunicationMessage = useCallback(
    (messageId: string) => {
      const isRemote = Boolean(authUser && remoteCommMessages.some((m) => m.id === messageId));
      if (isRemote && authUser) {
        void deleteCommunicationMessageRemote(messageId).catch((err) => {
          setFatalError(err instanceof Error ? err : new Error(String(err)));
        });
      } else {
        setLocalCommMessages((prev) => prev.filter((m) => m.id !== messageId));
        setLocalCommReplies((prev) => {
          if (!prev[messageId]) return prev;
          const next = { ...prev };
          delete next[messageId];
          return next;
        });
      }
    },
    [authUser, remoteCommMessages]
  );

  const handleAddLocalCommReply = useCallback(
    (messageId: string, reply: Omit<CommunicationReply, 'id' | 'createdAt'>) => {
      const created: CommunicationReply = {
        ...reply,
        id: crypto.randomUUID(),
        createdAt: new Date().toISOString(),
      };
      setLocalCommReplies((prev) => ({
        ...prev,
        [messageId]: [...(prev[messageId] ?? []), created],
      }));
    },
    []
  );

  const handleDeleteLocalCommReply = useCallback((messageId: string, replyId: string) => {
    setLocalCommReplies((prev) => ({
      ...prev,
      [messageId]: (prev[messageId] ?? []).filter((r) => r.id !== replyId),
    }));
  }, []);

  const handleOpenCommunicationArea = useCallback((prefill?: CommunicationComposerPrefill) => {
    setCommPrefill(prefill ?? { area: 'empresa' });
    setActiveTab('communicate');
  }, []);

  const handleOpenTargetTabFromComm = useCallback((area: CommunicationArea) => {
    switch (area) {
      case 'empresa':
        setActiveTab('business');
        break;
      case 'rede':
        setActiveTab('network');
        break;
      case 'mapa':
        setActiveTab('gps');
        break;
      case 'atividades':
        setActiveTab('activities');
        break;
      case 'orgaos':
      case 'cultura':
        setActiveTab('civic_culture');
        break;
    }
  }, []);

  const handleSaveRagAgent = useCallback(
    async (
      agentInput: Omit<RagAgent, 'createdAt' | 'updatedAt' | 'ownerId'>,
      isExisting: boolean
    ) => {
      const now = new Date().toISOString();
      const nextAgent: RagAgent = {
        ...agentInput,
        ownerId: authUser?.uid || 'local',
        createdAt: now,
        updatedAt: now,
      };
      if (authUser) {
        const existsRemote = remoteRagAgents.some((a) => a.id === agentInput.id);
        await saveUserRagAgentToCloud(authUser.uid, {
          ...agentInput,
          isExisting: isExisting && existsRemote,
        });
      } else {
        setLocalRagAgents((prev) => {
          const exists = prev.some((a) => a.id === agentInput.id);
          return exists
            ? prev.map((a) => (a.id === agentInput.id ? { ...a, ...nextAgent } : a))
            : [nextAgent, ...prev];
        });
      }
      void syncRagAgentToApiServer(nextAgent, ragDocuments, false).catch(() => undefined);
    },
    [authUser, remoteRagAgents, ragDocuments]
  );

  const handleDeleteRagAgent = useCallback(
    async (agentId: string) => {
      if (authUser) {
        await deleteUserRagAgentFromCloud(authUser.uid, agentId);
      } else {
        setLocalRagAgents((prev) => prev.filter((a) => a.id !== agentId));
        setLocalRagDocs((prev) => prev.filter((d) => d.agentId !== agentId));
      }
      void fetch(`/api/rag/agents/${encodeURIComponent(agentId)}`, {
        method: 'DELETE',
      }).catch(() => undefined);
    },
    [authUser]
  );

  const handleSaveRagDocument = useCallback(
    async (
      docInput: Omit<RagKnowledgeDoc, 'createdAt' | 'updatedAt' | 'ownerId'>,
      isExisting: boolean
    ) => {
      const now = new Date().toISOString();
      const nextDoc: RagKnowledgeDoc = {
        ...docInput,
        ownerId: authUser?.uid || 'local',
        createdAt: now,
        updatedAt: now,
      };
      if (authUser) {
        const existsRemote = remoteRagDocs.some((d) => d.id === docInput.id);
        await saveUserRagDocToCloud(authUser.uid, {
          ...docInput,
          isExisting: isExisting && existsRemote,
        });
      } else {
        setLocalRagDocs((prev) => {
          const exists = prev.some((d) => d.id === docInput.id);
          return exists
            ? prev.map((d) => (d.id === docInput.id ? { ...d, ...nextDoc } : d))
            : [nextDoc, ...prev];
        });
      }
    },
    [authUser, remoteRagDocs]
  );

  const handleDeleteRagDocument = useCallback(
    async (docId: string) => {
      if (authUser) {
        await deleteUserRagDocFromCloud(authUser.uid, docId);
      } else {
        setLocalRagDocs((prev) => prev.filter((d) => d.id !== docId));
      }
    },
    [authUser]
  );

  const handleCreateConversation = useCallback(
    (customTitle?: string): string => {
      const next = createEmptyConversation();
      const cleanTitle = customTitle?.trim().slice(0, 140);
      if (cleanTitle) {
        next.title = cleanTitle;
      }
      if (authUser) {
        setDraftConvs((prev) => [next, ...prev]);
      } else {
        setLocalConversations((prev) => [next, ...prev]);
      }
      conversationsRef.current = [next, ...conversationsRef.current];
      setActiveId(next.id);
      setActiveTab('chat');
      setSidebarOpen(false);
      return next.id;
    },
    [authUser]
  );

  const handleNewConversation = useCallback(() => {
    handleCreateConversation();
  }, [handleCreateConversation]);

  const handleRenameConversation = useCallback(
    (id: string, newTitle: string) => {
      const clean = newTitle.trim().slice(0, 140);
      if (!clean) return;
      if (authUser) {
        const isRemote = remoteConvs.some((c) => c.id === id);
        if (isRemote) {
          void updateConversationRecord(authUser.uid, id, { title: clean }).catch((err) => {
            setFatalError(err instanceof Error ? err : new Error(String(err)));
          });
        } else {
          const now = new Date().toISOString();
          setDraftConvs((prev) =>
            prev.map((c) => (c.id === id ? { ...c, title: clean, updatedAt: now } : c))
          );
        }
        return;
      }
      const now = new Date().toISOString();
      setLocalConversations((prev) =>
        prev.map((c) => (c.id === id ? { ...c, title: clean, updatedAt: now } : c))
      );
    },
    [authUser, remoteConvs]
  );

  const handleDeleteConversation = useCallback(
    (id: string) => {
      setQueuedQuestions((prev) => prev.filter((q) => q.conversationId !== id));
      if (authUser) {
        const isRemote = remoteConvs.some((c) => c.id === id);
        setDraftConvs((prev) => prev.filter((c) => c.id !== id));
        if (isRemote) {
          void removeConversationRecord(authUser.uid, id).catch((err) => {
            setFatalError(err instanceof Error ? err : new Error(String(err)));
          });
        }
        return;
      }

      setLocalConversations((prev) => {
        const remaining = prev.filter((c) => c.id !== id);
        if (remaining.length === 0) {
          const fresh = createEmptyConversation();
          setActiveId(fresh.id);
          return [fresh];
        }
        if (id === activeId) {
          setActiveId(remaining[0].id);
        }
        return remaining;
      });
    },
    [authUser, activeId, remoteConvs]
  );

  const callInteractionApi = useCallback(
    async (
      targetConversationId: string,
      targetTitle: string,
      promptText: string,
      priorMessages: ChatMessage[],
      previousInteractionId?: string,
      overrideTools?: PersonaConfig['tools'],
      overrideStructuredMode?: StructuredChatMode
    ): Promise<{
      ok: boolean;
      assistantMessage?: ChatMessage;
      interactionId?: string;
      error?: string;
      isRateLimit?: boolean;
      retryAfterSeconds?: number;
    }> => {
      isBusyRef.current = true;
      setIsLoading(true);
      try {
        const history = priorMessages
          .filter((m) => !m.error && m.content.trim().length > 0)
          .map((m) => ({
            role: m.role === 'user' ? ('user' as const) : ('model' as const),
            text: m.content,
          }));

        const requestedMode = overrideStructuredMode ?? structuredMode;
        const effectiveStructuredMode: StructuredChatMode =
          requestedMode === 'emergencia_tje' && !activeTjeAuth
            ? 'saude_seguranca'
            : requestedMode;

        const baseTools = overrideTools ?? persona.tools;
        const effectiveTools =
          effectiveStructuredMode === 'atlas_maps'
            ? { ...baseTools, googleMaps: true }
            : baseTools;

        const ragScope: 'padrao' | 'chatbot' =
          effectiveStructuredMode === 'padrao' ? 'padrao' : 'chatbot';
        const matchingRagAgents = ragEnabled
          ? ragAgents.filter(
              (a) =>
                a.enabled &&
                (a.targetScope === 'ambos' || a.targetScope === ragScope)
            )
          : [];

        const analyticalBaseEnabled = persona.analyticalBaseEnabled !== false;
        const normalizedThinkingLevel: ThinkingLevelOption =
          persona.thinkingLevel === 'low' ? 'low' : 'medium';
        const analyticsSnapshot = analyticalBaseEnabled
          ? buildAnalyticalSnapshotPayload({
              regionLabel: detectedRegion?.label || persona.referenceRegion || undefined,
              contacts,
              sectorRecords,
              urgentItems,
              atlasNodes,
              communicationMessages,
              ragDocuments,
            })
          : undefined;

        const response = await fetch('/api/interaction', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            input: promptText,
            previousInteractionId,
            history,
            systemInstruction: buildSystemInstruction(persona, contacts, sectorRecords),
            thinkingLevel: normalizedThinkingLevel,
            analyticalBaseEnabled,
            analyticsSnapshot,
            structuredMode: effectiveStructuredMode,
            tjeAuthorization:
              effectiveStructuredMode === 'emergencia_tje' && activeTjeAuth
                ? {
                    id: activeTjeAuth.id,
                    tribunalCode: activeTjeAuth.tribunalCode,
                    processOrActNumber: activeTjeAuth.processOrActNumber,
                    issuingAuthority: activeTjeAuth.issuingAuthority,
                    scope: activeTjeAuth.scope,
                    validUntil: activeTjeAuth.validUntil,
                    status: activeTjeAuth.status,
                  }
                : undefined,
            healthSecurityContext:
              effectiveStructuredMode === 'saude_seguranca' ||
              effectiveStructuredMode === 'emergencia_tje'
                ? healthSecurityContext
                : undefined,
            atlasContext:
              effectiveStructuredMode === 'atlas_maps'
                ? {
                    regionLabel: detectedRegion?.label || persona.referenceRegion || undefined,
                    activeNodesCount: atlasNodes.filter((n) => n.status === 'ativo').length,
                    focusTopic: promptText.slice(0, 120),
                  }
                : undefined,
            location: userLocation ?? undefined,
            tools: effectiveTools,
            rag:
              matchingRagAgents.length > 0
                ? {
                    enabled: true,
                    scope: ragScope,
                    agentIds: matchingRagAgents.map((a) => a.id),
                    topK: 4,
                    useEmbeddings: ragUseEmbeddings,
                    agents: matchingRagAgents,
                    documents: ragDocuments.filter((d) =>
                      matchingRagAgents.some((a) => a.id === d.agentId)
                    ),
                  }
                : undefined,
          }),
        });

        const data = await parseApiJsonResponse<{
          id?: string;
          outputText?: string;
          steps?: ChatMessage['steps'];
          groundingLinks?: ChatMessage['groundingLinks'];
          ragCitations?: ChatMessage['ragCitations'];
          thinkingLevel?: ThinkingLevelOption;
          usage?: ChatMessage['usage'];
        }>(response, 'Não foi possível obter resposta da IAI Magnos.');

        const assistantMessage: ChatMessage = {
          id: crypto.randomUUID(),
          role: 'assistant',
          content: data.outputText || '(Resposta vazia recebida do modelo)',
          timestamp: new Date().toISOString(),
          steps: data.steps ?? [],
          groundingLinks: data.groundingLinks ?? [],
          ragCitations: data.ragCitations ?? [],
          thinkingLevel: data.thinkingLevel ?? normalizedThinkingLevel,
          usage: data.usage ?? null,
        };

        if (authUser) {
          messageExtrasRef.current.set(assistantMessage.id, {
            steps: assistantMessage.steps,
            groundingLinks: assistantMessage.groundingLinks,
            ragCitations: assistantMessage.ragCitations,
            thinkingLevel: assistantMessage.thinkingLevel,
            usage: assistantMessage.usage,
          });
          await saveConversationMessage(
            authUser.uid,
            {
              id: targetConversationId,
              title: targetTitle,
              lastInteractionId: data.id ?? previousInteractionId,
            },
            assistantMessage
          );
          if (data.id) {
            await updateConversationRecord(authUser.uid, targetConversationId, {
              lastInteractionId: data.id,
            });
          }
        } else {
          setLocalConversations((prev) =>
            prev.map((conv) =>
              conv.id === targetConversationId
                ? {
                    ...conv,
                    updatedAt: new Date().toISOString(),
                    lastInteractionId: data.id ?? conv.lastInteractionId,
                    messages: [...conv.messages, assistantMessage],
                  }
                : conv
            )
          );
        }

        return {
          ok: true,
          assistantMessage,
          interactionId: data.id ?? previousInteractionId,
        };
      } catch (err: unknown) {
        const message =
          err instanceof Error ? err.message : 'Não foi possível obter resposta da IAI Magnos.';
        const isRateLimit = err instanceof ApiHttpError ? err.isRateLimit : message.includes('429');
        const retryAfterSeconds =
          err instanceof ApiHttpError ? err.retryAfterSeconds : undefined;

        const errorMessage: ChatMessage = {
          id: crypto.randomUUID(),
          role: 'assistant',
          content: '',
          timestamp: new Date().toISOString(),
          error: message,
        };

        if (authUser) {
          setTransientErrorsByConv((prev) => ({
            ...prev,
            [targetConversationId]: [...(prev[targetConversationId] ?? []), errorMessage],
          }));
        } else {
          setLocalConversations((prev) =>
            prev.map((conv) =>
              conv.id === targetConversationId
                ? {
                    ...conv,
                    updatedAt: new Date().toISOString(),
                    messages: [...conv.messages, errorMessage],
                  }
                : conv
            )
          );
        }
        return { ok: false, error: message, isRateLimit, retryAfterSeconds };
      } finally {
        isBusyRef.current = false;
        setIsLoading(false);
      }
    },
    [
      authUser,
      persona,
      contacts,
      sectorRecords,
      urgentItems,
      communicationMessages,
      userLocation,
      structuredMode,
      activeTjeAuth,
      healthSecurityContext,
      detectedRegion?.label,
      atlasNodes,
      ragEnabled,
      ragUseEmbeddings,
      ragAgents,
      ragDocuments,
    ]
  );

  const sendMessageToSpecificConversation = useCallback(
    async (
      targetId: string,
      text: string,
      options?: {
        overrideTools?: PersonaConfig['tools'];
        overrideStructuredMode?: StructuredChatMode;
        priorMessagesOverride?: ChatMessage[];
        previousInteractionIdOverride?: string;
        allowWhileQueueRunning?: boolean;
      }
    ): Promise<{
      ok: boolean;
      userMessage?: ChatMessage;
      assistantMessage?: ChatMessage;
      interactionId?: string;
      error?: string;
      isRateLimit?: boolean;
      retryAfterSeconds?: number;
    }> => {
      if (!options?.allowWhileQueueRunning && isBusyRef.current) {
        return { ok: false, error: 'Aguarde a resposta atual concluir.' };
      }
      const targetConv = conversationsRef.current.find((c) => c.id === targetId);
      if (!targetConv) {
        return { ok: false, error: 'Conversa de destino não encontrada.' };
      }

      const prevInteractionId =
        options?.previousInteractionIdOverride ?? targetConv.lastInteractionId;
      const priorMessages = options?.priorMessagesOverride ?? targetConv.messages;
      const now = new Date().toISOString();

      const userMessage: ChatMessage = {
        id: crypto.randomUUID(),
        role: 'user',
        content: text,
        timestamp: now,
      };

      const isFirstMessage =
        priorMessages.length === 0 &&
        (targetConv.title === 'Nova conversa' || !targetConv.title.trim());
      const derivedTitle = text.length > 42 ? `${text.slice(0, 42).trim()}...` : text;
      const effectiveTitle = isFirstMessage ? derivedTitle : targetConv.title;

      if (authUser) {
        setTransientErrorsByConv((prev) => {
          if (!prev[targetId]?.length) return prev;
          const next = { ...prev };
          delete next[targetId];
          return next;
        });

        try {
          await ensureConversationExists(authUser.uid, {
            id: targetId,
            title: effectiveTitle,
            lastInteractionId: prevInteractionId,
          });
          if (isFirstMessage) {
            await updateConversationRecord(authUser.uid, targetId, { title: effectiveTitle });
          }
          await saveConversationMessage(
            authUser.uid,
            { id: targetId, title: effectiveTitle, lastInteractionId: prevInteractionId },
            userMessage
          );
        } catch (err) {
          const wrapped = err instanceof Error ? err : new Error(String(err));
          setFatalError(wrapped);
          return { ok: false, error: wrapped.message };
        }
      } else {
        setLocalConversations((prev) =>
          prev.map((conv) =>
            conv.id === targetId
              ? {
                  ...conv,
                  title: effectiveTitle,
                  updatedAt: now,
                  messages: [...conv.messages, userMessage],
                }
              : conv
          )
        );
      }

      const result = await callInteractionApi(
        targetId,
        effectiveTitle,
        text,
        priorMessages,
        prevInteractionId,
        options?.overrideTools,
        options?.overrideStructuredMode
      );

      return { ...result, userMessage };
    },
    [authUser, callInteractionApi]
  );

  const handleSendMessage = useCallback(
    async (
      text: string,
      overrideTools?: PersonaConfig['tools'],
      overrideStructuredMode?: StructuredChatMode
    ) => {
      if (!activeConversation || isLoading || isProcessingQueue) return;
      await sendMessageToSpecificConversation(activeConversation.id, text, {
        overrideTools,
        overrideStructuredMode,
      });
    },
    [activeConversation, isLoading, isProcessingQueue, sendMessageToSpecificConversation]
  );

  const handleRetryMessage = useCallback(
    async (errorIndex: number, conversationIdOverride?: string) => {
      const targetConv = conversationIdOverride
        ? conversationsRef.current.find((c) => c.id === conversationIdOverride)
        : activeConversation;
      if (!targetConv || isBusyRef.current) return;
      const messages = targetConv.messages;
      const targetErrorMsg = messages[errorIndex];
      if (!targetErrorMsg || !targetErrorMsg.error) return;

      let lastUserIndex = -1;
      let lastUserText = '';
      for (let i = errorIndex - 1; i >= 0; i--) {
        if (messages[i].role === 'user') {
          lastUserIndex = i;
          lastUserText = messages[i].content;
          break;
        }
      }
      if (!lastUserText) return;

      const targetId = targetConv.id;
      const priorMessages = messages.slice(0, lastUserIndex);

      if (authUser) {
        setTransientErrorsByConv((prev) => ({
          ...prev,
          [targetId]: (prev[targetId] ?? []).filter((m) => m.id !== targetErrorMsg.id),
        }));
      } else {
        setLocalConversations((prev) =>
          prev.map((conv) =>
            conv.id === targetId
              ? {
                  ...conv,
                  messages: conv.messages.filter((_, idx) => idx !== errorIndex),
                }
              : conv
          )
        );
      }

      await callInteractionApi(
        targetId,
        targetConv.title,
        lastUserText,
        priorMessages,
        targetConv.lastInteractionId
      );
    },
    [activeConversation, authUser, callInteractionApi]
  );

  const handleAnswerPendingInConversation = useCallback(
    async (conversationId: string) => {
      const targetConv = conversationsRef.current.find((c) => c.id === conversationId);
      if (!targetConv || isBusyRef.current) return;
      setActiveId(conversationId);
      setActiveTab('chat');

      const msgs = targetConv.messages;
      if (msgs.length === 0) return;
      const lastIndex = msgs.length - 1;
      const lastMsg = msgs[lastIndex];

      if (lastMsg.error) {
        await handleRetryMessage(lastIndex, conversationId);
        return;
      }

      if (lastMsg.role === 'user' && lastMsg.content.trim()) {
        await callInteractionApi(
          conversationId,
          targetConv.title,
          lastMsg.content,
          msgs.slice(0, lastIndex),
          targetConv.lastInteractionId
        );
      }
    },
    [callInteractionApi, handleRetryMessage]
  );

  const handleAddQueuedQuestions = useCallback(
    (conversationId: string, questions: string[]) => {
      const now = new Date().toISOString();
      const items: QueuedAiQuestion[] = questions
        .map((q) => q.trim())
        .filter((q) => q.length >= 2)
        .map((q) => ({
          id: crypto.randomUUID(),
          conversationId,
          question: q,
          status: 'pendente',
          createdAt: now,
        }));
      if (items.length === 0) return;
      setQueuedQuestions((prev) => [...prev, ...items]);
    },
    []
  );

  const handleUpdateQueuedQuestion = useCallback((id: string, text: string) => {
    const clean = text.trim();
    if (clean.length < 2) return;
    setQueuedQuestions((prev) =>
      prev.map((item) =>
        item.id === id ? { ...item, question: clean, status: 'pendente', error: undefined } : item
      )
    );
  }, []);

  const handleRemoveQueuedQuestion = useCallback((id: string) => {
    setQueuedQuestions((prev) => prev.filter((item) => item.id !== id));
  }, []);

  const handleClearAnsweredQuestions = useCallback(() => {
    setQueuedQuestions((prev) => prev.filter((item) => item.status !== 'respondida'));
  }, []);

  const executeQueuedQuestions = useCallback(
    async (itemsToRun: QueuedAiQuestion[]) => {
      if (itemsToRun.length === 0 || isProcessingQueue || isBusyRef.current) return;
      setIsProcessingQueue(true);

      const perConvHistory = new Map<string, ChatMessage[]>();
      const perConvInteractionId = new Map<string, string | undefined>();

      try {
        for (let idx = 0; idx < itemsToRun.length; idx++) {
          const item = itemsToRun[idx];
          if (idx > 0) {
            await new Promise((r) => setTimeout(r, 1400));
          }

          let targetConvId = item.conversationId;
          let conv = conversationsRef.current.find((c) => c.id === targetConvId);
          if (!conv) {
            targetConvId = handleCreateConversation(item.question.slice(0, 42));
            await new Promise((r) => setTimeout(r, 20));
            conv = conversationsRef.current.find((c) => c.id === targetConvId);
          }

          if (conv && !perConvHistory.has(targetConvId)) {
            perConvHistory.set(targetConvId, [...conv.messages]);
            perConvInteractionId.set(targetConvId, conv.lastInteractionId);
          }

          setActiveId(targetConvId);
          setQueuedQuestions((prev) =>
            prev.map((q) =>
              q.id === item.id
                ? { ...q, conversationId: targetConvId, status: 'respondendo', error: undefined }
                : q
            )
          );

          const priorMsgs = perConvHistory.get(targetConvId) ?? [];
          const prevInterId = perConvInteractionId.get(targetConvId);

          const result = await sendMessageToSpecificConversation(targetConvId, item.question, {
            priorMessagesOverride: priorMsgs,
            previousInteractionIdOverride: prevInterId,
            allowWhileQueueRunning: true,
          });

          if (result.ok && result.assistantMessage) {
            const updatedHistory = [...priorMsgs];
            if (result.userMessage) updatedHistory.push(result.userMessage);
            updatedHistory.push(result.assistantMessage);
            perConvHistory.set(targetConvId, updatedHistory);
            if (result.interactionId) {
              perConvInteractionId.set(targetConvId, result.interactionId);
            }

            setQueuedQuestions((prev) =>
              prev.map((q) =>
                q.id === item.id
                  ? {
                      ...q,
                      status: 'respondida',
                      answerPreview: result.assistantMessage?.content.slice(0, 260),
                      answeredAt: new Date().toISOString(),
                      error: undefined,
                    }
                  : q
              )
            );
          } else {
            setQueuedQuestions((prev) =>
              prev.map((q) =>
                q.id === item.id
                  ? {
                      ...q,
                      status: 'erro',
                      error: result.error || 'Falha ao obter resposta da IA.',
                    }
                  : q
              )
            );
            if (result.isRateLimit) {
              break;
            }
          }
        }
      } finally {
        setIsProcessingQueue(false);
      }
    },
    [handleCreateConversation, isProcessingQueue, sendMessageToSpecificConversation]
  );

  const handleRunSingleQueuedQuestion = useCallback(
    (questionId: string) => {
      const target = queuedQuestionsRef.current.find((q) => q.id === questionId);
      if (!target) return;
      void executeQueuedQuestions([target]);
    },
    [executeQueuedQuestions]
  );

  const handleRunAllPendingQuestions = useCallback(
    (conversationId?: string) => {
      const targets = queuedQuestionsRef.current.filter(
        (q) =>
          (q.status === 'pendente' || q.status === 'erro') &&
          (!conversationId || q.conversationId === conversationId)
      );
      if (targets.length === 0) return;
      void executeQueuedQuestions(targets);
    },
    [executeQueuedQuestions]
  );

  const handleAskAiAboutCommMessage = useCallback(
    (msg: CommunicationMessage, targetConversationId: string) => {
      const areaMeta = COMMUNICATION_AREAS.find((a) => a.id === msg.area);
      const areaLabel = areaMeta?.label ?? msg.area;
      const prompt = [
        `Preciso responder à seguinte dúvida/comunicação recebida na área "${areaLabel}"${
          msg.regionLabel ? ` (${msg.regionLabel})` : ''
        }:`,
        `Assunto: ${msg.subject}`,
        `Autor (${msg.authorName}): "${msg.message}"`,
        'Por favor, elabore uma resposta clara, útil e objetiva em português do Brasil para orientar este cliente/participante (incluindo contatos, locais ou orientações práticas se aplicável).',
      ].join('\n');

      setActiveId(targetConversationId);
      setActiveTab('chat');
      void sendMessageToSpecificConversation(targetConversationId, prompt);
    },
    [sendMessageToSpecificConversation]
  );

  const handleLaunchBusinessChatbot = useCallback(
    (prompt: string, preferWebOnly = false) => {
      const toolsToUse = preferWebOnly
        ? {
            googleMaps: false,
            googleSearch: true,
            codeExecution: false,
            urlContext: false,
          }
        : {
            googleMaps: true,
            googleSearch: false,
            codeExecution: false,
            urlContext: false,
          };
      if (!preferWebOnly && !persona.tools.googleMaps) {
        setPersona((prev) => ({
          ...prev,
          tools: toolsToUse,
        }));
      }
      setActiveTab('chat');
      void handleSendMessage(prompt, toolsToUse);
    },
    [handleSendMessage, persona.tools.googleMaps]
  );

  const handleAskAboutContact = useCallback(
    (entry: ContactHubEntry) => {
      const prompt = `Quero entrar em contato ou saber mais sobre "${entry.name}" (${entry.category}${
        entry.phone ? `, telefone ${entry.phone}` : ''
      }${entry.region ? `, região ${entry.region}` : ''}). Como posso prosseguir e quais opções semelhantes existem?`;
      setActiveTab('chat');
      void handleSendMessage(prompt);
    },
    [handleSendMessage]
  );

  const handleTestPromptInChat = useCallback(
    (prompt: string) => {
      setActiveTab('chat');
      void handleSendMessage(prompt);
    },
    [handleSendMessage]
  );

  const handleOpenGpsTaxis = useCallback(() => {
    setRequestedGpsQuery(null);
    setRequestedGpsCategory('taxi');
    setActiveTab('gps');
  }, []);

  const handleAskAtlas = useCallback(
    (prompt: string, options?: { openChatTab?: boolean }) => {
      const atlasTools: PersonaConfig['tools'] = {
        ...persona.tools,
        googleMaps: true,
      };
      setStructuredMode('atlas_maps');
      if (!persona.tools.googleMaps) {
        setPersona((prev) => ({
          ...prev,
          tools: { ...prev.tools, googleMaps: true },
        }));
      }
      if (options?.openChatTab) {
        setActiveTab('chat');
      }
      void handleSendMessage(prompt, atlasTools, 'atlas_maps');
    },
    [handleSendMessage, persona.tools]
  );

  const handleOpenGpsSearch = useCallback((query: string, categoryId?: string) => {
    const trimmed = query.trim();
    if (trimmed) {
      setRequestedGpsCategory(null);
      setRequestedGpsQuery(trimmed);
    } else if (categoryId) {
      setRequestedGpsQuery(null);
      setRequestedGpsCategory(categoryId);
    }
    setActiveTab('gps');
  }, []);

  const handleFocusAtlasNodeOnMap = useCallback(
    (node: AtlasAccessNode) => {
      if (typeof node.latitude === 'number' && typeof node.longitude === 'number') {
        setFocusedAtlasNode(node);
        setActiveTab('gps');
      } else {
        handleOpenGpsSearch(
          node.regionLabel ? `${node.title} ${node.regionLabel}` : node.title
        );
      }
    },
    [handleOpenGpsSearch]
  );

  const handleCreateTjeAuth = useCallback(
    async (payload: {
      tribunalCode: string;
      processOrActNumber: string;
      issuingAuthority: string;
      scope: TjeAuthorizationScope;
      validFrom: string;
      validUntil: string;
      notes?: string;
    }): Promise<TjeAuthorization> => {
      const now = new Date().toISOString();
      const created: TjeAuthorization = {
        id: crypto.randomUUID(),
        ownerId: authUser?.uid || 'local',
        tribunalCode: payload.tribunalCode,
        processOrActNumber: payload.processOrActNumber,
        issuingAuthority: payload.issuingAuthority,
        scope: payload.scope,
        validFrom: payload.validFrom,
        validUntil: payload.validUntil,
        status: 'autorizado',
        notes: payload.notes,
        createdAt: now,
        updatedAt: now,
      };

      if (authUser) {
        await saveTjeAuthorizationRemote(authUser.uid, created);
      } else {
        setLocalTjeAuthorizations((prev) => [created, ...prev]);
      }
      setSelectedTjeAuthId(created.id);
      return created;
    },
    [authUser]
  );

  const handleRevokeTjeAuth = useCallback(
    (authId: string) => {
      const isRemote = Boolean(authUser && remoteTjeAuthorizations.some((t) => t.id === authId));
      if (isRemote && authUser) {
        void revokeTjeAuthorizationRemote(authUser.uid, authId).catch((err) => {
          setFatalError(err instanceof Error ? err : new Error(String(err)));
        });
      } else {
        const now = new Date().toISOString();
        setLocalTjeAuthorizations((prev) =>
          prev.map((item) =>
            item.id === authId ? { ...item, status: 'revogado', updatedAt: now } : item
          )
        );
      }
    },
    [authUser, remoteTjeAuthorizations]
  );

  const handleDeleteTjeAuth = useCallback(
    (authId: string) => {
      const isRemote = Boolean(authUser && remoteTjeAuthorizations.some((t) => t.id === authId));
      if (isRemote && authUser) {
        void deleteTjeAuthorizationRemote(authUser.uid, authId).catch((err) => {
          setFatalError(err instanceof Error ? err : new Error(String(err)));
        });
      } else {
        setLocalTjeAuthorizations((prev) => prev.filter((item) => item.id !== authId));
      }
      if (selectedTjeAuthId === authId) {
        setSelectedTjeAuthId(null);
      }
    },
    [authUser, remoteTjeAuthorizations, selectedTjeAuthId]
  );

  const handleActivateEmergencyChat = useCallback((authId: string) => {
    setSelectedTjeAuthId(authId);
    setStructuredMode('emergencia_tje');
    setActiveTab('chat');
  }, []);

  const handleUpdateProtocolStatus = useCallback(
    (protocolId: string, status: EmergencyProtocolRecord['status']) => {
      const isRemote = Boolean(
        authUser && remoteEmergencyProtocols.some((p) => p.id === protocolId)
      );
      if (isRemote && authUser) {
        void updateEmergencyProtocolStatusRemote(authUser.uid, protocolId, status).catch((err) => {
          setFatalError(err instanceof Error ? err : new Error(String(err)));
        });
      } else {
        const now = new Date().toISOString();
        setLocalEmergencyProtocols((prev) =>
          prev.map((p) => (p.id === protocolId ? { ...p, status, updatedAt: now } : p))
        );
      }
    },
    [authUser, remoteEmergencyProtocols]
  );

  const handleDeleteProtocol = useCallback(
    (protocolId: string) => {
      const isRemote = Boolean(
        authUser && remoteEmergencyProtocols.some((p) => p.id === protocolId)
      );
      if (isRemote && authUser) {
        void deleteEmergencyProtocolRemote(authUser.uid, protocolId).catch((err) => {
          setFatalError(err instanceof Error ? err : new Error(String(err)));
        });
      } else {
        setLocalEmergencyProtocols((prev) => prev.filter((p) => p.id !== protocolId));
      }
    },
    [authUser, remoteEmergencyProtocols]
  );

  const handleSubmitStructuredProtocol = useCallback(
    async (payload: StructuredProtocolSubmitPayload) => {
      const now = new Date().toISOString();
      const isEmergencyMode = structuredMode === 'emergencia_tje' && Boolean(activeTjeAuth);
      const record: EmergencyProtocolRecord = {
        id: crypto.randomUUID(),
        ownerId: authUser?.uid || 'local',
        domain: payload.domain,
        severity: payload.severity,
        title: payload.title,
        situation: payload.situation,
        background: payload.background,
        assessment: payload.assessment,
        recommendation: payload.recommendation,
        networkTarget: payload.networkTarget,
        tjeAuthId: isEmergencyMode && activeTjeAuth ? activeTjeAuth.id : undefined,
        tjeActSummary:
          isEmergencyMode && activeTjeAuth
            ? `${activeTjeAuth.tribunalCode} · ${activeTjeAuth.processOrActNumber}`
            : undefined,
        regionLabel: detectedRegion?.label || persona.referenceRegion || undefined,
        latitude: userLocation?.latitude,
        longitude: userLocation?.longitude,
        status: 'aberto',
        createdAt: now,
        updatedAt: now,
      };

      setHealthSecurityContext({
        domain: payload.domain,
        severity: payload.severity,
        networkTarget: payload.networkTarget,
      });

      if (authUser) {
        await saveEmergencyProtocolRemote(authUser.uid, record);
      } else {
        setLocalEmergencyProtocols((prev) => [record, ...prev]);
      }

      if (payload.alsoSaveUrgency) {
        await handleSaveUrgentItem({
          kind: 'servico',
          title: payload.title,
          priority:
            payload.severity === 'vermelho' || payload.severity === 'laranja'
              ? 'critica'
              : 'hoje',
          ramo: payload.domain === 'seguranca' ? 'Segurança e Defesa' : 'Saúde e Suprimentos',
          setor: payload.networkTarget,
          details: `S: ${payload.situation} | R: ${payload.recommendation}`,
          regionLabel: detectedRegion?.label || persona.referenceRegion || undefined,
          latitude: userLocation?.latitude,
          longitude: userLocation?.longitude,
          sourceContext: isEmergencyMode ? 'emergencia_tje' : 'chat',
        });
      }

      const toolsForProtocol =
        !persona.tools.googleMaps &&
        !persona.tools.googleSearch &&
        !persona.tools.codeExecution &&
        !persona.tools.urlContext
          ? {
              googleMaps: true,
              googleSearch: false,
              codeExecution: false,
              urlContext: false,
            }
          : undefined;

      await handleSendMessage(payload.formattedPrompt, toolsForProtocol);
    },
    [
      authUser,
      structuredMode,
      activeTjeAuth,
      detectedRegion?.label,
      persona.referenceRegion,
      persona.tools,
      userLocation,
      handleSaveUrgentItem,
      handleSendMessage,
    ]
  );

  const handleOpenAuthModal = useCallback((mode: AuthModalMode) => {
    setAuthModalMode(mode);
    setAuthModalOpen(true);
  }, []);

  const handleOpenLegal = useCallback((docTab: LegalDocTab = 'privacidade') => {
    setLegalInitialTab(docTab);
    setActiveTab('legal');
  }, []);

  const handleAuthenticated = useCallback(
    (
      profile: UserProfile,
      priv: UserPrivateDetails | null,
      options?: { unlockImmediately?: boolean; updatedLockConfig?: AccessLockConfig }
    ) => {
      setUserProfile(profile);
      setPrivateDetails(priv);
      setPendingGoogleUser(null);
      applyProfileToPersona(profile);

      const synced = syncLocalIaLockCache(profile, priv);
      setSavedIaList(loadSavedIaList());
      setLockScopeKey(profile.uid);
      setLockConfig(
        options?.updatedLockConfig ?? synced ?? loadAccessLockConfig(profile.uid)
      );
      if (options?.unlockImmediately) {
        setIsReconfiguringLock(false);
        setExitNotice(null);
        setIsAppUnlocked(true);
      }
    },
    [applyProfileToPersona]
  );

  const handleSelectIaScope = useCallback(
    (nextScopeKey: string) => {
      if (authUser && authUser.uid !== nextScopeKey) {
        void logoutUser();
      }
      setLockScopeKey(nextScopeKey);
      setLockConfig(loadAccessLockConfig(nextScopeKey));
    },
    [authUser]
  );

  const handleExitApp = useCallback(async () => {
    if (authUser) {
      await logoutUser();
    }
    setSidebarOpen(false);
    setHubOpen(false);
    setIsReconfiguringLock(false);
    setIsAppUnlocked(false);
    setExitNotice('Você saiu do IAI Magnos com segurança.');
  }, [authUser]);

  const handleLockApp = useCallback(() => {
    const scope = authUser?.uid || lockScopeKey;
    setLockScopeKey(scope);
    setLockConfig(loadAccessLockConfig(scope));
    setExitNotice(null);
    setIsReconfiguringLock(false);
    setIsAppUnlocked(false);
  }, [authUser, lockScopeKey]);

  const handleReconfigureLock = useCallback(() => {
    const scope = authUser?.uid || lockScopeKey;
    setLockScopeKey(scope);
    setLockConfig(loadAccessLockConfig(scope));
    setIsReconfiguringLock(true);
  }, [authUser, lockScopeKey]);

  const activeIaSummary = useMemo(() => {
    if (lockScopeKey === 'local') return null;
    if (userProfile && userProfile.uid === lockScopeKey) {
      return {
        uid: userProfile.uid,
        aiName: userProfile.aiName || userProfile.fullName,
        fullName: userProfile.fullName,
        cpfMasked: userProfile.cpfMasked,
        connectedEmail: privateDetails?.connectedEmail,
      };
    }
    return savedIaList.find((item) => item.uid === lockScopeKey) ?? null;
  }, [lockScopeKey, userProfile, privateDetails, savedIaList]);

  const effectiveLockScope = isReconfiguringLock && authUser ? authUser.uid : lockScopeKey;

  const activeUserLabel = userProfile
    ? `${userProfile.aiName || userProfile.fullName} · ${userProfile.cpfMasked}`
    : persona.userName || 'Sessão local';

  const openUrgencyWithContext = () =>
    handleOpenUrgencyModal({
      sourceContext: 'manual',
      regionLabel: detectedRegion?.label || persona.referenceRegion || undefined,
    });

  const activeTabBody = (
    <div className="flex flex-1 min-h-0 flex-col overflow-hidden">
            {activeTab === 'chat' && (
              <ChatWorkspace
                messages={activeConversation?.messages ?? []}
                persona={persona}
                isLoading={isLoading}
                userLocation={userLocation}
                activeSurface={activeSurface}
                locationError={locationError}
                isLocating={isLocating}
                liveTrackingEnabled={liveTrackingEnabled}
                regionLocatorEnabled={regionLocatorEnabled}
                detectedRegionLabel={detectedRegion?.label}
                onLocateMyRegion={handleLocateMyRegion}
                onToggleRegionLocator={handleToggleRegionLocator}
                onRequestLocation={handleRequestLocation}
                onToggleLiveTracking={handleToggleLiveTracking}
                onClearLocation={handleClearLocation}
                onSendMessage={(text) => void handleSendMessage(text)}
                onRetryMessage={(idx) => void handleRetryMessage(idx)}
                onUpdatePersona={setPersona}
                onSaveLinkToHub={handleAddContact}
                onOpenContactsHub={() => setHubOpen(true)}
                onOpenNetworkLaunch={() => setActiveTab('network')}
                onOpenUrgencyModal={handleOpenUrgencyModal}
                structuredMode={structuredMode}
                onChangeStructuredMode={setStructuredMode}
                activeTjeAuth={activeTjeAuth}
                emergencyProtocols={emergencyProtocols}
                sectorRecords={sectorRecords}
                contacts={contacts}
                onOpenTjeModal={() => setTjeModalOpen(true)}
                onSubmitStructuredProtocol={handleSubmitStructuredProtocol}
                onUpdateProtocolStatus={handleUpdateProtocolStatus}
                onDeleteProtocol={handleDeleteProtocol}
                onOpenGpsEmergencySearch={(query, categoryId) =>
                  handleOpenGpsSearch(query, categoryId)
                }
                authUid={authUser?.uid ?? null}
                atlasNodes={atlasNodes}
                onAskAtlas={(prompt) => handleAskAtlas(prompt, { openChatTab: true })}
                onPublishAtlasNode={handlePublishAtlasNode}
                onCloseAtlasNode={handleCloseAtlasNode}
                onDeleteAtlasNode={handleDeleteAtlasNode}
                onFocusAtlasNodeOnMap={handleFocusAtlasNodeOnMap}
                onOpenAtlasWorkspace={() => setActiveTab('atlas')}
                onOpenGpsMap={() => setActiveTab('gps')}
                conversations={conversations}
                activeConversationId={activeConversation?.id ?? ''}
                queuedQuestions={queuedQuestions}
                communicationMessages={communicationMessages}
                isProcessingQueue={isProcessingQueue}
                onSelectConversation={(id) => {
                  setActiveId(id);
                  setActiveTab('chat');
                }}
                onCreateConversation={handleCreateConversation}
                onRenameConversation={handleRenameConversation}
                onDeleteConversation={handleDeleteConversation}
                onAnswerPendingInConversation={(convId) =>
                  void handleAnswerPendingInConversation(convId)
                }
                onAddQueuedQuestions={handleAddQueuedQuestions}
                onUpdateQueuedQuestion={handleUpdateQueuedQuestion}
                onRemoveQueuedQuestion={handleRemoveQueuedQuestion}
                onClearAnsweredQuestions={handleClearAnsweredQuestions}
                onRunSingleQueuedQuestion={handleRunSingleQueuedQuestion}
                onRunAllPendingQuestions={handleRunAllPendingQuestions}
                onAskAiAboutCommMessage={handleAskAiAboutCommMessage}
                ragEnabled={ragEnabled}
                ragUseEmbeddings={ragUseEmbeddings}
                ragAgents={ragAgents}
                ragDocuments={ragDocuments}
                onToggleRagEnabled={setRagEnabled}
                onToggleUseEmbeddings={setRagUseEmbeddings}
                onSaveRagAgent={handleSaveRagAgent}
                onDeleteRagAgent={handleDeleteRagAgent}
                onSaveRagDocument={handleSaveRagDocument}
                onDeleteRagDocument={handleDeleteRagDocument}
                showRagButtonInChat={showRagButtonInChat}
                onToggleShowRagButton={setShowRagButtonInChat}
                onOpenApiStudio={() => setActiveTab('api_rag')}
              />
            )}
            {activeTab === 'atlas' && (
              <AtlasMapsNetworkPanel
                variant="workspace"
                activeSurface={activeSurface}
                authUid={authUser?.uid ?? null}
                authorName={
                  userProfile?.aiName ||
                  userProfile?.fullName ||
                  persona.userName ||
                  'Participante'
                }
                referenceRegion={persona.referenceRegion}
                detectedRegionLabel={detectedRegion?.label}
                userLocation={userLocation}
                isLocating={isLocating}
                atlasNodes={atlasNodes}
                messages={activeConversation?.messages ?? []}
                isLoading={isLoading}
                onRequestLocation={handleLocateMyRegion}
                onAskAtlas={(prompt) => handleAskAtlas(prompt, { openChatTab: false })}
                onPublishNode={handlePublishAtlasNode}
                onCloseNode={handleCloseAtlasNode}
                onDeleteNode={handleDeleteAtlasNode}
                onFocusNodeOnMap={handleFocusAtlasNodeOnMap}
                onOpenGpsQuery={(query) => handleOpenGpsSearch(query)}
                onSaveLinkToHub={handleAddContact}
                onOpenGpsMap={() => setActiveTab('gps')}
                onOpenAuthModal={handleOpenAuthModal}
              />
            )}
            {activeTab === 'communicate' && (
              <CommunicationHubView
                authUid={authUser?.uid ?? null}
                authorName={
                  userProfile?.aiName ||
                  userProfile?.fullName ||
                  persona.userName ||
                  'Participante IAI'
                }
                accountType={userProfile?.accountType}
                referenceRegion={persona.referenceRegion}
                detectedRegionLabel={detectedRegion?.label}
                activeSurface={activeSurface}
                messages={communicationMessages}
                localRepliesMap={localCommReplies}
                prefill={commPrefill}
                onClearPrefill={() => setCommPrefill(null)}
                onPublishMessage={handlePublishCommunicationMessage}
                onCloseMessage={handleCloseCommunicationMessage}
                onDeleteMessage={handleDeleteCommunicationMessage}
                onAddLocalReply={handleAddLocalCommReply}
                onDeleteLocalReply={handleDeleteLocalCommReply}
                onOpenTargetAreaTab={handleOpenTargetTabFromComm}
                onOpenAuthModal={handleOpenAuthModal}
                onAskAiAboutMessage={(msg) => {
                  const targetConvId =
                    activeConversation?.id || handleCreateConversation(msg.subject);
                  handleAskAiAboutCommMessage(msg, targetConvId);
                }}
              />
            )}
            {activeTab === 'network' && (
              <NetworkFeedView
                authUser={authUser}
                userProfile={userProfile}
                personaUserName={persona.userName}
                referenceRegion={persona.referenceRegion}
                userLocation={userLocation}
                isLocating={isLocating}
                locationError={locationError}
                regionalPosts={regionalNetworkPosts}
                myPosts={myNetworkPosts}
                prefill={networkPrefill}
                onClearPrefill={() => setNetworkPrefill(null)}
                onRequestLocation={handleLocateMyRegion}
                onOpenAuthModal={handleOpenAuthModal}
                onAddContact={handleAddContact}
                onAskInChat={handleTestPromptInChat}
                onOpenOnGpsMap={(post) => {
                  setFocusedNetworkPost(post);
                  setActiveTab('gps');
                }}
                onOpenCommunicationArea={handleOpenCommunicationArea}
              />
            )}
            {activeTab === 'gps' && (
              <RegionalGpsMapView
                userLocation={userLocation}
                referenceRegion={persona.referenceRegion}
                isLocating={isLocating}
                locationError={locationError}
                liveTrackingEnabled={liveTrackingEnabled}
                detectedRegionLabel={detectedRegion?.label}
                activeSurface={activeSurface}
                onOpenContactsHub={() => setHubOpen(true)}
                onLocateMyRegion={handleLocateMyRegion}
                onToggleLiveTracking={handleToggleLiveTracking}
                networkPosts={regionalNetworkPosts}
                focusedNetworkPost={focusedNetworkPost}
                sectorNetworks={sectorNetworks}
                sectorRecords={sectorRecords}
                requestedSectorFilter={requestedSectorFilter}
                onClearRequestedSectorFilter={() => setRequestedSectorFilter(null)}
                urgentItems={urgentItems}
                focusedUrgentItem={focusedUrgentItem}
                onClearFocusedUrgentItem={() => setFocusedUrgentItem(null)}
                onOpenUrgencyModal={handleOpenUrgencyModal}
                onOpenBusinessSectorTab={() => setActiveTab('business')}
                onOpenUrgencyTab={() => setActiveTab('urgency')}
                requestedCategory={requestedGpsCategory}
                requestedSearchQuery={requestedGpsQuery}
                onClearRequestedCategory={() => setRequestedGpsCategory(null)}
                onClearRequestedSearchQuery={() => setRequestedGpsQuery(null)}
                onClearFocusedNetworkPost={() => setFocusedNetworkPost(null)}
                onOpenNetworkLaunch={() => setActiveTab('network')}
                onRequestLocation={handleRequestLocation}
                onUpdateCoordinates={handleUpdateCoordinates}
                onAddContact={handleAddContact}
                onAskInChat={handleTestPromptInChat}
                atlasNodes={atlasNodes}
                focusedAtlasNode={focusedAtlasNode}
                onClearFocusedAtlasNode={() => setFocusedAtlasNode(null)}
                onOpenAtlasWorkspace={() => setActiveTab('atlas')}
                onAskAtlas={(prompt) => handleAskAtlas(prompt, { openChatTab: true })}
                onPublishPlaceToAtlas={handlePublishAtlasNode}
                onOpenCommunicationArea={handleOpenCommunicationArea}
              />
            )}
            {activeTab === 'activities' && (
              <ActivitiesView
                onLaunchActivityInChat={handleTestPromptInChat}
                onOpenCommunicationArea={handleOpenCommunicationArea}
              />
            )}
            {activeTab === 'civic_culture' && (
              <PublicCulturalActivitiesView
                referenceRegion={persona.referenceRegion}
                userLocation={userLocation}
                isLocating={isLocating}
                lockScopeKey={effectiveLockScope}
                onRequestLocation={handleLocateMyRegion}
                onAskInChat={(prompt) => handleLaunchBusinessChatbot(prompt, false)}
                onOpenGpsCategory={(categoryId) => {
                  setRequestedGpsQuery(null);
                  setRequestedGpsCategory(categoryId);
                  setActiveTab('gps');
                }}
                onOpenGpsSearch={(query, categoryId) => handleOpenGpsSearch(query, categoryId)}
                onAddContact={handleAddContact}
                onLaunchToNetwork={(prefill) => {
                  setNetworkPrefill(prefill);
                  setActiveTab('network');
                }}
                onOpenCommunicationArea={handleOpenCommunicationArea}
              />
            )}
            {activeTab === 'business' && (
              <BusinessHubView
                authUid={authUser?.uid ?? null}
                userProfile={userProfile}
                personaUserName={persona.userName}
                userLocation={userLocation}
                contacts={contacts}
                sectorNetworks={sectorNetworks}
                sectorRecords={sectorRecords}
                referenceRegion={persona.referenceRegion}
                onAddContact={handleAddContact}
                onDeleteContact={handleDeleteContact}
                onLaunchBusinessChatbot={(prompt, preferWeb) =>
                  handleLaunchBusinessChatbot(prompt, Boolean(preferWeb))
                }
                onOpenGpsSearch={(query) => handleOpenGpsSearch(query, 'business')}
                onLaunchToNetwork={(prefill) => {
                  setNetworkPrefill(prefill);
                  setActiveTab('network');
                }}
                onOpenGpsTaxis={handleOpenGpsTaxis}
                onOpenAuthModal={handleOpenAuthModal}
                onOpenSectorOnMap={(options) => {
                  setRequestedSectorFilter(options);
                  setActiveTab('gps');
                }}
                onOpenUrgencyModal={handleOpenUrgencyModal}
                onOpenCommunicationArea={handleOpenCommunicationArea}
              />
            )}
            {activeTab === 'urgency' && (
              <UrgencyView
                items={urgentItems}
                userLocation={userLocation}
                referenceRegion={detectedRegion?.label || persona.referenceRegion}
                isSignedIn={Boolean(authUser)}
                onOpenAddModal={handleOpenUrgencyModal}
                onUpdateStatus={handleUpdateUrgentStatus}
                onDeleteItem={handleDeleteUrgentItem}
                onOpenUrgencyOnMap={(item) => {
                  if (item.latitude != null && item.longitude != null) {
                    setFocusedUrgentItem(item);
                    setActiveTab('gps');
                  } else {
                    handleOpenGpsSearch(item.title);
                  }
                }}
                onAskInChat={(prompt) => handleLaunchBusinessChatbot(prompt, false)}
                onOpenStructuredHealthSecurity={() => {
                  setStructuredMode(activeTjeAuth ? 'emergencia_tje' : 'saude_seguranca');
                  setActiveTab('chat');
                }}
              />
            )}
            {activeTab === 'persona' && (
              <PersonaEditor
                persona={persona}
                userProfile={userProfile}
                privateDetails={privateDetails}
                lockConfig={lockConfig}
                activeSurface={activeSurface}
                userLocation={userLocation}
                isLocating={isLocating}
                regionLocatorEnabled={regionLocatorEnabled}
                detectedRegionLabel={detectedRegion?.label}
                onLocateMyRegion={handleLocateMyRegion}
                onToggleRegionLocator={handleToggleRegionLocator}
                onUpdatePersona={setPersona}
                onTestPromptInChat={handleTestPromptInChat}
                onReconfigureLock={handleReconfigureLock}
                onOpenPatternSettings={() => {
                  setFocusPatternSection(true);
                  setActiveTab('settings');
                }}
                onLockApp={handleLockApp}
                onOpenEmailRecovery={() => handleOpenAuthModal('recover')}
                onOpenIaSwitcher={() => handleOpenAuthModal('register')}
              />
            )}
            {activeTab === 'api_rag' && (
              <ApiRagWorkspaceView
                persona={persona}
                contacts={contacts}
                sectorRecords={sectorRecords}
                urgentItems={urgentItems}
                atlasNodes={atlasNodes}
                communicationMessages={communicationMessages}
                ragEnabled={ragEnabled}
                ragUseEmbeddings={ragUseEmbeddings}
                ragAgents={ragAgents}
                ragDocuments={ragDocuments}
                onToggleRagEnabled={setRagEnabled}
                onToggleUseEmbeddings={setRagUseEmbeddings}
                onSaveAgent={handleSaveRagAgent}
                onDeleteAgent={handleDeleteRagAgent}
                onSaveDocument={handleSaveRagDocument}
                onDeleteDocument={handleDeleteRagDocument}
                onUpdatePersona={setPersona}
                onAskInChat={handleTestPromptInChat}
                showRagButtonInChat={showRagButtonInChat}
                onToggleShowRagButton={setShowRagButtonInChat}
              />
            )}
            {activeTab === 'settings' && (
              <SettingsView
                authUser={authUser}
                userProfile={userProfile}
                privateDetails={privateDetails}
                lockConfig={lockConfig}
                lockScopeKey={effectiveLockScope}
                focusPatternSection={focusPatternSection}
                onClearFocusPatternSection={() => setFocusPatternSection(false)}
                onUpdateLockConfig={(cfg) => setLockConfig(cfg)}
                onUpdatePrivateDetails={(details) => setPrivateDetails(details)}
                onOpenAuthModal={handleOpenAuthModal}
                onLockApp={handleLockApp}
                surfacePreference={surfacePreference}
                activeSurface={activeSurface}
                onChangeSurfacePreference={setSurfacePreference}
                onOpenLegal={handleOpenLegal}
                showRagButtonInChat={showRagButtonInChat}
                onToggleShowRagButton={setShowRagButtonInChat}
              />
            )}
            {activeTab === 'legal' && <LegalDocsView initialTab={legalInitialTab} />}
    </div>
  );

  const sharedOverlays = (
    <>
      <Sidebar
        conversations={conversations}
        activeId={activeConversation?.id ?? ''}
        activeUserName={persona.userName}
        authUser={authUser}
        userProfile={userProfile}
        connectedEmail={privateDetails?.connectedEmail}
        isOpen={sidebarOpen}
        onClose={() => setSidebarOpen(false)}
        onSelectConversation={(id) => {
          setActiveId(id);
          setActiveTab('chat');
        }}
        onDeleteConversation={handleDeleteConversation}
        onOpenPersona={() => setActiveTab('persona')}
        onOpenAuthModal={handleOpenAuthModal}
        onSignOut={() => void handleExitApp()}
        onLockApp={handleLockApp}
        forceDrawerOnly={activeSurface === 'mobile'}
        activeSurface={activeSurface}
        onSwitchSurface={() =>
          setSurfacePreference(activeSurface === 'site' ? 'mobile' : 'site')
        }
        onOpenLegal={handleOpenLegal}
      />

      <ContactsHubPanel
        contacts={contacts}
        isOpen={hubOpen}
        onClose={() => setHubOpen(false)}
        onAddContact={handleAddContact}
        onDeleteContact={handleDeleteContact}
        onAskChatbotAboutContact={handleAskAboutContact}
        onOpenGpsTaxis={handleOpenGpsTaxis}
        forceDrawerOnly={activeSurface === 'mobile'}
      />

      <UrgencyModal
        isOpen={urgencyModalOpen}
        prefill={urgencyModalPrefill}
        referenceRegion={detectedRegion?.label || persona.referenceRegion}
        userLocation={userLocation}
        isLocating={isLocating}
        onRequestLocation={handleRequestLocation}
        onClose={() => setUrgencyModalOpen(false)}
        onSaveUrgency={handleSaveUrgentItem}
      />

      <TjeAuthorizationModal
        isOpen={tjeModalOpen}
        authorizations={tjeAuthorizations}
        selectedAuthId={activeTjeAuth?.id ?? selectedTjeAuthId}
        onClose={() => setTjeModalOpen(false)}
        onSelectAuth={(authId) => setSelectedTjeAuthId(authId)}
        onCreateAuth={handleCreateTjeAuth}
        onRevokeAuth={handleRevokeTjeAuth}
        onDeleteAuth={handleDeleteTjeAuth}
        onActivateEmergencyChat={handleActivateEmergencyChat}
      />
    </>
  );

  const workspaceContent =
    activeSurface === 'mobile' ? (
      <>
        <OfflineStatusBanner />
        <MobileAppShell
          activeTab={activeTab}
          openUrgencyCount={openUrgencyCount}
          activeUserLabel={activeUserLabel}
          isSignedIn={Boolean(authUser)}
          isDesktopPreview={!isNarrowScreen && surfacePreference === 'mobile'}
          onOpenSidebar={() => setSidebarOpen(true)}
          onSelectTab={setActiveTab}
          onOpenLegal={handleOpenLegal}
          onOpenUrgencyModal={openUrgencyWithContext}
          onOpenContactsHub={() => setHubOpen(true)}
          onNewConversation={handleNewConversation}
          onSwitchToSite={() => setSurfacePreference('site')}
          onLockApp={handleLockApp}
          onExitApp={() => void handleExitApp()}
        >
          {activeTabBody}
        </MobileAppShell>
        {sharedOverlays}
      </>
    ) : (
      <>
        <OfflineStatusBanner />
        <SiteHeader
          activeTab={activeTab}
          openUrgencyCount={openUrgencyCount}
          sidebarOpen={sidebarOpen}
          activeUserLabel={activeUserLabel}
          isSignedIn={Boolean(authUser)}
          onToggleSidebar={() => setSidebarOpen((prev) => !prev)}
          onSelectTab={setActiveTab}
          onOpenLegal={handleOpenLegal}
          onOpenUrgencyModal={openUrgencyWithContext}
          onOpenContactsHub={() => setHubOpen(true)}
          onNewConversation={handleNewConversation}
          onSwitchToMobile={() => setSurfacePreference('mobile')}
          onExitApp={() => void handleExitApp()}
          onLockApp={handleLockApp}
        />

        <div className="flex flex-1 overflow-hidden">
          <Sidebar
            conversations={conversations}
            activeId={activeConversation?.id ?? ''}
            activeUserName={persona.userName}
            authUser={authUser}
            userProfile={userProfile}
            connectedEmail={privateDetails?.connectedEmail}
            isOpen={sidebarOpen}
            onClose={() => setSidebarOpen(false)}
            onSelectConversation={(id) => {
              setActiveId(id);
              setActiveTab('chat');
            }}
            onDeleteConversation={handleDeleteConversation}
            onOpenPersona={() => setActiveTab('persona')}
            onOpenAuthModal={handleOpenAuthModal}
            onSignOut={() => void handleExitApp()}
            onLockApp={handleLockApp}
            forceDrawerOnly={activeTab === 'chat' || activeTab === 'gps'}
            activeSurface={activeSurface}
            onSwitchSurface={() => setSurfacePreference('mobile')}
            onOpenLegal={handleOpenLegal}
          />

          <main className="flex-1 min-w-0 overflow-hidden flex flex-col">
            {activeTab !== 'chat' && activeTab !== 'gps' && (
              <div className="flex xl:hidden items-center justify-end border-b border-slate-200 bg-white px-4 py-2">
                <button
                  type="button"
                  onClick={() => setHubOpen(true)}
                  className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-3 py-1 text-xs font-medium text-slate-800 hover:bg-slate-100"
                >
                  <Users className="h-3.5 w-3.5 text-blue-700" aria-hidden="true" />
                  <span>Hub de Contatos</span>
                </button>
              </div>
            )}
            {activeTabBody}
          </main>

          <ContactsHubPanel
            contacts={contacts}
            isOpen={hubOpen}
            onClose={() => setHubOpen(false)}
            onAddContact={handleAddContact}
            onDeleteContact={handleDeleteContact}
            onAskChatbotAboutContact={handleAskAboutContact}
            onOpenGpsTaxis={handleOpenGpsTaxis}
            forceDrawerOnly={activeTab === 'chat' || activeTab === 'gps'}
          />

          <UrgencyModal
            isOpen={urgencyModalOpen}
            prefill={urgencyModalPrefill}
            referenceRegion={detectedRegion?.label || persona.referenceRegion}
            userLocation={userLocation}
            isLocating={isLocating}
            onRequestLocation={handleRequestLocation}
            onClose={() => setUrgencyModalOpen(false)}
            onSaveUrgency={handleSaveUrgentItem}
          />

          <TjeAuthorizationModal
            isOpen={tjeModalOpen}
            authorizations={tjeAuthorizations}
            selectedAuthId={activeTjeAuth?.id ?? selectedTjeAuthId}
            onClose={() => setTjeModalOpen(false)}
            onSelectAuth={(authId) => setSelectedTjeAuthId(authId)}
            onCreateAuth={handleCreateTjeAuth}
            onRevokeAuth={handleRevokeTjeAuth}
            onDeleteAuth={handleDeleteTjeAuth}
            onActivateEmergencyChat={handleActivateEmergencyChat}
          />
        </div>
      </>
    );

  return (
    <>
      {mapsQuotaExceeded && (
        <div className="bg-amber-50 border-b border-amber-200 text-amber-900 px-4 py-2.5 text-xs md:text-sm text-center sticky top-0 z-50 shadow-sm">
          <span>
            Google Maps Platform quota reached. If you are the app owner, visit{' '}
            <a
              href="https://developers.google.com/maps/ai/ai-studio?utm_campaign=gmp_mcp_codeassist_v1_aistudio#quota_exceeded_errors"
              target="_blank"
              rel="noopener noreferrer"
              className="underline font-semibold text-amber-950 hover:text-amber-800"
            >
              maps developer site
            </a>{' '}
            for instructions to update your account.
          </span>
        </div>
      )}
      {!isAppUnlocked || isReconfiguringLock ? (
        <AppLockGate
          existingConfig={lockConfig}
          lockScopeKey={effectiveLockScope}
          activeIaSummary={activeIaSummary}
          savedIaList={savedIaList}
          userDisplayName={userProfile?.aiName || userProfile?.fullName || persona.userName}
          isReconfiguring={isReconfiguringLock}
          exitNotice={exitNotice}
          activeSurface={activeSurface}
          onSwitchSurface={(surface) => setSurfacePreference(surface)}
          onDismissExitNotice={() => setExitNotice(null)}
          onSelectIaScope={handleSelectIaScope}
          onOpenAuthModal={handleOpenAuthModal}
          onCancelReconfigure={() => setIsReconfiguringLock(false)}
          onCpfAuthenticated={(profile, priv) => {
            handleAuthenticated(profile, priv, { unlockImmediately: true });
          }}
          onUnlocked={(cfg) => {
            setLockConfig(cfg);
            setExitNotice(null);
            setIsReconfiguringLock(false);
            setIsAppUnlocked(true);
          }}
        />
      ) : (
        <div className="flex h-[100dvh] w-full flex-col overflow-hidden bg-slate-50 text-slate-900">
          {GOOGLE_MAPS_API_KEY ? (
            <APIProvider
              apiKey={GOOGLE_MAPS_API_KEY}
              language="pt-BR"
              region="BR"
              libraries={['maps', 'marker', 'places', 'routes', 'streetView', 'geometry', 'geocoding']}
            >
              <RegionGeocoderBridge
                enabled={regionLocatorEnabled}
                userLocation={userLocation}
                forceRefreshToken={regionForceToken}
                onRegionResolved={handleRegionResolved}
                onRegionError={handleRegionResolveError}
              />
              {workspaceContent}
            </APIProvider>
          ) : (
            workspaceContent
          )}
        </div>
      )}

      {authModalOpen && (
        <AuthModal
          isOpen={authModalOpen}
          initialMode={authModalMode}
          activeSurface={activeSurface}
          pendingGoogleUser={pendingGoogleUser}
          currentAuthUser={authUser}
          currentProfile={userProfile}
          currentPrivateDetails={privateDetails}
          onClose={() => setAuthModalOpen(false)}
          onAuthenticated={handleAuthenticated}
        />
      )}
    </>
  );
}
