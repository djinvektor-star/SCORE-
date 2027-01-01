import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  CheckCircle2,
  Clock,
  Crown,
  Lock,
  MinusCircle,
  XCircle,
} from 'lucide-react';
import { formatKickoffTime } from '../types/liveFeed';
import type { FreeDailyPickItem } from '../types/radarMatch';
import { TeamLogo } from './TeamLogo';

type TotalOutcome = 'pending' | 'won' | 'lost' | 'cancelled';

interface VipEliteTotalPickItem {
  matchId: number;
  sportId: 1 | 3;
  sportLabel: 'Football' | 'Basketball';
  league: string;
  homeTeam: string;
  awayTeam: string;
  homeLogo: string | null;
  awayLogo: string | null;
  kickoffUnix: number | null;
  direction: 'over' | 'under' | null;
  line: number | null;
  selection: string | null;
  odds: number | null;
  oppositeOdds: number | null;
  confidence: number | null;
  riskLevel: 'faible' | 'modéré' | 'élevé' | null;
  rationale: string | null;
  capturedAt: string;
  matchStatus?: 'upcoming' | 'live' | 'finished';
  currentScore?: string;
  minuteText?: string;
  finalScore?: string | null;
  outcome?: TotalOutcome;
  locked: boolean;
}

interface VipEliteDailyTotalsResponse {
  version: number;
  dateKey: string;
  generatedAt: string;
  lockedForDay: boolean;
  isVip: boolean;
  isAdmin: boolean;
  footballCount: number;
  basketballCount: number;
  footballPicks: VipEliteTotalPickItem[];
  basketballPicks: VipEliteTotalPickItem[];
}

interface VipEliteDailyTotalsSectionProps {
  apiHeaders?: Record<string, string>;
  isVip?: boolean;
  isAdmin?: boolean;
  onUnlockVipScroll?: () => void;
  onOpenPick?: (pick: FreeDailyPickItem, autoAnalyze: boolean) => void;
}

function toLogoImages(url: string | null): string[] {
  if (!url) return [];
  const last = url.split('/').pop();
  return last ? [decodeURIComponent(last)] : [];
}

