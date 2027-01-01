import { useMemo, useState } from 'react';
import { Check, Code2, Copy } from 'lucide-react';
import type { FactualRiskAssessment, MatchAiAnalysis } from '../types/radarMatch';

interface MatchJsonContext {
  sport?: string;
  competition?: string;
  homeTeam?: string;
  awayTeam?: string;
  date?: string | null;
  lieu?: string | null;
}

interface RiskAssessmentSectionProps {
  analysis: MatchAiAnalysis;
  hasLiveStats?: boolean;
  hasFlashscore?: boolean;
  matchContext?: MatchJsonContext;
}

function resolveFallbackAssessment(
  analysis: MatchAiAnalysis,
  hasLiveStats: boolean,
  hasFlashscore: boolean
): FactualRiskAssessment {
  const existing = analysis.riskAssessment;
  if (existing) {
    return existing;
  }

  const conf = Number(analysis.confidence ?? 60);
  const tier: FactualRiskAssessment['confidenceTier'] =
    conf >= 75 && hasLiveStats ? 'élevé' : conf < 55 || !hasLiveStats ? 'faible' : 'modéré';

  const provided: string[] = ['Cotes de marché en temps réel 1xBet'];
  if (hasLiveStats) provided.push('Statistiques de jeu en direct (ST)');
  if (hasFlashscore) provided.push('Forme récente et confrontations directes (H2H)');
  if (analysis.standingsFormAnalysis) provided.push('Classement officiel de la compétition');

  const missing: string[] = [];
  if (!hasLiveStats) {
    missing.push('Statistiques de jeu en direct absentes pour ce match.');
  }
  if (!hasFlashscore) {
    missing.push('Historique complet des confrontations directes (H2H) non remonté.');
  }
  missing.push(
    'Compositions officielles confirmées, liste détaillée des blessés et météo réelle du stade non fournies dans cette analyse.'
  );

  const sources: string[] = ['Flux temps réel 1xBet (cotes, horloge & score)'];
  if (hasFlashscore) sources.push('Flashscore Temps Réel (forme & H2H)');
  if (hasLiveStats) sources.push('Statistiques du match en direct (ST)');

  return {
    confidenceTier: tier,
    confidenceJustification:
      analysis.summary ||
      'Niveau calibré à partir des cotes et des données disponibles au moment de l’analyse.',
    numericEstimate: analysis.finalExactScore ? analysis.finalExactScore.replace(/\s*-\s*/g, '-') : null,
    providedData: provided,
    missingDataLimits: missing,
    favorableFactors:
      Array.isArray(analysis.keyFactors) && analysis.keyFactors.length > 0
        ? analysis.keyFactors.slice(0, 3)
        : ['Cohérence des cotes et du contexte observé.'],
    unfavorableFactors: [
      'Éléments non disponibles dans le flux (compositions confirmées, absences exactes ou météo).',
    ],
    plausibleAlternativeScenario:
      analysis.possibleScores?.[0]?.score
        ? `Un scénario alternatif autour de ${analysis.possibleScores[0].score} reste plausible si le rythme du match évolue différemment.`
        : 'Une évolution tactique ou un fait de jeu imprévu peut conduire à un résultat plus serré ou partagé.',
    sourcesUsed: sources,
    disclaimer:
      'Avertissement : cette analyse est fournie à titre informatif sur la base des seules données disponibles. Elle ne constitue ni une garantie de résultat ni un conseil financier.',
  };
}

