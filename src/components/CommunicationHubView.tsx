import {
  Accessibility,
  ArrowUpRight,
  Building2,
  Check,
  Copy,
  ExternalLink,
  Landmark,
  MapPin,
  MessageCircle,
  MessageSquare,
  Palette,
  Phone,
  Plus,
  Radio,
  Search,
  Send,
  Sparkles,
  Trash2,
  UserCheck,
  Users,
  X,
} from 'lucide-react';
import { useEffect, useMemo, useState, type FormEvent } from 'react';
import {
  COMMUNICATION_AREAS,
  SENDER_ROLE_LABELS,
  deleteCommunicationReplyRemote,
  loadMySavedWhatsapp,
  publishCommunicationReplyRemote,
  sanitizeWhatsappForStorage,
  saveMySavedWhatsapp,
  subscribeCommunicationReplies,
} from '../services/communicationService';
import type {
  AccountType,
  CommunicationArea,
  CommunicationComposerPrefill,
  CommunicationMessage,
  CommunicationReply,
  CommunicationSenderRole,
} from '../types';
import { parseApiJsonResponse } from '../utils/apiResponse';
import { buildWhatsappUrl, formatWhatsappDisplay } from '../utils/whatsapp';
import type { AuthModalMode } from './AuthModal';

interface CommunicationHubViewProps {
  authUid: string | null;
  authorName: string;
  accountType?: AccountType;
  referenceRegion: string;
  detectedRegionLabel?: string | null;
  activeSurface?: 'site' | 'mobile';
  messages: CommunicationMessage[];
  localRepliesMap: Record<string, CommunicationReply[]>;
  prefill: CommunicationComposerPrefill | null;
  onClearPrefill: () => void;
  onPublishMessage: (input: {
    senderRole: CommunicationSenderRole;
    area: CommunicationArea;
    subject: string;
    message: string;
    whatsappPhone?: string;
    allowPeerWhatsapp: boolean;
    regionLabel?: string;
    referenceTab?: string;
  }) => Promise<void>;
  onCloseMessage: (messageId: string) => void;
  onDeleteMessage: (messageId: string) => void;
  onAddLocalReply: (
    messageId: string,
    reply: Omit<CommunicationReply, 'id' | 'createdAt'>
  ) => void;
  onDeleteLocalReply: (messageId: string, replyId: string) => void;
  onOpenTargetAreaTab: (area: CommunicationArea) => void;
  onOpenAuthModal: (mode: AuthModalMode) => void;
  onAskAiAboutMessage?: (msg: CommunicationMessage) => void;
}

const AREA_ICONS = {
  empresa: Building2,
  rede: Radio,
  mapa: MapPin,
  atividades: Accessibility,
  orgaos: Landmark,
  cultura: Palette,
} as const;

