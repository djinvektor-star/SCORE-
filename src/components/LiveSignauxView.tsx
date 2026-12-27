import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Activity,
  CheckCircle2,
  Clock,
  History,
  Lock,
  MinusCircle,
  Radio,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  Target,
  XCircle,
} from 'lucide-react';
import type {
  LiveRadarHistoryItem,
  LiveRadarSignalItem,
  LiveRadarSignalOutcome,
  LiveRadarSignalsApiResponse,
} from '../types/radarMatch';

interface LiveSignauxViewProps {
  apiHeaders: Record<string, string>;
  isVip: boolean;
  onUnlockVipScroll?: () => void;
}

function formatTime(iso?: string): string {
  if (!iso) return '—';
  try {
    return new Date(iso).toLocaleTimeString('fr-FR', {
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return '—';
  }
}

function formatSlotDateTime(iso?: string): string {
  if (!iso) return '—';
  try {
    return new Date(iso).toLocaleString('fr-FR', {
      day: '2-digit',
      month: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return '—';
  }
}

function formatCountdown(totalSec: number): string {
  const s = Math.max(0, Math.floor(totalSec));
  const mm = String(Math.floor(s / 60)).padStart(2, '0');
  const ss = String(s % 60).padStart(2, '0');
  return `${mm}m ${ss}s`;
}

function confidenceTone(pct: number): string {
  if (pct >= 72) return 'text-emerald-600 dark:text-emerald-400';
  if (pct >= 58) return 'text-amber-600 dark:text-amber-400';
  return 'text-sky-600 dark:text-sky-400';
}

export function LiveSignauxView({
  apiHeaders,
  isVip,
  onUnlockVipScroll,
}: LiveSignauxViewProps) {
  const [data, setData] = useState<LiveRadarSignalsApiResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [remainingSec, setRemainingSec] = useState<number>(0);
  const [historyFilter, setHistoryFilter] = useState<'all' | LiveRadarSignalOutcome>('all');
  const headersRef = useRef(apiHeaders);
  headersRef.current = apiHeaders;

  const loadSignals = useCallback(async (forceFresh: boolean) => {
    if (forceFresh) setRefreshing(true);
    else setLoading(true);
    setError(null);
    try {
      const res = await fetch(
        `/api/vip-elite/live-signals${forceFresh ? '?fresh=1' : ''}`,
        { headers: headersRef.current }
      );
      const json = (await res.json().catch(() => ({}))) as LiveRadarSignalsApiResponse & {
        error?: string;
      };
      if (!res.ok) {
        throw new Error(json?.error || `HTTP ${res.status}`);
      }
      setData(json);
      if (json.slotEndsAtIso) {
        const diff = Math.max(0, Math.ceil((Date.parse(json.slotEndsAtIso) - Date.now()) / 1000));
        setRemainingSec(diff);
      } else if (typeof json.nextSlotInSec === 'number') {
        setRemainingSec(json.nextSlotInSec);
      }
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Impossible de charger le signal de cette heure.'
      );
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    void loadSignals(false);
  }, [loadSignals]);

  // Live 1-second countdown until the next 1-hour slot rolls over
  useEffect(() => {
    if (!data?.slotEndsAtIso) return;
    const endMs = Date.parse(data.slotEndsAtIso);
    if (!Number.isFinite(endMs)) return;
    const tick = window.setInterval(() => {
      const left = Math.max(0, Math.ceil((endMs - Date.now()) / 1000));
      setRemainingSec(left);
      if (left <= 0) {
        window.clearInterval(tick);
        void loadSignals(true);
      }
    }, 1000);
    return () => window.clearInterval(tick);
  }, [data?.slotEndsAtIso, loadSignals]);

  const signals = data?.signals ?? [];
  const history = data?.history ?? [];
  const summary = data?.historySummary ?? {
    total: history.length,
    won: history.filter((h) => h.outcome === 'won').length,
    lost: history.filter((h) => h.outcome === 'lost').length,
    cancelled: history.filter((h) => h.outcome === 'cancelled').length,
    pending: history.filter((h) => !h.outcome || h.outcome === 'pending').length,
    winRate: (() => {
      const w = history.filter((h) => h.outcome === 'won').length;
      const l = history.filter((h) => h.outcome === 'lost').length;
      return w + l > 0 ? Math.round((w / (w + l)) * 100) : null;
    })(),
  };
  const filteredHistory =
    historyFilter === 'all'
      ? history
      : history.filter((h) => (h.outcome ?? 'pending') === historyFilter);

  return (
    <div className="space-y-4">
      {/* Header Banner */}
      <div className="rounded-2xl border border-rose-200 dark:border-rose-500/30 bg-rose-50/60 dark:bg-[#071124] p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="space-y-1 min-w-0">
          <div className="inline-flex items-center gap-2">
            <span className="inline-flex h-2.5 w-2.5 rounded-full bg-rose-500 animate-pulse shrink-0" />
            <h2 className="font-display text-sm sm:text-base font-bold text-slate-900 dark:text-white">
              Live Signaux · 1 Heure / 1 Match
            </h2>
          </div>
          <p className="text-[11px] text-slate-600 dark:text-slate-400">
            Toutes les options 1xBet vérifiées · 1 seul meilleur match et 1 seul marché statistique par heure.
          </p>
        </div>

        {data?.isFrozen ? (
          <span className="min-h-[34px] px-3 py-1.5 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-[11px] font-semibold text-emerald-700 dark:text-emerald-300 inline-flex items-center gap-1.5 whitespace-nowrap shrink-0">
            <Lock className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            <span>Signal figé (1h)</span>
          </span>
        ) : data?.isRestricted ? (
          <span className="min-h-[34px] px-3 py-1.5 rounded-xl bg-amber-500/10 border border-amber-500/30 text-[11px] font-semibold text-amber-700 dark:text-amber-300 inline-flex items-center gap-1.5 whitespace-nowrap shrink-0">
            <Clock className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            <span>Verrouillé · {formatTime(data.restrictedUntilIso ?? data.slotEndsAtIso)}</span>
          </span>
        ) : (
          <button
            type="button"
            onClick={() => void loadSignals(true)}
            disabled={loading || refreshing}
            className="min-h-[36px] px-3 py-1.5 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-xs font-semibold inline-flex items-center gap-1.5 transition-colors disabled:opacity-60 shrink-0"
          >
            <RefreshCw
              className={`w-3.5 h-3.5 ${refreshing ? 'animate-spin' : ''}`}
              aria-hidden="true"
            />
            <span>{refreshing ? 'Scan…' : 'Actualiser'}</span>
          </button>
        )}
      </div>

      {/* Hourly Slot Strip */}
      {data && (
        <div className="grid grid-cols-3 gap-2">
          <div className="rounded-xl border border-blue-100 dark:border-blue-500/20 bg-[#F4F8FF] dark:bg-[#071124] px-3 py-2.5">
            <div className="text-[10px] font-medium text-slate-500 dark:text-slate-400">
              Créneau (1h)
            </div>
            <div className="font-mono text-sm font-bold tabular-nums text-slate-900 dark:text-white leading-6">
              {formatTime(data.slotStartIso)}
            </div>
          </div>
          <div className="rounded-xl border border-blue-100 dark:border-blue-500/20 bg-[#F4F8FF] dark:bg-[#071124] px-3 py-2.5">
            <div className="text-[10px] font-medium text-slate-500 dark:text-slate-400">
              Options 1xBet
            </div>
            <div className="font-mono text-base font-bold tabular-nums text-amber-600 dark:text-amber-400">
              {data.totalOptionsVerified}
            </div>
          </div>
          <div className="rounded-xl border border-blue-100 dark:border-blue-500/20 bg-[#F4F8FF] dark:bg-[#071124] px-3 py-2.5">
            <div className="text-[10px] font-medium text-slate-500 dark:text-slate-400 inline-flex items-center gap-1">
              <Clock className="w-3 h-3 text-sky-500" aria-hidden="true" />
              <span>Prochain</span>
            </div>
            <div className="font-mono text-sm font-bold tabular-nums text-sky-600 dark:text-sky-400 leading-6">
              {formatCountdown(remainingSec)}
            </div>
          </div>
        </div>
      )}

      {/* Error */}
      {error && (
        <div className="rounded-xl border border-red-200 dark:border-red-500/30 bg-red-50 dark:bg-red-500/10 p-3.5 text-xs text-red-700 dark:text-red-300">
          {error}
        </div>
      )}

      {/* Loading */}
      {loading && (
        <div className="rounded-2xl border border-blue-100 dark:border-blue-500/20 bg-[#F4F8FF] dark:bg-[#071124] p-8 flex flex-col items-center justify-center gap-2.5 text-xs text-slate-600 dark:text-slate-300 text-center">
          <Radio className="w-5 h-5 text-rose-500 animate-pulse" aria-hidden="true" />
          <span>Analyse Radar en direct et vérification des options 1xBet…</span>
        </div>
      )}

      {/* Empty / Restricted State */}
      {!loading && !error && signals.length === 0 && (
        <div className="rounded-2xl border border-dashed border-amber-300/70 dark:border-amber-500/30 bg-[#F4F8FF] dark:bg-[#071124] p-6 text-center space-y-2">
          {data?.isRestricted ? (
            <>
              <p className="text-sm font-bold text-slate-900 dark:text-white inline-flex items-center justify-center gap-1.5">
                <Lock className="w-4 h-4 text-amber-500 shrink-0" aria-hidden="true" />
                <span>
                  En attente du créneau de {formatTime(data.restrictedUntilIso ?? data.slotEndsAtIso)}
                </span>
              </p>
              <p className="font-mono text-lg font-bold tabular-nums text-sky-600 dark:text-sky-400">
                {formatCountdown(remainingSec)}
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Créneau actuel restreint : aucun nouveau signal avant l’heure exacte ({formatTime(data.restrictedUntilIso ?? data.slotEndsAtIso)}).
              </p>
            </>
          ) : (
            <>
              <p className="text-sm font-semibold text-slate-900 dark:text-white">
                Aucun signal live actif pour le moment
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Revenez au prochain créneau horaire dès que des matchs en direct ont des marchés ouverts sur 1xBet.
              </p>
            </>
          )}
        </div>
      )}

      {/* Signal Cards */}
      {!loading && signals.length > 0 && (
        <div className="space-y-3">
          {signals.map((sig: LiveRadarSignalItem) => {
            const locked = sig.isLocked || !isVip;

            return (
              <article
                key={sig.matchId}
                className="rounded-2xl border border-blue-100 dark:border-blue-500/25 bg-[#F8FAFF] dark:bg-[#071124] p-4 space-y-3"
              >
                {/* Top Row: League + Live Minute */}
                <div className="flex items-center justify-between gap-2 text-[11px]">
                  <span className="text-slate-500 dark:text-slate-400 truncate">
                    {sig.league}
                  </span>
                  <span className="inline-flex items-center gap-1.5 font-mono font-bold tabular-nums text-rose-600 dark:text-rose-400 bg-rose-500/10 border border-rose-500/25 px-2 py-0.5 rounded-full shrink-0">
                    <span className="w-1.5 h-1.5 rounded-full bg-rose-500 animate-pulse" />
                    <span>{sig.minute > 0 ? `${sig.minute}’` : 'LIVE'}</span>
                  </span>
                </div>

                {/* Teams + Score */}
                <div className="flex items-center justify-between gap-3">
                  <div className="flex items-center gap-2 min-w-0 flex-1">
                    {sig.homeLogo ? (
                      <img
                        src={sig.homeLogo}
                        alt=""
                        className="w-6 h-6 object-contain shrink-0"
                        loading="lazy"
                      />
                    ) : (
                      <div className="w-6 h-6 rounded-full bg-blue-500/15 shrink-0" />
                    )}
                    <span className="text-xs sm:text-sm font-bold text-slate-900 dark:text-white truncate">
                      {sig.homeTeam}
                    </span>
                  </div>

                  <div className="px-2.5 py-1 rounded-lg bg-slate-900 dark:bg-[#0B172E] border border-blue-500/25 font-mono text-sm font-bold tabular-nums text-white shrink-0">
                    {sig.homeScore} - {sig.awayScore}
                  </div>

                  <div className="flex items-center justify-end gap-2 min-w-0 flex-1">
                    <span className="text-xs sm:text-sm font-bold text-slate-900 dark:text-white truncate text-right">
                      {sig.awayTeam}
                    </span>
                    {sig.awayLogo ? (
                      <img
                        src={sig.awayLogo}
                        alt=""
                        className="w-6 h-6 object-contain shrink-0"
                        loading="lazy"
                      />
                    ) : (
                      <div className="w-6 h-6 rounded-full bg-sky-500/15 shrink-0" />
                    )}
                  </div>
                </div>

                {/* THE 1 Single Best Market Pick */}
                {!locked && sig.bestPick.selection ? (
                  <div className="rounded-xl bg-white dark:bg-[#0B172E] border border-amber-300/60 dark:border-amber-500/30 p-3.5 space-y-2.5">
                    <div className="flex items-start justify-between gap-3">
                      <div className="space-y-1 min-w-0">
                        <div className="inline-flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-sky-600 dark:text-sky-400">
                          {sig.bestPick.isStatMarket ? (
                            <Activity className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                          ) : (
                            <Target className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                          )}
                          <span>
                            1 seul meilleur marché · {sig.bestPick.marketFamily}
                          </span>
                        </div>
                        <div className="text-sm font-bold text-slate-950 dark:text-white leading-snug">
                          {sig.bestPick.selection}
                        </div>
                      </div>

                      <div className="text-right shrink-0 rounded-xl bg-[#F4F8FF] dark:bg-[#071124] border border-blue-200 dark:border-blue-500/30 px-2.5 py-1.5">
                        <div className="text-[9px] font-semibold uppercase tracking-wider text-slate-400">
                          Cote 1xBet
                        </div>
                        <div className="font-mono text-base font-bold tabular-nums text-amber-600 dark:text-amber-400 leading-tight">
                          {typeof sig.bestPick.odds === 'number'
                            ? sig.bestPick.odds.toFixed(2)
                            : '—'}
                        </div>
                      </div>
                    </div>

                    {sig.bestPick.radarReason && (
                      <p className="text-[11px] text-slate-600 dark:text-slate-300 leading-relaxed">
                        {sig.bestPick.radarReason}
                      </p>
                    )}

                    <div className="space-y-1">
                      <div className="flex items-center justify-between text-[11px]">
                        <span className="inline-flex items-center gap-1 text-slate-600 dark:text-slate-300 font-medium">
                          <Sparkles className="w-3 h-3 text-amber-500" aria-hidden="true" />
                          <span>
                            Confiance Radar :{' '}
                            <strong
                              className={`font-mono tabular-nums ${confidenceTone(
                                sig.bestPick.radarConfidence
                              )}`}
                            >
                              {sig.bestPick.radarConfidence}%
                            </strong>
                          </span>
                        </span>
                        {sig.bestPick.isStatMarket && (
                          <span className="text-[10px] font-semibold text-emerald-600 dark:text-emerald-400">
                            Marché statistique
                          </span>
                        )}
                      </div>
                      <div className="h-1.5 w-full rounded-full bg-blue-100 dark:bg-slate-800 overflow-hidden">
                        <div
                          className="h-full rounded-full bg-gradient-to-r from-blue-500 to-amber-400"
                          style={{
                            width: `${Math.max(10, Math.min(100, sig.bestPick.radarConfidence))}%`,
                          }}
                        />
                      </div>
                    </div>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => onUnlockVipScroll?.()}
                    className="w-full min-h-[44px] flex items-center justify-between gap-3 px-3.5 py-2.5 rounded-xl bg-white dark:bg-[#0B172E] border border-amber-300/60 dark:border-amber-500/30 hover:border-amber-500 transition-colors"
                  >
                    <span
                      aria-hidden="true"
                      className="h-3.5 w-24 rounded-full bg-slate-400/50 dark:bg-amber-300/25 blur-[5px] select-none pointer-events-none shrink-0"
                    />
                    <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-amber-600 dark:text-amber-400">
                      <Lock className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                      <span>Débloquer VIP Élite</span>
                    </span>
                  </button>
                )}
              </article>
            );
          })}
        </div>
      )}

      {/* Saved Hourly Signals History (never deleted) */}
      {!loading && history.length > 0 && (
        <section className="space-y-3 pt-2 border-t border-blue-100 dark:border-blue-500/20">
          <div className="flex items-center justify-between gap-2">
            <div className="inline-flex items-center gap-2 min-w-0">
              <History className="w-4 h-4 text-sky-500 shrink-0" aria-hidden="true" />
              <h3 className="font-display text-xs sm:text-sm font-bold text-slate-900 dark:text-white truncate">
                Historique des signaux horaires
              </h3>
            </div>
            <span className="text-[10px] font-mono font-semibold tabular-nums text-slate-500 dark:text-slate-400 shrink-0">
              {summary.total} enregistré{summary.total > 1 ? 's' : ''}
            </span>
          </div>

          {/* Outcome Summary Strip */}
          <div className="grid grid-cols-4 gap-1.5">
            <div className="rounded-xl border border-emerald-200 dark:border-emerald-500/25 bg-emerald-50/70 dark:bg-emerald-500/10 px-2.5 py-2 text-center">
              <div className="text-[10px] font-medium text-emerald-700 dark:text-emerald-300">
                Gagnés
              </div>
              <div className="font-mono text-sm font-bold tabular-nums text-emerald-700 dark:text-emerald-300">
                {summary.won}
              </div>
            </div>
            <div className="rounded-xl border border-rose-200 dark:border-rose-500/25 bg-rose-50/70 dark:bg-rose-500/10 px-2.5 py-2 text-center">
              <div className="text-[10px] font-medium text-rose-700 dark:text-rose-300">
                Perdus
              </div>
              <div className="font-mono text-sm font-bold tabular-nums text-rose-700 dark:text-rose-300">
                {summary.lost}
              </div>
            </div>
            <div className="rounded-xl border border-amber-200 dark:border-amber-500/25 bg-amber-50/70 dark:bg-amber-500/10 px-2.5 py-2 text-center">
              <div className="text-[10px] font-medium text-amber-700 dark:text-amber-300">
                En att.
              </div>
              <div className="font-mono text-sm font-bold tabular-nums text-amber-700 dark:text-amber-300">
                {summary.pending}
              </div>
            </div>
            <div className="rounded-xl border border-blue-200 dark:border-blue-500/25 bg-[#F4F8FF] dark:bg-[#071124] px-2.5 py-2 text-center">
              <div className="text-[10px] font-medium text-slate-600 dark:text-slate-300">
                Réussite
              </div>
              <div className="font-mono text-sm font-bold tabular-nums text-sky-600 dark:text-sky-400">
                {summary.winRate !== null ? `${summary.winRate}%` : '—'}
              </div>
            </div>
          </div>

          {/* Outcome Filter Tabs */}
          <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
            {(
              [
                { id: 'all', label: `Tous (${summary.total})` },
                { id: 'won', label: `Gagnés (${summary.won})` },
                { id: 'lost', label: `Perdus (${summary.lost})` },
                { id: 'pending', label: `En attente (${summary.pending})` },
              ] as const
            ).map((tab) => {
              const active = historyFilter === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setHistoryFilter(tab.id)}
                  className={`min-h-[32px] px-2.5 py-1 rounded-lg border text-[11px] font-semibold whitespace-nowrap shrink-0 transition-colors ${
                    active
                      ? tab.id === 'won'
                        ? 'bg-emerald-600 border-emerald-600 text-white'
                        : tab.id === 'lost'
                          ? 'bg-rose-600 border-rose-600 text-white'
                          : 'bg-blue-600 border-blue-600 text-white'
                      : 'bg-white dark:bg-[#071124] border-slate-200 dark:border-blue-500/20 text-slate-600 dark:text-slate-300 hover:border-blue-400'
                  }`}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>

          {filteredHistory.length === 0 ? (
            <div className="rounded-xl border border-dashed border-slate-300 dark:border-blue-500/25 bg-[#F8FAFF] dark:bg-[#071124] p-4 text-center text-xs text-slate-500 dark:text-slate-400">
              Aucun signal dans cette catégorie pour le moment.
            </div>
          ) : (
            <div className="space-y-2.5">
              {filteredHistory.map((sig: LiveRadarHistoryItem) => {
                const locked = sig.isLocked || !isVip;
                const outcome: LiveRadarSignalOutcome = sig.outcome ?? 'pending';
                const cardBorder =
                  outcome === 'won'
                    ? 'border-emerald-300/70 dark:border-emerald-500/35'
                    : outcome === 'lost'
                      ? 'border-rose-300/70 dark:border-rose-500/35'
                      : 'border-slate-200 dark:border-blue-500/20';

                return (
                  <article
                    key={`${sig.slotKey}-${sig.matchId}`}
                    className={`rounded-2xl border ${cardBorder} bg-[#F8FAFF] dark:bg-[#071124] p-3.5 space-y-2.5`}
                  >
                    {/* Slot Timestamp + Outcome Badge + League */}
                    <div className="flex flex-wrap items-center justify-between gap-2 text-[10px]">
                      <div className="inline-flex items-center gap-1.5 text-slate-500 dark:text-slate-400 min-w-0">
                        <Clock className="w-3 h-3 text-sky-500 shrink-0" aria-hidden="true" />
                        <span className="font-mono tabular-nums font-semibold text-slate-700 dark:text-slate-200 shrink-0">
                          {formatSlotDateTime(sig.slotStartIso)}
                        </span>
                        <span className="truncate">· {sig.league}</span>
                      </div>
                      {outcome === 'won' ? (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md border bg-emerald-500/15 border-emerald-500/35 text-emerald-700 dark:text-emerald-300 font-bold whitespace-nowrap shrink-0">
                          <CheckCircle2 className="w-3 h-3 shrink-0" aria-hidden="true" />
                          <span>Gagné</span>
                        </span>
                      ) : outcome === 'lost' ? (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md border bg-rose-500/15 border-rose-500/35 text-rose-700 dark:text-rose-300 font-bold whitespace-nowrap shrink-0">
                          <XCircle className="w-3 h-3 shrink-0" aria-hidden="true" />
                          <span>Perdu</span>
                        </span>
                      ) : outcome === 'cancelled' ? (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md border bg-slate-500/15 border-slate-400/35 text-slate-600 dark:text-slate-300 font-bold whitespace-nowrap shrink-0">
                          <MinusCircle className="w-3 h-3 shrink-0" aria-hidden="true" />
                          <span>Annulé</span>
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md border bg-amber-500/10 border-amber-500/30 text-amber-700 dark:text-amber-300 font-semibold whitespace-nowrap shrink-0">
                          <Clock className="w-3 h-3 shrink-0" aria-hidden="true" />
                          <span>En attente</span>
                        </span>
                      )}
                    </div>

                    {/* Teams + Score (finalScore when settled) */}
                    <div className="flex items-center justify-between gap-3">
                      <div className="flex items-center gap-2 min-w-0 flex-1">
                        {sig.homeLogo ? (
                          <img
                            src={sig.homeLogo}
                            alt=""
                            className="w-5 h-5 object-contain shrink-0"
                            loading="lazy"
                          />
                        ) : (
                          <div className="w-5 h-5 rounded-full bg-blue-500/15 shrink-0" />
                        )}
                        <span className="text-xs font-bold text-slate-900 dark:text-white truncate">
                          {sig.homeTeam}
                        </span>
                      </div>

                      <div className="flex flex-col items-center shrink-0">
                        <div className="px-2 py-0.5 rounded-md bg-slate-900 dark:bg-[#0B172E] border border-blue-500/20 font-mono text-xs font-bold tabular-nums text-white">
                          {sig.finalScore || `${sig.homeScore} - ${sig.awayScore}`}
                        </div>
                        {sig.finalScore && (
                          <span className="text-[9px] font-semibold text-slate-400 mt-0.5">
                            Final
                          </span>
                        )}
                      </div>

                      <div className="flex items-center justify-end gap-2 min-w-0 flex-1">
                        <span className="text-xs font-bold text-slate-900 dark:text-white truncate text-right">
                          {sig.awayTeam}
                        </span>
                        {sig.awayLogo ? (
                          <img
                            src={sig.awayLogo}
                            alt=""
                            className="w-5 h-5 object-contain shrink-0"
                            loading="lazy"
                          />
                        ) : (
                          <div className="w-5 h-5 rounded-full bg-sky-500/15 shrink-0" />
                        )}
                      </div>
                    </div>

                    {/* Verified Stat Result (if any) + Confidence */}
                    <div className="flex flex-wrap items-center justify-between gap-2 text-[10px] text-slate-500 dark:text-slate-400">
                      {sig.statResultLabel ? (
                        <span className="inline-flex items-center gap-1 text-emerald-600 dark:text-emerald-400 font-medium">
                          <ShieldCheck className="w-3 h-3 shrink-0" aria-hidden="true" />
                          <span>Résultat : {sig.statResultLabel}</span>
                        </span>
                      ) : (
                        <span />
                      )}
                      <span className="font-mono tabular-nums ml-auto">
                        Confiance{' '}
                        <strong className={confidenceTone(sig.bestPick.radarConfidence)}>
                          {sig.bestPick.radarConfidence}%
                        </strong>
                      </span>
                    </div>

                    {/* Saved Best Pick or VIP Lock */}
                    {!locked && sig.bestPick.selection ? (
                      <div className="rounded-xl bg-white dark:bg-[#0B172E] border border-blue-100 dark:border-blue-500/20 px-3 py-2.5 space-y-2">
                        <div className="flex items-center justify-between gap-3">
                          <div className="min-w-0">
                            <div className="text-[10px] font-bold uppercase tracking-wider text-sky-600 dark:text-sky-400">
                              {sig.bestPick.marketFamily}
                            </div>
                            <div className="text-xs sm:text-sm font-bold text-slate-950 dark:text-white leading-snug">
                              {sig.bestPick.selection}
                            </div>
                          </div>
                          <div className="text-right shrink-0 rounded-lg bg-[#F4F8FF] dark:bg-[#071124] border border-blue-200 dark:border-blue-500/25 px-2 py-1">
                            <div className="text-[9px] font-semibold uppercase tracking-wider text-slate-400">
                              Cote
                            </div>
                            <div className="font-mono text-sm font-bold tabular-nums text-amber-600 dark:text-amber-400 leading-tight">
                              {typeof sig.bestPick.odds === 'number'
                                ? sig.bestPick.odds.toFixed(2)
                                : '—'}
                            </div>
                          </div>
                        </div>
                        <div className="h-1 w-full rounded-full bg-blue-100 dark:bg-slate-800 overflow-hidden">
                          <div
                            className={`h-full rounded-full ${
                              outcome === 'won'
                                ? 'bg-emerald-500'
                                : outcome === 'lost'
                                  ? 'bg-rose-500'
                                  : 'bg-gradient-to-r from-blue-500 to-amber-400'
                            }`}
                            style={{
                              width: `${Math.max(10, Math.min(100, sig.bestPick.radarConfidence))}%`,
                            }}
                          />
                        </div>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => onUnlockVipScroll?.()}
                        className="w-full min-h-[40px] flex items-center justify-between gap-3 px-3 py-2 rounded-xl bg-white dark:bg-[#0B172E] border border-amber-300/50 dark:border-amber-500/25 hover:border-amber-500 transition-colors"
                      >
                        <span
                          aria-hidden="true"
                          className="h-3 w-24 rounded-full bg-slate-400/50 dark:bg-amber-300/25 blur-[5px] select-none pointer-events-none shrink-0"
                        />
                        <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-amber-600 dark:text-amber-400">
                          <Lock className="w-3 h-3 shrink-0" aria-hidden="true" />
                          <span>Débloquer VIP Élite</span>
                        </span>
                      </button>
                    )}
                  </article>
                );
              })}
            </div>
          )}
        </section>
      )}
    </div>
  );
}
