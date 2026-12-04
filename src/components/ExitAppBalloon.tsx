import { Lock, LogOut, ShieldOff, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';

interface ExitAppBalloonProps {
  activeLabel: string;
  isSignedIn: boolean;
  onExitApp: () => Promise<void> | void;
  onLockOnly: () => void;
}

export function ExitAppBalloon({
  activeLabel,
  isSignedIn,
  onExitApp,
  onLockOnly,
}: ExitAppBalloonProps) {
  const [isOpen, setIsOpen] = useState(false);
  const [isExiting, setIsExiting] = useState(false);
  const containerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!isOpen) return;

    const handlePointerDown = (event: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setIsOpen(false);
      }
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setIsOpen(false);
      }
    };

    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [isOpen]);

  const handleConfirmExit = async () => {
    setIsExiting(true);
    try {
      await onExitApp();
      setIsOpen(false);
    } finally {
      setIsExiting(false);
    }
  };

  return (
    <div ref={containerRef} className="relative shrink-0">
      <button
        type="button"
        onClick={() => setIsOpen((prev) => !prev)}
        aria-expanded={isOpen}
        aria-haspopup="dialog"
        aria-label="Abrir balão para sair do app"
        className={`inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border px-3 py-2 text-xs font-semibold transition-colors whitespace-nowrap focus-visible:outline-2 focus-visible:outline-blue-600 ${
          isOpen
            ? 'border-red-300 bg-red-50 text-red-800'
            : 'border-slate-200 bg-white text-slate-700 hover:border-red-200 hover:bg-red-50 hover:text-red-700'
        }`}
      >
        <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
        <span>Sair</span>
      </button>

      {isOpen && (
        <div
          role="dialog"
          aria-modal="false"
          aria-labelledby="exit-app-balloon-title"
          className="absolute right-0 top-full z-50 mt-2.5 w-72 sm:w-80 rounded-2xl border border-slate-200 bg-white p-4 shadow-xl"
        >
          <div
            className="absolute -top-2 right-5 h-3.5 w-3.5 rotate-45 border-l border-t border-slate-200 bg-white"
            aria-hidden="true"
          />

          <div className="flex items-start justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-red-50 text-red-700">
                <LogOut className="h-4 w-4" aria-hidden="true" />
              </div>
              <div className="min-w-0">
                <h2
                  id="exit-app-balloon-title"
                  className="text-sm font-semibold text-slate-900"
                >
                  Sair do app?
                </h2>
                <p className="truncate text-[11px] text-slate-500">{activeLabel}</p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setIsOpen(false)}
              aria-label="Fechar balão de saída"
              className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md text-slate-400 hover:bg-slate-100 hover:text-slate-700"
            >
              <X className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </div>

          <p className="mt-2.5 text-xs leading-relaxed text-slate-600">
            {isSignedIn
              ? 'Você pode encerrar a sessão desta conta e sair para a tela inicial ou apenas bloquear o acesso.'
              : 'Você voltará para a tela inicial de bloqueio e proteção do aplicativo.'}
          </p>

          <div className="mt-3.5 space-y-2">
            <button
              type="button"
              disabled={isExiting}
              onClick={() => void handleConfirmExit()}
              className="flex w-full min-h-[40px] items-center justify-center gap-2 rounded-lg bg-red-600 px-3.5 text-xs font-semibold text-white hover:bg-red-700 disabled:opacity-60"
            >
              <ShieldOff className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{isExiting ? 'Saindo...' : 'Sair do app agora'}</span>
            </button>

            {isSignedIn && (
              <button
                type="button"
                disabled={isExiting}
                onClick={() => {
                  setIsOpen(false);
                  onLockOnly();
                }}
                className="flex w-full min-h-[38px] items-center justify-center gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3.5 text-xs font-medium text-slate-800 hover:bg-slate-100"
              >
                <Lock className="h-3.5 w-3.5 text-slate-600" aria-hidden="true" />
                <span>Apenas bloquear tela</span>
              </button>
            )}

            <button
              type="button"
              disabled={isExiting}
              onClick={() => setIsOpen(false)}
              className="flex w-full min-h-[36px] items-center justify-center rounded-lg border border-slate-200 bg-white px-3.5 text-xs font-medium text-slate-600 hover:bg-slate-50"
            >
              Continuar no app
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
