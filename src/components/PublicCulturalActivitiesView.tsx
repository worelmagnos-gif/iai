import {
  AlertTriangle,
  Bookmark,
  BookmarkCheck,
  Calendar,
  CheckCircle2,
  Compass,
  ExternalLink,
  Landmark,
  MapPin,
  MessageCircle,
  MessageSquare,
  Palette,
  Plus,
  Radio,
  RefreshCw,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import type {
  CommunicationComposerPrefill,
  ContactHubEntry,
  GroundingLink,
  UserCoordinates,
} from '../types';
import { parseApiJsonResponse } from '../utils/apiResponse';
import { buildWhatsappUrl, extractWhatsappFromText } from '../utils/whatsapp';
import type { NetworkComposerPrefill } from './NetworkFeedView';

type ActivityKind = 'orgao_publico' | 'cultural';
type FilterTab = 'todas' | 'orgao_publico' | 'cultural' | 'salvos';

export interface CivicCulturalItem {
  id: string;
  kind: ActivityKind;
  title: string;
  organOrVenue: string;
  schedule: string;
  costLabel: string;
  regionScope: string;
  description: string;
  howToParticipate: string;
  gpsCategory: 'civic' | 'cultural';
  officialPortal?: string;
  contactHint?: string;
  isCustom?: boolean;
}

interface DailyEventTip {
  id: string;
  kind: ActivityKind;
  title: string;
  organOrVenue: string;
  suggestedTime: string;
  accessInfo: string;
  summary: string;
  practicalTip: string;
  gpsCategory: 'civic' | 'cultural';
  chatPrompt: string;
}

interface LiveGuideResult {
  summaryText: string;
  groundingLinks: GroundingLink[];
  generatedAt: string;
  dateIso: string;
}

interface PublicCulturalActivitiesViewProps {
  referenceRegion: string;
  userLocation: UserCoordinates | null;
  isLocating: boolean;
  lockScopeKey: string;
  onRequestLocation: () => void;
  onAskInChat: (prompt: string) => void;
  onOpenGpsCategory: (categoryId: 'civic' | 'cultural') => void;
  onOpenGpsSearch?: (query: string, categoryId: 'civic' | 'cultural') => void;
  onAddContact: (entry: Omit<ContactHubEntry, 'id' | 'createdAt'>) => void;
  onLaunchToNetwork: (prefill: NetworkComposerPrefill) => void;
  onOpenCommunicationArea?: (prefill?: CommunicationComposerPrefill) => void;
}

const DAILY_EVENT_TIPS: DailyEventTip[] = [
  {
    id: 'tip-01',
    kind: 'cultural',
    title: 'Visita Mediada em Centro Cultural e Exposição Aberta',
    organOrVenue: 'Centros Culturais Municipais / Estaduais e Sesc',
    suggestedTime: '14h às 19h',
    accessInfo: 'Entrada gratuita na maioria das unidades públicas',
    summary:
      'Aproveite o circuito de exposições temporárias e visitas mediadas com educadores culturais abertos à comunidade.',
    practicalTip:
      'Chegue 15 minutos antes das sessões da tarde e leve documento com foto caso seja necessário retirar ingresso gratuito na recepção.',
    gpsCategory: 'cultural',
    chatPrompt:
      'Quais exposições gratuitas e visitas mediadas em centros culturais ou museus estão acontecendo hoje na minha região?',
  },
  {
    id: 'tip-02',
    kind: 'orgao_publico',
    title: 'Atendimento Cidadão e Emissão da Nova Carteira de Identidade (CIN)',
    organOrVenue: 'Poupatempo / SAC / Expresso Cidadão / Instituto de Identificação',
    suggestedTime: '08h às 17h',
    accessInfo: '1ª via gratuita da CIN conforme regra nacional',
    summary:
      'Regularize sua Carteira de Identidade Nacional (CIN) unificada pelo CPF ou atualize cadastros civis no posto estadual mais próximo.',
    practicalTip:
      'Leve certidão de nascimento ou casamento original (ou autenticada) e comprovante do CPF do Governo Federal.',
    gpsCategory: 'civic',
    chatPrompt:
      'Como agendar emissão da Carteira de Identidade Nacional (CIN) e quais postos de atendimento público atendem hoje na minha cidade?',
  },
  {
    id: 'tip-03',
    kind: 'cultural',
    title: 'Roda de Leitura e Acervo Aberto na Biblioteca Pública',
    organOrVenue: 'Biblioteca Pública Municipal / Estadual',
    suggestedTime: '10h às 18h',
    accessInfo: 'Acesso e empréstimo gratuitos mediante cadastro simples',
    summary:
      'Participe de clubes de leitura, contação de histórias e uso gratuito de salas de estudo e computadores públicos.',
    practicalTip:
      'Para fazer a carteirinha de empréstimo de livros no mesmo dia, leve documento oficial com foto e comprovante de residência.',
    gpsCategory: 'cultural',
    chatPrompt:
      'Quais bibliotecas públicas têm programação cultural, clubes de leitura ou oficinas abertas esta semana perto de mim?',
  },
  {
    id: 'tip-04',
    kind: 'orgao_publico',
    title: 'Orientação Jurídica Gratuita e Conciliação Cidadã',
    organOrVenue: 'Defensoria Pública e Juizados Especiais',
    suggestedTime: '08h às 14h',
    accessInfo: 'Atendimento gratuito para população elegível',
    summary:
      'Busque orientação em causas de família, consumidor, documentação civil, saúde e moradia junto aos núcleos da Defensoria.',
    practicalTip:
      'Separe documentos pessoais, comprovante de renda/endereço e protocolos relacionados ao caso antes de ir ao posto.',
    gpsCategory: 'civic',
    chatPrompt:
      'Onde fica a Defensoria Pública ou núcleo de atendimento jurídico gratuito mais próximo e como agendar hoje?',
  },
  {
    id: 'tip-05',
    kind: 'cultural',
    title: 'Sessão de Cineclube Nacional e Debate Comunitário',
    organOrVenue: 'Cinematecas, Cineclubes e Salas Públicas de Cinema',
    suggestedTime: '18h30 às 21h',
    accessInfo: 'Sessões gratuitas ou a preços populares',
    summary:
      'Confira mostras de cinema brasileiro contemporâneo e clássicos restaurados com bate-papo aberto ao público após a exibição.',
    practicalTip:
      'As senhas costumam ser distribuídas 1 hora antes da sessão por ordem de chegada.',
    gpsCategory: 'cultural',
    chatPrompt:
      'Há mostras de cinema gratuitas, sessões de cineclube ou programação em salas públicas acontecendo hoje na minha região?',
  },
  {
    id: 'tip-06',
    kind: 'orgao_publico',
    title: 'Mutirão de Saúde Preventiva e Atualização Vacinal',
    organOrVenue: 'Unidade Básica de Saúde (UBS) / Secretaria Municipal de Saúde',
    suggestedTime: '08h às 16h',
    accessInfo: 'Atendimento gratuito pelo SUS',
    summary:
      'Atualize a caderneta de vacinação, realize aferição de pressão arterial, glicemia e receba orientações preventivas na UBS do bairro.',
    practicalTip:
      'Leve cartão do SUS (ou CPF), documento com foto e caderneta de vacinação anterior.',
    gpsCategory: 'civic',
    chatPrompt:
      'Quais campanhas de vacinação ou mutirões de saúde em UBS e postos municipais estão ativos hoje na minha cidade?',
  },
  {
    id: 'tip-07',
    kind: 'cultural',
    title: 'Espetáculo Aberto de Teatro Popular e Artes Cênicas',
    organOrVenue: 'Teatros Municipais, Arenas Culturais e CEUs',
    suggestedTime: '19h às 21h',
    accessInfo: 'Ingressos gratuitos ou meia-entrada solidária',
    summary:
      'Prestigie companhias teatrais locais, leituras dramáticas e oficinas abertas de expressão corporal em espaços públicos.',
    practicalTip:
      'Consulte a bilheteria digital ou presencial no início da tarde para garantir assento acessível.',
    gpsCategory: 'cultural',
    chatPrompt:
      'Quais peças de teatro gratuitas ou a preços populares estão em cartaz hoje ou neste fim de semana na minha região?',
  },
  {
    id: 'tip-08',
    kind: 'orgao_publico',
    title: 'Atualização do Cadastro Único e Orientação Social no CRAS',
    organOrVenue: 'Centro de Referência de Assistência Social (CRAS)',
    suggestedTime: '08h às 16h',
    accessInfo: 'Serviço público gratuito de assistência social',
    summary:
      'Mantenha os dados familiares atualizados para tarifa social de energia, benefícios socioassistenciais e oficinas comunitárias.',
    practicalTip:
      'Leve CPF de todos os moradores da residência e comprovante de endereço atualizado.',
    gpsCategory: 'civic',
    chatPrompt:
      'Como localizar o CRAS de referência do meu bairro e quais atendimentos e oficinas sociais estão abertos hoje?',
  },
  {
    id: 'tip-09',
    kind: 'cultural',
    title: 'Apresentação de Música Instrumental, Orquestra ou Choro',
    organOrVenue: 'Conservatórios Públicos, Conchas Acústicas e Praças Culturais',
    suggestedTime: '17h às 20h',
    accessInfo: 'Programação cultural aberta ao público',
    summary:
      'Concertos didáticos, ensaios abertos de orquestras municipais e rodas tradicionais de choro e música brasileira ao ar livre.',
    practicalTip:
      'Em áreas abertas ou praças, leve água e verifique previsão do tempo local antes de sair.',
    gpsCategory: 'cultural',
    chatPrompt:
      'Onde há shows gratuitos, orquestras municipais ou rodas de música ao vivo em espaços públicos esta semana na minha região?',
  },
  {
    id: 'tip-10',
    kind: 'orgao_publico',
    title: 'Feirão de Empregos, Qualificação e Apoio ao Trabalhador',
    organOrVenue: 'SINE / PAT / Casa do Trabalhador',
    suggestedTime: '08h às 16h',
    accessInfo: 'Intermediação pública gratuita de mão de obra',
    summary:
      'Consulte vagas abertas com carteira assinada, inscreva-se em cursos de qualificação gratuitos e tire dúvidas sobre seguro-desemprego.',
    practicalTip:
      'Tenha a Carteira de Trabalho Digital instalada no celular, CPF e currículo atualizado em mãos.',
    gpsCategory: 'civic',
    chatPrompt:
      'Onde ficam os postos do SINE ou Casa do Trabalhador abertos hoje e há mutirão de empregos ou cursos gratuitos na região?',
  },
  {
    id: 'tip-11',
    kind: 'cultural',
    title: 'Circuito Histórico em Museu e Oficina de Memória Local',
    organOrVenue: 'Museus Históricos, Memoriais e Casas de Cultura',
    suggestedTime: '10h às 17h',
    accessInfo: 'Dias com entrada franca e programação educativa',
    summary:
      'Conheça acervos históricos, fotografias de época e oficinas de desenho e patrimônio voltadas a jovens, adultos e famílias.',
    practicalTip:
      'Verifique se o museu oferece audiodescrição ou visita em Libras para grupos e visitantes.',
    gpsCategory: 'cultural',
    chatPrompt:
      'Quais museus públicos e memoriais têm entrada gratuita ou programação especial hoje perto da minha localização?',
  },
  {
    id: 'tip-12',
    kind: 'orgao_publico',
    title: 'Atendimento Procon e Mutirão de Renegociação de Dívidas',
    organOrVenue: 'Procon Estadual / Municipal',
    suggestedTime: '09h às 16h',
    accessInfo: 'Defesa gratuita do consumidor',
    summary:
      'Registre reclamações sobre cobranças indevidas, telecomunicações ou serviços essenciais e negocie débitos com mediação oficial.',
    practicalTip:
      'Leve notas fiscais, faturas contestadas, protocolos de atendimento da empresa e documento com CPF.',
    gpsCategory: 'civic',
    chatPrompt:
      'Qual é o posto do Procon mais próximo e como agendar atendimento ou mutirão de renegociação hoje?',
  },
  {
    id: 'tip-13',
    kind: 'cultural',
    title: 'Feira de Economia Criativa, Artesanato e Literatura Regional',
    organOrVenue: 'Praças Culturais e Secretarias Municipais de Cultura',
    suggestedTime: '09h às 17h',
    accessInfo: 'Acesso livre com expositores locais',
    summary:
      'Encontro de artesãos cadastrados, troca de livros, saraus de poesia e apresentações folclóricas da cidade.',
    practicalTip:
      'Muitas feiras aceitam troca direta de livros usados em bom estado nos estandes literários.',
    gpsCategory: 'cultural',
    chatPrompt:
      'Quais feiras culturais, de artesanato ou saraus municipais acontecem hoje ou neste fim de semana na minha região?',
  },
  {
    id: 'tip-14',
    kind: 'orgao_publico',
    title: 'Oficina de Educação Digital e Empreendedorismo Público',
    organOrVenue: 'Telecentros Municipais / Sebrae / Salas do Empreendedor',
    suggestedTime: '09h às 17h',
    accessInfo: 'Oficinas e atendimentos gratuitos ao cidadão e MEI',
    summary:
      'Aprenda serviços digitais do Gov.br, formalização de MEI, emissão de notas e uso seguro de ferramentas digitais.',
    practicalTip:
      'Leve seu celular carregado e confira sua conta Gov.br com CPF antes da oficina.',
    gpsCategory: 'civic',
    chatPrompt:
      'Onde existem Salas do Empreendedor, telecentros ou oficinas públicas gratuitas para MEI e serviços Gov.br na minha cidade?',
  },
];

const BUILTIN_ACTIVITIES: CivicCulturalItem[] = [
  {
    id: 'org-poupatempo',
    kind: 'orgao_publico',
    title: 'Emissão de CIN (Identidade Nacional) e Documentos Civis',
    organOrVenue: 'Poupatempo / SAC / Expresso Cidadão',
    schedule: 'Seg a Sex · 08h–17h · Sáb · 08h–13h',
    costLabel: '1ª via gratuita',
    regionScope: 'Postos estaduais e municipais',
    description:
      'Atendimento presencial para emissão da Carteira de Identidade Nacional unificada pelo CPF, CNH e certidões.',
    howToParticipate: 'Agendar no portal estadual do cidadão ou verificar encaixe local.',
    gpsCategory: 'civic',
    officialPortal: 'https://www.gov.br',
    contactHint: '156 / Portal estadual',
  },
  {
    id: 'org-defensoria',
    kind: 'orgao_publico',
    title: 'Plantão de Orientação Jurídica Gratuita',
    organOrVenue: 'Defensoria Pública',
    schedule: 'Seg a Sex · 08h–14h',
    costLabel: 'Gratuito (critérios legais)',
    regionScope: 'Núcleos regionais e itinerantes',
    description:
      'Assistência jurídica integral em direito de família, consumidor, moradia, saúde pública e retificação de registros.',
    howToParticipate: 'Comparecer ao núcleo regional ou agendar pela central telefônica 129.',
    gpsCategory: 'civic',
    contactHint: '129',
  },
  {
    id: 'org-cras',
    kind: 'orgao_publico',
    title: 'Cadastro Único, Benefícios Sociais e Grupos Comunitários',
    organOrVenue: 'CRAS — Centro de Referência de Assistência Social',
    schedule: 'Seg a Sex · 08h–16h',
    costLabel: 'Serviço público gratuito',
    regionScope: 'Unidades por bairro/território',
    description:
      'Inscrição e atualização do CadÚnico, tarifa social de energia, acompanhamento familiar e oficinas de convivência.',
    howToParticipate: 'Procurar o CRAS de referência do bairro levando CPF de todos os moradores.',
    gpsCategory: 'civic',
    contactHint: '121 (Disque Social)',
  },
  {
    id: 'org-ubs',
    kind: 'orgao_publico',
    title: 'Vacinação, Saúde Preventiva e Atividades Físicas Guiadas',
    organOrVenue: 'UBS / Academias da Saúde (SUS)',
    schedule: 'Seg a Sex · 07h–17h',
    costLabel: '100% gratuito (SUS)',
    regionScope: 'Rede municipal de saúde',
    description:
      'Campanhas de imunização, grupos de caminhada, hipertensão, diabetes e orientação nutricional na atenção básica.',
    howToParticipate: 'Levar documento com CPF e cartão SUS na unidade mais próxima.',
    gpsCategory: 'civic',
    contactHint: '136 (Disque Saúde)',
  },
  {
    id: 'org-sine',
    kind: 'orgao_publico',
    title: 'Intermediação de Empregos e Cursos de Qualificação',
    organOrVenue: 'SINE / Casa do Trabalhador',
    schedule: 'Seg a Sex · 08h–16h',
    costLabel: 'Gratuito para trabalhadores',
    regionScope: 'Postos municipais e estaduais',
    description:
      'Encaminhamento para entrevistas de emprego, habilitação de seguro-desemprego e inscrição em cursos técnicos gratuitos.',
    howToParticipate: 'Apresentar CPF, RG e Carteira de Trabalho Digital.',
    gpsCategory: 'civic',
    contactHint: '158 (Alô Trabalho)',
  },
  {
    id: 'org-procon',
    kind: 'orgao_publico',
    title: 'Atendimento ao Consumidor e Educação Financeira',
    organOrVenue: 'Procon Estadual / Municipal',
    schedule: 'Seg a Sex · 09h–16h',
    costLabel: 'Gratuito',
    regionScope: 'Postos centrais e prefeituras',
    description:
      'Mediação de conflitos de consumo, bloqueio de telemarketing, renegociação de dívidas e orientação sobre direitos.',
    howToParticipate: 'Agendar atendimento presencial ou registrar protocolo online com faturas.',
    gpsCategory: 'civic',
    contactHint: '151',
  },
  {
    id: 'cult-biblioteca',
    kind: 'cultural',
    title: 'Clubes de Leitura, Saraus e Contação de Histórias',
    organOrVenue: 'Bibliotecas Públicas Municipais',
    schedule: 'Ter a Sáb · 09h–18h',
    costLabel: 'Entrada franca',
    regionScope: 'Rede pública de bibliotecas',
    description:
      'Programação semanal de literatura, empréstimo gratuito de livros, oficinas de escrita e espaço de estudo acessível.',
    howToParticipate: 'Acesso livre às salas de leitura e agenda afixada na recepção.',
    gpsCategory: 'cultural',
  },
  {
    id: 'cult-centrocultural',
    kind: 'cultural',
    title: 'Exposições de Artes Visuais e Oficinas Criativas',
    organOrVenue: 'Centros Culturais, Casas de Cultura e Sesc',
    schedule: 'Ter a Dom · 10h–20h',
    costLabel: 'Gratuito ou popular',
    regionScope: 'Espaços culturais regionais',
    description:
      'Mostras de fotografia, escultura, pintura regional e oficinas práticas gratuitas para jovens, adultos e idosos.',
    howToParticipate: 'Consultar horários das oficinas abertas ou entrar diretamente nas galerias.',
    gpsCategory: 'cultural',
  },
  {
    id: 'cult-teatro',
    kind: 'cultural',
    title: 'Espetáculos Teatrais, Dança e Circo Comunitário',
    organOrVenue: 'Teatros Municipais e Lonas Culturais',
    schedule: 'Qui a Dom · 18h–21h',
    costLabel: 'Gratuito / Preço popular',
    regionScope: 'Circuitos municipais e estaduais',
    description:
      'Peças de dramaturgia brasileira, apresentações de dança contemporânea e espetáculos infantis abertos à comunidade.',
    howToParticipate: 'Retirar ingresso na bilheteria 1 hora antes ou via sistema cultural local.',
    gpsCategory: 'cultural',
  },
  {
    id: 'cult-cinema',
    kind: 'cultural',
    title: 'Cineclubes Públicos e Mostras de Cinema Brasileiro',
    organOrVenue: 'Cinematecas e Pontos de Cultura',
    schedule: 'Qua a Dom · 18h–21h30',
    costLabel: 'Entrada gratuita',
    regionScope: 'Auditórios públicos e centros culturais',
    description:
      'Exibições gratuitas de documentários, curtas regionais e longas nacionais seguidas de roda de conversa.',
    howToParticipate: 'Chegar com antecedência para retirada de senha gratuita.',
    gpsCategory: 'cultural',
  },
  {
    id: 'cult-musica',
    kind: 'cultural',
    title: 'Concertos Didáticos, Bandas Municipais e Rodas de Choro',
    organOrVenue: 'Conservatórios Públicos e Praças Culturais',
    schedule: 'Sex a Dom · 17h–20h',
    costLabel: 'Acesso livre',
    regionScope: 'Teatros, parques e praças',
    description:
      'Ensaios abertos de orquestras, recitais gratuitos de música de câmara e apresentações de música popular ao ar livre.',
    howToParticipate: 'Aberto ao público sem necessidade de inscrição prévia.',
    gpsCategory: 'cultural',
  },
  {
    id: 'cult-museu',
    kind: 'cultural',
    title: 'Visitas Mediadas ao Patrimônio Histórico e Memória Local',
    organOrVenue: 'Museus Históricos e Memoriais Públicos',
    schedule: 'Ter a Dom · 09h30–17h',
    costLabel: 'Dias gratuitos toda semana',
    regionScope: 'Museus municipais, estaduais e federais',
    description:
      'Roteiros educativos sobre história regional, arquitetura e cultura popular com foco em acessibilidade e escolas.',
    howToParticipate: 'Consultar dias de gratuidade integral ou agendar visita mediada em grupo.',
    gpsCategory: 'cultural',
  },
];

function getLocalDateIso(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function getDayOfYear(date: Date): number {
  const start = new Date(date.getFullYear(), 0, 0);
  const diff =
    date.getTime() -
    start.getTime() +
    (start.getTimezoneOffset() - date.getTimezoneOffset()) * 60_000;
  return Math.floor(diff / 86_400_000);
}

function getTipForDate(date: Date): DailyEventTip {
  const dayIndex = Math.abs(getDayOfYear(date)) % DAILY_EVENT_TIPS.length;
  return DAILY_EVENT_TIPS[dayIndex];
}

function formatPtBrFullDate(date: Date): string {
  return date.toLocaleDateString('pt-BR', {
    weekday: 'long',
    day: '2-digit',
    month: 'long',
    year: 'numeric',
  });
}

function formatShortBrDate(date: Date): string {
  return date.toLocaleDateString('pt-BR', {
    day: '2-digit',
    month: '2-digit',
  });
}

export function PublicCulturalActivitiesView({
  referenceRegion,
  userLocation,
  isLocating,
  lockScopeKey,
  onRequestLocation,
  onAskInChat,
  onOpenGpsCategory,
  onOpenGpsSearch,
  onAddContact,
  onLaunchToNetwork,
  onOpenCommunicationArea,
}: PublicCulturalActivitiesViewProps) {
  const today = useMemo(() => new Date(), []);
  const todayIso = useMemo(() => getLocalDateIso(today), [today]);
  const todayFormatted = useMemo(() => formatPtBrFullDate(today), [today]);
  const todayTip = useMemo(() => getTipForDate(today), [today]);

  const upcomingTips = useMemo(() => {
    return [1, 2, 3].map((offset) => {
      const nextDate = new Date(today);
      nextDate.setDate(today.getDate() + offset);
      return {
        offset,
        dateLabel: formatShortBrDate(nextDate),
        weekdayLabel: nextDate.toLocaleDateString('pt-BR', { weekday: 'short' }),
        tip: getTipForDate(nextDate),
      };
    });
  }, [today]);

  const savedStorageKey = `iai_civic_saved_ids_v1_${lockScopeKey}`;
  const customStorageKey = `iai_civic_custom_items_v1_${lockScopeKey}`;
  const dailyAgendaStorageKey = `iai_civic_daily_tip_ack_v1_${lockScopeKey}`;

  const [savedIds, setSavedIds] = useState<string[]>(() => {
    try {
      const raw = localStorage.getItem(savedStorageKey);
      const parsed = raw ? (JSON.parse(raw) as unknown) : [];
      return Array.isArray(parsed) ? parsed.filter((x): x is string => typeof x === 'string') : [];
    } catch {
      return [];
    }
  });

  const [customItems, setCustomItems] = useState<CivicCulturalItem[]>(() => {
    try {
      const raw = localStorage.getItem(customStorageKey);
      const parsed = raw ? (JSON.parse(raw) as unknown) : [];
      return Array.isArray(parsed) ? (parsed as CivicCulturalItem[]) : [];
    } catch {
      return [];
    }
  });

  const [dailyTipMarkedDates, setDailyTipMarkedDates] = useState<string[]>(() => {
    try {
      const raw = localStorage.getItem(dailyAgendaStorageKey);
      const parsed = raw ? (JSON.parse(raw) as unknown) : [];
      return Array.isArray(parsed) ? parsed.filter((x): x is string => typeof x === 'string') : [];
    } catch {
      return [];
    }
  });

  useEffect(() => {
    try {
      const rawSaved = localStorage.getItem(savedStorageKey);
      const parsedSaved = rawSaved ? (JSON.parse(rawSaved) as unknown) : [];
      setSavedIds(
        Array.isArray(parsedSaved)
          ? parsedSaved.filter((x): x is string => typeof x === 'string')
          : []
      );

      const rawCustom = localStorage.getItem(customStorageKey);
      const parsedCustom = rawCustom ? (JSON.parse(rawCustom) as unknown) : [];
      setCustomItems(Array.isArray(parsedCustom) ? (parsedCustom as CivicCulturalItem[]) : []);

      const rawDaily = localStorage.getItem(dailyAgendaStorageKey);
      const parsedDaily = rawDaily ? (JSON.parse(rawDaily) as unknown) : [];
      setDailyTipMarkedDates(
        Array.isArray(parsedDaily)
          ? parsedDaily.filter((x): x is string => typeof x === 'string')
          : []
      );
    } catch {
      // Ignore storage errors
    }
  }, [savedStorageKey, customStorageKey, dailyAgendaStorageKey]);

  const persistSavedIds = (next: string[]) => {
    setSavedIds(next);
    try {
      localStorage.setItem(savedStorageKey, JSON.stringify(next));
    } catch {
      // Ignore quota errors
    }
  };

  const persistCustomItems = (next: CivicCulturalItem[]) => {
    setCustomItems(next);
    try {
      localStorage.setItem(customStorageKey, JSON.stringify(next));
    } catch {
      // Ignore quota errors
    }
  };

  const toggleDailyTipToday = () => {
    const exists = dailyTipMarkedDates.includes(todayIso);
    const next = exists
      ? dailyTipMarkedDates.filter((d) => d !== todayIso)
      : [todayIso, ...dailyTipMarkedDates.slice(0, 29)];
    setDailyTipMarkedDates(next);
    try {
      localStorage.setItem(dailyAgendaStorageKey, JSON.stringify(next));
    } catch {
      // Ignore quota errors
    }
  };

  const [filterTab, setFilterTab] = useState<FilterTab>('todas');
  const [searchQuery, setSearchQuery] = useState('');
  const [regionInput, setRegionInput] = useState(referenceRegion);
  const [hubSavedFeedbackId, setHubSavedFeedbackId] = useState<string | null>(null);

  useEffect(() => {
    if (referenceRegion.trim()) {
      setRegionInput((prev) => prev || referenceRegion);
    }
  }, [referenceRegion]);

  // Live grounded regional lookup state
  const [isLoadingLiveGuide, setIsLoadingLiveGuide] = useState(false);
  const [liveGuideError, setLiveGuideError] = useState<string | null>(null);
  const [liveGuideResult, setLiveGuideResult] = useState<LiveGuideResult | null>(null);
  const liveGuideCacheRef = useRef<
    Map<string, { value: LiveGuideResult; expiresAt: number }>
  >(new Map());

  // Composer for custom local civic/cultural activity
  const [showComposer, setShowComposer] = useState(false);
  const [newTitle, setNewTitle] = useState('');
  const [newKind, setNewKind] = useState<ActivityKind>('orgao_publico');
  const [newOrgan, setNewOrgan] = useState('');
  const [newSchedule, setNewSchedule] = useState('');
  const [newCost, setNewCost] = useState('Gratuito');
  const [newRegion, setNewRegion] = useState(referenceRegion);
  const [newDescription, setNewDescription] = useState('');
  const [newHowTo, setNewHowTo] = useState('');

  const allItems = useMemo(() => [...customItems, ...BUILTIN_ACTIVITIES], [customItems]);

  const counts = useMemo(() => {
    return {
      todas: allItems.length,
      orgao_publico: allItems.filter((i) => i.kind === 'orgao_publico').length,
      cultural: allItems.filter((i) => i.kind === 'cultural').length,
      salvos: allItems.filter((i) => savedIds.includes(i.id) || i.isCustom).length,
    };
  }, [allItems, savedIds]);

  const filteredItems = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return allItems.filter((item) => {
      if (filterTab === 'orgao_publico' && item.kind !== 'orgao_publico') return false;
      if (filterTab === 'cultural' && item.kind !== 'cultural') return false;
      if (filterTab === 'salvos' && !savedIds.includes(item.id) && !item.isCustom) return false;
      if (!q) return true;
      return (
        item.title.toLowerCase().includes(q) ||
        item.organOrVenue.toLowerCase().includes(q) ||
        item.description.toLowerCase().includes(q) ||
        item.regionScope.toLowerCase().includes(q)
      );
    });
  }, [allItems, filterTab, savedIds, searchQuery]);

  const toggleSaveItem = (id: string) => {
    if (savedIds.includes(id)) {
      persistSavedIds(savedIds.filter((s) => s !== id));
    } else {
      persistSavedIds([id, ...savedIds]);
    }
  };

  const handleSaveToHub = (item: {
    id: string;
    kind: ActivityKind;
    title: string;
    organOrVenue: string;
    description: string;
    regionScope: string;
    contactHint?: string;
    officialPortal?: string;
  }) => {
    onAddContact({
      name: `${item.organOrVenue} — ${item.title}`,
      category: item.kind === 'orgao_publico' ? 'Órgãos Públicos' : 'Cultura e Eventos',
      intent: 'utilidade',
      scale: 'maior',
      phone: item.contactHint,
      websiteOrMap: item.officialPortal,
      region: regionInput.trim() || item.regionScope,
      notes: item.description,
    });
    setHubSavedFeedbackId(item.id);
    window.setTimeout(() => {
      setHubSavedFeedbackId((prev) => (prev === item.id ? null : prev));
    }, 2200);
  };

  const handleFetchLiveGuide = async () => {
    if (isLoadingLiveGuide) return;
    const focus =
      filterTab === 'orgao_publico'
        ? 'orgaos_publicos'
        : filterTab === 'cultural'
          ? 'cultural'
          : 'todas';
    const cleanRegion = regionInput.trim() || referenceRegion.trim();
    const cleanQuery = searchQuery.trim();
    const cacheKey = [
      cleanRegion.toLowerCase(),
      focus,
      todayIso,
      cleanQuery.toLowerCase(),
      userLocation ? `${userLocation.latitude.toFixed(2)},${userLocation.longitude.toFixed(2)}` : 'nogps',
    ].join('|');

    const cached = liveGuideCacheRef.current.get(cacheKey);
    if (cached && Date.now() < cached.expiresAt) {
      setLiveGuideError(null);
      setLiveGuideResult(cached.value);
      return;
    }

    setIsLoadingLiveGuide(true);
    setLiveGuideError(null);
    try {
      const response = await fetch('/api/civic-cultural-guide', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          region: cleanRegion,
          focus,
          dateIso: todayIso,
          query: cleanQuery || undefined,
          location: userLocation ?? undefined,
        }),
      });

      const data = await parseApiJsonResponse<{
        summaryText?: string;
        groundingLinks?: GroundingLink[];
        generatedAt?: string;
        dateIso?: string;
      }>(response, 'Não foi possível consultar a agenda regional agora.');

      const resultValue: LiveGuideResult = {
        summaryText: data.summaryText ?? '',
        groundingLinks: Array.isArray(data.groundingLinks) ? data.groundingLinks : [],
        generatedAt: data.generatedAt ?? new Date().toISOString(),
        dateIso: data.dateIso ?? todayIso,
      };
      liveGuideCacheRef.current.set(cacheKey, {
        value: resultValue,
        expiresAt: Date.now() + 5 * 60 * 1000,
      });
      setLiveGuideResult(resultValue);
    } catch (err) {
      setLiveGuideError(
        err instanceof Error
          ? err.message
          : 'Não foi possível consultar a agenda regional agora.'
      );
    } finally {
      setIsLoadingLiveGuide(false);
    }
  };

  const handleCreateCustomItem = (e: FormEvent) => {
    e.preventDefault();
    if (!newTitle.trim() || !newOrgan.trim()) return;

    const created: CivicCulturalItem = {
      id: `custom-${crypto.randomUUID()}`,
      kind: newKind,
      title: newTitle.trim(),
      organOrVenue: newOrgan.trim(),
      schedule: newSchedule.trim() || 'Consultar horário local',
      costLabel: newCost.trim() || 'Acesso público',
      regionScope: newRegion.trim() || regionInput.trim() || 'Local / Regional',
      description:
        newDescription.trim() ||
        'Atividade pública ou cultural cadastrada manualmente para acompanhamento.',
      howToParticipate:
        newHowTo.trim() || 'Conferir disponibilidade e documentos necessários no local.',
      gpsCategory: newKind === 'orgao_publico' ? 'civic' : 'cultural',
      isCustom: true,
    };

    persistCustomItems([created, ...customItems]);
    setNewTitle('');
    setNewOrgan('');
    setNewSchedule('');
    setNewDescription('');
    setNewHowTo('');
    setShowComposer(false);
  };

  const isTodayTipMarked = dailyTipMarkedDates.includes(todayIso);
  const effectiveRegionLabel =
    regionInput.trim() ||
    referenceRegion.trim() ||
    (userLocation
      ? `GPS (${userLocation.latitude.toFixed(3)}, ${userLocation.longitude.toFixed(3)})`
      : 'Brasil (nacional)');

  return (
    <div className="h-full overflow-y-auto bg-slate-50 px-4 py-6 sm:px-8 sm:py-8">
      <div className="mx-auto max-w-6xl space-y-6">
        {/* Cabeçalho */}
        <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-200 pb-5">
          <div className="min-w-0">
            <h1 className="text-xl sm:text-2xl font-semibold tracking-tight text-slate-900">
              Órgãos Públicos e Atividades Culturais
            </h1>
            <p className="mt-1 text-sm text-slate-600">
              Serviços de cidadania, programação cultural aberta e uma dica de evento selecionada por dia.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={() => onOpenGpsCategory('cultural')}
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-100 whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-blue-600"
            >
              <MapPin className="h-3.5 w-3.5 text-blue-700" aria-hidden="true" />
              <span>Abrir no GPS 20 km</span>
            </button>
            {onOpenCommunicationArea && (
              <button
                type="button"
                onClick={() =>
                  onOpenCommunicationArea({
                    area: filterTab === 'cultural' ? 'cultura' : 'orgaos',
                    regionLabel: effectiveRegionLabel,
                    referenceTab: 'Órgãos & Cultura',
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
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800 whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-blue-600"
            >
              {showComposer ? (
                <>
                  <X className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Fechar formulário</span>
                </>
              ) : (
                <>
                  <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Registrar evento/atividade</span>
                </>
              )}
            </button>
          </div>
        </div>

        {/* Destaque Principal: 1 Dica de Evento por Dia */}
        <section
          aria-labelledby="daily-event-tip-heading"
          className="rounded-xl border border-slate-200 bg-white p-5 sm:p-6 space-y-4"
        >
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="space-y-1.5 min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 tabular-nums">
                <span className="inline-flex items-center gap-1.5 font-semibold text-blue-700">
                  <Calendar className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Dica de evento do dia</span>
                </span>
                <span aria-hidden="true">·</span>
                <span className="capitalize">{todayFormatted}</span>
                <span aria-hidden="true">·</span>
                <span>
                  {todayTip.kind === 'orgao_publico' ? 'Órgão Público' : 'Atividade Cultural'}
                </span>
                <span aria-hidden="true">·</span>
                <span>{todayTip.suggestedTime}</span>
              </div>

              <h2
                id="daily-event-tip-heading"
                className="text-lg sm:text-xl font-semibold text-slate-900"
              >
                {todayTip.title}
              </h2>
              <p className="text-xs font-medium text-slate-600">
                {todayTip.organOrVenue} · {todayTip.accessInfo}
              </p>
            </div>

            <button
              type="button"
              onClick={toggleDailyTipToday}
              aria-pressed={isTodayTipMarked}
              className={`inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border px-3.5 py-2 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-blue-600 ${
                isTodayTipMarked
                  ? 'border-emerald-700 bg-emerald-700 text-white hover:bg-emerald-800'
                  : 'border-slate-200 bg-slate-50 text-slate-800 hover:bg-slate-100'
              }`}
            >
              {isTodayTipMarked ? (
                <>
                  <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Confirmado para hoje</span>
                </>
              ) : (
                <>
                  <Bookmark className="h-3.5 w-3.5 text-blue-700" aria-hidden="true" />
                  <span>Salvar dica de hoje</span>
                </>
              )}
            </button>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 pt-1">
            <div className="lg:col-span-7 space-y-2">
              <p className="text-sm leading-relaxed text-slate-700">{todayTip.summary}</p>
              <p className="text-xs leading-relaxed text-slate-600">
                <strong className="font-semibold text-slate-900">Orientação prática:</strong>{' '}
                {todayTip.practicalTip}
              </p>
            </div>

            <div className="lg:col-span-5 flex flex-wrap lg:flex-col gap-2 lg:items-end justify-start">
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => void handleFetchLiveGuide()}
                  disabled={isLoadingLiveGuide}
                  className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg bg-blue-700 px-3.5 py-2 text-xs font-semibold text-white hover:bg-blue-800 disabled:opacity-60 whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-blue-600"
                >
                  <RefreshCw
                    className={`h-3.5 w-3.5 ${isLoadingLiveGuide ? 'animate-spin' : ''}`}
                    aria-hidden="true"
                  />
                  <span>
                    {isLoadingLiveGuide
                      ? 'Buscando no Maps + Web...'
                      : 'Buscar hoje (Maps + Web)'}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => onOpenGpsCategory(todayTip.gpsCategory)}
                  className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-50 whitespace-nowrap shrink-0"
                >
                  <Compass className="h-3.5 w-3.5 text-blue-700" aria-hidden="true" />
                  <span>Locais no GPS</span>
                </button>

                <button
                  type="button"
                  onClick={() =>
                    onAskInChat(
                      `${todayTip.chatPrompt}${
                        regionInput.trim() ? ` Região: ${regionInput.trim()}.` : ''
                      }`
                    )
                  }
                  className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-50 whitespace-nowrap shrink-0"
                >
                  <MessageSquare className="h-3.5 w-3.5 text-slate-600" aria-hidden="true" />
                  <span>Perguntar no Chat</span>
                </button>
              </div>
            </div>
          </div>

          {/* Prévia da rotação diária (1 dica por dia) */}
          <div className="border-t border-slate-200 pt-4">
            <div className="mb-2.5 text-xs font-semibold text-slate-700">
              Agenda de dicas dos próximos dias (1 evento por dia)
            </div>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              {upcomingTips.map((entry) => (
                <div key={entry.offset} className="space-y-1">
                  <div className="text-[11px] font-medium text-slate-500 tabular-nums capitalize">
                    {entry.dateLabel} · {entry.weekdayLabel} ·{' '}
                    {entry.tip.kind === 'orgao_publico' ? 'Órgão Público' : 'Cultura'}
                  </div>
                  <div className="text-xs font-semibold text-slate-900 leading-snug">
                    {entry.tip.title}
                  </div>
                  <div className="text-[11px] text-slate-500">{entry.tip.organOrVenue}</div>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* Formulário opcional para registrar evento/atividade local */}
        {showComposer && (
          <section className="rounded-xl border border-slate-200 bg-white p-5 sm:p-6">
            <h2 className="text-sm font-semibold text-slate-900 mb-3">
              Registrar atividade de órgão público ou evento cultural
            </h2>
            <form onSubmit={handleCreateCustomItem} className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                <div>
                  <label htmlFor="cc-title" className="block text-xs font-medium text-slate-700">
                    Título do evento ou serviço
                  </label>
                  <input
                    id="cc-title"
                    type="text"
                    required
                    value={newTitle}
                    onChange={(e) => setNewTitle(e.target.value)}
                    placeholder="Ex.: Mutirão da Defensoria / Mostra de Teatro"
                    className="mt-1 w-full min-h-[40px] rounded-lg border border-slate-200 bg-slate-50 px-3 text-sm text-slate-900 focus:border-blue-600 focus:bg-white focus:outline-none"
                  />
                </div>
                <div>
                  <label htmlFor="cc-kind" className="block text-xs font-medium text-slate-700">
                    Categoria
                  </label>
                  <select
                    id="cc-kind"
                    value={newKind}
                    onChange={(e) => setNewKind(e.target.value as ActivityKind)}
                    className="mt-1 w-full min-h-[40px] rounded-lg border border-slate-200 bg-slate-50 px-3 text-sm text-slate-900 focus:border-blue-600 focus:bg-white focus:outline-none"
                  >
                    <option value="orgao_publico">Órgão Público</option>
                    <option value="cultural">Atividade Cultural</option>
                  </select>
                </div>
                <div>
                  <label htmlFor="cc-organ" className="block text-xs font-medium text-slate-700">
                    Órgão público ou espaço cultural
                  </label>
                  <input
                    id="cc-organ"
                    type="text"
                    required
                    value={newOrgan}
                    onChange={(e) => setNewOrgan(e.target.value)}
                    placeholder="Ex.: Prefeitura / Centro Cultural / Sesc"
                    className="mt-1 w-full min-h-[40px] rounded-lg border border-slate-200 bg-slate-50 px-3 text-sm text-slate-900 focus:border-blue-600 focus:bg-white focus:outline-none"
                  />
                </div>
                <div>
                  <label htmlFor="cc-schedule" className="block text-xs font-medium text-slate-700">
                    Data e horário
                  </label>
                  <input
                    id="cc-schedule"
                    type="text"
                    value={newSchedule}
                    onChange={(e) => setNewSchedule(e.target.value)}
                    placeholder="Ex.: Hoje · 14h às 18h"
                    className="mt-1 w-full min-h-[40px] rounded-lg border border-slate-200 bg-slate-50 px-3 text-sm text-slate-900 focus:border-blue-600 focus:bg-white focus:outline-none"
                  />
                </div>
                <div>
                  <label htmlFor="cc-cost" className="block text-xs font-medium text-slate-700">
                    Acesso / Custo
                  </label>
                  <input
                    id="cc-cost"
                    type="text"
                    value={newCost}
                    onChange={(e) => setNewCost(e.target.value)}
                    placeholder="Gratuito"
                    className="mt-1 w-full min-h-[40px] rounded-lg border border-slate-200 bg-slate-50 px-3 text-sm text-slate-900 focus:border-blue-600 focus:bg-white focus:outline-none"
                  />
                </div>
                <div>
                  <label htmlFor="cc-region" className="block text-xs font-medium text-slate-700">
                    Cidade / Bairro
                  </label>
                  <input
                    id="cc-region"
                    type="text"
                    value={newRegion}
                    onChange={(e) => setNewRegion(e.target.value)}
                    placeholder="Ex.: Centro, São Paulo - SP"
                    className="mt-1 w-full min-h-[40px] rounded-lg border border-slate-200 bg-slate-50 px-3 text-sm text-slate-900 focus:border-blue-600 focus:bg-white focus:outline-none"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label htmlFor="cc-desc" className="block text-xs font-medium text-slate-700">
                    Descrição da atividade
                  </label>
                  <textarea
                    id="cc-desc"
                    rows={2}
                    value={newDescription}
                    onChange={(e) => setNewDescription(e.target.value)}
                    placeholder="O que oferece, público-alvo e serviços ou atrações disponíveis..."
                    className="mt-1 w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:bg-white focus:outline-none"
                  />
                </div>
                <div>
                  <label htmlFor="cc-howto" className="block text-xs font-medium text-slate-700">
                    Documentos ou como participar
                  </label>
                  <textarea
                    id="cc-howto"
                    rows={2}
                    value={newHowTo}
                    onChange={(e) => setNewHowTo(e.target.value)}
                    placeholder="Ex.: Levar CPF e documento com foto; entrada por ordem de chegada."
                    className="mt-1 w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:bg-white focus:outline-none"
                  />
                </div>
              </div>

              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowComposer(false)}
                  className="min-h-[40px] rounded-lg border border-slate-200 bg-white px-4 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="min-h-[40px] rounded-lg bg-slate-900 px-5 text-xs font-semibold text-white hover:bg-slate-800"
                >
                  Salvar atividade
                </button>
              </div>
            </form>
          </section>
        )}

        {/* Consulta Regional ao Vivo (Google Search Grounding) */}
        <section className="rounded-xl border border-slate-200 bg-white p-5 space-y-4">
          <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-3">
            <div className="space-y-1 flex-1">
              <h2 className="text-sm font-semibold text-slate-900">
                Consulta Regional de Hoje — Órgãos Públicos e Eventos Culturais
              </h2>
              <p className="text-xs text-slate-500">
                Região ativa: <span className="font-medium text-slate-800">{effectiveRegionLabel}</span>
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <input
                type="text"
                value={regionInput}
                onChange={(e) => setRegionInput(e.target.value)}
                placeholder="Digite cidade/estado (ex.: Curitiba, PR)"
                aria-label="Cidade ou região para buscar eventos"
                className="min-h-[40px] w-full sm:w-64 rounded-lg border border-slate-200 bg-slate-50 px-3 text-xs text-slate-900 focus:border-blue-600 focus:bg-white focus:outline-none"
              />
              <button
                type="button"
                onClick={onRequestLocation}
                disabled={isLocating}
                className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0"
              >
                <Compass className="h-3.5 w-3.5 text-blue-700" aria-hidden="true" />
                <span>{isLocating ? 'Localizando...' : 'Usar meu GPS'}</span>
              </button>
              <button
                type="button"
                onClick={() => void handleFetchLiveGuide()}
                disabled={isLoadingLiveGuide}
                className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg bg-slate-900 px-4 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-60 whitespace-nowrap shrink-0"
              >
                <RefreshCw
                  className={`h-3.5 w-3.5 ${isLoadingLiveGuide ? 'animate-spin' : ''}`}
                  aria-hidden="true"
                />
                <span>{isLoadingLiveGuide ? 'Consultando...' : 'Atualizar agenda de hoje'}</span>
              </button>
            </div>
          </div>

          {liveGuideError && (
            <div
              role="alert"
              className="flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs text-amber-950"
            >
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-700" aria-hidden="true" />
              <span>{liveGuideError}</span>
            </div>
          )}

          {isLoadingLiveGuide && !liveGuideResult && (
            <div className="space-y-2 py-2" aria-busy="true">
              <div className="h-4 w-2/3 animate-pulse rounded bg-slate-200" />
              <div className="h-3 w-full animate-pulse rounded bg-slate-100" />
              <div className="h-3 w-5/6 animate-pulse rounded bg-slate-100" />
            </div>
          )}

          {liveGuideResult && (
            <div className="border-t border-slate-200 pt-4 space-y-3">
              <div className="text-xs text-slate-500 tabular-nums">
                Agenda consultada em {liveGuideResult.dateIso} · Fontes verificadas via Google Maps e Pesquisa Web
              </div>
              <div className="whitespace-pre-wrap text-sm leading-relaxed text-slate-800">
                {liveGuideResult.summaryText}
              </div>
              {liveGuideResult.groundingLinks.length > 0 && (
                <div className="border-t border-slate-100 pt-3">
                  <div className="mb-2 text-xs font-semibold text-slate-700">
                    Locais no Google Maps e portais encontrados
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    {liveGuideResult.groundingLinks.map((link) => (
                      <div
                        key={link.uri}
                        className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs"
                      >
                        <a
                          href={link.uri}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1.5 font-medium text-blue-700 hover:underline min-w-0"
                        >
                          {link.source === 'maps' ? (
                            <MapPin className="h-3.5 w-3.5 shrink-0 text-red-600" aria-hidden="true" />
                          ) : (
                            <ExternalLink className="h-3 w-3 shrink-0" aria-hidden="true" />
                          )}
                          <span className="truncate">{link.title}</span>
                          <ExternalLink className="h-3 w-3 shrink-0" aria-hidden="true" />
                        </a>
                        {link.snippets && link.snippets.length > 0 && (
                          <p className="mt-1 text-[11px] text-slate-600 leading-snug line-clamp-2">
                            {link.snippets[0]}
                          </p>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}
        </section>

        {/* Barra de Filtros e Busca no Catálogo */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div
            className="inline-flex flex-wrap items-center gap-1 rounded-lg bg-slate-200/70 p-1"
            role="tablist"
            aria-label="Filtrar atividades de órgãos públicos e culturais"
          >
            {(
              [
                { id: 'todas', label: `Todas (${counts.todas})` },
                { id: 'orgao_publico', label: `Órgãos Públicos (${counts.orgao_publico})` },
                { id: 'cultural', label: `Atividades Culturais (${counts.cultural})` },
                { id: 'salvos', label: `Salvos (${counts.salvos})` },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={filterTab === tab.id}
                onClick={() => setFilterTab(tab.id)}
                className={`min-h-[36px] rounded-md px-3 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 tabular-nums ${
                  filterTab === tab.id
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <div className="flex w-full sm:w-auto items-center gap-2">
            <div className="relative w-full sm:w-72">
              <Search
                className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400"
                aria-hidden="true"
              />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Filtrar serviço, museu, órgão..."
                aria-label="Filtrar atividades e eventos"
                className="w-full min-h-[40px] rounded-lg border border-slate-200 bg-white pl-9 pr-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none"
              />
            </div>
            {onOpenGpsSearch && searchQuery.trim() && (
              <button
                type="button"
                onClick={() =>
                  onOpenGpsSearch(
                    searchQuery.trim(),
                    filterTab === 'orgao_publico' ? 'civic' : 'cultural'
                  )
                }
                className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-blue-200 bg-blue-50 px-3 text-xs font-semibold text-blue-800 hover:bg-blue-100 whitespace-nowrap shrink-0"
              >
                <MapPin className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Maps</span>
              </button>
            )}
          </div>
        </div>

        {/* Grade de Atividades de Órgãos Públicos e Culturais */}
        {filteredItems.length === 0 ? (
          <div className="rounded-xl border border-slate-200 bg-white px-6 py-12 text-center space-y-3">
            <p className="text-sm font-medium text-slate-700">
              Nenhuma atividade encontrada com os filtros atuais.
            </p>
            <button
              type="button"
              onClick={() => {
                setFilterTab('todas');
                setSearchQuery('');
              }}
              className="inline-flex min-h-[40px] items-center rounded-lg border border-slate-200 bg-slate-50 px-4 text-xs font-semibold text-slate-800 hover:bg-slate-100"
            >
              Mostrar todas as atividades
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {filteredItems.map((item) => {
              const isSaved = savedIds.includes(item.id);
              const isCivic = item.kind === 'orgao_publico';
              const Icon = isCivic ? Landmark : Palette;

              return (
                <article
                  key={item.id}
                  className="flex flex-col justify-between rounded-xl border border-slate-200 bg-white p-5 space-y-4"
                >
                  <div className="space-y-2">
                    <div className="flex items-center justify-between gap-2 text-xs text-slate-500 tabular-nums">
                      <div className="flex items-center gap-1.5 min-w-0">
                        <Icon
                          className={`h-3.5 w-3.5 shrink-0 ${
                            isCivic ? 'text-blue-700' : 'text-emerald-700'
                          }`}
                          aria-hidden="true"
                        />
                        <span className="font-semibold text-slate-700">
                          {isCivic ? 'Órgão Público' : 'Atividade Cultural'}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span className="truncate">{item.costLabel}</span>
                      </div>

                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() => toggleSaveItem(item.id)}
                          aria-label={isSaved ? 'Remover dos salvos' : 'Salvar atividade'}
                          className={`flex h-8 w-8 items-center justify-center rounded-md transition-colors ${
                            isSaved
                              ? 'text-blue-700 bg-blue-50'
                              : 'text-slate-400 hover:bg-slate-100 hover:text-slate-700'
                          }`}
                        >
                          {isSaved ? (
                            <BookmarkCheck className="h-4 w-4" aria-hidden="true" />
                          ) : (
                            <Bookmark className="h-4 w-4" aria-hidden="true" />
                          )}
                        </button>
                        {item.isCustom && (
                          <button
                            type="button"
                            onClick={() =>
                              persistCustomItems(customItems.filter((c) => c.id !== item.id))
                            }
                            aria-label={`Remover ${item.title}`}
                            className="flex h-8 w-8 items-center justify-center rounded-md text-slate-400 hover:bg-slate-100 hover:text-red-600"
                          >
                            <Trash2 className="h-4 w-4" aria-hidden="true" />
                          </button>
                        )}
                      </div>
                    </div>

                    <h3 className="text-base font-semibold text-slate-900 leading-snug">
                      {item.title}
                    </h3>

                    <div className="text-xs text-slate-600 tabular-nums">
                      {item.organOrVenue} · {item.schedule}
                    </div>

                    <p className="text-xs leading-relaxed text-slate-600">{item.description}</p>

                    <p className="text-xs leading-relaxed text-slate-500">
                      <strong className="font-medium text-slate-700">Como participar:</strong>{' '}
                      {item.howToParticipate}
                      {item.contactHint ? ` · Canal: ${item.contactHint}` : ''}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 border-t border-slate-100 pt-3">
                    <button
                      type="button"
                      onClick={() =>
                        onOpenGpsSearch
                          ? onOpenGpsSearch(item.organOrVenue, item.gpsCategory)
                          : onOpenGpsCategory(item.gpsCategory)
                      }
                      className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-3 text-xs font-medium text-slate-800 hover:bg-slate-100 whitespace-nowrap"
                    >
                      <MapPin className="h-3.5 w-3.5 text-blue-700" aria-hidden="true" />
                      <span>Ver no Google Maps</span>
                    </button>

                    <button
                      type="button"
                      onClick={() =>
                        onAskInChat(
                          `Informe horários, locais e documentação atualizada para "${item.title}" (${item.organOrVenue})${
                            regionInput.trim() ? ` na região de ${regionInput.trim()}` : ''
                          }.`
                        )
                      }
                      className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 text-xs font-medium text-slate-800 hover:bg-slate-50 whitespace-nowrap"
                    >
                      <MessageSquare className="h-3.5 w-3.5 text-slate-600" aria-hidden="true" />
                      <span>Consultar no Chat</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => handleSaveToHub(item)}
                      className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
                    >
                      <span>
                        {hubSavedFeedbackId === item.id ? 'Salvo no Hub' : 'Salvar no Hub'}
                      </span>
                    </button>

                    {onOpenCommunicationArea && (
                      <button
                        type="button"
                        onClick={() =>
                          onOpenCommunicationArea({
                            area: isCivic ? 'orgaos' : 'cultura',
                            subject: `${item.title} (${item.organOrVenue})`,
                            message: `${item.description} (${item.schedule})`,
                            regionLabel: regionInput.trim() || item.regionScope,
                            whatsappPhone: extractWhatsappFromText(item.contactHint) || undefined,
                            referenceTab: isCivic ? 'Órgãos Públicos' : 'Cultura',
                          })
                        }
                        className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-emerald-200 bg-emerald-50 px-3 text-xs font-semibold text-emerald-800 hover:bg-emerald-100 whitespace-nowrap"
                      >
                        <MessageCircle className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>{isCivic ? 'Falar com Órgão' : 'Falar sobre Cultura'}</span>
                      </button>
                    )}

                    {(() => {
                      const extracted = extractWhatsappFromText(item.contactHint);
                      const waUrl = buildWhatsappUrl(
                        extracted,
                        `Olá! Gostaria de informações sobre "${item.title}" (${item.organOrVenue}).`
                      );
                      return waUrl ? (
                        <a
                          href={waUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg bg-emerald-700 px-3 text-xs font-semibold text-white hover:bg-emerald-800 whitespace-nowrap"
                        >
                          <MessageCircle className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>WhatsApp</span>
                        </a>
                      ) : null;
                    })()}

                    <button
                      type="button"
                      onClick={() =>
                        onLaunchToNetwork({
                          postKind: 'utilidade',
                          category: isCivic ? 'Órgãos Públicos' : 'Cultura e Eventos',
                          title: item.title,
                          description: `${item.organOrVenue} (${item.schedule}). ${item.description}`,
                          regionLabel: regionInput.trim() || item.regionScope,
                          contactChannel: item.contactHint,
                          openComposer: true,
                        })
                      }
                      className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 text-xs font-medium text-blue-700 hover:bg-blue-50/40 whitespace-nowrap"
                    >
                      <Radio className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Divulgar na Rede</span>
                    </button>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
