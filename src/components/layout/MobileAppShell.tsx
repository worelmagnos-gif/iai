import {
  Accessibility,
  Briefcase,
  ChevronDown,
  ChevronLeft,
  Code2,
  Compass,
  FileText,
  Globe,
  Landmark,
  LayoutGrid,
  Lock,
  LogOut,
  MapPin,
  Menu,
  MessageCircle,
  MessageSquare,
  Monitor,
  Plus,
  Radio,
  Settings,
  ShieldCheck,
  Siren,
  Sparkles,
  Users,
  X,
} from 'lucide-react';
import { useState, type ReactNode } from 'react';
import type { WorkspaceTab } from '../../types';
import type { LegalDocTab } from '../LegalDocsView';
import { PWAInstallButton } from '../PWAInstallButton';

interface MobileAppShellProps {
  activeTab: WorkspaceTab;
  openUrgencyCount: number;
  activeUserLabel: string;
  isSignedIn: boolean;
  isDesktopPreview: boolean;
  onOpenSidebar: () => void;
  onSelectTab: (tab: WorkspaceTab) => void;
  onOpenLegal: (docTab?: LegalDocTab) => void;
  onOpenUrgencyModal: () => void;
  onOpenContactsHub: () => void;
  onNewConversation: () => void;
  onSwitchToSite: () => void;
  onLockApp: () => void;
  onExitApp: () => void;
  children: ReactNode;
}

const TAB_TITLES: Record<WorkspaceTab, string> = {
  chat: 'Conversa IAI',
  atlas: 'IAI Atlas · Maps',
  communicate: 'Comunicar & WhatsApp',
  network: 'Rede Regional',
  gps: 'Mapa GPS 20 km',
  activities: 'Atividades',
  civic_culture: 'Órgãos & Cultura',
  business: 'Empresas & Setor',
  urgency: 'Urgências',
  persona: 'Persona',
  api_rag: 'API & Agentes RAG',
  settings: 'Configurações',
  legal: 'Termos & Privacidade',
};

