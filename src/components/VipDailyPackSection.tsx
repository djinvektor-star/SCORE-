import { Radio, Star } from 'lucide-react';
import { LiveSignauxView } from './LiveSignauxView';
import { UserReviewsSection } from './UserReviewsSection';
import type {
  FreeDailyPickItem,
  FreeDailyPicksApiResponse,
  VipEliteDailyApiResponse,
  VipHistoryApiResponse,
} from '../types/radarMatch';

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

export function VipDailyPackSection({
  apiHeaders = {},
  isVip = false,
  isAdmin = false,
  onUnlockVipScroll,
}: VipDailyPackSectionProps) {
  return (
    <section className="bg-white dark:bg-[#0B172E] border border-blue-200 dark:border-blue-500/30 rounded-2xl p-4 sm:p-6 space-y-5 shadow-xs">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="space-y-1">
          <div className="flex items-center gap-2.5">
            <Star
              className="w-5 h-5 text-amber-500 dark:text-amber-400 shrink-0"
              aria-hidden="true"
            />
            <h1 className="font-display text-xl font-bold text-slate-900 dark:text-white tracking-tight">
              VIP Élite
            </h1>
          </div>
          <p className="text-xs text-slate-600 dark:text-slate-400">
            Signaux en direct · 1 Heure / 1 Match vérifié 1xBet
          </p>
        </div>

        <span className="min-h-[34px] px-3 py-1.5 text-[11px] font-bold rounded-xl border bg-rose-600 border-rose-500 text-white shadow-sm inline-flex items-center gap-1.5 whitespace-nowrap shrink-0">
          <Radio className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
          <span>Live Signaux</span>
        </span>
      </div>

      {/* Real-time 1h / 1-match Live Signaux (Aujourd'hui, Demain, Historique pré-match supprimés) */}
      <LiveSignauxView
        apiHeaders={apiHeaders}
        isVip={isVip}
        onUnlockVipScroll={onUnlockVipScroll}
      />

      <UserReviewsSection apiHeaders={apiHeaders} isAdmin={isAdmin} />
    </section>
  );
}
