import { useState } from 'react';
import {
  Brain,
  ChevronDown,
  ChevronUp,
  Cpu,
  Database,
  HelpCircle,
  Target,
  SlidersHorizontal,
} from 'lucide-react';

interface MethodologyStep {
  step: string;
  title: string;
  summary: string;
  detail: string;
  Icon: typeof Database;
}

const METHODOLOGY_STEPS: MethodologyStep[] = [
  {
    step: 'Étape 1',
    title: 'Ingestion de données',
    summary:
      'Nous collectons des données en direct à partir des API officielles du football, notamment les résultats des matchs, les classements, les statistiques des équipes et les calendriers des rencontres de plus de 12 ligues à travers le monde.',
    detail:
      'Les sources comprennent les résultats historiques (plus de 5 saisons), le classement de la saison en cours, les confrontations directes et les événements des matchs en temps réel.',
    Icon: Database,
  },
  {
    step: 'Étape 2',
    title: 'Ingénierie des fonctionnalités',
    summary:
      'Les données brutes sont transformées en caractéristiques significatives : évaluations de la force offensive/défensive, vecteurs de forme récents, répartition des performances à domicile/à l’extérieur et modèles de buts marqués.',
    detail:
      'Nous calculons les buts attendus (xG), les distributions de Poisson pour les scores et les indicateurs de momentum à partir des 5 à 10 derniers matchs.',
    Icon: SlidersHorizontal,
  },
  {
    step: 'Étape 3',
    title: 'Prédiction du modèle d’IA',
    summary:
      'Notre modèle de régression de Poisson, inspiré de Dixon-Coles, génère les probabilités d’issue des matchs. Une couche d’IA affine les prédictions grâce à un raisonnement contextuel.',
    detail:
      'Le modèle tient compte des déséquilibres attaque/défense, de la congestion du calendrier et des tendances de score spécifiques à chaque ligue pour produire des probabilités calibrées.',
    Icon: Cpu,
  },
  {
    step: 'Étape 4',
    title: 'Sortie et confiance',
    summary:
      'Chaque prédiction comprend un score prévisionnel, les probabilités de victoire/match nul/défaite, une analyse BTTS et over/under, ainsi qu’un pourcentage de confiance.',
    detail:
      'La confiance est déterminée par la qualité des données, la concordance des modèles et la précision de l’étalonnage historique pour des profils de correspondance similaires.',
    Icon: Target,
  },
];

interface FaqItem {
  id: string;
  question: string;
  answer: string;
}

const FAQ_ITEMS: FaqItem[] = [
  {
    id: 'gambling',
    question: 'S’agit-il d’une plateforme de jeux d’argent ou de paris ?',
    answer:
      'Non. Radar Match est une plateforme d’analyse sportive et de divertissement. Nous ne sommes affiliés à aucune société de paris, de jeux d’argent ou de jeux vidéo. Nos prédictions sont fournies à titre informatif et éducatif uniquement.',
  },
  {
    id: 'reliability',
    question: 'Ces prédictions sont-elles fiables ?',
    answer:
      'Notre onglet « Historique des performances », transparent, affiche des indicateurs de précision en temps réel. La précision des prédictions varie selon la ligue et le contexte du match, mais nous publions systématiquement nos résultats afin que les utilisateurs puissent évaluer nos performances de manière indépendante.',
  },
  {
    id: 'sources',
    question: 'Quelles sources de données utilisez-vous ?',
    answer:
      'Nous rassemblons les données provenant des fournisseurs officiels de données footballistiques, notamment les résultats des matchs, les classements, les statistiques des équipes et le calendrier des rencontres. Toutes les données sont mises à jour en temps réel pendant la saison.',
  },
  {
    id: 'confidence',
    question: 'Comment calcule-t-on le niveau de confiance ?',
    answer:
      'La confiance reflète la fiabilité du modèle, fondée sur la richesse des données, leur calibration historique et la concordance entre les prédictions statistiques et celles optimisées par l’IA. Une confiance élevée indique des signaux forts du modèle ; une confiance faible témoigne d’une plus grande incertitude.',
  },
  {
    id: 'export',
    question: 'Puis-je exporter mes données de prédiction ?',
    answer:
      'Vous pouvez partager ou télécharger directement l’analyse visuelle de chaque match depuis sa fiche pour la consulter hors ligne.',
  },
];

