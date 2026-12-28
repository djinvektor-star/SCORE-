import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  Calendar,
  Clock,
  Lock,
  RefreshCw,
  Sparkles,
  Star,
} from 'lucide-react';
import { UserReviewsSection } from './UserReviewsSection';
import type {
  FreeDailyPickItem,
  FreeDailyPicksApiResponse,
  VipEliteDailyApiResponse,
  VipHistoryApiResponse,
} from '../types/radarMatch';

type RadarMarketFamily =
  | '1x2'
  | 'total_ft'
  | 'total_1h'
  | 'total_2h'
  | 'team1_total'
  | 'team2_total'
  | 'any_team_15';

interface RadarDailyPick {
  matchId: number;
  fixtureKey: string;
  countryId: string;
  country: string;
  countryCode: string;
  league: string;
  champId: number;
  homeTeam: string;
  awayTeam: string;
  homeLogo: string | null;
  awayLogo: string | null;
  kickoffUnix: number;
  kickoffIso: string;
  marketFamily: RadarMarketFamily;
  marketLabel: string;
  selection: string | null;
  odds: number | null;
  impliedProbability: number | null;
  radarConfidence: number | null;
  radarReason: string | null;
  riskLevel: 'faible' | 'modéré' | 'élevé';
  verifiedOptionsCount: number;
  verifiedMarketLabels: string[];
  locked: boolean;
}

interface RadarDailyResponse {
  version: number;
  dateKey: string;
  status: 'ready' | 'no_matches_today';
  generatedAt: string;
  lockedForDay: boolean;
  cached: boolean;
  maxPicks: number;
  authorizedCountriesCount: number;
  authorizedCountries: Array<{
    id: string;
    country: string;
    shortLabel: string;
    countryCode: string;
  }>;
  matchedLeagues: string[];
  totalFixturesFoundToday: number;
  totalOptionsVerified: number;
  excludedUnverifiedMarkets: string[];
  shortfallNote: string | null;
  isVip: boolean;
  isAdmin: boolean;
  picks: RadarDailyPick[];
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


function formatKickoffTime(unixSec: number): string {
  try {
    return new Intl.DateTimeFormat('fr-FR', {
      hour: '2-digit',
      minute: '2-digit',
    }).format(new Date(unixSec * 1000));
  } catch {
    return '--:--';
  }
}

function formatCheckedAt(iso: string): string {
  try {
    return new Intl.DateTimeFormat('fr-FR', {
      hour: '2-digit',
      minute: '2-digit',
    }).format(new Date(iso));
  } catch {
    return '--:--';
  }
}

function formatDateFr(dateKey: string): string {
  try {
    const dt = new Date(`${dateKey}T12:00:00Z`);
    return new Intl.DateTimeFormat('fr-FR', {
      day: '2-digit',
      month: 'long',
    }).format(dt);
  } catch {
    return dateKey;
  }
}

function TeamCrest({ name, logo }: { name: string; logo: string | null }) {
  const [failed, setFailed] = useState(false);
  const initials = (name || '?')
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? '')
    .join('') || '?';

  if (logo && !failed) {
    return (
      <img
        src={logo}
        alt={name}
        referrerPolicy="no-referrer"
        onError={() => setFailed(true)}
        className="w-11 h-11 sm:w-12 sm:h-12 object-contain shrink-0 select-none"
      />
    );
  }

