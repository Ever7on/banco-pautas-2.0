import { useEffect, useState } from 'react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import {
  auth,
  BOOTSTRAPPED_ADMIN_EMAIL,
  signInWithGoogle,
  signOutUser,
} from './firebase';
import { ErrorBoundary } from './components/ErrorBoundary';
import { Header, type PortalTab } from './components/Header';
import { HeroSection } from './components/HeroSection';
import { EditorialTips } from './components/EditorialTips';
import { PautaForm } from './components/PautaForm';
import { MyPautasSection } from './components/MyPautasSection';
import { AdminEditorialPanel } from './components/AdminEditorialPanel';
import type { PautaRecord } from './types/pauta';

function detectAdminRoute(): boolean {
  if (typeof window === 'undefined') return false;
  const path = window.location.pathname.toLowerCase();
  const hash = window.location.hash.toLowerCase();
  const params = new URLSearchParams(window.location.search);
  return (
    path === '/admin' ||
    path.startsWith('/admin/') ||
    hash === '#admin' ||
    hash.startsWith('#/admin') ||
    params.get('painel') === 'admin'
  );
}

function PortalContent() {
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [isAdmin, setIsAdmin] = useState(false);
  const [authBusy, setAuthBusy] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  const [isAdminView, setIsAdminView] = useState<boolean>(() => detectAdminRoute());
  const [activeTab, setActiveTab] = useState<PortalTab>('portal');
  const [editingPauta, setEditingPauta] = useState<PautaRecord | null>(null);
  const [focusTrigger, setFocusTrigger] = useState(0);

  useEffect(() => {
    const syncRoute = () => {
      setIsAdminView(detectAdminRoute());
    };
    window.addEventListener('popstate', syncRoute);
    window.addEventListener('hashchange', syncRoute);
    return () => {
      window.removeEventListener('popstate', syncRoute);
      window.removeEventListener('hashchange', syncRoute);
    };
  }, []);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (nextUser) => {
      setUser(nextUser);
      const ownerMatch = Boolean(
        nextUser &&
          nextUser.emailVerified &&
          nextUser.email === BOOTSTRAPPED_ADMIN_EMAIL,
      );
      setIsAdmin(ownerMatch);
      setAuthReady(true);
    });
    return unsubscribe;
  }, []);

  function navigateToAdmin() {
    window.history.pushState(null, '', '/admin');
    setIsAdminView(true);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  function navigateToPortal(tab: PortalTab = 'portal') {
    if (detectAdminRoute()) {
      window.history.pushState(null, '', '/');
    }
    setIsAdminView(false);
    setActiveTab(tab);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  async function handleSignIn() {
    setAuthError(null);
    setAuthBusy(true);
    try {
      await signInWithGoogle();
    } catch (err) {
      const code =
        typeof err === 'object' && err !== null && 'code' in err
          ? String((err as { code: unknown }).code)
          : '';
      if (code !== 'auth/popup-closed-by-user') {
        setAuthError(
          'Não foi possível concluir o login com o Google. Permita pop-ups para este site e tente novamente.',
        );
      }
    } finally {
      setAuthBusy(false);
    }
  }

  async function handleSignOut() {
    setAuthBusy(true);
    try {
      await signOutUser();
      setEditingPauta(null);
    } finally {
      setAuthBusy(false);
    }
  }

  function handleJumpToForm() {
    if (isAdminView) {
      navigateToPortal('portal');
    } else {
      setActiveTab('portal');
    }
    setFocusTrigger((n) => n + 1);
  }

  function handleEditPauta(pauta: PautaRecord) {
    setEditingPauta(pauta);
    setActiveTab('portal');
  }

  return (
    <div className="min-h-screen flex flex-col bg-slate-50 text-slate-800">
      <Header
        user={user}
        authReady={authReady}
        isAdmin={isAdmin}
        isAdminView={isAdminView}
        activeTab={activeTab}
        onSelectTab={(tab) => navigateToPortal(tab)}
        onJumpToForm={handleJumpToForm}
        onOpenAdmin={navigateToAdmin}
        onBackToPortal={() => navigateToPortal('portal')}
        onSignIn={handleSignIn}
        onSignOut={handleSignOut}
        authBusy={authBusy}
      />

      {isAdminView ? (
        <main className="max-w-[1440px] w-full mx-auto px-4 sm:px-6 pt-6 pb-16 flex-1">
          {authError && (
            <div
              role="alert"
              className="mb-4 p-3.5 rounded-lg bg-red-50 border border-red-200 text-sm text-red-900"
            >
              {authError}
            </div>
          )}

          <AdminEditorialPanel
            user={user}
            authReady={authReady}
            authBusy={authBusy}
            isAdmin={isAdmin}
            onSignIn={handleSignIn}
            onGoToPortal={() => navigateToPortal('portal')}
          />
        </main>
      ) : (
        <>
          <HeroSection onJumpToForm={handleJumpToForm} />

          <main className="max-w-5xl w-full mx-auto px-4 sm:px-6 -mt-10 sm:-mt-12 pb-16 flex-1 relative z-10">
            {authError && (
              <div
                role="alert"
                className="mb-4 p-3.5 rounded-lg bg-red-50 border border-red-200 text-sm text-red-900"
              >
                {authError}
              </div>
            )}

            {/* Navegação exclusiva do Portal dos Líderes */}
            <div
              role="tablist"
              aria-label="Seções do portal"
              className="inline-flex items-center gap-1 p-1 rounded-lg bg-white border border-slate-200 mb-6 shadow-xs"
            >
              <button
                type="button"
                role="tab"
                aria-selected={activeTab === 'portal'}
                onClick={() => setActiveTab('portal')}
                className={`px-4 py-2 rounded-md text-xs sm:text-sm font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  activeTab === 'portal'
                    ? 'bg-[#003366] text-white'
                    : 'text-slate-600 hover:text-[#003366]'
                }`}
              >
                Enviar Pauta
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={activeTab === 'minhas-pautas'}
                onClick={() => setActiveTab('minhas-pautas')}
                className={`px-4 py-2 rounded-md text-xs sm:text-sm font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  activeTab === 'minhas-pautas'
                    ? 'bg-[#003366] text-white'
                    : 'text-slate-600 hover:text-[#003366]'
                }`}
              >
                Minhas Pautas
              </button>
            </div>

            {activeTab === 'portal' && (
              <>
                <EditorialTips />
                <PautaForm
                  user={user}
                  onSignIn={handleSignIn}
                  authBusy={authBusy}
                  editingPauta={editingPauta}
                  onCancelEdit={() => setEditingPauta(null)}
                  onViewMyPautas={() => setActiveTab('minhas-pautas')}
                  focusTrigger={focusTrigger}
                />
              </>
            )}

            {activeTab === 'minhas-pautas' && (
              <MyPautasSection
                user={user}
                authReady={authReady}
                authBusy={authBusy}
                onSignIn={handleSignIn}
                onEditPauta={handleEditPauta}
                onGoToNewForm={handleJumpToForm}
              />
            )}
          </main>
        </>
      )}

      <footer className="bg-white border-t border-slate-200 py-6 px-4 text-center text-xs text-slate-500">
        Departamento de Comunicação · Associação Norte do Pará — Igreja Adventista do Sétimo Dia
      </footer>
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <PortalContent />
    </ErrorBoundary>
  );
}
