import { LogIn, LogOut } from 'lucide-react';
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
  onSignIn: () => Promise<void>;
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
  return (
    <header className="sticky top-0 z-40 bg-[#003366] text-white border-b-2 border-[#c69214]">
      <div
        className={`mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-8 ${
          isAdminView ? 'max-w-[1440px]' : 'max-w-5xl'
        }`}
      >
        {/* Zona 1: Marca em linha única */}
        <a
          href={isAdminView ? '/admin' : '/'}
          onClick={(e) => {
            e.preventDefault();
            if (isAdminView) {
              onOpenAdmin();
            } else {
              onSelectTab('portal');
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }
          }}
          className="flex items-center gap-2.5 text-white hover:opacity-95 transition-opacity whitespace-nowrap shrink-0"
        >
          <BrandMark className="w-8 h-8 shrink-0" />
          <span className="font-display text-lg font-bold tracking-tight whitespace-nowrap shrink-0">
            {isAdminView ? 'Gestão de Pautas ANPa' : 'Comunicação ANPa'}
          </span>
        </a>

        {/* Zona 2: Links de navegação concisos em linha única */}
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
                  onSelectTab('portal');
                  requestAnimationFrame(() => {
                    document
                      .getElementById('orientacoes')
                      ?.scrollIntoView({ behavior: 'smooth' });
                  });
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

        {/* Zona 3: Ação primária única */}
        <div className="flex items-center gap-3 shrink-0">
          {!authReady ? (
            <span className="text-xs text-blue-200 whitespace-nowrap shrink-0">
              Carregando...
            </span>
          ) : user ? (
            <button
              type="button"
              onClick={() => void onSignOut()}
              disabled={authBusy}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-white/15 hover:bg-white/25 border border-white/25 text-xs font-semibold text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-60"
            >
              <LogOut className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <span>Sair</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={() => void onSignIn()}
              disabled={authBusy}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#c69214] hover:bg-[#b08010] text-xs font-bold text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-60"
            >
              <LogIn className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <span>Entrar com Google</span>
            </button>
          )}
        </div>
      </div>
    </header>
  );
}
