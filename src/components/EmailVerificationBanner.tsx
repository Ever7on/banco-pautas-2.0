import { useEffect, useState } from 'react';
import type { User } from 'firebase/auth';
import { CheckCircle2, MailCheck, RefreshCw } from 'lucide-react';
import { resendVerificationEmail } from '../firebase';

interface EmailVerificationBannerProps {
  user: User;
  emailVerified: boolean;
  onVerified: () => Promise<boolean>;
}

export function EmailVerificationBanner({
  user,
  emailVerified,
  onVerified,
}: EmailVerificationBannerProps) {
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);

  useEffect(() => {
    if (emailVerified) return;
    const handleFocus = () => {
      void onVerified();
    };
    window.addEventListener('focus', handleFocus);
    return () => window.removeEventListener('focus', handleFocus);
  }, [emailVerified, onVerified]);

  if (emailVerified) return null;

  async function handleCheckVerified() {
    setBusy(true);
    setFeedback(null);
    try {
      const verified = await onVerified();
      if (!verified) {
        setFeedback(
          'Ainda não identificamos a confirmação. Clique no link enviado para a sua caixa de entrada (ou spam) e tente novamente.',
        );
      }
    } finally {
      setBusy(false);
    }
  }

  async function handleResend() {
    setBusy(true);
    setFeedback(null);
    try {
      await resendVerificationEmail(user);
      setFeedback(`Novo e-mail de confirmação enviado para ${user.email}.`);
    } catch {
      setFeedback(
        'Aguarde alguns instantes antes de solicitar um novo e-mail de confirmação.',
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <div
      role="status"
      className="mb-6 p-4 rounded-xl bg-amber-50 border border-amber-200 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
    >
      <div className="flex items-start gap-3">
        <MailCheck
          className="w-5 h-5 text-amber-700 shrink-0 mt-0.5"
          aria-hidden="true"
        />
        <div>
          <p className="text-sm font-bold text-amber-950">
            Confirme seu e-mail para liberar o envio de pautas
          </p>
          <p className="text-xs text-amber-900 mt-0.5 leading-relaxed">
            Enviamos um link de confirmação para <strong>{user.email}</strong>. Após clicar no link recebido, toque em “Já confirmei”.
          </p>
          {feedback && (
            <p className="text-xs font-semibold text-amber-950 mt-2">
              {feedback}
            </p>
          )}
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2 shrink-0">
        <button
          type="button"
          onClick={() => void handleCheckVerified()}
          disabled={busy}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#003366] hover:bg-[#00264d] text-white text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer disabled:opacity-60"
        >
          <CheckCircle2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
          <span>Já confirmei</span>
        </button>
        <button
          type="button"
          onClick={() => void handleResend()}
          disabled={busy}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-amber-300 bg-white hover:bg-amber-100/50 text-amber-950 text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer disabled:opacity-60"
        >
          <RefreshCw className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
          <span>Reenviar link</span>
        </button>
      </div>
    </div>
  );
}