function formatDateTime(iso: string): string {
  try {
    return new Date(iso).toLocaleString('pt-BR', {
      day: '2-digit',
      month: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return iso;
  }
}

interface ThreadRepliesProps {
  msg: CommunicationMessage;
  authUid: string | null;
  defaultAuthorName: string;
  defaultRole: CommunicationSenderRole;
  defaultWhatsapp: string;
  localReplies: CommunicationReply[];
  onAddLocalReply: (
    messageId: string,
    reply: Omit<CommunicationReply, 'id' | 'createdAt'>
  ) => void;
  onDeleteLocalReply: (messageId: string, replyId: string) => void;
}

function CommunicationThreadReplies({
  msg,
  authUid,
  defaultAuthorName,
  defaultRole,
  defaultWhatsapp,
  localReplies,
  onAddLocalReply,
  onDeleteLocalReply,
}: ThreadRepliesProps) {
  const isLocalRecord = msg.authorId === 'local' || !authUid;
  const [remoteReplies, setRemoteReplies] = useState<CommunicationReply[]>([]);
  const [replyText, setReplyText] = useState('');
  const [replyWhatsapp, setReplyWhatsapp] = useState(defaultWhatsapp);
  const [replyRole, setReplyRole] = useState<CommunicationSenderRole>(defaultRole);
  const [sending, setSending] = useState(false);
  const [aiDrafting, setAiDrafting] = useState(false);
  const [aiDraftedNotice, setAiDraftedNotice] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setReplyWhatsapp(defaultWhatsapp);
  }, [defaultWhatsapp]);

  useEffect(() => {
    if (!authUid || msg.authorId === 'local') {
      setRemoteReplies([]);
      return;
    }
    const unsub = subscribeCommunicationReplies(
      msg.id,
      (items) => setRemoteReplies(items),
      (err) => setError(err.message)
    );
    return () => unsub();
  }, [authUid, msg.id, msg.authorId]);

  const replies = isLocalRecord ? localReplies : remoteReplies;

  const handleSendReply = async (e: FormEvent) => {
    e.preventDefault();
    const cleanText = replyText.trim();
    if (!cleanText) return;
    setError(null);

    const { cleanPhone, error: phoneErr } = sanitizeWhatsappForStorage(replyWhatsapp);
    if (phoneErr) {
      setError(phoneErr);
      return;
    }
    if (replyWhatsapp.trim()) {
      saveMySavedWhatsapp(replyWhatsapp.trim());
    }

    setSending(true);
    try {
      if (authUid && msg.authorId !== 'local') {
        await publishCommunicationReplyRemote({
          messageId: msg.id,
          authorId: authUid,
          authorName: defaultAuthorName,
          senderRole: replyRole,
          replyText: cleanText,
          whatsappPhone: cleanPhone,
        });
      } else {
        onAddLocalReply(msg.id, {
          messageId: msg.id,
          authorId: 'local',
          authorName: defaultAuthorName,
          senderRole: replyRole,
          replyText: cleanText,
          whatsappPhone: cleanPhone,
          visibility: 'comunidade_iai',
        });
      }
      setReplyText('');
      setAiDraftedNotice(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Não foi possível enviar a resposta.');
    } finally {
      setSending(false);
    }
  };

  const handleDraftWithAi = async () => {
    if (aiDrafting) return;
    setError(null);
    setAiDraftedNotice(false);
    setAiDrafting(true);
    try {
      const areaLabel =
        COMMUNICATION_AREAS.find((a) => a.id === msg.area)?.label ?? msg.area;
      const historyContext =
        replies.length > 0
          ? `\nRespostas anteriores no tópico:\n${replies
              .slice(-4)
              .map((r) => `- ${r.authorName} (${SENDER_ROLE_LABELS[r.senderRole]}): ${r.replyText}`)
              .join('\n')}`
          : '';
      const prompt = [
        `Elabore uma resposta direta, educada e objetiva (máximo 520 caracteres, em português do Brasil, sem markdown ou asteriscos) para responder a este tópico da área "${areaLabel}"${
          msg.regionLabel ? ` na região ${msg.regionLabel}` : ''
        }:`,
        `Assunto: ${msg.subject}`,
        `Pergunta/Mensagem de ${msg.authorName} (${SENDER_ROLE_LABELS[msg.senderRole]}): "${msg.message}"`,
        historyContext,
        'Responda como um atendente/participante prestativo da IAI Magnos, orientando o próximo passo prático.',
      ]
        .filter(Boolean)
        .join('\n');

      const res = await fetch('/api/interaction', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          input: prompt,
          thinkingLevel: 'low',
          structuredMode: 'padrao',
          systemInstruction:
            'Você é a IAI Magnos auxiliando a responder perguntas de clientes e participantes em canais de comunicação por área. Seja claro, prático, factual e respeite o limite máximo de 520 caracteres.',
        }),
      });
      const data = await parseApiJsonResponse<{ outputText?: string }>(
        res,
        'Não foi possível gerar a resposta com a IA.'
      );
      const drafted = (data.outputText ?? '').trim().slice(0, 600);
      if (!drafted) {
        throw new Error('A IA retornou uma resposta vazia.');
      }
      setReplyText(drafted);
      setAiDraftedNotice(true);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Não foi possível gerar a resposta com a IAI Magnos.'
      );
    } finally {
      setAiDrafting(false);
    }
  };

  return (
    <div className="mt-4 border-t border-slate-100 pt-3.5 space-y-3">
      {replies.length === 0 ? (
        <p className="text-xs text-slate-500">
          Nenhuma resposta registrada ainda neste canal. Envie uma resposta abaixo ou converse pelo WhatsApp.
        </p>
      ) : (
        <div className="space-y-2">
          {replies.map((rep) => {
            const isOwner = authUid ? rep.authorId === authUid : rep.authorId === 'local';
            const repWhatsappUrl = rep.whatsappPhone
              ? buildWhatsappUrl(
                  rep.whatsappPhone,
                  `Olá ${rep.authorName}! Vi sua resposta em "${msg.subject}" no IAI Magnos.`
                )
              : null;
            return (
              <div
                key={rep.id}
                className="rounded-lg border border-slate-200 bg-slate-50/70 px-3 py-2.5 text-xs space-y-1.5"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-1.5 text-slate-600 tabular-nums">
                    <span className="font-semibold text-slate-900">{rep.authorName}</span>
                    <span aria-hidden="true">·</span>
                    <span>{SENDER_ROLE_LABELS[rep.senderRole]}</span>
                    <span aria-hidden="true">·</span>
                    <span className="text-slate-400">{formatDateTime(rep.createdAt)}</span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    {repWhatsappUrl && (
                      <a
                        href={repWhatsappUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex min-h-[28px] items-center gap-1 rounded-md border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-[11px] font-semibold text-emerald-800 hover:bg-emerald-100"
                      >
                        <MessageCircle className="h-3 w-3" aria-hidden="true" />
                        <span>WhatsApp</span>
                      </a>
                    )}
                    {isOwner && (
                      <button
                        type="button"
                        onClick={() => {
                          if (authUid && msg.authorId !== 'local') {
                            void deleteCommunicationReplyRemote(msg.id, rep.id);
                          } else {
                            onDeleteLocalReply(msg.id, rep.id);
                          }
                        }}
                        aria-label="Excluir resposta"
                        className="flex h-7 w-7 items-center justify-center rounded text-slate-400 hover:bg-white hover:text-red-600"
                      >
                        <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                    )}
                  </div>
                </div>
                <p className="text-slate-800 leading-relaxed whitespace-pre-wrap">{rep.replyText}</p>
              </div>
            );
          })}
        </div>
      )}

      {msg.status === 'ativo' && (
        <form onSubmit={(e) => void handleSendReply(e)} className="space-y-2 pt-1">
          {error && (
            <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-800">
              {error}
            </div>
          )}
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            <select
              value={replyRole}
              onChange={(e) => setReplyRole(e.target.value as CommunicationSenderRole)}
              aria-label="Seu papel nesta resposta"
              className="min-h-[38px] rounded-lg border border-slate-200 bg-white px-2.5 text-xs text-slate-800 focus:border-blue-600 focus:outline-none"
            >
              <option value="cliente">Responder como Cliente / Cidadão</option>
              <option value="empresa">Responder como Empresa</option>
              <option value="rede">Responder como Rede</option>
              <option value="instituicao">Responder como Órgão / Cultura</option>
            </select>
            <input
              type="tel"
              value={replyWhatsapp}
              onChange={(e) => setReplyWhatsapp(e.target.value)}
              placeholder="Seu WhatsApp opcional (ex.: (62) 99999-0000)"
              aria-label="Seu WhatsApp opcional para retorno"
              className="min-h-[38px] rounded-lg border border-slate-200 bg-white px-3 text-xs text-slate-900 placeholder:text-slate-400 focus:border-emerald-600 focus:outline-none"
            />
          </div>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <button
              type="button"
              disabled={aiDrafting || sending}
              onClick={() => void handleDraftWithAi()}
              className="inline-flex min-h-[34px] items-center gap-1.5 rounded-lg border border-blue-200 bg-blue-50 px-3 text-xs font-semibold text-blue-800 hover:bg-blue-100 disabled:opacity-60"
            >
              <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{aiDrafting ? 'IAI elaborando resposta...' : 'Gerar Resposta com IAI Magnos'}</span>
            </button>
            {aiDraftedNotice && (
              <span className="text-[11px] font-medium text-emerald-700">
                Resposta sugerida pela IAI — revise e clique em Responder.
              </span>
            )}
          </div>
          <div className="flex flex-col sm:flex-row gap-2">
            <textarea
              required
              rows={2}
              maxLength={600}
              value={replyText}
              onChange={(e) => {
                setReplyText(e.target.value);
                if (aiDraftedNotice) setAiDraftedNotice(false);
              }}
              placeholder="Escreva sua resposta ou gere com a IAI Magnos acima..."
              aria-label="Texto da resposta"
              className="flex-1 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none"
            />
            <button
              type="submit"
              disabled={sending || aiDrafting || !replyText.trim()}
              className="inline-flex min-h-[40px] sm:self-end items-center justify-center gap-1.5 rounded-lg bg-slate-900 px-3.5 text-xs font-semibold text-white hover:bg-slate-800 disabled:bg-slate-300 shrink-0"
            >
              <Send className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{sending ? 'Enviando...' : 'Responder'}</span>
            </button>
          </div>
        </form>
      )}
    </div>
  );
}

