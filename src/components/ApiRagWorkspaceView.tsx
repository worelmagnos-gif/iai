import { BarChart3, Code2, Database } from 'lucide-react';
import { useState } from 'react';
import type {
  AtlasAccessNode,
  CommunicationMessage,
  ContactHubEntry,
  PersonaConfig,
  RagAgent,
  RagKnowledgeDoc,
  SectorRecord,
  UrgentItem,
} from '../types';
import { AnalyticalBasePanel } from './AnalyticalBasePanel';
import { HostGitHubView } from './HostGitHubView';
import { RagAgentsApiPanel } from './RagAgentsApiPanel';

interface ApiRagWorkspaceViewProps {
  persona: PersonaConfig;
  contacts: ContactHubEntry[];
  sectorRecords: SectorRecord[];
  urgentItems: UrgentItem[];
  atlasNodes: AtlasAccessNode[];
  communicationMessages: CommunicationMessage[];
  ragEnabled: boolean;
  ragUseEmbeddings: boolean;
  ragAgents: RagAgent[];
  ragDocuments: RagKnowledgeDoc[];
  onToggleRagEnabled: (enabled: boolean) => void;
  onToggleUseEmbeddings: (use: boolean) => void;
  onSaveAgent: (
    agent: Omit<RagAgent, 'createdAt' | 'updatedAt' | 'ownerId'>,
    isExisting: boolean
  ) => Promise<void> | void;
  onDeleteAgent: (agentId: string) => Promise<void> | void;
  onSaveDocument: (
    doc: Omit<RagKnowledgeDoc, 'createdAt' | 'updatedAt' | 'ownerId'>,
    isExisting: boolean
  ) => Promise<void> | void;
  onDeleteDocument: (docId: string) => Promise<void> | void;
  onUpdatePersona: (updater: (prev: PersonaConfig) => PersonaConfig) => void;
  onAskInChat?: (prompt: string) => void;
  showRagButtonInChat?: boolean;
  onToggleShowRagButton?: (show: boolean) => void;
}

export function ApiRagWorkspaceView({
  persona,
  contacts,
  sectorRecords,
  urgentItems,
  atlasNodes,
  communicationMessages,
  ragEnabled,
  ragUseEmbeddings,
  ragAgents,
  ragDocuments,
  onToggleRagEnabled,
  onToggleUseEmbeddings,
  onSaveAgent,
  onDeleteAgent,
  onSaveDocument,
  onDeleteDocument,
  onUpdatePersona,
  onAskInChat,
  showRagButtonInChat = true,
  onToggleShowRagButton,
}: ApiRagWorkspaceViewProps) {
  const [subTab, setSubTab] = useState<'rag_api' | 'analytics' | 'host_sdk'>('rag_api');

  return (
    <div className="h-full overflow-y-auto bg-slate-50">
      <div className="border-b border-slate-200 bg-white px-4 py-4 sm:px-8">
        <div className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-lg sm:text-xl font-semibold tracking-tight text-slate-900">
              Comunicação API, Agentes RAG & Base Analítica
            </h1>
            <p className="mt-0.5 text-xs sm:text-sm text-slate-500">
              Conecte agentes RAG, Base Analítica Gemini (raciocínio Baixo a Médio) e integrações REST ao Chatbot e à Conversa Padrão.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-1 rounded-lg bg-slate-100 p-1">
            <button
              type="button"
              onClick={() => setSubTab('rag_api')}
              className={`inline-flex min-h-[36px] items-center gap-1.5 rounded-md px-3 text-xs font-semibold transition-colors whitespace-nowrap ${
                subTab === 'rag_api'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Database className="h-3.5 w-3.5 text-blue-700" aria-hidden="true" />
              <span>Agentes RAG & API</span>
            </button>
            <button
              type="button"
              onClick={() => setSubTab('analytics')}
              className={`inline-flex min-h-[36px] items-center gap-1.5 rounded-md px-3 text-xs font-semibold transition-colors whitespace-nowrap ${
                subTab === 'analytics'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <BarChart3 className="h-3.5 w-3.5 text-blue-700" aria-hidden="true" />
              <span>Base Analítica (Baixo–Médio)</span>
            </button>
            <button
              type="button"
              onClick={() => setSubTab('host_sdk')}
              className={`inline-flex min-h-[36px] items-center gap-1.5 rounded-md px-3 text-xs font-semibold transition-colors whitespace-nowrap ${
                subTab === 'host_sdk'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Code2 className="h-3.5 w-3.5 text-blue-700" aria-hidden="true" />
              <span>Host HTML, SDK & GitHub</span>
            </button>
          </div>
        </div>
      </div>

      {subTab === 'rag_api' ? (
        <div className="mx-auto max-w-5xl px-4 py-6 sm:px-8">
          <RagAgentsApiPanel
            variant="workspace"
            ragEnabled={ragEnabled}
            ragUseEmbeddings={ragUseEmbeddings}
            ragAgents={ragAgents}
            ragDocuments={ragDocuments}
            contacts={contacts}
            sectorRecords={sectorRecords}
            atlasNodes={atlasNodes}
            communicationMessages={communicationMessages}
            onToggleRagEnabled={onToggleRagEnabled}
            onToggleUseEmbeddings={onToggleUseEmbeddings}
            onSaveAgent={onSaveAgent}
            onDeleteAgent={onDeleteAgent}
            onSaveDocument={onSaveDocument}
            onDeleteDocument={onDeleteDocument}
            showRagButtonInChat={showRagButtonInChat}
            onToggleShowRagButton={onToggleShowRagButton}
          />
        </div>
      ) : subTab === 'analytics' ? (
        <AnalyticalBasePanel
          contacts={contacts}
          sectorRecords={sectorRecords}
          urgentItems={urgentItems}
          atlasNodes={atlasNodes}
          communicationMessages={communicationMessages}
          ragDocuments={ragDocuments}
          referenceRegion={persona.referenceRegion}
          persona={persona}
          onUpdatePersona={onUpdatePersona}
          onSaveDocument={onSaveDocument}
          onDeleteDocument={onDeleteDocument}
          onAskInChat={onAskInChat}
        />
      ) : (
        <HostGitHubView persona={persona} contacts={contacts} />
      )}
    </div>
  );
}
