import { useCallback, useEffect, useState } from 'react';
import {
  CheckCircle2,
  Crown,
  History,
  MinusCircle,
  RefreshCw,
  XCircle,
} from 'lucide-react';
import { TeamLogo } from './TeamLogo';
import { auth, isAdminEmail } from '../firebase';
import { syncDailyHistoryEntriesToFirestore } from '../lib/dailySharedFirestore';

interface HistorySummary {
  total: number;
  won: number;
  lost: number;
  cancelled: number;
  winRate: number | null;
}

interface DailyHistoryEntry {
  id: string;
  tier: 'vip' | 'free';
  dateKey: string;
  matchId: number;
  sportId: 1 | 3;
  sportLabel: 'Football' | 'Basketball';
  league: string;
  homeTeam: string;
  awayTeam: string;
  homeLogo: string | null;
  awayLogo: string | null;
  marketLabel: string;
  selection: string;
  odds: number;
  finalScore: string;
  homeScore: number;
  awayScore: number;
  outcome: 'won' | 'lost' | 'cancelled';
  settledAt: string;
  capturedAt: string;
}

interface DailyHistoryResponse {
  updatedAt: string;
  newlySettled?: number;
  summary: HistorySummary;
  vipSummary: HistorySummary;
  freeSummary: HistorySummary;
  entries: DailyHistoryEntry[];
}

type HistoryFilter = 'all' | 'vip' | 'free' | 'won' | 'lost';

function toLogoImages(url: string | null): string[] {
  if (!url) return [];
  const last = url.split('/').pop();
  return last ? [decodeURIComponent(last)] : [];
}

function formatDateLabel(dateKey: string): string {
  const parts = dateKey.split('-');
  if (parts.length !== 3) return dateKey;
  return `${parts[2]}/${parts[1]}/${parts[0]}`;
}

