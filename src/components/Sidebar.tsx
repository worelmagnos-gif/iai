import { Search, Trash2, UserCheck, MessageSquare } from 'lucide-react';
import { useMemo, useState } from 'react';
import type { Conversation } from '../types';

interface SidebarProps {
  conversations: Conversation[];
  activeId: string;
  activeUserName: string;
  isOpen: boolean;
  onClose: () => void;
  onSelectConversation: (id: string) => void;
  onDeleteConversation: (id: string) => void;
  onOpenPersona: () => void;
}

function formatShortDate(iso: string): string {
  try {
    const date = new Date(iso);
    return date.toLocaleDateString('pt-BR', {
      day: '2-digit',
      month: '2-digit',
    });
  } catch {
    return '';
  }
}

export function Sidebar({
  conversations,
  activeId,
  activeUserName,
  isOpen,
  onClose,
  onSelectConversation,
  onDeleteConversation,
  onOpenPersona,
}: SidebarProps) {
  const [searchQuery, setSearchQuery] = useState('');

  const filteredConversations = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return conversations;
    return conversations.filter((conv) => {
      if (conv.title.toLowerCase().includes(q)) return true;
      return conv.messages.some((m) => m.content.toLowerCase().includes(q));
    });
  }, [conversations, searchQuery]);

  const content = (
    <div className="flex h-full flex-col bg-white border-r border-slate-200">
      <div className="p-4 border-b border-slate-200">
        <label htmlFor="sidebar-search" className="sr-only">
          Buscar conversas
        </label>
        <div className="relative">
          <Search
            className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400"
            aria-hidden="true"
          />
          <input
            id="sidebar-search"
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Buscar conversas..."
            className="w-full min-h-[40px] rounded-lg border border-slate-200 bg-slate-50 pl-9 pr-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:bg-white focus:outline-none"
          />
        </div>
      </div>

      <div className="flex-1 overflow-y-auto p-3">
        <div className="px-2 pb-2 text-xs font-medium text-slate-500">
          Histórico de diálogos
        </div>

        {filteredConversations.length === 0 ? (
          <div className="px-3 py-8 text-center">
            <MessageSquare className="mx-auto h-5 w-5 text-slate-300 mb-2" aria-hidden="true" />
            <p className="text-xs text-slate-500">
              {searchQuery ? 'Nenhuma conversa encontrada.' : 'Nenhuma conversa registrada ainda.'}
            </p>
          </div>
        ) : (
          <ul className="space-y-1" role="list">
            {filteredConversations.map((conv) => {
              const isActive = conv.id === activeId;
              const msgCount = conv.messages.length;
              return (
                <li key={conv.id} className="group relative flex items-center">
                  <button
                    type="button"
                    onClick={() => {
                      onSelectConversation(conv.id);
                      onClose();
                    }}
                    className={`w-full min-h-[44px] rounded-lg px-3 py-2 pr-9 text-left transition-colors focus-visible:outline-2 focus-visible:outline-blue-600 ${
                      isActive
                        ? 'bg-slate-100 text-slate-900 font-medium'
                        : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
                    }`}
                  >
                    <div className="truncate text-sm">{conv.title}</div>
                    <div className="mt-0.5 flex items-center gap-1.5 text-xs text-slate-400 tabular-nums">
                      <span>{formatShortDate(conv.updatedAt)}</span>
                      <span aria-hidden="true">·</span>
                      <span>
                        {msgCount} {msgCount === 1 ? 'mensagem' : 'mensagens'}
                      </span>
                    </div>
                  </button>
                  {conversations.length > 1 && (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onDeleteConversation(conv.id);
                      }}
                      aria-label={`Excluir conversa ${conv.title}`}
                      className="absolute right-1.5 top-1/2 -translate-y-1/2 flex h-8 w-8 items-center justify-center rounded-md text-slate-400 opacity-0 transition-opacity hover:bg-slate-200/70 hover:text-red-600 group-hover:opacity-100 focus:opacity-100 focus-visible:outline-2 focus-visible:outline-blue-600"
                    >
                      <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </div>

      <div className="border-t border-slate-200 p-4">
        <button
          type="button"
          onClick={() => {
            onOpenPersona();
            onClose();
          }}
          className="flex w-full min-h-[44px] items-center justify-between rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-left transition-colors hover:border-slate-300 hover:bg-slate-100 focus-visible:outline-2 focus-visible:outline-blue-600"
        >
          <div className="flex items-center gap-2.5 min-w-0">
            <UserCheck className="h-4 w-4 shrink-0 text-blue-700" aria-hidden="true" />
            <div className="min-w-0">
              <div className="text-xs text-slate-500">Usuário ativo</div>
              <div className="truncate text-sm font-medium text-slate-900">
                {activeUserName || 'Magnos'}
              </div>
            </div>
          </div>
          <span className="text-xs font-medium text-blue-700 whitespace-nowrap shrink-0">
            Editar
          </span>
        </button>
      </div>
    </div>
  );

  return (
    <>
      <aside className="hidden lg:block w-[268px] shrink-0 h-full">{content}</aside>

      {isOpen && (
        <div className="fixed inset-0 z-40 flex lg:hidden">
          <div
            className="fixed inset-0 bg-slate-900/40"
            onClick={onClose}
            aria-hidden="true"
          />
          <aside className="relative z-50 w-[280px] max-w-[85vw] h-full">{content}</aside>
        </div>
      )}
    </>
  );
}
