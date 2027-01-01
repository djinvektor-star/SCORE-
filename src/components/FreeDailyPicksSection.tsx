import { useEffect, useState } from 'react';
import { Lock } from 'lucide-react';
import { formatKickoffTime } from '../types/liveFeed';
import type { FreeDailyPickItem, FreeDailyPicksApiResponse } from '../types/radarMatch';
import { TeamLogo } from './TeamLogo';

interface FreeDailyPicksSectionProps {
  data: FreeDailyPicksApiResponse | null;
  loading: boolean;
  onRefresh?: () => void;
  onOpenPick: (pick: FreeDailyPickItem, autoAnalyze: boolean) => void;
}

function formatCenterTime(pick: FreeDailyPickItem): string {
  if (pick.isLive) {
    return pick.currentScore || pick.minuteText || 'LIVE';
  }
  const { timeLabel } = formatKickoffTime(pick.kickoffUnix ?? undefined);
  return timeLabel !== '—' ? timeLabel : '--:--';
}

function getNextDailyResetInfo(nowMs: number): { countdown: string; resetTimeLabel: string } {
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
  const resetDate = new Date(nextMidnightUtcMs);
  const resetTimeLabel = resetDate.toLocaleTimeString('fr-FR', {
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  });
  return { countdown, resetTimeLabel };
}

export function FreeDailyPicksSection({
  data,
  loading,
  onOpenPick,
}: FreeDailyPicksSectionProps) {
  const [nowMs, setNowMs] = useState(() => Date.now());

  useEffect(() => {
    const id = window.setInterval(() => {
      setNowMs(Date.now());
    }, 1000);
    return () => window.clearInterval(id);
  }, []);

  const picks: FreeDailyPickItem[] = [
    ...(data?.footballPicks ?? []),
    ...(data?.basketballPick ? [data.basketballPick] : []),
  ].slice(0, 3);

  const { countdown, resetTimeLabel } = getNextDailyResetInfo(nowMs);

  return (
    <section
      aria-labelledby="free-daily-heading"
      className="rounded-2xl border border-blue-200 dark:border-white/10 bg-white dark:bg-[#0B172E] p-4 sm:p-6 shadow-xs space-y-4"
    >
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <div className="space-y-0.5 min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <h2
              id="free-daily-heading"
              className="font-display text-lg sm:text-xl font-bold tracking-tight text-slate-900 dark:text-white"
            >
              Gratuit Match
            </h2>
            <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-700 dark:text-emerald-400">
              <Lock className="w-3 h-3 shrink-0" aria-hidden="true" />
              <span>Figés jusqu’à {resetTimeLabel}</span>
            </span>
          </div>
          <p className="text-xs text-slate-600 dark:text-slate-400">
            3 matchs gratuits par jour (2 Football · 1 Basketball) · Renouvellement automatique chaque jour à {resetTimeLabel}.
          </p>
        </div>

        <span className="text-[11px] font-mono tabular-nums font-semibold text-slate-700 dark:text-slate-200 shrink-0">
          Prochains matchs dans {countdown} (à {resetTimeLabel})
        </span>
      </div>

      {loading && picks.length === 0 ? (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3 sm:gap-4">
          {[0, 1, 2].map((idx) => (
            <div
              key={idx}
              className="h-40 rounded-[22px] border border-slate-200 dark:border-white/10 bg-[#F4F8FF] dark:bg-[#0D1E2E] animate-pulse p-5"
            />
          ))}
        </div>
      ) : picks.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-blue-200 dark:border-white/15 bg-[#F4F8FF] dark:bg-[#0D1E2E] px-4 py-8 text-center text-xs text-slate-600 dark:text-slate-300">
          Sélection gratuite de 3 matchs en cours de préparation.
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3 sm:gap-4">
          {picks.map((pick) => (
            <article
              key={`${pick.sportId}:${pick.matchId}`}
              className="rounded-[22px] border border-slate-200/90 dark:border-white/10 bg-[#F4F8FF] dark:bg-[#0D1E2E] hover:border-blue-300 dark:hover:border-cyan-400/35 transition-colors p-4 sm:p-5 flex flex-col gap-4"
            >
              {/* Centered Matchup Row: Logo + Name | VS + Time | Logo + Name */}
              <button
                type="button"
                onClick={() => onOpenPick(pick, false)}
                className="grid grid-cols-[1fr_auto_1fr] items-center gap-2 w-full text-center cursor-pointer rounded-xl py-1 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400/60"
              >
                <div className="flex flex-col items-center gap-2 min-w-0">
                  <TeamLogo
                    name={pick.homeTeam}
                    images={pick.homeImages}
                    directUrl={pick.homeLogo}
                    size="md"
                  />
                  <span className="text-sm font-bold text-slate-900 dark:text-white leading-tight truncate max-w-full">
                    {pick.homeTeam}
                  </span>
                </div>

                <div className="flex flex-col items-center justify-center px-1 shrink-0">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400 dark:text-slate-400">
                    VS
                  </span>
                  <span className="mt-1 font-mono tabular-nums text-base sm:text-lg font-extrabold text-emerald-600 dark:text-emerald-400 leading-none">
                    {formatCenterTime(pick)}
                  </span>
                </div>

                <div className="flex flex-col items-center gap-2 min-w-0">
                  <TeamLogo
                    name={pick.awayTeam}
                    images={pick.awayImages}
                    directUrl={pick.awayLogo}
                    size="md"
                  />
                  <span className="text-sm font-bold text-slate-900 dark:text-white leading-tight truncate max-w-full">
                    {pick.awayTeam}
                  </span>
                </div>
              </button>

              {/* Bottom Recessed Pick Bar */}
              <button
                type="button"
                onClick={() => onOpenPick(pick, false)}
                className="w-full min-h-[48px] rounded-xl border border-slate-200 dark:border-white/10 bg-white/90 dark:bg-[#081523]/90 hover:border-cyan-400/45 transition-colors px-3.5 py-2.5 flex items-center justify-between gap-3 text-left cursor-pointer"
              >
                <div className="min-w-0">
                  <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400 truncate">
                    {pick.sportLabel} · {pick.marketCategory}
                  </p>
                  <p className="text-sm font-bold text-slate-900 dark:text-white leading-snug truncate">
                    {pick.selection}
                  </p>
                </div>
                <div className="flex items-center gap-2.5 shrink-0">
                  <span className="text-xs font-mono tabular-nums font-semibold text-slate-500 dark:text-slate-400">
                    {pick.confidence}%
                  </span>
                  <span className="font-mono tabular-nums text-base font-extrabold text-emerald-600 dark:text-emerald-400 leading-none">
                    {pick.odds.toFixed(2)}
                  </span>
                </div>
              </button>
            </article>
          ))}
        </div>
      )}
    </section>
  );
}
