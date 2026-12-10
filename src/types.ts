export type ThinkingLevelOption = 'low' | 'medium';
export type AnalyticalReasoningMode = 'auto' | 'low' | 'medium';

export type WorkspaceTab =
  | 'chat'
  | 'atlas'
  | 'communicate'
  | 'network'
  | 'gps'
  | 'activities'
  | 'civic_culture'
  | 'business'
  | 'urgency'
  | 'persona'
  | 'api_rag'
  | 'settings'
  | 'legal';

export type CommunicationArea =
  | 'empresa'
  | 'rede'
  | 'mapa'
  | 'atividades'
  | 'orgaos'
  | 'cultura';

export type CommunicationSenderRole = 'cliente' | 'empresa' | 'rede' | 'instituicao';

export interface CommunicationMessage {
  id: string;
  authorId: string;
  authorName: string;
  senderRole: CommunicationSenderRole;
  area: CommunicationArea;
  subject: string;
  message: string;
  whatsappPhone?: string;
  allowPeerWhatsapp: boolean;
  regionLabel?: string;
  referenceTab?: string;
  visibility: 'comunidade_iai';
  status: 'ativo' | 'encerrado';
  createdAt: string;
  updatedAt: string;
}

export interface CommunicationReply {
  id: string;
  messageId: string;
  authorId: string;
  authorName: string;
  senderRole: CommunicationSenderRole;
  replyText: string;
  whatsappPhone?: string;
  visibility: 'comunidade_iai';
  createdAt: string;
}

export interface CommunicationComposerPrefill {
  area?: CommunicationArea;
  subject?: string;
  message?: string;
  regionLabel?: string;
  whatsappPhone?: string;
  referenceTab?: string;
}

export type AppSurfaceMode = 'auto' | 'site' | 'mobile';

export type SearchScale = 'maior' | 'menor';

export type EntityIntent = 'oferta' | 'demanda' | 'utilidade';

export type AccountType = 'pessoa' | 'empresario';

export type SectorRecordType = 'demanda' | 'capacidade' | 'contato_direto';

export const DEMAND_DURATION_MIN_HOURS = 24;
export const DEMAND_DURATION_MAX_HOURS = 120;
export const DEMAND_DURATION_PRESETS = [24, 48, 72, 96, 120] as const;

export type AtlasNodeKind =
  | 'ponto_acesso'
  | 'corredor_rota'
  | 'polo_regional'
  | 'utilidade_atlas';

export interface AtlasAccessNode {
  id: string;
  authorId: string;
  authorName: string;
  title: string;
  nodeKind: AtlasNodeKind;
  accessCategory: string;
  queryContext?: string;
  googleMapsUri?: string;
  placeId?: string;
  regionLabel?: string;
  latitude?: number;
  longitude?: number;
  notes: string;
  visibility: 'rede_atlas';
  status: 'ativo' | 'encerrado';
  createdAt: string;
  updatedAt: string;
}

export interface SectorNetwork {
  id: string;
  ownerId: string;
  ownerName: string;
  name: string;
  ramo: string;
  setor: string;
  description: string;
  regionLabel?: string;
  latitude?: number;
  longitude?: number;
  policyMode: 'apenas_contato';
  visibility: 'rede_setorial';
  status: 'ativa' | 'arquivada';
  createdAt: string;
  updatedAt: string;
}

export interface SectorRecord {
  id: string;
  networkId: string;
  authorId: string;
  authorName: string;
  entityName: string;
  ramo: string;
  setor: string;
  recordType: SectorRecordType;
  itemOrActivity: string;
  strengtheningGoal?: string;
  durationHours?: number;
  expiresAt?: string;
  isUrgent?: boolean;
  contactPhone?: string;
  contactChannel?: string;
  websiteOrMap?: string;
  regionLabel?: string;
  latitude?: number;
  longitude?: number;
  policyMode: 'apenas_contato';
  visibility: 'rede_setorial';
  status: 'ativo' | 'encerrado';
  createdAt: string;
  updatedAt: string;
}

export interface SectorDemandSummaryResponse {
  summaryText: string;
  stats: {
    totalRecords: number;
    demandas: number;
    capacidades: number;
    contatosDiretos: number;
    urgentes: number;
  };
  generatedAt: string;
}

export type UrgentItemKind = 'servico' | 'produto';
export type UrgentPriority = 'critica' | 'hoje' | '48h';
export type UrgentStatus = 'em_aberto' | 'em_atendimento' | 'resolvido';
export type UrgentSourceContext =
  | 'manual'
  | 'mapa_gps'
  | 'rede_setorial'
  | 'empresas'
  | 'chat'
  | 'rede_regional'
  | 'orgaos_cultura'
  | 'emergencia_tje';

