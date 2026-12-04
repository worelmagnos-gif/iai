import { APIProvider } from '@vis.gl/react-google-maps';
import { onAuthStateChanged, type User as FirebaseUser } from 'firebase/auth';
import { Menu, Plus, Users, X } from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ActivitiesView } from './components/ActivitiesView';
import { AppLockGate } from './components/AppLockGate';
import { AuthModal, type AuthModalMode } from './components/AuthModal';
import { BusinessHubView } from './components/BusinessHubView';
import { ChatWorkspace } from './components/ChatWorkspace';
import { ContactsHubPanel } from './components/ContactsHubPanel';
import { ExitAppBalloon } from './components/ExitAppBalloon';
import { NetworkFeedView, type NetworkComposerPrefill } from './components/NetworkFeedView';
import { PersonaEditor } from './components/PersonaEditor';
import { PublicCulturalActivitiesView } from './components/PublicCulturalActivitiesView';
import {
  RegionGeocoderBridge,
  type DetectedRegionInfo,
} from './components/RegionGeocoderBridge';
import { RegionalGpsMapView } from './components/RegionalGpsMapView';
import { SettingsView } from './components/SettingsView';
import { Sidebar } from './components/Sidebar';
import { auth } from './firebase';
import {
  loadAccessLockConfig,
  loadSavedIaList,
  type AccessLockConfig,
} from './services/accessLockService';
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
  fetchUserPrivateDetails,
  fetchUserProfile,
  logoutUser,
  syncLocalIaLockCache,
} from './services/userService';
import { DEFAULT_PERSONA_CONFIG, DEFAULT_SYSTEM_CONTACTS } from './types';
import type {
  ChatMessage,
  ContactHubEntry,
  Conversation,
  NetworkPost,
  PersonaConfig,
  SavedIaSummary,
  UserCoordinates,
  UserPrivateDetails,
  UserProfile,
  WorkspaceTab,
} from './types';
import { buildSystemInstruction } from './utils/promptBuilder';