  return (
    <div
      aria-hidden="true"
      className="w-11 h-11 sm:w-12 sm:h-12 rounded-xl bg-blue-50 dark:bg-[#13293F] border border-blue-200 dark:border-white/10 flex items-center justify-center text-sm font-bold text-blue-700 dark:text-sky-300 shrink-0"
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

export function VipDailyPackSection({
  apiHeaders = {},
  isVip = false,
  isAdmin = false,
  onUnlockVipScroll,
  onOpenFreePick,
}: VipDailyPackSectionProps) {
  const [data, setData] = useState<RadarDailyResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [selectedFamily, setSelectedFamily] = useState<string>('all');
  const [dayView, setDayView] = useState<'today' | 'tomorrow'>('today');

  const headersSignature = useMemo(() => JSON.stringify(apiHeaders), [apiHeaders]);

  const loadRadarDaily = useCallback(
    async (targetDay: 'today' | 'tomorrow' = dayView) => {
      setLoading(true);
      setError(null);
      try {
        const parsedHeaders = JSON.parse(headersSignature) as Record<string, string>;
        const qs = targetDay === 'tomorrow' ? '?day=tomorrow' : '';
        const res = await fetch(`/api/vip-elite/radar-daily${qs}`, {
          headers: parsedHeaders,
        });
        const json = (await res.json()) as RadarDailyResponse & { error?: string };
        if (!res.ok) {
          throw new Error(json.error || 'Impossible de charger l’analyse Radar VIP Élite.');
        }
        setData(json);
      } catch (err) {
        setError(
          err instanceof Error ? err.message : 'Erreur réseau lors du chargement VIP Élite.'
        );
      } finally {
        setLoading(false);
      }
    },
    [headersSignature, dayView]
  );

  useEffect(() => {
    setSelectedFamily('all');
    void loadRadarDaily(dayView);
  }, [loadRadarDaily, dayView, isVip, isAdmin]);

  const handleAdminRefresh = async () => {
    if (!isAdmin || refreshing) return;
    setRefreshing(true);
    setError(null);
    try {
      const parsedHeaders = JSON.parse(headersSignature) as Record<string, string>;
      const qs = dayView === 'tomorrow' ? '?day=tomorrow' : '';
      const res = await fetch(`/api/admin/vip-elite/radar-refresh${qs}`, {
        method: 'POST',
        headers: {
          ...parsedHeaders,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ day: dayView }),
      });
      const json = (await res.json()) as RadarDailyResponse & { error?: string };
      if (!res.ok) {
        throw new Error(json.error || 'Actualisation impossible.');
      }
      setData(json);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Échec de l’actualisation.');
    } finally {
      setRefreshing(false);
    }
  };

  const marketChips = useMemo(() => {
    const picks = data?.picks ?? [];
    const counts = new Map<string, { label: string; count: number }>();
    for (const p of picks) {
      const prev = counts.get(p.marketFamily);
      counts.set(p.marketFamily, {
        label: p.marketLabel,
        count: (prev?.count ?? 0) + 1,
      });
    }
    return Array.from(counts.entries()).map(([id, info]) => ({
      id,
      label: info.label,
      count: info.count,
    }));
  }, [data?.picks]);

  const visiblePicks = useMemo(() => {
    const picks = data?.picks ?? [];
    if (selectedFamily === 'all') return picks;
    return picks.filter((p) => p.marketFamily === selectedFamily);
  }, [data?.picks, selectedFamily]);

  const openMatchPrediction = useCallback(
    (pick: RadarDailyPick) => {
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
          kickoffUnix: pick.kickoffUnix,
          isLive: false,
          marketCategory: pick.marketLabel,
          selection: pick.selection ?? pick.marketLabel,
          odds: pick.odds ?? 1,
          confidence: pick.radarConfidence ?? 60,
          rationale: pick.radarReason ?? '',
        },
        false
      );
    },
    [isVip, isAdmin, onOpenFreePick, onUnlockVipScroll]
  );

  const maxPicks = data?.maxPicks ?? 10;
  const pickCount = data?.picks.length ?? 0;
  const countriesCount = data?.authorizedCountriesCount ?? 16;

  return (
    <section className="bg-white dark:bg-[#0B172E] border border-blue-200 dark:border-blue-500/30 rounded-2xl p-4 sm:p-6 space-y-5 shadow-xs">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div className="flex items-start gap-2.5 min-w-0">
          <div className="w-9 h-9 rounded-xl bg-amber-500/15 border border-amber-400/40 flex items-center justify-center shrink-0">
            <Star className="w-5 h-5 text-amber-500 dark:text-amber-400" aria-hidden="true" />
          </div>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="font-display text-xl font-bold text-slate-900 dark:text-white tracking-tight">
                VIP Élite
              </h1>
              <span className="inline-flex items-center gap-1 px-2 py-0.5 text-[11px] font-semibold rounded-md bg-blue-500/10 text-blue-700 dark:text-sky-300 border border-blue-500/25">
                <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
                Radar
              </span>
            </div>
            <p className="text-xs text-slate-600 dark:text-slate-300 mt-0.5">
              Analyse Radar · {maxPicks} matchs/jour max
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {data?.generatedAt && (
            <span className="inline-flex items-center gap-1 text-[11px] text-slate-500 dark:text-slate-400 font-mono tabular-nums">
              <Clock className="w-3.5 h-3.5" aria-hidden="true" />
              {formatDateFr(data.dateKey)} · {formatCheckedAt(data.generatedAt)}
            </span>
          )}
          {isAdmin && (
            <button
              type="button"
              onClick={() => void handleAdminRefresh()}
              disabled={refreshing || loading}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-amber-500 hover:bg-amber-400 disabled:opacity-60 text-slate-950 transition-colors cursor-pointer"
            >
              <RefreshCw
                className={`w-3.5 h-3.5 ${refreshing ? 'animate-spin' : ''}`}
                aria-hidden="true"
              />
              {refreshing ? 'Analyse…' : 'Actualiser'}
            </button>
          )}
          <div
            role="group"
            aria-label="Jour d'analyse Radar"
            className="inline-flex items-center rounded-lg border border-blue-200 dark:border-blue-500/30 bg-[#EFF5FF] dark:bg-[#0F203D] p-0.5"
          >
            <button
              type="button"
              onClick={() => setDayView('today')}
              aria-pressed={dayView === 'today'}
              className={`px-2.5 py-1 rounded-md text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                dayView === 'today'
                  ? 'bg-blue-600 dark:bg-blue-500 text-white shadow-xs'
                  : 'text-slate-700 dark:text-slate-300 hover:text-blue-700 dark:hover:text-sky-300'
              }`}
            >
              Aujourd’hui
            </button>
            <button
              type="button"
              onClick={() => setDayView('tomorrow')}
              aria-pressed={dayView === 'tomorrow'}
              className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                dayView === 'tomorrow'
                  ? 'bg-blue-600 dark:bg-blue-500 text-white shadow-xs'
                  : 'text-slate-700 dark:text-slate-300 hover:text-blue-700 dark:hover:text-sky-300'
              }`}
            >
              <Calendar className="w-3.5 h-3.5" aria-hidden="true" />
              Demain
            </button>
          </div>
        </div>
      </div>

      {/* 2-Card KPI Strip */}
      <div className="grid grid-cols-2 gap-2.5 sm:gap-3">
        <div className="rounded-xl border border-blue-100 dark:border-blue-500/20 bg-[#F8FAFF] dark:bg-[#071124] p-3">
          <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
            {dayView === 'tomorrow' ? 'Matchs de demain' : 'Matchs du jour'}
          </p>
          <p className="mt-1 font-display text-lg font-bold text-slate-900 dark:text-white font-mono tabular-nums">
            {loading ? '—' : `${pickCount} / ${maxPicks}`}
          </p>
        </div>
        <div className="rounded-xl border border-blue-100 dark:border-blue-500/20 bg-[#F8FAFF] dark:bg-[#071124] p-3">
          <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
            Championnats
          </p>
          <p className="mt-1 font-display text-lg font-bold text-amber-600 dark:text-amber-400 font-mono tabular-nums">
            {countriesCount} pays
          </p>
        </div>
      </div>

      {/* Market Filter Chips */}
      {marketChips.length > 1 && (
        <div className="flex items-center gap-1.5 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden pb-0.5">
          <button
            type="button"
            onClick={() => setSelectedFamily('all')}
            aria-pressed={selectedFamily === 'all'}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 border transition-colors cursor-pointer ${
              selectedFamily === 'all'
                ? 'bg-blue-600 dark:bg-blue-500 text-white border-blue-600 dark:border-blue-500'
                : 'bg-[#EFF5FF] dark:bg-[#0F203D] text-slate-700 dark:text-slate-300 border-blue-200 dark:border-blue-500/25'
            }`}
          >
            Tous ({pickCount})
          </button>
          {marketChips.map((chip) => {
            const active = selectedFamily === chip.id;
            return (
              <button
                key={chip.id}
                type="button"
                onClick={() => setSelectedFamily(active ? 'all' : chip.id)}
                aria-pressed={active}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 border transition-colors cursor-pointer ${
                  active
                    ? 'bg-amber-500 text-slate-950 border-amber-500'
                    : 'bg-white dark:bg-[#0B172E] text-slate-700 dark:text-slate-300 border-blue-100 dark:border-blue-500/20 hover:bg-blue-50 dark:hover:bg-blue-500/10'
                }`}
              >
                {chip.label} ({chip.count})
              </button>
            );
          })}
        </div>
      )}

      {/* Error State */}
      {error && (
        <div className="flex items-center justify-between gap-3 rounded-xl border border-rose-300 dark:border-rose-500/35 bg-rose-50 dark:bg-rose-500/10 px-4 py-3 text-xs text-rose-800 dark:text-rose-200">
          <div className="flex items-center gap-2 min-w-0">
            <AlertCircle className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span className="truncate">{error}</span>
          </div>
          <button
            type="button"
            onClick={() => void loadRadarDaily()}
            className="px-2.5 py-1 rounded-md bg-rose-600 text-white font-semibold shrink-0 cursor-pointer"
          >
            Réessayer
          </button>
        </div>
      )}

      {/* Loading Skeleton */}
      {loading && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3 sm:gap-4">
          {[0, 1, 2, 3].map((idx) => (
            <div
              key={idx}
              className="h-40 rounded-[22px] border border-slate-200 dark:border-white/10 bg-[#F4F8FF] dark:bg-[#0D1E2E] animate-pulse p-5"
            />
          ))}
        </div>
      )}

      {/* Empty State */}
      {!loading && !error && visiblePicks.length === 0 && (
        <div className="rounded-2xl border border-dashed border-blue-200 dark:border-blue-500/25 bg-[#F8FAFF] dark:bg-[#071124] px-4 py-10 text-center space-y-1.5">
          <p className="text-sm font-semibold text-slate-900 dark:text-white">
            {dayView === 'tomorrow'
              ? 'Aucun match qualifié pour demain'
              : 'Aucun match qualifié pour aujourd’hui'}
          </p>
          <p className="text-xs text-slate-500 dark:text-slate-400 max-w-md mx-auto">
            Analyse Radar automatique toutes les 24h sur les {countriesCount} pays sélectionnés.
          </p>
        </div>
      )}

      {/* Daily Match Cards (Model Layout) */}
      {!loading && visiblePicks.length > 0 && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3 sm:gap-4">
          {visiblePicks.map((pick) => {
            const isLocked = pick.locked || !pick.selection || pick.odds === null;
            const confidence = pick.radarConfidence ?? 0;

            return (
              <article
                key={pick.matchId}
                className="rounded-[22px] border border-slate-200/90 dark:border-white/10 bg-[#F4F8FF] dark:bg-[#0D1E2E] hover:border-blue-300 dark:hover:border-cyan-400/35 transition-colors p-4 sm:p-5 flex flex-col gap-4"
              >
                {/* Centered Matchup Row: Logo + Name | VS + Time | Logo + Name */}
                <button
                  type="button"
                  onClick={() => openMatchPrediction(pick)}
                  aria-label={`${pick.homeTeam} vs ${pick.awayTeam} à ${formatKickoffTime(pick.kickoffUnix)}`}
                  className="grid grid-cols-[1fr_auto_1fr] items-center gap-2 sm:gap-4 w-full text-center cursor-pointer rounded-xl py-1 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400/60"
                >
                  <div className="flex flex-col items-center gap-2 min-w-0">
                    <TeamCrest name={pick.homeTeam} logo={pick.homeLogo} />
                    <span className="text-sm sm:text-[15px] font-bold text-slate-900 dark:text-white leading-tight truncate max-w-full">
                      {pick.homeTeam}
                    </span>
                  </div>

                  <div className="flex flex-col items-center justify-center px-1 shrink-0">
                    <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400 dark:text-slate-400">
                      VS
                    </span>
                    <span className="mt-1 font-mono tabular-nums text-base sm:text-lg font-extrabold text-emerald-600 dark:text-emerald-400 leading-none">
                      {formatKickoffTime(pick.kickoffUnix)}
                    </span>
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
                  <button
                    type="button"
                    onClick={() => openMatchPrediction(pick)}
                    className="w-full min-h-[48px] rounded-xl border border-slate-200 dark:border-white/10 bg-white/90 dark:bg-[#081523]/90 hover:border-cyan-400/45 transition-colors px-3.5 py-2.5 flex items-center justify-between gap-3 text-left cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400/60"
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
                )}
              </article>
            );
          })}
        </div>
      )}

      <UserReviewsSection apiHeaders={apiHeaders} isAdmin={isAdmin} />
    </section>
  );
}
