import { useEffect, useMemo, useState, type DragEvent, type FormEvent } from 'react';
import type { User } from 'firebase/auth';
import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  updateDoc,
} from 'firebase/firestore';
import {
  AlertCircle,
  Download,
  ExternalLink,
  FileSpreadsheet,
  LogIn,
  Maximize2,
  Pencil,
  PlusCircle,
  Search,
  ShieldAlert,
  Trash2,
  X,
} from 'lucide-react';
import * as XLSX from 'xlsx';
import { BrandMark } from './BrandMark';
import { PhotoUploadField } from './PhotoUploadField';
import { db, handleFirestoreError, OperationType } from '../firebase';
import {
  AUTORIZACOES,
  DEPARTAMENTOS,
  FORMATOS,
  PAUTA_CONSTRAINTS,
  PRIORIDADES,
  type AutorizacaoImagem,
  type Departamento,
  type PautaFormato,
  type PautaFotoRecord,
  type PautaPrioridade,
  type PautaRecord,
  type PautaStatus,
  type PhotoDraftItem,
} from '../types/pauta';
import { formatDateBR } from '../utils/formatters';
import { fetchPautaPhotos, syncPautaPhotos } from '../utils/pautaPhotos';

interface AdminEditorialPanelProps {
  user: User | null;
  authReady: boolean;
  authBusy: boolean;
  isAdmin: boolean;
  onSignIn: () => Promise<void>;
  onGoToPortal: () => void;
}

const KANBAN_COLUMNS: { status: PautaStatus; label: string }[] = [
  { status: 'Sugestão', label: 'Sugestões Recebidas' },
  { status: 'Em Produção', label: 'Em Produção' },
  { status: 'Em Aprovação', label: 'Em Aprovação' },
  { status: 'Publicado', label: 'Publicado' },
];

interface ModalFormState {
  id: string | null;
  titulo: string;
  departamento: Departamento;
  localDistrito: string;
  status: PautaStatus;
  formato: PautaFormato;
  prioridade: PautaPrioridade;
  dataPrevista: string;
  autorizacao: AutorizacaoImagem;
  personagem: string;
  responsavel: string;
  descricao: string;
  horarioEvento: string;
  enderecoEvento: string;
  publicoEstimado: string;
  convidadosEntrevistados: string;
  linkMaterial: string;
  informacoesAdicionais: string;
  notasEditoriais: string;
}

const EMPTY_MODAL_FORM: ModalFormState = {
  id: null,
  titulo: '',
  departamento: DEPARTAMENTOS[0],
  localDistrito: '',
  status: 'Sugestão',
  formato: FORMATOS[0],
  prioridade: 'Média',
  dataPrevista: new Date().toISOString().slice(0, 10),
  autorizacao: 'Pendente',
  personagem: '',
  responsavel: 'A definir',
  descricao: '',
  horarioEvento: '',
  enderecoEvento: '',
  publicoEstimado: '',
  convidadosEntrevistados: '',
  linkMaterial: '',
  informacoesAdicionais: '',
  notasEditoriais: '',
};

