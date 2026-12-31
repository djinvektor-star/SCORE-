import { useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  Loader2,
  RefreshCw,
  ShieldCheck,
  Spade,
  TrendingUp,
  Trophy,
  XCircle,
} from 'lucide-react';
import { parseJsonSafe } from '../lib/safeFetchJson';

interface PokerCard {
  rank: number;
  suit: number;
  rankLabel: string;
  suitSymbol: '♠' | '♥' | '♦' | '♣';
  suitName: 'Pique' | 'Cœur' | 'Carreau' | 'Trèfle';
  isRed: boolean;
  display: string;
}

interface PokerMarketOption {
  groupId: number;
  typeId: number;
  label: string;
  shortLabel: string;
  odds: number;
  impliedProbabilityPct: number;
  winnerSide?: 'p1' | 'draw' | 'p2';
  handName?: string;
}

interface PokerMarketGroup {
  groupId: number;
  key: 'result' | 'combination' | 'winner_combo' | 'other';
  title: string;
  description: string;
  overroundPct: number | null;
  options: PokerMarketOption[];
}

type PokerOutcome = 'won' | 'lost' | 'cancelled' | 'pending' | 'untracked';

interface PokerTrackingInfo {
  predictedWinnerSide: 'p1' | 'draw' | 'p2' | null;
  predictedWinnerLabel: string | null;
  predictedWinnerOdds: number | null;
  predictedWinnerPct: number | null;
  predictedCombo: string | null;
  predictedComboOdds: number | null;
  predictedPhase: string | null;
  lockedAt: string | null;
  outcome: PokerOutcome;
  comboOutcome: PokerOutcome;
}

interface PokerHistoryEntry {
  matchId: number;
  variant: 'texas_holdem' | 'indian_poker' | 'cyber_poker';
  variantLabel: string;
  player1Name: string;
  player2Name: string;
  firstSeenAt: string;
  updatedAt: string;
  finishedAt: string | null;
  phase: string;
  isFinished: boolean;
  predictedWinnerSide: 'p1' | 'draw' | 'p2' | null;
  predictedWinnerLabel: string | null;
  predictedWinnerOdds: number | null;
  predictedWinnerPct: number | null;
  predictedCombo: string | null;
  predictedComboOdds: number | null;
  predictedPhase: string | null;
  lockedAt: string | null;
  winnerSide: 'p1' | 'draw' | 'p2' | null;
  winnerLabel: string | null;
  winningCombination: string | null;
  player1Cards: PokerCard[];
  player2Cards: PokerCard[];
  boardCards: PokerCard[];
  player1Combination: string;
  player2Combination: string;
  outcome: PokerOutcome;
  comboOutcome: PokerOutcome;
}

interface PokerHistorySummary {
  total: number;
  finishedCount: number;
  tracked: number;
  won: number;
  lost: number;
  cancelled: number;
  pending: number;
  untrackedFinished: number;
  winRate: number | null;
  comboTracked: number;
  comboWon: number;
  comboLost: number;
  comboWinRate: number | null;
}

interface PokerHistoryPayload {
  updatedAt: string;
  summary: PokerHistorySummary;
  entries: PokerHistoryEntry[];
}

interface PokerDetailedAnalysis {
  matchId: number;
  variant: 'texas_holdem' | 'indian_poker' | 'cyber_poker';
  variantLabel: string;
  phase: string;
  isFinished: boolean;
  infoText: string;
  statusText: string;
  timerText: string;
  remainingCards: number | null;
  totalDeckCards: number | null;
  player1Name: string;
  player2Name: string;
  player1Cards: PokerCard[];
  player2Cards: PokerCard[];
  boardCards: PokerCard[];
  player1Combination: string;
  player2Combination: string;
  winnerSide: 'p1' | 'draw' | 'p2' | null;
  winnerLabel: string | null;
  winningCombination: string | null;
  tracking?: PokerTrackingInfo | null;
  probabilities: {
    p1Pct: number;
    drawPct: number;
    p2Pct: number;
    overroundPct: number;
    favoriteSide: 'p1' | 'p2' | 'balanced';
    favoriteLabel: string;
    favoriteOdds: number | null;
  } | null;
  bestValueOption: PokerMarketOption | null;
  mostLikelyComboOption: PokerMarketOption | null;
  totalOptionsCount: number;
  marketGroups: PokerMarketGroup[];
  riskLevel: 'modéré' | 'élevé' | 'très élevé';
  analysisSummary: string;
  analysisPoints: string[];
  fetchedAt: string;
}

interface PokerDetailedAnalysisCardProps {
  matchId: number;
  lang?: string;
}

interface PokerHistoryPanelProps {
  lang?: string;
  compact?: boolean;
}

function PlayingCardBadge({ card, small = false }: { card: PokerCard; small?: boolean }) {
  return (
    <div
      title={`${card.rankLabel} de ${card.suitName}`}
      className={`${
        small ? 'w-7 h-9 rounded-md py-0.5' : 'w-10 h-14 sm:w-11 sm:h-15 rounded-lg py-1'
      } border bg-white dark:bg-slate-50 shadow-sm flex flex-col items-center justify-between select-none ${
        card.isRed ? 'border-rose-300 text-rose-600' : 'border-slate-300 text-slate-900'
      }`}
    >
      <span className={`${small ? 'text-[9px]' : 'text-[11px]'} font-bold leading-none font-mono`}>
        {card.rankLabel}
      </span>
      <span className={`${small ? 'text-xs' : 'text-lg'} leading-none`}>{card.suitSymbol}</span>
      {!small && (
        <span className="text-[9px] font-mono leading-none opacity-70">{card.suitSymbol}</span>
      )}
    </div>
  );
}

