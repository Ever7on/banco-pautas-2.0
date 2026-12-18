import { useEffect, useRef, useState, type FormEvent } from 'react';
import type { User } from 'firebase/auth';
import {
  addDoc,
  collection,
  doc,
  serverTimestamp,
  updateDoc,
} from 'firebase/firestore';
import {
  AlertCircle,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  ListChecks,
  LogIn,
  PlusCircle,
  RotateCcw,
  Send,
  X,
} from 'lucide-react';
import { db, handleFirestoreError, OperationType } from '../firebase';
import {
  AUTORIZACOES,
  DEPARTAMENTOS,
  PAUTA_CONSTRAINTS,
  type AutorizacaoImagem,
  type Departamento,
  type PautaFormValues,
  type PautaFotoRecord,
  type PautaRecord,
  type PhotoDraftItem,
} from '../types/pauta';
import { formatDateBR, formatWhatsApp } from '../utils/formatters';
import { fetchPautaPhotos, syncPautaPhotos } from '../utils/pautaPhotos';
import { PhotoUploadField } from './PhotoUploadField';

interface PautaFormProps {
  user: User | null;
  emailVerified: boolean;
  onSignIn: () => void;
  authBusy: boolean;
  editingPauta: PautaRecord | null;
  onCancelEdit: () => void;
  onViewMyPautas: () => void;
  focusTrigger: number;
}

const INITIAL_VALUES: PautaFormValues = {
  titulo: '',
  departamento: DEPARTAMENTOS[0],
  localDistrito: '',
  dataPrevista: '',
  autorizacao: 'Pendente',
  liderNome: '',
  liderContato: '',
  descricao: '',
  horarioEvento: '',
  enderecoEvento: '',
  publicoEstimado: '',
  convidadosEntrevistados: '',
  linkMaterial: '',
  informacoesAdicionais: '',
};

const DRAFT_STORAGE_KEY = 'anpa_pauta_draft_v1';

function hasMeaningfulDraft(v: PautaFormValues): boolean {
  return Boolean(
    v.titulo.trim() ||
      v.localDistrito.trim() ||
      v.dataPrevista.trim() ||
      v.liderContato.trim() ||
      v.descricao.trim() ||
      v.horarioEvento.trim() ||
      v.enderecoEvento.trim() ||
      v.publicoEstimado.trim() ||
      v.convidadosEntrevistados.trim() ||
      v.linkMaterial.trim() ||
      v.informacoesAdicionais.trim(),
  );
}

function loadDraftFromStorage(): PautaFormValues | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(DRAFT_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<PautaFormValues>;
    const merged: PautaFormValues = {
      ...INITIAL_VALUES,
      ...parsed,
      departamento: DEPARTAMENTOS.includes(parsed.departamento as Departamento)
        ? (parsed.departamento as Departamento)
        : INITIAL_VALUES.departamento,
      autorizacao: AUTORIZACOES.includes(parsed.autorizacao as AutorizacaoImagem)
        ? (parsed.autorizacao as AutorizacaoImagem)
        : INITIAL_VALUES.autorizacao,
    };
    return hasMeaningfulDraft(merged) ? merged : null;
  } catch {
    return null;
  }
}

function clearDraftFromStorage() {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.removeItem(DRAFT_STORAGE_KEY);
  } catch {
    // ignore storage errors
  }
}

function hasExtraEventFields(pauta: PautaRecord): boolean {
  return Boolean(
    pauta.horarioEvento ||
      pauta.enderecoEvento ||
      pauta.publicoEstimado ||
      pauta.convidadosEntrevistados ||
      pauta.linkMaterial ||
      pauta.informacoesAdicionais,
  );
}

function hasExtraFormValues(v: PautaFormValues): boolean {
  return Boolean(
    v.horarioEvento ||
      v.enderecoEvento ||
      v.publicoEstimado ||
      v.convidadosEntrevistados ||
      v.linkMaterial ||
      v.informacoesAdicionais,
  );
}

