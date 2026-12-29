import { Activity, Clock, Target, TrendingUp } from 'lucide-react';
import type {
  FifaDetailedFormatAnalysis,
  FifaHalfGoalSummary,
  FifaTeamGoalBreakdown,
} from '../types/radarMatch';

interface FifaDetailedAnalysisCardProps {
  analysis: FifaDetailedFormatAnalysis;
}

function TeamWindowBlock({
  team,
  label,
  avgScored,
  avgConceded,
  avgTotal,
  bttsCount,
  gamesCount,
  accent,
}: {
  team: string;
  label: string;
  avgScored: number;
  avgConceded: number;
  avgTotal: number;
  bttsCount: number;
  gamesCount: number;
  accent: 'blue' | 'cyan';
}) {
  const accentText =
    accent === 'blue'
      ? 'text-blue-700 dark:text-sky-300'
      : 'text-cyan-700 dark:text-cyan-300';

  return (
    <div className="rounded-xl border border-blue-100 dark:border-white/10 bg-[#F4F8FF] dark:bg-[#071124] p-3 space-y-2">
      <div className="flex items-center justify-between gap-2">
        <span className={`text-xs font-bold truncate ${accentText}`}>{team}</span>
        <span className="text-[10px] font-mono tabular-nums text-slate-500 dark:text-slate-400 shrink-0">
          {label} ({gamesCount}M)
        </span>
      </div>
      <div className="grid grid-cols-3 gap-1.5 text-center font-mono tabular-nums">
        <div className="rounded-lg bg-white dark:bg-[#0B172E] border border-blue-100/80 dark:border-white/10 py-1.5 px-1">
          <div className="text-[10px] text-slate-500 dark:text-slate-400">Marq.</div>
          <div className="text-xs sm:text-sm font-bold text-emerald-600 dark:text-emerald-400">
            {avgScored.toFixed(2)}
          </div>
        </div>
        <div className="rounded-lg bg-white dark:bg-[#0B172E] border border-blue-100/80 dark:border-white/10 py-1.5 px-1">
          <div className="text-[10px] text-slate-500 dark:text-slate-400">Enc.</div>
          <div className="text-xs sm:text-sm font-bold text-rose-600 dark:text-rose-400">
            {avgConceded.toFixed(2)}
          </div>
        </div>
        <div className="rounded-lg bg-white dark:bg-[#0B172E] border border-blue-100/80 dark:border-white/10 py-1.5 px-1">
          <div className="text-[10px] text-slate-500 dark:text-slate-400">Total</div>
          <div className="text-xs sm:text-sm font-bold text-slate-900 dark:text-white">
            {avgTotal.toFixed(2)}
          </div>
        </div>
      </div>
      <div className="text-[10px] font-mono tabular-nums text-slate-500 dark:text-slate-400 flex items-center justify-between">
        <span>BTTS</span>
        <span className="font-bold text-slate-700 dark:text-slate-200">
          {bttsCount}/{gamesCount}
        </span>
      </div>
    </div>
  );
}