function HiddenCardPlaceholder() {
  return (
    <div
      aria-label="Carte cachée"
      className="w-10 h-14 sm:w-11 sm:h-15 rounded-lg border border-blue-400/35 bg-gradient-to-br from-[#0F274F] to-[#08152C] flex items-center justify-center text-sky-400/60"
    >
      <Spade className="w-4 h-4" aria-hidden="true" />
    </div>
  );
}

function OutcomeBadge({ outcome }: { outcome: PokerOutcome }) {
  if (outcome === 'won') {
    return (
      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-emerald-500/15 border border-emerald-500/35 text-[10px] font-bold uppercase tracking-wider text-emerald-700 dark:text-emerald-300 whitespace-nowrap">
        <CheckCircle2 className="w-3 h-3 shrink-0" aria-hidden="true" />
        Gagné
      </span>
    );
  }
  if (outcome === 'lost') {
    return (
      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-rose-500/15 border border-rose-500/35 text-[10px] font-bold uppercase tracking-wider text-rose-700 dark:text-rose-300 whitespace-nowrap">
        <XCircle className="w-3 h-3 shrink-0" aria-hidden="true" />
        Perdu
      </span>
    );
  }
  if (outcome === 'pending') {
    return (
      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-blue-500/15 border border-blue-400/35 text-[10px] font-bold uppercase tracking-wider text-blue-700 dark:text-sky-300 whitespace-nowrap">
        <Clock className="w-3 h-3 shrink-0" aria-hidden="true" />
        En cours
      </span>
    );
  }
  if (outcome === 'cancelled') {
    return (
      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-slate-500/15 border border-slate-400/35 text-[10px] font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300 whitespace-nowrap">
        Annulé
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-amber-500/10 border border-amber-400/30 text-[10px] font-bold uppercase tracking-wider text-amber-700 dark:text-amber-300 whitespace-nowrap">
      Résultat seul
    </span>
  );
}

function formatTimeShort(iso: string | null | undefined): string {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit', second: '2-digit' });
}

export function PokerHistoryPanel({ lang = 'fr', compact = false }: PokerHistoryPanelProps) {
  const [payload, setPayload] = useState<PokerHistoryPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [autoRefresh, setAutoRefresh] = useState(true);
  const [filter, setFilter] = useState<'all' | 'won' | 'lost' | 'pending' | 'untracked'>('all');

  const fetchHistory = useCallback(
    async (silent = false) => {
      if (silent) setRefreshing(true);
      else setLoading(true);
      setError(null);
      try {
        const res = await fetch(`/api/poker/history?lng=${encodeURIComponent(lang)}`);
        const json = await parseJsonSafe<{
          ok?: boolean;
          history?: PokerHistoryPayload;
          error?: string;
        }>(res);
        if (!res.ok || !json?.history) {
          throw new Error(json?.error || 'Suivi des manches Poker terminées indisponible.');
        }
        setPayload(json.history);
      } catch (err) {
        if (!silent) {
          setError(err instanceof Error ? err.message : 'Erreur de lecture du suivi Poker.');
        }
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [lang]
  );

  useEffect(() => {
    void fetchHistory(false);
  }, [fetchHistory]);

  useEffect(() => {
    if (!autoRefresh) return;
    const id = window.setInterval(() => {
      void fetchHistory(true);
    }, 12000);
    return () => window.clearInterval(id);
  }, [autoRefresh, fetchHistory]);

  const summary = payload?.summary;
  const filteredEntries = (payload?.entries ?? []).filter((e) => {
    if (filter === 'all') return true;
    return e.outcome === filter;
  });

  const containerClass = compact
    ? 'space-y-4'
    : 'rounded-2xl border border-amber-400/40 dark:border-amber-500/25 bg-white dark:bg-[#0B172E] overflow-hidden shadow-xs';

  return (
    <section className={containerClass}>
      {!compact && (
        <div className="p-4 bg-gradient-to-r from-[#091833] via-[#0B1F42] to-[#0A162D] text-white flex flex-wrap items-center justify-between gap-3 border-b border-blue-500/20">
          <div className="space-y-0.5 min-w-0">
            <div className="flex items-center gap-2">
              <Trophy className="w-4 h-4 text-amber-400 shrink-0" aria-hidden="true" />
              <h3 className="font-display text-sm sm:text-base font-bold tracking-tight">
                Poker · Analyse Matchs Terminés (Gagnés / Perdus)
              </h3>
            </div>
            <p className="text-[11px] text-slate-300">
              Suivi automatique 1xBet : les pronostics sont verrouillés en direct puis évalués dès « Jeu terminé ».
            </p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setAutoRefresh((v) => !v)}
              className={`px-2.5 py-1.5 rounded-lg text-[11px] font-bold border transition-colors ${
                autoRefresh
                  ? 'border-emerald-400/40 bg-emerald-500/20 text-emerald-200'
                  : 'border-white/20 bg-white/5 text-slate-300'
              }`}
            >
              {autoRefresh ? 'Auto 12s' : 'Manuel'}
            </button>
            <button
              type="button"
              onClick={() => void fetchHistory(true)}
              disabled={refreshing}
              className="px-2.5 py-1.5 rounded-lg bg-amber-400 hover:bg-amber-300 text-slate-950 text-[11px] font-bold inline-flex items-center gap-1 disabled:opacity-60"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? 'animate-spin' : ''}`} aria-hidden="true" />
              Actualiser
            </button>
          </div>
        </div>
      )}

      <div className={compact ? 'space-y-4' : 'p-4 space-y-4'}>
        {compact && (
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="text-xs text-slate-600 dark:text-slate-300">
              Pronostics verrouillés avant fin de manche puis évalués automatiquement en{' '}
              <span className="font-bold text-emerald-600 dark:text-emerald-400">Gagné</span> ou{' '}
              <span className="font-bold text-rose-600 dark:text-rose-400">Perdu</span>.
            </div>
            <button
              type="button"
              onClick={() => void fetchHistory(true)}
              disabled={refreshing}
              className="px-2.5 py-1 rounded-lg bg-blue-600 text-white text-[11px] font-bold inline-flex items-center gap-1 hover:bg-blue-500 disabled:opacity-60"
            >
              <RefreshCw className={`w-3 h-3 ${refreshing ? 'animate-spin' : ''}`} aria-hidden="true" />
              Actualiser
            </button>
          </div>
        )}

        {/* KPI Summary Strip */}
        <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
          <div className="rounded-xl border border-emerald-200 dark:border-emerald-500/25 bg-emerald-50/70 dark:bg-emerald-500/10 p-3">
            <div className="text-[10px] font-bold uppercase tracking-wider text-emerald-700 dark:text-emerald-300">
              Gagnés
            </div>
            <div className="font-mono text-xl font-bold tabular-nums text-emerald-700 dark:text-emerald-300 mt-0.5">
              {summary?.won ?? 0}
            </div>
          </div>

          <div className="rounded-xl border border-rose-200 dark:border-rose-500/25 bg-rose-50/70 dark:bg-rose-500/10 p-3">
            <div className="text-[10px] font-bold uppercase tracking-wider text-rose-700 dark:text-rose-300">
              Perdus
            </div>
            <div className="font-mono text-xl font-bold tabular-nums text-rose-700 dark:text-rose-300 mt-0.5">
              {summary?.lost ?? 0}
            </div>
          </div>

          <div className="rounded-xl border border-blue-200 dark:border-blue-500/25 bg-[#F4F8FF] dark:bg-[#071124] p-3">
            <div className="text-[10px] font-bold uppercase tracking-wider text-blue-700 dark:text-sky-300">
              En cours
            </div>
            <div className="font-mono text-xl font-bold tabular-nums text-blue-700 dark:text-sky-300 mt-0.5">
              {summary?.pending ?? 0}
            </div>
          </div>

          <div className="rounded-xl border border-amber-300/70 dark:border-amber-500/30 bg-amber-50/70 dark:bg-[#171207] p-3">
            <div className="text-[10px] font-bold uppercase tracking-wider text-amber-800 dark:text-amber-300">
              Réussite 1X2
            </div>
            <div className="font-mono text-xl font-bold tabular-nums text-amber-800 dark:text-amber-300 mt-0.5">
              {summary?.winRate !== null && summary?.winRate !== undefined
                ? `${summary.winRate.toFixed(1)}%`
                : '—'}
            </div>
          </div>

          <div className="rounded-xl border border-blue-100 dark:border-blue-500/20 bg-[#F4F8FF] dark:bg-[#071124] p-3 col-span-2 sm:col-span-1">
            <div className="text-[10px] font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300">
              Combo
            </div>
            <div className="font-mono text-xl font-bold tabular-nums text-slate-900 dark:text-white mt-0.5">
              {summary?.comboWinRate !== null && summary?.comboWinRate !== undefined
                ? `${summary.comboWinRate.toFixed(1)}%`
                : '—'}
            </div>
            {summary && summary.comboTracked > 0 && (
              <div className="text-[10px] font-mono text-slate-500 dark:text-slate-400">
                {summary.comboWon}G / {summary.comboLost}P
              </div>
            )}
          </div>
        </div>

        {/* Filter Pills */}
        <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
          {(
            [
              { id: 'all', label: `Tout (${summary?.total ?? 0})` },
              { id: 'won', label: `Gagnés (${summary?.won ?? 0})` },
              { id: 'lost', label: `Perdus (${summary?.lost ?? 0})` },
              { id: 'pending', label: `En cours (${summary?.pending ?? 0})` },
              { id: 'untracked', label: `Sans prono (${summary?.untrackedFinished ?? 0})` },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setFilter(tab.id)}
              className={`px-2.5 py-1 rounded-lg text-[11px] font-bold whitespace-nowrap transition-colors ${
                filter === tab.id
                  ? 'bg-blue-600 text-white'
                  : 'bg-[#F4F8FF] dark:bg-[#071124] border border-blue-100 dark:border-white/10 text-slate-600 dark:text-slate-300 hover:border-blue-400/50'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {loading && !payload ? (
          <div className="py-6 flex items-center justify-center gap-2 text-xs text-slate-500 dark:text-slate-400">
            <Loader2 className="w-4 h-4 animate-spin text-amber-500" aria-hidden="true" />
            <span>Synchronisation des tables Poker 1xBet et calcul Gagnés / Perdus…</span>
          </div>
        ) : error && !payload ? (
          <div className="rounded-xl border border-amber-300/60 bg-amber-50/50 dark:bg-amber-500/10 p-3 flex items-center gap-2 text-xs text-amber-800 dark:text-amber-200">
            <AlertTriangle className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>{error}</span>
          </div>
        ) : filteredEntries.length === 0 ? (
          <div className="rounded-xl border border-blue-100 dark:border-white/10 bg-[#F4F8FF] dark:bg-[#071124] p-4 text-xs text-slate-600 dark:text-slate-300 text-center">
            Aucune manche dans cette catégorie pour l’instant. Les tables en direct sont verrouillées automatiquement et basculent en Gagné / Perdu dès la fin de la manche.
          </div>
        ) : (
          <div className="space-y-2.5 max-h-[420px] overflow-y-auto pr-0.5">
            {filteredEntries.map((entry) => (
              <article
                key={entry.matchId}
                className="rounded-xl border border-blue-100 dark:border-blue-500/20 bg-[#F4F8FF] dark:bg-[#071124] p-3 space-y-2"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2 min-w-0">
                    <span className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded bg-blue-600/10 text-blue-700 dark:text-sky-300">
                      {entry.variantLabel}
                    </span>
                    <span className="text-xs font-bold text-slate-900 dark:text-white truncate">
                      {entry.player1Name} vs {entry.player2Name}
                    </span>
                    <span className="font-mono text-[10px] text-slate-500 dark:text-slate-400">
                      {formatTimeShort(entry.finishedAt || entry.updatedAt)}
                    </span>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <OutcomeBadge outcome={entry.outcome} />
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-2 text-[11px]">
                  <div className="rounded-lg bg-white dark:bg-[#0B172E] border border-blue-100/80 dark:border-white/10 p-2.5 space-y-1">
                    <div className="text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                      Pronostic verrouillé (avant fin)
                    </div>
                    {entry.predictedWinnerLabel ? (
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-semibold text-slate-900 dark:text-slate-100 truncate">
                          {entry.predictedWinnerLabel}
                          {entry.predictedWinnerPct !== null
                            ? ` (${entry.predictedWinnerPct.toFixed(0)}%)`
                            : ''}
                        </span>
                        {entry.predictedWinnerOdds !== null && (
                          <span className="font-mono font-bold text-blue-600 dark:text-sky-400 shrink-0 tabular-nums">
                            @{entry.predictedWinnerOdds.toFixed(2)}
                          </span>
                        )}
                      </div>
                    ) : (
                      <div className="text-slate-500 dark:text-slate-400">
                        Main vue déjà terminée (aucun pronostic anticipé).
                      </div>
                    )}
                    {entry.predictedCombo && (
                      <div className="flex items-center justify-between gap-2 pt-1 border-t border-slate-100 dark:border-white/5">
                        <span className="text-slate-600 dark:text-slate-300 truncate">
                          Combo : <strong className="text-slate-900 dark:text-white">{entry.predictedCombo}</strong>
                          {entry.predictedComboOdds !== null
                            ? ` @${entry.predictedComboOdds.toFixed(2)}`
                            : ''}
                        </span>
                        <OutcomeBadge outcome={entry.comboOutcome} />
                      </div>
                    )}
                  </div>

                  <div className="rounded-lg bg-white dark:bg-[#0B172E] border border-blue-100/80 dark:border-white/10 p-2.5 space-y-1">
                    <div className="text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                      {entry.isFinished ? 'Résultat officiel 1xBet' : `En cours · ${entry.phase}`}
                    </div>
                    <div className="font-semibold text-slate-900 dark:text-white">
                      {entry.isFinished
                        ? entry.winnerLabel
                          ? `Gagnant : ${entry.winnerLabel}`
                          : 'Résultat final non communiqué'
                        : 'En attente de l’abattage (Showdown)'}
                    </div>
                    {entry.winningCombination && (
                      <div className="text-amber-700 dark:text-amber-300 font-semibold">
                        Main gagnante : {entry.winningCombination}
                      </div>
                    )}
                    {(entry.player1Cards.length > 0 ||
                      entry.player2Cards.length > 0 ||
                      entry.boardCards.length > 0) && (
                      <div className="flex items-center flex-wrap gap-1 pt-1">
                        {entry.player1Cards.map((c, i) => (
                          <PlayingCardBadge key={`p1-${entry.matchId}-${i}`} card={c} small />
                        ))}
                        {entry.boardCards.length > 0 && (
                          <>
                            <span className="text-[10px] font-mono text-slate-400 mx-0.5">|</span>
                            {entry.boardCards.map((c, i) => (
                              <PlayingCardBadge key={`b-${entry.matchId}-${i}`} card={c} small />
                            ))}
                          </>
                        )}
                        {entry.player2Cards.length > 0 && (
                          <>
                            <span className="text-[10px] font-mono text-slate-400 mx-0.5">|</span>
                            {entry.player2Cards.map((c, i) => (
                              <PlayingCardBadge key={`p2-${entry.matchId}-${i}`} card={c} small />
                            ))}
                          </>
                        )}
                      </div>
                    )}
                  </div>
                </div>
              </article>
            ))}
          </div>
        )}
      </div>
    </section>
  );
}

export function PokerDetailedAnalysisCard({
  matchId,
  lang = 'fr',
}: PokerDetailedAnalysisCardProps) {
  const [data, setData] = useState<PokerDetailedAnalysis | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [autoRefresh, setAutoRefresh] = useState(true);
  const [activeTab, setActiveTab] = useState<'live' | 'history'>('live');
  const [optionFilter, setOptionFilter] = useState<
    'all' | 'result' | 'combination' | 'winner_combo'
  >('all');

  const loadPokerDetails = useCallback(
    async (silent = false) => {
      if (!matchId) return;
      if (silent) setRefreshing(true);
      else setLoading(true);
      setError(null);
      try {
        const res = await fetch(
          `/api/poker/details?id=${encodeURIComponent(String(matchId))}&lng=${encodeURIComponent(lang)}`
        );
        const json = await parseJsonSafe<{
          ok?: boolean;
          poker?: PokerDetailedAnalysis;
          error?: string;
        }>(res);
        if (!res.ok || !json?.poker) {
          throw new Error(json?.error || 'Table Cyber Poker indisponible pour le moment.');
        }
        setData(json.poker);
      } catch (err) {
        if (!silent) {
          setError(err instanceof Error ? err.message : 'Erreur de lecture 1xBet Poker.');
        }
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [matchId, lang]
  );

  useEffect(() => {
    setData(null);
    setOptionFilter('all');
    setActiveTab('live');
    void loadPokerDetails(false);
  }, [matchId, loadPokerDetails]);

  useEffect(() => {
    if (!autoRefresh || data?.isFinished) return;
    const id = window.setInterval(() => {
      void loadPokerDetails(true);
    }, 8000);
    return () => window.clearInterval(id);
  }, [autoRefresh, data?.isFinished, loadPokerDetails]);

  if (loading && !data) {
    return (
      <section className="rounded-2xl border border-blue-200 dark:border-blue-500/25 bg-white dark:bg-[#0B172E] p-5 flex items-center justify-center gap-2.5 text-xs text-slate-600 dark:text-slate-300">
        <Loader2 className="w-4 h-4 animate-spin text-amber-500" aria-hidden="true" />
        <span>Chargement en temps réel de la table Poker 1xBet et de toutes les options…</span>
      </section>
    );
  }

  if (error && !data) {
    return (
      <section className="rounded-2xl border border-amber-300/60 dark:border-amber-500/30 bg-white dark:bg-[#0B172E] p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2 text-xs text-slate-700 dark:text-slate-200">
          <AlertTriangle className="w-4 h-4 text-amber-500 shrink-0" aria-hidden="true" />
          <span>{error}</span>
        </div>
        <button
          type="button"
          onClick={() => void loadPokerDetails(false)}
          className="px-3 py-1.5 rounded-lg bg-blue-600 text-white text-xs font-bold hover:bg-blue-500 inline-flex items-center gap-1.5"
        >
          <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
          Réessayer
        </button>
      </section>
    );
  }

  if (!data) return null;

  const visibleGroups =
    optionFilter === 'all'
      ? data.marketGroups
      : data.marketGroups.filter((g) => g.key === optionFilter);

  const riskBadgeClass =
    data.riskLevel === 'modéré'
      ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-400/40'
      : data.riskLevel === 'élevé'
        ? 'bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-400/40'
        : 'bg-rose-500/15 text-rose-700 dark:text-rose-300 border-rose-400/40';

  const expectedBoardCount = data.variant === 'texas_holdem' ? 5 : 0;
  const expectedHandCount = data.variant === 'texas_holdem' ? 2 : 3;
  const tracking = data.tracking ?? null;

  return (
    <section className="rounded-2xl border border-amber-400/45 dark:border-amber-500/30 bg-white dark:bg-[#0B172E] overflow-hidden shadow-xs">
      {/* Header */}
      <div className="p-4 sm:p-5 bg-gradient-to-r from-[#091833] via-[#0B1F42] to-[#0A162D] text-white space-y-3 border-b border-blue-500/20">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="space-y-1 min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <Spade className="w-4 h-4 text-amber-400 shrink-0" aria-hidden="true" />
              <h3 className="font-display text-sm sm:text-base font-bold tracking-tight">
                Poker 1xBet · {data.variantLabel}
              </h3>
              <span className="px-2 py-0.5 rounded-md bg-blue-500/25 border border-sky-400/30 text-[10px] font-bold uppercase tracking-wider text-sky-200">
                {data.phase}
              </span>
              {data.timerText && !data.isFinished && (
                <span className="font-mono text-[11px] font-bold tabular-nums text-amber-300">
                  {data.timerText}
                </span>
              )}
            </div>
            <p className="text-[11px] text-slate-300 leading-snug">
              {data.totalOptionsCount} option{data.totalOptionsCount > 1 ? 's' : ''} réelle
              {data.totalOptionsCount > 1 ? 's' : ''} disponible
              {data.totalOptionsCount > 1 ? 's' : ''} sur 1xBet
              {data.remainingCards !== null && data.totalDeckCards !== null
                ? ` · Paquet : ${data.remainingCards}/${data.totalDeckCards} cartes`
                : ''}
            </p>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {!data.isFinished && activeTab === 'live' && (
              <button
                type="button"
                onClick={() => setAutoRefresh((v) => !v)}
                className={`px-2.5 py-1.5 rounded-lg text-[11px] font-bold border transition-colors ${
                  autoRefresh
                    ? 'border-emerald-400/40 bg-emerald-500/20 text-emerald-200'
                    : 'border-white/20 bg-white/5 text-slate-300'
                }`}
              >
                {autoRefresh ? 'Auto 8s ON' : 'Auto OFF'}
              </button>
            )}
            <button
              type="button"
              onClick={() => void loadPokerDetails(true)}
              disabled={refreshing}
              className="px-2.5 py-1.5 rounded-lg bg-amber-400 hover:bg-amber-300 text-slate-950 text-[11px] font-bold inline-flex items-center gap-1 disabled:opacity-60"
            >
              <RefreshCw
                className={`w-3.5 h-3.5 ${refreshing ? 'animate-spin' : ''}`}
                aria-hidden="true"
              />
              Live
            </button>
          </div>
        </div>

        {/* Sub-navigation: Table en direct | Terminés · Gagnés / Perdus */}
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setActiveTab('live')}
            className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-colors ${
              activeTab === 'live'
                ? 'bg-amber-400 text-slate-950'
                : 'bg-white/10 text-slate-200 hover:bg-white/20'
            }`}
          >
            Table en direct
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('history')}
            className={`px-3 py-1.5 rounded-lg text-xs font-bold inline-flex items-center gap-1.5 transition-colors ${
              activeTab === 'history'
                ? 'bg-amber-400 text-slate-950'
                : 'bg-white/10 text-slate-200 hover:bg-white/20'
            }`}
          >
            <Trophy className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Terminés · Gagnés / Perdus</span>
          </button>
        </div>
      </div>

      {activeTab === 'history' ? (
        <div className="p-4 sm:p-5">
          <PokerHistoryPanel lang={lang} compact />
        </div>
      ) : (
        <div className="p-4 sm:p-5 space-y-5">
          {/* Locked Prediction / Final Verdict Banner */}
          {tracking && (tracking.predictedWinnerLabel || tracking.predictedCombo || data.isFinished) && (
            <div
              className={`rounded-xl border p-3.5 space-y-2 ${
                data.isFinished
                  ? tracking.outcome === 'won'
                    ? 'border-emerald-400/50 bg-emerald-50/70 dark:bg-emerald-500/10'
                    : tracking.outcome === 'lost'
                      ? 'border-rose-400/50 bg-rose-50/70 dark:bg-rose-500/10'
                      : 'border-amber-300/60 bg-amber-50/70 dark:bg-amber-500/10'
                  : 'border-blue-300/60 bg-[#F4F8FF] dark:bg-[#071124]'
              }`}
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-[11px] font-bold uppercase tracking-wider text-slate-800 dark:text-slate-100">
                  {data.isFinished
                    ? 'Résultat final · Analyse Gagné / Perdu'
                    : 'Pronostic verrouillé pour évaluation en fin de manche'}
                </span>
                <OutcomeBadge outcome={tracking.outcome} />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
                <div className="text-slate-700 dark:text-slate-200">
                  {tracking.predictedWinnerLabel ? (
                    <>
                      Prono 1X2 : <strong>{tracking.predictedWinnerLabel}</strong>
                      {tracking.predictedWinnerOdds !== null
                        ? ` (@${tracking.predictedWinnerOdds.toFixed(2)})`
                        : ''}
                    </>
                  ) : (
                    <span>Manche ouverte déjà terminée (résultat officiel seul).</span>
                  )}
                </div>
                <div className="text-slate-700 dark:text-slate-200 sm:text-right">
                  {data.isFinished ? (
                    <>
                      Réel : <strong>{data.winnerLabel || 'Inconnu'}</strong>
                      {data.winningCombination ? ` · ${data.winningCombination}` : ''}
                    </>
                  ) : (
                    <span className="text-slate-500 dark:text-slate-400">
                      Vérification automatique à « Jeu terminé »
                    </span>
                  )}
                </div>
              </div>

              {tracking.predictedCombo && (
                <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-black/10 dark:border-white/10 text-xs">
                  <span className="text-slate-700 dark:text-slate-200">
                    Prono combinaison : <strong>{tracking.predictedCombo}</strong>
                    {tracking.predictedComboOdds !== null
                      ? ` (@${tracking.predictedComboOdds.toFixed(2)})`
                      : ''}
                  </span>
                  <OutcomeBadge outcome={tracking.comboOutcome} />
                </div>
              )}
            </div>
          )}

          {/* Live Playing Cards Table */}
          <div className="rounded-2xl border border-emerald-500/30 bg-gradient-to-b from-[#072B24] via-[#06231D] to-[#051B17] p-4 space-y-4 text-white">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {/* Player 1 */}
              <div className="rounded-xl bg-black/20 border border-white/10 p-3 space-y-2">
                <div className="flex items-center justify-between gap-2 text-xs">
                  <span className="font-bold text-sky-300 truncate">{data.player1Name}</span>
                  {data.player1Combination && (
                    <span className="px-2 py-0.5 rounded bg-white/10 text-[10px] font-semibold text-amber-200 shrink-0">
                      {data.player1Combination}
                    </span>
                  )}
                </div>
                <div className="flex items-center gap-2 flex-wrap">
                  {data.player1Cards.map((c, idx) => (
                    <PlayingCardBadge key={`${c.display}-${idx}`} card={c} />
                  ))}
                  {Array.from({
                    length: Math.max(0, expectedHandCount - data.player1Cards.length),
                  }).map((_, idx) => (
                    <HiddenCardPlaceholder key={`p1-h-${idx}`} />
                  ))}
                </div>
              </div>

              {/* Player 2 */}
              <div className="rounded-xl bg-black/20 border border-white/10 p-3 space-y-2">
                <div className="flex items-center justify-between gap-2 text-xs">
                  <span className="font-bold text-amber-300 truncate">{data.player2Name}</span>
                  {data.player2Combination && (
                    <span className="px-2 py-0.5 rounded bg-white/10 text-[10px] font-semibold text-amber-200 shrink-0">
                      {data.player2Combination}
                    </span>
                  )}
                </div>
                <div className="flex items-center gap-2 flex-wrap">
                  {data.player2Cards.map((c, idx) => (
                    <PlayingCardBadge key={`${c.display}-${idx}`} card={c} />
                  ))}
                  {Array.from({
                    length: Math.max(0, expectedHandCount - data.player2Cards.length),
                  }).map((_, idx) => (
                    <HiddenCardPlaceholder key={`p2-h-${idx}`} />
                  ))}
                </div>
              </div>
            </div>

            {/* Community Board Cards for Texas Hold'em */}
            {expectedBoardCount > 0 && (
              <div className="rounded-xl bg-black/25 border border-emerald-400/20 p-3 space-y-2">
                <div className="flex items-center justify-between text-[11px] font-bold uppercase tracking-wider text-emerald-200">
                  <span>Board · Cartes communes</span>
                  <span className="font-mono text-white/80">
                    {data.boardCards.length}/{expectedBoardCount}
                  </span>
                </div>
                <div className="flex items-center justify-center sm:justify-start gap-2 flex-wrap">
                  {data.boardCards.map((c, idx) => (
                    <PlayingCardBadge key={`b-${c.display}-${idx}`} card={c} />
                  ))}
                  {Array.from({
                    length: Math.max(0, expectedBoardCount - data.boardCards.length),
                  }).map((_, idx) => (
                    <HiddenCardPlaceholder key={`b-h-${idx}`} />
                  ))}
                </div>
              </div>
            )}

            {data.winnerLabel && (
              <div className="rounded-lg bg-amber-400/20 border border-amber-400/40 px-3 py-2 text-xs font-bold text-amber-200 text-center">
                Manche terminée · Gagnant : {data.winnerLabel}
                {data.winningCombination ? ` (${data.winningCombination})` : ''}
              </div>
            )}
          </div>

          {/* Real-Time Win Probabilities */}
          {data.probabilities && (
            <div className="rounded-xl border border-blue-100 dark:border-blue-500/20 bg-[#F4F8FF] dark:bg-[#071124] p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <span className="font-bold text-slate-900 dark:text-slate-100 flex items-center gap-1.5">
                  <TrendingUp className="w-3.5 h-3.5 text-blue-600 dark:text-sky-400" aria-hidden="true" />
                  <span>Probabilités normalisées · Cotes 1xBet</span>
                </span>
                <span className="font-mono text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                  Marge 1xBet : {data.probabilities.overroundPct.toFixed(1)} %
                </span>
              </div>

              <div className="h-3 rounded-full overflow-hidden flex bg-slate-200 dark:bg-[#0F203D]">
                <div
                  className="bg-blue-600 dark:bg-sky-400 h-full transition-all duration-300"
                  style={{ width: `${data.probabilities.p1Pct}%` }}
                />
                {data.probabilities.drawPct > 0 && (
                  <div
                    className="bg-slate-400 h-full transition-all duration-300"
                    style={{ width: `${data.probabilities.drawPct}%` }}
                  />
                )}
                <div
                  className="bg-amber-500 h-full transition-all duration-300"
                  style={{ width: `${data.probabilities.p2Pct}%` }}
                />
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-mono tabular-nums">
                <span className="font-bold text-blue-700 dark:text-sky-400">
                  {data.player1Name} : {data.probabilities.p1Pct.toFixed(1)} %
                </span>
                {data.probabilities.drawPct > 0 && (
                  <span className="text-slate-600 dark:text-slate-300">
                    Égalité : {data.probabilities.drawPct.toFixed(1)} %
                  </span>
                )}
                <span className="font-bold text-amber-600 dark:text-amber-400">
                  {data.player2Name} : {data.probabilities.p2Pct.toFixed(1)} %
                </span>
              </div>
            </div>
          )}

          {/* Analysis Summary & Points */}
          <div className="rounded-xl border border-blue-100 dark:border-blue-500/20 bg-white dark:bg-[#071124] p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h4 className="text-xs font-bold uppercase tracking-wider text-slate-900 dark:text-slate-100 flex items-center gap-1.5">
                <ShieldCheck className="w-3.5 h-3.5 text-amber-500" aria-hidden="true" />
                <span>Analyse détaillée Poker</span>
              </h4>
              <span className={`px-2 py-0.5 rounded-md border text-[10px] font-bold uppercase ${riskBadgeClass}`}>
                Risque {data.riskLevel}
              </span>
            </div>

            <p className="text-xs leading-relaxed text-slate-800 dark:text-slate-100 font-medium">
              {data.analysisSummary}
            </p>

            {(data.bestValueOption || data.mostLikelyComboOption) && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {data.bestValueOption && (
                  <div className="rounded-lg border border-blue-200 dark:border-sky-500/25 bg-[#F4F8FF] dark:bg-[#0B172E] p-3">
                    <div className="text-[10px] font-bold uppercase tracking-wider text-blue-600 dark:text-sky-400">
                      Option principale détectée
                    </div>
                    <div className="mt-1 flex items-center justify-between gap-2 text-xs">
                      <span className="font-bold text-slate-900 dark:text-white truncate">
                        {data.bestValueOption.label}
                      </span>
                      <span className="font-mono font-bold text-emerald-600 dark:text-emerald-400 shrink-0 tabular-nums">
                        {data.bestValueOption.odds.toFixed(2)}
                      </span>
                    </div>
                    <div className="text-[10px] font-mono text-slate-500 dark:text-slate-400 mt-0.5">
                      Prob. implicite : {data.bestValueOption.impliedProbabilityPct.toFixed(1)} %
                    </div>
                  </div>
                )}

                {data.mostLikelyComboOption && (
                  <div className="rounded-lg border border-amber-300/60 dark:border-amber-500/25 bg-amber-50/60 dark:bg-[#171207] p-3">
                    <div className="text-[10px] font-bold uppercase tracking-wider text-amber-700 dark:text-amber-300">
                      Main gagnante favorite
                    </div>
                    <div className="mt-1 flex items-center justify-between gap-2 text-xs">
                      <span className="font-bold text-slate-900 dark:text-white truncate">
                        {data.mostLikelyComboOption.label}
                      </span>
                      <span className="font-mono font-bold text-amber-700 dark:text-amber-300 shrink-0 tabular-nums">
                        {data.mostLikelyComboOption.odds.toFixed(2)}
                      </span>
                    </div>
                    <div className="text-[10px] font-mono text-slate-500 dark:text-slate-400 mt-0.5">
                      Prob. implicite : {data.mostLikelyComboOption.impliedProbabilityPct.toFixed(1)} %
                    </div>
                  </div>
                )}
              </div>
            )}

            <ul className="space-y-1.5 text-[11px] leading-relaxed text-slate-600 dark:text-slate-300 list-disc pl-4">
              {data.analysisPoints.map((pt, i) => (
                <li key={i}>{pt}</li>
              ))}
            </ul>
          </div>

          {/* All Available 1xBet Market Options */}
          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h4 className="text-xs font-bold uppercase tracking-wider text-slate-900 dark:text-slate-100">
                Toutes les options disponibles 1xBet ({data.totalOptionsCount})
              </h4>
              <div className="flex items-center gap-1 overflow-x-auto">
                {(
                  [
                    { id: 'all', label: 'Toutes' },
                    { id: 'result', label: 'Résultat' },
                    { id: 'combination', label: 'Combinaisons' },
                    { id: 'winner_combo', label: 'Gagnant + Combo' },
                  ] as const
                ).map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setOptionFilter(tab.id)}
                    className={`px-2.5 py-1 rounded-lg text-[10px] font-bold whitespace-nowrap transition-colors ${
                      optionFilter === tab.id
                        ? 'bg-blue-600 text-white'
                        : 'bg-[#F4F8FF] dark:bg-[#071124] border border-blue-100 dark:border-white/10 text-slate-600 dark:text-slate-300 hover:border-blue-400/50'
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>
            </div>

            {visibleGroups.length === 0 ? (
              <div className="rounded-xl border border-blue-100 dark:border-white/10 bg-[#F4F8FF] dark:bg-[#071124] p-4 text-xs text-slate-500 dark:text-slate-400 text-center">
                Aucun marché ouvert actuellement dans cette catégorie pour cette manche.
              </div>
            ) : (
              <div className="space-y-3">
                {visibleGroups.map((group) => (
                  <div
                    key={group.groupId}
                    className="rounded-xl border border-blue-100 dark:border-blue-500/20 bg-[#F4F8FF] dark:bg-[#071124] p-3.5 space-y-2.5"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <h5 className="text-xs font-bold text-slate-900 dark:text-white">
                          {group.title}
                        </h5>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400">
                          {group.description}
                        </p>
                      </div>
                      {group.overroundPct !== null && (
                        <span className="font-mono text-[10px] text-slate-500 dark:text-slate-400 shrink-0 tabular-nums">
                          Marge : {group.overroundPct.toFixed(1)} %
                        </span>
                      )}
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                      {group.options.map((opt) => (
                        <div
                          key={`${group.groupId}-${opt.typeId}`}
                          className="rounded-lg border border-blue-100 dark:border-white/10 bg-white dark:bg-[#0B172E] px-3 py-2 flex items-center justify-between gap-2"
                        >
                          <div className="min-w-0">
                            <div className="text-xs font-semibold text-slate-900 dark:text-slate-100 truncate">
                              {opt.label}
                            </div>
                            <div className="text-[10px] font-mono text-slate-500 dark:text-slate-400 tabular-nums">
                              Prob. {opt.impliedProbabilityPct.toFixed(1)} %
                            </div>
                          </div>
                          <span className="px-2 py-0.5 rounded-md bg-emerald-500/15 font-mono text-xs font-bold tabular-nums text-emerald-700 dark:text-emerald-300 shrink-0">
                            {opt.odds.toFixed(2)}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </section>
  );
}
