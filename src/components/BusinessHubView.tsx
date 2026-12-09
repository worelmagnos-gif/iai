import {
  ArrowRight,
  Building2,
  CarTaxiFront,
  Database,
  ExternalLink,
  MapPin,
  MessageCircle,
  MessageSquare,
  Phone,
  Plus,
  Radio,
  Search,
  Siren,
  Trash2,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import type {
  CommunicationComposerPrefill,
  ContactHubEntry,
  EntityIntent,
  SearchScale,
  SectorNetwork,
  SectorRecord,
  UrgencyModalPrefill,
  UserCoordinates,
  UserProfile,
} from '../types';
import { buildWhatsappUrl } from '../utils/whatsapp';
import type { NetworkComposerPrefill } from './NetworkFeedView';
import { SectorNetworkPanel } from './SectorNetworkPanel';

interface BusinessHubViewProps {
  authUid: string | null;
  userProfile: UserProfile | null;
  personaUserName: string;
  userLocation: UserCoordinates | null;
  contacts: ContactHubEntry[];
  sectorNetworks: SectorNetwork[];
  sectorRecords: SectorRecord[];
  referenceRegion: string;
  onAddContact: (entry: Omit<ContactHubEntry, 'id' | 'createdAt'>) => void;
  onDeleteContact: (id: string) => void;
  onLaunchBusinessChatbot: (prompt: string, preferWebSearch?: boolean) => void;
  onOpenGpsSearch?: (query: string) => void;
  onLaunchToNetwork?: (prefill: NetworkComposerPrefill) => void;
  onOpenGpsTaxis?: () => void;
  onOpenAuthModal: (mode: 'login' | 'register') => void;
  onOpenSectorOnMap: (options: {
    networkId?: string;
    ramo?: string;
    setor?: string;
    focusRecord?: SectorRecord;
  }) => void;
  onOpenUrgencyModal: (prefill?: UrgencyModalPrefill) => void;
  onOpenCommunicationArea?: (prefill?: CommunicationComposerPrefill) => void;
}

const BUSINESS_CATEGORIES = [
  'Táxis e Transporte',
  'Empresarial B2B',
  'Serviços Gerais',
  'Abastecimento',
  'Hotéis e Descanso',
  'Hospitais',
  'Farmácias',
  'Escolas',
  'Socorro',
];

export function BusinessHubView({
  authUid,
  userProfile,
  personaUserName,
  userLocation,
  contacts,
  sectorNetworks,
  sectorRecords,
  referenceRegion,
  onAddContact,
  onDeleteContact,
  onLaunchBusinessChatbot,
  onOpenGpsSearch,
  onLaunchToNetwork,
  onOpenGpsTaxis,
  onOpenAuthModal,
  onOpenSectorOnMap,
  onOpenUrgencyModal,
  onOpenCommunicationArea,
}: BusinessHubViewProps) {
  const [businessSection, setBusinessSection] = useState<'sector_network' | 'directory'>(
    'sector_network'
  );
  const [matchQuery, setMatchQuery] = useState('');
  const [matchRole, setMatchRole] = useState<'buscar_fornecedor' | 'oferecer_servico'>(
    'buscar_fornecedor'
  );
  const [intentFilter, setIntentFilter] = useState<'todos' | EntityIntent>('todos');
  const [searchFilter, setSearchFilter] = useState('');

  const [showRegister, setShowRegister] = useState(false);
  const [name, setName] = useState('');
  const [category, setCategory] = useState('Empresarial B2B');
  const [intent, setIntent] = useState<EntityIntent>('oferta');
  const [scale, setScale] = useState<SearchScale>('maior');
  const [phone, setPhone] = useState('');
  const [websiteOrMap, setWebsiteOrMap] = useState('');
  const [region, setRegion] = useState(referenceRegion);
  const [notes, setNotes] = useState('');

  const filteredContacts = useMemo(() => {
    const q = searchFilter.trim().toLowerCase();
    return contacts.filter((c) => {
      if (intentFilter !== 'todos' && c.intent !== intentFilter) return false;
      if (!q) return true;
      return (
        c.name.toLowerCase().includes(q) ||
        c.category.toLowerCase().includes(q) ||
        (c.notes ?? '').toLowerCase().includes(q) ||
        (c.region ?? '').toLowerCase().includes(q)
      );
    });
  }, [contacts, intentFilter, searchFilter]);

  const handleChatbotMatchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const q = matchQuery.trim();
    if (!q) return;
    const regionPart = referenceRegion.trim() ? ` na região de ${referenceRegion.trim()}` : '';
    const prompt =
      matchRole === 'buscar_fornecedor'
        ? `Sou empresário/cliente procurando exatamente: "${q}"${regionPart}. Verifique primeiro as entidades compatíveis no Hub de Contatos e busque empresas ou fornecedores reais com telefone, endereço e link de contato.`
        : `Quero conectar minha oferta de "${q}"${regionPart} com entidades ou pessoas que precisem desse produto ou serviço. Liste demandas cadastradas no Hub e potenciais entidades/clientes com canais de contato.`;
    onLaunchBusinessChatbot(prompt, matchRole === 'oferecer_servico');
  };

  const handleRegisterSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    onAddContact({
      name: name.trim(),
      category,
      intent,
      scale,
      phone: phone.trim() || undefined,
      websiteOrMap: websiteOrMap.trim() || undefined,
      region: region.trim() || undefined,
      notes: notes.trim() || undefined,
    });
    setName('');
    setPhone('');
    setWebsiteOrMap('');
    setNotes('');
    setShowRegister(false);
  };

  return (
    <div className="h-full overflow-y-auto bg-slate-50 px-4 py-6 sm:px-8 sm:py-8">
      <div className="mx-auto max-w-5xl space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-200 pb-5">
          <div>
            <h1 className="text-xl sm:text-2xl font-semibold tracking-tight text-slate-900">
              Empresas, Produtos e Conexão de Contatos
            </h1>
            <p className="mt-1 text-sm text-slate-500">
              Auxílio para empresários e pessoas encontrarem produtos, serviços específicos e contato direto com entidades.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {onOpenGpsTaxis && (
              <button
                type="button"
                onClick={onOpenGpsTaxis}
                className="inline-flex min-h-[40px] items-center gap-2 rounded-lg border border-amber-200 bg-amber-50 px-3.5 py-2 text-xs font-semibold text-amber-950 hover:bg-amber-100 whitespace-nowrap shrink-0"
              >
                <CarTaxiFront className="h-4 w-4 text-amber-700" aria-hidden="true" />
                <span>Táxis na Área (GPS)</span>
              </button>
            )}
            {onLaunchToNetwork && (
              <button
                type="button"
                onClick={() =>
                  onLaunchToNetwork({
                    senderType: 'grupo_empresarial',
                    postKind: 'oferta',
                    category: 'Empresarial B2B',
                    regionLabel: referenceRegion,
                    openComposer: true,
                  })
                }
                className="inline-flex min-h-[40px] items-center gap-2 rounded-lg border border-blue-200 bg-blue-50 px-3.5 py-2 text-xs font-semibold text-blue-800 hover:bg-blue-100 whitespace-nowrap shrink-0"
              >
                <Radio className="h-4 w-4" aria-hidden="true" />
                <span>Lançar na Rede</span>
              </button>
            )}
            <button
              type="button"
              onClick={() =>
                onOpenUrgencyModal({
                  sourceContext: 'empresas',
                  regionLabel: referenceRegion || undefined,
                })
              }
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-red-200 bg-red-50 px-3.5 py-2 text-xs font-semibold text-red-700 hover:bg-red-100 whitespace-nowrap shrink-0"
            >
              <Siren className="h-4 w-4" aria-hidden="true" />
              <span>+ Urgência</span>
            </button>
            {onOpenCommunicationArea && (
              <button
                type="button"
                onClick={() =>
                  onOpenCommunicationArea({
                    area: 'empresa',
                    regionLabel: referenceRegion || undefined,
                    referenceTab: 'Empresas',
                  })
                }
                className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-emerald-200 bg-emerald-50 px-3.5 py-2 text-xs font-semibold text-emerald-900 hover:bg-emerald-100 whitespace-nowrap shrink-0"
              >
                <MessageCircle className="h-4 w-4 text-emerald-700" aria-hidden="true" />
                <span>Comunicar & WhatsApp</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                setBusinessSection('directory');
                setShowRegister((prev) => !prev);
              }}
              className="inline-flex min-h-[40px] items-center gap-2 rounded-lg bg-blue-700 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-800 whitespace-nowrap shrink-0"
            >
              <Plus className="h-4 w-4" aria-hidden="true" />
              <span>{showRegister ? 'Cancelar Cadastro' : 'Cadastrar Entidade ou Demanda'}</span>
            </button>
          </div>
        </div>

        {/* Alternador entre Rede Setorial & Database e Diretório & Chatbot */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="inline-flex rounded-lg bg-slate-200/70 p-1">
            <button
              type="button"
              onClick={() => setBusinessSection('sector_network')}
              className={`inline-flex min-h-[36px] items-center gap-1.5 rounded-md px-3.5 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                businessSection === 'sector_network'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Database className="h-3.5 w-3.5 text-blue-700" aria-hidden="true" />
              <span>Rede Setorial no Mapa & Database ({sectorNetworks.length})</span>
            </button>
            <button
              type="button"
              onClick={() => setBusinessSection('directory')}
              className={`inline-flex min-h-[36px] items-center gap-1.5 rounded-md px-3.5 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                businessSection === 'directory'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Building2 className="h-3.5 w-3.5 text-slate-600" aria-hidden="true" />
              <span>Diretório & Chatbot ({contacts.length})</span>
            </button>
          </div>
        </div>

        {businessSection === 'sector_network' && (
          <SectorNetworkPanel
            authUid={authUid}
            userProfile={userProfile}
            personaUserName={personaUserName}
            referenceRegion={referenceRegion}
            userLocation={userLocation}
            contacts={contacts}
            networks={sectorNetworks}
            records={sectorRecords}
            onOpenAuthModal={onOpenAuthModal}
            onAddContact={onAddContact}
            onOpenSectorOnMap={onOpenSectorOnMap}
            onOpenUrgencyModal={onOpenUrgencyModal}
            onLaunchBusinessChatbot={onLaunchBusinessChatbot}
            onOpenCommunicationArea={onOpenCommunicationArea}
          />
        )}

        {businessSection === 'directory' && (
          <>
        <section className="rounded-xl border border-slate-200 bg-white p-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-sm font-semibold text-slate-900">
                Chatbot de Conexão Empresarial e Comercial
              </h2>
              <p className="mt-0.5 text-xs text-slate-500">
                Descreva o produto ou serviço desejado para a IAI Magnos localizar entidades e levar ao contato direto.
              </p>
            </div>
            <div className="flex items-center gap-1 rounded-lg bg-slate-100 p-1">
              <button
                type="button"
                onClick={() => setMatchRole('buscar_fornecedor')}
                className={`min-h-[34px] rounded-md px-3 py-1 text-xs font-medium transition-colors whitespace-nowrap ${
                  matchRole === 'buscar_fornecedor'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Preciso de produto/serviço
              </button>
              <button
                type="button"
                onClick={() => setMatchRole('oferecer_servico')}
                className={`min-h-[34px] rounded-md px-3 py-1 text-xs font-medium transition-colors whitespace-nowrap ${
                  matchRole === 'oferecer_servico'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Ofereço produto/serviço
              </button>
            </div>
          </div>

          <form onSubmit={handleChatbotMatchSubmit} className="mt-4 flex flex-col sm:flex-row gap-2.5">
            <input
              type="text"
              value={matchQuery}
              onChange={(e) => setMatchQuery(e.target.value)}
              placeholder={
                matchRole === 'buscar_fornecedor'
                  ? 'Ex: Distribuidor de embalagens térmicas, contabilidade industrial, peças automotivas...'
                  : 'Ex: Prestação de manutenção elétrica predial, fornecimento de marmitas corporativas...'
              }
              className="flex-1 min-h-[42px] rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:bg-white focus:outline-none"
            />
            {onOpenGpsSearch && (
              <button
                type="button"
                disabled={!matchQuery.trim()}
                onClick={() => onOpenGpsSearch(matchQuery.trim())}
                className="inline-flex min-h-[42px] items-center justify-center gap-1.5 rounded-lg border border-blue-200 bg-blue-50 px-4 py-2 text-xs font-semibold text-blue-800 hover:bg-blue-100 disabled:opacity-50 whitespace-nowrap shrink-0"
              >
                <MapPin className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Pesquisar no Google Maps</span>
              </button>
            )}
            <button
              type="submit"
              disabled={!matchQuery.trim()}
              className="inline-flex min-h-[42px] items-center justify-center gap-2 rounded-lg bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800 disabled:bg-slate-300 whitespace-nowrap shrink-0"
            >
              <span>Consultar no Chatbot</span>
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </form>
        </section>

        {showRegister && (
          <form
            onSubmit={handleRegisterSubmit}
            className="rounded-xl border border-slate-200 bg-white p-5 space-y-4"
          >
            <h2 className="text-sm font-semibold text-slate-900">
              Novo Registro no Diretório (alimenta o Chatbot e o Hub da direita)
            </h2>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Nome da Empresa, Entidade ou Pessoa *
                </label>
                <input
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Ex: Logística Centro-Oeste Ltda"
                  className="w-full min-h-[40px] rounded-lg border border-slate-200 bg-slate-50 px-3 text-sm focus:border-blue-600 focus:bg-white focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Telefone / WhatsApp de Contato
                </label>
                <input
                  type="text"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="Ex: (62) 99999-0000"
                  className="w-full min-h-[40px] rounded-lg border border-slate-200 bg-slate-50 px-3 text-sm focus:border-blue-600 focus:bg-white focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Finalidade
                </label>
                <select
                  value={intent}
                  onChange={(e) => setIntent(e.target.value as EntityIntent)}
                  className="w-full min-h-[40px] rounded-lg border border-slate-200 bg-slate-50 px-3 text-sm focus:border-blue-600 focus:bg-white focus:outline-none"
                >
                  <option value="oferta">Oferece Produto ou Serviço</option>
                  <option value="demanda">Precisa de Produto ou Serviço</option>
                  <option value="utilidade">Utilidade Pública / Socorro</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Escala no Hub de Contatos
                </label>
                <select
                  value={scale}
                  onChange={(e) => setScale(e.target.value as SearchScale)}
                  className="w-full min-h-[40px] rounded-lg border border-slate-200 bg-slate-50 px-3 text-sm focus:border-blue-600 focus:bg-white focus:outline-none"
                >
                  <option value="maior">Maior busca (Regional / Empresarial)</option>
                  <option value="menor">Menor busca (Local / Atendimento direto)</option>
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
                  {BUSINESS_CATEGORIES.map((cat) => (
                    <option key={cat} value={cat}>
                      {cat}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Cidade / Região
                </label>
                <input
                  type="text"
                  value={region}
                  onChange={(e) => setRegion(e.target.value)}
                  placeholder="Ex: Goiânia, GO"
                  className="w-full min-h-[40px] rounded-lg border border-slate-200 bg-slate-50 px-3 text-sm focus:border-blue-600 focus:bg-white focus:outline-none"
                />
              </div>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Site, WhatsApp Web ou Link do Maps
              </label>
              <input
                type="url"
                value={websiteOrMap}
                onChange={(e) => setWebsiteOrMap(e.target.value)}
                placeholder="https://..."
                className="w-full min-h-[40px] rounded-lg border border-slate-200 bg-slate-50 px-3 text-sm focus:border-blue-600 focus:bg-white focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Descrição dos Produtos, Serviços ou Necessidade
              </label>
              <textarea
                rows={2}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Detalhe o que oferece ou procura para o chatbot conectar com precisão."
                className="w-full rounded-lg border border-slate-200 bg-slate-50 p-3 text-sm focus:border-blue-600 focus:bg-white focus:outline-none"
              />
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="submit"
                className="min-h-[40px] rounded-lg bg-blue-700 px-5 py-2 text-xs font-semibold text-white hover:bg-blue-800"
              >
                Salvar Entidade
              </button>
            </div>
          </form>
        )}

        <section className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-1 rounded-lg bg-slate-200/70 p-1">
              {(
                [
                  { id: 'todos', label: 'Todos' },
                  { id: 'oferta', label: 'Oferecem' },
                  { id: 'demanda', label: 'Procuram' },
                  { id: 'utilidade', label: 'Utilidade Pública' },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setIntentFilter(tab.id)}
                  className={`min-h-[34px] rounded-md px-3 py-1 text-xs font-medium transition-colors whitespace-nowrap ${
                    intentFilter === tab.id
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            <div className="relative w-full sm:w-64">
              <Search
                className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-slate-400"
                aria-hidden="true"
              />
              <input
                type="text"
                value={searchFilter}
                onChange={(e) => setSearchFilter(e.target.value)}
                placeholder="Filtrar entidades..."
                className="w-full min-h-[38px] rounded-lg border border-slate-200 bg-white pl-9 pr-3 text-xs text-slate-900 focus:border-blue-600 focus:outline-none"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
            {filteredContacts.map((entry) => (
              <article
                key={entry.id}
                className="flex flex-col justify-between rounded-xl border border-slate-200 bg-white p-4"
              >
                <div>
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-center gap-2 min-w-0">
                      <Building2 className="h-4 w-4 shrink-0 text-slate-400" aria-hidden="true" />
                      <h3 className="text-sm font-semibold text-slate-900 truncate">
                        {entry.name}
                      </h3>
                    </div>
                    {!entry.isSystem && (
                      <button
                        type="button"
                        onClick={() => onDeleteContact(entry.id)}
                        aria-label={`Excluir ${entry.name}`}
                        className="flex h-7 w-7 shrink-0 items-center justify-center rounded text-slate-400 hover:bg-slate-100 hover:text-red-600"
                      >
                        <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                    )}
                  </div>

                  <div className="mt-1.5 flex flex-wrap items-center gap-1.5 text-xs text-slate-500">
                    <span>{entry.category}</span>
                    <span aria-hidden="true">·</span>
                    <span>
                      {entry.intent === 'oferta'
                        ? 'Oferece serviço/produto'
                        : entry.intent === 'demanda'
                        ? 'Procura serviço/produto'
                        : 'Utilidade pública'}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span>{entry.scale === 'maior' ? 'Maior busca' : 'Menor busca'}</span>
                  </div>

                  {entry.region && (
                    <div className="mt-1 text-xs text-slate-500">{entry.region}</div>
                  )}
                  {entry.notes && (
                    <p className="mt-2 text-xs text-slate-600 leading-relaxed">{entry.notes}</p>
                  )}
                </div>

                <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-slate-100 pt-3">
                  {entry.phone && (
                    <>
                      <a
                        href={`tel:${entry.phone.replace(/[^\d+]/g, '')}`}
                        className="inline-flex min-h-[34px] items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-medium text-slate-800 hover:bg-slate-100 tabular-nums"
                      >
                        <Phone className="h-3.5 w-3.5 text-blue-700" aria-hidden="true" />
                        <span>{entry.phone}</span>
                      </a>
                      {(() => {
                        const waUrl = buildWhatsappUrl(
                          entry.phone,
                          `Olá ${entry.name}! Encontrei seu contato na área Empresas do IAI Magnos.`
                        );
                        return waUrl ? (
                          <a
                            href={waUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex min-h-[34px] items-center gap-1 rounded-lg border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-xs font-semibold text-emerald-800 hover:bg-emerald-100"
                          >
                            <MessageCircle className="h-3.5 w-3.5" aria-hidden="true" />
                            <span>WhatsApp</span>
                          </a>
                        ) : null;
                      })()}
                    </>
                  )}
                  {onOpenCommunicationArea && (
                    <button
                      type="button"
                      onClick={() =>
                        onOpenCommunicationArea({
                          area: 'empresa',
                          subject: entry.name,
                          message: entry.notes
                            ? `Contato sobre "${entry.name}" (${entry.category}): ${entry.notes}`
                            : `Gostaria de conversar com "${entry.name}" (${entry.category}).`,
                          regionLabel: entry.region || referenceRegion || undefined,
                          whatsappPhone: entry.phone,
                          referenceTab: 'Empresas',
                        })
                      }
                      className="inline-flex min-h-[34px] items-center gap-1 rounded-lg border border-emerald-200 bg-white px-2.5 py-1 text-xs font-semibold text-emerald-800 hover:bg-emerald-50"
                    >
                      <MessageCircle className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Comunicar</span>
                    </button>
                  )}
                  {entry.websiteOrMap && (
                    <a
                      href={entry.websiteOrMap}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex min-h-[34px] items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-blue-700 hover:bg-blue-50"
                    >
                      <span>Abrir contato</span>
                      <ExternalLink className="h-3 w-3" aria-hidden="true" />
                    </a>
                  )}
                  {onLaunchToNetwork && (
                    <button
                      type="button"
                      onClick={() =>
                        onLaunchToNetwork({
                          senderType: 'grupo_empresarial',
                          groupName: entry.name,
                          postKind:
                            entry.intent === 'demanda'
                              ? 'demanda'
                              : entry.intent === 'utilidade'
                              ? 'utilidade'
                              : 'oferta',
                          category: entry.category,
                          title: entry.name,
                          description:
                            entry.notes ||
                            `${entry.name} (${entry.category}) disponível na rede regional.`,
                          contactChannel: entry.phone,
                          externalLink: entry.websiteOrMap?.startsWith('https://')
                            ? entry.websiteOrMap
                            : undefined,
                          regionLabel: entry.region || referenceRegion,
                          openComposer: true,
                        })
                      }
                      className="inline-flex min-h-[34px] items-center gap-1 rounded-lg border border-blue-200 bg-blue-50/70 px-2.5 py-1 text-xs font-medium text-blue-800 hover:bg-blue-100"
                    >
                      <Radio className="h-3 w-3" aria-hidden="true" />
                      <span>Lançar na Rede</span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() =>
                      onOpenUrgencyModal({
                        kind: entry.intent === 'oferta' ? 'produto' : 'servico',
                        title: `${entry.name}`,
                        priority: 'hoje',
                        setor: entry.category,
                        details: entry.notes || `Contato empresarial em ${entry.category}.`,
                        contactInfo: entry.phone || entry.websiteOrMap,
                        regionLabel: entry.region || referenceRegion,
                        sourceContext: 'empresas',
                      })
                    }
                    className="inline-flex min-h-[34px] items-center gap-1 rounded-lg border border-red-200 bg-red-50 px-2.5 py-1 text-xs font-semibold text-red-700 hover:bg-red-100"
                  >
                    <Siren className="h-3 w-3" aria-hidden="true" />
                    <span>Urgência</span>
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      onLaunchBusinessChatbot(
                        `Conecte-me com "${entry.name}" (${entry.category}${
                          entry.phone ? `, Tel: ${entry.phone}` : ''
                        }) e apresente informações úteis ou opções similares.`
                      )
                    }
                    className="ml-auto inline-flex min-h-[34px] items-center gap-1.5 rounded-lg bg-slate-900 px-3 py-1 text-xs font-medium text-white hover:bg-slate-800"
                  >
                    <MessageSquare className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Levar ao Chatbot</span>
                  </button>
                </div>
              </article>
            ))}
          </div>
        </section>
          </>
        )}
      </div>
    </div>
  );
}