export function MobileAppShell({
  activeTab,
  openUrgencyCount,
  activeUserLabel,
  isSignedIn,
  isDesktopPreview,
  onOpenSidebar,
  onSelectTab,
  onOpenLegal,
  onOpenUrgencyModal,
  onOpenContactsHub,
  onNewConversation,
  onSwitchToSite,
  onLockApp,
  onExitApp,
  children,
}: MobileAppShellProps) {
  const [menuSheetOpen, setMenuSheetOpen] = useState(false);

  const isMenuModuleActive =
    activeTab === 'atlas' ||
    activeTab === 'communicate' ||
    activeTab === 'business' ||
    activeTab === 'activities' ||
    activeTab === 'civic_culture' ||
    activeTab === 'persona' ||
    activeTab === 'api_rag' ||
    activeTab === 'settings' ||
    activeTab === 'legal';

  return (
    <div className="flex h-full w-full flex-col bg-slate-100">
      {isDesktopPreview && (
        <div className="flex shrink-0 items-center justify-between gap-3 border-b border-slate-200 bg-slate-900 px-4 py-2 text-xs text-white">
          <span>Visualização da Versão Mobile (App Touch / PWA)</span>
          <button
            type="button"
            onClick={onSwitchToSite}
            className="inline-flex min-h-[30px] items-center gap-1.5 rounded-lg bg-white px-2.5 py-1 text-xs font-semibold text-slate-900 hover:bg-slate-100 whitespace-nowrap"
          >
            <Monitor className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Voltar para Versão Site</span>
          </button>
        </div>
      )}

      <div
        className={`flex flex-1 min-h-0 flex-col bg-slate-50 ${
          isDesktopPreview
            ? 'mx-auto w-full max-w-[430px] border-x border-slate-200 shadow-sm'
            : 'w-full'
        }`}
      >
        {/* Barra Superior Compacta Mobile (<= 52px) */}
        <header className="flex h-[52px] shrink-0 items-center justify-between gap-2 border-b border-slate-200 bg-white/95 px-2 backdrop-blur-md">
          <div className="flex items-center gap-0.5 shrink-0">
            {isMenuModuleActive ? (
              <button
                type="button"
                onClick={() => onSelectTab('chat')}
                aria-label="Voltar para conversa"
                className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-slate-700 hover:bg-slate-100 active:bg-slate-200 active:scale-95 transition-transform"
              >
                <ChevronLeft className="h-5 w-5" aria-hidden="true" />
              </button>
            ) : (
              <button
                type="button"
                onClick={onOpenSidebar}
                aria-label="Abrir histórico de conversas e conta"
                className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-slate-700 hover:bg-slate-100 active:bg-slate-200 active:scale-95 transition-transform"
              >
                <Menu className="h-5 w-5" aria-hidden="true" />
              </button>
            )}
          </div>

          <div className="min-w-0 flex-1 text-center">
            <div className="truncate text-sm font-semibold text-slate-900">
              {TAB_TITLES[activeTab]}
            </div>
          </div>

          <div className="flex items-center justify-end shrink-0">
            <button
              type="button"
              onClick={() => setMenuSheetOpen(true)}
              aria-label="Mais opções"
              aria-expanded={menuSheetOpen}
              className="inline-flex min-h-[40px] items-center gap-1 rounded-xl border border-slate-200 bg-slate-50 px-3 text-xs font-semibold text-slate-800 hover:bg-slate-100 active:bg-slate-200 active:scale-95 transition-all whitespace-nowrap shrink-0"
            >
              <span>Mais</span>
              <ChevronDown className="h-3.5 w-3.5 text-slate-600" aria-hidden="true" />
            </button>
          </div>
        </header>

        {/* Área Principal Rolável Mobile */}
        <main className="flex-1 min-h-0 overflow-hidden flex flex-col">{children}</main>

        {/* Barra Inferior Fixa na Zona do Polegar */}
        <nav
          aria-label="Navegação do aplicativo mobile"
          className="grid min-h-[60px] shrink-0 grid-cols-5 items-stretch border-t border-slate-200 bg-white/95 backdrop-blur-md pb-[env(safe-area-inset-bottom)]"
        >
          {(
            [
              { id: 'chat', label: 'Conversa', icon: MessageSquare },
              { id: 'gps', label: 'Mapa GPS', icon: MapPin },
              { id: 'network', label: 'Rede', icon: Radio },
              {
                id: 'urgency',
                label: openUrgencyCount > 0 ? `Urgência (${openUrgencyCount})` : 'Urgência',
                icon: Siren,
              },
            ] as const
          ).map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            const isUrg = item.id === 'urgency';
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  setMenuSheetOpen(false);
                  onSelectTab(item.id);
                }}
                className={`relative flex min-h-[54px] flex-col items-center justify-center px-1 py-1.5 active:scale-95 transition-all ${
                  active
                    ? isUrg
                      ? 'text-red-700 font-semibold'
                      : 'text-blue-700 font-semibold'
                    : isUrg && openUrgencyCount > 0
                      ? 'text-red-600'
                      : 'text-slate-500 hover:text-slate-900'
                }`}
              >
                {active && (
                  <span
                    className={`absolute top-0 inset-x-3 h-0.5 rounded-b ${
                      isUrg ? 'bg-red-600' : 'bg-blue-700'
                    }`}
                    aria-hidden="true"
                  />
                )}
                <Icon className="h-[20px] w-[20px]" aria-hidden="true" />
                <span className="mt-1 max-w-full truncate text-[10px] font-medium tracking-tight tabular-nums">
                  {item.label}
                </span>
              </button>
            );
          })}

          <button
            type="button"
            onClick={() => setMenuSheetOpen(true)}
            className={`relative flex min-h-[54px] flex-col items-center justify-center px-1 py-1.5 active:scale-95 transition-all ${
              menuSheetOpen || isMenuModuleActive
                ? 'text-blue-700 font-semibold'
                : 'text-slate-500 hover:text-slate-900'
            }`}
          >
            {(menuSheetOpen || isMenuModuleActive) && (
              <span
                className="absolute top-0 inset-x-3 h-0.5 rounded-b bg-blue-700"
                aria-hidden="true"
              />
            )}
            <LayoutGrid className="h-[20px] w-[20px]" aria-hidden="true" />
            <span className="mt-1 text-[10px] font-medium tracking-tight">Menu</span>
          </button>
        </nav>

        {/* Gaveta Inferior (Bottom Sheet) de Módulos, Versão Site e Documentos Google */}
        {menuSheetOpen && (
          <div
            className="fixed inset-0 z-50 flex items-end justify-center bg-slate-900/50 backdrop-blur-[1px]"
            role="dialog"
            aria-modal="true"
            aria-label="Menu do aplicativo mobile"
            onClick={(e) => {
              if (e.target === e.currentTarget) setMenuSheetOpen(false);
            }}
          >
            <div className="max-h-[86vh] w-full max-w-md overflow-y-auto rounded-t-3xl border-t border-slate-200 bg-white px-5 pb-7 pt-3 shadow-2xl space-y-5">
              <div className="mx-auto h-1.5 w-10 rounded-full bg-slate-300" aria-hidden="true" />

              <div className="flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <div className="text-sm font-semibold text-slate-900">
                    Menu da Versão Mobile
                  </div>
                  <div className="truncate text-xs text-slate-500">{activeUserLabel}</div>
                </div>
                <button
                  type="button"
                  onClick={() => setMenuSheetOpen(false)}
                  aria-label="Fechar menu mobile"
                  className="flex h-10 w-10 items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100"
                >
                  <X className="h-5 w-5" aria-hidden="true" />
                </button>
              </div>

              <div className="space-y-2.5">
                <div className="grid grid-cols-2 gap-2.5">
                  <button
                    type="button"
                    onClick={() => {
                      onNewConversation();
                      setMenuSheetOpen(false);
                    }}
                    className="flex min-h-[46px] items-center justify-center gap-2 rounded-xl bg-slate-900 px-3 text-xs font-semibold text-white"
                  >
                    <Plus className="h-4 w-4" aria-hidden="true" />
                    <span>Nova Conversa</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      onOpenContactsHub();
                      setMenuSheetOpen(false);
                    }}
                    className="flex min-h-[46px] items-center justify-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3 text-xs font-semibold text-slate-800"
                  >
                    <Users className="h-4 w-4 text-blue-700" aria-hidden="true" />
                    <span>Hub de Contatos</span>
                  </button>
                </div>

                <button
                  type="button"
                  onClick={() => {
                    onOpenUrgencyModal();
                    setMenuSheetOpen(false);
                  }}
                  className="flex w-full min-h-[44px] items-center justify-center gap-2 rounded-xl border border-red-200 bg-red-50 px-3 text-xs font-semibold text-red-700 tabular-nums"
                >
                  <Siren className="h-4 w-4" aria-hidden="true" />
                  <span>
                    {openUrgencyCount > 0
                      ? `+ Adicionar Urgência (${openUrgencyCount} em aberto)`
                      : '+ Adicionar Urgência'}
                  </span>
                </button>
              </div>

              <div className="space-y-1">
                <div className="px-1 text-xs font-semibold text-slate-500">Módulos do App</div>
                {(
                  [
                    { id: 'communicate', label: 'Comunicar por Área & WhatsApp', icon: MessageCircle },
                    { id: 'atlas', label: 'IAI Atlas · Rede Google Maps', icon: Compass },
                    { id: 'business', label: 'Empresas e Rede Setorial', icon: Briefcase },
                    { id: 'activities', label: 'Atividades Inclusivas e Voz', icon: Accessibility },
                    { id: 'civic_culture', label: 'Órgãos Públicos e Cultura', icon: Landmark },
                    { id: 'api_rag', label: 'API, Agentes RAG & Host', icon: Code2 },
                    { id: 'persona', label: 'Persona e Instruções', icon: Sparkles },
                    { id: 'settings', label: 'Configurações da Conta', icon: Settings },
                  ] as const
                ).map((item) => {
                  const Icon = item.icon;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => {
                        onSelectTab(item.id);
                        setMenuSheetOpen(false);
                      }}
                      className={`flex w-full min-h-[48px] items-center gap-3 rounded-xl px-3 text-left text-sm font-medium transition-colors ${
                        activeTab === item.id
                          ? 'bg-blue-50 text-blue-800 font-semibold'
                          : 'text-slate-800 hover:bg-slate-50'
                      }`}
                    >
                      <Icon className="h-4 w-4 shrink-0 text-blue-700" aria-hidden="true" />
                      <span>{item.label}</span>
                    </button>
                  );
                })}
              </div>

              <div className="space-y-1 border-t border-slate-100 pt-3">
                <div className="px-1 text-xs font-semibold text-slate-500">
                  Documentação Google e Legal
                </div>
                <button
                  type="button"
                  onClick={() => {
                    onOpenLegal('privacidade');
                    setMenuSheetOpen(false);
                  }}
                  className="flex w-full min-h-[44px] items-center gap-3 rounded-xl px-3 text-left text-xs font-medium text-slate-800 hover:bg-slate-50"
                >
                  <ShieldCheck className="h-4 w-4 text-blue-700" aria-hidden="true" />
                  <span>Política de Privacidade</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onOpenLegal('termos');
                    setMenuSheetOpen(false);
                  }}
                  className="flex w-full min-h-[44px] items-center gap-3 rounded-xl px-3 text-left text-xs font-medium text-slate-800 hover:bg-slate-50"
                >
                  <FileText className="h-4 w-4 text-slate-600" aria-hidden="true" />
                  <span>Termos de Uso</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onOpenLegal('google');
                    setMenuSheetOpen(false);
                  }}
                  className="flex w-full min-h-[44px] items-center gap-3 rounded-xl px-3 text-left text-xs font-medium text-slate-800 hover:bg-slate-50"
                >
                  <Globe className="h-4 w-4 text-slate-600" aria-hidden="true" />
                  <span>Documentação Google (OAuth, Maps e Play)</span>
                </button>
              </div>

              <div className="space-y-2 border-t border-slate-100 pt-3">
                <div className="flex flex-wrap items-center gap-2">
                  <PWAInstallButton />
                  <button
                    type="button"
                    onClick={() => {
                      onSwitchToSite();
                      setMenuSheetOpen(false);
                    }}
                    className="inline-flex min-h-[40px] flex-1 items-center justify-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-800 hover:bg-slate-50"
                  >
                    <Monitor className="h-4 w-4 text-blue-700" aria-hidden="true" />
                    <span>Alternar para Versão Site</span>
                  </button>
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      onLockApp();
                      setMenuSheetOpen(false);
                    }}
                    className="flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 text-xs font-semibold text-slate-700"
                  >
                    <Lock className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Bloquear</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      onExitApp();
                      setMenuSheetOpen(false);
                    }}
                    className="flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border border-red-200 bg-red-50 text-xs font-semibold text-red-700"
                  >
                    <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>{isSignedIn ? 'Sair da Conta' : 'Sair'}</span>
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
