import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Clock,
  History,
  Lock,
  MinusCircle,
  Radio,
  ShieldCheck,
  XCircle,
} from 'lucide-react';
import { FreeDailyPicksSection } from './FreeDailyPicksSection';
import { UserReviewsSection } from './UserReviewsSection';
import type {
  FreeDailyPickItem,
  FreeDailyPicksApiResponse,
  VipEliteDailyApiResponse,
  VipHistoryApiResponse,
} from '../types/radarMatch';

type LiveTwoHourOutcome = 'pending' | 'won' | 'lost' | 'cancelled';

interface LiveTwoHourPublicPick {
  matchId: number;
  league: string;
  homeTeam: string;
  awayTeam: string;
  homeLogo: string | null;
  awayLogo: string | null;
  homeScore: number;
  awayScore: number;
  minute: number;
  periodText: string;
  marketLabel: 'Total buts (Plus/Moins)';
  direction: 'over' | 'under';
  line: number;
  riskLevel: 'très faible' | 'faible' | 'modéré';
  shotsOnTargetTotal: number | null;
  dangerousAttacksTotal: number | null;
  capturedAt: string;
  liveHomeScore?: number | null;
  liveAwayScore?: number | null;
  liveMinute?: number | null;
  livePeriodText?: string | null;
  matchStatus?: 'live' | 'finished' | 'pending';
  liveUpdatedAt?: string | null;
  finalScore?: string | null;
  outcome?: LiveTwoHourOutcome;
  settledAt?: string | null;
  selection: string | null;
  odds: number | null;
  impliedProbability: number | null;
  confidence: number | null;
  analysisSummary: string | null;
  locked: boolean;
}

interface LiveTwoHourResponse {
  version: number;
  slotKey: string;
  status: 'locked' | 'no_live_qualified';
  lockedForTwoHours: boolean;
  lockedAt: string;
  expiresAt: string;
  retryAfter: string | null;
  remainingSec: number;
  cached: boolean;
  scannedLiveCount: number;
  qualifiedCount: number;
  maxPicks: number;
  minOdds: number;
  isVip: boolean;
  isAdmin: boolean;
  realtimeUpdatedAt: string | null;
  picks: LiveTwoHourPublicPick[];
}

interface LiveTwoHourHistoryEntry extends LiveTwoHourPublicPick {
  slotKey: string;
  slotLockedAt: string;
  slotExpiresAt: string;
  slotActive: boolean;
  outcome: LiveTwoHourOutcome;
  finalScore: string | null;
  settledAt: string | null;
}

interface LiveTwoHourHistoryResponse {
  updatedAt: string;
  minOdds: number;
  isVip: boolean;
  isAdmin: boolean;
  summary: {
    total: number;
    won: number;
    lost: number;
    cancelled: number;
    pending: number;
    winRate: number | null;
  };
  entries: LiveTwoHourHistoryEntry[];
}

interface VipDailyPackSectionProps {
  eliteData?: VipEliteDailyApiResponse | null;
  eliteLoading?: boolean;
  eliteRefreshing?: boolean;
  eliteError?: string | null;
  historyData?: VipHistoryApiResponse | null;
  historyLoading?: boolean;
  initialViewMode?: 'daily' | 'history';
  apiHeaders?: Record<string, string>;
  isVip?: boolean;
  isAdmin?: boolean;
  onAdminRefreshElite?: () => void;
  onReloadElite?: () => void;
  onReloadHistory?: (forceFresh?: boolean) => void;
  onUnlockVipScroll?: () => void;
  freeData?: FreeDailyPicksApiResponse | null;
  freeLoading?: boolean;
  onReloadFree?: (forceFresh?: boolean) => void;
  onOpenFreePick?: (pick: FreeDailyPickItem, autoAnalyze: boolean) => void;
}

function formatCountdown(totalSec: number): string {
  const clamped = Math.max(0, Math.floor(totalSec));
  const h = Math.floor(clamped / 3600);
  const m = Math.floor((clamped % 3600) / 60);
  const s = clamped % 60;
  const mm = String(m).padStart(2, '0');
  const ss = String(s).padStart(2, '0');
  if (h > 0) {
    return `${h}h ${mm}m ${ss}s`;
  }
  return `${mm}:${ss}`;
}

