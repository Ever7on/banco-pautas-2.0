import { useEffect, useState } from 'react';
import type { User } from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  limit,
  onSnapshot,
  query,
  where,
} from 'firebase/firestore';
import { FilePlus2, LogIn, Pencil, Trash2 } from 'lucide-react';
import { db, handleFirestoreError, OperationType } from '../firebase';
import type { PautaRecord } from '../types/pauta';
import { formatDateBR } from '../utils/formatters';
import { StatusIndicator } from './StatusIndicator';

interface MyPautasSectionProps {
  user: User | null;
  emailVerified: boolean;
  authReady: boolean;
  authBusy: boolean;
  onSignIn: () => void;
  onEditPauta: (pauta: PautaRecord) => void;
  onGoToNewForm: () => void;
}

export function MyPautasSection({
  user,
  emailVerified,
  authReady,
  authBusy,
  onSignIn,
  onEditPauta,
  onGoToNewForm,
}: MyPautasSectionProps) {
  const [pautas, setPautas] = useState<PautaRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  const uid = user?.uid;

  useEffect(() => {
    if (!authReady) return;
    if (!uid || !emailVerified) {
      setPautas([]);
      setLoading(false);
      return;
    }

    setLoading(true);
    const colPath = 'pautas_anpa';
    const q = query(
      collection(db, colPath),
      where('autorUid', '==', uid),
      limit(50),
    );

    const unsubscribe = onSnapshot(
      q,
      (snapshot) => {
        const items: PautaRecord[] = snapshot.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<PautaRecord, 'id'>),
        }));
        items.sort((a, b) => {
          const msA = a.criadoEm?.toMillis() ?? 0;
          const msB = b.criadoEm?.toMillis() ?? 0;
          return msB - msA;
        });
        setPautas(items);
        setLoading(false);
      },
      (error) => {
        setLoading(false);
        handleFirestoreError(error, OperationType.LIST, colPath);
      },
    );

    return unsubscribe;
  }, [authReady, uid, emailVerified]);

  async function handleDelete(pautaId: string) {
    setActionError(null);
    setDeletingId(pautaId);
    const docPath = `pautas_anpa/${pautaId}`;
    try {
      try {
        await deleteDoc(doc(db, 'pautas_anpa', pautaId));
      } catch (err) {
        handleFirestoreError(err, OperationType.DELETE, docPath);
      }
      setConfirmDeleteId(null);
    } catch {
      setActionError('Não foi possível excluir esta sugestão. Tente novamente.');
    } finally {
      setDeletingId(null);
    }
  }

  if (!user) {
    return (
      <section className="bg-white rounded-xl p-8 sm:p-10 border border-slate-200 text-center">
        <h2 className="font-display text-xl font-bold text-[#003366] mb-2">
          Acompanhe as Pautas da Sua Igreja
        </h2>
        <p className="text-sm text-slate-600 max-w-md mx-auto mb-6">
          Entre com sua conta Google ou e-mail para visualizar todas as sugestões enviadas por você e conferir o andamento editorial junto à Comunicação ANPa.
        </p>
        <button
          type="button"
          onClick={onSignIn}
          disabled={authBusy}
          className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-[#003366] hover:bg-[#00264d] text-white text-sm font-semibold transition-colors cursor-pointer disabled:opacity-60"
        >
          <LogIn className="w-4 h-4 shrink-0" aria-hidden="true" />
          <span>Entrar ou criar conta</span>
        </button>
      </section>
    );
  }

  if (!emailVerified) {
    return (
      <section className="bg-white rounded-xl p-8 sm:p-10 border border-slate-200 text-center">
        <h2 className="font-display text-xl font-bold text-[#003366] mb-2">
          Aguardando confirmação do e-mail
        </h2>
        <p className="text-sm text-slate-600 max-w-md mx-auto">
          Confirme seu endereço <strong>{user.email}</strong> no aviso acima para visualizar e gerenciar suas pautas enviadas.
        </p>
      </section>
    );
  }

  return (
    <section className="bg-white rounded-xl p-6 sm:p-8 border border-slate-200">
      <div className="flex flex-wrap items-center justify-between gap-4 pb-5 mb-6 border-b border-slate-200">
        <div>
          <h2 className="font-display text-xl font-bold text-[#003366]">
            Minhas Pautas Enviadas
          </h2>
          <p className="text-sm text-slate-600 mt-0.5">
            Acompanhe o status editorial e edite sugestões que ainda aguardam triagem.
          </p>
        </div>
        <button
          type="button"
          onClick={onGoToNewForm}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#007a87] hover:bg-[#005f69] text-white text-xs sm:text-sm font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          <FilePlus2 className="w-4 h-4 shrink-0" aria-hidden="true" />
          <span>Nova Sugestão</span>
        </button>
      </div>

      {actionError && (
        <p className="mb-4 text-sm text-red-700 bg-red-50 border border-red-200 rounded-lg px-4 py-2.5">
          {actionError}
        </p>
      )}

      {loading ? (
        <div className="py-12 text-center text-sm text-slate-500">
          Carregando suas sugestões...
        </div>
      ) : pautas.length === 0 ? (
        <div className="py-12 text-center">
          <p className="text-base font-semibold text-[#003366] mb-1">
            Você ainda não enviou nenhuma pauta
          </p>
          <p className="text-sm text-slate-600 mb-5">
            Compartilhe as ações missionárias, eventos e testemunhos da sua congregação com a ANPa.
          </p>
          <button
            type="button"
            onClick={onGoToNewForm}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-[#c69214] hover:bg-[#b08010] text-white text-sm font-bold transition-colors cursor-pointer"
          >
            <FilePlus2 className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>Preencher Primeira Pauta</span>
          </button>
        </div>
      ) : (
        <div className="divide-y divide-slate-200">
          {pautas.map((pauta) => {
            const canEdit = pauta.status === 'Sugestão';
            const isConfirming = confirmDeleteId === pauta.id;

            return (
              <article key={pauta.id} className="py-5 first:pt-0 last:pb-0">
                <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3 mb-2">
                  <div>
                    <h3 className="font-display text-base font-bold text-[#003366]">
                      {pauta.titulo}
                    </h3>
                    <p className="text-xs text-slate-500 mt-1">
                      {pauta.departamento} · {pauta.localDistrito} · Evento em{' '}
                      <span className="tabular-nums">
                        {formatDateBR(pauta.dataPrevista)}
                      </span>
                    </p>
                  </div>
                  <div className="shrink-0">
                    <StatusIndicator status={pauta.status} />
                  </div>
                </div>

                <p className="text-sm text-slate-700 leading-relaxed mb-3 whitespace-pre-line">
                  {pauta.descricao}
                </p>

                <div className="flex flex-wrap items-center justify-between gap-3 text-xs text-slate-500">
                  <span>
                    Formato previsto: <strong className="text-slate-700">{pauta.formato}</strong> · Responsável ANPa:{' '}
                    <strong className="text-slate-700">{pauta.responsavel}</strong>
                  </span>

                  {canEdit && (
                    <div className="flex items-center gap-2">
                      {isConfirming ? (
                        <>
                          <span className="text-xs font-medium text-red-700">
                            Confirmar exclusão?
                          </span>
                          <button
                            type="button"
                            onClick={() => void handleDelete(pauta.id)}
                            disabled={deletingId === pauta.id}
                            className="px-2.5 py-1 rounded bg-red-600 hover:bg-red-700 text-white text-xs font-semibold cursor-pointer disabled:opacity-60"
                          >
                            Excluir
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(null)}
                            className="px-2.5 py-1 rounded border border-slate-300 text-slate-700 text-xs font-semibold hover:bg-slate-50 cursor-pointer"
                          >
                            Cancelar
                          </button>
                        </>
                      ) : (
                        <>
                          <button
                            type="button"
                            onClick={() => onEditPauta(pauta)}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded border border-slate-300 text-[#003366] hover:bg-slate-50 font-semibold cursor-pointer"
                          >
                            <Pencil className="w-3 h-3" aria-hidden="true" />
                            <span>Editar</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(pauta.id)}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded border border-red-200 text-red-700 hover:bg-red-50 font-semibold cursor-pointer"
                          >
                            <Trash2 className="w-3 h-3" aria-hidden="true" />
                            <span>Remover</span>
                          </button>
                        </>
                      )}
                    </div>
                  )}
                </div>

                {pauta.notasEditoriais && pauta.notasEditoriais.trim() !== '' && (
                  <div className="mt-3 p-3 rounded-lg bg-slate-50 border border-slate-200 text-xs text-slate-700">
                    <span className="font-bold text-[#003366]">
                      Retorno da Comunicação ANPa:{' '}
                    </span>
                    {pauta.notasEditoriais}
                  </div>
                )}
              </article>
            );
          })}
        </div>
      )}
    </section>
  );
}
