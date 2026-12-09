const ORIENTACOES = [
  {
    numero: '01.',
    titulo: 'Histórias que Inspiram',
    texto:
      'Priorize ações com impacto na comunidade, testemunhos de transformação e projetos evangelísticos locais.',
    destaque: false,
  },
  {
    numero: '02.',
    titulo: 'Envie com Antecedência',
    texto:
      'Sempre que possível, envie a pauta antes do evento acontecer para planejarmos a cobertura ou roteiro.',
    destaque: true,
  },
  {
    numero: '03.',
    titulo: 'Fotos e Vídeos Locais',
    texto:
      'Informe se a equipe de comunicação da sua igreja já possui registros em boa qualidade (horizontal para portal e vertical para Reels).',
    destaque: false,
  },
];

export function EditorialTips() {
  return (
    <section
      id="orientacoes"
      aria-label="Orientações rápidas para envio de pautas"
      className="grid grid-cols-1 md:grid-cols-3 gap-4 sm:gap-5 mb-8"
    >
      {ORIENTACOES.map((item) => (
        <article
          key={item.numero}
          className={`bg-white rounded-xl p-6 border ${
            item.destaque ? 'border-[#c69214]/45' : 'border-slate-200'
          }`}
        >
          <p
            className={`text-xs font-bold tracking-wider mb-2 ${
              item.destaque ? 'text-[#9e720a]' : 'text-[#007a87]'
            }`}
          >
            {item.numero} Orientação Editorial
          </p>
          <h2 className="font-display text-base font-bold text-[#003366] mb-1.5">
            {item.titulo}
          </h2>
          <p className="text-sm text-slate-600 leading-relaxed">{item.texto}</p>
        </article>
      ))}
    </section>
  );
}