export type StructuredChatMode = 'padrao' | 'atlas_maps' | 'saude_seguranca' | 'emergencia_tje';
export type HealthSecurityDomain = 'saude' | 'seguranca' | 'integrada';
export type TriageSeverity = 'vermelho' | 'laranja' | 'amarelo' | 'verde';
export type TjeAuthorizationScope = 'saude' | 'seguranca' | 'saude_e_seguranca';
export type TjeAuthorizationStatus = 'autorizado' | 'revogado';

export interface TjeAuthorization {
  id: string;
  ownerId: string;
  tribunalCode: string;
  processOrActNumber: string;
  issuingAuthority: string;
  scope: TjeAuthorizationScope;
  validFrom: string;
  validUntil: string;
  status: TjeAuthorizationStatus;
  notes?: string;
  createdAt: string;
  updatedAt: string;
}

export interface EmergencyProtocolRecord {
  id: string;
  ownerId: string;
  domain: HealthSecurityDomain;
  severity: TriageSeverity;
  title: string;
  situation: string;
  background?: string;
  assessment?: string;
  recommendation: string;
  networkTarget: string;
  tjeAuthId?: string;
  tjeActSummary?: string;
  regionLabel?: string;
  latitude?: number;
  longitude?: number;
  status: 'aberto' | 'encaminhado' | 'encerrado';
  createdAt: string;
  updatedAt: string;
}

export interface UrgentItem {
  id: string;
  ownerId: string;
  kind: UrgentItemKind;
  title: string;
  priority: UrgentPriority;
  status: UrgentStatus;
  ramo?: string;
  setor?: string;
  details?: string;
  contactInfo?: string;
  regionLabel?: string;
  latitude?: number;
  longitude?: number;
  sourceContext?: UrgentSourceContext;
  createdAt: string;
  updatedAt: string;
}

export interface UrgencyModalPrefill {
  kind?: UrgentItemKind;
  title?: string;
  priority?: UrgentPriority;
  ramo?: string;
  setor?: string;
  details?: string;
  contactInfo?: string;
  regionLabel?: string;
  latitude?: number;
  longitude?: number;
  sourceContext?: UrgentSourceContext;
}

export const SECTOR_RAMOS_CATALOG: Array<{ ramo: string; setores: string[] }> = [
  {
    ramo: 'Saúde e Suprimentos',
    setores: [
      'Atendimento Médico e UPA',
      'Regulação e Ambulância',
      'Insumos Hospitalares',
      'Farmácia e Manipulação',
      'Equipamentos Médicos',
    ],
  },
  {
    ramo: 'Segurança e Defesa',
    setores: [
      'Segurança Pública e Policiamento',
      'Corpo de Bombeiros e Resgate',
      'Defesa Civil e Contingência',
      'Segurança Patrimonial',
      'Vigilância e Monitoramento',
    ],
  },
  {
    ramo: 'Logística e Transporte',
    setores: ['Frota e Cargas', 'Táxi e Mobilidade', 'Armazenagem', 'Entregas Urbanas'],
  },
  {
    ramo: 'Indústria e Manutenção',
    setores: ['Peças e Componentes', 'Manutenção Elétrica', 'Embalagens', 'Metalurgia'],
  },
  {
    ramo: 'Comércio e Abastecimento',
    setores: ['Alimentos e Bebidas', 'Postos e Combustíveis', 'Material de Construção'],
  },
  {
    ramo: 'Serviços Corporativos',
    setores: ['Tecnologia e Redes', 'Contabilidade e Fiscal', 'Segurança Patrimonial'],
  },
  {
    ramo: 'Agronegócio',
    setores: ['Insumos Agrícolas', 'Maquinário', 'Cooperativas Rurais'],
  },
];

export type NetworkSenderType = 'grupo_empresarial' | 'pessoa_proxima';

export type NetworkPostKind = 'oferta' | 'demanda' | 'grupo' | 'utilidade';

export type NetworkPostStatus = 'ativo' | 'encerrado';

export interface NetworkPost {
  id: string;
  authorId: string;
  authorName: string;
  senderType: NetworkSenderType;
  groupName?: string;
  postKind: NetworkPostKind;
  category: string;
  title: string;
  description: string;
  regionLabel?: string;
  latitude?: number;
  longitude?: number;
  radiusKm: number;
  contactChannel?: string;
  externalLink?: string;
  durationHours?: number;
  expiresAt?: string;
  visibility: 'rede_regional';
  status: NetworkPostStatus;
  createdAt: string;
  updatedAt: string;
}

export interface NetworkReply {
  id: string;
  postId: string;
  authorId: string;
  authorName: string;
  senderType: NetworkSenderType;
  message: string;
  contactHint?: string;
  visibility: 'rede_regional';
  createdAt: string;
}

