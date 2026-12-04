export type ThinkingLevelOption = 'low' | 'medium' | 'high' | 'xhigh';

export type WorkspaceTab =
  | 'chat'
  | 'network'
  | 'gps'
  | 'activities'
  | 'civic_culture'
  | 'business'
  | 'persona'
  | 'settings';

export type SearchScale = 'maior' | 'menor';

export type EntityIntent = 'oferta' | 'demanda' | 'utilidade';

export type AccountType = 'pessoa' | 'empresario';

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
  digitalMethod?: 'webauthn' | 'pattern_only' | 'touch_hold';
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
  snippets?: string[];
}

export interface TokenUsage {
  total_tokens?: number;
  input_tokens?: number;
  output_tokens?: number;
}

export interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  timestamp: string;
  steps?: InteractionStep[];
  groundingLinks?: GroundingLink[];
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
  thinkingLevel: 'high',
  tools: {
    googleMaps: true,
    codeExecution: false,
    googleSearch: false,
    urlContext: false,
  },
};