function formatTimeShort(iso: string): string {
  try {
    return new Intl.DateTimeFormat('fr-FR', {
      hour: '2-digit',
      minute: '2-digit',
    }).format(new Date(iso));
  } catch {
    return '--:--';
  }
}

function formatDateTimeShort(iso: string): string {
  try {
    return new Intl.DateTimeFormat('fr-FR', {
      day: '2-digit',
      month: 'short',
      hour: '2-digit',
      minute: '2-digit',
    }).format(new Date(iso));
  } catch {
    return iso;
  }
}

function TeamCrest({
  name,
  logo,
  size = 'md',
}: {
  name: string;
  logo: string | null;
  size?: 'sm' | 'md';
}) {
  const [failed, setFailed] = useState(false);
  const initials =
    (name || '?')
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((part) => part[0]?.toUpperCase() ?? '')
      .join('') || '?';

  const dim = size === 'sm' ? 'w-8 h-8 text-[11px]' : 'w-11 h-11 sm:w-12 sm:h-12 text-sm';

  if (logo && !failed) {
    return (
      <img
        src={logo}
        alt={name}
        referrerPolicy="no-referrer"
        onError={() => setFailed(true)}
        className={`${dim} object-contain shrink-0 select-none`}
      />
    );
  }

  return (
    <div
      aria-hidden="true"
      className={`${dim} rounded-xl bg-blue-50 dark:bg-[#13293F] border border-blue-200 dark:border-white/10 flex items-center justify-center font-bold text-blue-700 dark:text-sky-300 shrink-0`}
    >
      {initials}
    </div>
  );
}

const LOGO_PREFIX = 'https://v2l.traincdn.com/sfiles/logo_teams/';

function extractLogoImages(url: string | null): string[] | undefined {
  if (!url) return undefined;
  if (url.startsWith(LOGO_PREFIX)) {
    const file = url.slice(LOGO_PREFIX.length).trim();
    return file ? [file] : undefined;
  }
  return undefined;
}

function riskLabelText(risk: LiveTwoHourPublicPick['riskLevel']): string {
  if (risk === 'très faible') return 'Risque très faible';
  if (risk === 'faible') return 'Risque faible';
  return 'Risque modéré';
}

