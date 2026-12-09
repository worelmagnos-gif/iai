import {
  CarTaxiFront,
  Check,
  Copy,
  ExternalLink,
  MessageCircle,
  MessageSquare,
  Phone,
  Plus,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import type { ContactHubEntry, EntityIntent, SearchScale } from '../types';
import { buildWhatsappUrl } from '../utils/whatsapp';

interface ContactsHubPanelProps {
  contacts: ContactHubEntry[];
  isOpen: boolean;
  onClose: () => void;
  onAddContact: (entry: Omit<ContactHubEntry, 'id' | 'createdAt'>) => void;
  onDeleteContact: (id: string) => void;
  onAskChatbotAboutContact: (entry: ContactHubEntry) => void;
  onOpenGpsTaxis?: () => void;
  forceDrawerOnly?: boolean;
}

const CATEGORIES = [
  'Táxis e Transporte',
  'Empresarial B2B',
  'Órgãos Públicos',
  'Cultura e Eventos',
  'Socorro',
  'Hospitais',
  'Farmácias',
  'Abastecimento',
  'Escolas',
  'Hotéis e Descanso',
  'Serviços Gerais',
];

function intentLabel(intent: EntityIntent): string {
  switch (intent) {
    case 'oferta':
      return 'Oferece';
    case 'demanda':
      return 'Precisa';
    case 'utilidade':
      return 'Utilidade';
  }
}

export function ContactsHubPanel({
  contacts,
  isOpen,
  onClose,
  onAddContact,
  onDeleteContact,
  onAskChatbotAboutContact,
  onOpenGpsTaxis,
  forceDrawerOnly = false,
}: ContactsHubPanelProps) {
  const [scaleFilter, setScaleFilter] = useState<'todas' | SearchScale>('todas');
  const [query, setQuery] = useState('');
  const [showAddForm, setShowAddForm] = useState(false);
  const [copiedPhoneId, setCopiedPhoneId] = useState<string | null>(null);

  const [name, setName] = useState('');
  const [category, setCategory] = useState('Empresarial B2B');
  const [intent, setIntent] = useState<EntityIntent>('oferta');
  const [scale, setScale] = useState<SearchScale>('menor');
  const [phone, setPhone] = useState('');
  const [websiteOrMap, setWebsiteOrMap] = useState('');
  const [region, setRegion] = useState('');
  const [notes, setNotes] = useState('');

  const counts = useMemo(() => {
    const maior = contacts.filter((c) => c.scale === 'maior').length;
    const menor = contacts.filter((c) => c.scale === 'menor').length;
    return { total: contacts.length, maior, menor };
  }, [contacts]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return contacts.filter((c) => {
      if (scaleFilter !== 'todas' && c.scale !== scaleFilter) return false;
      if (!q) return true;
      return (
        c.name.toLowerCase().includes(q) ||
        c.category.toLowerCase().includes(q) ||
        (c.region ?? '').toLowerCase().includes(q) ||
        (c.notes ?? '').toLowerCase().includes(q) ||
        (c.phone ?? '').toLowerCase().includes(q)
      );
    });
  }, [contacts, scaleFilter, query]);

  const handleCopyPhone = async (id: string, value: string) => {
    try {
      await navigator.clipboard.writeText(value);
      setCopiedPhoneId(id);
      setTimeout(() => setCopiedPhoneId(null), 1600);
    } catch {
      // Clipboard unavailable
    }
  };

  const handleSubmitNew = (e: React.FormEvent) => {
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
    setRegion('');
    setNotes('');
    setShowAddForm(false);
  };

  const content = (
    <div className="flex h-full flex-col bg-white border-l border-slate-200">
      <div className="flex items-center justify-between gap-2 border-b border-slate-200 px-4 py-3.5">
        <div className="min-w-0">
          <h2 className="text-sm font-semibold text-slate-900 truncate">
            Hub de Contatos
          </h2>
          <p className="text-xs text-slate-500 tabular-nums">
            {counts.total} contatos · {counts.maior} maiores · {counts.menor} menores
          </p>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={() => setShowAddForm((prev) => !prev)}
            className="inline-flex min-h-[36px] items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs font-medium text-slate-800 hover:bg-slate-100 whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-blue-600"
          >
            {showAddForm ? (
              <>
                <X className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Fechar</span>
              </>
            ) : (
              <>
                <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Adicionar</span>
              </>
            )}
          </button>

          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar Hub de Contatos"
            className="flex h-9 w-9 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 xl:hidden"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      </div>

      <div className="border-b border-slate-200 p-3 space-y-2.5">
        <div
          className="grid grid-cols-3 gap-1 rounded-lg bg-slate-100 p-1"
          role="group"
          aria-label="Filtrar por escala de busca"
        >
          {(
            [
              { id: 'todas', label: 'Todas' },
              { id: 'maior', label: 'Maiores' },
              { id: 'menor', label: 'Menores' },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setScaleFilter(tab.id)}
              className={`min-h-[34px] rounded-md px-2 py-1 text-xs font-medium transition-colors whitespace-nowrap ${
                scaleFilter === tab.id
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div className="relative">
          <Search
            className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-slate-400"
            aria-hidden="true"
          />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Filtrar nome, telefone ou serviço..."
            aria-label="Filtrar contatos no Hub"
            className="w-full min-h-[38px] rounded-lg border border-slate-200 bg-slate-50 pl-8 pr-3 text-xs text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:bg-white focus:outline-none"
          />
        </div>

        {onOpenGpsTaxis && (
          <button
            type="button"
            onClick={() => {
              onOpenGpsTaxis();
              onClose();
            }}
            className="flex w-full min-h-[36px] items-center justify-center gap-1.5 rounded-lg border border-amber-200 bg-amber-50 px-3 text-xs font-semibold text-amber-950 hover:bg-amber-100"
          >
            <CarTaxiFront className="h-3.5 w-3.5 text-amber-700" aria-hidden="true" />
            <span>Buscar números de táxis na área (GPS)</span>
          </button>
        )}
      </div>

      {showAddForm && (
        <form
          onSubmit={handleSubmitNew}
          className="border-b border-slate-200 bg-slate-50 p-3.5 space-y-2.5 overflow-y-auto max-h-[55vh]"
        >
          <div className="text-xs font-semibold text-slate-900">
            Cadastrar contato ou entidade
          </div>
          <input
            type="text"
            required
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Nome da empresa, local ou pessoa *"
            className="w-full min-h-[36px] rounded-lg border border-slate-200 bg-white px-2.5 text-xs text-slate-900 focus:border-blue-600 focus:outline-none"
          />
          <div className="grid grid-cols-2 gap-2">
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              aria-label="Categoria"
              className="min-h-[36px] rounded-lg border border-slate-200 bg-white px-2 text-xs text-slate-800 focus:border-blue-600 focus:outline-none"
            >
              {CATEGORIES.map((cat) => (
                <option key={cat} value={cat}>
                  {cat}
                </option>
              ))}
            </select>
            <select
              value={scale}
              onChange={(e) => setScale(e.target.value as SearchScale)}
              aria-label="Escala da busca"
              className="min-h-[36px] rounded-lg border border-slate-200 bg-white px-2 text-xs text-slate-800 focus:border-blue-600 focus:outline-none"
            >
              <option value="menor">Menor busca (Local)</option>
              <option value="maior">Maior busca (Ampla)</option>
            </select>
          </div>
          <select
            value={intent}
            onChange={(e) => setIntent(e.target.value as EntityIntent)}
            aria-label="Finalidade do contato"
            className="w-full min-h-[36px] rounded-lg border border-slate-200 bg-white px-2 text-xs text-slate-800 focus:border-blue-600 focus:outline-none"
          >
            <option value="oferta">Oferece produto ou serviço</option>
            <option value="demanda">Precisa de produto ou serviço</option>
            <option value="utilidade">Utilidade pública / Socorro</option>
          </select>
          <input
            type="text"
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            placeholder="Telefone ou WhatsApp (ex: (11) 99999-0000)"
            className="w-full min-h-[36px] rounded-lg border border-slate-200 bg-white px-2.5 text-xs text-slate-900 focus:border-blue-600 focus:outline-none"
          />
          <input
            type="text"
            value={region}
            onChange={(e) => setRegion(e.target.value)}
            placeholder="Cidade ou região"
            className="w-full min-h-[36px] rounded-lg border border-slate-200 bg-white px-2.5 text-xs text-slate-900 focus:border-blue-600 focus:outline-none"
          />
          <input
            type="url"
            value={websiteOrMap}
            onChange={(e) => setWebsiteOrMap(e.target.value)}
            placeholder="Site ou link do Maps (https://...)"
            className="w-full min-h-[36px] rounded-lg border border-slate-200 bg-white px-2.5 text-xs text-slate-900 focus:border-blue-600 focus:outline-none"
          />
          <textarea
            rows={2}
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="Produtos, serviços ou observações..."
            className="w-full rounded-lg border border-slate-200 bg-white p-2 text-xs text-slate-900 focus:border-blue-600 focus:outline-none"
          />
          <button
            type="submit"
            className="w-full min-h-[38px] rounded-lg bg-blue-700 px-3 py-2 text-xs font-semibold text-white hover:bg-blue-800"
          >
            Salvar no Hub
          </button>
        </form>
      )}

      <div className="flex-1 overflow-y-auto p-3 space-y-2.5">
        {filtered.length === 0 ? (
          <div className="py-10 text-center px-3">
            <p className="text-xs text-slate-500">
              Nenhum contato encontrado para este filtro.
            </p>
          </div>
        ) : (
          filtered.map((entry) => (
            <article
              key={entry.id}
              className="rounded-xl border border-slate-200 bg-white p-3 transition-colors hover:border-slate-300"
            >
              <div className="flex items-start justify-between gap-2">
                <h3 className="text-xs font-semibold text-slate-900 leading-snug">
                  {entry.name}
                </h3>
                {!entry.isSystem && (
                  <button
                    type="button"
                    onClick={() => onDeleteContact(entry.id)}
                    aria-label={`Remover ${entry.name}`}
                    className="flex h-6 w-6 shrink-0 items-center justify-center rounded text-slate-400 hover:bg-slate-100 hover:text-red-600"
                  >
                    <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                )}
              </div>

              <div className="mt-1 flex flex-wrap items-center gap-1.5 text-[11px] text-slate-500">
                <span>{entry.category}</span>
                <span aria-hidden="true">·</span>
                <span>{entry.scale === 'maior' ? 'Maior busca' : 'Menor busca'}</span>
                <span aria-hidden="true">·</span>
                <span>{intentLabel(entry.intent)}</span>
              </div>

              {entry.region && (
                <div className="mt-1 text-[11px] text-slate-500">{entry.region}</div>
              )}

              {entry.notes && (
                <p className="mt-1.5 text-xs text-slate-600 leading-relaxed">
                  {entry.notes}
                </p>
              )}

              <div className="mt-2.5 flex flex-wrap items-center gap-1.5 border-t border-slate-100 pt-2">
                {entry.phone && (
                  <>
                    <a
                      href={`tel:${entry.phone.replace(/[^\d+]/g, '')}`}
                      className="inline-flex min-h-[30px] items-center gap-1 rounded-md border border-slate-200 bg-slate-50 px-2 py-1 text-[11px] font-medium text-slate-800 hover:bg-slate-100 tabular-nums"
                    >
                      <Phone className="h-3 w-3 text-blue-700" aria-hidden="true" />
                      <span>{entry.phone}</span>
                    </a>
                    <button
                      type="button"
                      onClick={() => handleCopyPhone(entry.id, entry.phone!)}
                      aria-label={`Copiar telefone de ${entry.name}`}
                      className="inline-flex min-h-[30px] items-center justify-center rounded-md border border-slate-200 bg-white px-2 py-1 text-[11px] text-slate-600 hover:bg-slate-50"
                    >
                      {copiedPhoneId === entry.id ? (
                        <Check className="h-3 w-3 text-emerald-600" aria-hidden="true" />
                      ) : (
                        <Copy className="h-3 w-3" aria-hidden="true" />
                      )}
                    </button>
                    {(() => {
                      const waUrl = buildWhatsappUrl(
                        entry.phone,
                        `Olá ${entry.name}! Encontrei seu contato no Hub do IAI Magnos.`
                      );
                      return waUrl ? (
                        <a
                          href={waUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex min-h-[30px] items-center gap-1 rounded-md border border-emerald-200 bg-emerald-50 px-2 py-1 text-[11px] font-semibold text-emerald-800 hover:bg-emerald-100"
                        >
                          <MessageCircle className="h-3 w-3" aria-hidden="true" />
                          <span>WhatsApp</span>
                        </a>
                      ) : null;
                    })()}
                  </>
                )}

                {entry.websiteOrMap && (
                  <a
                    href={entry.websiteOrMap}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex min-h-[30px] items-center gap-1 rounded-md border border-slate-200 bg-white px-2 py-1 text-[11px] font-medium text-blue-700 hover:bg-blue-50"
                  >
                    <span>Link</span>
                    <ExternalLink className="h-3 w-3" aria-hidden="true" />
                  </a>
                )}

                <button
                  type="button"
                  onClick={() => {
                    onAskChatbotAboutContact(entry);
                    onClose();
                  }}
                  className="ml-auto inline-flex min-h-[30px] items-center gap-1 rounded-md bg-slate-900 px-2.5 py-1 text-[11px] font-medium text-white hover:bg-slate-800"
                >
                  <MessageSquare className="h-3 w-3" aria-hidden="true" />
                  <span>Chatbot</span>
                </button>
              </div>
            </article>
          ))
        )}
      </div>
    </div>
  );

  return (
    <>
      {!forceDrawerOnly && (
        <aside className="hidden xl:block w-[312px] shrink-0 h-full">{content}</aside>
      )}

      {isOpen && (
        <div className={`fixed inset-0 z-50 flex justify-end ${forceDrawerOnly ? '' : 'xl:hidden'}`}>
          <div
            className="fixed inset-0 bg-slate-900/40"
            onClick={onClose}
            aria-hidden="true"
          />
          <aside className="relative z-50 w-[320px] max-w-[90vw] h-full">{content}</aside>
        </div>
      )}
    </>
  );
}
