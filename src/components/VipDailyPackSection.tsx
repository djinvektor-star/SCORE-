import { DailyMatchHistorySection } from './DailyMatchHistorySection';
import { FreeDailyPicksSection } from './FreeDailyPicksSection';
import { UserReviewsSection } from './UserReviewsSection';
import { VipEliteDailyTotalsSection } from './VipEliteDailyTotalsSection';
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
  freeData = null,
  freeLoading = false,
  onOpenFreePick,
}: VipDailyPackSectionProps) {
  return (
    <div className="space-y-5">
      {/* VIP Élite : 3 Basketball (Total points) + 4 Football (Total buts), analysés 1 seule fois et figés 24h */}
      <VipEliteDailyTotalsSection
        apiHeaders={apiHeaders}
        isVip={isVip}
        isAdmin={isAdmin}
        onUnlockVipScroll={onUnlockVipScroll}
        onOpenPick={(pick, autoAnalyze) => onOpenFreePick?.(pick, autoAnalyze)}
      />

      {/* Gratuit Match (3 matchs / jour, figés 24h) */}
      <FreeDailyPicksSection
        data={freeData}
        loading={freeLoading}
        onOpenPick={(pick, autoAnalyze) => onOpenFreePick?.(pick, autoAnalyze)}
      />

      {/* Historique automatique en temps réel des matchs terminés (VIP Élite & Gratuit : Gagné / Perdu) */}
      <DailyMatchHistorySection />

      <UserReviewsSection apiHeaders={apiHeaders} isAdmin={isAdmin} />
    </div>
  );
}