function OutcomeBadge({ outcome }: { outcome: LiveTwoHourOutcome }) {
  if (outcome === 'won') {
    return (
      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-bold bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-500/30 whitespace-nowrap shrink-0">
        <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
        Gagné
      </span>
    );
  }
  if (outcome === 'lost') {
    return (
      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-bold bg-rose-500/15 text-rose-700 dark:text-rose-300 border border-rose-500/30 whitespace-nowrap shrink-0">
        <XCircle className="w-3.5 h-3.5" aria-hidden="true" />
        Perdu
      </span>
    );
  }
  if (outcome === 'cancelled') {
    return (
      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-bold bg-amber-500/15 text-amber-700 dark:text-amber-300 border border-amber-500/30 whitespace-nowrap shrink-0">
        <MinusCircle className="w-3.5 h-3.5" aria-hidden="true" />
        Remboursé
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-bold bg-sky-500/15 text-sky-700 dark:text-sky-300 border border-sky-500/30 whitespace-nowrap shrink-0">
      <span className="w-1.5 h-1.5 rounded-full bg-sky-500 animate-pulse" aria-hidden="true" />
      En cours
    </span>
  );
}

const REALTIME_POLL_MS = 30_000;

export function VipDailyPackSection({
  apiHeaders = {},
  isVip = false,
  isAdmin = false,
  initialViewMode = 'daily',
  onUnlockVipScroll,
  freeData = null,
  freeLoading = false,
  onOpenFreePick,
}: VipDailyPackSectionProps) {
  const [viewMode, setViewMode] = useState<'live' | 'history'>(
    initialViewMode === 'history' ? 'history' : 'live'
  );
  const [data, setData] = useState<LiveTwoHourResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [remainingSec, setRemainingSec] = useState(0);

  const [historyData, setHistoryData] = useState<LiveTwoHourHistoryResponse | null>(null);
  const [historyLoading, setHistoryLoading] = useState(true);
  const [historyError, setHistoryError] = useState<string | null>(null);

  const headersSignature = useMemo(() => JSON.stringify(apiHeaders), [apiHeaders]);

  const loadLiveTwoHour = useCallback(
    async (silent = false) => {
      if (!silent) setError(null);
      try {
        const parsedHeaders = JSON.parse(headersSignature) as Record<string, string>;
        const res = await fetch('/api/vip-elite/live-two-hour', {
          headers: parsedHeaders,
        });
        const json = (await res.json()) as LiveTwoHourResponse & { error?: string };
        if (!res.ok) {
          throw new Error(json.error || 'Impossible de charger les Signaux Live.');
        }
        setData(json);
        const computedRem = Math.max(
          0,
          Math.ceil((Date.parse(json.expiresAt) - Date.now()) / 1000)
        );
        setRemainingSec(computedRem);
      } catch (err) {
        if (!silent) {
          setError(
            err instanceof Error
              ? err.message
              : 'Erreur réseau lors du chargement des Signaux Live.'
          );
        }
      } finally {
        if (!silent) setLoading(false);
      }
    },
    [headersSignature]
  );

  const loadHistory = useCallback(
    async (silent = false) => {
      if (!silent) setHistoryError(null);
      try {
        const parsedHeaders = JSON.parse(headersSignature) as Record<string, string>;
        const res = await fetch('/api/vip-elite/live-two-hour/history', {
          headers: parsedHeaders,
        });
        const json = (await res.json()) as LiveTwoHourHistoryResponse & { error?: string };
        if (!res.ok) {
          throw new Error(json.error || 'Impossible de charger l’historique.');
        }
        setHistoryData(json);
      } catch (err) {
        if (!silent) {
          setHistoryError(
            err instanceof Error
              ? err.message
              : 'Erreur réseau lors du chargement de l’historique.'
          );
        }
      } finally {
        if (!silent) setHistoryLoading(false);
      }
    },
    [headersSignature]
  );

  useEffect(() => {
    setLoading(true);
    setHistoryLoading(true);
    void loadLiveTwoHour(false);
    void loadHistory(false);
  }, [loadLiveTwoHour, loadHistory, isVip, isAdmin]);

  // Real-time 30s polling while visible for live scores, minutes, and settlement history
  useEffect(() => {
    const timer = window.setInterval(() => {
      if (document.visibilityState !== 'visible') return;
      void loadLiveTwoHour(true);
      void loadHistory(true);
    }, REALTIME_POLL_MS);
    return () => window.clearInterval(timer);
  }, [loadLiveTwoHour, loadHistory]);

  // Live countdown ticker; reloads ONLY once the 2-hour lock (or 5-min empty cooldown) expires
  useEffect(() => {
    if (!data?.expiresAt) return;
    const targetMs = Date.parse(data.expiresAt);
    if (!Number.isFinite(targetMs)) return;

    const timer = window.setInterval(() => {
      const nextRem = Math.max(0, Math.ceil((targetMs - Date.now()) / 1000));
      setRemainingSec(nextRem);
      if (nextRem === 0) {
        window.clearInterval(timer);
        void loadLiveTwoHour(true);
        void loadHistory(true);
      }
    }, 1000);

    return () => window.clearInterval(timer);
  }, [data?.expiresAt, loadLiveTwoHour, loadHistory]);

  const openLivePick = useCallback(
    (pick: LiveTwoHourPublicPick) => {
      if (pick.locked || (!isVip && !isAdmin)) {
        onUnlockVipScroll?.();
        return;
      }
      if (!onOpenFreePick) return;
      onOpenFreePick(
        {
          matchId: pick.matchId,
          sportId: 1,
          sportLabel: 'Football',
          league: pick.league,
          homeTeam: pick.homeTeam,
          awayTeam: pick.awayTeam,
          homeLogo: pick.homeLogo,
          awayLogo: pick.awayLogo,
          homeImages: extractLogoImages(pick.homeLogo),
          awayImages: extractLogoImages(pick.awayLogo),
          kickoffUnix: Math.floor(Date.parse(pick.capturedAt) / 1000),
          isLive: pick.matchStatus !== 'finished',
          marketCategory: pick.marketLabel,
          selection: pick.selection ?? pick.marketLabel,
          odds: pick.odds ?? 1.45,
          confidence: pick.confidence ?? 60,
          rationale: pick.analysisSummary ?? '',
        },
        false
      );
    },
    [isVip, isAdmin, onOpenFreePick, onUnlockVipScroll]
  );

  const maxPicks = data?.maxPicks ?? 2;
  const minOdds = data?.minOdds ?? 1.45;
  const pickCount = data?.picks.length ?? 0;
  const isLockedWindow = Boolean(data?.lockedForTwoHours && pickCount > 0);
  const historyCount = historyData?.summary.total ?? 0;

  return (
    <div className="space-y-5">
      {/* Signaux Live · 2h / 2 matchs (Total buts Plus/Moins, cote min. 1.45, temps réel + Historique) */}
      <section className="bg-white dark:bg-[#0B172E] border border-emerald-200 dark:border-emerald-500/30 rounded-2xl p-4 sm:p-6 space-y-5 shadow-xs">
        {/* Header */}
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div className="flex items-start gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-emerald-500/15 border border-emerald-400/40 flex items-center justify-center shrink-0">
              <Radio className="w-5 h-5 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="font-display text-xl font-bold text-slate-900 dark:text-white tracking-tight">
                  Signaux Live
                </h1>
                <span className="inline-flex items-center gap-1 px-2 py-0.5 text-[11px] font-semibold rounded-md bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border border-emerald-500/25">
                  <ShieldCheck className="w-3.5 h-3.5" aria-hidden="true" />
                  2h · {maxPicks} matchs
                </span>
              </div>
              <p className="text-xs text-slate-600 dark:text-slate-300 mt-0.5">
                Total buts (Plus / Moins) · Cote min. {minOdds.toFixed(2)} · Suivi temps réel
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {viewMode === 'live' && data?.lockedAt && (
              <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-emerald-700 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-500/10 border border-emerald-200 dark:border-emerald-500/25 rounded-lg px-2.5 py-1.5 font-mono tabular-nums">
                <Clock className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                {isLockedWindow
                  ? `Figé · ${formatCountdown(remainingSec)}`
                  : `Vérif. ${formatCountdown(remainingSec)}`}
              </span>
            )}

            <div
              role="group"
              aria-label="Affichage Signaux Live"
              className="inline-flex items-center rounded-lg border border-emerald-200 dark:border-emerald-500/30 bg-[#F4FBF7] dark:bg-[#071620] p-0.5"
            >
              <button
                type="button"
                onClick={() => setViewMode('live')}
                aria-pressed={viewMode === 'live'}
                className={`px-2.5 py-1 rounded-md text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                  viewMode === 'live'
                    ? 'bg-emerald-600 dark:bg-emerald-500 text-white shadow-xs'
                    : 'text-slate-700 dark:text-slate-300 hover:text-emerald-700 dark:hover:text-emerald-300'
                }`}
              >
                Live 2h
              </button>
              <button
                type="button"
                onClick={() => {
                  setViewMode('history');
                  void loadHistory(true);
                }}
                aria-pressed={viewMode === 'history'}
                className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                  viewMode === 'history'
                    ? 'bg-emerald-600 dark:bg-emerald-500 text-white shadow-xs'
                    : 'text-slate-700 dark:text-slate-300 hover:text-emerald-700 dark:hover:text-emerald-300'
                }`}
              >
                <History className="w-3.5 h-3.5" aria-hidden="true" />
                Historique{historyCount > 0 ? ` (${historyCount})` : ''}
              </button>
            </div>
          </div>
        </div>

        {/* LIVE 2H TAB */}
        {viewMode === 'live' && (
          <>
            {/* Strict 2-Card KPI Strip */}
            <div className="grid grid-cols-2 gap-2.5 sm:gap-3">
              <div className="rounded-xl border border-emerald-100 dark:border-emerald-500/20 bg-[#F4FBF7] dark:bg-[#071620] p-3">
                <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                  Signaux live actifs
                </p>
                <p className="mt-1 font-display text-lg font-bold text-slate-900 dark:text-white font-mono tabular-nums">
                  {loading ? '—' : `${pickCount} / ${maxPicks}`}
                </p>
              </div>
              <div className="rounded-xl border border-emerald-100 dark:border-emerald-500/20 bg-[#F4FBF7] dark:bg-[#071620] p-3">
                <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                  Marché unique
                </p>
                <p className="mt-1 font-display text-base sm:text-lg font-bold text-emerald-700 dark:text-emerald-400 truncate">
                  Total buts ≥ {minOdds.toFixed(2)}
                </p>
              </div>
            </div>

            {/* Anti-false-alert info strip */}
            <div className="rounded-xl border border-slate-200/80 dark:border-white/10 bg-[#F8FAFF] dark:bg-[#071124] px-3.5 py-2.5 text-xs text-slate-600 dark:text-slate-300 leading-snug">
              Scores et minutes mis à jour en temps réel · sélection, cote et analyse strictement figées pendant 2h.
              {data?.realtimeUpdatedAt ? (
                <span className="text-slate-500 dark:text-slate-400">
                  {' '}Sync : {formatTimeShort(data.realtimeUpdatedAt)}.
                </span>
              ) : null}
            </div>

            {/* Error State */}
            {error && (
              <div className="flex items-center justify-between gap-3 rounded-xl border border-rose-300 dark:border-rose-500/35 bg-rose-50 dark:bg-rose-500/10 px-4 py-3 text-xs text-rose-800 dark:text-rose-200">
                <div className="flex items-center gap-2 min-w-0">
                  <AlertCircle className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span className="truncate">{error}</span>
                </div>
                <button
                  type="button"
                  onClick={() => void loadLiveTwoHour(false)}
                  className="px-2.5 py-1 rounded-md bg-rose-600 text-white font-semibold shrink-0 cursor-pointer"
                >
                  Réessayer
                </button>
              </div>
            )}

            {/* Loading Skeleton */}
            {loading && (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3 sm:gap-4">
                {[0, 1].map((idx) => (
                  <div
                    key={idx}
                    className="h-44 rounded-[22px] border border-slate-200 dark:border-white/10 bg-[#F4F8FF] dark:bg-[#0D1E2E] animate-pulse p-5"
                  />
                ))}
              </div>
            )}

            {/* Honest Empty State (no fake alerts!) */}
            {!loading && !error && pickCount === 0 && (
              <div className="rounded-2xl border border-dashed border-emerald-200 dark:border-emerald-500/25 bg-[#F4FBF7] dark:bg-[#071620] px-4 py-10 text-center space-y-1.5">
                <p className="text-sm font-semibold text-slate-900 dark:text-white">
                  Aucun match live qualifié pour le moment
                </p>
                <p className="text-xs text-slate-500 dark:text-slate-400 max-w-md mx-auto">
                  Aucun signal fictif n’est affiché tant qu’un match de football en direct ne respecte pas le marché Total buts (Plus/Moins) avec cote ≥ {minOdds.toFixed(2)} et risque faible.
                </p>
                {data && (
                  <p className="text-[11px] font-mono tabular-nums text-emerald-700 dark:text-emerald-400 pt-1">
                    {data.scannedLiveCount} matchs live vérifiés · nouvelle vérification dans {formatCountdown(remainingSec)}
                  </p>
                )}
              </div>
            )}

            {/* Live 2-Hour Signal Cards (Model Layout) */}
            {!loading && pickCount > 0 && (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3 sm:gap-4">
                {data?.picks.map((pick) => {
                  const isLocked = pick.locked || !pick.selection || pick.odds === null;
                  const confidence = pick.confidence ?? 0;
                  const curHome = pick.liveHomeScore ?? pick.homeScore;
                  const curAway = pick.liveAwayScore ?? pick.awayScore;
                  const curMin = pick.liveMinute ?? pick.minute;
                  const isFinished = pick.matchStatus === 'finished';
                  const scoreChanged = curHome !== pick.homeScore || curAway !== pick.awayScore;
                  const outcome = pick.outcome ?? 'pending';

                  return (
                    <article
                      key={pick.matchId}
                      className="rounded-[22px] border border-slate-200/90 dark:border-white/10 bg-[#F4F8FF] dark:bg-[#0D1E2E] hover:border-emerald-400/50 transition-colors p-4 sm:p-5 flex flex-col gap-3.5"
                    >
                      {/* Top subtle league & live/outcome status */}
                      <div className="flex items-center justify-between gap-2 text-[11px] text-slate-500 dark:text-slate-400">
                        <span className="truncate font-medium">{pick.league}</span>
                        {outcome !== 'pending' ? (
                          <OutcomeBadge outcome={outcome} />
                        ) : (
                          <span className="shrink-0 font-semibold text-emerald-600 dark:text-emerald-400">
                            {riskLabelText(pick.riskLevel)}
                          </span>
                        )}
                      </div>

                      {/* Centered Matchup Row: Logo + Name | Score + Minute | Logo + Name */}
                      <button
                        type="button"
                        onClick={() => openLivePick(pick)}
                        aria-label={`${pick.homeTeam} ${curHome} - ${curAway} ${pick.awayTeam}`}
                        className="grid grid-cols-[1fr_auto_1fr] items-center gap-2 sm:gap-4 w-full text-center cursor-pointer rounded-xl py-1 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400/60"
                      >
                        <div className="flex flex-col items-center gap-2 min-w-0">
                          <TeamCrest name={pick.homeTeam} logo={pick.homeLogo} />
                          <span className="text-sm sm:text-[15px] font-bold text-slate-900 dark:text-white leading-tight truncate max-w-full">
                            {pick.homeTeam}
                          </span>
                        </div>

                        <div className="flex flex-col items-center justify-center px-1 shrink-0">
                          <span className="font-mono tabular-nums text-lg sm:text-xl font-extrabold text-slate-900 dark:text-white leading-none">
                            {pick.finalScore ? pick.finalScore.replace('-', ' - ') : `${curHome} - ${curAway}`}
                          </span>
                          <span className="mt-1 inline-flex items-center gap-1 font-mono tabular-nums text-xs font-bold text-emerald-600 dark:text-emerald-400 leading-none">
                            {!isFinished && (
                              <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" aria-hidden="true" />
                            )}
                            {isFinished ? 'Terminé' : `${curMin}’`}
                          </span>
                          {scoreChanged && (
                            <span className="mt-1 text-[10px] font-mono tabular-nums text-slate-400 dark:text-slate-500 whitespace-nowrap">
                              Capture {pick.homeScore}-{pick.awayScore} ({pick.minute}’)
                            </span>
                          )}
                        </div>

                        <div className="flex flex-col items-center gap-2 min-w-0">
                          <TeamCrest name={pick.awayTeam} logo={pick.awayLogo} />
                          <span className="text-sm sm:text-[15px] font-bold text-slate-900 dark:text-white leading-tight truncate max-w-full">
                            {pick.awayTeam}
                          </span>
                        </div>
                      </button>

                      {/* Bottom Recessed Prediction / VIP Lock Bar */}
                      {isLocked ? (
                        <button
                          type="button"
                          onClick={() => onUnlockVipScroll?.()}
                          className="w-full min-h-[48px] rounded-xl border border-slate-200 dark:border-white/10 bg-white/85 dark:bg-[#081523]/90 hover:border-cyan-400/50 transition-colors px-4 py-3 flex items-center justify-center gap-2.5 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400/60"
                        >
                          <span
                            aria-hidden="true"
                            className="h-3.5 w-16 sm:w-20 rounded-full bg-slate-300/80 dark:bg-slate-400/45 blur-[4px] select-none shrink-0"
                          />
                          <span className="inline-flex items-center gap-1.5 text-xs sm:text-sm font-semibold text-cyan-700 dark:text-cyan-400 whitespace-nowrap truncate">
                            <Lock className="w-4 h-4 shrink-0" aria-hidden="true" />
                            <span>Prono réservé aux membres VIP</span>
                          </span>
                        </button>
                      ) : (
                        <>
                          <button
                            type="button"
                            onClick={() => openLivePick(pick)}
                            className="w-full min-h-[48px] rounded-xl border border-emerald-200/80 dark:border-emerald-500/25 bg-white/95 dark:bg-[#081523]/90 hover:border-emerald-400/60 transition-colors px-3.5 py-2.5 flex items-center justify-between gap-3 text-left cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400/60"
                          >
                            <div className="min-w-0">
                              <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400 truncate">
                                {pick.marketLabel}
                              </p>
                              <p className="text-sm font-bold text-slate-900 dark:text-white leading-snug truncate">
                                {pick.selection}
                              </p>
                            </div>
                            <div className="flex items-center gap-3 shrink-0">
                              <span className="text-xs font-mono tabular-nums font-semibold text-slate-500 dark:text-slate-400">
                                {confidence}%
                              </span>
                              <span className="font-mono tabular-nums text-base font-extrabold text-emerald-600 dark:text-emerald-400 leading-none">
                                {pick.odds?.toFixed(2)}
                              </span>
                            </div>
                          </button>
                          {pick.analysisSummary && (
                            <p className="text-[11px] text-slate-600 dark:text-slate-300 leading-relaxed px-0.5">
                              {pick.analysisSummary}
                            </p>
                          )}
                        </>
                      )}
                    </article>
                  );
                })}
              </div>
            )}
          </>
        )}

        {/* HISTORIQUE TEMPS RÉEL TAB */}
        {viewMode === 'history' && (
          <div className="space-y-4">
            {/* Compact KPI Summary */}
            <div className="grid grid-cols-3 sm:grid-cols-5 gap-2">
              <div className="rounded-xl border border-slate-200/80 dark:border-white/10 bg-[#F8FAFF] dark:bg-[#071124] p-2.5 text-center">
                <p className="text-[10px] font-medium text-slate-500 dark:text-slate-400">Total</p>
                <p className="mt-0.5 font-mono tabular-nums text-base font-bold text-slate-900 dark:text-white">
                  {historyData?.summary.total ?? 0}
                </p>
              </div>
              <div className="rounded-xl border border-emerald-200/70 dark:border-emerald-500/25 bg-emerald-50/70 dark:bg-emerald-500/10 p-2.5 text-center">
                <p className="text-[10px] font-medium text-emerald-700 dark:text-emerald-300">Gagnés</p>
                <p className="mt-0.5 font-mono tabular-nums text-base font-bold text-emerald-700 dark:text-emerald-300">
                  {historyData?.summary.won ?? 0}
                </p>
              </div>
              <div className="rounded-xl border border-rose-200/70 dark:border-rose-500/25 bg-rose-50/70 dark:bg-rose-500/10 p-2.5 text-center">
                <p className="text-[10px] font-medium text-rose-700 dark:text-rose-300">Perdus</p>
                <p className="mt-0.5 font-mono tabular-nums text-base font-bold text-rose-700 dark:text-rose-300">
                  {historyData?.summary.lost ?? 0}
                </p>
              </div>
              <div className="rounded-xl border border-sky-200/70 dark:border-sky-500/25 bg-sky-50/70 dark:bg-sky-500/10 p-2.5 text-center">
                <p className="text-[10px] font-medium text-sky-700 dark:text-sky-300">En cours</p>
                <p className="mt-0.5 font-mono tabular-nums text-base font-bold text-sky-700 dark:text-sky-300">
                  {historyData?.summary.pending ?? 0}
                </p>
              </div>
              <div className="col-span-2 sm:col-span-1 rounded-xl border border-slate-200/80 dark:border-white/10 bg-[#F8FAFF] dark:bg-[#071124] p-2.5 text-center">
                <p className="text-[10px] font-medium text-slate-500 dark:text-slate-400">Réussite</p>
                <p className="mt-0.5 font-mono tabular-nums text-base font-bold text-emerald-600 dark:text-emerald-400">
                  {historyData?.summary.winRate !== null && historyData?.summary.winRate !== undefined
                    ? `${historyData.summary.winRate}%`
                    : '—'}
                </p>
              </div>
            </div>

            {historyError && (
              <div className="flex items-center justify-between gap-3 rounded-xl border border-rose-300 dark:border-rose-500/35 bg-rose-50 dark:bg-rose-500/10 px-4 py-3 text-xs text-rose-800 dark:text-rose-200">
                <span className="truncate">{historyError}</span>
                <button
                  type="button"
                  onClick={() => void loadHistory(false)}
                  className="px-2.5 py-1 rounded-md bg-rose-600 text-white font-semibold shrink-0 cursor-pointer"
                >
                  Réessayer
                </button>
              </div>
            )}

            {historyLoading && !historyData && (
              <div className="space-y-2.5">
                {[0, 1].map((i) => (
                  <div
                    key={i}
                    className="h-24 rounded-2xl border border-slate-200 dark:border-white/10 bg-[#F4F8FF] dark:bg-[#0D1E2E] animate-pulse"
                  />
                ))}
              </div>
            )}

            {!historyLoading && (historyData?.entries.length ?? 0) === 0 && (
              <div className="rounded-2xl border border-dashed border-emerald-200 dark:border-emerald-500/25 bg-[#F4FBF7] dark:bg-[#071620] px-4 py-10 text-center space-y-1.5">
                <p className="text-sm font-semibold text-slate-900 dark:text-white">
                  Historique en cours d’enregistrement
                </p>
                <p className="text-xs text-slate-500 dark:text-slate-400 max-w-md mx-auto">
                  Chaque signal live réel verrouillé (cote ≥ {minOdds.toFixed(2)}) est archivé automatiquement ici avec son score et son résultat final en temps réel.
                </p>
              </div>
            )}

            {(historyData?.entries.length ?? 0) > 0 && (
              <div className="space-y-2.5">
                {historyData?.entries.map((entry) => {
                  const curHome = entry.liveHomeScore ?? entry.homeScore;
                  const curAway = entry.liveAwayScore ?? entry.awayScore;
                  const curMin = entry.liveMinute ?? entry.minute;
                  const displayScore = entry.finalScore
                    ? entry.finalScore.replace('-', ' - ')
                    : `${curHome} - ${curAway}`;
                  const isLocked = entry.locked || !entry.selection || entry.odds === null;

                  return (
                    <article
                      key={`${entry.slotKey}-${entry.matchId}`}
                      className="rounded-2xl border border-slate-200/90 dark:border-white/10 bg-[#F4F8FF] dark:bg-[#0D1E2E] p-3.5 sm:p-4 space-y-3"
                    >
                      <div className="flex items-center justify-between gap-2 text-[11px] text-slate-500 dark:text-slate-400">
                        <span className="truncate font-medium">
                          {formatDateTimeShort(entry.capturedAt)} · {entry.league}
                        </span>
                        <OutcomeBadge outcome={entry.outcome} />
                      </div>

                      <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-2 sm:gap-3">
                        <div className="flex items-center gap-2 min-w-0">
                          <TeamCrest name={entry.homeTeam} logo={entry.homeLogo} size="sm" />
                          <span className="text-xs sm:text-sm font-bold text-slate-900 dark:text-white truncate">
                            {entry.homeTeam}
                          </span>
                        </div>

                        <div className="flex flex-col items-center shrink-0 px-1">
                          <span className="font-mono tabular-nums text-sm sm:text-base font-extrabold text-slate-900 dark:text-white leading-none">
                            {displayScore}
                          </span>
                          <span className="mt-1 text-[10px] font-mono tabular-nums text-emerald-600 dark:text-emerald-400 leading-none">
                            {entry.outcome === 'pending' && entry.matchStatus !== 'finished'
                              ? `${curMin}’`
                              : 'FT'}
                          </span>
                        </div>

                        <div className="flex items-center justify-end gap-2 min-w-0 text-right">
                          <span className="text-xs sm:text-sm font-bold text-slate-900 dark:text-white truncate">
                            {entry.awayTeam}
                          </span>
                          <TeamCrest name={entry.awayTeam} logo={entry.awayLogo} size="sm" />
                        </div>
                      </div>

                      {isLocked ? (
                        <button
                          type="button"
                          onClick={() => onUnlockVipScroll?.()}
                          className="w-full rounded-xl border border-slate-200 dark:border-white/10 bg-white/85 dark:bg-[#081523]/90 px-3 py-2 flex items-center justify-center gap-2 text-xs font-semibold text-cyan-700 dark:text-cyan-400 cursor-pointer"
                        >
                          <Lock className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                          <span>Prono en cours réservé aux membres VIP</span>
                        </button>
                      ) : (
                        <div className="rounded-xl border border-slate-200/80 dark:border-white/10 bg-white/90 dark:bg-[#081523]/90 px-3 py-2 flex items-center justify-between gap-2">
                          <div className="min-w-0">
                            <p className="text-[10px] text-slate-500 dark:text-slate-400 truncate">
                              {entry.marketLabel} · Capture {entry.homeScore}-{entry.awayScore} ({entry.minute}’)
                            </p>
                            <p className="text-xs sm:text-sm font-bold text-slate-900 dark:text-white truncate">
                              {entry.selection}
                            </p>
                          </div>
                          <span className="font-mono tabular-nums text-sm sm:text-base font-extrabold text-emerald-600 dark:text-emerald-400 shrink-0">
                            {entry.odds?.toFixed(2)}
                          </span>
                        </div>
                      )}
                    </article>
                  );
                })}
              </div>
            )}
          </div>
        )}
      </section>

      {/* Gratuit Match (3 matchs / jour, figés 24h) */}
      <FreeDailyPicksSection
        data={freeData}
        loading={freeLoading}
        onOpenPick={(pick, autoAnalyze) => onOpenFreePick?.(pick, autoAnalyze)}
      />

      <UserReviewsSection apiHeaders={apiHeaders} isAdmin={isAdmin} />
    </div>
  );
}