export function AdminEditorialPanel({
  user,
  authReady,
  authBusy,
  isAdmin,
  onSignIn,
  onGoToPortal,
}: AdminEditorialPanelProps) {
  const [pautas, setPautas] = useState<PautaRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState('');
  const [depFilter, setDepFilter] = useState('');
  const [origemFilter, setOrigemFilter] = useState('');

  const [draggedId, setDraggedId] = useState<string | null>(null);
  const [dragOverCol, setDragOverCol] = useState<PautaStatus | null>(null);

  const [modalOpen, setModalOpen] = useState(false);
  const [modalForm, setModalForm] = useState<ModalFormState>(EMPTY_MODAL_FORM);
  const [modalPhotos, setModalPhotos] = useState<PhotoDraftItem[]>([]);
  const [existingModalPhotos, setExistingModalPhotos] = useState<PautaFotoRecord[]>(
    [],
  );
  const [loadingModalPhotos, setLoadingModalPhotos] = useState(false);
  const [previewPhoto, setPreviewPhoto] = useState<PhotoDraftItem | null>(null);

  const [modalError, setModalError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [panelError, setPanelError] = useState<string | null>(null);

  useEffect(() => {
    if (!isAdmin) return;
    setLoading(true);
    const colPath = 'pautas_anpa';
    const q = query(
      collection(db, colPath),
      orderBy('criadoEm', 'desc'),
      limit(150),
    );

    const unsubscribe = onSnapshot(
      q,
      (snapshot) => {
        const items: PautaRecord[] = snapshot.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<PautaRecord, 'id'>),
        }));
        setPautas(items);
        setLoading(false);
      },
      (error) => {
        setLoading(false);
        handleFirestoreError(error, OperationType.LIST, colPath);
      },
    );

    return unsubscribe;
  }, [isAdmin]);

  const filtered = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return pautas.filter((p) => {
      if (depFilter && p.departamento !== depFilter) return false;
      if (origemFilter && p.origem !== origemFilter) return false;
      if (q) {
        const hay =
          `${p.titulo} ${p.localDistrito} ${p.personagem} ${p.descricao} ${p.enderecoEvento ?? ''} ${p.convidadosEntrevistados ?? ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [pautas, depFilter, origemFilter, searchTerm]);

  function openNewModal() {
    setModalForm({
      ...EMPTY_MODAL_FORM,
      dataPrevista: new Date().toISOString().slice(0, 10),
    });
    setModalPhotos([]);
    setExistingModalPhotos([]);
    setLoadingModalPhotos(false);
    setPreviewPhoto(null);
    setModalError(null);
    setConfirmDelete(false);
    setModalOpen(true);
  }

  function openEditModal(pauta: PautaRecord) {
    setModalForm({
      id: pauta.id,
      titulo: pauta.titulo,
      departamento: pauta.departamento,
      localDistrito: pauta.localDistrito,
      status: pauta.status,
      formato: pauta.formato,
      prioridade: pauta.prioridade,
      dataPrevista: pauta.dataPrevista,
      autorizacao: pauta.autorizacao,
      personagem: pauta.personagem,
      responsavel: pauta.responsavel,
      descricao: pauta.descricao,
      horarioEvento: pauta.horarioEvento ?? '',
      enderecoEvento: pauta.enderecoEvento ?? '',
      publicoEstimado: pauta.publicoEstimado ?? '',
      convidadosEntrevistados: pauta.convidadosEntrevistados ?? '',
      linkMaterial: pauta.linkMaterial ?? '',
      informacoesAdicionais: pauta.informacoesAdicionais ?? '',
      notasEditoriais: pauta.notasEditoriais ?? '',
    });
    setModalPhotos([]);
    setExistingModalPhotos([]);
    setPreviewPhoto(null);
    setModalError(null);
    setConfirmDelete(false);
    setModalOpen(true);

    if ((pauta.fotosCount ?? 0) > 0) {
      setLoadingModalPhotos(true);
      fetchPautaPhotos(pauta.id)
        .then((loaded) => {
          setExistingModalPhotos(loaded);
          setModalPhotos(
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
          setModalError('Não foi possível carregar as fotos anexadas.');
        })
        .finally(() => {
          setLoadingModalPhotos(false);
        });
    } else {
      setLoadingModalPhotos(false);
    }
  }

  function closeModal() {
    if (saving) return;
    setModalOpen(false);
    setPreviewPhoto(null);
    setConfirmDelete(false);
    setModalError(null);
  }

  async function handleDrop(e: DragEvent<HTMLDivElement>, novoStatus: PautaStatus) {
    e.preventDefault();
    setDragOverCol(null);
    if (!draggedId) return;

    const target = pautas.find((p) => p.id === draggedId);
    setDraggedId(null);
    if (!target || target.status === novoStatus) return;

    setPanelError(null);
    const docPath = `pautas_anpa/${target.id}`;
    try {
      try {
        await updateDoc(doc(db, 'pautas_anpa', target.id), {
          status: novoStatus,
          atualizadoEm: serverTimestamp(),
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, docPath);
      }
    } catch {
      setPanelError('Não foi possível mover a pauta de coluna. Tente novamente.');
    }
  }

  async function handleModalSubmit(e: FormEvent) {
    e.preventDefault();
    setModalError(null);

    if (!user || !user.email) {
      setModalError('Conta autenticada sem e-mail válido.');
      return;
    }

    const titulo = modalForm.titulo.trim();
    const localDistrito = modalForm.localDistrito.trim();
    const personagem = modalForm.personagem.trim();
    const descricao = modalForm.descricao.trim();
    const responsavel =
      modalForm.responsavel.trim().length >= PAUTA_CONSTRAINTS.responsavel.minLength
        ? modalForm.responsavel.trim().slice(0, PAUTA_CONSTRAINTS.responsavel.maxLength)
        : 'A definir';
    const notasEditoriais = modalForm.notasEditoriais
      .trim()
      .slice(0, PAUTA_CONSTRAINTS.notasEditoriais.maxLength);

    const horarioEvento = modalForm.horarioEvento
      .trim()
      .slice(0, PAUTA_CONSTRAINTS.horarioEvento.maxLength);
    const enderecoEvento = modalForm.enderecoEvento
      .trim()
      .slice(0, PAUTA_CONSTRAINTS.enderecoEvento.maxLength);
    const publicoEstimado = modalForm.publicoEstimado
      .trim()
      .slice(0, PAUTA_CONSTRAINTS.publicoEstimado.maxLength);
    const convidadosEntrevistados = modalForm.convidadosEntrevistados
      .trim()
      .slice(0, PAUTA_CONSTRAINTS.convidadosEntrevistados.maxLength);
    const linkMaterial = modalForm.linkMaterial
      .trim()
      .slice(0, PAUTA_CONSTRAINTS.linkMaterial.maxLength);
    const informacoesAdicionais = modalForm.informacoesAdicionais
      .trim()
      .slice(0, PAUTA_CONSTRAINTS.informacoesAdicionais.maxLength);

    if (
      titulo.length < PAUTA_CONSTRAINTS.titulo.minLength ||
      titulo.length > PAUTA_CONSTRAINTS.titulo.maxLength
    ) {
      setModalError(
        `O título deve ter entre ${PAUTA_CONSTRAINTS.titulo.minLength} e ${PAUTA_CONSTRAINTS.titulo.maxLength} caracteres.`,
      );
      return;
    }
    if (
      localDistrito.length < PAUTA_CONSTRAINTS.localDistrito.minLength ||
      localDistrito.length > PAUTA_CONSTRAINTS.localDistrito.maxLength
    ) {
      setModalError('Informe a igreja, distrito ou município.');
      return;
    }
    if (!PAUTA_CONSTRAINTS.dataPrevista.pattern.test(modalForm.dataPrevista)) {
      setModalError('Informe uma data prevista válida.');
      return;
    }
    if (
      personagem.length < PAUTA_CONSTRAINTS.personagem.minLength ||
      personagem.length > PAUTA_CONSTRAINTS.personagem.maxLength
    ) {
      setModalError('Informe o líder, contato ou entrevistado (mínimo 3 caracteres).');
      return;
    }
    if (
      descricao.length < PAUTA_CONSTRAINTS.descricao.minLength ||
      descricao.length > PAUTA_CONSTRAINTS.descricao.maxLength
    ) {
      setModalError(
        `O briefing deve ter entre ${PAUTA_CONSTRAINTS.descricao.minLength} e ${PAUTA_CONSTRAINTS.descricao.maxLength} caracteres.`,
      );
      return;
    }
    if (
      linkMaterial !== '' &&
      !PAUTA_CONSTRAINTS.linkMaterial.pattern.test(linkMaterial)
    ) {
      setModalError('O link de apoio deve começar com https:// ou http://.');
      return;
    }

    setSaving(true);
    try {
      if (modalForm.id) {
        const docPath = `pautas_anpa/${modalForm.id}`;
        try {
          await updateDoc(doc(db, 'pautas_anpa', modalForm.id), {
            titulo,
            departamento: modalForm.departamento,
            localDistrito,
            status: modalForm.status,
            formato: modalForm.formato,
            prioridade: modalForm.prioridade,
            dataPrevista: modalForm.dataPrevista,
            autorizacao: modalForm.autorizacao,
            personagem,
            responsavel,
            descricao,
            horarioEvento,
            enderecoEvento,
            publicoEstimado,
            convidadosEntrevistados,
            linkMaterial,
            informacoesAdicionais,
            fotosCount: modalPhotos.length,
            notasEditoriais,
            atualizadoEm: serverTimestamp(),
          });
        } catch (err) {
          handleFirestoreError(err, OperationType.UPDATE, docPath);
        }

        await syncPautaPhotos(
          modalForm.id,
          user.uid,
          existingModalPhotos,
          modalPhotos,
        );
      } else {
        const colPath = 'pautas_anpa';
        const liderNome = personagem.slice(0, PAUTA_CONSTRAINTS.liderNome.maxLength);
        const liderContato = personagem.slice(0, PAUTA_CONSTRAINTS.liderContato.maxLength);
        let newPautaId: string;
        try {
          const createdRef = await addDoc(collection(db, colPath), {
            titulo,
            departamento: modalForm.departamento,
            localDistrito,
            status: modalForm.status,
            formato: modalForm.formato,
            prioridade: modalForm.prioridade,
            dataPrevista: modalForm.dataPrevista,
            autorizacao: modalForm.autorizacao,
            liderNome: liderNome.length >= 2 ? liderNome : 'Equipe ANPa',
            liderContato: liderContato.length >= 3 ? liderContato : 'ANPa',
            personagem,
            responsavel,
            descricao,
            horarioEvento,
            enderecoEvento,
            publicoEstimado,
            convidadosEntrevistados,
            linkMaterial,
            informacoesAdicionais,
            fotosCount: modalPhotos.length,
            notasEditoriais,
            origem: 'Comunicação ANPa',
            autorUid: user.uid,
            autorEmail: user.email,
            criadoEm: serverTimestamp(),
          });
          newPautaId = createdRef.id;
        } catch (err) {
          handleFirestoreError(err, OperationType.CREATE, colPath);
        }

        if (modalPhotos.length > 0) {
          await syncPautaPhotos(newPautaId, user.uid, [], modalPhotos);
        }
      }
      setModalOpen(false);
      setPreviewPhoto(null);
      setConfirmDelete(false);
    } catch {
      setModalError('Não foi possível salvar as alterações no Firestore.');
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete() {
    if (!modalForm.id) return;
    setModalError(null);
    setSaving(true);
    const docPath = `pautas_anpa/${modalForm.id}`;
    try {
      const photos = await fetchPautaPhotos(modalForm.id);
      for (const foto of photos) {
        const fotoPath = `${docPath}/fotos/${foto.id}`;
        try {
          await deleteDoc(doc(db, 'pautas_anpa', modalForm.id, 'fotos', foto.id));
        } catch (err) {
          handleFirestoreError(err, OperationType.DELETE, fotoPath);
        }
      }

      try {
        await deleteDoc(doc(db, 'pautas_anpa', modalForm.id));
      } catch (err) {
        handleFirestoreError(err, OperationType.DELETE, docPath);
      }
      setModalOpen(false);
      setPreviewPhoto(null);
      setConfirmDelete(false);
    } catch {
      setModalError('Não foi possível excluir esta pauta.');
    } finally {
      setSaving(false);
    }
  }

  function handleExportExcel() {
    const rows = filtered.map((p) => ({
      Título: p.titulo,
      Departamento: p.departamento,
      'Igreja / Distrito': p.localDistrito,
      Status: p.status,
      Prioridade: p.prioridade,
      Canal: p.formato,
      'Data Prevista': p.dataPrevista,
      Horário: p.horarioEvento ?? '',
      Endereço: p.enderecoEvento ?? '',
      'Público Estimado': p.publicoEstimado ?? '',
      'Líder / Contato': p.personagem,
      'Convidados / Entrevistados': p.convidadosEntrevistados ?? '',
      'Termo de Imagem': p.autorizacao,
      Responsável: p.responsavel,
      Origem: p.origem,
      'Qtd. Fotos': p.fotosCount ?? 0,
      'Link de Apoio': p.linkMaterial ?? '',
      Detalhes: p.descricao,
      'Informações Complementares': p.informacoesAdicionais ?? '',
      'Retorno Editorial': p.notasEditoriais ?? '',
    }));

    const ws = XLSX.utils.json_to_sheet(rows);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Pautas ANPa');
    XLSX.writeFile(
      wb,
      `Banco_de_Pautas_ANPa_${new Date().toISOString().slice(0, 10)}.xlsx`,
    );
  }

  if (!authReady) {
    return (
      <section className="min-h-[70vh] flex items-center justify-center">
        <div className="bg-white rounded-xl border border-slate-200 px-8 py-10 text-center text-sm text-slate-500">
          Verificando credenciais do administrador...
        </div>
      </section>
    );
  }

  if (!user) {
    return (
      <section className="min-h-[75vh] flex items-center justify-center py-8">
        <div className="w-full max-w-md bg-white rounded-xl border border-slate-200 border-t-4 border-t-[#c69214] p-8 text-center shadow-sm">
          <div className="flex justify-center mb-4">
            <BrandMark className="w-14 h-14 border border-slate-200" />
          </div>
          <h1 className="font-display text-2xl font-bold text-[#003366] mb-1">
            Painel Editorial
          </h1>
          <p className="text-sm text-slate-500 mb-6">
            Acesso exclusivo · Comunicação ANPa
          </p>
          <p className="text-sm text-slate-600 leading-relaxed mb-6">
            Área restrita à administração editorial. Faça login com a conta autorizada (Google ou e-mail) para gerenciar as pautas recebidas.
          </p>
          <button
            type="button"
            onClick={() => void onSignIn()}
            disabled={authBusy}
            className="w-full inline-flex items-center justify-center gap-2.5 py-3 px-5 rounded-lg bg-[#007a87] hover:bg-[#005f69] text-white text-sm font-bold transition-colors cursor-pointer disabled:opacity-60"
          >
            <LogIn className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>Entrar no Painel</span>
          </button>
          <button
            type="button"
            onClick={onGoToPortal}
            className="mt-4 inline-block text-xs font-semibold text-slate-500 hover:text-[#003366] hover:underline cursor-pointer"
          >
            Ir para o Portal dos Líderes
          </button>
        </div>
      </section>
    );
  }

  if (!isAdmin) {
    return (
      <section className="min-h-[75vh] flex items-center justify-center py-8">
        <div className="w-full max-w-lg bg-white rounded-xl border border-slate-200 p-8 text-center shadow-sm">
          <div className="mx-auto w-12 h-12 rounded-lg bg-amber-50 text-amber-700 flex items-center justify-center mb-4">
            <ShieldAlert className="w-6 h-6" aria-hidden="true" />
          </div>
          <h1 className="font-display text-xl font-bold text-[#003366] mb-2">
            Acesso exclusivo do administrador
          </h1>
          <p className="text-sm text-slate-600 leading-relaxed mb-6">
            A conta <strong className="text-slate-800">{user.email}</strong> não tem permissão para acessar o Painel Editorial. Apenas a conta administrativa configurada pode visualizar e gerenciar todas as pautas.
          </p>
          <div className="flex flex-wrap items-center justify-center gap-3">
            <button
              type="button"
              onClick={() => void onSignIn()}
              disabled={authBusy}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-[#003366] hover:bg-[#00264d] text-white text-xs sm:text-sm font-semibold transition-colors cursor-pointer disabled:opacity-60"
            >
              <LogIn className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>Trocar conta</span>
            </button>
            <button
              type="button"
              onClick={onGoToPortal}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 text-xs sm:text-sm font-semibold transition-colors cursor-pointer"
            >
              <span>Voltar ao Portal dos Líderes</span>
            </button>
          </div>
        </div>
      </section>
    );
  }

  return (
    <section aria-label="Painel Editorial Kanban ANPa">
      {/* Cabeçalho e Ações do Painel */}
      <div className="bg-white rounded-xl p-5 sm:p-6 border border-slate-200 mb-5">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 pb-5 mb-5 border-b border-slate-200">
          <div>
            <h2 className="font-display text-xl font-bold text-[#003366]">
              Gestão de Pautas · Painel Editorial ANPa
            </h2>
            <p className="text-sm text-slate-600 mt-0.5">
              Arraste os cartões entre as colunas ou clique em Abrir / Editar para atualizar canal, fotos, dados do evento e retorno editorial.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={handleExportExcel}
              disabled={filtered.length === 0}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-[#003366] text-xs sm:text-sm font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50"
            >
              <FileSpreadsheet className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>Exportar Excel</span>
            </button>
            <button
              type="button"
              onClick={openNewModal}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#007a87] hover:bg-[#005f69] text-white text-xs sm:text-sm font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <PlusCircle className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>Nova Pauta</span>
            </button>
          </div>
        </div>

        {/* Barra de Filtros */}
        <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
          <div className="relative md:col-span-2">
            <Search
              className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
              aria-hidden="true"
            />
            <input
              type="search"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Buscar por título, igreja, endereço, entrevistado..."
              aria-label="Buscar pautas"
              className="w-full pl-9 pr-3 py-2 rounded-lg border border-slate-300 text-sm focus:outline-none focus:border-[#007a87]"
            />
          </div>

          <select
            value={depFilter}
            onChange={(e) => setDepFilter(e.target.value)}
            aria-label="Filtrar por departamento"
            className="px-3 py-2 rounded-lg border border-slate-300 text-sm bg-white focus:outline-none focus:border-[#007a87]"
          >
            <option value="">Todos os Departamentos</option>
            {DEPARTAMENTOS.map((dep) => (
              <option key={dep} value={dep}>
                {dep}
              </option>
            ))}
          </select>

          <select
            value={origemFilter}
            onChange={(e) => setOrigemFilter(e.target.value)}
            aria-label="Filtrar por origem"
            className="px-3 py-2 rounded-lg border border-slate-300 text-sm bg-white focus:outline-none focus:border-[#007a87]"
          >
            <option value="">Todas as Origens</option>
            <option value="Líder Local">Igreja Local (Líderes)</option>
            <option value="Comunicação ANPa">Comunicação ANPa</option>
          </select>
        </div>
      </div>

      {panelError && (
        <div
          role="alert"
          className="mb-4 p-3.5 rounded-lg bg-red-50 border border-red-200 text-sm text-red-900 flex items-center gap-2"
        >
          <AlertCircle className="w-4 h-4 text-red-600 shrink-0" aria-hidden="true" />
          <span>{panelError}</span>
        </div>
      )}

      {/* Quadro Kanban */}
      {loading ? (
        <div className="bg-white rounded-xl border border-slate-200 py-16 text-center text-sm text-slate-500">
          Carregando pautas do Firestore...
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4 items-start">
          {KANBAN_COLUMNS.map((col) => {
            const colItems = filtered.filter((p) => p.status === col.status);
            const isOver = dragOverCol === col.status;

            return (
              <div
                key={col.status}
                onDragOver={(e) => {
                  e.preventDefault();
                  if (dragOverCol !== col.status) setDragOverCol(col.status);
                }}
                onDragLeave={() => {
                  if (dragOverCol === col.status) setDragOverCol(null);
                }}
                onDrop={(e) => void handleDrop(e, col.status)}
                className={`rounded-xl p-3.5 min-h-[480px] border transition-colors ${
                  isOver
                    ? 'bg-[#e6f3f5] border-[#007a87]'
                    : 'bg-slate-200/70 border-slate-200'
                }`}
              >
                <div className="flex items-center justify-between gap-2 pb-3 mb-3 border-b border-slate-300/70">
                  <h3 className="font-display text-sm font-bold text-[#003366]">
                    {col.label}
                  </h3>
                  <span className="text-xs font-bold text-[#003366] bg-white px-2 py-0.5 rounded border border-slate-200 tabular-nums">
                    {colItems.length}
                  </span>
                </div>

                <div className="flex flex-col gap-3 min-h-[400px]">
                  {colItems.length === 0 ? (
                    <div className="flex-1 flex items-center justify-center text-center px-3 py-10 text-xs text-slate-500 border border-dashed border-slate-300 rounded-lg">
                      Nenhuma pauta nesta coluna
                    </div>
                  ) : (
                    colItems.map((pauta) => {
                      const fotosCount = pauta.fotosCount ?? 0;

                      return (
                        <article
                          key={pauta.id}
                          draggable
                          onDragStart={() => setDraggedId(pauta.id)}
                          onDragEnd={() => {
                            setDraggedId(null);
                            setDragOverCol(null);
                          }}
                          className="bg-white rounded-lg p-4 border border-slate-200 cursor-grab active:cursor-grabbing hover:border-[#007a87]/60 transition-colors"
                        >
                          <p className="text-[11px] font-semibold text-[#007a87] mb-1.5 leading-snug">
                            {pauta.departamento}
                            <span aria-hidden="true"> · </span>
                            <span
                              className={
                                pauta.origem === 'Líder Local'
                                  ? 'text-[#9e720a]'
                                  : 'text-slate-500'
                              }
                            >
                              {pauta.origem === 'Líder Local'
                                ? 'Igreja Local'
                                : 'Comunicação ANPa'}
                            </span>
                          </p>

                          <h4 className="font-display text-sm font-bold text-[#003366] leading-snug mb-1.5">
                            {pauta.titulo}
                          </h4>

                          <p className="text-xs text-slate-600 line-clamp-3 leading-relaxed mb-3">
                            {pauta.descricao}
                          </p>

                          <div className="border-t border-slate-100 pt-2.5 text-[11px] text-slate-600 space-y-1">
                            <p className="truncate">
                              <strong className="text-slate-800">Local:</strong>{' '}
                              {pauta.localDistrito}
                            </p>
                            <p className="truncate">
                              <strong className="text-slate-800">Contato:</strong>{' '}
                              {pauta.personagem}
                            </p>
                            <p className="tabular-nums">
                              <strong className="text-slate-800">Data:</strong>{' '}
                              {formatDateBR(pauta.dataPrevista)}
                              {pauta.horarioEvento ? ` · ${pauta.horarioEvento}` : ''}{' '}
                              <span aria-hidden="true">·</span>{' '}
                              <strong className="text-slate-800">Img:</strong>{' '}
                              {pauta.autorizacao}
                            </p>
                            <p className="truncate">
                              <strong className="text-slate-800">Canal:</strong>{' '}
                              {pauta.formato}
                              {fotosCount > 0 && (
                                <>
                                  {' '}
                                  <span aria-hidden="true">·</span>{' '}
                                  <strong className="text-[#007a87]">
                                    {fotosCount}{' '}
                                    {fotosCount === 1 ? 'foto' : 'fotos'}
                                  </strong>
                                </>
                              )}
                            </p>
                          </div>

                          <div className="mt-3 flex justify-end">
                            <button
                              type="button"
                              onClick={() => openEditModal(pauta)}
                              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded border border-slate-300 bg-slate-50 hover:bg-[#003366] hover:text-white hover:border-[#003366] text-xs font-semibold text-slate-700 transition-colors cursor-pointer"
                            >
                              <Pencil className="w-3 h-3" aria-hidden="true" />
                              <span>Abrir / Editar</span>
                            </button>
                          </div>
                        </article>
                      );
                    })
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Modal de Edição / Criação */}
      {modalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="modal-pauta-titulo"
          className="fixed inset-0 z-50 bg-slate-900/60 flex items-center justify-center p-4"
        >
          <div className="bg-white rounded-xl w-full max-w-3xl max-h-[92vh] flex flex-col overflow-hidden border border-slate-200 shadow-xl">
            <div className="bg-[#003366] text-white px-5 py-4 flex items-center justify-between gap-4">
              <h3 id="modal-pauta-titulo" className="font-display text-base font-bold">
                {modalForm.id
                  ? 'Detalhes, Fotos e Triagem da Pauta'
                  : 'Nova Pauta Interna — ANPa'}
              </h3>
              <button
                type="button"
                onClick={closeModal}
                aria-label="Fechar modal"
                className="p-1 rounded hover:bg-white/15 text-white transition-colors cursor-pointer"
              >
                <X className="w-5 h-5" aria-hidden="true" />
              </button>
            </div>

            <form
              onSubmit={handleModalSubmit}
              className="flex flex-col flex-1 overflow-hidden"
            >
              <div className="p-5 overflow-y-auto grid grid-cols-1 sm:grid-cols-2 gap-4">
                {modalError && (
                  <div
                    role="alert"
                    className="sm:col-span-2 p-3 rounded-lg bg-red-50 border border-red-200 text-xs font-medium text-red-800 flex items-start gap-2"
                  >
                    <AlertCircle
                      className="w-4 h-4 text-red-600 shrink-0 mt-0.5"
                      aria-hidden="true"
                    />
                    <span>{modalError}</span>
                  </div>
                )}

                <div className="sm:col-span-2">
                  <label className="block text-xs font-bold text-[#003366] mb-1">
                    Título da Pauta *
                  </label>
                  <input
                    type="text"
                    required
                    maxLength={PAUTA_CONSTRAINTS.titulo.maxLength}
                    value={modalForm.titulo}
                    onChange={(e) =>
                      setModalForm((prev) => ({ ...prev, titulo: e.target.value }))
                    }
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm focus:outline-none focus:border-[#007a87]"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-[#003366] mb-1">
                    Departamento / Ministério
                  </label>
                  <select
                    value={modalForm.departamento}
                    onChange={(e) =>
                      setModalForm((prev) => ({
                        ...prev,
                        departamento: e.target.value as Departamento,
                      }))
                    }
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm bg-white focus:outline-none focus:border-[#007a87]"
                  >
                    {DEPARTAMENTOS.map((dep) => (
                      <option key={dep} value={dep}>
                        {dep}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-bold text-[#003366] mb-1">
                    Igreja / Distrito / Município *
                  </label>
                  <input
                    type="text"
                    required
                    maxLength={PAUTA_CONSTRAINTS.localDistrito.maxLength}
                    value={modalForm.localDistrito}
                    onChange={(e) =>
                      setModalForm((prev) => ({
                        ...prev,
                        localDistrito: e.target.value,
                      }))
                    }
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm focus:outline-none focus:border-[#007a87]"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-[#003366] mb-1">
                    Status Editorial (Coluna)
                  </label>
                  <select
                    value={modalForm.status}
                    onChange={(e) =>
                      setModalForm((prev) => ({
                        ...prev,
                        status: e.target.value as PautaStatus,
                      }))
                    }
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm bg-white focus:outline-none focus:border-[#007a87]"
                  >
                    {KANBAN_COLUMNS.map((col) => (
                      <option key={col.status} value={col.status}>
                        {col.status}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-bold text-[#003366] mb-1">
                    Canal / Formato
                  </label>
                  <select
                    value={modalForm.formato}
                    onChange={(e) =>
                      setModalForm((prev) => ({
                        ...prev,
                        formato: e.target.value as PautaFormato,
                      }))
                    }
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm bg-white focus:outline-none focus:border-[#007a87]"
                  >
                    {FORMATOS.map((fmt) => (
                      <option key={fmt} value={fmt}>
                        {fmt}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-bold text-[#003366] mb-1">
                    Data Prevista *
                  </label>
                  <input
                    type="date"
                    required
                    value={modalForm.dataPrevista}
                    onChange={(e) =>
                      setModalForm((prev) => ({
                        ...prev,
                        dataPrevista: e.target.value,
                      }))
                    }
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm focus:outline-none focus:border-[#007a87]"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-[#003366] mb-1">
                    Horário do Evento
                  </label>
                  <input
                    type="text"
                    maxLength={PAUTA_CONSTRAINTS.horarioEvento.maxLength}
                    value={modalForm.horarioEvento}
                    onChange={(e) =>
                      setModalForm((prev) => ({
                        ...prev,
                        horarioEvento: e.target.value,
                      }))
                    }
                    placeholder="Ex.: 08h30 às 17h"
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm focus:outline-none focus:border-[#007a87]"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-[#003366] mb-1">
                    Autorização de Imagem
                  </label>
                  <select
                    value={modalForm.autorizacao}
                    onChange={(e) =>
                      setModalForm((prev) => ({
                        ...prev,
                        autorizacao: e.target.value as AutorizacaoImagem,
                      }))
                    }
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm bg-white focus:outline-none focus:border-[#007a87]"
                  >
                    {AUTORIZACOES.map((aut) => (
                      <option key={aut} value={aut}>
                        {aut}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-bold text-[#003366] mb-1">
                    Prioridade
                  </label>
                  <select
                    value={modalForm.prioridade}
                    onChange={(e) =>
                      setModalForm((prev) => ({
                        ...prev,
                        prioridade: e.target.value as PautaPrioridade,
                      }))
                    }
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm bg-white focus:outline-none focus:border-[#007a87]"
                  >
                    {PRIORIDADES.map((pr) => (
                      <option key={pr} value={pr}>
                        {pr}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-bold text-[#003366] mb-1">
                    Responsável ANPa
                  </label>
                  <input
                    type="text"
                    maxLength={PAUTA_CONSTRAINTS.responsavel.maxLength}
                    value={modalForm.responsavel}
                    onChange={(e) =>
                      setModalForm((prev) => ({
                        ...prev,
                        responsavel: e.target.value,
                      }))
                    }
                    placeholder="Nome do produtor / editor"
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm focus:outline-none focus:border-[#007a87]"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-[#003366] mb-1">
                    Público Estimado
                  </label>
                  <input
                    type="text"
                    maxLength={PAUTA_CONSTRAINTS.publicoEstimado.maxLength}
                    value={modalForm.publicoEstimado}
                    onChange={(e) =>
                      setModalForm((prev) => ({
                        ...prev,
                        publicoEstimado: e.target.value,
                      }))
                    }
                    placeholder="Ex.: 250 participantes"
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm focus:outline-none focus:border-[#007a87]"
                  />
                </div>

                <div className="sm:col-span-2">
                  <label className="block text-xs font-bold text-[#003366] mb-1">
                    Líder / Contato / Entrevistado *
                  </label>
                  <input
                    type="text"
                    required
                    maxLength={PAUTA_CONSTRAINTS.personagem.maxLength}
                    value={modalForm.personagem}
                    onChange={(e) =>
                      setModalForm((prev) => ({
                        ...prev,
                        personagem: e.target.value,
                      }))
                    }
                    placeholder="Ex.: Pr. Carlos Mendes / Dir. Lucas ((91) 98888-7777)"
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm focus:outline-none focus:border-[#007a87]"
                  />
                </div>

                <div className="sm:col-span-2">
                  <label className="block text-xs font-bold text-[#003366] mb-1">
                    Endereço Completo do Evento
                  </label>
                  <input
                    type="text"
                    maxLength={PAUTA_CONSTRAINTS.enderecoEvento.maxLength}
                    value={modalForm.enderecoEvento}
                    onChange={(e) =>
                      setModalForm((prev) => ({
                        ...prev,
                        enderecoEvento: e.target.value,
                      }))
                    }
                    placeholder="Rua, número, bairro e ponto de referência"
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm focus:outline-none focus:border-[#007a87]"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-[#003366] mb-1">
                    Convidados / Entrevistados Sugeridos
                  </label>
                  <input
                    type="text"
                    maxLength={PAUTA_CONSTRAINTS.convidadosEntrevistados.maxLength}
                    value={modalForm.convidadosEntrevistados}
                    onChange={(e) =>
                      setModalForm((prev) => ({
                        ...prev,
                        convidadosEntrevistados: e.target.value,
                      }))
                    }
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm focus:outline-none focus:border-[#007a87]"
                  />
                </div>

                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label className="block text-xs font-bold text-[#003366]">
                      Link de Apoio (Drive / Vídeo / Página)
                    </label>
                    {modalForm.linkMaterial.trim() &&
                      PAUTA_CONSTRAINTS.linkMaterial.pattern.test(
                        modalForm.linkMaterial.trim(),
                      ) && (
                        <a
                          href={modalForm.linkMaterial.trim()}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#007a87] hover:underline"
                        >
                          <span>Abrir link</span>
                          <ExternalLink className="w-3 h-3" aria-hidden="true" />
                        </a>
                      )}
                  </div>
                  <input
                    type="url"
                    maxLength={PAUTA_CONSTRAINTS.linkMaterial.maxLength}
                    value={modalForm.linkMaterial}
                    onChange={(e) =>
                      setModalForm((prev) => ({
                        ...prev,
                        linkMaterial: e.target.value,
                      }))
                    }
                    placeholder="https://..."
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm focus:outline-none focus:border-[#007a87]"
                  />
                </div>

                <div className="sm:col-span-2">
                  <label className="block text-xs font-bold text-[#003366] mb-1">
                    Briefing / Detalhes *
                  </label>
                  <textarea
                    rows={4}
                    required
                    maxLength={PAUTA_CONSTRAINTS.descricao.maxLength}
                    value={modalForm.descricao}
                    onChange={(e) =>
                      setModalForm((prev) => ({
                        ...prev,
                        descricao: e.target.value,
                      }))
                    }
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm focus:outline-none focus:border-[#007a87] resize-y"
                  />
                </div>

                <div className="sm:col-span-2">
                  <label className="block text-xs font-bold text-[#003366] mb-1">
                    Observações Adicionais do Evento
                  </label>
                  <textarea
                    rows={2}
                    maxLength={PAUTA_CONSTRAINTS.informacoesAdicionais.maxLength}
                    value={modalForm.informacoesAdicionais}
                    onChange={(e) =>
                      setModalForm((prev) => ({
                        ...prev,
                        informacoesAdicionais: e.target.value,
                      }))
                    }
                    placeholder="Programação, logística, serviços oferecidos ou dados complementares"
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm focus:outline-none focus:border-[#007a87] resize-y"
                  />
                </div>

                <div className="sm:col-span-2">
                  <label className="block text-xs font-bold text-[#003366] mb-1">
                    Retorno Editorial para o Líder Local
                  </label>
                  <input
                    type="text"
                    maxLength={PAUTA_CONSTRAINTS.notasEditoriais.maxLength}
                    value={modalForm.notasEditoriais}
                    onChange={(e) =>
                      setModalForm((prev) => ({
                        ...prev,
                        notasEditoriais: e.target.value,
                      }))
                    }
                    placeholder="Observações visíveis para o líder em Minhas Pautas"
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm focus:outline-none focus:border-[#007a87]"
                  />
                </div>

                {/* Galeria e Upload de Fotos da Pauta */}
                <div className="sm:col-span-2 pt-3 border-t border-slate-200 space-y-3">
                  {loadingModalPhotos ? (
                    <p className="text-xs text-slate-500">
                      Carregando fotos anexadas...
                    </p>
                  ) : (
                    <>
                      {modalPhotos.length > 0 && (
                        <div className="flex flex-wrap items-center justify-between gap-2 pb-1">
                          <span className="text-xs font-semibold text-slate-600">
                            Ações rápidas nas fotos recebidas:
                          </span>
                          <div className="flex flex-wrap items-center gap-2">
                            {modalPhotos.map((foto, idx) => (
                              <div
                                key={foto.localId}
                                className="inline-flex items-center gap-1 rounded border border-slate-300 bg-slate-50 px-2 py-1 text-[11px]"
                              >
                                <span className="font-semibold text-[#003366]">
                                  Foto {idx + 1}
                                </span>
                                <button
                                  type="button"
                                  onClick={() => setPreviewPhoto(foto)}
                                  title="Ampliar foto"
                                  className="p-0.5 text-slate-600 hover:text-[#003366] cursor-pointer"
                                >
                                  <Maximize2 className="w-3 h-3" aria-hidden="true" />
                                </button>
                                <a
                                  href={foto.dataUrl}
                                  download={foto.nomeArquivo}
                                  title="Baixar foto"
                                  className="p-0.5 text-[#007a87] hover:text-[#005f69]"
                                >
                                  <Download className="w-3 h-3" aria-hidden="true" />
                                </a>
                              </div>
                            ))}
                          </div>
                        </div>
                      )}

                      <PhotoUploadField
                        photos={modalPhotos}
                        onChange={setModalPhotos}
                        disabled={saving}
                        compact
                      />
                    </>
                  )}
                </div>
              </div>

              <div className="px-5 py-4 bg-slate-50 border-t border-slate-200 flex flex-wrap items-center justify-between gap-3">
                <div>
                  {modalForm.id &&
                    (confirmDelete ? (
                      <div className="inline-flex items-center gap-2">
                        <span className="text-xs font-semibold text-red-700">
                          Confirmar exclusão?
                        </span>
                        <button
                          type="button"
                          onClick={() => void handleDelete()}
                          disabled={saving}
                          className="px-3 py-1.5 rounded-lg bg-red-600 hover:bg-red-700 text-white text-xs font-semibold cursor-pointer disabled:opacity-60"
                        >
                          Excluir
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDelete(false)}
                          disabled={saving}
                          className="px-3 py-1.5 rounded-lg border border-slate-300 text-slate-700 text-xs font-semibold hover:bg-white cursor-pointer"
                        >
                          Voltar
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setConfirmDelete(true)}
                        disabled={saving}
                        className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-red-50 hover:bg-red-100 text-red-700 text-xs font-semibold transition-colors cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>Excluir</span>
                      </button>
                    ))}
                </div>

                <div className="flex items-center gap-2.5 ml-auto">
                  <button
                    type="button"
                    onClick={closeModal}
                    disabled={saving}
                    className="px-4 py-2 rounded-lg border border-slate-300 bg-white hover:bg-slate-100 text-slate-700 text-xs sm:text-sm font-semibold transition-colors cursor-pointer"
                  >
                    Cancelar
                  </button>
                  <button
                    type="submit"
                    disabled={saving}
                    className="px-4 py-2 rounded-lg bg-[#007a87] hover:bg-[#005f69] text-white text-xs sm:text-sm font-semibold transition-colors cursor-pointer disabled:opacity-60"
                  >
                    {saving ? 'Salvando...' : 'Salvar Alterações'}
                  </button>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Lightbox para ampliar e baixar foto */}
      {previewPhoto && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Visualização ampliada da foto"
          onClick={() => setPreviewPhoto(null)}
          className="fixed inset-0 z-[60] bg-slate-950/85 flex items-center justify-center p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-white rounded-xl max-w-3xl w-full overflow-hidden shadow-2xl border border-slate-200"
          >
            <div className="px-4 py-3 border-b border-slate-200 flex items-center justify-between gap-4">
              <p className="text-xs font-semibold text-[#003366] truncate">
                {previewPhoto.nomeArquivo}
              </p>
              <div className="flex items-center gap-2 shrink-0">
                <a
                  href={previewPhoto.dataUrl}
                  download={previewPhoto.nomeArquivo}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#007a87] hover:bg-[#005f69] text-white text-xs font-semibold transition-colors"
                >
                  <Download className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Baixar</span>
                </a>
                <button
                  type="button"
                  onClick={() => setPreviewPhoto(null)}
                  aria-label="Fechar visualização"
                  className="p-1.5 rounded hover:bg-slate-100 text-slate-600 cursor-pointer"
                >
                  <X className="w-4 h-4" aria-hidden="true" />
                </button>
              </div>
            </div>
            <div className="bg-slate-900 flex items-center justify-center max-h-[70vh]">
              <img
                src={previewPhoto.dataUrl}
                alt={previewPhoto.legenda || previewPhoto.nomeArquivo}
                referrerPolicy="no-referrer"
                className="max-h-[70vh] w-auto object-contain"
              />
            </div>
            {(previewPhoto.legenda || previewPhoto.credito) && (
              <div className="px-4 py-3 bg-slate-50 text-xs text-slate-700 space-y-1">
                {previewPhoto.legenda && <p>{previewPhoto.legenda}</p>}
                {previewPhoto.credito && (
                  <p className="text-slate-500">{previewPhoto.credito}</p>
                )}
              </div>
            )}
          </div>
        </div>
      )}
    </section>
  );
}