function buildStructuredMatchJson(
  analysis: MatchAiAnalysis,
  assessment: FactualRiskAssessment,
  ctx?: MatchJsonContext
) {
  const sport = String(ctx?.sport || 'Football').trim() || 'Football';
  const competition = String(ctx?.competition || '').trim();
  const home = String(ctx?.homeTeam || 'Équipe 1').trim() || 'Équipe 1';
  const away = String(ctx?.awayTeam || 'Équipe 2').trim() || 'Équipe 2';
  const rencontre = `${home} contre ${away}`;
  const sportLow = sport.toLowerCase();
  const isTwoWay =
    (/tennis|volley|basket/i.test(sportLow) && !/football|soccer/i.test(sportLow)) ||
    analysis.drawProb === 0;

  const hRaw = Number(analysis.homeWinProb);
  const dRaw = isTwoWay ? 0 : Number(analysis.drawProb);
  const aRaw = Number(analysis.awayWinProb);
  const hasProbs =
    Number.isFinite(hRaw) &&
    Number.isFinite(aRaw) &&
    (hRaw > 0 || aRaw > 0 || (Number.isFinite(dRaw) && dRaw > 0));

  let issues: Array<{ libelle: string; probabilite_pourcent: number | null }>;
  if (hasProbs) {
    const hSafe = Math.max(0, hRaw);
    const dSafe = isTwoWay ? 0 : Math.max(0, Number.isFinite(dRaw) ? dRaw : 0);
    const aSafe = Math.max(0, aRaw);
    const total = hSafe + dSafe + aSafe;
    const hPct = Math.round((hSafe / total) * 100);
    const dPct = isTwoWay ? 0 : Math.round((dSafe / total) * 100);
    const aPct = Math.max(0, 100 - hPct - dPct);
    issues = isTwoWay
      ? [
          { libelle: `Victoire ${home}`, probabilite_pourcent: hPct },
          { libelle: `Victoire ${away}`, probabilite_pourcent: aPct },
        ]
      : [
          { libelle: `Victoire ${home}`, probabilite_pourcent: hPct },
          { libelle: 'Match nul', probabilite_pourcent: dPct },
          { libelle: `Victoire ${away}`, probabilite_pourcent: aPct },
        ];
  } else {
    issues = isTwoWay
      ? [
          { libelle: `Victoire ${home}`, probabilite_pourcent: null },
          { libelle: `Victoire ${away}`, probabilite_pourcent: null },
        ]
      : [
          { libelle: `Victoire ${home}`, probabilite_pourcent: null },
          { libelle: 'Match nul', probabilite_pourcent: null },
          { libelle: `Victoire ${away}`, probabilite_pourcent: null },
        ];
  }

  const formeEtStats =
    analysis.standingsFormAnalysis?.verdict ||
    (analysis.liveAnalysis?.liveStatsHighlights?.length
      ? analysis.liveAnalysis.liveStatsHighlights.join(' ; ')
      : assessment.providedData.join(' ; ')) ||
    'Données statistiques insuffisantes dans le flux transmis.';

  const confrontations =
    analysis.h2hSummary ||
    'Aucun historique détaillé de confrontations directes (H2H) fourni dans le contexte.';

  const effectif = analysis.absencesImpact
    ? `${analysis.absencesImpact.homeSummary} ${analysis.absencesImpact.awaySummary}`.trim()
    : 'Compositions officielles et absences confirmées non fournies dans le flux.';

  const tactique = [
    analysis.styleAndTempo
      ? `Rythme : ${analysis.styleAndTempo.tempoLabel}. ${analysis.styleAndTempo.homeStyle} vs ${analysis.styleAndTempo.awayStyle}.`
      : '',
    analysis.momentumTurningPoint || '',
  ]
    .filter(Boolean)
    .join(' ') || 'Contexte tactique détaillé non confirmé par les données disponibles.';

  const scoreEstime =
    assessment.numericEstimate !== null && assessment.numericEstimate !== ''
      ? assessment.numericEstimate
      : null;

  return {
    match: {
      sport,
      competition,
      rencontre,
      date: ctx?.date ?? null,
      lieu: ctx?.lieu ?? null,
    },
    resume: assessment.confidenceJustification || analysis.summary || '',
    analyse: {
      forme_et_statistiques: formeEtStats,
      confrontations_directes: confrontations,
      effectif_et_absences: effectif,
      tactique_et_contexte: tactique,
      limites_des_donnees: assessment.missingDataLimits,
    },
    prevision: {
      issues,
      score_ou_resultat_estime: scoreEstime,
      facteurs_favorables: assessment.favorableFactors,
      facteurs_defavorables: assessment.unfavorableFactors,
      scenario_alternatif: assessment.plausibleAlternativeScenario,
    },
    confiance: {
      niveau: assessment.confidenceTier,
      justification: assessment.confidenceJustification,
    },
    sources: assessment.sourcesUsed,
    avertissement: 'Cette analyse est une estimation incertaine, pas une garantie de résultat.',
  };
}

