import {
  CheckCircle2,
  Clock,
  Film,
  Newspaper,
} from 'lucide-react';
import type { PautaStatus } from '../types/pauta';

export function StatusIndicator({ status }: { status: PautaStatus }) {
  switch (status) {
    case 'Sugestão':
      return (
        <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-700 whitespace-nowrap">
          <Clock className="w-3.5 h-3.5 text-slate-500 shrink-0" aria-hidden="true" />
          <span>Sugestão recebida</span>
        </span>
      );
    case 'Em Produção':
      return (
        <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#007a87] whitespace-nowrap">
          <Film className="w-3.5 h-3.5 text-[#007a87] shrink-0" aria-hidden="true" />
          <span>Em produção</span>
        </span>
      );
    case 'Em Aprovação':
      return (
        <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-amber-800 whitespace-nowrap">
          <CheckCircle2 className="w-3.5 h-3.5 text-amber-600 shrink-0" aria-hidden="true" />
          <span>Em aprovação</span>
        </span>
      );
    case 'Publicado':
      return (
        <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-700 whitespace-nowrap">
          <Newspaper className="w-3.5 h-3.5 text-emerald-600 shrink-0" aria-hidden="true" />
          <span>Publicado</span>
        </span>
      );
  }
}
