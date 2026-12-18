import type { Timestamp } from 'firebase/firestore';

export const DEPARTAMENTOS = [
  'Evangelismo e Missão Global',
  'Ministério Jovem / Universitários',
  'Desbravadores e Aventureiros',
  'ADRA / Ação Solidária (ASA)',
  'Educação Adventista',
  'Ministério da Mulher / Família',
  'Ministério da Criança / Adolescente',
  'Escola Sabatina / Ministério Pessoal',
  'Saúde / Mordomia Cristã',
  'Institucional / Administração',
] as const;

export type Departamento = (typeof DEPARTAMENTOS)[number];

export const AUTORIZACOES = ['Pendente', 'Assinada', 'Não se aplica'] as const;
export type AutorizacaoImagem = (typeof AUTORIZACOES)[number];

export const STATUS_LIST = [
  'Sugestão',
  'Em Produção',
  'Em Aprovação',
  'Publicado',
] as const;
export type PautaStatus = (typeof STATUS_LIST)[number];

export const PRIORIDADES = ['Baixa', 'Média', 'Alta', 'Urgente'] as const;
export type PautaPrioridade = (typeof PRIORIDADES)[number];

export const FORMATOS = [
  'Portal Adventista (Notícias)',
  'Instagram / Reels ANPa',
  'TV Novo Tempo / Revista NT',
  'Rádio Novo Tempo',
  'Imprensa Externa / Release',
] as const;
export type PautaFormato = (typeof FORMATOS)[number];

export const ORIGENS = ['Líder Local', 'Comunicação ANPa'] as const;
export type PautaOrigem = (typeof ORIGENS)[number];

/**
 * Volumetria e validação sincronizadas com firebase-blueprint.json
 */
export const PAUTA_CONSTRAINTS = {
  titulo: { minLength: 5, maxLength: 160 },
  localDistrito: { minLength: 3, maxLength: 140 },
  dataPrevista: { length: 10, pattern: /^\d{4}-\d{2}-\d{2}$/ },
  liderNome: { minLength: 2, maxLength: 100 },
  liderContato: { minLength: 3, maxLength: 25 },
  personagem: { minLength: 3, maxLength: 140 },
  descricao: { minLength: 10, maxLength: 4000 },
  horarioEvento: { maxLength: 40 },
  enderecoEvento: { maxLength: 200 },
  publicoEstimado: { maxLength: 100 },
  convidadosEntrevistados: { maxLength: 240 },
  linkMaterial: { maxLength: 400, pattern: /^https?:\/\/.+$/ },
  informacoesAdicionais: { maxLength: 1500 },
  fotosCount: { min: 0, max: 5 },
  responsavel: { minLength: 2, maxLength: 100 },
  notasEditoriais: { maxLength: 1000 },
  linkPublicacao: { maxLength: 400, pattern: /^https?:\/\/.+$/ },
} as const;

export const FOTO_CONSTRAINTS = {
  maxPhotos: 5,
  nomeArquivo: { minLength: 1, maxLength: 140 },
  dataUrl: {
    minLength: 30,
    maxLength: 500000,
    pattern: /^data:image\/(jpeg|webp);base64,[A-Za-z0-9+/=]+$/,
  },
  legenda: { maxLength: 220 },
  credito: { maxLength: 120 },
} as const;

export interface PautaRecord {
  id: string;
  titulo: string;
  departamento: Departamento;
  localDistrito: string;
  dataPrevista: string;
  autorizacao: AutorizacaoImagem;
  liderNome: string;
  liderContato: string;
  personagem: string;
  descricao: string;
  horarioEvento?: string;
  enderecoEvento?: string;
  publicoEstimado?: string;
  convidadosEntrevistados?: string;
  linkMaterial?: string;
  informacoesAdicionais?: string;
  fotosCount?: number;
  status: PautaStatus;
  prioridade: PautaPrioridade;
  formato: PautaFormato;
  responsavel: string;
  origem: PautaOrigem;
  autorUid: string;
  autorEmail: string;
  notasEditoriais?: string;
  linkPublicacao?: string;
  criadoEm?: Timestamp | null;
  atualizadoEm?: Timestamp | null;
}

export interface PautaFormValues {
  titulo: string;
  departamento: Departamento;
  localDistrito: string;
  dataPrevista: string;
  autorizacao: AutorizacaoImagem;
  liderNome: string;
  liderContato: string;
  descricao: string;
  horarioEvento: string;
  enderecoEvento: string;
  publicoEstimado: string;
  convidadosEntrevistados: string;
  linkMaterial: string;
  informacoesAdicionais: string;
}

export interface PautaFotoRecord {
  id: string;
  pautaId: string;
  autorUid: string;
  nomeArquivo: string;
  dataUrl: string;
  legenda?: string;
  credito?: string;
  ordem: number;
  criadoEm?: Timestamp | null;
  atualizadoEm?: Timestamp | null;
}

export interface PhotoDraftItem {
  localId: string;
  existingDocId?: string;
  nomeArquivo: string;
  dataUrl: string;
  legenda: string;
  credito: string;
}
