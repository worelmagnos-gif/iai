import { Menu, Plus, Users, X } from 'lucide-react';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { BusinessHubView } from './components/BusinessHubView';
import { ChatWorkspace } from './components/ChatWorkspace';
import { ContactsHubPanel } from './components/ContactsHubPanel';
import { HostGitHubView } from './components/HostGitHubView';
import { PersonaEditor } from './components/PersonaEditor';
import { Sidebar } from './components/Sidebar';
import { DEFAULT_PERSONA_CONFIG, DEFAULT_SYSTEM_CONTACTS } from './types';
import type {
  ChatMessage,
  ContactHubEntry,
  Conversation,
  PersonaConfig,
  UserCoordinates,
  WorkspaceTab,
} from './types';
import { buildSystemInstruction } from './utils/promptBuilder';

const STORAGE_CONVS_KEY = 'iai_magnos_conversations_v1';
const STORAGE_PERSONA_KEY = 'iai_magnos_persona_v2';
const STORAGE_CONTACTS_KEY = 'iai_magnos_contacts_v1';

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

function loadInitialPersona(): PersonaConfig {
  try {
    const raw = localStorage.getItem(STORAGE_PERSONA_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<PersonaConfig>;
      return {
        ...DEFAULT_PERSONA_CONFIG,
        ...parsed,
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
  const [conversations, setConversations] = useState<Conversation[]>(loadInitialConversations);
  const [activeId, setActiveId] = useState<string>(() => conversations[0]?.id ?? '');
  const [persona, setPersona] = useState<PersonaConfig>(loadInitialPersona);
  const [contacts, setContacts] = useState<ContactHubEntry[]>(loadInitialContacts);
  const [activeTab, setActiveTab] = useState<WorkspaceTab>('chat');
  const [isLoading, setIsLoading] = useState(false);
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [hubOpen, setHubOpen] = useState(false);

  const [userLocation, setUserLocation] = useState<UserCoordinates | null>(null);
  const [isLocating, setIsLocating] = useState(false);
  const [locationError, setLocationError] = useState<string | null>(null);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_CONVS_KEY, JSON.stringify(conversations));
    } catch {
      // Ignore storage quota error
    }
  }, [conversations]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_PERSONA_KEY, JSON.stringify(persona));
    } catch {
      // Ignore storage quota error
    }
  }, [persona]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_CONTACTS_KEY, JSON.stringify(contacts));
    } catch {
      // Ignore storage quota error
    }
  }, [contacts]);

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
    setUserLocation(null);
    setLocationError(null);
  }, []);

  const handleAddContact = useCallback(
    (entry: Omit<ContactHubEntry, 'id' | 'createdAt'>) => {
      const next: ContactHubEntry = {
        ...entry,
        id: crypto.randomUUID(),
        createdAt: new Date().toISOString(),
      };
      setContacts((prev) => [next, ...prev]);
    },
    []
  );

  const handleDeleteContact = useCallback((id: string) => {
    setContacts((prev) => prev.filter((c) => c.id !== id));
  }, []);

  const handleNewConversation = useCallback(() => {
    const next = createEmptyConversation();
    setConversations((prev) => [next, ...prev]);
    setActiveId(next.id);
    setActiveTab('chat');
    setSidebarOpen(false);
  }, []);

  const handleDeleteConversation = useCallback(
    (id: string) => {
      setConversations((prev) => {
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
    [activeId]
  );

  const callInteractionApi = useCallback(
    async (
      targetConversationId: string,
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

        setConversations((prev) =>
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
        setConversations((prev) =>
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
      } finally {
        setIsLoading(false);
      }
    },
    [persona, contacts, userLocation]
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
      const derivedTitle =
        text.length > 42 ? `${text.slice(0, 42).trim()}...` : text;

      setConversations((prev) =>
        prev.map((conv) =>
          conv.id === targetId
            ? {
                ...conv,
                title: isFirstMessage ? derivedTitle : conv.title,
                updatedAt: now,
                messages: [...conv.messages, userMessage],
              }
            : conv
        )
      );

      await callInteractionApi(
        targetId,
        text,
        priorMessages,
        prevInteractionId,
        overrideTools
      );
    },
    [activeConversation, isLoading, callInteractionApi]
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

      setConversations((prev) =>
        prev.map((conv) =>
          conv.id === targetId
            ? {
                ...conv,
                messages: conv.messages.filter((_, idx) => idx !== errorIndex),
              }
            : conv
        )
      );

      await callInteractionApi(
        targetId,
        lastUserText,
        priorMessages,
        activeConversation.lastInteractionId
      );
    },
    [activeConversation, isLoading, callInteractionApi]
  );

  const handleLaunchBusinessChatbot = useCallback(
    (prompt: string, preferWebSearch = false) => {
      let toolsToUse = persona.tools;
      if (preferWebSearch) {
        toolsToUse = {
          googleMaps: false,
          googleSearch: true,
          codeExecution: false,
          urlContext: false,
        };
        setPersona((prev) => ({
          ...prev,
          tools: toolsToUse,
        }));
      }
      setActiveTab('chat');
      void handleSendMessage(prompt, toolsToUse);
    },
    [handleSendMessage, persona.tools]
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

  return (
    <div className="flex h-screen w-full flex-col overflow-hidden bg-slate-50 text-slate-900">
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
              { id: 'business', label: 'Empresas e Serviços' },
              { id: 'persona', label: 'Roteiro e Persona' },
              { id: 'host', label: 'Host HTML e GitHub' },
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

        <div className="flex items-center shrink-0">
          <button
            type="button"
            onClick={handleNewConversation}
            className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg bg-slate-900 px-3.5 py-2 text-xs font-semibold text-white transition-colors hover:bg-slate-800 whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-blue-600 focus-visible:outline-offset-2"
          >
            <Plus className="h-3.5 w-3.5" aria-hidden="true" />
            <span className="hidden sm:inline">Nova Conversa</span>
            <span className="sm:hidden">Nova</span>
          </button>
        </div>
      </header>

      <div className="flex flex-1 overflow-hidden">
        <Sidebar
          conversations={conversations}
          activeId={activeConversation?.id ?? ''}
          activeUserName={persona.userName}
          isOpen={sidebarOpen}
          onClose={() => setSidebarOpen(false)}
          onSelectConversation={(id) => {
            setActiveId(id);
            setActiveTab('chat');
          }}
          onDeleteConversation={handleDeleteConversation}
          onOpenPersona={() => setActiveTab('persona')}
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
                onRequestLocation={handleRequestLocation}
                onClearLocation={handleClearLocation}
                onSendMessage={(text) => void handleSendMessage(text)}
                onRetryMessage={(idx) => void handleRetryMessage(idx)}
                onUpdatePersona={setPersona}
                onSaveLinkToHub={handleAddContact}
                onOpenContactsHub={() => setHubOpen(true)}
              />
            )}
            {activeTab === 'business' && (
              <BusinessHubView
                contacts={contacts}
                referenceRegion={persona.referenceRegion}
                onAddContact={handleAddContact}
                onDeleteContact={handleDeleteContact}
                onLaunchBusinessChatbot={handleLaunchBusinessChatbot}
              />
            )}
            {activeTab === 'persona' && (
              <PersonaEditor
                persona={persona}
                contacts={contacts}
                onUpdatePersona={setPersona}
                onTestPromptInChat={handleTestPromptInChat}
              />
            )}
            {activeTab === 'host' && (
              <HostGitHubView persona={persona} contacts={contacts} />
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
        />
      </div>
    </div>
  );
}
