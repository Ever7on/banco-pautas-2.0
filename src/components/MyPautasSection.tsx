import { useEffect, useMemo, useState } from 'react';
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
import {
  ExternalLink,
  FilePlus2,
  Images,
  LogIn,
  MessageCircle,
  Newspaper,
  Pencil,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import { db, handleFirestoreError, OperationType } from '../firebase';
import type { PautaFotoRecord, PautaRecord } from '../types/pauta';
import { buildSharePublishedWhatsAppUrl, formatDateBR } from '../utils/formatters';
import { fetchPautaPhotos } from '../utils/pautaPhotos';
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
  const [searchTerm, setSearchTerm] = useState('');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  const [expandedPhotosMap, setExpandedPhotosMap] = useState<
    Record<string, { version: string; photos: PautaFotoRecord[] }>
  >({});
  const [loadingPhotosId, setLoadingPhotosId] = useState<string | null>(null);
  const [lightboxPhoto, setLightboxPhoto] = useState<PautaFotoRecord | null>(null);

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

  const filteredPautas = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    if (!q) return pautas;
    return pautas.filter((p) => {
      const hay =
        `${p.titulo} ${p.departamento} ${p.localDistrito} ${p.status} ${p.descricao}`.toLowerCase();
      return hay.includes(q);
    });
  }, [pautas, searchTerm]);

  function getPhotoVersion(pauta: PautaRecord): string {
    return `${pauta.fotosCount ?? 0}-${pauta.atualizadoEm?.toMillis() ?? 0}`;
  }

  async function handleTogglePhotos(pauta: PautaRecord) {
    const version = getPhotoVersion(pauta);
    const cached = expandedPhotosMap[pauta.id];

    if (cached && cached.version === version) {
      setExpandedPhotosMap((prev) => {
        const next = { ...prev };
        delete next[pauta.id];
        return next;
      });
      return;
    }

    setActionError(null);
    setLoadingPhotosId(pauta.id);
    try {
      const photos = await fetchPautaPhotos(pauta.id);
      setExpandedPhotosMap((prev) => ({
        ...prev,
        [pauta.id]: { version, photos },
      }));
    } catch {
      setActionError('Não foi possível carregar as fotos desta pauta.');
    } finally {
      setLoadingPhotosId(null);
    }
  }

  async function handleDelete(pautaId: string) {
    setActionError(null);
    setDeletingId(pautaId);
    const docPath = `pautas_anpa/${pautaId}`;
    try {
      const photos = await fetchPautaPhotos(pautaId);
      for (const foto of photos) {
        const fotoPath = `${docPath}/fotos/${foto.id}`;
        try {
          await deleteDoc(doc(db, 'pautas_anpa', pautaId, 'fotos', foto.id));
        } catch (err) {
          handleFirestoreError(err, OperationType.DELETE, fotoPath);
        }
      }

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
            Acompanhe o status editorial, acesse matérias publicadas e edite sugestões em triagem.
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

      {pautas.length > 3 && (
        <div className="relative mb-5">
          <Search
            className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
            aria-hidden="true"
          />
          <input
            type="search"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder="Filtrar suas pautas por título, departamento ou status..."
            aria-label="Filtrar minhas pautas"
            className="w-full pl-9 pr-3 py-2 rounded-lg border border-slate-300 text-sm focus:outline-none focus:border-[#007a87]"
          />
        </div>
      )}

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
      ) : filteredPautas.length === 0 ? (
        <div className="py-10 text-center text-sm text-slate-500">
          Nenhuma pauta encontrada para “{searchTerm}”.
        </div>
      ) : (
        <div className="divide-y divide-slate-200">
          {filteredPautas.map((pauta) => {
            const canEdit = pauta.status === 'Sugestão';
            const isConfirming = confirmDeleteId === pauta.id;
            const fotosCount = pauta.fotosCount ?? 0;
            const cachedEntry = expandedPhotosMap[pauta.id];
            const loadedPhotos =
              cachedEntry && cachedEntry.version === getPhotoVersion(pauta)
                ? cachedEntry.photos
                : undefined;
            const shareWhatsAppUrl = buildSharePublishedWhatsAppUrl(pauta);
            const hasEventExtras = Boolean(
              pauta.horarioEvento ||
                pauta.enderecoEvento ||
                pauta.publicoEstimado ||
                pauta.convidadosEntrevistados ||
                pauta.linkMaterial ||
                pauta.informacoesAdicionais,
            );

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
                      {pauta.horarioEvento ? ` (${pauta.horarioEvento})` : ''}
                      {fotosCount > 0 && (
                        <>
                          {' '}
                          · {fotosCount}{' '}
                          {fotosCount === 1 ? 'foto anexada' : 'fotos anexadas'}
                        </>
                      )}
                    </p>
                  </div>
                  <div className="shrink-0">
                    <StatusIndicator status={pauta.status} />
                  </div>
                </div>

                <p className="text-sm text-slate-700 leading-relaxed mb-3 whitespace-pre-line">
                  {pauta.descricao}
                </p>

                {pauta.linkPublicacao && (
                  <div className="mb-3 p-3.5 rounded-lg bg-emerald-50/80 border border-emerald-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div className="min-w-0">
                      <p className="text-xs font-bold text-emerald-900 flex items-center gap-1.5">
                        <Newspaper className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                        <span>Matéria publicada pela Comunicação ANPa</span>
                      </p>
                      <p className="text-xs text-emerald-800 truncate mt-0.5">
                        {pauta.linkPublicacao}
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      <a
                        href={pauta.linkPublicacao}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold transition-colors whitespace-nowrap"
                      >
                        <ExternalLink className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                        <span>Abrir matéria</span>
                      </a>
                      {shareWhatsAppUrl && (
                        <a
                          href={shareWhatsAppUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-emerald-300 bg-white hover:bg-emerald-100/60 text-emerald-900 text-xs font-semibold transition-colors whitespace-nowrap"
                        >
                          <MessageCircle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                          <span>Compartilhar</span>
                        </a>
                      )}
                    </div>
                  </div>
                )}

                {hasEventExtras && (
                  <div className="mb-3 p-3.5 rounded-lg bg-slate-50 border border-slate-200 text-xs text-slate-700 space-y-1.5">
                    {pauta.enderecoEvento && (
                      <p>
                        <strong className="text-[#003366]">Endereço:</strong>{' '}
                        {pauta.enderecoEvento}
                      </p>
                    )}
                    {pauta.publicoEstimado && (
                      <p>
                        <strong className="text-[#003366]">Público estimado:</strong>{' '}
                        {pauta.publicoEstimado}
                      </p>
                    )}
                    {pauta.convidadosEntrevistados && (
                      <p>
                        <strong className="text-[#003366]">
                          Convidados / Entrevistados:
                        </strong>{' '}
                        {pauta.convidadosEntrevistados}
                      </p>
                    )}
                    {pauta.linkMaterial && (
                      <p className="flex flex-wrap items-center gap-1.5">
                        <strong className="text-[#003366]">Link de apoio:</strong>
                        <a
                          href={pauta.linkMaterial}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 text-[#007a87] hover:underline break-all"
                        >
                          <span>{pauta.linkMaterial}</span>
                          <ExternalLink className="w-3 h-3 shrink-0" aria-hidden="true" />
                        </a>
                      </p>
                    )}
                    {pauta.informacoesAdicionais && (
                      <p className="whitespace-pre-line">
                        <strong className="text-[#003366]">
                          Observações do evento:
                        </strong>{' '}
                        {pauta.informacoesAdicionais}
                      </p>
                    )}
                  </div>
                )}

                <div className="flex flex-wrap items-center justify-between gap-3 text-xs text-slate-500">
                  <span>
                    Formato previsto:{' '}
                    <strong className="text-slate-700">{pauta.formato}</strong> ·
                    Responsável ANPa:{' '}
                    <strong className="text-slate-700">{pauta.responsavel}</strong>
                  </span>

                  <div className="flex flex-wrap items-center gap-2">
                    {fotosCount > 0 && (
                      <button
                        type="button"
                        onClick={() => void handleTogglePhotos(pauta)}
                        disabled={loadingPhotosId === pauta.id}
                        className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded border border-slate-300 bg-white hover:bg-slate-50 text-[#003366] font-semibold cursor-pointer disabled:opacity-60"
                      >
                        <Images className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>
                          {loadingPhotosId === pauta.id
                            ? 'Carregando fotos...'
                            : loadedPhotos
                              ? 'Ocultar fotos'
                              : `Ver fotos (${fotosCount})`}
                        </span>
                      </button>
                    )}

                    {canEdit && (
                      <>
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
                      </>
                    )}
                  </div>
                </div>

                {loadedPhotos && loadedPhotos.length > 0 && (
                  <div className="mt-4 grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3">
                    {loadedPhotos.map((foto, idx) => (
                      <button
                        key={foto.id}
                        type="button"
                        onClick={() => setLightboxPhoto(foto)}
                        className="group text-left rounded-lg border border-slate-200 overflow-hidden bg-slate-50 hover:border-[#007a87] transition-colors cursor-pointer"
                      >
                        <div className="aspect-[4/3] bg-slate-100 overflow-hidden">
                          <img
                            src={foto.dataUrl}
                            alt={foto.legenda || `Foto ${idx + 1} da pauta`}
                            referrerPolicy="no-referrer"
                            className="w-full h-full object-cover group-hover:scale-[1.02] transition-transform"
                          />
                        </div>
                        {(foto.legenda || foto.credito) && (
                          <div className="p-2 text-[11px] text-slate-600 space-y-0.5">
                            {foto.legenda && (
                              <p className="line-clamp-2 text-slate-800">
                                {foto.legenda}
                              </p>
                            )}
                            {foto.credito && (
                              <p className="truncate text-slate-500">
                                {foto.credito}
                              </p>
                            )}
                          </div>
                        )}
                      </button>
                    ))}
                  </div>
                )}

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

      {lightboxPhoto && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Visualização ampliada da foto"
          onClick={() => setLightboxPhoto(null)}
          className="fixed inset-0 z-50 bg-slate-950/80 flex items-center justify-center p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-white rounded-xl max-w-3xl w-full overflow-hidden shadow-2xl border border-slate-200"
          >
            <div className="px-4 py-3 border-b border-slate-200 flex items-center justify-between gap-4">
              <p className="text-xs font-semibold text-[#003366] truncate">
                {lightboxPhoto.nomeArquivo}
              </p>
              <button
                type="button"
                onClick={() => setLightboxPhoto(null)}
                aria-label="Fechar visualização"
                className="p-1 rounded hover:bg-slate-100 text-slate-600 cursor-pointer"
              >
                <X className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>
            <div className="bg-slate-900 flex items-center justify-center max-h-[70vh]">
              <img
                src={lightboxPhoto.dataUrl}
                alt={lightboxPhoto.legenda || lightboxPhoto.nomeArquivo}
                referrerPolicy="no-referrer"
                className="max-h-[70vh] w-auto object-contain"
              />
            </div>
            {(lightboxPhoto.legenda || lightboxPhoto.credito) && (
              <div className="px-4 py-3 bg-slate-50 text-xs text-slate-700 space-y-1">
                {lightboxPhoto.legenda && <p>{lightboxPhoto.legenda}</p>}
                {lightboxPhoto.credito && (
                  <p className="text-slate-500">{lightboxPhoto.credito}</p>
                )}
              </div>
            )}
          </div>
        </div>
      )}
    </section>
  );
}
