import { PenSquare } from 'lucide-react';

interface HeroSectionProps {
  onJumpToForm: () => void;
}

export function HeroSection({ onJumpToForm }: HeroSectionProps) {
  return (
    <section
      id="inicio"
      className="bg-gradient-to-br from-[#003366] via-[#004c8c] to-[#007a87] text-white pt-12 pb-20 sm:pt-14 sm:pb-24 px-4 sm:px-6"
    >
      <div className="max-w-5xl mx-auto">
        <p className="text-xs sm:text-sm font-semibold text-[#fef08a] tracking-wide mb-3">
          Rede de Comunicação · Igrejas e Distritos · Associação Norte do Pará (IASD)
        </p>

        <h1 className="font-display text-3xl sm:text-4xl lg:text-[2.65rem] font-extrabold leading-[1.18] tracking-tight text-white max-w-3xl [text-wrap:balance] mb-4">
          Olá, Líder de Comunicação! Que alegria ter você nessa missão.
        </h1>

        <p className="text-base sm:text-lg text-slate-100 max-w-2xl leading-relaxed mb-8">
          Você é a ponte entre o que Deus está realizando na sua congregação e toda a Igreja no Norte do Pará. Compartilhe projetos sociais, ações missionárias, testemunhos e eventos da sua igreja para divulgarmos nos canais oficiais da ANPa.
        </p>

        <div className="flex flex-wrap items-center gap-4">
          <button
            type="button"
            onClick={onJumpToForm}
            className="inline-flex items-center gap-2.5 px-6 py-3.5 rounded-lg bg-[#c69214] hover:bg-[#b08010] active:translate-y-px text-white font-bold text-sm sm:text-base shadow-lg shadow-black/20 transition-all duration-150 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <PenSquare className="w-5 h-5 shrink-0" aria-hidden="true" />
            <span>Preencher Sugestão de Pauta</span>
          </button>
        </div>
      </div>
    </section>
  );
}