function StatusBadge({ pick }: { pick: VipEliteTotalPickItem }) {
  if (pick.outcome === 'won') {
    return (
      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-500/25 text-[10px] font-bold">
        <CheckCircle2 className="w-3 h-3" aria-hidden="true" />
        Gagné
      </span>
    );
  }
  if (pick.outcome === 'lost') {
    return (
      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-rose-500/15 text-rose-700 dark:text-rose-300 border border-rose-500/25 text-[10px] font-bold">
        <XCircle className="w-3 h-3" aria-hidden="true" />
        Perdu
      </span>
    );
  }
  if (pick.outcome === 'cancelled') {
    return (
      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-slate-500/15 text-slate-700 dark:text-slate-300 border border-slate-500/25 text-[10px] font-bold">
        <MinusCircle className="w-3 h-3" aria-hidden="true" />
        Remboursé
      </span>
    );
  }
  if (pick.matchStatus === 'live') {
    return (
      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-rose-500/10 text-rose-600 dark:text-rose-400 border border-rose-500/25 text-[10px] font-bold">
        <span className="w-1.5 h-1.5 rounded-full bg-rose-500 animate-pulse" aria-hidden="true" />
        En direct
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-blue-500/10 text-blue-700 dark:text-sky-300 border border-blue-500/20 text-[10px] font-semibold">
      <Clock className="w-3 h-3" aria-hidden="true" />
      À venir
    </span>
  );
}

function formatCenterDisplay(pick: VipEliteTotalPickItem): { primary: string; sub: string } {
  if (pick.matchStatus === 'finished' && pick.finalScore) {
    return { primary: pick.finalScore.replace('-', ' - '), sub: 'FT' };
  }
  if (pick.matchStatus === 'live' && pick.currentScore) {
    return { primary: pick.currentScore, sub: pick.minuteText || 'LIVE' };
  }
  const { timeLabel } = formatKickoffTime(pick.kickoffUnix ?? undefined);
  return { primary: timeLabel !== '—' ? timeLabel : '--:--', sub: 'VS' };
}

export function VipEliteDailyTotalsSection({
  apiHeaders = {},
  isVip = false,
  isAdmin = false,
  onUnlockVipScroll,
  onOpenPick,
}: VipEliteDailyTotalsSectionProps) {
  const [data, setData] = useState<VipEliteDailyTotalsResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [nowMs, setNowMs] = useState(() => Date.now());

  useEffect(() => {
    const id = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, []);

  const resetInfo = useMemo(() => {
    const now = new Date(nowMs);
    const nextMidnightUtcMs = Date.UTC(
      now.getUTCFullYear(),
      now.getUTCMonth(),
      now.getUTCDate() + 1,
      0,
      0,
      0
    );
    const remainSec = Math.max(0, Math.floor((nextMidnightUtcMs - nowMs) / 1000));
    const hours = Math.floor(remainSec / 3600);
    const mins = Math.floor((remainSec % 3600) / 60);
    const secs = remainSec % 60;
    const countdown = `${String(hours).padStart(2, '0')}h ${String(mins).padStart(2, '0')}m ${String(secs).padStart(2, '0')}s`;
    const timeLabel = new Date(nextMidnightUtcMs).toLocaleTimeString('fr-FR', {
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    });
    return { countdown, timeLabel };
  }, [nowMs]);

  const headersSignature = useMemo(() => JSON.stringify(apiHeaders), [apiHeaders]);

  const loadTotals = useCallback(
    async (silent = false) => {
      if (!silent) setError(null);
      try {
        const parsedHeaders = JSON.parse(headersSignature) as Record<string, string>;
        const res = await fetch('/api/vip-elite/daily-totals', {
          headers: parsedHeaders,
        });
        const json = (await res.json()) as VipEliteDailyTotalsResponse & { error?: string };
        if (!res.ok) {
          throw new Error(json.error || 'Impossible de charger les analyses VIP Élite.');
        }
        setData(json);
      } catch (err) {
        if (!silent) {
          setError(
            err instanceof Error
              ? err.message
              : 'Erreur réseau lors du chargement VIP Élite.'
          );
        }
      } finally {
        if (!silent) setLoading(false);
      }
    },
    [headersSignature]
  );

  useEffect(() => {
    setLoading(true);
    void loadTotals(false);
  }, [loadTotals, isVip, isAdmin]);

  // Refresh live/finished scores only (backend NEVER re-analyzes the frozen day)
  useEffect(() => {
    const timer = window.setInterval(() => {
      if (document.visibilityState !== 'visible') return;
      void loadTotals(true);
    }, 45_000);
    return () => window.clearInterval(timer);
  }, [loadTotals]);

  const openPick = useCallback(
    (pick: VipEliteTotalPickItem) => {
      if (pick.locked || (!isVip && !isAdmin)) {
        onUnlockVipScroll?.();
        return;
      }
      if (!onOpenPick) return;
      onOpenPick(
        {
          matchId: pick.matchId,
          sportId: pick.sportId,
          sportLabel: pick.sportLabel,
          league: pick.league,
          homeTeam: pick.homeTeam,
          awayTeam: pick.awayTeam,
          homeLogo: pick.homeLogo,
          awayLogo: pick.awayLogo,
          homeImages: toLogoImages(pick.homeLogo),
          awayImages: toLogoImages(pick.awayLogo),
          kickoffUnix: pick.kickoffUnix,
          isLive: pick.matchStatus === 'live',
          marketCategory: pick.sportId === 1 ? 'Total buts (Plus/Moins)' : 'Total points (Plus/Moins)',
          selection: pick.selection ?? '',
          odds: pick.odds ?? 1.85,
          confidence: pick.confidence ?? 60,
          rationale: pick.rationale ?? '',
        },
        false
      );
    },
    [isVip, isAdmin, onOpenPick, onUnlockVipScroll]
  );

  const basketPicks = data?.basketballPicks ?? [];
  const footPicks = data?.footballPicks ?? [];
  const allPicks = [...basketPicks, ...footPicks];
  const wonCount = allPicks.filter((p) => p.outcome === 'won').length;
  const lostCount = allPicks.filter((p) => p.outcome === 'lost').length;
  const liveCount = allPicks.filter((p) => p.matchStatus === 'live').length;

  const renderCard = (pick: VipEliteTotalPickItem) => {
    const center = formatCenterDisplay(pick);
    const isLocked = pick.locked || (!isVip && !isAdmin);

    return (
      <article
        key={`${pick.sportId}:${pick.matchId}`}
        className="rounded-2xl border border-amber-200/80 dark:border-amber-500/25 bg-[#FFFCF5] dark:bg-[#0B172E] hover:border-amber-400/70 transition-colors p-3.5 sm:p-4 flex flex-col gap-3"
      >
        <div className="flex items-center justify-between gap-2 text-[11px] text-slate-500 dark:text-slate-400">
          <span className="truncate font-medium">{pick.league}</span>
          <StatusBadge pick={pick} />
        </div>

        <button
          type="button"
          onClick={() => openPick(pick)}
          className="grid grid-cols-[1fr_auto_1fr] items-center gap-2 w-full text-center cursor-pointer rounded-xl py-1 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400/60"
        >
          <div className="flex flex-col items-center gap-1.5 min-w-0">
            <TeamLogo
              name={pick.homeTeam}
              images={toLogoImages(pick.homeLogo)}
              directUrl={pick.homeLogo}
              size="sm"
            />
            <span className="text-xs sm:text-sm font-bold text-slate-900 dark:text-white leading-tight truncate max-w-full">
              {pick.homeTeam}
            </span>
          </div>

          <div className="flex flex-col items-center justify-center px-1 shrink-0">
            <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
              {center.sub}
            </span>
            <span className="mt-0.5 font-mono tabular-nums text-sm sm:text-base font-extrabold text-amber-600 dark:text-amber-400 leading-none">
              {center.primary}
            </span>
          </div>

          <div className="flex flex-col items-center gap-1.5 min-w-0">
            <TeamLogo
              name={pick.awayTeam}
              images={toLogoImages(pick.awayLogo)}
              directUrl={pick.awayLogo}
              size="sm"
            />
            <span className="text-xs sm:text-sm font-bold text-slate-900 dark:text-white leading-tight truncate max-w-full">
              {pick.awayTeam}
            </span>
          </div>
        </button>

        {isLocked ? (
          <button
            type="button"
            onClick={() => onUnlockVipScroll?.()}
            className="w-full rounded-xl border border-amber-300/70 dark:border-amber-500/30 bg-white/90 dark:bg-[#071124] px-3 py-2.5 flex items-center justify-center gap-2 text-xs font-semibold text-amber-700 dark:text-amber-300 cursor-pointer"
          >
            <Lock className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            <span>Analyse Total réservée VIP Élite</span>
          </button>
        ) : (
          <button
            type="button"
            onClick={() => openPick(pick)}
            className="w-full rounded-xl border border-slate-200/90 dark:border-white/10 bg-white dark:bg-[#071124] hover:border-amber-400/50 transition-colors px-3 py-2.5 text-left space-y-1.5 cursor-pointer"
          >
            <div className="flex items-center justify-between gap-2">
              <div className="min-w-0">
                <div className="text-[10px] font-medium text-slate-500 dark:text-slate-400">
                  {pick.sportId === 1 ? 'Total buts' : 'Total points'} · Risque {pick.riskLevel ?? 'modéré'}
                </div>
                <div className="text-xs sm:text-sm font-bold text-slate-900 dark:text-white truncate">
                  {pick.selection}
                </div>
              </div>
              <div className="text-right shrink-0">
                <div className="font-mono tabular-nums text-sm sm:text-base font-extrabold text-emerald-600 dark:text-emerald-400 leading-none">
                  @{pick.odds?.toFixed(2)}
                </div>
                {pick.confidence !== null && (
                  <div className="mt-0.5 text-[10px] font-mono tabular-nums font-semibold text-amber-700 dark:text-amber-300">
                    {pick.confidence}%
                  </div>
                )}
              </div>
            </div>
            {pick.rationale && (
              <p className="text-[11px] leading-relaxed text-slate-600 dark:text-slate-300">
                {pick.rationale}
              </p>
            )}
          </button>
        )}
      </article>
    );
  };

  return (
    <section
      aria-labelledby="vip-elite-totals-heading"
      className="rounded-2xl border border-amber-300/80 dark:border-amber-500/35 bg-white dark:bg-[#0B172E] p-4 sm:p-6 shadow-xs space-y-5"
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex items-start gap-2.5 min-w-0">
          <div className="w-9 h-9 rounded-xl bg-amber-500/15 border border-amber-400/40 flex items-center justify-center shrink-0">
            <Crown className="w-5 h-5 text-amber-600 dark:text-amber-400" aria-hidden="true" />
          </div>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h1
                id="vip-elite-totals-heading"
                className="font-display text-lg sm:text-xl font-bold tracking-tight text-slate-900 dark:text-white"
              >
                VIP Élite · Total Buts &amp; Points
              </h1>
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border border-emerald-500/25 text-[11px] font-semibold">
                <Lock className="w-3 h-3 shrink-0" aria-hidden="true" />
                Figés jusqu’à {resetInfo.timeLabel}
              </span>
            </div>
            <p className="text-xs text-slate-600 dark:text-slate-300 mt-0.5">
              3 Basketball (Total points) · 4 Football (Total buts) par jour · Prochaine sélection dans{' '}
              <span className="font-mono tabular-nums font-semibold text-slate-900 dark:text-white">
                {resetInfo.countdown}
              </span>{' '}
              (à {resetInfo.timeLabel}).
            </p>
          </div>
        </div>

        {allPicks.length > 0 && (
          <div className="flex items-center gap-2 text-[11px] font-mono tabular-nums shrink-0">
            <span className="px-2 py-1 rounded-lg bg-[#F4F8FF] dark:bg-[#071124] border border-blue-100 dark:border-white/10 font-bold text-slate-800 dark:text-slate-100">
              {allPicks.length}/7
            </span>
            {liveCount > 0 && (
              <span className="px-2 py-1 rounded-lg bg-rose-500/10 border border-rose-500/25 font-bold text-rose-600 dark:text-rose-400">
                {liveCount} live
              </span>
            )}
            {wonCount > 0 && (
              <span className="px-2 py-1 rounded-lg bg-emerald-500/10 border border-emerald-500/25 font-bold text-emerald-700 dark:text-emerald-300">
                {wonCount} G
              </span>
            )}
            {lostCount > 0 && (
              <span className="px-2 py-1 rounded-lg bg-rose-500/10 border border-rose-500/25 font-bold text-rose-700 dark:text-rose-300">
                {lostCount} P
              </span>
            )}
          </div>
        )}
      </div>

      {error && (
        <div className="flex items-center justify-between gap-3 rounded-xl border border-rose-300 dark:border-rose-500/35 bg-rose-50 dark:bg-rose-500/10 px-4 py-3 text-xs text-rose-800 dark:text-rose-200">
          <span>{error}</span>
          <button
            type="button"
            onClick={() => void loadTotals(false)}
            className="px-2.5 py-1 rounded-md bg-rose-600 text-white font-semibold shrink-0 cursor-pointer"
          >
            Réessayer
          </button>
        </div>
      )}

      {loading && allPicks.length === 0 ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
          {[0, 1, 2].map((idx) => (
            <div
              key={idx}
              className="h-44 rounded-2xl border border-amber-200/70 dark:border-white/10 bg-[#FFFCF5] dark:bg-[#071124] animate-pulse"
            />
          ))}
        </div>
      ) : allPicks.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-amber-300/70 dark:border-amber-500/25 bg-[#FFFCF5] dark:bg-[#071124] px-4 py-8 text-center text-xs text-slate-600 dark:text-slate-300">
          Préparation de la sélection figée du jour (3 Basketball · 4 Football Total buts/points).
        </div>
      ) : (
        <div className="space-y-5">
          {basketPicks.length > 0 && (
            <div className="space-y-3">
              <h2 className="text-xs font-bold uppercase tracking-wider text-amber-700 dark:text-amber-300">
                Basketball · {basketPicks.length}/3 matchs (Total points)
              </h2>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                {basketPicks.map(renderCard)}
              </div>
            </div>
          )}

          {footPicks.length > 0 && (
            <div className="space-y-3">
              <h2 className="text-xs font-bold uppercase tracking-wider text-blue-700 dark:text-sky-300">
                Football · {footPicks.length}/4 matchs (Total buts)
              </h2>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {footPicks.map(renderCard)}
              </div>
            </div>
          )}
        </div>
      )}
    </section>
  );
}
