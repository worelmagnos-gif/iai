import {
  ChevronDown,
  FileText,
  Menu,
  Monitor,
  Plus,
  Siren,
  Smartphone,
  Users,
  X,
} from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import type { WorkspaceTab } from '../../types';
import type { LegalDocTab } from '../LegalDocsView';
import { ExitAppBalloon } from '../ExitAppBalloon';

interface SiteHeaderProps {
  activeTab: WorkspaceTab;
  openUrgencyCount: number;
  sidebarOpen: boolean;
  activeUserLabel: string;
  isSignedIn: boolean;
  onToggleSidebar: () => void;
  onSelectTab: (tab: WorkspaceTab) => void;
  onOpenLegal: (docTab?: LegalDocTab) => void;
  onOpenUrgencyModal: () => void;
  onOpenContactsHub?: () => void;
  onNewConversation: () => void;
  onSwitchToMobile: () => void;
  onExitApp: () => void;
  onLockApp: () => void;
}

const PRIMARY_SITE_TABS: Array<{ id: WorkspaceTab; label: string }> = [
  { id: 'chat', label: 'Conversa' },
  { id: 'atlas', label: 'IAI Atlas' },
  { id: 'communicate', label: 'Comunicar' },
  { id: 'network', label: 'Rede' },
  { id: 'gps', label: 'Mapa GPS' },
  { id: 'business', label: 'Empresas' },
  { id: 'urgency', label: 'Urgência' },
];

const SECONDARY_SITE_TABS: Array<{ id: WorkspaceTab; label: string }> = [
  { id: 'api_rag', label: 'API & Agentes RAG' },
  { id: 'activities', label: 'Atividades' },
  { id: 'civic_culture', label: 'Órgãos & Cultura' },
  { id: 'persona', label: 'Persona' },
  { id: 'settings', label: 'Configurações' },
];