export function DailyMatchHistorySection() {
  const [data, setData] = useState<DailyHistoryResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [filter, setFilter] = useState<HistoryFilter>('all');

  const loadHistory = useCallback(async (manual = false) => {
    if (manual) setRefreshing(true);
    if (!manual) setError(null);
    try {
      const res = await fetch('/api/vip-elite/daily-history');
      const json = (await res.json()) as DailyHistoryResponse & { error?: string };
      if (!res.ok) {
        throw new Error(json.error || 'Impossible de charger l’historique.');
      }
      setData(json);
      const currentUser = auth?.currentUser;
      if (
        currentUser?.uid &&
        currentUser.emailVerified &&
        isAdminEmail(currentUser.email) &&
        Array.isArray(json.entries) &&
        json.entries.length > 0
      ) {
        void currentUser
          .getIdToken()
          .then((idToken) =>
            syncDailyHistoryEntriesToFirestore({
              entries: json.entries,
              adminUid: currentUser.uid,
              idToken,
            })
          )
          .catch(() => 0);
      }
    } catch (err) {
      if (!manual || !data) {
        setError(
          err instanceof Error
            ? err.message
            : 'Erreur réseau lors du chargement de l’historique.'
        );
      }
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [data]);

  useEffect(() => {
    void loadHistory(false);
    // Real-time automatic polling every 45s while tab is visible
    const timer = window.setInterval(() => {
      if (document.visibilityState !== 'visible') return;
      void loadHistory(true);
    }, 45_000);
    return () => window.clearInterval(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const allEntries = data?.entries ?? [];
  const filteredEntries = allEntries.filter((e) => {
    if (filter === 'vip') return e.tier === 'vip';
    if (filter === 'free') return e.tier === 'free';
    if (filter === 'won') return e.outcome === 'won';
    if (filter === 'lost') return e.outcome === 'lost';
    return true;
  });

  const activeSummary: HistorySummary =
    filter === 'vip'
      ? data?.vipSummary ?? { total: 0, won: 0, lost: 0, cancelled: 0, winRate: null }
      : filter === 'free'
        ? data?.freeSummary ?? { total: 0, won: 0, lost: 0, cancelled: 0, winRate: null }
        : data?.summary ?? { total: 0, won: 0, lost: 0, cancelled: 0, winRate: null };

  const filterButtons: Array<{ id: HistoryFilter; label: string }> = [
    { id: 'all', label: `Tous (${data?.summary.total ?? 0})` },
    { id: 'vip', label: `VIP Élite (${data?.vipSummary.total ?? 0})` },
    { id: 'free', label: `Gratuit (${data?.freeSummary.total ?? 0})` },
    { id: 'won', label: `Gagnés (${data?.summary.won ?? 0})` },
    { id: 'lost', label: `Perdus (${data?.summary.lost ?? 0})` },
  ];

  return (
    <section
      aria-labelledby="daily-match-history-heading"
      className="rounded-2xl border border-blue-200 dark:border-blue-500/25 bg-white dark:bg-[#0B172E] p-4 sm:p-6 shadow-xs space-y-4"
    >
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-start gap-2.5 min-w-0">
          <div className="w-9 h-9 rounded-xl bg-blue-500/10 border border-blue-400/30 flex items-center justify-center shrink-0">
            <History className="w-5 h-5 text-blue-600 dark:text-sky-400" aria-hidden="true" />
          </div>
          <div className="min-w-0">
            <h2
              id="daily-match-history-heading"
              className="font-display text-lg sm:text-xl font-bold tracking-tight text-slate-900 dark:text-white"
            >
              Historique automatique · Matchs terminés
            </h2>
            <p className="text-xs text-slate-600 dark:text-slate-400 mt-0.5">
              VIP Élite &amp; Gratuit · Chaque match terminé est classé Gagné ou Perdu automatiquement en temps réel.
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => void loadHistory(true)}
          disabled={refreshing}
          aria-label="Actualiser l’historique"
          className="p-2 rounded-xl border border-blue-200 dark:border-blue-500/25 bg-[#F4F8FF] dark:bg-[#071124] text-blue-600 dark:text-sky-400 hover:bg-blue-50 dark:hover:bg-blue-500/10 disabled:opacity-50 shrink-0 cursor-pointer"
        >
          <RefreshCw
            className={`w-4 h-4 ${refreshing ? 'animate-spin' : ''}`}
            aria-hidden="true"
          />
        </button>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
        <div className="rounded-xl border border-slate-200/80 dark:border-white/10 bg-[#F4F8FF] dark:bg-[#071124] px-3 py-2 text-center">
          <div className="text-[10px] font-medium text-slate-500 dark:text-slate-400">Terminés</div>
          <div className="font-mono tabular-nums text-base font-bold text-slate-900 dark:text-white">
            {activeSummary.total}
          </div>
        </div>
        <div className="rounded-xl border border-emerald-200/80 dark:border-emerald-500/25 bg-emerald-50/70 dark:bg-emerald-500/10 px-3 py-2 text-center">
          <div className="text-[10px] font-medium text-emerald-700 dark:text-emerald-300">Gagnés</div>
          <div className="font-mono tabular-nums text-base font-bold text-emerald-700 dark:text-emerald-300">
            {activeSummary.won}
          </div>
        </div>
        <div className="rounded-xl border border-rose-200/80 dark:border-rose-500/25 bg-rose-50/70 dark:bg-rose-500/10 px-3 py-2 text-center">
          <div className="text-[10px] font-medium text-rose-700 dark:text-rose-300">Perdus</div>
          <div className="font-mono tabular-nums text-base font-bold text-rose-700 dark:text-rose-300">
            {activeSummary.lost}
          </div>
        </div>
        <div className="rounded-xl border border-blue-200/80 dark:border-blue-500/25 bg-[#F4F8FF] dark:bg-[#071124] px-3 py-2 text-center">
          <div className="text-[10px] font-medium text-blue-700 dark:text-sky-300">Réussite</div>
          <div className="font-mono tabular-nums text-base font-bold text-blue-700 dark:text-sky-300">
            {activeSummary.winRate !== null ? `${activeSummary.winRate}%` : '—'}
          </div>
        </div>
      </div>

      {/* Filters */}
      <div className="flex flex-wrap items-center gap-1.5">
        {filterButtons.map((btn) => {
          const active = filter === btn.id;
          return (
            <button
              key={btn.id}
              type="button"
              onClick={() => setFilter(btn.id)}
              aria-pressed={active}
              className={`px-3 py-1.5 rounded-xl text-xs font-semibold border transition-colors cursor-pointer ${
                active
                  ? 'bg-blue-600 dark:bg-blue-500 text-white border-blue-600 dark:border-blue-500'
                  : 'bg-[#F4F8FF] dark:bg-[#071124] text-slate-700 dark:text-slate-300 border-blue-100 dark:border-white/10 hover:border-blue-400/50'
              }`}
            >
              {btn.label}
            </button>
          );
        })}
      </div>

      {error && (
        <div className="rounded-xl border border-rose-300 dark:border-rose-500/35 bg-rose-50 dark:bg-rose-500/10 px-4 py-3 text-xs text-rose-800 dark:text-rose-200">
          {error}
        </div>
      )}

      {loading && !data ? (
        <div className="space-y-2.5">
          {[0, 1].map((i) => (
            <div
              key={i}
              className="h-24 rounded-2xl border border-slate-200 dark:border-white/10 bg-[#F4F8FF] dark:bg-[#071124] animate-pulse"
            />
          ))}
        </div>
      ) : filteredEntries.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-blue-200 dark:border-white/15 bg-[#F4F8FF] dark:bg-[#071124] px-4 py-8 text-center space-y-1">
          <p className="text-xs sm:text-sm font-semibold text-slate-900 dark:text-white">
            En attente des prochains matchs terminés
          </p>
          <p className="text-xs text-slate-500 dark:text-slate-400 max-w-md mx-auto">
            Dès qu’un match VIP Élite ou Gratuit se termine, son score final et son statut Gagné / Perdu apparaissent automatiquement ici en temps réel.
          </p>
        </div>
      ) : (
        <div className="space-y-2.5">
          {filteredEntries.map((entry) => {
            const isVipEntry = entry.tier === 'vip';
            return (
              <article
                key={entry.id}
                className="rounded-2xl border border-slate-200/90 dark:border-white/10 bg-[#F4F8FF] dark:bg-[#071124] p-3.5 sm:p-4 space-y-2.5"
              >
                <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                  <div className="flex items-center gap-2 min-w-0">
                    {isVipEntry ? (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-amber-500/15 text-amber-800 dark:text-amber-300 border border-amber-400/35 text-[10px] font-bold shrink-0">
                        <Crown className="w-3 h-3" aria-hidden="true" />
                        VIP Élite
                      </span>
                    ) : (
                      <span className="inline-flex items-center px-2 py-0.5 rounded-md bg-blue-500/15 text-blue-700 dark:text-sky-300 border border-blue-400/30 text-[10px] font-bold shrink-0">
                        Gratuit
                      </span>
                    )}
                    <span className="text-slate-500 dark:text-slate-400 truncate">
                      {formatDateLabel(entry.dateKey)} · {entry.sportLabel} · {entry.league}
                    </span>
                  </div>

                  {entry.outcome === 'won' ? (
                    <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-md bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-500/30 text-[10px] font-bold shrink-0">
                      <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                      Gagné
                    </span>
                  ) : entry.outcome === 'lost' ? (
                    <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-md bg-rose-500/15 text-rose-700 dark:text-rose-300 border border-rose-500/30 text-[10px] font-bold shrink-0">
                      <XCircle className="w-3.5 h-3.5" aria-hidden="true" />
                      Perdu
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-md bg-slate-500/15 text-slate-700 dark:text-slate-300 border border-slate-500/30 text-[10px] font-bold shrink-0">
                      <MinusCircle className="w-3.5 h-3.5" aria-hidden="true" />
                      Remboursé
                    </span>
                  )}
                </div>

                <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-2 sm:gap-3">
                  <div className="flex items-center gap-2 min-w-0">
                    <TeamLogo
                      name={entry.homeTeam}
                      images={toLogoImages(entry.homeLogo)}
                      directUrl={entry.homeLogo}
                      size="sm"
                    />
                    <span className="text-xs sm:text-sm font-bold text-slate-900 dark:text-white truncate">
                      {entry.homeTeam}
                    </span>
                  </div>

                  <div className="flex flex-col items-center shrink-0 px-1">
                    <span className="font-mono tabular-nums text-sm sm:text-base font-extrabold text-slate-900 dark:text-white leading-none">
                      {entry.finalScore}
                    </span>
                    <span className="mt-0.5 text-[10px] font-mono text-slate-500 dark:text-slate-400">
                      Terminé
                    </span>
                  </div>

                  <div className="flex items-center justify-end gap-2 min-w-0 text-right">
                    <span className="text-xs sm:text-sm font-bold text-slate-900 dark:text-white truncate">
                      {entry.awayTeam}
                    </span>
                    <TeamLogo
                      name={entry.awayTeam}
                      images={toLogoImages(entry.awayLogo)}
                      directUrl={entry.awayLogo}
                      size="sm"
                    />
                  </div>
                </div>

                <div className="rounded-xl border border-slate-200/80 dark:border-white/10 bg-white dark:bg-[#0B172E] px-3 py-2 flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <div className="text-[10px] text-slate-500 dark:text-slate-400">
                      {entry.marketLabel}
                    </div>
                    <div className="text-xs sm:text-sm font-bold text-slate-900 dark:text-white truncate">
                      {entry.selection}
                    </div>
                  </div>
                  <span className="font-mono tabular-nums text-sm font-extrabold text-blue-700 dark:text-sky-300 shrink-0">
                    @{entry.odds.toFixed(2)}
                  </span>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </section>
  );
}
