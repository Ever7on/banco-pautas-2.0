import type { PautaRecord } from '../types/pauta';

export function formatWhatsApp(raw: string): string {
  const digits = raw.replace(/\D/g, '').slice(0, 11);
  if (digits.length <= 2) return digits;
  if (digits.length <= 6) return `(${digits.slice(0, 2)}) ${digits.slice(2)}`;
  if (digits.length <= 10) {
    return `(${digits.slice(0, 2)}) ${digits.slice(2, 6)}-${digits.slice(6)}`;
  }
  return `(${digits.slice(0, 2)}) ${digits.slice(2, 7)}-${digits.slice(7)}`;
}

export function formatDateBR(isoDate: string): string {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(isoDate)) return isoDate;
  const [year, month, day] = isoDate.split('-');
  return `${day}/${month}/${year}`;
}

export function formatMonthLabelBR(yearMonth: string): string {
  if (!/^\d{4}-\d{2}$/.test(yearMonth)) return yearMonth;
  const [year, month] = yearMonth.split('-');
  const months = [
    'Janeiro',
    'Fevereiro',
    'Março',
    'Abril',
    'Maio',
    'Junho',
    'Julho',
    'Agosto',
    'Setembro',
    'Outubro',
    'Novembro',
    'Dezembro',
  ];
  const idx = Number(month) - 1;
  return `${months[idx] ?? month}/${year}`;
}

export function extractBrazilPhoneDigits(raw: string | undefined): string | null {
  if (!raw) return null;
  const match = raw.match(/(?:\+?55\s*)?\(?\d{2}\)?\s*9?\d{4}[-\s]?\d{4}/);
  const candidate = match ? match[0] : raw;
  const digits = candidate.replace(/\D/g, '');
  if (digits.length === 10 || digits.length === 11) {
    return `55${digits}`;
  }
  if ((digits.length === 12 || digits.length === 13) && digits.startsWith('55')) {
    return digits;
  }
  return null;
}

export function buildWhatsAppUrl(rawPhone: string | undefined, message: string): string | null {
  const digits = extractBrazilPhoneDigits(rawPhone);
  if (!digits) return null;
  return `https://wa.me/${digits}?text=${encodeURIComponent(message)}`;
}

export function buildSharePublishedWhatsAppUrl(pauta: PautaRecord): string | null {
  const url = pauta.linkPublicacao?.trim();
  if (!url) return null;
  const text = `Confira a matéria da nossa igreja publicada pela Comunicação ANPa:\n\n*${pauta.titulo}*\n${url}`;
  return `https://wa.me/?text=${encodeURIComponent(text)}`;
}

export function buildPautaBriefingText(pauta: {
  titulo: string;
  departamento: string;
  localDistrito: string;
  dataPrevista: string;
  horarioEvento?: string;
  enderecoEvento?: string;
  publicoEstimado?: string;
  personagem: string;
  convidadosEntrevistados?: string;
  autorizacao: string;
  formato?: string;
  responsavel?: string;
  linkMaterial?: string;
  linkPublicacao?: string;
  descricao: string;
  informacoesAdicionais?: string;
  fotosCount?: number;
}): string {
  const lines: string[] = [
    `PAUTA ANPa — ${pauta.titulo}`,
    `Departamento: ${pauta.departamento}`,
    `Igreja / Distrito: ${pauta.localDistrito}`,
    `Data: ${formatDateBR(pauta.dataPrevista)}${pauta.horarioEvento ? ` (${pauta.horarioEvento})` : ''}`,
  ];

  if (pauta.enderecoEvento) lines.push(`Endereço: ${pauta.enderecoEvento}`);
  if (pauta.publicoEstimado) lines.push(`Público estimado: ${pauta.publicoEstimado}`);
  lines.push(`Contato / Líder: ${pauta.personagem}`);
  if (pauta.convidadosEntrevistados) {
    lines.push(`Entrevistados / Convidados: ${pauta.convidadosEntrevistados}`);
  }
  lines.push(`Autorização de imagem: ${pauta.autorizacao}`);
  if (pauta.formato) lines.push(`Canal previsto: ${pauta.formato}`);
  if (pauta.responsavel) lines.push(`Responsável ANPa: ${pauta.responsavel}`);
  if ((pauta.fotosCount ?? 0) > 0) lines.push(`Fotos anexadas: ${pauta.fotosCount}`);
  if (pauta.linkMaterial) lines.push(`Link de apoio: ${pauta.linkMaterial}`);
  if (pauta.linkPublicacao) lines.push(`Link publicado: ${pauta.linkPublicacao}`);

  lines.push('', 'BRIEFING:', pauta.descricao);

  if (pauta.informacoesAdicionais) {
    lines.push('', 'OBSERVAÇÕES DO EVENTO:', pauta.informacoesAdicionais);
  }

  return lines.join('\n');
}
