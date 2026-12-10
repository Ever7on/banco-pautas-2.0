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
  ListChecks,
  LogIn,
  PlusCircle,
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
  type PautaRecord,
} from '../types/pauta';
import { formatDateBR, formatWhatsApp } from '../utils/formatters';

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
};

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

  const [values, setValues] = useState<PautaFormValues>(INITIAL_VALUES);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [submittedSummary, setSubmittedSummary] = useState<{
    titulo: string;
    departamento: Departamento;
    localDistrito: string;
    dataPrevista: string;
    isUpdate: boolean;
  } | null>(null);

  // Sincroniza nome do líder autenticado quando formulário está vazio
  useEffect(() => {
    if (user?.displayName && !editingPauta) {
      setValues((prev) =>
        prev.liderNome.trim() === ''
          ? { ...prev, liderNome: user.displayName ?? '' }
          : prev,
      );
    }
  }, [user, editingPauta]);

  // Preenche campos ao editar uma pauta existente
  useEffect(() => {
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
      });
      sectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      setTimeout(() => tituloInputRef.current?.focus(), 350);
    }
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

    setSubmitting(true);
    try {
      if (editingPauta) {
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
            atualizadoEm: serverTimestamp(),
          });
        } catch (err) {
          handleFirestoreError(err, OperationType.UPDATE, pautaPath);
        }

        setSubmittedSummary({
          titulo,
          departamento: values.departamento,
          localDistrito,
          dataPrevista: values.dataPrevista,
          isUpdate: true,
        });
        onCancelEdit();
      } else {
        const colPath = 'pautas_anpa';
        try {
          await addDoc(collection(db, colPath), {
            titulo,
            departamento: values.departamento,
            localDistrito,
            dataPrevista: values.dataPrevista,
            autorizacao: values.autorizacao,
            liderNome,
            liderContato,
            personagem,
            descricao,
            status: 'Sugestão',
            prioridade: 'Média',
            formato: 'Portal Adventista (Notícias)',
            responsavel: 'A definir',
            origem: 'Líder Local',
            autorUid: user.uid,
            autorEmail: user.email,
            criadoEm: serverTimestamp(),
          });
        } catch (err) {
          handleFirestoreError(err, OperationType.CREATE, colPath);
        }

        setSubmittedSummary({
          titulo,
          departamento: values.departamento,
          localDistrito,
          dataPrevista: values.dataPrevista,
          isUpdate: false,
        });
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
    setSubmittedSummary(null);
    setErrorMsg(null);
    setValues({
      ...INITIAL_VALUES,
      liderNome: user?.displayName ?? '',
    });
    setTimeout(() => tituloInputRef.current?.focus(), 100);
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
                Preencha os campos abaixo com as informações principais. Nossa equipe entrará em contato pelo WhatsApp se precisar de material complementar.
              </p>
            </div>
            {editingPauta && (
              <button
                type="button"
                onClick={onCancelEdit}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-slate-300 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
              >
                <X className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Cancelar edição</span>
              </button>
            )}
          </div>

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
                    Detalhes da Pauta (O que vai acontecer, quem participa, horários e material disponível) *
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
                  placeholder="Conte os detalhes principais da história, número estimado de participantes, endereço e se a equipe local já tem fotos ou vídeos gravados..."
                  className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 text-sm text-slate-900 bg-white focus:outline-none focus:border-[#007a87] focus:ring-3 focus:ring-[#007a87]/15 resize-y"
                />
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
                  ? 'Enviando sugestão...'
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
