import { useEffect, useRef, useState, type FormEvent } from 'react';
import { AlertCircle, Check, CheckCircle2, Copy, Mail, X } from 'lucide-react';
import {
  getAuthErrorMessage,
  isInAppBrowser,
  registerWithEmail,
  resetPasswordByEmail,
  signInWithEmail,
  signInWithGoogle,
} from '../firebase';
import { BrandMark } from './BrandMark';

interface AuthModalProps {
  open: boolean;
  onClose: () => void;
  title?: string;
  subtitle?: string;
  externalError?: string | null;
  onClearExternalError?: () => void;
}

type AuthMode = 'login' | 'register' | 'reset';

export function AuthModal({
  open,
  onClose,
  title = 'Acesse o Portal',
  subtitle = 'Entre com Google ou qualquer conta de e-mail (Outlook, Hotmail, Yahoo, institucional).',
  externalError = null,
  onClearExternalError,
}: AuthModalProps) {
  const [mode, setMode] = useState<AuthMode>('login');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [infoMsg, setInfoMsg] = useState<string | null>(null);
  const [popupBlockedHint, setPopupBlockedHint] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);
  const emailInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (open) {
      setErrorMsg(externalError);
      setInfoMsg(null);
      setPassword('');
      setPopupBlockedHint(false);
      setCopiedLink(false);
    }
  }, [open, externalError]);

  if (!open) return null;

  function switchMode(next: AuthMode) {
    setMode(next);
    setErrorMsg(null);
    setInfoMsg(null);
    setPopupBlockedHint(false);
    onClearExternalError?.();
  }

  async function handleGoogle() {
    // Dispara imediatamente antes de atualizar estado para não perder ativação do usuário.
    const googlePromise = signInWithGoogle();
    setErrorMsg(null);
    setInfoMsg(null);
    setPopupBlockedHint(false);
    onClearExternalError?.();
    setBusy(true);
    let redirecting = false;
    try {
      const signedInUser = await googlePromise;
      if (signedInUser === null) {
        redirecting = true;
        setInfoMsg('Redirecionando para o login do Google...');
        return;
      }
      onClose();
    } catch (err) {
      const code =
        typeof err === 'object' && err !== null && 'code' in err
          ? String((err as { code: unknown }).code)
          : '';
      if (
        code === 'auth/popup-closed-by-user' ||
        code === 'auth/cancelled-popup-request'
      ) {
        return;
      }
      if (code === 'auth/popup-blocked') {
        setPopupBlockedHint(true);
        setMode('login');
        requestAnimationFrame(() => emailInputRef.current?.focus());
      }
      setErrorMsg(getAuthErrorMessage(err));
    } finally {
      if (!redirecting) {
        setBusy(false);
      }
    }
  }

  async function handleCopyCurrentUrl() {
    try {
      await navigator.clipboard.writeText(window.location.href);
      setCopiedLink(true);
      window.setTimeout(() => setCopiedLink(false), 2500);
    } catch {
      setCopiedLink(false);
    }
  }

  async function handleEmailSubmit(e: FormEvent) {
    e.preventDefault();
    setErrorMsg(null);
    setInfoMsg(null);

    const cleanEmail = email.trim();
    if (!cleanEmail) {
      setErrorMsg('Informe seu endereço de e-mail.');
      return;
    }

    if (mode === 'reset') {
      setBusy(true);
      try {
        await resetPasswordByEmail(cleanEmail);
        setInfoMsg(
          `Enviamos um link para redefinir sua senha para ${cleanEmail}. Confira também a caixa de spam.`,
        );
      } catch (err) {
        setErrorMsg(getAuthErrorMessage(err));
      } finally {
        setBusy(false);
      }
      return;
    }

    if (password.length < 6) {
      setErrorMsg('A senha deve ter pelo menos 6 caracteres.');
      return;
    }

    if (mode === 'register' && name.trim().length < 2) {
      setErrorMsg('Informe seu nome completo.');
      return;
    }

    setBusy(true);
    try {
      if (mode === 'register') {
        await registerWithEmail(name, cleanEmail, password);
      } else {
        await signInWithEmail(cleanEmail, password);
      }
      onClose();
    } catch (err) {
      setErrorMsg(getAuthErrorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="auth-modal-title"
      className="fixed inset-0 z-50 bg-slate-900/60 flex items-center justify-center p-4"
    >
      <div className="bg-white rounded-xl w-full max-w-md border border-slate-200 border-t-4 border-t-[#c69214] shadow-xl overflow-hidden">
        <div className="px-6 pt-5 pb-4 border-b border-slate-200 flex items-start justify-between gap-4">
          <div className="flex items-center gap-3">
            <BrandMark className="w-10 h-10 border border-slate-200" />
            <div>
              <h2
                id="auth-modal-title"
                className="font-display text-lg font-bold text-[#003366]"
              >
                {title}
              </h2>
              <p className="text-xs text-slate-600 mt-0.5 leading-snug">
                {subtitle}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={busy}
            aria-label="Fechar janela de login"
            className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 hover:text-slate-800 cursor-pointer"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>

        <div className="p-6">
          <button
            type="button"
            onClick={() => void handleGoogle()}
            disabled={busy}
            className="w-full py-2.5 px-4 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-[#003366] text-sm font-semibold flex items-center justify-center gap-2.5 transition-colors cursor-pointer disabled:opacity-60"
          >
            <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
              <path
                fill="#4285F4"
                d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z"
              />
              <path
                fill="#34A853"
                d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24Z"
              />
              <path
                fill="#FBBC05"
                d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14Z"
              />
              <path
                fill="#EA4335"
                d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96Z"
              />
            </svg>
            <span>Continuar com Google</span>
          </button>

          <div className="my-5 flex items-center gap-3 text-xs text-slate-400">
            <span className="h-px bg-slate-200 flex-1" />
            <span>ou com outro e-mail</span>
            <span className="h-px bg-slate-200 flex-1" />
          </div>

          <div className="flex items-center gap-1 p-1 rounded-lg bg-slate-100 mb-4">
            <button
              type="button"
              onClick={() => switchMode('login')}
              className={`flex-1 py-1.5 rounded-md text-xs font-semibold transition-colors cursor-pointer ${
                mode === 'login'
                  ? 'bg-white text-[#003366] shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Entrar com e-mail
            </button>
            <button
              type="button"
              onClick={() => switchMode('register')}
              className={`flex-1 py-1.5 rounded-md text-xs font-semibold transition-colors cursor-pointer ${
                mode === 'register'
                  ? 'bg-white text-[#003366] shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Criar conta
            </button>
          </div>

          {errorMsg && (
            <div
              role="alert"
              className="mb-4 p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-900 space-y-2"
            >
              <div className="flex items-start gap-2">
                <AlertCircle
                  className="w-4 h-4 text-red-600 shrink-0 mt-0.5"
                  aria-hidden="true"
                />
                <span>{errorMsg}</span>
              </div>
              {popupBlockedHint && (
                <div className="flex flex-wrap gap-2 pt-0.5">
                  {isInAppBrowser() && (
                    <button
                      type="button"
                      onClick={() => void handleCopyCurrentUrl()}
                      className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md bg-white border border-red-200 text-red-800 hover:bg-red-100/50 font-semibold transition-colors cursor-pointer"
                    >
                      {copiedLink ? (
                        <>
                          <Check className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>Link copiado! Cole no Chrome ou Safari</span>
                        </>
                      ) : (
                        <>
                          <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>Copiar link para abrir no navegador</span>
                        </>
                      )}
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      switchMode('reset');
                      requestAnimationFrame(() => emailInputRef.current?.focus());
                    }}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md bg-white border border-red-200 text-red-800 hover:bg-red-100/50 font-semibold transition-colors cursor-pointer"
                  >
                    <Mail className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Definir senha para entrar sem pop-up</span>
                  </button>
                </div>
              )}
            </div>
          )}

          {infoMsg && (
            <div
              role="status"
              className="mb-4 p-3 rounded-lg bg-emerald-50 border border-emerald-200 text-xs text-emerald-900 flex items-start gap-2"
            >
              <CheckCircle2
                className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5"
                aria-hidden="true"
              />
              <span>{infoMsg}</span>
            </div>
          )}

          <form onSubmit={handleEmailSubmit} className="space-y-3.5" noValidate>
            {mode === 'register' && (
              <div>
                <label
                  htmlFor="auth-name"
                  className="block text-xs font-bold text-[#003366] mb-1"
                >
                  Nome completo
                </label>
                <input
                  id="auth-name"
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Seu nome"
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm focus:outline-none focus:border-[#007a87]"
                />
              </div>
            )}

            <div>
              <label
                htmlFor="auth-email"
                className="block text-xs font-bold text-[#003366] mb-1"
              >
                E-mail
              </label>
              <input
                ref={emailInputRef}
                id="auth-email"
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="nome@outlook.com, yahoo, igreja..."
                className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm focus:outline-none focus:border-[#007a87]"
              />
            </div>

            {mode !== 'reset' && (
              <div>
                <div className="flex items-center justify-between mb-1">
                  <label
                    htmlFor="auth-password"
                    className="block text-xs font-bold text-[#003366]"
                  >
                    Senha
                  </label>
                  {mode === 'login' && (
                    <button
                      type="button"
                      onClick={() => switchMode('reset')}
                      className="text-xs font-medium text-[#007a87] hover:underline cursor-pointer"
                    >
                      Esqueci minha senha
                    </button>
                  )}
                </div>
                <input
                  id="auth-password"
                  type="password"
                  required
                  minLength={6}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Mínimo 6 caracteres"
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm focus:outline-none focus:border-[#007a87]"
                />
              </div>
            )}

            <button
              type="submit"
              disabled={busy}
              className="w-full py-2.5 px-4 rounded-lg bg-[#007a87] hover:bg-[#005f69] text-white text-sm font-bold flex items-center justify-center gap-2 transition-colors cursor-pointer disabled:opacity-60"
            >
              <Mail className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>
                {busy
                  ? 'Processando...'
                  : mode === 'register'
                    ? 'Criar conta com e-mail'
                    : mode === 'reset'
                      ? 'Enviar link de recuperação'
                      : 'Entrar com e-mail'}
              </span>
            </button>

            {mode === 'reset' && (
              <button
                type="button"
                onClick={() => switchMode('login')}
                className="w-full text-center text-xs font-semibold text-slate-600 hover:text-[#003366] cursor-pointer"
              >
                Voltar para login com e-mail
              </button>
            )}
          </form>
        </div>
      </div>
    </div>
  );
}