function HalfBreakdownCard({
  title,
  home,
  away,
  expectedHalfTotal,
  halfKey,
}: {
  title: string;
  home: FifaTeamGoalBreakdown;
  away: FifaTeamGoalBreakdown;
  expectedHalfTotal: number | null;
  halfKey: 'firstHalf5' | 'secondHalf5';
}) {
  const renderTeamHalf = (
    teamName: string,
    summary: FifaHalfGoalSummary,
    tag: 'Équipe 1' | 'Équipe 2',
    accent: 'blue' | 'cyan'
  ) => {
    const tagClass =
      accent === 'blue'
        ? 'text-blue-700 dark:text-sky-300'
        : 'text-cyan-700 dark:text-cyan-300';

    return (
      <div className="rounded-xl border border-blue-100 dark:border-white/10 bg-[#F4F8FF] dark:bg-[#071124] p-3 space-y-2.5">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
              {tag}
            </p>
            <p className={`text-xs font-bold truncate ${tagClass}`}>{teamName}</p>
          </div>
          <div className="text-right font-mono tabular-nums shrink-0">
            <p className="text-sm font-extrabold text-emerald-600 dark:text-emerald-400 leading-none">
              {summary.avgScored.toFixed(2)}
            </p>
            <p className="text-[10px] text-slate-500 dark:text-slate-400 mt-0.5">
              buts/MT
            </p>
          </div>
        </div>

        <div className="flex items-center justify-between text-[11px] font-mono tabular-nums text-slate-600 dark:text-slate-300">
          <span>
            Marqués : <strong>{summary.totalScored}</strong> ({summary.gamesCount}M)
          </span>
          <span>
            Enc. : <strong>{summary.avgConceded.toFixed(2)}</strong>/MT
          </span>
        </div>

        {summary.matches.length > 0 ? (
          <div className="flex flex-wrap gap-1.5">
            {summary.matches.map((m, idx) => (
              <span
                key={`${m.shortDate}-${m.opponent}-${idx}`}
                title={`${m.shortDate} vs ${m.opponent} : ${m.score}`}
                className="inline-flex items-center gap-1 rounded-md border border-blue-200/80 dark:border-white/10 bg-white dark:bg-[#0B172E] px-2 py-0.5 text-[11px] font-mono tabular-nums"
              >
                <span className="font-bold text-emerald-600 dark:text-emerald-400">
                  {m.scored}
                </span>
                <span className="text-slate-400">-</span>
                <span className="text-slate-600 dark:text-slate-300">{m.conceded}</span>
              </span>
            ))}
          </div>
        ) : (
          <p className="text-[11px] text-slate-500 dark:text-slate-400">
            Score de mi-temps non exposé sur ce format.
          </p>
        )}
      </div>
    );
  };

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between gap-2">
        <h4 className="text-xs font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
          <Clock className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
          <span>{title}</span>
        </h4>
        {expectedHalfTotal !== null && (
          <span className="text-[11px] font-mono tabular-nums font-semibold text-emerald-700 dark:text-emerald-300">
            Moy. {expectedHalfTotal.toFixed(2)} buts
          </span>
        )}
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
        {renderTeamHalf(home.team, home[halfKey], 'Équipe 1', 'blue')}
        {renderTeamHalf(away.team, away[halfKey], 'Équipe 2', 'cyan')}
      </div>
    </div>
  );
}