export interface UserProfile {
  uid: string;
  fullName: string;
  aiName?: string;
  cpfMasked: string;
  cpfOrigin?: 'governo_federal_br';
  accountType: AccountType;
  role: 'user';
  region?: string;
}

export interface UserPrivateDetails {
  connectedEmail?: string;
  emailVerifiedLinked?: boolean;
  recoveryPhone?: string;
  phoneVerifiedLinked?: boolean;
  connectedGithub?: string;
  githubVerifiedLinked?: boolean;
  patternHash?: string;
  patternSalt?: string;
  digitalMethod?: 'webauthn' | 'pattern_only' | 'touch_hold' | 'password_only';
  credentialId?: string;
  cpfOrigin?: 'governo_federal_br';
}

export interface SavedIaSummary {
  uid: string;
  aiName: string;
  fullName: string;
  cpfMasked: string;
  connectedEmail?: string;
}

export interface ToolSettings {
  googleMaps: boolean;
  codeExecution: boolean;
  googleSearch: boolean;
  urlContext: boolean;
}

export interface UserCoordinates {
  latitude: number;
  longitude: number;
}

export interface ContactHubEntry {
  id: string;
  name: string;
  category: string;
  intent: EntityIntent;
  scale: SearchScale;
  phone?: string;
  websiteOrMap?: string;
  region?: string;
  notes?: string;
  createdAt: string;
  isSystem?: boolean;
}

export interface PersonaConfig {
  userName: string;
  referenceRegion: string;
  greetingEnabled: boolean;
  greetingPhrase: string;
  clarificationEnabled: boolean;
  clarificationPhrase: string;
  localServicesEnabled: boolean;
  businessMatchingEnabled: boolean;
  additionalInstruction: string;
  thinkingLevel: ThinkingLevelOption;
  analyticalBaseEnabled?: boolean;
  tools: ToolSettings;
}

export interface InteractionStep {
  type: string;
  summary?: string;
  code?: string;
  language?: string;
  result?: string;
  queries?: string[];
  urls?: string[];
}

export interface GroundingLink {
  title: string;
  uri: string;
  source: 'maps' | 'web';
  placeId?: string;
  snippets?: string[];
}

export interface TokenUsage {
  total_tokens?: number;
  input_tokens?: number;
  output_tokens?: number;
}

export type RagTargetScope = 'ambos' | 'padrao' | 'chatbot';

export type RagDocumentSource =
  | 'manual'
  | 'arquivo'
  | 'hub_contatos'
  | 'rede_setorial'
  | 'atlas'
  | 'comunicar'
  | 'api';

export interface RagAgent {
  id: string;
  ownerId?: string;
  name: string;
  description: string;
  roleInstruction: string;
  targetScope: RagTargetScope;
  enabled: boolean;
  isStarter?: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface RagKnowledgeDoc {
  id: string;
  ownerId?: string;
  agentId: string;
  title: string;
  category: string;
  content: string;
  sourceKind: RagDocumentSource;
  createdAt: string;
  updatedAt: string;
}

export interface RagCitation {
  chunkId: string;
  docId: string;
  agentId: string;
  agentName: string;
  docTitle: string;
  category: string;
  score: number;
  lexicalScore?: number;
  semanticScore?: number | null;
  excerpt: string;
}

export interface AnalyticalOverviewMetrics {
  totalAnalyticalRecords: number;
  contactsCount: number;
  contactsOferta: number;
  contactsDemanda: number;
  contactsUtilidade: number;
  activeSectorRecords: number;
  sectorDemandas: number;
  sectorCapacidades: number;
  sectorContatosDiretos: number;
  sectorUrgentes: number;
  demandCapacityGap: number;
  avgDemandWindowHours: number | null;
  openUrgenciesCount: number;
  criticalUrgenciesCount: number;
  activeAtlasNodesCount: number;
  activeCommThreadsCount: number;
  whatsappEnabledCommCount: number;
  ragDocumentsCount: number;
  analyticalDocsCount: number;
}

export interface AnalyticalRamoBreakdown {
  ramo: string;
  demandas: number;
  capacidades: number;
  contatosDiretos: number;
  urgentes: number;
  avgDurationHours: number | null;
}

export interface AnalyticalRegionBreakdown {
  region: string;
  totalRegistros: number;
  urgenciasAbertas: number;
  nosAtlas: number;
}

export interface AnalyticalCommAreaBreakdown {
  area: string;
  totalMensagens: number;
  comWhatsapp: number;
}

export interface AnalyticalSummaryReport {
  generatedAt: string;
  fingerprint: string;
  model: 'gemini-4-hydrogen';
  reasoningPolicy: {
    allowedLevels: ['low', 'medium'];
    defaultLevel: ThinkingLevelOption;
    description: string;
  };
  overview: AnalyticalOverviewMetrics;
  byRamo: AnalyticalRamoBreakdown[];
  byRegion: AnalyticalRegionBreakdown[];
  byCommunicationArea: AnalyticalCommAreaBreakdown[];
  customDatasetsPreview: Array<{
    title: string;
    category: string;
    chars: number;
    preview: string;
  }>;
}

export interface AnalyticalQueryResult {
  answer: string;
  model: 'gemini-4-hydrogen';
  reasoningLevel: ThinkingLevelOption;
  reasoningReason: string;
  summary: AnalyticalSummaryReport;
  usage?: TokenUsage | null;
}

export interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  timestamp: string;
  thinkingLevel?: ThinkingLevelOption;
  steps?: InteractionStep[];
  groundingLinks?: GroundingLink[];
  ragCitations?: RagCitation[];
  usage?: TokenUsage | null;
  error?: string;
}