export function CommunicationHubView({
  authUid,
  authorName,
  accountType = 'pessoa',
  referenceRegion,
  detectedRegionLabel,
  activeSurface = 'site',
  messages,
  localRepliesMap,
  prefill,
  onClearPrefill,
  onPublishMessage,
  onCloseMessage,
  onDeleteMessage,
  onAddLocalReply,
  onDeleteLocalReply,
  onOpenTargetAreaTab,
  onOpenAuthModal,
  onAskAiAboutMessage,
}: CommunicationHubViewProps) {
  const effectiveRegion = detectedRegionLabel || referenceRegion || '';
  const defaultSenderRole: CommunicationSenderRole =
    accountType === 'empresario' ? 'empresa' : 'cliente';

  const [selectedAreaFilter, setSelectedAreaFilter] = useState<'todas' | CommunicationArea>('todas');
  const [searchQuery, setSearchQuery] = useState('');
  const [onlyWhatsappReady, setOnlyWhatsappReady] = useState(false);
  const [showComposer, setShowComposer] = useState(true);
  const [expandedMessageId, setExpandedMessageId] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const [composerArea, setComposerArea] = useState<CommunicationArea>('empresa');
  const [composerRole, setComposerRole] = useState<CommunicationSenderRole>(defaultSenderRole);
  const [subject, setSubject] = useState('');
  const [messageText, setMessageText] = useState('');
  const [regionInput, setRegionInput] = useState(effectiveRegion);
  const [whatsappInput, setWhatsappInput] = useState(loadMySavedWhatsapp);
  const [allowPeerWhatsapp, setAllowPeerWhatsapp] = useState(() =>
    Boolean(loadMySavedWhatsapp().trim())
  );
  const [referenceTabLabel, setReferenceTabLabel] = useState<string | undefined>(undefined);
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [formSuccess, setFormSuccess] = useState<string | null>(null);

  useEffect(() => {
    if (!prefill) return;
    if (prefill.area) {
      setComposerArea(prefill.area);
      setSelectedAreaFilter(prefill.area);
    }
    if (prefill.subject) setSubject(prefill.subject);
    if (prefill.message) setMessageText(prefill.message);
    if (prefill.regionLabel) setRegionInput(prefill.regionLabel);
    if (prefill.whatsappPhone) {
      setWhatsappInput(prefill.whatsappPhone);
      setAllowPeerWhatsapp(true);
    }
    setReferenceTabLabel(prefill.referenceTab);
    setShowComposer(true);
    onClearPrefill();
  }, [prefill, onClearPrefill]);

  useEffect(() => {
    if (!regionInput && effectiveRegion) {
      setRegionInput(effectiveRegion);
    }
  }, [effectiveRegion, regionInput]);

  const activeAreaMeta = useMemo(
    () =>
      selectedAreaFilter === 'todas'
        ? null
        : COMMUNICATION_AREAS.find((a) => a.id === selectedAreaFilter) ?? null,
    [selectedAreaFilter]
  );

  const composerAreaMeta = useMemo(
    () => COMMUNICATION_AREAS.find((a) => a.id === composerArea) ?? COMMUNICATION_AREAS[0],
    [composerArea]
  );

  const areaCounts = useMemo(() => {
    const map: Record<CommunicationArea, number> = {
      empresa: 0,
      rede: 0,
      mapa: 0,
      atividades: 0,
      orgaos: 0,
      cultura: 0,
    };
    for (const item of messages) {
      if (item.status === 'ativo') {
        map[item.area] += 1;
      }
    }
    return map;
  }, [messages]);

  const peerWhatsappContacts = useMemo(() => {
    const seen = new Set<string>();
    const list: Array<{
      id: string;
      authorName: string;
      senderRole: CommunicationSenderRole;
      area: CommunicationArea;
      subject: string;
      whatsappPhone: string;
      whatsappUrl: string;
      regionLabel?: string;
    }> = [];

    for (const item of messages) {
      if (item.status !== 'ativo' || !item.allowPeerWhatsapp || !item.whatsappPhone) continue;
      if (selectedAreaFilter !== 'todas' && item.area !== selectedAreaFilter) continue;
      const url = buildWhatsappUrl(
        item.whatsappPhone,
        `Olá ${item.authorName}! Vi sua mensagem na área ${
          COMMUNICATION_AREAS.find((a) => a.id === item.area)?.shortLabel ?? item.area
        } do IAI Magnos ("${item.subject}"). Podemos conversar por aqui?`
      );
      if (!url) continue;
      const dedupeKey = `${item.authorName.toLowerCase()}::${item.whatsappPhone}`;
      if (seen.has(dedupeKey)) continue;
      seen.add(dedupeKey);
      list.push({
        id: item.id,
        authorName: item.authorName,
        senderRole: item.senderRole,
        area: item.area,
        subject: item.subject,
        whatsappPhone: item.whatsappPhone,
        whatsappUrl: url,
        regionLabel: item.regionLabel,
      });
    }
    return list;
  }, [messages, selectedAreaFilter]);

  const filteredMessages = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return messages.filter((item) => {
      if (selectedAreaFilter !== 'todas' && item.area !== selectedAreaFilter) return false;
      if (onlyWhatsappReady && !buildWhatsappUrl(item.whatsappPhone)) return false;
      if (!q) return true;
      return (
        item.subject.toLowerCase().includes(q) ||
        item.message.toLowerCase().includes(q) ||
        item.authorName.toLowerCase().includes(q) ||
        (item.regionLabel ?? '').toLowerCase().includes(q)
      );
    });
  }, [messages, selectedAreaFilter, onlyWhatsappReady, searchQuery]);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setFormError(null);
    setFormSuccess(null);

    const trimmedSubject = subject.trim();
    const trimmedMessage = messageText.trim();
    if (trimmedSubject.length < 2) {
      setFormError('Informe um assunto ou nome da entidade/destino (mínimo 2 caracteres).');
      return;
    }
    if (trimmedMessage.length < 3) {
      setFormError('Escreva sua mensagem com pelo menos 3 caracteres.');
      return;
    }

    const { cleanPhone, error: phoneErr } = sanitizeWhatsappForStorage(whatsappInput);
    if (phoneErr) {
      setFormError(phoneErr);
      return;
    }
    if (allowPeerWhatsapp && !cleanPhone) {
      setFormError(
        'Digite seu número de WhatsApp com DDD para que clientes e responsáveis falem com você.'
      );
      return;
    }

    if (whatsappInput.trim()) {
      saveMySavedWhatsapp(whatsappInput.trim());
    }

    setSubmitting(true);
    try {
      await onPublishMessage({
        senderRole: composerRole,
        area: composerArea,
        subject: trimmedSubject,
        message: trimmedMessage,
        whatsappPhone: cleanPhone,
        allowPeerWhatsapp: Boolean(allowPeerWhatsapp && cleanPhone),
        regionLabel: regionInput.trim() || undefined,
        referenceTab: referenceTabLabel,
      });
      setSubject('');
      setMessageText('');
      setReferenceTabLabel(undefined);
      setSelectedAreaFilter(composerArea);
      setFormSuccess(
        cleanPhone && allowPeerWhatsapp
          ? 'Mensagem publicada na área e WhatsApp liberado para contato direto entre participantes.'
          : 'Mensagem publicada na área selecionada.'
      );
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Não foi possível publicar sua mensagem.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleCopyPhone = async (id: string, phone: string) => {
    try {
      await navigator.clipboard.writeText(phone);
      setCopiedId(id);
      window.setTimeout(() => {
        setCopiedId((prev) => (prev === id ? null : prev));
      }, 1600);
    } catch {
      // Ignore clipboard restriction
    }
  };

  return (
    <div
      className={`h-full overflow-y-auto bg-slate-50 ${
        activeSurface === 'mobile' ? 'px-3.5 py-4' : 'px-4 py-6 sm:px-8 sm:py-8'
      }`}
    >
      <div className="mx-auto max-w-5xl space-y-6">
        {/* Cabeçalho */}
        <header className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-200 pb-5">
          <div>
            <h1 className="text-xl sm:text-2xl font-semibold tracking-tight text-slate-900">
              Central de Comunicação por Área & WhatsApp
            </h1>
            <p className="mt-1 text-sm text-slate-500">
              Converse com Empresas, Rede, Mapa, Atividades, Órgãos Públicos e Cultura — e entre clientes pelo WhatsApp.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {activeAreaMeta && (
              <button
                type="button"
                onClick={() => onOpenTargetAreaTab(activeAreaMeta.id)}
                className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3.5 text-xs font-semibold text-slate-800 hover:bg-slate-50 whitespace-nowrap"
              >
                <span>{activeAreaMeta.targetTabLabel}</span>
                <ArrowUpRight className="h-3.5 w-3.5 text-blue-700" aria-hidden="true" />
              </button>
            )}
            <button
              type="button"
              onClick={() => setShowComposer((prev) => !prev)}
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg bg-slate-900 px-4 text-xs font-semibold text-white hover:bg-slate-800 whitespace-nowrap"
            >
              {showComposer ? (
                <>
                  <X className="h-4 w-4" aria-hidden="true" />
                  <span>Ocultar Envio</span>
                </>
              ) : (
                <>
                  <Plus className="h-4 w-4" aria-hidden="true" />
                  <span>Nova Mensagem na Área</span>
                </>
              )}
            </button>
          </div>
        </header>

        {!authUid && (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs text-amber-950">
            <span>
              Sessão local ativa: suas mensagens e respostas ficam salvas neste dispositivo. Entre com sua conta IA para sincronizar com outros clientes em tempo real.
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => onOpenAuthModal('login')}
                className="min-h-[34px] rounded-lg border border-amber-300 bg-white px-3 font-semibold text-amber-950 hover:bg-amber-100"
              >
                Entrar
              </button>
              <button
                type="button"
                onClick={() => onOpenAuthModal('register')}
                className="min-h-[34px] rounded-lg bg-slate-900 px-3 font-semibold text-white hover:bg-slate-800"
              >
                Criar Conta IA
              </button>
            </div>
          </div>
        )}

        {/* Navegação entre as 6 Áreas */}
        <section aria-label="Áreas de comunicação" className="space-y-2.5">
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => setSelectedAreaFilter('todas')}
              className={`inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border px-3 text-xs font-semibold transition-colors tabular-nums ${
                selectedAreaFilter === 'todas'
                  ? 'border-slate-900 bg-slate-900 text-white'
                  : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-100'
              }`}
            >
              <span>Todas as Áreas ({messages.filter((m) => m.status === 'ativo').length})</span>
            </button>

            {COMMUNICATION_AREAS.map((area) => {
              const Icon = AREA_ICONS[area.id];
              const isSelected = selectedAreaFilter === area.id;
              return (
                <button
                  key={area.id}
                  type="button"
                  onClick={() => {
                    setSelectedAreaFilter(area.id);
                    setComposerArea(area.id);
                  }}
                  className={`inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border px-3 text-xs font-semibold transition-colors tabular-nums ${
                    isSelected
                      ? 'border-blue-700 bg-blue-50 text-blue-800'
                      : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-100'
                  }`}
                >
                  <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  <span>
                    {area.shortLabel} ({areaCounts[area.id]})
                  </span>
                </button>
              );
            })}
          </div>

          {activeAreaMeta && (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-white px-4 py-3 text-xs text-slate-600">
              <span>
                <strong className="font-semibold text-slate-900">{activeAreaMeta.label}:</strong>{' '}
                {activeAreaMeta.description}
              </span>
              <button
                type="button"
                onClick={() => onOpenTargetAreaTab(activeAreaMeta.id)}
                className="font-semibold text-blue-700 hover:underline whitespace-nowrap"
              >
                {activeAreaMeta.targetTabLabel}
              </button>
            </div>
          )}
        </section>

        {/* Diretório WhatsApp Entre Clientes & Participantes */}
        <section className="rounded-xl border border-slate-200 bg-white p-4 sm:p-5 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-semibold text-slate-900 flex items-center gap-1.5">
                <MessageCircle className="h-4 w-4 text-emerald-700" aria-hidden="true" />
                <span>Conversar entre Clientes e Áreas via WhatsApp</span>
              </h2>
              <p className="mt-0.5 text-xs text-slate-500">
                Participantes e responsáveis que optaram por liberar contato direto para conversa no WhatsApp.
              </p>
            </div>
            <span className="text-xs font-medium text-slate-500 tabular-nums">
              {peerWhatsappContacts.length}{' '}
              {peerWhatsappContacts.length === 1 ? 'contato disponível' : 'contatos disponíveis'}
            </span>
          </div>

          {peerWhatsappContacts.length === 0 ? (
            <div className="rounded-lg border border-dashed border-slate-200 bg-slate-50 px-4 py-3 text-xs text-slate-600">
              Nenhum contato WhatsApp liberado nesta seleção ainda. Publique uma mensagem abaixo marcando a opção de conversar via WhatsApp para aparecer aqui para outros clientes.
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
              {peerWhatsappContacts.map((contact) => {
                const areaLabel =
                  COMMUNICATION_AREAS.find((a) => a.id === contact.area)?.shortLabel ?? contact.area;
                return (
                  <div
                    key={contact.id}
                    className="flex flex-col justify-between rounded-lg border border-slate-200 bg-slate-50/70 p-3 space-y-2"
                  >
                    <div className="space-y-0.5 min-w-0">
                      <div className="truncate text-xs font-semibold text-slate-900">
                        {contact.authorName}
                      </div>
                      <div className="text-[11px] text-slate-500 truncate">
                        {areaLabel} · {SENDER_ROLE_LABELS[contact.senderRole]}
                      </div>
                      <div className="text-[11px] text-slate-600 truncate" title={contact.subject}>
                        {contact.subject}
                      </div>
                      {contact.regionLabel && (
                        <div className="text-[11px] text-slate-400 truncate">
                          {contact.regionLabel}
                        </div>
                      )}
                    </div>

                    <div className="flex items-center gap-1.5 pt-1">
                      <a
                        href={contact.whatsappUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="flex-1 inline-flex min-h-[34px] items-center justify-center gap-1.5 rounded-lg bg-emerald-700 px-3 text-xs font-semibold text-white hover:bg-emerald-800 whitespace-nowrap"
                      >
                        <MessageCircle className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Conversar no WhatsApp</span>
                        <ExternalLink className="h-3 w-3" aria-hidden="true" />
                      </a>
                      <button
                        type="button"
                        onClick={() => void handleCopyPhone(`dir-${contact.id}`, contact.whatsappPhone)}
                        aria-label={`Copiar WhatsApp de ${contact.authorName}`}
                        className="flex h-[34px] w-[34px] items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 hover:bg-slate-100"
                      >
                        {copiedId === `dir-${contact.id}` ? (
                          <Check className="h-3.5 w-3.5 text-emerald-700" aria-hidden="true" />
                        ) : (
                          <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                        )}
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>

        {/* Formulário de Envio para qualquer uma das 6 Áreas */}
        {showComposer && (
          <form
            onSubmit={(e) => void handleSubmit(e)}
            className="rounded-xl border border-slate-200 bg-white p-5 space-y-4"
          >
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
              <div>
                <h2 className="text-sm font-semibold text-slate-900">
                  Enviar Comunicação para a Área & Liberar WhatsApp
                </h2>
                <p className="text-xs text-slate-500">
                  Escolha a área de destino e, se quiser conversar direto entre clientes ou responsáveis, informe seu WhatsApp.
                </p>
              </div>
              <span className="text-xs font-medium text-slate-500">
                Emissor: <strong className="text-slate-800">{authorName}</strong>
              </span>
            </div>

            {formError && (
              <div
                role="alert"
                className="rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-red-900"
              >
                {formError}
              </div>
            )}

            {formSuccess && (
              <div
                role="status"
                className="flex items-center justify-between gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-xs text-emerald-900"
              >
                <span>{formSuccess}</span>
                <button
                  type="button"
                  onClick={() => setFormSuccess(null)}
                  className="text-emerald-800 hover:text-emerald-950"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
            )}

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Área de Destino *
                </label>
                <select
                  value={composerArea}
                  onChange={(e) => setComposerArea(e.target.value as CommunicationArea)}
                  className="w-full min-h-[40px] rounded-lg border border-slate-200 bg-slate-50 px-3 text-sm text-slate-900 focus:border-blue-600 focus:bg-white focus:outline-none"
                >
                  {COMMUNICATION_AREAS.map((area) => (
                    <option key={area.id} value={area.id}>
                      {area.label}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Você está falando como *
                </label>
                <select
                  value={composerRole}
                  onChange={(e) => setComposerRole(e.target.value as CommunicationSenderRole)}
                  className="w-full min-h-[40px] rounded-lg border border-slate-200 bg-slate-50 px-3 text-sm text-slate-900 focus:border-blue-600 focus:bg-white focus:outline-none"
                >
                  <option value="cliente">Cliente / Cidadão</option>
                  <option value="empresa">Empresa / Fornecedor</option>
                  <option value="rede">Participante da Rede</option>
                  <option value="instituicao">Órgão Público / Espaço Cultural</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Assunto, Empresa, Ponto ou Órgão *
                </label>
                <input
                  type="text"
                  required
                  minLength={2}
                  maxLength={140}
                  value={subject}
                  onChange={(e) => setSubject(e.target.value)}
                  placeholder="Ex.: Logística Sul, CRAS Centro, Exposição Museu..."
                  className="w-full min-h-[40px] rounded-lg border border-slate-200 bg-slate-50 px-3 text-sm text-slate-900 focus:border-blue-600 focus:bg-white focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Cidade / Região
                </label>
                <input
                  type="text"
                  maxLength={120}
                  value={regionInput}
                  onChange={(e) => setRegionInput(e.target.value)}
                  placeholder="Ex.: Goiânia, GO"
                  className="w-full min-h-[40px] rounded-lg border border-slate-200 bg-slate-50 px-3 text-sm text-slate-900 focus:border-blue-600 focus:bg-white focus:outline-none"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Mensagem para a Área / Clientes *
              </label>
              <textarea
                required
                rows={3}
                minLength={3}
                maxLength={1000}
                value={messageText}
                onChange={(e) => setMessageText(e.target.value)}
                placeholder={composerAreaMeta.defaultPlaceholder}
                className="w-full rounded-lg border border-slate-200 bg-slate-50 p-3 text-sm text-slate-900 focus:border-blue-600 focus:bg-white focus:outline-none"
              />
            </div>

            <div className="rounded-lg border border-emerald-200 bg-emerald-50/50 p-3.5 space-y-2.5">
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 sm:items-center">
                <div>
                  <label className="block text-xs font-semibold text-emerald-950 mb-1">
                    Seu WhatsApp para conversar (opcional)
                  </label>
                  <input
                    type="tel"
                    value={whatsappInput}
                    onChange={(e) => {
                      const val = e.target.value;
                      setWhatsappInput(val);
                      if (val.trim() && !allowPeerWhatsapp) {
                        setAllowPeerWhatsapp(true);
                      }
                    }}
                    placeholder="Ex.: (62) 99999-0000"
                    className="w-full min-h-[38px] rounded-lg border border-emerald-200 bg-white px-3 text-sm text-slate-900 focus:border-emerald-600 focus:outline-none"
                  />
                </div>
                <label className="inline-flex items-start gap-2 pt-1 sm:pt-5 text-xs text-emerald-950 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={allowPeerWhatsapp}
                    onChange={(e) => setAllowPeerWhatsapp(e.target.checked)}
                    className="mt-0.5 rounded border-emerald-300 text-emerald-700"
                  />
                  <span>
                    Autorizo outros clientes e representantes desta área a me chamarem direto no WhatsApp.
                  </span>
                </label>
              </div>
              {whatsappInput.trim() && formatWhatsappDisplay(whatsappInput) && (
                <div className="text-[11px] text-emerald-900 tabular-nums">
                  Link direto pronto: {formatWhatsappDisplay(whatsappInput)}
                </div>
              )}
            </div>

            <div className="flex justify-end gap-2">
              <button
                type="submit"
                disabled={submitting}
                className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg bg-blue-700 px-5 text-xs font-semibold text-white hover:bg-blue-800 disabled:opacity-60"
              >
                <Send className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{submitting ? 'Publicando...' : `Enviar para ${composerAreaMeta.label}`}</span>
              </button>
            </div>
          </form>
        )}

        {/* Mural de Comunicações e Conversas */}
        <section className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-sm font-semibold text-slate-900 tabular-nums">
              Canais Ativos ({filteredMessages.length})
            </h2>

            <div className="flex flex-wrap items-center gap-2">
              <label className="inline-flex min-h-[38px] items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 text-xs font-medium text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={onlyWhatsappReady}
                  onChange={(e) => setOnlyWhatsappReady(e.target.checked)}
                  className="rounded border-emerald-300 text-emerald-700"
                />
                <span>Somente com WhatsApp</span>
              </label>

              <div className="relative w-full sm:w-64">
                <Search
                  className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-slate-400"
                  aria-hidden="true"
                />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Buscar assunto, pessoa ou cidade..."
                  className="w-full min-h-[38px] rounded-lg border border-slate-200 bg-white pl-9 pr-3 text-xs text-slate-900 focus:border-blue-600 focus:outline-none"
                />
              </div>
            </div>
          </div>

          {filteredMessages.length === 0 ? (
            <div className="rounded-xl border border-slate-200 bg-white px-6 py-10 text-center space-y-2">
              <Users className="mx-auto h-6 w-6 text-slate-400" aria-hidden="true" />
              <div className="text-sm font-semibold text-slate-800">
                Nenhuma mensagem nesta área ainda
              </div>
              <p className="text-xs text-slate-500 max-w-md mx-auto">
                Envie a primeira mensagem acima escolhendo a área desejada (Empresas, Rede, Mapa, Atividades, Órgãos ou Cultura) e informe seu WhatsApp para conversar diretamente.
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              {filteredMessages.map((item) => {
                const areaMeta =
                  COMMUNICATION_AREAS.find((a) => a.id === item.area) ?? COMMUNICATION_AREAS[0];
                const AreaIcon = AREA_ICONS[item.area];
                const isMine = authUid ? item.authorId === authUid : item.authorId === 'local';
                const isExpanded = expandedMessageId === item.id;
                const whatsappUrl = buildWhatsappUrl(
                  item.whatsappPhone,
                  `Olá ${item.authorName}! Vi seu contato na área ${areaMeta.label} do IAI Magnos sobre "${item.subject}".`
                );

                return (
                  <article
                    key={item.id}
                    className={`rounded-xl border bg-white p-4 sm:p-5 ${
                      item.status === 'encerrado'
                        ? 'border-slate-200 bg-slate-50 opacity-85'
                        : 'border-slate-200'
                    }`}
                  >
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div className="space-y-1 min-w-0">
                        <div className="flex flex-wrap items-center gap-1.5 text-xs text-slate-500 tabular-nums">
                          <span className="inline-flex items-center gap-1 font-semibold text-blue-800">
                            <AreaIcon className="h-3.5 w-3.5" aria-hidden="true" />
                            <span>{areaMeta.label}</span>
                          </span>
                          <span aria-hidden="true">·</span>
                          <span className="font-medium text-slate-800">{item.authorName}</span>
                          <span aria-hidden="true">·</span>
                          <span>{SENDER_ROLE_LABELS[item.senderRole]}</span>
                          {item.regionLabel && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span>{item.regionLabel}</span>
                            </>
                          )}
                          <span aria-hidden="true">·</span>
                          <span>{formatDateTime(item.createdAt)}</span>
                          {item.status === 'encerrado' && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span className="font-semibold text-slate-600">Encerrado</span>
                            </>
                          )}
                        </div>

                        <h3 className="text-base font-semibold text-slate-900">{item.subject}</h3>
                      </div>

                      {item.allowPeerWhatsapp && whatsappUrl && (
                        <span className="inline-flex items-center gap-1 text-xs font-medium text-emerald-700 shrink-0">
                          <UserCheck className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>WhatsApp liberado</span>
                        </span>
                      )}
                    </div>

                    <p className="mt-2.5 text-sm text-slate-700 leading-relaxed whitespace-pre-wrap">
                      {item.message}
                    </p>

                    <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-slate-100 pt-3">
                      <button
                        type="button"
                        onClick={() =>
                          setExpandedMessageId((prev) => (prev === item.id ? null : item.id))
                        }
                        className={`inline-flex min-h-[36px] items-center gap-1.5 rounded-lg px-3 text-xs font-semibold transition-colors ${
                          isExpanded
                            ? 'bg-slate-900 text-white'
                            : 'border border-slate-200 bg-slate-50 text-slate-800 hover:bg-slate-100'
                        }`}
                      >
                        <MessageSquare className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>{isExpanded ? 'Ocultar Conversa' : 'Conversar no App'}</span>
                      </button>

                      {whatsappUrl && item.whatsappPhone && (
                        <>
                          <a
                            href={whatsappUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg bg-emerald-700 px-3 text-xs font-semibold text-white hover:bg-emerald-800"
                          >
                            <MessageCircle className="h-3.5 w-3.5" aria-hidden="true" />
                            <span>Conversar no WhatsApp</span>
                            <ExternalLink className="h-3 w-3" aria-hidden="true" />
                          </a>

                          <a
                            href={`tel:${item.whatsappPhone.replace(/[^\d+]/g, '')}`}
                            className="inline-flex min-h-[36px] items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-medium text-slate-700 hover:bg-slate-50 tabular-nums"
                          >
                            <Phone className="h-3.5 w-3.5 text-blue-700" aria-hidden="true" />
                            <span>{item.whatsappPhone}</span>
                          </a>

                          <button
                            type="button"
                            onClick={() => void handleCopyPhone(item.id, item.whatsappPhone!)}
                            aria-label="Copiar WhatsApp"
                            className="inline-flex min-h-[36px] items-center justify-center rounded-lg border border-slate-200 bg-white px-2.5 text-xs text-slate-600 hover:bg-slate-50"
                          >
                            {copiedId === item.id ? (
                              <Check className="h-3.5 w-3.5 text-emerald-700" aria-hidden="true" />
                            ) : (
                              <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                            )}
                          </button>
                        </>
                      )}

                      {onAskAiAboutMessage && (
                        <button
                          type="button"
                          onClick={() => onAskAiAboutMessage(item)}
                          className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-blue-200 bg-blue-50 px-3 text-xs font-semibold text-blue-800 hover:bg-blue-100"
                        >
                          <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>IAI Responder no Chat</span>
                        </button>
                      )}

                      <button
                        type="button"
                        onClick={() => onOpenTargetAreaTab(item.area)}
                        className="inline-flex min-h-[36px] items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-medium text-blue-700 hover:bg-blue-50"
                      >
                        <span>Ir para {areaMeta.shortLabel}</span>
                        <ArrowUpRight className="h-3 w-3" aria-hidden="true" />
                      </button>

                      {isMine && (
                        <div className="ml-auto flex items-center gap-1.5">
                          {item.status === 'ativo' && (
                            <button
                              type="button"
                              onClick={() => onCloseMessage(item.id)}
                              className="inline-flex min-h-[36px] items-center rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-medium text-slate-700 hover:bg-slate-100"
                            >
                              Encerrar
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => onDeleteMessage(item.id)}
                            aria-label={`Excluir ${item.subject}`}
                            className="inline-flex min-h-[36px] items-center justify-center rounded-lg border border-slate-200 bg-white px-2.5 text-xs text-red-600 hover:bg-red-50"
                          >
                            <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                          </button>
                        </div>
                      )}
                    </div>

                    {isExpanded && (
                      <CommunicationThreadReplies
                        msg={item}
                        authUid={authUid}
                        defaultAuthorName={authorName}
                        defaultRole={defaultSenderRole}
                        defaultWhatsapp={whatsappInput}
                        localReplies={localRepliesMap[item.id] ?? []}
                        onAddLocalReply={onAddLocalReply}
                        onDeleteLocalReply={onDeleteLocalReply}
                      />
                    )}
                  </article>
                );
              })}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