export function FifaDetailedAnalysisCard({ analysis }: FifaDetailedAnalysisCardProps) {
  const formatTone =
    analysis.format === '4x4'
      ? 'bg-blue-500/15 text-blue-700 dark:text-sky-300 border-blue-500/30'
      : analysis.format === '3x3'
      ? 'bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-500/30'
      : 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/30';

  return (
    <div className="border border-blue-200/90 dark:border-blue-500/30 rounded-2xl p-4 sm:p-5 bg-white dark:bg-[#0B172E] space-y-4 shadow-xs">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <Activity className="w-4 h-4 text-blue-600 dark:text-sky-400 shrink-0" aria-hidden="true" />
          <h3 className="text-xs font-bold uppercase tracking-wider text-slate-900 dark:text-slate-100 truncate">
            Analyse détaillée · Format &amp; Buts
          </h3>
        </div>
        <span
          className={`inline-flex items-center px-2.5 py-0.5 rounded-md border text-[11px] font-bold whitespace-nowrap ${formatTone}`}
        >
          {analysis.formatLabel}
        </span>
      </div>

      {/* Format Goal Averages KPI Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 font-mono tabular-nums">
        <div className="rounded-xl border border-emerald-200/70 dark:border-emerald-500/25 bg-emerald-50/70 dark:bg-emerald-500/10 p-2.5 text-center">
          <div className="text-[10px] font-sans font-medium text-emerald-700 dark:text-emerald-300">
            Total attendu
          </div>
          <div className="text-base font-extrabold text-emerald-700 dark:text-emerald-300 mt-0.5">
            {analysis.expectedTotalGoals.toFixed(2)}
          </div>
        </div>
        <div className="rounded-xl border border-blue-100 dark:border-white/10 bg-[#F4F8FF] dark:bg-[#071124] p-2.5 text-center">
          <div className="text-[10px] font-sans font-medium text-slate-500 dark:text-slate-400">
            Moy. 10 matchs
          </div>
          <div className="text-base font-bold text-slate-900 dark:text-white mt-0.5">
            {analysis.avgTotal10Combined.toFixed(2)}
          </div>
        </div>
        <div className="rounded-xl border border-blue-100 dark:border-white/10 bg-[#F4F8FF] dark:bg-[#071124] p-2.5 text-center">
          <div className="text-[10px] font-sans font-medium text-slate-500 dark:text-slate-400">
            Moy. 5 matchs
          </div>
          <div className="text-base font-bold text-slate-900 dark:text-white mt-0.5">
            {analysis.avgTotal5Combined.toFixed(2)}
          </div>
        </div>
        <div className="rounded-xl border border-blue-100 dark:border-white/10 bg-[#F4F8FF] dark:bg-[#071124] p-2.5 text-center">
          <div className="text-[10px] font-sans font-medium text-slate-500 dark:text-slate-400">
            Projection
          </div>
          <div className="text-sm font-bold text-blue-700 dark:text-sky-300 mt-1">
            {analysis.expectedHomeGoals.toFixed(1)} - {analysis.expectedAwayGoals.toFixed(1)}
          </div>
        </div>
      </div>

      {/* 10 derniers matchs */}
      <div className="space-y-2">
        <h4 className="text-xs font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
          <TrendingUp className="w-3.5 h-3.5 text-blue-600 dark:text-sky-400" aria-hidden="true" />
          <span>Moyenne de buts — 10 derniers matchs</span>
        </h4>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          <TeamWindowBlock
            team={analysis.home.team}
            label="10 derniers"
            avgScored={analysis.home.last10.avgScored}
            avgConceded={analysis.home.last10.avgConceded}
            avgTotal={analysis.home.last10.avgTotal}
            bttsCount={analysis.home.last10.bttsCount}
            gamesCount={analysis.home.last10.gamesCount}
            accent="blue"
          />
          <TeamWindowBlock
            team={analysis.away.team}
            label="10 derniers"
            avgScored={analysis.away.last10.avgScored}
            avgConceded={analysis.away.last10.avgConceded}
            avgTotal={analysis.away.last10.avgTotal}
            bttsCount={analysis.away.last10.bttsCount}
            gamesCount={analysis.away.last10.gamesCount}
            accent="cyan"
          />
        </div>
      </div>

      {/* 5 derniers matchs */}
      <div className="space-y-2">
        <h4 className="text-xs font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
          <Target className="w-3.5 h-3.5 text-amber-500 dark:text-amber-400" aria-hidden="true" />
          <span>Moyenne de buts — 5 derniers matchs</span>
        </h4>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          <TeamWindowBlock
            team={analysis.home.team}
            label="5 derniers"
            avgScored={analysis.home.last5.avgScored}
            avgConceded={analysis.home.last5.avgConceded}
            avgTotal={analysis.home.last5.avgTotal}
            bttsCount={analysis.home.last5.bttsCount}
            gamesCount={analysis.home.last5.gamesCount}
            accent="blue"
          />
          <TeamWindowBlock
            team={analysis.away.team}
            label="5 derniers"
            avgScored={analysis.away.last5.avgScored}
            avgConceded={analysis.away.last5.avgConceded}
            avgTotal={analysis.away.last5.avgTotal}
            bttsCount={analysis.away.last5.bttsCount}
            gamesCount={analysis.away.last5.gamesCount}
            accent="cyan"
          />
        </div>
      </div>

      {/* 1ère & 2ème mi-temps (5 derniers matchs) OR single-period note */}
      {analysis.hasHalves ? (
        <div className="space-y-3.5 pt-1 border-t border-blue-100/80 dark:border-white/10">
          <HalfBreakdownCard
            title="1ère mi-temps — Buts marqués (5 derniers matchs)"
            home={analysis.home}
            away={analysis.away}
            expectedHalfTotal={analysis.expectedFirstHalfGoals}
            halfKey="firstHalf5"
          />
          <HalfBreakdownCard
            title="2ème mi-temps — Buts marqués (5 derniers matchs)"
            home={analysis.home}
            away={analysis.away}
            expectedHalfTotal={analysis.expectedSecondHalfGoals}
            halfKey="secondHalf5"
          />
        </div>
      ) : (
        <div className="rounded-xl border border-dashed border-amber-300/70 dark:border-amber-500/30 bg-amber-50/70 dark:bg-amber-500/10 px-3.5 py-2.5 text-xs text-amber-900 dark:text-amber-200">
          {analysis.formatLabel} : rencontre en période unique (aucune mi-temps enregistrée sur 1xBet/MelBet).
        </div>
      )}

      {/* Detailed Analysis Points */}
      {analysis.analysisPoints.length > 0 && (
        <div className="rounded-xl border border-blue-100 dark:border-blue-500/20 bg-[#F8FAFF] dark:bg-[#071124] p-3.5 space-y-1.5">
          <p className="text-[11px] font-bold uppercase tracking-wider text-blue-700 dark:text-sky-300">
            Synthèse détaillée {analysis.formatLabel}
          </p>
          <ul className="space-y-1 text-xs text-slate-700 dark:text-slate-300 leading-relaxed">
            {analysis.analysisPoints.map((pt, idx) => (
              <li key={idx} className="flex items-start gap-2">
                <span
                  aria-hidden="true"
                  className="mt-1.5 w-1.5 h-1.5 rounded-full bg-emerald-500 shrink-0"
                />
                <span>{pt}</span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