export function RiskAssessmentSection({
  analysis,
  hasLiveStats = false,
  hasFlashscore = false,
  matchContext,
}: RiskAssessmentSectionProps) {
  const [showJson, setShowJson] = useState(false);
  const [copiedJson, setCopiedJson] = useState(false);
  const assessment = resolveFallbackAssessment(analysis, hasLiveStats, hasFlashscore);
  const structuredJsonString = useMemo(
    () => JSON.stringify(buildStructuredMatchJson(analysis, assessment, matchContext), null, 2),
    [analysis, assessment, matchContext]
  );

  const handleCopyJson = () => {
    try {
      void navigator.clipboard?.writeText(structuredJsonString).then(() => {
        setCopiedJson(true);
        window.setTimeout(() => setCopiedJson(false), 1800);
      });
    } catch {
      // Ignore clipboard restriction
    }
  };

  const tierUpper =
    assessment.confidenceTier === 'élevé'
      ? 'ÉLEVÉ'
      : assessment.confidenceTier === 'faible'
        ? 'FAIBLE'
        : 'MODÉRÉ';

  const tierColorClass =
    assessment.confidenceTier === 'élevé'
      ? 'text-blue-700 dark:text-sky-400'
      : assessment.confidenceTier === 'faible'
        ? 'text-rose-600 dark:text-rose-400'
        : 'text-amber-600 dark:text-amber-400';

  return (
    <div className="space-y-3.5 pt-2 border-t border-blue-100 dark:border-blue-500/15">
      {/* Confidence Tier & Numeric Estimate Hero Card (Model Screenshots) */}
      <div className="rounded-2xl border border-blue-100 dark:border-blue-500/20 bg-white dark:bg-[#0B172E] p-4 sm:p-5">
        <div className="flex items-center justify-between gap-3">
          <h4 className="text-sm sm:text-[15px] font-bold text-slate-900 dark:text-white">
            Niveau de confiance
          </h4>
          <span className={`text-xs sm:text-sm font-extrabold uppercase tracking-wider ${tierColorClass}`}>
            {tierUpper}
          </span>
        </div>

        <p className="mt-2.5 text-xs sm:text-[13px] leading-relaxed text-slate-600 dark:text-slate-300">
          {assessment.confidenceJustification}
        </p>

        <div className="mt-4 pt-3 border-t border-blue-100 dark:border-white/10 flex items-center justify-between gap-3">
          <span className="text-xs sm:text-[13px] text-slate-500 dark:text-slate-400">
            Estimation chiffrée :
          </span>
          <span className="font-mono text-sm sm:text-base font-bold tabular-nums text-slate-950 dark:text-white">
            {assessment.numericEstimate !== null && assessment.numericEstimate !== ''
              ? assessment.numericEstimate
              : 'null (données insuffisantes)'}
          </span>
        </div>
      </div>

      {/* Analyse factuelle et nuancée : Données fournies vs Limites des données disponibles */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div className="rounded-xl border border-blue-100 dark:border-blue-500/15 bg-[#F4F8FF] dark:bg-[#071124] p-3.5 space-y-2">
          <div className="text-[11px] font-bold uppercase tracking-wider text-blue-700 dark:text-sky-400">
            Données fournies
          </div>
          <ul className="space-y-1.5 text-xs text-slate-700 dark:text-slate-200 list-disc pl-4 leading-relaxed">
            {assessment.providedData.map((item, idx) => (
              <li key={idx}>{item}</li>
            ))}
          </ul>
        </div>

        <div className="rounded-xl border border-amber-300/60 dark:border-amber-500/25 bg-amber-50/50 dark:bg-[#141008] p-3.5 space-y-2">
          <div className="text-[11px] font-bold uppercase tracking-wider text-amber-700 dark:text-amber-300">
            Limites des données disponibles
          </div>
          <ul className="space-y-1.5 text-xs text-slate-700 dark:text-slate-300 list-disc pl-4 leading-relaxed">
            {assessment.missingDataLimits.map((item, idx) => (
              <li key={idx}>{item}</li>
            ))}
          </ul>
        </div>
      </div>

      {/* Évaluation complète des risques : Facteurs favorables / défavorables */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div className="rounded-xl border border-blue-100 dark:border-blue-500/15 bg-white dark:bg-[#0B172E] p-3.5 space-y-2">
          <div className="text-[11px] font-bold uppercase tracking-wider text-blue-700 dark:text-sky-400">
            Facteurs favorables
          </div>
          <ul className="space-y-1.5 text-xs text-slate-700 dark:text-slate-200 list-disc pl-4 leading-relaxed">
            {assessment.favorableFactors.map((item, idx) => (
              <li key={idx}>{item}</li>
            ))}
          </ul>
        </div>

        <div className="rounded-xl border border-blue-100 dark:border-rose-500/20 bg-white dark:bg-[#140B0E] p-3.5 space-y-2">
          <div className="text-[11px] font-bold uppercase tracking-wider text-rose-700 dark:text-rose-400">
            Facteurs défavorables
          </div>
          <ul className="space-y-1.5 text-xs text-slate-700 dark:text-slate-300 list-disc pl-4 leading-relaxed">
            {assessment.unfavorableFactors.map((item, idx) => (
              <li key={idx}>{item}</li>
            ))}
          </ul>
        </div>
      </div>

      {/* Scénario alternatif plausible */}
      <div className="rounded-xl border border-blue-100 dark:border-white/10 bg-[#F4F8FF] dark:bg-[#071124] p-3.5 space-y-1.5">
        <div className="text-[11px] font-bold uppercase tracking-wider text-slate-700 dark:text-slate-200">
          Scénario alternatif plausible
        </div>
        <p className="text-xs leading-relaxed text-slate-700 dark:text-slate-300">
          {assessment.plausibleAlternativeScenario}
        </p>
      </div>

      {/* Sources réelles utilisées & Avertissement de responsabilité */}
      <div className="rounded-xl border border-blue-100 dark:border-white/10 bg-white dark:bg-[#071124] p-3.5 space-y-2.5">
        <div className="text-[11px] text-slate-600 dark:text-slate-300 leading-relaxed">
          <span className="font-bold text-slate-900 dark:text-slate-100">Sources utilisées : </span>
          {assessment.sourcesUsed.join(' · ')}
        </div>
        <div className="pt-2 border-t border-blue-100 dark:border-white/10 text-[11px] leading-relaxed text-slate-500 dark:text-slate-400">
          {assessment.disclaimer}
        </div>
        <div className="pt-2 border-t border-blue-100 dark:border-white/10 flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setShowJson((prev) => !prev)}
            className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border border-blue-200 dark:border-blue-500/25 bg-[#F4F8FF] dark:bg-[#0B172E] text-[11px] font-semibold text-blue-700 dark:text-sky-300 hover:bg-blue-50 dark:hover:bg-blue-500/10"
          >
            <Code2 className="w-3.5 h-3.5" aria-hidden="true" />
            <span>{showJson ? 'Masquer JSON' : 'Voir JSON structuré'}</span>
          </button>
          <button
            type="button"
            onClick={handleCopyJson}
            className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border border-blue-200 dark:border-blue-500/25 bg-[#F4F8FF] dark:bg-[#0B172E] text-[11px] font-semibold text-slate-700 dark:text-slate-200 hover:bg-blue-50 dark:hover:bg-blue-500/10"
          >
            {copiedJson ? (
              <>
                <Check className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
                <span>JSON copié</span>
              </>
            ) : (
              <>
                <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Copier JSON</span>
              </>
            )}
          </button>
        </div>
        {showJson && (
          <pre className="mt-2 p-3 rounded-xl bg-slate-950 text-sky-100 text-[11px] font-mono overflow-x-auto max-h-72 leading-relaxed border border-blue-500/20">
            {structuredJsonString}
          </pre>
        )}
      </div>
    </div>
  );
}