export interface Conversation {
  id: string;
  title: string;
  createdAt: string;
  updatedAt: string;
  lastInteractionId?: string;
  messages: ChatMessage[];
}

export type QueuedQuestionStatus = 'pendente' | 'respondendo' | 'respondida' | 'erro';

export interface QueuedAiQuestion {
  id: string;
  conversationId: string;
  question: string;
  status: QueuedQuestionStatus;
  answerPreview?: string;
  error?: string;
  createdAt: string;
  answeredAt?: string;
}

export const DEFAULT_SYSTEM_CONTACTS: ContactHubEntry[] = [
  {
    id: 'sys-samu',
    name: 'SAMU — Atendimento Móvel de Urgência',
    category: 'Socorro',
    intent: 'utilidade',
    scale: 'menor',
    phone: '192',
    region: 'Nacional (Brasil)',
    notes: 'Emergências médicas 24 horas.',
    createdAt: '2026-01-01T00:00:00.000Z',
    isSystem: true,
  },
  {
    id: 'sys-bombeiros',
    name: 'Corpo de Bombeiros',
    category: 'Socorro',
    intent: 'utilidade',
    scale: 'menor',
    phone: '193',
    region: 'Nacional (Brasil)',
    notes: 'Incêndios, resgates e salvamentos.',
    createdAt: '2026-01-01T00:00:00.000Z',
    isSystem: true,
  },
  {
    id: 'sys-pm',
    name: 'Polícia Militar',
    category: 'Socorro',
    intent: 'utilidade',
    scale: 'menor',
    phone: '190',
    region: 'Nacional (Brasil)',
    notes: 'Ocorrências policiais imediatas.',
    createdAt: '2026-01-01T00:00:00.000Z',
    isSystem: true,
  },
  {
    id: 'sys-defesa-civil',
    name: 'Defesa Civil',
    category: 'Socorro',
    intent: 'utilidade',
    scale: 'maior',
    phone: '199',
    region: 'Nacional (Brasil)',
    notes: 'Alertas climáticos e apoio regional.',
    createdAt: '2026-01-01T00:00:00.000Z',
    isSystem: true,
  },
  {
    id: 'sys-disque-saude',
    name: 'Disque Saúde — Ministério da Saúde',
    category: 'Hospitais',
    intent: 'utilidade',
    scale: 'maior',
    phone: '136',
    region: 'Nacional (Brasil)',
    notes: 'Informações sobre rede hospitalar e SUS.',
    createdAt: '2026-01-01T00:00:00.000Z',
    isSystem: true,
  },
  {
    id: 'sys-sebrae',
    name: 'Sebrae — Apoio ao Empreendedor',
    category: 'Empresarial B2B',
    intent: 'utilidade',
    scale: 'maior',
    phone: '0800 570 0800',
    websiteOrMap: 'https://sebrae.com.br',
    region: 'Nacional (Brasil)',
    notes: 'Orientação para empresários, fornecedores e negócios.',
    createdAt: '2026-01-01T00:00:00.000Z',
    isSystem: true,
  },
];

export const DEFAULT_PERSONA_CONFIG: PersonaConfig = {
  userName: 'Magnos',
  referenceRegion: '',
  greetingEnabled: true,
  greetingPhrase: 'Sim, sou a IAI Magnos. Como posso ajudar você hoje?',
  clarificationEnabled: true,
  clarificationPhrase: 'É claro que posso lhe informar. Porém, de que forma isso seria útil para você?',
  localServicesEnabled: true,
  businessMatchingEnabled: true,
  additionalInstruction: 'Sou seu auxílio na língua portuguesa brasileira.',
  thinkingLevel: 'medium',
  analyticalBaseEnabled: true,
  tools: {
    googleMaps: true,
    codeExecution: false,
    googleSearch: false,
    urlContext: false,
  },
};