const STORAGE_CONVS_KEY = 'iai_magnos_conversations_v1';
const STORAGE_PERSONA_KEY = 'iai_magnos_persona_v2';
const STORAGE_CONTACTS_KEY = 'iai_magnos_contacts_v1';
const STORAGE_REGION_LOCATOR_KEY = 'iai_magnos_region_locator_v1';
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
      return {
        ...DEFAULT_PERSONA_CONFIG,
        ...parsed,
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
  const [requestedGpsCategory, setRequestedGpsCategory] = useState<string | null>(null);
  const [requestedGpsQuery, setRequestedGpsQuery] = useState<string | null>(null);
  const [focusPatternSection, setFocusPatternSection] = useState(false);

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

    return () => {
      unsubContacts();
      unsubConvs();
      unsubRegionalNetwork();
      unsubMyNetwork();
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

  const activeConversation = useMemo(
    () => conversations.find((c) => c.id === activeId) ?? conversations[0],
    [conversations, activeId]
  );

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

  const handleNewConversation = useCallback(() => {
    const next = createEmptyConversation();
    if (authUser) {
      setDraftConvs((prev) => [next, ...prev]);
    } else {
      setLocalConversations((prev) => [next, ...prev]);
    }
    setActiveId(next.id);
    setActiveTab('chat');
    setSidebarOpen(false);
  }, [authUser]);

  const handleDeleteConversation = useCallback(
    (id: string) => {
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
      overrideTools?: PersonaConfig['tools']
    ) => {
      setIsLoading(true);
      try {
        const history = priorMessages
          .filter((m) => !m.error && m.content.trim().length > 0)
          .map((m) => ({
            role: m.role === 'user' ? ('user' as const) : ('model' as const),
            text: m.content,
          }));

        const response = await fetch('/api/interaction', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            input: promptText,
            previousInteractionId,
            history,
            systemInstruction: buildSystemInstruction(persona, contacts),
            thinkingLevel: persona.thinkingLevel,
            location: userLocation ?? undefined,
            tools: overrideTools ?? persona.tools,
          }),
        });

        const data = (await response.json()) as {
          id?: string;
          outputText?: string;
          steps?: ChatMessage['steps'];
          groundingLinks?: ChatMessage['groundingLinks'];
          usage?: ChatMessage['usage'];
          error?: string;
        };

        if (!response.ok) {
          throw new Error(data.error || `Erro HTTP ${response.status}`);
        }

        const assistantMessage: ChatMessage = {
          id: crypto.randomUUID(),
          role: 'assistant',
          content: data.outputText || '(Resposta vazia recebida do modelo)',
          timestamp: new Date().toISOString(),
          steps: data.steps ?? [],
          groundingLinks: data.groundingLinks ?? [],
          usage: data.usage ?? null,
        };

        if (authUser) {
          messageExtrasRef.current.set(assistantMessage.id, {
            steps: assistantMessage.steps,
            groundingLinks: assistantMessage.groundingLinks,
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
      } catch (err: unknown) {
        const message =
          err instanceof Error ? err.message : 'Não foi possível obter resposta da IAI Magnos.';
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
      } finally {
        setIsLoading(false);
      }
    },
    [authUser, persona, contacts, userLocation]
  );

  const handleSendMessage = useCallback(
    async (text: string, overrideTools?: PersonaConfig['tools']) => {
      if (!activeConversation || isLoading) return;
      const targetId = activeConversation.id;
      const prevInteractionId = activeConversation.lastInteractionId;
      const priorMessages = activeConversation.messages;
      const now = new Date().toISOString();

      const userMessage: ChatMessage = {
        id: crypto.randomUUID(),
        role: 'user',
        content: text,
        timestamp: now,
      };

      const isFirstMessage = priorMessages.length === 0;
      const derivedTitle = text.length > 42 ? `${text.slice(0, 42).trim()}...` : text;
      const effectiveTitle = isFirstMessage ? derivedTitle : activeConversation.title;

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
          setFatalError(err instanceof Error ? err : new Error(String(err)));
          return;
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

      await callInteractionApi(
        targetId,
        effectiveTitle,
        text,
        priorMessages,
        prevInteractionId,
        overrideTools
      );
    },
    [activeConversation, authUser, isLoading, callInteractionApi]
  );

  const handleRetryMessage = useCallback(
    async (errorIndex: number) => {
      if (!activeConversation || isLoading) return;
      const messages = activeConversation.messages;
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

      const targetId = activeConversation.id;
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
        activeConversation.title,
        lastUserText,
        priorMessages,
        activeConversation.lastInteractionId
      );
    },
    [activeConversation, authUser, isLoading, callInteractionApi]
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

  const handleOpenAuthModal = useCallback((mode: AuthModalMode) => {
    setAuthModalMode(mode);
    setAuthModalOpen(true);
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

  const workspaceContent = (
    <>
      <header className="flex h-14 shrink-0 items-center justify-between gap-4 sm:gap-8 border-b border-slate-200 bg-white px-4 sm:px-6">
        <div className="flex items-center gap-3 shrink-0">
          <button
            type="button"
            onClick={() => setSidebarOpen((prev) => !prev)}
            aria-label={sidebarOpen ? 'Fechar barra lateral' : 'Abrir barra lateral'}
            className="flex h-10 w-10 items-center justify-center rounded-lg text-slate-600 hover:bg-slate-100 lg:hidden focus-visible:outline-2 focus-visible:outline-blue-600"
          >
            {sidebarOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
          <a
            href="#conversa"
            onClick={(e) => {
              e.preventDefault();
              setActiveTab('chat');
            }}
            className="text-base sm:text-lg font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0"
          >
            IAI Magnos
          </a>
        </div>

        <nav className="flex items-center gap-4 sm:gap-6 overflow-x-auto" aria-label="Navegação principal">
          {(
            [
              { id: 'chat', label: 'Conversa' },
              { id: 'network', label: 'Rede' },
              { id: 'gps', label: 'GPS 20 km' },
              { id: 'activities', label: 'Atividades' },
              { id: 'civic_culture', label: 'Órgãos & Cultura' },
              { id: 'business', label: 'Empresas' },
              { id: 'persona', label: 'Persona' },
              { id: 'settings', label: 'Configurações' },
            ] as const
          ).map((tab) => {
            const isActive = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`relative min-h-[40px] px-1 py-2 text-xs sm:text-sm font-medium transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-blue-600 ${
                  isActive
                    ? 'text-blue-700'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {tab.label}
                {isActive && (
                  <span
                    className="absolute inset-x-0 bottom-0 h-0.5 bg-blue-700"
                    aria-hidden="true"
                  />
                )}
              </button>
            );
          })}
        </nav>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={handleNewConversation}
            className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg bg-slate-900 px-3.5 py-2 text-xs font-semibold text-white transition-colors hover:bg-slate-800 whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-blue-600 focus-visible:outline-offset-2"
          >
            <Plus className="h-3.5 w-3.5" aria-hidden="true" />
            <span className="hidden sm:inline">Nova Conversa</span>
            <span className="sm:hidden">Nova</span>
          </button>
          <ExitAppBalloon
            activeLabel={
              userProfile
                ? `${userProfile.aiName || userProfile.fullName} · ${userProfile.cpfMasked}`
                : persona.userName || 'Sessão local'
            }
            isSignedIn={Boolean(authUser)}
            onExitApp={handleExitApp}
            onLockOnly={handleLockApp}
          />
        </div>
      </header>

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
        />

        <main className="flex-1 min-w-0 overflow-hidden flex flex-col">
          {activeTab !== 'chat' && (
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

          <div className="flex-1 overflow-hidden">
            {activeTab === 'chat' && (
              <ChatWorkspace
                messages={activeConversation?.messages ?? []}
                persona={persona}
                isLoading={isLoading}
                userLocation={userLocation}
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
                onLocateMyRegion={handleLocateMyRegion}
                onToggleLiveTracking={handleToggleLiveTracking}
                networkPosts={regionalNetworkPosts}
                focusedNetworkPost={focusedNetworkPost}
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
              />
            )}
            {activeTab === 'activities' && (
              <ActivitiesView onLaunchActivityInChat={handleTestPromptInChat} />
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
              />
            )}
            {activeTab === 'business' && (
              <BusinessHubView
                contacts={contacts}
                referenceRegion={persona.referenceRegion}
                onAddContact={handleAddContact}
                onDeleteContact={handleDeleteContact}
                onLaunchBusinessChatbot={(prompt) => handleLaunchBusinessChatbot(prompt, false)}
                onOpenGpsSearch={(query) => handleOpenGpsSearch(query, 'business')}
                onLaunchToNetwork={(prefill) => {
                  setNetworkPrefill(prefill);
                  setActiveTab('network');
                }}
                onOpenGpsTaxis={handleOpenGpsTaxis}
              />
            )}
            {activeTab === 'persona' && (
              <PersonaEditor
                persona={persona}
                userProfile={userProfile}
                privateDetails={privateDetails}
                lockConfig={lockConfig}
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
              />
            )}
          </div>
        </main>

        <ContactsHubPanel
          contacts={contacts}
          isOpen={hubOpen}
          onClose={() => setHubOpen(false)}
          onAddContact={handleAddContact}
          onDeleteContact={handleDeleteContact}
          onAskChatbotAboutContact={handleAskAboutContact}
          onOpenGpsTaxis={handleOpenGpsTaxis}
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
        <div className="flex h-screen w-full flex-col overflow-hidden bg-slate-50 text-slate-900">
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
