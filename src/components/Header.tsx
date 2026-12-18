import { useState } from 'react';
import { LogIn, LogOut, Menu, X } from 'lucide-react';
import type { User } from 'firebase/auth';
import { BrandMark } from './BrandMark';

export type PortalTab = 'portal' | 'minhas-pautas';

interface HeaderProps {
  user: User | null;
  authReady: boolean;
  isAdmin: boolean;
  isAdminView: boolean;
  activeTab: PortalTab;
  onSelectTab: (tab: PortalTab) => void;
  onJumpToForm: () => void;
  onOpenAdmin: () => void;
  onBackToPortal: () => void;
  onSignIn: () => void;
  onSignOut: () => Promise<void>;
  authBusy: boolean;
}

export function Header({
  user,
  authReady,
  isAdmin,
  isAdminView,
  activeTab,
  onSelectTab,
  onJumpToForm,
  onOpenAdmin,
  onBackToPortal,
  onSignIn,
  onSignOut,
  authBusy,
}: HeaderProps) {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  function closeAndRun(action: () => void) {
    setMobileMenuOpen(false);
    action();
  }

  function scrollToOrientacoes() {
    onSelectTab('portal');
    requestAnimationFrame(() => {
      document
        .getElementById('orientacoes')
        ?.scrollIntoView({ behavior: 'smooth' });
    });
  }

  return (
    <header className="sticky top-0 z-40 bg-[#003366] text-white border-b-2 border-[#c69214]">
      <div
        className={`mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4 md:gap-8 ${
          isAdminView ? 'max-w-[1440px]' : 'max-w-5xl'
        }`}
      >
        {/* Zona 1: Marca em linha única */}
        <a
          href={isAdminView ? '/admin' : '/'}
          onClick={(e) => {
            e.preventDefault();
            closeAndRun(() => {
              if (isAdminView) {
                onOpenAdmin();
              } else {
                onSelectTab('portal');
                window.scrollTo({ top: 0, behavior: 'smooth' });
              }
            });
          }}
          className="flex items-center gap-2.5 text-white hover:opacity-95 transition-opacity whitespace-nowrap shrink-0 min-w-0"
        >
          <BrandMark className="w-8 h-8 shrink-0" />
          <span className="font-display text-base sm:text-lg font-bold tracking-tight whitespace-nowrap shrink-0 truncate">
            {isAdminView ? 'Gestão de Pautas ANPa' : 'Comunicação ANPa'}
          </span>
        </a>

        {/* Zona 2: Links de navegação concisos em linha única (desktop) */}
        <nav
          aria-label="Navegação principal"
          className="hidden md:flex items-center gap-6 text-sm font-medium text-blue-100"
        >
          {isAdminView ? (
            <button
              type="button"
              onClick={onBackToPortal}
              className="hover:text-white hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Portal dos Líderes
            </button>
          ) : (
            <>
              <a
                href="#orientacoes"
                onClick={(e) => {
                  e.preventDefault();
                  scrollToOrientacoes();
                }}
                className="hover:text-white hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
              >
                Orientações
              </a>
              <button
                type="button"
                onClick={onJumpToForm}
                className={`transition-colors whitespace-nowrap shrink-0 cursor-pointer hover:underline underline-offset-4 ${
                  activeTab === 'portal'
                    ? 'text-white font-semibold'
                    : 'text-blue-100 hover:text-white'
                }`}
              >
                Enviar Pauta
              </button>
              <button
                type="button"
                onClick={() => onSelectTab('minhas-pautas')}
                className={`transition-colors whitespace-nowrap shrink-0 cursor-pointer hover:underline underline-offset-4 ${
                  activeTab === 'minhas-pautas'
                    ? 'text-white font-semibold underline'
                    : 'text-blue-100 hover:text-white'
                }`}
              >
                Minhas Pautas
              </button>
              {isAdmin && (
                <button
                  type="button"
                  onClick={onOpenAdmin}
                  className="text-[#fef08a] hover:text-white hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0 cursor-pointer font-semibold"
                >
                  Painel Editorial
                </button>
              )}
            </>
          )}
        </nav>

        {/* Zona 3: Ação primária única (+ gatilho de menu no mobile) */}
        <div className="flex items-center gap-2 sm:gap-3 shrink-0">
          {!authReady ? (
            <span className="text-xs text-blue-200 whitespace-nowrap shrink-0">
              Carregando...
            </span>
          ) : user ? (
            <button
              type="button"
              onClick={() => closeAndRun(() => void onSignOut())}
              disabled={authBusy}
              className="inline-flex items-center gap-2 px-3.5 sm:px-4 py-2 rounded-lg bg-white/15 hover:bg-white/25 border border-white/25 text-xs font-semibold text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-60"
            >
              <LogOut className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <span>Sair</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={() => closeAndRun(onSignIn)}
              disabled={authBusy}
              className="inline-flex items-center gap-2 px-3.5 sm:px-4 py-2 rounded-lg bg-[#c69214] hover:bg-[#b08010] text-xs font-bold text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-60"
            >
              <LogIn className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <span>Entrar</span>
            </button>
          )}

          <button
            type="button"
            aria-expanded={mobileMenuOpen}
            aria-controls="mobile-nav-menu"
            aria-label={mobileMenuOpen ? 'Fechar menu' : 'Abrir menu de navegação'}
            onClick={() => setMobileMenuOpen((open) => !open)}
            className="md:hidden inline-flex items-center justify-center w-10 h-10 rounded-lg text-white hover:bg-white/15 transition-colors shrink-0 cursor-pointer"
          >
            {mobileMenuOpen ? (
              <X className="w-5 h-5" aria-hidden="true" />
            ) : (
              <Menu className="w-5 h-5" aria-hidden="true" />
            )}
          </button>
        </div>
      </div>

      {/* Menu Mobile */}
      {mobileMenuOpen && (
        <nav
          id="mobile-nav-menu"
          aria-label="Navegação mobile"
          className="md:hidden border-t border-white/15 bg-[#002952] px-4 py-3 space-y-1"
        >
          {isAdminView ? (
            <button
              type="button"
              onClick={() => closeAndRun(onBackToPortal)}
              className="w-full text-left px-3 py-2.5 rounded-lg text-sm font-medium text-blue-50 hover:bg-white/10 transition-colors cursor-pointer"
            >
              Portal dos Líderes
            </button>
          ) : (
            <>
              <button
                type="button"
                onClick={() => closeAndRun(scrollToOrientacoes)}
                className="w-full text-left px-3 py-2.5 rounded-lg text-sm font-medium text-blue-50 hover:bg-white/10 transition-colors cursor-pointer"
              >
                Orientações
              </button>
              <button
                type="button"
                onClick={() => closeAndRun(onJumpToForm)}
                className={`w-full text-left px-3 py-2.5 rounded-lg text-sm font-medium transition-colors cursor-pointer ${
                  activeTab === 'portal'
                    ? 'bg-white/15 text-white font-semibold'
                    : 'text-blue-50 hover:bg-white/10'
                }`}
              >
                Enviar Pauta
              </button>
              <button
                type="button"
                onClick={() => closeAndRun(() => onSelectTab('minhas-pautas'))}
                className={`w-full text-left px-3 py-2.5 rounded-lg text-sm font-medium transition-colors cursor-pointer ${
                  activeTab === 'minhas-pautas'
                    ? 'bg-white/15 text-white font-semibold'
                    : 'text-blue-50 hover:bg-white/10'
                }`}
              >
                Minhas Pautas
              </button>
              {isAdmin && (
                <button
                  type="button"
                  onClick={() => closeAndRun(onOpenAdmin)}
                  className="w-full text-left px-3 py-2.5 rounded-lg text-sm font-semibold text-[#fef08a] hover:bg-white/10 transition-colors cursor-pointer"
                >
                  Painel Editorial
                </button>
              )}
            </>
          )}
        </nav>
      )}
    </header>
  );
}
