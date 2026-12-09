import {
  Check,
  Edit3,
  ListChecks,
  MessageSquare,
  MessageSquarePlus,
  Play,
  Plus,
  RotateCcw,
  Search,
  Send,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import { useMemo, useState, type FormEvent } from 'react';
import { COMMUNICATION_AREAS } from '../services/communicationService';
import type {
  CommunicationMessage,
  Conversation,
  QueuedAiQuestion,
} from '../types';

interface ConversationManagerPanelProps {
  conversations: Conversation[];
  activeConversationId: string;
  queuedQuestions: QueuedAiQuestion[];
  communicationMessages: CommunicationMessage[];
  isLoading: boolean;
  isProcessingQueue: boolean;
  activeSurface?: 'site' | 'mobile';
  onClose: () => void;
  onSelectConversation: (id: string) => void;
  onCreateConversation: (title?: string) => string;
  onRenameConversation: (id: string, newTitle: string) => void;
  onDeleteConversation: (id: string) => void;
  onAnswerPendingInConversation: (conversationId: string) => void;
  onAddQueuedQuestions: (conversationId: string, questions: string[]) => void;
  onUpdateQueuedQuestion: (id: string, text: string) => void;
  onRemoveQueuedQuestion: (id: string) => void;
  onClearAnsweredQuestions: () => void;
  onRunSingleQueuedQuestion: (questionId: string) => void;
  onRunAllPendingQuestions: (conversationId?: string) => void;
  onAskAiAboutCommMessage: (msg: CommunicationMessage, targetConversationId: string) => void;
}

type ManagerSubTab = 'conversas' | 'fila' | 'comunicar';

function formatShortDateTime(iso: string): string {
  try {
    return new Date(iso).toLocaleString('pt-BR', {
      day: '2-digit',
      month: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return '';
  }
}

export function ConversationManagerPanel({
  conversations,
  activeConversationId,
  queuedQuestions,
  communicationMessages,
  isLoading,
  isProcessingQueue,
  activeSurface = 'site',
  onClose,
  onSelectConversation,
  onCreateConversation,
  onRenameConversation,
  onDeleteConversation,
  onAnswerPendingInConversation,
  onAddQueuedQuestions,
  onUpdateQueuedQuestion,
  onRemoveQueuedQuestion,
  onClearAnsweredQuestions,
  onRunSingleQueuedQuestion,
  onRunAllPendingQuestions,
  onAskAiAboutCommMessage,
}: ConversationManagerPanelProps) {
  const isMobile = activeSurface === 'mobile';
  const [subTab, setSubTab] = useState<ManagerSubTab>('conversas');
  const [searchTerm, setSearchTerm] = useState('');
  const [newConvTitle, setNewConvTitle] = useState('');
  const [editingConvId, setEditingConvId] = useState<string | null>(null);
  const [editingConvTitle, setEditingConvTitle] = useState('');

  const [targetQueueConvId, setTargetQueueConvId] = useState<string>(activeConversationId);
  const [questionDraft, setQuestionDraft] = useState('');
  const [editingQueueId, setEditingQueueId] = useState<string | null>(null);
  const [editingQueueText, setEditingQueueText] = useState('');

  const effectiveTargetConvId = useMemo(() => {
    if (conversations.some((c) => c.id === targetQueueConvId)) {
      return targetQueueConvId;
    }
    return activeConversationId || conversations[0]?.id || '';
  }, [conversations, targetQueueConvId, activeConversationId]);

  const filteredConversations = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    if (!q) return conversations;
    return conversations.filter((conv) => {
      if (conv.title.toLowerCase().includes(q)) return true;
      return conv.messages.some((m) => m.content.toLowerCase().includes(q));
    });
  }, [conversations, searchTerm]);

  const activeCommQuestions = useMemo(
    () => communicationMessages.filter((m) => m.status === 'ativo'),
    [communicationMessages]
  );

  const pendingQueueItems = useMemo(
    () => queuedQuestions.filter((q) => q.status === 'pendente' || q.status === 'erro'),
    [queuedQuestions]
  );

  const answeredQueueCount = useMemo(
    () => queuedQuestions.filter((q) => q.status === 'respondida').length,
    [queuedQuestions]
  );

  const unansweredConvCount = useMemo(
    () =>
      conversations.filter((conv) => {
        const last = conv.messages[conv.messages.length - 1];
        return Boolean(last && (last.role === 'user' || last.error));
      }).length,
    [conversations]
  );

  const handleCreateNewConvSubmit = (e: FormEvent) => {
    e.preventDefault();
    const createdId = onCreateConversation(newConvTitle.trim() || undefined);
    setTargetQueueConvId(createdId);
    setNewConvTitle('');
  };

  const handleSaveConvRename = (convId: string) => {
    const clean = editingConvTitle.trim();
    if (clean) {
      onRenameConversation(convId, clean);
    }
    setEditingConvId(null);
    setEditingConvTitle('');
  };

  const handleAddQueueSubmit = (e: FormEvent) => {
    e.preventDefault();
    const lines = questionDraft
      .split('\n')
      .map((line) => line.trim())
      .filter((line) => line.length >= 2);
    if (lines.length === 0 || !effectiveTargetConvId) return;
    onAddQueuedQuestions(effectiveTargetConvId, lines);
    setQuestionDraft('');
  };

  const handleSaveQueueEdit = (id: string) => {
    const clean = editingQueueText.trim();
    if (clean.length >= 2) {
      onUpdateQueuedQuestion(id, clean);
    }
    setEditingQueueId(null);
    setEditingQueueText('');
  };

  return (
    <section
      aria-label="Gerenciador de conversas e perguntas para a IA"
      className="mb-5 rounded-xl border border-slate-200 bg-white shadow-xs overflow-hidden"
    >
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 bg-slate-50/70 px-4 py-3.5">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <Sparkles className="h-4 w-4 text-blue-700 shrink-0" aria-hidden="true" />
            <h2 className="text-sm font-semibold text-slate-900">
              Gerir Conversas & Perguntas para a IA Responder
            </h2>
          </div>
          <p className="mt-0.5 text-xs text-slate-500">
            Organize conversas, renomeie tópicos, responda mensagens pendentes ou monte uma fila de perguntas para a IAI Magnos.
          </p>
        </div>

        <button
          type="button"
          onClick={onClose}
          aria-label="Fechar gerenciador de conversas"
          className="inline-flex min-h-[34px] items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-medium text-slate-700 hover:bg-slate-100 shrink-0"
        >
          <X className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Fechar</span>
        </button>
      </div>

      {/* Sub-abas do Gestor */}
      <div className="flex flex-wrap items-center gap-1.5 border-b border-slate-200 px-4 py-2.5 bg-white">
        <button
          type="button"
          onClick={() => setSubTab('conversas')}
          className={`inline-flex min-h-[34px] items-center gap-1.5 rounded-lg border px-3 text-xs font-semibold tabular-nums transition-colors ${
            subTab === 'conversas'
              ? 'border-slate-900 bg-slate-900 text-white'
              : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100'
          }`}
        >
          <MessageSquare className="h-3.5 w-3.5" aria-hidden="true" />
          <span>
            Conversas ({conversations.length})
            {unansweredConvCount > 0 ? ` · ${unansweredConvCount} pendente${unansweredConvCount > 1 ? 's' : ''}` : ''}
          </span>
        </button>

        <button
          type="button"
          onClick={() => setSubTab('fila')}
          className={`inline-flex min-h-[34px] items-center gap-1.5 rounded-lg border px-3 text-xs font-semibold tabular-nums transition-colors ${
            subTab === 'fila'
              ? 'border-blue-700 bg-blue-700 text-white'
              : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100'
          }`}
        >
          <ListChecks className="h-3.5 w-3.5" aria-hidden="true" />
          <span>
            Fila de Perguntas ({pendingQueueItems.length} pendente{pendingQueueItems.length === 1 ? '' : 's'})
          </span>
        </button>

        <button
          type="button"
          onClick={() => setSubTab('comunicar')}
          className={`inline-flex min-h-[34px] items-center gap-1.5 rounded-lg border px-3 text-xs font-semibold tabular-nums transition-colors ${
            subTab === 'comunicar'
              ? 'border-emerald-700 bg-emerald-700 text-white'
              : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100'
          }`}
        >
          <MessageSquarePlus className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Perguntas Comunicar ({activeCommQuestions.length})</span>
        </button>
      </div>

      <div className="p-4 space-y-4">
        {subTab === 'conversas' && (
          <div className="space-y-3.5">
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              <form onSubmit={handleCreateNewConvSubmit} className="flex gap-1.5">
                <input
                  type="text"
                  maxLength={120}
                  value={newConvTitle}
                  onChange={(e) => setNewConvTitle(e.target.value)}
                  placeholder="Título da nova conversa (opcional)..."
                  aria-label="Título da nova conversa"
                  className="flex-1 min-h-[38px] rounded-lg border border-slate-200 bg-slate-50 px-3 text-xs text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:bg-white focus:outline-none"
                />
                <button
                  type="submit"
                  className="inline-flex min-h-[38px] items-center gap-1 rounded-lg bg-slate-900 px-3 text-xs font-semibold text-white hover:bg-slate-800 whitespace-nowrap shrink-0"
                >
                  <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Nova</span>
                </button>
              </form>

              <div className="relative">
                <Search
                  className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-slate-400"
                  aria-hidden="true"
                />
                <input
                  type="text"
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  placeholder="Filtrar conversas ou respostas..."
                  aria-label="Filtrar conversas"
                  className="w-full min-h-[38px] rounded-lg border border-slate-200 bg-slate-50 pl-9 pr-3 text-xs text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:bg-white focus:outline-none"
                />
              </div>
            </div>

            {filteredConversations.length === 0 ? (
              <div className="rounded-lg border border-dashed border-slate-200 bg-slate-50 px-4 py-6 text-center text-xs text-slate-500">
                Nenhuma conversa encontrada para o filtro informado.
              </div>
            ) : (
              <ul className="space-y-2 max-h-[360px] overflow-y-auto pr-0.5" role="list">
                {filteredConversations.map((conv) => {
                  const isActive = conv.id === activeConversationId;
                  const lastMsg = conv.messages[conv.messages.length - 1];
                  const hasError = Boolean(lastMsg?.error);
                  const hasPendingUser = Boolean(lastMsg && lastMsg.role === 'user');
                  const needsAiResponse = hasError || hasPendingUser;
                  const isEditing = editingConvId === conv.id;
                  const queueForThisConv = queuedQuestions.filter(
                    (q) => q.conversationId === conv.id && (q.status === 'pendente' || q.status === 'erro')
                  ).length;

                  return (
                    <li
                      key={conv.id}
                      className={`rounded-lg border p-3 transition-colors ${
                        isActive
                          ? 'border-blue-300 bg-blue-50/40'
                          : 'border-slate-200 bg-white hover:bg-slate-50/70'
                      }`}
                    >
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <div className="min-w-0 flex-1 space-y-1">
                          {isEditing ? (
                            <div className="flex items-center gap-1.5">
                              <input
                                type="text"
                                autoFocus
                                maxLength={140}
                                value={editingConvTitle}
                                onChange={(e) => setEditingConvTitle(e.target.value)}
                                onKeyDown={(e) => {
                                  if (e.key === 'Enter') {
                                    e.preventDefault();
                                    handleSaveConvRename(conv.id);
                                  } else if (e.key === 'Escape') {
                                    setEditingConvId(null);
                                  }
                                }}
                                className="flex-1 min-h-[34px] rounded-md border border-blue-400 bg-white px-2.5 text-xs font-medium text-slate-900 focus:outline-none"
                              />
                              <button
                                type="button"
                                onClick={() => handleSaveConvRename(conv.id)}
                                className="inline-flex min-h-[34px] items-center gap-1 rounded-md bg-blue-700 px-2.5 text-xs font-semibold text-white hover:bg-blue-800"
                              >
                                <Check className="h-3.5 w-3.5" aria-hidden="true" />
                                <span>Salvar</span>
                              </button>
                            </div>
                          ) : (
                            <div className="flex flex-wrap items-center gap-2">
                              <button
                                type="button"
                                onClick={() => onSelectConversation(conv.id)}
                                className="text-left text-xs sm:text-sm font-semibold text-slate-900 hover:text-blue-700 truncate max-w-full"
                              >
                                {conv.title}
                              </button>
                              {isActive && (
                                <span className="text-[11px] font-semibold text-blue-700">
                                  · Ativa
                                </span>
                              )}
                              {needsAiResponse && (
                                <span className="text-[11px] font-semibold text-amber-700">
                                  · Aguardando resposta da IA
                                </span>
                              )}
                              {queueForThisConv > 0 && (
                                <span className="text-[11px] font-medium text-indigo-700 tabular-nums">
                                  · {queueForThisConv} na fila
                                </span>
                              )}
                            </div>
                          )}

                          <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-slate-500 tabular-nums">
                            <span>
                              {conv.messages.length}{' '}
                              {conv.messages.length === 1 ? 'mensagem' : 'mensagens'}
                            </span>
                            <span aria-hidden="true">·</span>
                            <span>Atualizada {formatShortDateTime(conv.updatedAt)}</span>
                          </div>

                          {lastMsg && !lastMsg.error && lastMsg.content && (
                            <p className="text-xs text-slate-600 line-clamp-1">
                              {lastMsg.role === 'user' ? 'Pergunta: ' : 'IA: '}
                              {lastMsg.content}
                            </p>
                          )}
                          {hasError && (
                            <p className="text-xs text-red-700 line-clamp-1">
                              Erro pendente: {lastMsg.error}
                            </p>
                          )}
                        </div>

                        <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                          {needsAiResponse && (
                            <button
                              type="button"
                              disabled={isLoading || isProcessingQueue}
                              onClick={() => onAnswerPendingInConversation(conv.id)}
                              className="inline-flex min-h-[32px] items-center gap-1 rounded-md bg-blue-700 px-2.5 text-[11px] font-semibold text-white hover:bg-blue-800 disabled:bg-slate-300"
                            >
                              {hasError ? (
                                <RotateCcw className="h-3 w-3" aria-hidden="true" />
                              ) : (
                                <Play className="h-3 w-3" aria-hidden="true" />
                              )}
                              <span>IA Responder</span>
                            </button>
                          )}

                          {!isActive && (
                            <button
                              type="button"
                              onClick={() => onSelectConversation(conv.id)}
                              className="inline-flex min-h-[32px] items-center rounded-md border border-slate-200 bg-white px-2.5 text-[11px] font-semibold text-slate-700 hover:bg-slate-100"
                            >
                              Abrir
                            </button>
                          )}

                          <button
                            type="button"
                            onClick={() => {
                              setTargetQueueConvId(conv.id);
                              setSubTab('fila');
                            }}
                            title="Gerenciar perguntas nesta conversa"
                            className="inline-flex min-h-[32px] items-center gap-1 rounded-md border border-slate-200 bg-white px-2.5 text-[11px] font-medium text-blue-700 hover:bg-blue-50"
                          >
                            <ListChecks className="h-3 w-3" aria-hidden="true" />
                            <span>{isMobile ? 'Perguntas' : '+ Perguntas'}</span>
                          </button>

                          <button
                            type="button"
                            onClick={() => {
                              setEditingConvId(conv.id);
                              setEditingConvTitle(conv.title);
                            }}
                            aria-label={`Renomear ${conv.title}`}
                            className="flex h-8 w-8 items-center justify-center rounded-md border border-slate-200 bg-white text-slate-600 hover:bg-slate-100"
                          >
                            <Edit3 className="h-3.5 w-3.5" aria-hidden="true" />
                          </button>

                          <button
                            type="button"
                            onClick={() => onDeleteConversation(conv.id)}
                            aria-label={`Excluir ${conv.title}`}
                            className="flex h-8 w-8 items-center justify-center rounded-md border border-slate-200 bg-white text-slate-500 hover:bg-red-50 hover:text-red-600"
                          >
                            <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                          </button>
                        </div>
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        )}

        {subTab === 'fila' && (
          <div className="space-y-4">
            <form onSubmit={handleAddQueueSubmit} className="space-y-2.5 rounded-lg border border-slate-200 bg-slate-50/70 p-3.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <label htmlFor="queue-conv-select" className="text-xs font-semibold text-slate-800">
                  Conversa de destino para as respostas da IA
                </label>
                <div className="flex items-center gap-1.5">
                  <select
                    id="queue-conv-select"
                    value={effectiveTargetConvId}
                    onChange={(e) => setTargetQueueConvId(e.target.value)}
                    className="min-h-[34px] max-w-[230px] rounded-md border border-slate-200 bg-white px-2.5 text-xs text-slate-800 focus:border-blue-600 focus:outline-none"
                  >
                    {conversations.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.title}
                      </option>
                    ))}
                  </select>
                  <button
                    type="button"
                    onClick={() => {
                      const newId = onCreateConversation('Nova fila de perguntas');
                      setTargetQueueConvId(newId);
                    }}
                    className="inline-flex min-h-[34px] items-center gap-1 rounded-md border border-slate-200 bg-white px-2.5 text-xs font-medium text-slate-700 hover:bg-slate-100 whitespace-nowrap"
                  >
                    <Plus className="h-3 w-3" aria-hidden="true" />
                    <span>Nova Conversa</span>
                  </button>
                </div>
              </div>

              <div>
                <label htmlFor="queue-question-input" className="sr-only">
                  Adicionar perguntas para a IA responder
                </label>
                <textarea
                  id="queue-question-input"
                  rows={3}
                  value={questionDraft}
                  onChange={(e) => setQuestionDraft(e.target.value)}
                  placeholder="Digite uma pergunta ou cole várias perguntas (1 por linha) para a IAI Magnos responder em sequência..."
                  className="w-full rounded-lg border border-slate-200 bg-white p-2.5 text-xs sm:text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none"
                />
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-[11px] text-slate-500">
                  Dica: separe várias perguntas usando Enter (uma por linha).
                </span>
                <button
                  type="submit"
                  disabled={!questionDraft.trim()}
                  className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg bg-slate-900 px-3.5 text-xs font-semibold text-white hover:bg-slate-800 disabled:bg-slate-300"
                >
                  <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Adicionar à Fila</span>
                </button>
              </div>
            </form>

            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="text-xs font-semibold text-slate-800 tabular-nums">
                Perguntas Cadastradas ({queuedQuestions.length})
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {answeredQueueCount > 0 && (
                  <button
                    type="button"
                    onClick={onClearAnsweredQuestions}
                    className="inline-flex min-h-[34px] items-center rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-medium text-slate-600 hover:bg-slate-100"
                  >
                    Limpar respondidas ({answeredQueueCount})
                  </button>
                )}
                <button
                  type="button"
                  disabled={pendingQueueItems.length === 0 || isLoading || isProcessingQueue}
                  onClick={() => onRunAllPendingQuestions()}
                  className="inline-flex min-h-[34px] items-center gap-1.5 rounded-lg bg-blue-700 px-3.5 text-xs font-semibold text-white hover:bg-blue-800 disabled:bg-slate-300"
                >
                  <Play className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>
                    {isProcessingQueue
                      ? 'Respondendo fila...'
                      : `IA Responder Todas (${pendingQueueItems.length})`}
                  </span>
                </button>
              </div>
            </div>

            {queuedQuestions.length === 0 ? (
              <div className="rounded-lg border border-dashed border-slate-200 bg-slate-50 px-4 py-6 text-center text-xs text-slate-500">
                Nenhuma pergunta na fila ainda. Adicione perguntas acima para organizar e enviar para a IAI Magnos responder.
              </div>
            ) : (
              <ul className="space-y-2 max-h-[320px] overflow-y-auto pr-0.5" role="list">
                {queuedQuestions.map((item, idx) => {
                  const convTitle =
                    conversations.find((c) => c.id === item.conversationId)?.title ??
                    'Conversa';
                  const isEditingThis = editingQueueId === item.id;
                  return (
                    <li
                      key={item.id}
                      className="rounded-lg border border-slate-200 bg-white p-3 space-y-2"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                        <div className="flex flex-wrap items-center gap-1.5 text-slate-500 tabular-nums">
                          <span className="font-semibold text-slate-800">#{idx + 1}</span>
                          <span aria-hidden="true">·</span>
                          <span className="truncate max-w-[180px]">{convTitle}</span>
                          <span aria-hidden="true">·</span>
                          <span
                            className={`font-semibold ${
                              item.status === 'respondida'
                                ? 'text-emerald-700'
                                : item.status === 'respondendo'
                                  ? 'text-blue-700'
                                  : item.status === 'erro'
                                    ? 'text-red-700'
                                    : 'text-amber-700'
                            }`}
                          >
                            {item.status === 'respondida'
                              ? 'Respondida pela IA'
                              : item.status === 'respondendo'
                                ? 'IA respondendo...'
                                : item.status === 'erro'
                                  ? 'Erro ao responder'
                                  : 'Pendente'}
                          </span>
                        </div>

                        <div className="flex items-center gap-1.5">
                          {item.status !== 'respondendo' && (
                            <button
                              type="button"
                              disabled={isLoading || isProcessingQueue}
                              onClick={() => onRunSingleQueuedQuestion(item.id)}
                              className="inline-flex min-h-[30px] items-center gap-1 rounded-md bg-blue-700 px-2.5 text-[11px] font-semibold text-white hover:bg-blue-800 disabled:bg-slate-300"
                            >
                              <Send className="h-3 w-3" aria-hidden="true" />
                              <span>
                                {item.status === 'respondida' ? 'Perguntar Novamente' : 'IA Responder'}
                              </span>
                            </button>
                          )}

                          {item.status === 'respondida' && (
                            <button
                              type="button"
                              onClick={() => {
                                onSelectConversation(item.conversationId);
                                onClose();
                              }}
                              className="inline-flex min-h-[30px] items-center rounded-md border border-slate-200 bg-slate-50 px-2.5 text-[11px] font-medium text-slate-800 hover:bg-slate-100"
                            >
                              Ver na Conversa
                            </button>
                          )}

                          {item.status !== 'respondendo' && (
                            <>
                              <button
                                type="button"
                                onClick={() => {
                                  setEditingQueueId(item.id);
                                  setEditingQueueText(item.question);
                                }}
                                aria-label="Editar pergunta"
                                className="flex h-7 w-7 items-center justify-center rounded border border-slate-200 bg-white text-slate-500 hover:bg-slate-100"
                              >
                                <Edit3 className="h-3 w-3" aria-hidden="true" />
                              </button>
                              <button
                                type="button"
                                onClick={() => onRemoveQueuedQuestion(item.id)}
                                aria-label="Remover pergunta"
                                className="flex h-7 w-7 items-center justify-center rounded border border-slate-200 bg-white text-slate-400 hover:bg-red-50 hover:text-red-600"
                              >
                                <Trash2 className="h-3 w-3" aria-hidden="true" />
                              </button>
                            </>
                          )}
                        </div>
                      </div>

                      {isEditingThis ? (
                        <div className="flex gap-1.5">
                          <input
                            type="text"
                            autoFocus
                            value={editingQueueText}
                            onChange={(e) => setEditingQueueText(e.target.value)}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter') {
                                e.preventDefault();
                                handleSaveQueueEdit(item.id);
                              } else if (e.key === 'Escape') {
                                setEditingQueueId(null);
                              }
                            }}
                            className="flex-1 min-h-[34px] rounded-md border border-blue-400 px-2.5 text-xs text-slate-900 focus:outline-none"
                          />
                          <button
                            type="button"
                            onClick={() => handleSaveQueueEdit(item.id)}
                            className="inline-flex min-h-[34px] items-center gap-1 rounded-md bg-slate-900 px-2.5 text-xs font-semibold text-white"
                          >
                            Salvar
                          </button>
                        </div>
                      ) : (
                        <p className="text-xs text-slate-900 font-medium whitespace-pre-wrap">
                          {item.question}
                        </p>
                      )}

                      {item.answerPreview && (
                        <div className="rounded-md border border-emerald-200 bg-emerald-50/50 px-2.5 py-2 text-xs text-slate-700 line-clamp-2">
                          <strong className="text-emerald-900">Resposta da IA: </strong>
                          {item.answerPreview}
                        </div>
                      )}
                      {item.error && (
                        <div className="rounded-md border border-red-200 bg-red-50 px-2.5 py-1.5 text-xs text-red-800">
                          {item.error}
                        </div>
                      )}
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        )}

        {subTab === 'comunicar' && (
          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600">
              <span>
                Mensagens abertas na aba <strong>Comunicar</strong> que você pode enviar diretamente para a IAI Magnos elaborar respostas completas.
              </span>
              <select
                value={effectiveTargetConvId}
                onChange={(e) => setTargetQueueConvId(e.target.value)}
                aria-label="Conversa de destino"
                className="min-h-[34px] max-w-[230px] rounded-md border border-slate-200 bg-white px-2.5 text-xs text-slate-800 focus:border-blue-600 focus:outline-none"
              >
                {conversations.map((c) => (
                  <option key={c.id} value={c.id}>
                    Destino: {c.title}
                  </option>
                ))}
              </select>
            </div>

            {activeCommQuestions.length === 0 ? (
              <div className="rounded-lg border border-dashed border-slate-200 bg-slate-50 px-4 py-6 text-center text-xs text-slate-500">
                Não há mensagens ativas na aba Comunicar no momento.
              </div>
            ) : (
              <ul className="space-y-2 max-h-[320px] overflow-y-auto pr-0.5" role="list">
                {activeCommQuestions.map((msg) => {
                  const areaLabel =
                    COMMUNICATION_AREAS.find((a) => a.id === msg.area)?.label ?? msg.area;
                  return (
                    <li
                      key={msg.id}
                      className="rounded-lg border border-slate-200 bg-white p-3 space-y-2"
                    >
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <div className="min-w-0 space-y-0.5">
                          <div className="text-[11px] text-slate-500 tabular-nums">
                            <span className="font-semibold text-blue-800">{areaLabel}</span> ·{' '}
                            <span className="font-medium text-slate-800">{msg.authorName}</span>
                            {msg.regionLabel ? ` · ${msg.regionLabel}` : ''} ·{' '}
                            {formatShortDateTime(msg.createdAt)}
                          </div>
                          <div className="text-xs font-semibold text-slate-900">{msg.subject}</div>
                        </div>

                        <button
                          type="button"
                          disabled={isLoading || isProcessingQueue || !effectiveTargetConvId}
                          onClick={() => {
                            if (effectiveTargetConvId) {
                              onAskAiAboutCommMessage(msg, effectiveTargetConvId);
                              onClose();
                            }
                          }}
                          className="inline-flex min-h-[32px] items-center gap-1.5 rounded-md bg-blue-700 px-3 text-[11px] font-semibold text-white hover:bg-blue-800 disabled:bg-slate-300 shrink-0"
                        >
                          <Sparkles className="h-3 w-3" aria-hidden="true" />
                          <span>IA Responder</span>
                        </button>
                      </div>
                      <p className="text-xs text-slate-600 line-clamp-2">{msg.message}</p>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        )}
      </div>
    </section>
  );
}