export function SiteHeader({
  activeTab,
  openUrgencyCount,
  sidebarOpen,
  activeUserLabel,
  isSignedIn,
  onToggleSidebar,
  onSelectTab,
  onOpenLegal,
  onOpenUrgencyModal,
  onOpenContactsHub,
  onNewConversation,
  onSwitchToMobile,
  onExitApp,
  onLockApp,
}: SiteHeaderProps) {
  const [moreOpen, setMoreOpen] = useState(false);
  const moreRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!moreOpen) return;
    const handleOutside = (e: MouseEvent) => {
      if (moreRef.current && !moreRef.current.contains(e.target as Node)) {
        setMoreOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, [moreOpen]);

  const isSecondaryActive =
    SECONDARY_SITE_TABS.some((t) => t.id === activeTab) || activeTab === 'legal';

  return (
    <header className="flex h-14 shrink-0 items-center justify-between gap-6 sm:gap-8 border-b border-slate-200 bg-white px-4 sm:px-6">
      {/* Zona 1: Marca (elemento único em linha única) */}
      <div className="flex items-center gap-3 shrink-0">
        <button
          type="button"
          onClick={onToggleSidebar}
          aria-label={sidebarOpen ? 'Fechar barra lateral' : 'Abrir barra lateral'}
          className={`flex h-10 w-10 items-center justify-center rounded-lg text-slate-600 hover:bg-slate-100 focus-visible:outline-2 focus-visible:outline-blue-600 ${
            activeTab === 'chat' || activeTab === 'gps' ? '' : 'lg:hidden'
          }`}
        >
          {sidebarOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
        </button>
        <a
          href="#conversa"
          onClick={(e) => {
            e.preventDefault();
            onSelectTab('chat');
          }}
          className="text-base sm:text-lg font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0"
        >
          IAI Magnos
        </a>
      </div>

      {/* Zona 2: Links principais de navegação do Site */}
      <nav className="flex items-center gap-4 xl:gap-5 overflow-visible" aria-label="Navegação do site">
        {PRIMARY_SITE_TABS.map((tab) => {
          const isActive = activeTab === tab.id;
          const isUrgencyTab = tab.id === 'urgency';
          const label =
            isUrgencyTab && openUrgencyCount > 0
              ? `Urgência (${openUrgencyCount})`
              : tab.label;

          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => onSelectTab(tab.id)}
              className={`relative min-h-[40px] px-1 py-2 text-xs sm:text-sm font-medium transition-colors whitespace-nowrap shrink-0 tabular-nums focus-visible:outline-2 focus-visible:outline-blue-600 ${
                isActive
                  ? isUrgencyTab
                    ? 'text-red-700 font-semibold'
                    : 'text-blue-700'
                  : isUrgencyTab && openUrgencyCount > 0
                    ? 'text-red-700 hover:text-red-800'
                    : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {label}
              {isActive && (
                <span
                  className={`absolute inset-x-0 bottom-0 h-0.5 ${
                    isUrgencyTab ? 'bg-red-600' : 'bg-blue-700'
                  }`}
                  aria-hidden="true"
                />
              )}
            </button>
          );
        })}

        <div className="relative" ref={moreRef}>
          <button
            type="button"
            onClick={() => setMoreOpen((prev) => !prev)}
            aria-expanded={moreOpen}
            className={`relative inline-flex min-h-[40px] items-center gap-1 px-1 py-2 text-xs sm:text-sm font-medium transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-blue-600 ${
              isSecondaryActive ? 'text-blue-700' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <span>Mais</span>
            <ChevronDown className="h-3.5 w-3.5" aria-hidden="true" />
            {isSecondaryActive && (
              <span className="absolute inset-x-0 bottom-0 h-0.5 bg-blue-700" aria-hidden="true" />
            )}
          </button>

          {moreOpen && (
            <div className="absolute right-0 top-12 z-40 w-60 rounded-xl border border-slate-200 bg-white p-1.5 shadow-lg space-y-0.5">
              {SECONDARY_SITE_TABS.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    onSelectTab(item.id);
                    setMoreOpen(false);
                  }}
                  className={`flex w-full min-h-[38px] items-center justify-between rounded-lg px-3 text-left text-xs font-medium transition-colors ${
                    activeTab === item.id
                      ? 'bg-blue-50 text-blue-800 font-semibold'
                      : 'text-slate-700 hover:bg-slate-50'
                  }`}
                >
                  <span>{item.label}</span>
                </button>
              ))}

              {onOpenContactsHub && (
                <button
                  type="button"
                  onClick={() => {
                    onOpenContactsHub();
                    setMoreOpen(false);
                  }}
                  className="flex w-full min-h-[38px] items-center gap-2 rounded-lg px-3 text-left text-xs font-medium text-slate-700 hover:bg-slate-50"
                >
                  <Users className="h-3.5 w-3.5 text-blue-700" aria-hidden="true" />
                  <span>Hub de Contatos</span>
                </button>
              )}

              <div className="my-1 border-t border-slate-100" />

              <button
                type="button"
                onClick={() => {
                  onOpenLegal('privacidade');
                  setMoreOpen(false);
                }}
                className="flex w-full min-h-[38px] items-center gap-2 rounded-lg px-3 text-left text-xs font-medium text-slate-700 hover:bg-slate-50"
              >
                <FileText className="h-3.5 w-3.5 text-blue-700" aria-hidden="true" />
                <span>Política de Privacidade</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  onOpenLegal('termos');
                  setMoreOpen(false);
                }}
                className="flex w-full min-h-[38px] items-center gap-2 rounded-lg px-3 text-left text-xs font-medium text-slate-700 hover:bg-slate-50"
              >
                <FileText className="h-3.5 w-3.5 text-slate-500" aria-hidden="true" />
                <span>Termos de Uso</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  onOpenLegal('google');
                  setMoreOpen(false);
                }}
                className="flex w-full min-h-[38px] items-center gap-2 rounded-lg px-3 text-left text-xs font-medium text-slate-700 hover:bg-slate-50"
              >
                <Monitor className="h-3.5 w-3.5 text-slate-500" aria-hidden="true" />
                <span>Documentação Google</span>
              </button>

              <div className="my-1 border-t border-slate-100" />

              <button
                type="button"
                onClick={() => {
                  onSwitchToMobile();
                  setMoreOpen(false);
                }}
                className="flex w-full min-h-[38px] items-center gap-2 rounded-lg px-3 text-left text-xs font-semibold text-blue-800 hover:bg-blue-50"
              >
                <Smartphone className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Abrir Versão Mobile</span>
              </button>
            </div>
          )}
        </div>
      </nav>

      {/* Zona 3: Ação principal + Urgência + Conta */}
      <div className="flex items-center gap-2 shrink-0">
        <button
          type="button"
          onClick={onOpenUrgencyModal}
          className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs font-semibold text-red-700 transition-colors hover:bg-red-100 whitespace-nowrap shrink-0 tabular-nums focus-visible:outline-2 focus-visible:outline-red-600 focus-visible:outline-offset-2"
          title="Abrir janela para adicionar urgência na lista a qualquer momento"
        >
          <Siren className="h-3.5 w-3.5" aria-hidden="true" />
          <span>
            {openUrgencyCount > 0 ? `+ Urgência (${openUrgencyCount})` : '+ Urgência'}
          </span>
        </button>

        <button
          type="button"
          onClick={onNewConversation}
          className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg bg-slate-900 px-3.5 py-2 text-xs font-semibold text-white transition-colors hover:bg-slate-800 whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-blue-600 focus-visible:outline-offset-2"
        >
          <Plus className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Nova Conversa</span>
        </button>

        <ExitAppBalloon
          activeLabel={activeUserLabel}
          isSignedIn={isSignedIn}
          onExitApp={onExitApp}
          onLockOnly={onLockApp}
        />
      </div>
    </header>
  );
}
