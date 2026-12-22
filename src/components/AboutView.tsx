import { ArrowUpRight, ExternalLink, Sparkles, Workflow, BookOpen, Target } from "lucide-react";

export default function AboutView() {
  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <section className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-[#064E46] via-[#0F766E] to-[#164E63] px-6 py-9 text-white sm:px-10 sm:py-12">
        <div className="pointer-events-none absolute -right-20 -top-24 h-72 w-72 rounded-full bg-[#FBBF24]/20 blur-3xl" />
        <div className="relative flex flex-col items-start gap-7 sm:flex-row sm:items-center">
          <div className="shrink-0 text-xs font-semibold uppercase tracking-[0.2em] text-[#E5C77D]">By Moubarack GH</div>
          <div className="max-w-2xl">
            <p className="text-xs font-semibold uppercase tracking-[0.22em] text-[#D6B56D]">À propos du projet</p>
            <h2 className="mt-3 text-3xl font-semibold tracking-tight sm:text-4xl">Créer mieux. Structurer plus vite. Développer son activité.</h2>
            <p className="mt-4 max-w-xl text-sm leading-7 text-white/75 sm:text-base">Chariows Studio accompagne les créateurs de produits numériques dans le passage de l’idée au produit prêt à être présenté et vendu.</p>
            <p className="mt-5 text-sm font-semibold text-[#E5C77D]">« Ensemble construisons notre futur. »</p>
          </div>
        </div>
      </section>

      <section className="grid gap-4 sm:grid-cols-3">
        <article className="rounded-2xl border border-[#BCE8DE] bg-[#F0FDFA] p-5">
          <Workflow className="h-5 w-5 text-[#0F766E]" />
          <h3 className="mt-3 font-semibold text-[#101828]">Un espace organisé</h3>
          <p className="mt-2 text-sm leading-6 text-[#667085]">Importez vos contenus, structurez vos idées et rassemblez vos éléments de production au même endroit.</p>
        </article>
        <article className="rounded-2xl border border-[#DDD6FE] bg-[#F5F3FF] p-5">
          <BookOpen className="h-5 w-5 text-[#0F766E]" />
          <h3 className="mt-3 font-semibold text-[#101828]">Des produits numériques</h3>
          <p className="mt-2 text-sm leading-6 text-[#667085]">Préparez ebooks, formations, coaching et contenus de communication sans multiplier les outils.</p>
        </article>
        <article className="rounded-2xl border border-[#FDE68A] bg-[#FFFBEB] p-5">
          <Target className="h-5 w-5 text-[#0F766E]" />
          <h3 className="mt-3 font-semibold text-[#101828]">Pensé pour le terrain</h3>
          <p className="mt-2 text-sm leading-6 text-[#667085]">Une expérience en français, adaptée aux créateurs et entrepreneurs d’Afrique francophone.</p>
        </article>
      </section>

      <section className="grid gap-5 rounded-3xl border border-[#E4E7EC] bg-white p-6 sm:grid-cols-[1.2fr_0.8fr] sm:p-8">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.18em] text-[#0F766E]">Le créateur</p>
          <h3 className="mt-2 text-2xl font-semibold text-[#101828]">Moubarack GH <span className="text-[#B58A38]">· Cœur Noir</span></h3>
          <p className="mt-3 text-sm leading-7 text-[#475467]">Entrepreneur et créateur numérique, Moubarack GH développe des projets et des outils destinés à rendre la création et l’entrepreneuriat plus accessibles. Chariows Studio est né d’un constat simple : produire du contenu avec les outils que l’on préfère est une chose ; le transformer ensuite en un produit bien organisé, cohérent et exploitable en est une autre.</p>
          <p className="mt-3 text-sm leading-7 text-[#475467]">L’objectif est de réduire les tâches répétitives, les copier-coller et la dispersion, afin de consacrer davantage de temps à la qualité du produit et à son développement.</p>
          <a href="https://moubarackgh.netlify.app" target="_blank" rel="noreferrer" className="mt-5 inline-flex min-h-11 items-center gap-2 rounded-xl bg-[#101828] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#243044]">Découvrir mon portfolio <ArrowUpRight className="h-4 w-4" /></a>
        </div>
        <div className="rounded-2xl bg-[#F8F6F0] p-5">
          <Sparkles className="h-6 w-6 text-[#B58A38]" />
          <p className="mt-4 text-lg font-semibold leading-8 text-[#292524]">« Ensemble construisons notre futur. »</p>
          <p className="mt-3 text-sm leading-6 text-[#78716C]">Merci de faire partie de cette aventure.</p>
          <p className="mt-5 text-xs font-semibold uppercase tracking-[0.16em] text-[#8B6B2D]">Moubarack GH</p>
        </div>
      </section>

      <section className="rounded-3xl border border-[#DDE9E7] bg-[#F0FDFA] p-6 sm:p-8">
        <h3 className="text-xl font-semibold text-[#101828]">L’assistant IA, à vos côtés</h3>
        <p className="mt-2 text-sm leading-6 text-[#475467]">Ouvrez l’assistant IA depuis le haut de l’écran pour demander de l’aide, explorer une idée ou vous orienter dans les outils. Vous gardez la main sur vos créations.</p>
      </section>

      <footer className="pb-4 text-center text-xs text-[#98A2B3]">Chariows Studio · By Moubarack GH · « Ensemble construisons notre futur. »</footer>
    </div>
  );
}