export function AiMethodologySection() {
  const [openFaqIds, setOpenFaqIds] = useState<string[]>(() => FAQ_ITEMS.map((item) => item.id));

  return (
    <section
      aria-label="Méthodologie de l'IA"
      className="border border-blue-100 dark:border-blue-500/20 rounded-2xl p-4 sm:p-5 bg-white dark:bg-[#0B172E] space-y-4 shadow-xs"
    >
      {/* Header */}
      <div className="space-y-1">
        <div className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-sky-600 dark:text-sky-400">
          <Brain className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
          <span>Méthodologie de l&apos;IA</span>
        </div>
        <h3 className="font-display text-sm sm:text-base font-bold text-slate-900 dark:text-white">
          Comment fonctionne notre IA
        </h3>
        <p className="text-xs leading-relaxed text-slate-600 dark:text-slate-400">
          La transparence est au cœur de notre plateforme. Voici précisément comment nous générons les prédictions : aucune boîte noire.
        </p>
      </div>

      {/* 4 Pipeline Steps */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
        {METHODOLOGY_STEPS.map(({ step, title, summary, detail, Icon }) => (
          <article
            key={step}
            className="rounded-xl border border-blue-100 dark:border-blue-500/20 bg-[#F4F8FF] dark:bg-[#071124] p-3.5 space-y-2"
          >
            <div className="flex items-center gap-2">
              <span className="w-7 h-7 rounded-lg bg-blue-600/10 dark:bg-sky-500/15 text-blue-700 dark:text-sky-400 flex items-center justify-center shrink-0">
                <Icon className="w-3.5 h-3.5" aria-hidden="true" />
              </span>
              <div className="min-w-0">
                <div className="text-[10px] font-bold uppercase tracking-wider text-amber-600 dark:text-amber-400">
                  {step}
                </div>
                <h4 className="text-xs font-bold text-slate-900 dark:text-white truncate">
                  {title}
                </h4>
              </div>
            </div>
            <p className="text-[11px] leading-relaxed text-slate-700 dark:text-slate-300">
              {summary}
            </p>
            <p className="text-[11px] leading-relaxed text-slate-500 dark:text-slate-400 border-t border-blue-100 dark:border-blue-500/15 pt-2">
              {detail}
            </p>
          </article>
        ))}
      </div>

      {/* FAQ Accordion */}
      <div className="space-y-2 pt-1">
        <div className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-900 dark:text-white">
          <HelpCircle className="w-3.5 h-3.5 text-amber-500 dark:text-amber-400 shrink-0" aria-hidden="true" />
          <span>Questions fréquentes</span>
        </div>

        <div className="divide-y divide-blue-100 dark:divide-blue-500/15 rounded-xl border border-blue-100 dark:border-blue-500/20 bg-[#F4F8FF] dark:bg-[#071124] overflow-hidden">
          {FAQ_ITEMS.map((item) => {
            const isOpen = openFaqIds.includes(item.id);
            return (
              <div key={item.id}>
                <button
                  type="button"
                  onClick={() =>
                    setOpenFaqIds((prev) =>
                      prev.includes(item.id)
                        ? prev.filter((id) => id !== item.id)
                        : [...prev, item.id]
                    )
                  }
                  aria-expanded={isOpen}
                  className="w-full flex items-center justify-between gap-2 px-3.5 py-2.5 text-left text-xs font-semibold text-slate-900 dark:text-slate-100 hover:bg-blue-50/70 dark:hover:bg-blue-500/10 transition-colors"
                >
                  <span>{item.question}</span>
                  {isOpen ? (
                    <ChevronUp className="w-4 h-4 text-sky-600 dark:text-sky-400 shrink-0" aria-hidden="true" />
                  ) : (
                    <ChevronDown className="w-4 h-4 text-slate-400 shrink-0" aria-hidden="true" />
                  )}
                </button>
                {isOpen && (
                  <p className="px-3.5 pb-3 text-[11px] leading-relaxed text-slate-600 dark:text-slate-300">
                    {item.answer}
                  </p>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}