export function PautaForm({
  user,
  emailVerified,
  onSignIn,
  authBusy,
  editingPauta,
  onCancelEdit,
  onViewMyPautas,
  focusTrigger,
}: PautaFormProps) {
  const tituloInputRef = useRef<HTMLInputElement | null>(null);
  const sectionRef = useRef<HTMLElement | null>(null);

  const [initialDraft] = useState<PautaFormValues | null>(() =>
    editingPauta ? null : loadDraftFromStorage(),
  );
  const [values, setValues] = useState<PautaFormValues>(
    initialDraft ?? INITIAL_VALUES,
  );
  const [draftRestored, setDraftRestored] = useState<boolean>(
    Boolean(initialDraft),
  );
  const [showEventExtras, setShowEventExtras] = useState<boolean>(
    initialDraft ? hasExtraFormValues(initialDraft) : false,
  );
  const [photos, setPhotos] = useState<PhotoDraftItem[]>([]);
  const [existingPhotos, setExistingPhotos] = useState<PautaFotoRecord[]>([]);
  const [loadingPhotos, setLoadingPhotos] = useState(false);

  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [submittedSummary, setSubmittedSummary] = useState<{
    titulo: string;
    departamento: Departamento;
    localDistrito: string;
    dataPrevista: string;
    fotosCount: number;
    isUpdate: boolean;
  } | null>(null);

  // Salva rascunho automático apenas ao preencher uma nova pauta
  useEffect(() => {
    if (editingPauta || submittedSummary) return;
    const timer = window.setTimeout(() => {
      try {
        if (hasMeaningfulDraft(values)) {
          window.localStorage.setItem(DRAFT_STORAGE_KEY, JSON.stringify(values));
        } else {
          window.localStorage.removeItem(DRAFT_STORAGE_KEY);
        }
      } catch {
        // ignore storage quota errors
      }
    }, 500);
    return () => window.clearTimeout(timer);
  }, [values, editingPauta, submittedSummary]);

  useEffect(() => {
    if (user?.displayName && !editingPauta) {
      setValues((prev) =>
        prev.liderNome.trim() === ''
          ? { ...prev, liderNome: user.displayName ?? '' }
          : prev,
      );
    }
  }, [user, editingPauta]);

  useEffect(() => {
    let active = true;

    if (editingPauta) {
      setSubmittedSummary(null);
      setErrorMsg(null);
      setValues({
        titulo: editingPauta.titulo,
        departamento: editingPauta.departamento,
        localDistrito: editingPauta.localDistrito,
        dataPrevista: editingPauta.dataPrevista,
        autorizacao: editingPauta.autorizacao,
        liderNome: editingPauta.liderNome,
        liderContato: editingPauta.liderContato,
        descricao: editingPauta.descricao,
        horarioEvento: editingPauta.horarioEvento ?? '',
        enderecoEvento: editingPauta.enderecoEvento ?? '',
        publicoEstimado: editingPauta.publicoEstimado ?? '',
        convidadosEntrevistados: editingPauta.convidadosEntrevistados ?? '',
        linkMaterial: editingPauta.linkMaterial ?? '',
        informacoesAdicionais: editingPauta.informacoesAdicionais ?? '',
      });
      setShowEventExtras(hasExtraEventFields(editingPauta));

      if ((editingPauta.fotosCount ?? 0) > 0) {
        setLoadingPhotos(true);
        fetchPautaPhotos(editingPauta.id)
          .then((loaded) => {
            if (!active) return;
            setExistingPhotos(loaded);
            setPhotos(
              loaded.map((foto) => ({
                localId: foto.id,
                existingDocId: foto.id,
                nomeArquivo: foto.nomeArquivo,
                dataUrl: foto.dataUrl,
                legenda: foto.legenda ?? '',
                credito: foto.credito ?? '',
              })),
            );
          })
          .catch(() => {
            if (!active) return;
            setExistingPhotos([]);
            setPhotos([]);
          })
          .finally(() => {
            if (active) setLoadingPhotos(false);
          });
      } else {
        setExistingPhotos([]);
        setPhotos([]);
      }

      sectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      setTimeout(() => tituloInputRef.current?.focus(), 350);
    } else {
      setExistingPhotos([]);
    }

    return () => {
      active = false;
    };
  }, [editingPauta]);

  useEffect(() => {
    if (focusTrigger > 0) {
      sectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      const timer = setTimeout(() => {
        tituloInputRef.current?.focus();
      }, 350);
      return () => clearTimeout(timer);
    }
  }, [focusTrigger]);

  function updateField<K extends keyof PautaFormValues>(
    field: K,
    value: PautaFormValues[K],
  ) {
    setValues((prev) => ({ ...prev, [field]: value }));
    if (errorMsg) setErrorMsg(null);
  }

  function validateValues(v: PautaFormValues): string | null {
    const titulo = v.titulo.trim();
    const localDistrito = v.localDistrito.trim();
    const liderNome = v.liderNome.trim();
    const liderContato = v.liderContato.trim();
    const descricao = v.descricao.trim();
    const linkMaterial = v.linkMaterial.trim();

    if (
      titulo.length < PAUTA_CONSTRAINTS.titulo.minLength ||
      titulo.length > PAUTA_CONSTRAINTS.titulo.maxLength
    ) {
      return `O título deve ter entre ${PAUTA_CONSTRAINTS.titulo.minLength} e ${PAUTA_CONSTRAINTS.titulo.maxLength} caracteres.`;
    }
    if (
      localDistrito.length < PAUTA_CONSTRAINTS.localDistrito.minLength ||
      localDistrito.length > PAUTA_CONSTRAINTS.localDistrito.maxLength
    ) {
      return `Informe a igreja/distrito (${PAUTA_CONSTRAINTS.localDistrito.minLength} a ${PAUTA_CONSTRAINTS.localDistrito.maxLength} caracteres).`;
    }
    if (!PAUTA_CONSTRAINTS.dataPrevista.pattern.test(v.dataPrevista)) {
      return 'Selecione uma data válida para o evento ou ação.';
    }
    if (
      liderNome.length < PAUTA_CONSTRAINTS.liderNome.minLength ||
      liderNome.length > PAUTA_CONSTRAINTS.liderNome.maxLength
    ) {
      return 'Informe seu nome completo.';
    }
    const phoneDigits = liderContato.replace(/\D/g, '');
    if (
      phoneDigits.length < 10 ||
      liderContato.length > PAUTA_CONSTRAINTS.liderContato.maxLength
    ) {
      return 'Informe um número de WhatsApp válido com DDD (ex.: (91) 99999-9999).';
    }
    if (
      descricao.length < PAUTA_CONSTRAINTS.descricao.minLength ||
      descricao.length > PAUTA_CONSTRAINTS.descricao.maxLength
    ) {
      return `Os detalhes da pauta devem ter entre ${PAUTA_CONSTRAINTS.descricao.minLength} e ${PAUTA_CONSTRAINTS.descricao.maxLength} caracteres.`;
    }
    if (
      linkMaterial !== '' &&
      !PAUTA_CONSTRAINTS.linkMaterial.pattern.test(linkMaterial)
    ) {
      return 'O link de apoio deve começar com https:// ou http://.';
    }
    return null;
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setErrorMsg(null);

    if (!user) {
      setErrorMsg(
        'Entre com seu e-mail ou conta Google antes de enviar para vincular e acompanhar a sua pauta com segurança.',
      );
      return;
    }

    if (!user.email || !emailVerified) {
      setErrorMsg(
        'Confirme seu endereço de e-mail pelo link enviado para sua caixa de entrada antes de enviar a pauta.',
      );
      return;
    }

    const validationError = validateValues(values);
    if (validationError) {
      setErrorMsg(validationError);
      return;
    }

    const titulo = values.titulo.trim();
    const localDistrito = values.localDistrito.trim();
    const liderNome = values.liderNome.trim();
    const liderContato = values.liderContato.trim();
    const descricao = values.descricao.trim();
    const personagemRaw = `${liderNome} (${liderContato})`;
    const personagem =
      personagemRaw.length > PAUTA_CONSTRAINTS.personagem.maxLength
        ? personagemRaw.slice(0, PAUTA_CONSTRAINTS.personagem.maxLength)
        : personagemRaw;

    const horarioEvento = values.horarioEvento
      .trim()
      .slice(0, PAUTA_CONSTRAINTS.horarioEvento.maxLength);
    const enderecoEvento = values.enderecoEvento
      .trim()
      .slice(0, PAUTA_CONSTRAINTS.enderecoEvento.maxLength);
    const publicoEstimado = values.publicoEstimado
      .trim()
      .slice(0, PAUTA_CONSTRAINTS.publicoEstimado.maxLength);
    const convidadosEntrevistados = values.convidadosEntrevistados
      .trim()
      .slice(0, PAUTA_CONSTRAINTS.convidadosEntrevistados.maxLength);
    const linkMaterial = values.linkMaterial
      .trim()
      .slice(0, PAUTA_CONSTRAINTS.linkMaterial.maxLength);
    const informacoesAdicionais = values.informacoesAdicionais
      .trim()
      .slice(0, PAUTA_CONSTRAINTS.informacoesAdicionais.maxLength);

    setSubmitting(true);
    try {
      let targetPautaId: string;

      if (editingPauta) {
        targetPautaId = editingPauta.id;
        const pautaPath = `pautas_anpa/${editingPauta.id}`;
        try {
          await updateDoc(doc(db, 'pautas_anpa', editingPauta.id), {
            titulo,
            departamento: values.departamento,
            localDistrito,
            dataPrevista: values.dataPrevista,
            autorizacao: values.autorizacao,
            liderNome,
            liderContato,
            personagem,
            descricao,
            horarioEvento,
            enderecoEvento,
            publicoEstimado,
            convidadosEntrevistados,
            linkMaterial,
            informacoesAdicionais,
            fotosCount: photos.length,
            atualizadoEm: serverTimestamp(),
          });
        } catch (err) {
          handleFirestoreError(err, OperationType.UPDATE, pautaPath);
        }

        await syncPautaPhotos(targetPautaId, user.uid, existingPhotos, photos);

        setSubmittedSummary({
          titulo,
          departamento: values.departamento,
          localDistrito,
          dataPrevista: values.dataPrevista,
          fotosCount: photos.length,
          isUpdate: true,
        });
        setPhotos([]);
        setExistingPhotos([]);
        onCancelEdit();
      } else {
        const colPath = 'pautas_anpa';
        try {
          const createdRef = await addDoc(collection(db, colPath), {
            titulo,
            departamento: values.departamento,
            localDistrito,
            dataPrevista: values.dataPrevista,
            autorizacao: values.autorizacao,
            liderNome,
            liderContato,
            personagem,
            descricao,
            horarioEvento,
            enderecoEvento,
            publicoEstimado,
            convidadosEntrevistados,
            linkMaterial,
            informacoesAdicionais,
            fotosCount: photos.length,
            status: 'Sugestão',
            prioridade: 'Média',
            formato: 'Portal Adventista (Notícias)',
            responsavel: 'A definir',
            origem: 'Líder Local',
            autorUid: user.uid,
            autorEmail: user.email,
            criadoEm: serverTimestamp(),
          });
          targetPautaId = createdRef.id;
        } catch (err) {
          handleFirestoreError(err, OperationType.CREATE, colPath);
        }

        if (photos.length > 0) {
          await syncPautaPhotos(targetPautaId, user.uid, [], photos);
        }

        setSubmittedSummary({
          titulo,
          departamento: values.departamento,
          localDistrito,
          dataPrevista: values.dataPrevista,
          fotosCount: photos.length,
          isUpdate: false,
        });
        clearDraftFromStorage();
        setDraftRestored(false);
        setPhotos([]);
        setExistingPhotos([]);
      }

      sectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    } catch (err) {
      const msg =
        err instanceof Error && err.message.includes('Missing or insufficient permissions')
          ? 'Permissão negada ao gravar no Firestore. Verifique se você está conectado com um e-mail confirmado.'
          : 'Não foi possível enviar no momento. Tente novamente em instantes.';
      setErrorMsg(msg);
    } finally {
      setSubmitting(false);
    }
  }

  function handleResetForm() {
    clearDraftFromStorage();
    setDraftRestored(false);
    setSubmittedSummary(null);
    setErrorMsg(null);
    setShowEventExtras(false);
    setPhotos([]);
    setExistingPhotos([]);
    setValues({
      ...INITIAL_VALUES,
      liderNome: user?.displayName ?? '',
    });
    setTimeout(() => tituloInputRef.current?.focus(), 100);
  }

  function handleDiscardDraft() {
    clearDraftFromStorage();
    setDraftRestored(false);
    setShowEventExtras(false);
    setErrorMsg(null);
    setValues({
      ...INITIAL_VALUES,
      liderNome: user?.displayName ?? '',
    });
  }

  return (
    <section
      ref={sectionRef}
      id="formulario-pauta"
      className="bg-white rounded-xl p-6 sm:p-9 border border-slate-200 scroll-mt-20"
    >
      {submittedSummary ? (
        <div className="py-8 px-2 text-center">
          <div className="mx-auto w-14 h-14 rounded-full bg-emerald-50 text-emerald-700 flex items-center justify-center mb-4">
            <CheckCircle2 className="w-8 h-8" aria-hidden="true" />
          </div>
          <h2 className="font-display text-2xl font-bold text-[#003366] mb-2">
            {submittedSummary.isUpdate
              ? 'Pauta atualizada com sucesso!'
              : 'Pauta enviada com sucesso!'}
          </h2>
          <p className="text-sm sm:text-base text-slate-600 max-w-xl mx-auto mb-6">
            Muito obrigado pela parceria! A equipe de Comunicação da Associação Norte do Pará já recebeu os dados da sua igreja e fará a avaliação editorial.
          </p>

          <div className="max-w-lg mx-auto mb-8 p-4 rounded-lg bg-slate-50 border border-slate-200 text-left">
            <p className="font-semibold text-sm text-[#003366] mb-1">
              {submittedSummary.titulo}
            </p>
            <p className="text-xs text-slate-500">
              {submittedSummary.departamento} · {submittedSummary.localDistrito} ·{' '}
              {formatDateBR(submittedSummary.dataPrevista)}
              {submittedSummary.fotosCount > 0 && (
                <>
                  {' '}
                  · {submittedSummary.fotosCount}{' '}
                  {submittedSummary.fotosCount === 1 ? 'foto anexada' : 'fotos anexadas'}
                </>
              )}
            </p>
          </div>

          <div className="flex flex-wrap items-center justify-center gap-3">
            <button
              type="button"
              onClick={handleResetForm}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-[#003366] hover:bg-[#00264d] text-white text-sm font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <PlusCircle className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>Enviar outra sugestão</span>
            </button>
            <button
              type="button"
              onClick={onViewMyPautas}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-[#003366] text-sm font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <ListChecks className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>Acompanhar minhas pautas</span>
            </button>
          </div>
        </div>
      ) : (
        <>
          <div className="pb-5 mb-6 border-b border-slate-200 flex flex-wrap items-start justify-between gap-4">
            <div>
              <h2 className="font-display text-xl sm:text-2xl font-bold text-[#003366] mb-1">
                {editingPauta
                  ? 'Editar Sugestão de Pauta'
                  : 'Formulário de Sugestão de Pauta'}
              </h2>
              <p className="text-sm text-slate-600 max-w-2xl">
                Preencha os campos principais e, se desejar, inclua fotos e dados complementares do evento para ajudar nossa equipe na produção da matéria.
              </p>
            </div>
            {editingPauta && (
              <button
                type="button"
                onClick={() => {
                  setPhotos([]);
                  setExistingPhotos([]);
                  setDraftRestored(false);
                  setShowEventExtras(false);
                  setErrorMsg(null);
                  setValues({
                    ...INITIAL_VALUES,
                    liderNome: user?.displayName ?? '',
                  });
                  onCancelEdit();
                }}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-slate-300 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
              >
                <X className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Cancelar edição</span>
              </button>
            )}
          </div>

          {draftRestored && !editingPauta && (
            <div className="mb-5 px-4 py-3 rounded-lg bg-slate-50 border border-slate-200 flex flex-wrap items-center justify-between gap-3">
              <p className="text-xs text-slate-700">
                <strong className="text-[#003366]">Rascunho restaurado automaticamente.</strong>{' '}
                Continue de onde parou — lembre-se de anexar fotos novamente, se desejar.
              </p>
              <button
                type="button"
                onClick={handleDiscardDraft}
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600 hover:text-red-700 whitespace-nowrap shrink-0 cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Limpar rascunho</span>
              </button>
            </div>
          )}

          {!user && (
            <div className="mb-6 p-4 rounded-lg bg-slate-50 border border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <p className="text-sm font-semibold text-[#003366]">
                  Identificação do Líder de Comunicação
                </p>
                <p className="text-xs text-slate-600 mt-0.5">
                  Entre com sua conta Google ou qualquer e-mail (Outlook, Yahoo, institucional) para enviar e acompanhar suas pautas.
                </p>
              </div>
              <button
                type="button"
                onClick={onSignIn}
                disabled={authBusy}
                className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-[#003366] hover:bg-[#00264d] text-white text-xs font-bold transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-60"
              >
                <LogIn className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>Entrar ou criar conta</span>
              </button>
            </div>
          )}

          {errorMsg && (
            <div
              role="alert"
              className="mb-6 p-4 rounded-lg bg-red-50 border border-red-200 flex items-start gap-3 text-red-900"
            >
              <AlertCircle
                className="w-5 h-5 text-red-600 shrink-0 mt-0.5"
                aria-hidden="true"
              />
              <p className="text-sm font-medium">{errorMsg}</p>
            </div>
          )}

          <form onSubmit={handleSubmit} noValidate>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
              <div className="md:col-span-2">
                <label
                  htmlFor="titulo"
                  className="block text-sm font-bold text-[#003366] mb-1.5"
                >
                  Título ou Assunto da Pauta *
                </label>
                <input
                  ref={tituloInputRef}
                  id="titulo"
                  type="text"
                  required
                  maxLength={PAUTA_CONSTRAINTS.titulo.maxLength}
                  value={values.titulo}
                  onChange={(e) => updateField('titulo', e.target.value)}
                  placeholder="Ex.: Feira de Saúde atende mais de 300 moradores em Castanhal"
                  className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 text-sm text-slate-900 bg-white focus:outline-none focus:border-[#007a87] focus:ring-3 focus:ring-[#007a87]/15"
                />
              </div>

              <div>
                <label
                  htmlFor="departamento"
                  className="block text-sm font-bold text-[#003366] mb-1.5"
                >
                  Departamento / Ministério *
                </label>
                <select
                  id="departamento"
                  required
                  value={values.departamento}
                  onChange={(e) =>
                    updateField('departamento', e.target.value as Departamento)
                  }
                  className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 text-sm text-slate-900 bg-white focus:outline-none focus:border-[#007a87] focus:ring-3 focus:ring-[#007a87]/15"
                >
                  {DEPARTAMENTOS.map((dep) => (
                    <option key={dep} value={dep}>
                      {dep}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label
                  htmlFor="localDistrito"
                  className="block text-sm font-bold text-[#003366] mb-1.5"
                >
                  Igreja / Distrito / Município *
                </label>
                <input
                  id="localDistrito"
                  type="text"
                  required
                  maxLength={PAUTA_CONSTRAINTS.localDistrito.maxLength}
                  value={values.localDistrito}
                  onChange={(e) => updateField('localDistrito', e.target.value)}
                  placeholder="Ex.: IASD Central de Marituba - Distrito Sede"
                  className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 text-sm text-slate-900 bg-white focus:outline-none focus:border-[#007a87] focus:ring-3 focus:ring-[#007a87]/15"
                />
              </div>

              <div>
                <label
                  htmlFor="dataPrevista"
                  className="block text-sm font-bold text-[#003366] mb-1.5"
                >
                  Data do Evento / Ação *
                </label>
                <input
                  id="dataPrevista"
                  type="date"
                  required
                  value={values.dataPrevista}
                  onChange={(e) => updateField('dataPrevista', e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 text-sm text-slate-900 bg-white focus:outline-none focus:border-[#007a87] focus:ring-3 focus:ring-[#007a87]/15"
                />
              </div>

              <div>
                <label
                  htmlFor="autorizacao"
                  className="block text-sm font-bold text-[#003366] mb-1.5"
                >
                  Autorização de Uso de Imagem
                </label>
                <select
                  id="autorizacao"
                  value={values.autorizacao}
                  onChange={(e) =>
                    updateField('autorizacao', e.target.value as AutorizacaoImagem)
                  }
                  className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 text-sm text-slate-900 bg-white focus:outline-none focus:border-[#007a87] focus:ring-3 focus:ring-[#007a87]/15"
                >
                  {AUTORIZACOES.map((opt) => (
                    <option key={opt} value={opt}>
                      {opt === 'Pendente'
                        ? 'Ainda será coletada'
                        : opt === 'Assinada'
                          ? 'Já temos autorização assinada'
                          : 'Não se aplica'}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label
                  htmlFor="liderNome"
                  className="block text-sm font-bold text-[#003366] mb-1.5"
                >
                  Seu Nome (Diretor de Comunicação / Líder) *
                </label>
                <input
                  id="liderNome"
                  type="text"
                  required
                  maxLength={PAUTA_CONSTRAINTS.liderNome.maxLength}
                  value={values.liderNome}
                  onChange={(e) => updateField('liderNome', e.target.value)}
                  placeholder="Nome completo"
                  className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 text-sm text-slate-900 bg-white focus:outline-none focus:border-[#007a87] focus:ring-3 focus:ring-[#007a87]/15"
                />
              </div>

              <div>
                <label
                  htmlFor="liderContato"
                  className="block text-sm font-bold text-[#003366] mb-1.5"
                >
                  WhatsApp para Contato *
                </label>
                <input
                  id="liderContato"
                  type="tel"
                  required
                  maxLength={PAUTA_CONSTRAINTS.liderContato.maxLength}
                  value={values.liderContato}
                  onChange={(e) =>
                    updateField('liderContato', formatWhatsApp(e.target.value))
                  }
                  placeholder="(91) 99999-9999"
                  className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 text-sm text-slate-900 bg-white focus:outline-none focus:border-[#007a87] focus:ring-3 focus:ring-[#007a87]/15"
                />
              </div>

              <div className="md:col-span-2">
                <div className="flex items-center justify-between gap-4 mb-1.5">
                  <label
                    htmlFor="descricao"
                    className="block text-sm font-bold text-[#003366]"
                  >
                    Detalhes da Pauta (O que vai acontecer, quem participa e resumo da história) *
                  </label>
                  <span className="text-xs text-slate-400 tabular-nums shrink-0">
                    {values.descricao.length}/{PAUTA_CONSTRAINTS.descricao.maxLength}
                  </span>
                </div>
                <textarea
                  id="descricao"
                  required
                  rows={5}
                  maxLength={PAUTA_CONSTRAINTS.descricao.maxLength}
                  value={values.descricao}
                  onChange={(e) => updateField('descricao', e.target.value)}
                  placeholder="Conte os detalhes principais da história, impacto na comunidade, testemunhos ou momentos marcantes da programação..."
                  className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 text-sm text-slate-900 bg-white focus:outline-none focus:border-[#007a87] focus:ring-3 focus:ring-[#007a87]/15 resize-y"
                />
              </div>

              {/* Seção expansível de mais informações relacionadas ao evento */}
              <div className="md:col-span-2 pt-2 border-t border-slate-200">
                <button
                  type="button"
                  aria-expanded={showEventExtras}
                  onClick={() => setShowEventExtras((prev) => !prev)}
                  className="w-full flex items-center justify-between gap-4 py-2.5 px-3.5 rounded-lg bg-slate-50 hover:bg-slate-100 border border-slate-200 text-left transition-colors cursor-pointer"
                >
                  <div>
                    <span className="block text-sm font-bold text-[#003366]">
                      Mais informações sobre o evento (opcional)
                    </span>
                    <span className="block text-xs text-slate-500 mt-0.5">
                      Horário, endereço completo, público estimado, entrevistados, link do Drive e observações extras
                    </span>
                  </div>
                  {showEventExtras ? (
                    <ChevronUp className="w-4 h-4 text-[#003366] shrink-0" aria-hidden="true" />
                  ) : (
                    <ChevronDown className="w-4 h-4 text-[#003366] shrink-0" aria-hidden="true" />
                  )}
                </button>

                {showEventExtras && (
                  <div className="mt-4 grid grid-cols-1 md:grid-cols-2 gap-4 pt-2">
                    <div>
                      <label
                        htmlFor="horarioEvento"
                        className="block text-xs font-bold text-[#003366] mb-1.5"
                      >
                        Horário do Evento
                      </label>
                      <input
                        id="horarioEvento"
                        type="text"
                        maxLength={PAUTA_CONSTRAINTS.horarioEvento.maxLength}
                        value={values.horarioEvento}
                        onChange={(e) => updateField('horarioEvento', e.target.value)}
                        placeholder="Ex.: 08h30 às 17h00"
                        className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 text-sm text-slate-900 bg-white focus:outline-none focus:border-[#007a87] focus:ring-3 focus:ring-[#007a87]/15"
                      />
                    </div>

                    <div>
                      <label
                        htmlFor="publicoEstimado"
                        className="block text-xs font-bold text-[#003366] mb-1.5"
                      >
                        Público Estimado / Beneficiados
                      </label>
                      <input
                        id="publicoEstimado"
                        type="text"
                        maxLength={PAUTA_CONSTRAINTS.publicoEstimado.maxLength}
                        value={values.publicoEstimado}
                        onChange={(e) => updateField('publicoEstimado', e.target.value)}
                        placeholder="Ex.: 250 pessoas da comunidade"
                        className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 text-sm text-slate-900 bg-white focus:outline-none focus:border-[#007a87] focus:ring-3 focus:ring-[#007a87]/15"
                      />
                    </div>

                    <div className="md:col-span-2">
                      <label
                        htmlFor="enderecoEvento"
                        className="block text-xs font-bold text-[#003366] mb-1.5"
                      >
                        Endereço Completo ou Ponto de Referência
                      </label>
                      <input
                        id="enderecoEvento"
                        type="text"
                        maxLength={PAUTA_CONSTRAINTS.enderecoEvento.maxLength}
                        value={values.enderecoEvento}
                        onChange={(e) => updateField('enderecoEvento', e.target.value)}
                        placeholder="Ex.: Av. Maximino Porpino, 450 - Centro, Castanhal - PA"
                        className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 text-sm text-slate-900 bg-white focus:outline-none focus:border-[#007a87] focus:ring-3 focus:ring-[#007a87]/15"
                      />
                    </div>

                    <div>
                      <label
                        htmlFor="convidadosEntrevistados"
                        className="block text-xs font-bold text-[#003366] mb-1.5"
                      >
                        Pastores, Convidados ou Entrevistados
                      </label>
                      <input
                        id="convidadosEntrevistados"
                        type="text"
                        maxLength={PAUTA_CONSTRAINTS.convidadosEntrevistados.maxLength}
                        value={values.convidadosEntrevistados}
                        onChange={(e) =>
                          updateField('convidadosEntrevistados', e.target.value)
                        }
                        placeholder="Ex.: Pr. Marcos Lima, Dra. Camila (coordenadora)"
                        className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 text-sm text-slate-900 bg-white focus:outline-none focus:border-[#007a87] focus:ring-3 focus:ring-[#007a87]/15"
                      />
                    </div>

                    <div>
                      <label
                        htmlFor="linkMaterial"
                        className="block text-xs font-bold text-[#003366] mb-1.5"
                      >
                        Link de Apoio (Google Drive, Vídeo ou Página)
                      </label>
                      <input
                        id="linkMaterial"
                        type="url"
                        maxLength={PAUTA_CONSTRAINTS.linkMaterial.maxLength}
                        value={values.linkMaterial}
                        onChange={(e) => updateField('linkMaterial', e.target.value)}
                        placeholder="https://drive.google.com/..."
                        className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 text-sm text-slate-900 bg-white focus:outline-none focus:border-[#007a87] focus:ring-3 focus:ring-[#007a87]/15"
                      />
                    </div>

                    <div className="md:col-span-2">
                      <div className="flex items-center justify-between gap-4 mb-1.5">
                        <label
                          htmlFor="informacoesAdicionais"
                          className="block text-xs font-bold text-[#003366]"
                        >
                          Observações Adicionais do Evento (programação, logística, curiosidades)
                        </label>
                        <span className="text-xs text-slate-400 tabular-nums shrink-0">
                          {values.informacoesAdicionais.length}/
                          {PAUTA_CONSTRAINTS.informacoesAdicionais.maxLength}
                        </span>
                      </div>
                      <textarea
                        id="informacoesAdicionais"
                        rows={3}
                        maxLength={PAUTA_CONSTRAINTS.informacoesAdicionais.maxLength}
                        value={values.informacoesAdicionais}
                        onChange={(e) =>
                          updateField('informacoesAdicionais', e.target.value)
                        }
                        placeholder="Cronograma, serviços oferecidos, parceiros locais, depoimentos já colhidos ou orientações para cobertura..."
                        className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 text-sm text-slate-900 bg-white focus:outline-none focus:border-[#007a87] focus:ring-3 focus:ring-[#007a87]/15 resize-y"
                      />
                    </div>
                  </div>
                )}
              </div>

              {/* Upload de fotos para composição da matéria */}
              <div className="md:col-span-2 pt-2 border-t border-slate-200">
                {loadingPhotos ? (
                  <p className="text-xs text-slate-500 py-3">
                    Carregando fotos já anexadas...
                  </p>
                ) : (
                  <PhotoUploadField
                    photos={photos}
                    onChange={setPhotos}
                    disabled={submitting}
                  />
                )}
              </div>
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="mt-6 w-full py-3.5 px-6 rounded-lg bg-[#007a87] hover:bg-[#005f69] text-white font-bold text-sm sm:text-base flex items-center justify-center gap-2.5 transition-colors cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed"
            >
              <Send className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>
                {submitting
                  ? 'Enviando sugestão e fotos...'
                  : editingPauta
                    ? 'Salvar Alterações da Pauta'
                    : 'Enviar Sugestão para a Comunicação ANPa'}
              </span>
            </button>
          </form>
        </>
      )}
    </section>
  );
}
