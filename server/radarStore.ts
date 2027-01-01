import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { validateAndNormalizePhone, validatePhoneLabel } from '../shared/phoneValidation.ts';
import { VIP_ELITE_DAILY_ARCHIVE } from './data/vipEliteDailyArchive.ts';
import type { DetectedSignal } from './signalEngine.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const PROJECT_ROOT = path.resolve(__dirname, '..');
const DATA_DIR = process.env.VERCEL
  ? '/tmp/radar-match-data'
  : path.join(PROJECT_ROOT, '.data');
const STORE_PATH = path.join(DATA_DIR, 'radar-store.json');

// Precomputed SHA-256 hash of bootstrap VIP code (plaintext never stored in source)
const BOOTSTRAP_VIP_HASH = 'd337bde6343733633452a61f001854d3c4a5f5b0c76ce9c23a6dfcd8f5a36905';
// Precomputed SHA-256 hash of bootstrap admin phone credentials (plaintext never stored in source)
const ADMIN_PHONE_CRED_HASH = 'bcbf90a570b93e19caaef07363a66dc5919120bc0beff4c62eb27ea40a26f688';

export const ADMIN_EMAILS = new Set([
  'djinphassa7@gmail.com',
  'djinvektor@gmail.com',
]);

export const ADMIN_PHONE_KEY = '+223:96158059';
export const ADMIN_PHONE_UID = 'phone-admin-22396158059';

export function isProtectedAdminIdentity(
  subjectId?: string | null,
  phoneKey?: string | null,
  email?: string | null
): boolean {
  if (phoneKey && phoneKey === ADMIN_PHONE_KEY) return true;
  if (email && ADMIN_EMAILS.has(email.trim().toLowerCase())) return true;
  if (!subjectId) return false;
  if (subjectId.startsWith('email:') && ADMIN_EMAILS.has(subjectId.slice(6).trim().toLowerCase())) {
    return true;
  }
  return (
    subjectId === `phone:${ADMIN_PHONE_KEY}` ||
    subjectId === `uid:${ADMIN_PHONE_UID}` ||
    subjectId === 'phone-admin:+22396158059'
  );
}

export interface VipGrantRecord {
  subjectId: string;
  plan: 'vip_premium_30d';
  active: boolean;
  expiresAtMs: number;
  source: 'code' | 'wave' | 'moov' | 'melbet' | 'admin';
  label?: string;
  updatedAt: string;
}

export interface ExtraVipCodeRecord {
  id: string;
  codeHash: string;
  displayCode?: string;
  plan?: string;
  label: string;
  note?: string;
  durationDays: number;
  active: boolean;
  maxUses: number;
  usedCount: number;
  redeemedBy?: string;
  createdBy: string;
  createdAt: string;
}

export interface UsedPaymentRefRecord {
  refKey: string;
  provider: 'wave' | 'moov' | 'melbet';
  promoCode?: string;
  reference: string;
  amountFcfa: number;
  subjectId: string;
  accountPhone?: string;
  email?: string;
  screenshotDataUrl?: string;
  secondScreenshotDataUrl?: string;
  aiVerdict: 'verified' | 'pending_review' | 'rejected';
  aiConfidence: number;
  aiSummary: string;
  detectedDate?: string | null;
  fakeDateSuspected?: boolean;
  detectedAmountFcfa?: number | null;
  detectedRecipient?: string | null;
  detectedReference?: string | null;
  status: 'en attente' | 'validé' | 'refusé' | 'désactivé';
  reviewedBy?: string;
  reviewNote?: string;
  vipExpiresAtMs?: number | null;
  createdAt: string;
  updatedAt: string;
}

export interface FreeQuotaRecord {
  dateKey?: string;
  footballMatchIds?: number[];
  basketballMatchIds?: number[];
  windowStartMs?: number;
  matchIds?: number[];
}

export interface AutoRecordedSignalRecord {
  id: string;
  matchId: number;
  sportId: number;
  sportLabel: string;
  league: string;
  homeTeam: string;
  awayTeam: string;
  homeLogo: string | null;
  awayLogo: string | null;
  marketType: string;
  prediction: string;
  exactScorePrediction: string;
  halfTimePrediction: string;
  odds: number;
  confidence: number;
  tier: 'free' | 'vip';
  status: 'active' | 'won' | 'lost' | 'cancelled';
  finalScore: string;
  kickoffUnix: number | null;
  createdAt: string;
  updatedAt: string;
  settledAt: string | null;
}

export interface SignalSlotRecord {
  slotKey: string;
  tier: 'free' | 'vip';
  sportId: number;
  windowIdx: number;
  windowStartMs: number;
  windowEndMs: number;
  signal: DetectedSignal;
  createdAt: string;
}

export interface CouponLegRecord {
  matchId: number;
  sportId: number;
  sportLabel: string;
  league: string;
  homeTeam: string;
  awayTeam: string;
  homeLogo: string | null;
  awayLogo: string | null;
  isLive: boolean;
  minuteText: string;
  currentScore: string;
  kickoffUnix: number | null;
  marketCategory: string;
  selection: string;
  odds: number;
  confidence: number;
  reason: string;
}

export interface GeneratedCouponRecord {
  id: string;
  tier: 'vip' | 'free';
  sportId: number;
  sportLabel: string;
  matchTiming?: 'both' | 'live' | 'upcoming';
  oddsLevel?: 'low' | 'medium' | 'high';
  selectedDays?: string[];
  selectedLeagues?: string[];
  analysisScore: number;
  analysisLabel: string;
  totalOdds: number;
  combinedConfidence: number;
  marketsSelected: string[];
  bookmakerCodes?: {
    xbet?: string;
    melbet?: string;
    megapari?: string;
  };
  legs: CouponLegRecord[];
  createdAt: string;
}

export interface CouponDailyQuotaRecord {
  dateKey: string;
  used: number;
}

export interface PhoneAccountRecord {
  phoneKey: string;
  countryCode: string;
  phone: string;
  pinHash: string;
  accepted18: boolean;
  vipDisabled?: boolean;
  vipDisabledReason?: string;
  vipExpiresAtMs?: number | null;
  vipSource?: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface VipDailyExactScoreMatch {
  matchId: number;
  league: string;
  homeTeam: string;
  awayTeam: string;
  homeLogo: string | null;
  awayLogo: string | null;
  kickoffUnix: number | null;
  primaryScore: string;
  primaryOdds: number;
  primaryConfidence: number;
  secondaryScore: string;
  secondaryOdds: number;
  secondaryConfidence: number;
  overallConfidence: number;
  rationale: string;
}

export interface VipDailyFirstHalfMatch {
  matchId: number;
  league: string;
  homeTeam: string;
  awayTeam: string;
  homeLogo: string | null;
  awayLogo: string | null;
  kickoffUnix: number | null;
  exactScore: string;
  altScore: string;
  odds: number;
  confidence: number;
  rationale: string;
}

export interface VipDailyMarketPick {
  pick: string;
  confidence: number;
  odds?: number;
}

export interface VipDailyTopFiveMatch {
  matchId: number;
  league: string;
  homeTeam: string;
  awayTeam: string;
  homeLogo: string | null;
  awayLogo: string | null;
  kickoffUnix: number | null;
  marketCategory: string;
  selection: string;
  odds: number;
  confidence: number;
  rationale: string;
}

export interface VipDailySafeMatch {
  matchId: number;
  league: string;
  homeTeam: string;
  awayTeam: string;
  homeLogo: string | null;
  awayLogo: string | null;
  kickoffUnix: number | null;
  marketCategory: string;
  selection: string;
  odds: number;
  confidence: number;
  rationale: string;
}

export interface VipDailyFifaMatch {
  matchId: number;
  league: string;
  homeTeam: string;
  awayTeam: string;
  homeLogo: string | null;
  awayLogo: string | null;
  kickoffUnix: number | null;
  marketCategory: string;
  selection: string;
  exactScore: string;
  odds: number;
  confidence: number;
  rationale: string;
}

export interface VipDailyPackRecord {
  packVersion: number;
  dateKey: string;
  releaseHourLabel: string;
  publishedAt: string;
  sourceCount: number;
  fifaSourceCount?: number;
  exactScoreMatches: VipDailyExactScoreMatch[];
  firstHalfExactMatches: VipDailyFirstHalfMatch[];
  topFiveMatches: VipDailyTopFiveMatch[];
  safePick: VipDailySafeMatch | null;
  fifaUpcomingMatches: VipDailyFifaMatch[];
}

export type VipHistoryCategory =
  | 'safe'
  | 'exact'
  | 'first_half'
  | 'top5'
  | 'fifa'
  | 'signal'
  | 'free'
  | 'elite'
  | 'yellow_cards'
  | 'fouls'
  | 'corners';
export type VipHistoryStatus = 'pending' | 'won' | 'lost' | 'cancelled';

export interface VipHistoryRecord {
  id: string;
  dateKey: string;
  matchId: number;
  sportId: number;
  category: VipHistoryCategory;
  categoryLabel: string;
  league: string;
  homeTeam: string;
  awayTeam: string;
  homeLogo: string | null;
  awayLogo: string | null;
  kickoffUnix: number | null;
  marketCategory: string;
  selection: string;
  secondarySelection?: string;
  odds: number;
  confidence: number;
  status: VipHistoryStatus;
  finalScore: string;
  halfTimeScore?: string;
  publishedAt: string;
  settledAt: string | null;
}

export interface FreeDailyPickRecord {
  matchId: number;
  sportId: 1 | 3;
  sportLabel: 'Football' | 'Basketball';
  league: string;
  homeTeam: string;
  awayTeam: string;
  homeLogo: string | null;
  awayLogo: string | null;
  homeImages?: string[];
  awayImages?: string[];
  kickoffUnix: number | null;
  isLive: boolean;
  minuteText?: string;
  currentScore?: string;
  marketCategory: string;
  selection: string;
  odds: number;
  confidence: number;
  rationale: string;
  rawMatch?: Record<string, unknown>;
}

export interface FreeDailyPicksRecord {
  version: number;
  dateKey: string;
  generatedAt: string;
  footballPicks: FreeDailyPickRecord[];
  basketballPick: FreeDailyPickRecord | null;
}

export interface ServerStoreData {
  vipGrants: Record<string, VipGrantRecord>;
  extraCodes: ExtraVipCodeRecord[];
  bootstrapUsedCount: number;
  paymentRefs: Record<string, UsedPaymentRefRecord>;
  freeQuotas: Record<string, FreeQuotaRecord>;
  autoSignals: Record<string, AutoRecordedSignalRecord>;
  signalSlots: Record<string, SignalSlotRecord>;
  signalsAutoUpdateEnabled: boolean;
  couponDailyQuotas: Record<string, CouponDailyQuotaRecord>;
  generatedCoupons: Record<string, GeneratedCouponRecord[]>;
  phoneAccounts: Record<string, PhoneAccountRecord>;
  emailAccounts?: Record<string, EmailAccountRecord>;
  vipDailyPacks: Record<string, VipDailyPackRecord>;
  vipHistoryEntries: Record<string, VipHistoryRecord>;
  freeDailyPicks: Record<string, FreeDailyPicksRecord>;
  vipPackAutoPaused?: boolean;
  vipHistoryClearedAt?: string | null;
  vipEliteDailyPicks?: Record<string, VipEliteDailyPackRecord>;
  vipEliteTomorrowSnapshots?: Record<string, unknown>;
  vipEliteRadarDaily?: Record<string, VipEliteRadarDailyPackRecord>;
  vipEliteDailyTotals?: Record<string, VipEliteDailyTotalsRecord>;
  dailyMatchHistory?: Record<string, DailyMatchHistoryEntry>;
  liveHourlySignalSlots?: Record<string, unknown>;
  liveTwoHourSignals?: Record<string, LiveTwoHourSignalSlotRecord>;
  userReviews?: UserReviewRecord[];
  vapidKeys?: VapidKeysRecord | null;
  pushSubscriptions?: Record<string, PushSubscriptionRecord>;
  pushLastDailyDateKey?: string | null;
  pushLastDailyMatchesDateKey?: string | null;
  pushLastResultsKey?: string | null;
}

export interface VipEliteDailyTotalPickRecord {
  matchId: number;
  sportId: 1 | 3;
  sportLabel: 'Football' | 'Basketball';
  league: string;
  homeTeam: string;
  awayTeam: string;
  homeLogo: string | null;
  awayLogo: string | null;
  kickoffUnix: number | null;
  direction: 'over' | 'under';
  line: number;
  selection: string;
  odds: number;
  oppositeOdds: number | null;
  confidence: number;
  riskLevel: 'faible' | 'modéré' | 'élevé';
  rationale: string;
  capturedAt: string;
  matchStatus?: 'upcoming' | 'live' | 'finished';
  currentScore?: string;
  minuteText?: string;
  finalScore?: string | null;
  outcome?: 'pending' | 'won' | 'lost' | 'cancelled';
}

export interface VipEliteDailyTotalsRecord {
  version: number;
  dateKey: string;
  generatedAt: string;
  lockedForDay: true;
  analysisEngine: string;
  footballPicks: VipEliteDailyTotalPickRecord[];
  basketballPicks: VipEliteDailyTotalPickRecord[];
}

export interface DailyMatchHistoryEntry {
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

export interface LiveTwoHourSignalPick {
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
  selection: string;
  odds: number;
  impliedProbability: number;
  confidence: number;
  riskLevel: 'très faible' | 'faible' | 'modéré';
  analysisSummary: string;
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
  outcome?: 'pending' | 'won' | 'lost' | 'cancelled';
  settledAt?: string | null;
}

export interface LiveTwoHourSignalSlotRecord {
  version: number;
  slotKey: string;
  status: 'locked' | 'no_live_qualified';
  lockedForTwoHours: boolean;
  lockedAt: string;
  expiresAt: string;
  retryAfter: string | null;
  scannedLiveCount: number;
  qualifiedCount: number;
  maxPicks: number;
  minOdds: number;
  picks: LiveTwoHourSignalPick[];
}

export interface EmailAccountRecord {
  email: string;
  firstName: string;
  lastName: string;
  countryCode: string;
  passwordHash: string;
  isAdmin: boolean;
  emailVerified?: boolean;
  accepted18: boolean;
  vipDisabled?: boolean;
  vipDisabledReason?: string;
  vipExpiresAtMs?: number | null;
  vipSource?: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface VapidKeysRecord {
  publicKey: string;
  privateKey: string;
  subject: string;
}

export interface PushSubscriptionRecord {
  id: string;
  endpoint: string;
  keys: {
    p256dh: string;
    auth: string;
  };
  subjectId: string | null;
  phoneKey: string | null;
  notifyDailyPicks: boolean;
  notifyResults: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface VipElitePickRecord {
  matchId: number;
  fixtureKey: string;
  league: string;
  countryLabel: string;
  countryCode: string;
  divisionLabel: string;
  isPriorityLeague: boolean;
  homeTeam: string;
  awayTeam: string;
  homeLogo: string | null;
  awayLogo: string | null;
  kickoffUnix: number;
  marketCategory: string;
  selection: string;
  optionKey: string;
  odds: number;
  probability: number;
  impliedProbability: number;
  riskLevel: 'faible' | 'modéré' | 'élevé';
  analysis: string;
  availableMarkets: string[];
  availableOptionsCount: number;
  marketFamily?: string;
  periodLabel?: 'FT' | 'HT';
  statType?: 'corners' | 'yellow_cards' | 'shots_on_target' | 'fouls' | 'throw_ins';
  targetSide?: 'total' | 'home' | 'away';
  direction?: 'over' | 'under';
  line?: number;
  secondarySelection?: string;
  secondaryOdds?: number;
  secondaryProbability?: number;
  statsMarkets?: {
    corners?: VipEliteStatPick;
    fouls?: VipEliteStatPick;
    yellowCards?: VipEliteStatPick;
  };
  flashscore?: VipEliteFlashscoreSummary;
}

export interface VipEliteStatPick {
  direction: 'over' | 'under';
  line: number;
  odds: number;
  probability: number;
  avgExpected?: number | null;
}

export interface VipEliteFlashscoreSummary {
  homeForm5: string;
  awayForm5: string;
  homeRank?: number | null;
  homePts?: number | null;
  awayRank?: number | null;
  awayPts?: number | null;
  h2hTotal: number;
  h2hHomeWins: number;
  h2hDraws: number;
  h2hAwayWins: number;
  h2hOver25: number;
  h2hBtts: number;
  avgCorners?: number | null;
  avgFouls?: number | null;
  avgYellowCards?: number | null;
}

export interface VipEliteFirstHalfZeroPick {
  matchId: number;
  fixtureKey: string;
  league: string;
  countryLabel: string;
  homeTeam: string;
  awayTeam: string;
  homeLogo: string | null;
  awayLogo: string | null;
  kickoffUnix: number;
  isTurkey: boolean;
  score: string;
  selection?: string;
  marketLabel?: string;
  direction?: 'under' | 'over';
  line?: number;
  odds: number;
  probability: number;
}

export interface VipEliteHighExactScoreOption {
  score: string;
  odds: number;
  probability: number;
}

export interface VipEliteHighExactScorePick {
  matchId: number;
  fixtureKey: string;
  league: string;
  countryLabel: string;
  homeTeam: string;
  awayTeam: string;
  homeLogo: string | null;
  awayLogo: string | null;
  kickoffUnix: number;
  isTurkey: boolean;
  scores: VipEliteHighExactScoreOption[];
}

export interface VipEliteSpecialStatPick {
  statType: 'yellowCards' | 'fouls' | 'corners';
  matchId: number;
  fixtureKey: string;
  league: string;
  countryLabel: string;
  homeTeam: string;
  awayTeam: string;
  homeLogo: string | null;
  awayLogo: string | null;
  kickoffUnix: number;
  isTurkey: boolean;
  direction: 'over' | 'under';
  line: number;
  odds: number;
  probability: number;
  avgExpected?: number | null;
  flashscore?: VipEliteFlashscoreSummary;
}

export type VipEliteSportId = 1 | 2 | 3 | 4;
export type VipEliteSportLabel = 'Football' | 'Hockey sur glace' | 'Basketball' | 'Tennis';

export interface VipEliteMultiSportPick {
  sportId: VipEliteSportId;
  sportLabel: VipEliteSportLabel;
  matchId: number;
  fixtureKey: string;
  league: string;
  homeTeam: string;
  awayTeam: string;
  homeLogo: string | null;
  awayLogo: string | null;
  kickoffUnix: number;
  marketCategory: string;
  selection: string;
  optionKey: string;
  odds: number;
  probability: number;
  impliedProbability: number;
  riskLevel: 'faible' | 'modéré' | 'élevé';
  analysis: string;
  availableMarkets: string[];
  availableOptionsCount: number;
}

export interface VipEliteSafePick extends VipEliteMultiSportPick {
  minOddsTarget: number;
}

export interface VipEliteDailyPackRecord {
  packVersion: number;
  dateKey: string;
  publishedAt: string;
  status: 'ready' | 'no_matches_today';
  sourceCount: number;
  priorityCount: number;
  fallbackCount: number;
  aiModelUsed: string;
  picks: VipElitePickRecord[];
  firstHalfZeroZeroPicks?: VipEliteFirstHalfZeroPick[];
  highExactScorePicks?: VipEliteHighExactScorePick[];
  yellowCardsSpecialPicks?: VipEliteSpecialStatPick[];
  foulsSpecialPicks?: VipEliteSpecialStatPick[];
  cornersSpecialPicks?: VipEliteSpecialStatPick[];
  basketballPicks?: VipEliteMultiSportPick[];
  tennisPicks?: VipEliteMultiSportPick[];
  hockeyPicks?: VipEliteMultiSportPick[];
  safePick?: VipEliteSafePick | null;
  minOddsRequired?: number;
  targetCount?: number;
  excludedUnavailableCount?: number;
  excludedLowOddsCount?: number;
}

export type VipEliteRadarMarketFamily =
  | '1x2'
  | 'total_ft'
  | 'total_1h'
  | 'total_2h'
  | 'team1_total'
  | 'team2_total'
  | 'any_team_15';

export interface VipEliteRadarPickRecord {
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
  marketFamily: VipEliteRadarMarketFamily;
  marketLabel: string;
  groupId: number;
  typeId: number;
  param: number | null;
  selection: string;
  odds: number;
  impliedProbability: number;
  radarConfidence: number;
  radarReason: string;
  riskLevel: 'faible' | 'modéré' | 'élevé';
  verifiedOptionsCount: number;
  verifiedMarketLabels: string[];
  mirrorUsed: string;
}

export interface VipEliteRadarDailyPackRecord {
  version: number;
  dateKey: string;
  status: 'ready' | 'no_matches_today';
  generatedAt: string;
  lockedForDay: boolean;
  maxPicks: number;
  authorizedCountriesCount: number;
  authorizedCountries: Array<{ id: string; country: string; shortLabel: string; countryCode: string }>;
  matchedLeagues: string[];
  totalFixturesFoundToday: number;
  totalOptionsVerified: number;
  excludedUnverifiedMarkets: string[];
  mirrorUsed: string;
  picks: VipEliteRadarPickRecord[];
  shortfallNote: string | null;
}

const DEFAULT_STORE: ServerStoreData = {
  vipGrants: {},
  extraCodes: [],
  bootstrapUsedCount: 0,
  paymentRefs: {},
  freeQuotas: {},
  autoSignals: {},
  signalSlots: {},
  signalsAutoUpdateEnabled: true,
  couponDailyQuotas: {},
  generatedCoupons: {},
  phoneAccounts: {},
  emailAccounts: {},
  vipDailyPacks: {},
  vipHistoryEntries: {},
  freeDailyPicks: {},
  vipPackAutoPaused: false,
  vipHistoryClearedAt: null,
  vipEliteDailyPicks: {},
  vipEliteTomorrowSnapshots: {},
  vipEliteRadarDaily: {},
  vipEliteDailyTotals: {},
  dailyMatchHistory: {},
  liveHourlySignalSlots: {},
  liveTwoHourSignals: {},
  userReviews: [],
  vapidKeys: null,
  pushSubscriptions: {},
  pushLastDailyDateKey: null,
  pushLastDailyMatchesDateKey: null,
  pushLastResultsKey: null,
};

let memoryStore: ServerStoreData | null = null;

function seedVipHistoryArchiveIfNeeded(_store: ServerStoreData): void {
  // Disabled: pre-match VIP Élite Historique was permanently removed.
}

function seedVipEliteArchiveIfNeeded(_store: ServerStoreData): void {
  // Disabled: pre-match VIP Élite Aujourd'hui/Demain archives were permanently removed.
}

function hydrateDailyFrozenSeedIfMissing(store: ServerStoreData): void {
  try {
    const seedPath = [
      path.join(__dirname, 'data', 'dailyFrozenSeed.json'),
      path.join(PROJECT_ROOT, 'server', 'data', 'dailyFrozenSeed.json'),
      path.join(process.cwd(), 'server', 'data', 'dailyFrozenSeed.json'),
    ].find((p) => fs.existsSync(p));
    if (!seedPath) return;
    const raw = JSON.parse(fs.readFileSync(seedPath, 'utf-8')) as {
      freeDailyPicks?: Record<string, FreeDailyPicksRecord>;
      vipEliteDailyTotals?: Record<string, VipEliteDailyTotalsRecord>;
    };
    if (raw.freeDailyPicks && typeof raw.freeDailyPicks === 'object') {
      for (const [k, v] of Object.entries(raw.freeDailyPicks)) {
        if (!store.freeDailyPicks[k] && v) {
          store.freeDailyPicks[k] = v;
        }
      }
    }
    if (!store.vipEliteDailyTotals) store.vipEliteDailyTotals = {};
    if (raw.vipEliteDailyTotals && typeof raw.vipEliteDailyTotals === 'object') {
      for (const [k, v] of Object.entries(raw.vipEliteDailyTotals)) {
        if (!store.vipEliteDailyTotals[k] && v) {
          store.vipEliteDailyTotals[k] = v;
        }
      }
    }
  } catch {
    // Ignore missing/unreadable seed file
  }
}

function loadStore(): ServerStoreData {
  if (memoryStore) return memoryStore;
  try {
    if (fs.existsSync(STORE_PATH)) {
      const raw = fs.readFileSync(STORE_PATH, 'utf-8');
      const parsed = JSON.parse(raw) as Partial<ServerStoreData>;
      memoryStore = {
        vipGrants: parsed.vipGrants ?? {},
        extraCodes: Array.isArray(parsed.extraCodes) ? parsed.extraCodes : [],
        bootstrapUsedCount: typeof parsed.bootstrapUsedCount === 'number' ? parsed.bootstrapUsedCount : 0,
        paymentRefs: parsed.paymentRefs ?? {},
        freeQuotas: parsed.freeQuotas ?? {},
        autoSignals: parsed.autoSignals ?? {},
        signalSlots: parsed.signalSlots ?? {},
        signalsAutoUpdateEnabled:
          typeof parsed.signalsAutoUpdateEnabled === 'boolean' ? parsed.signalsAutoUpdateEnabled : true,
        couponDailyQuotas: parsed.couponDailyQuotas ?? {},
        generatedCoupons: parsed.generatedCoupons ?? {},
        phoneAccounts: parsed.phoneAccounts ?? {},
        emailAccounts: parsed.emailAccounts ?? {},
        vipDailyPacks: parsed.vipDailyPacks ?? {},
        vipHistoryEntries: parsed.vipHistoryEntries ?? {},
        freeDailyPicks: parsed.freeDailyPicks ?? {},
        vipPackAutoPaused: typeof parsed.vipPackAutoPaused === 'boolean' ? parsed.vipPackAutoPaused : false,
        vipHistoryClearedAt: typeof parsed.vipHistoryClearedAt === 'string' ? parsed.vipHistoryClearedAt : null,
        vipEliteDailyPicks: parsed.vipEliteDailyPicks ?? {},
        vipEliteTomorrowSnapshots: parsed.vipEliteTomorrowSnapshots ?? {},
        vipEliteRadarDaily: parsed.vipEliteRadarDaily ?? {},
        vipEliteDailyTotals: parsed.vipEliteDailyTotals ?? {},
        dailyMatchHistory: parsed.dailyMatchHistory ?? {},
        liveHourlySignalSlots: parsed.liveHourlySignalSlots ?? {},
        liveTwoHourSignals: parsed.liveTwoHourSignals ?? {},
        userReviews: Array.isArray(parsed.userReviews) ? parsed.userReviews : [],
        vapidKeys: parsed.vapidKeys ?? null,
        pushSubscriptions: parsed.pushSubscriptions ?? {},
        pushLastDailyDateKey:
          typeof parsed.pushLastDailyDateKey === 'string' ? parsed.pushLastDailyDateKey : null,
        pushLastDailyMatchesDateKey:
          typeof parsed.pushLastDailyMatchesDateKey === 'string'
            ? parsed.pushLastDailyMatchesDateKey
            : null,
        pushLastResultsKey:
          typeof parsed.pushLastResultsKey === 'string' ? parsed.pushLastResultsKey : null,
      };
      seedVipHistoryArchiveIfNeeded(memoryStore);
      seedVipEliteArchiveIfNeeded(memoryStore);
      hydrateDailyFrozenSeedIfMissing(memoryStore);
      const hasStalePreMatch =
        Object.keys(memoryStore.vipDailyPacks ?? {}).length > 0 ||
        Object.keys(memoryStore.vipEliteDailyPicks ?? {}).length > 0 ||
        Object.keys(memoryStore.vipEliteTomorrowSnapshots ?? {}).length > 0 ||
        Object.keys(memoryStore.vipHistoryEntries ?? {}).length > 0 ||
        Object.keys(memoryStore.autoSignals ?? {}).length > 0 ||
        Object.keys(memoryStore.signalSlots ?? {}).length > 0 ||
        Object.keys(memoryStore.liveHourlySignalSlots ?? {}).length > 0 ||
        Object.keys(memoryStore.liveTwoHourSignals ?? {}).length > 0 ||
        memoryStore.signalsAutoUpdateEnabled === true;
      if (hasStalePreMatch) {
        memoryStore.vipDailyPacks = {};
        memoryStore.vipEliteDailyPicks = {};
        memoryStore.vipEliteTomorrowSnapshots = {};
        memoryStore.vipHistoryEntries = {};
        memoryStore.autoSignals = {};
        memoryStore.signalSlots = {};
        memoryStore.liveHourlySignalSlots = {};
        memoryStore.liveTwoHourSignals = {};
        memoryStore.vipPackAutoPaused = true;
        memoryStore.signalsAutoUpdateEnabled = false;
        memoryStore.vipHistoryClearedAt = new Date().toISOString();
        saveStore(memoryStore);
      }
      return memoryStore;
    }
  } catch {
    // Fallback to clean store if disk read fails
  }
  memoryStore = structuredClone(DEFAULT_STORE);
  seedVipHistoryArchiveIfNeeded(memoryStore);
  seedVipEliteArchiveIfNeeded(memoryStore);
  hydrateDailyFrozenSeedIfMissing(memoryStore);
  return memoryStore;
}

function saveStore(store: ServerStoreData) {
  memoryStore = store;
  try {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    fs.writeFileSync(STORE_PATH, JSON.stringify(store, null, 2), 'utf-8');
  } catch {
    // Ephemeral filesystems remain backed by memoryStore
  }
}

export function hashCode(rawCode: string): string {
  return crypto.createHash('sha256').update(rawCode.trim().toUpperCase()).digest('hex');
}

function getSigningSecret(): string {
  return (
    process.env.VIP_SIGNING_SECRET ||
    crypto
      .createHash('sha256')
      .update(`${process.env.GEMINI_API_KEY || 'radar-match-local'}:vip-hmac-v1`)
      .digest('hex')
  );
}

export function signVipToken(subjectId: string, expiresAtMs: number): string {
  const payload = Buffer.from(
    JSON.stringify({ sub: subjectId, exp: expiresAtMs, plan: 'vip_premium_30d' }),
    'utf-8'
  ).toString('base64url');
  const sig = crypto.createHmac('sha256', getSigningSecret()).update(payload).digest('base64url');
  return `${payload}.${sig}`;
}

export function verifyVipToken(token?: string | null): { sub: string; exp: number } | null {
  if (!token || typeof token !== 'string' || !token.includes('.')) return null;
  const [payload, sig] = token.split('.');
  if (!payload || !sig) return null;
  const expectedSig = crypto.createHmac('sha256', getSigningSecret()).update(payload).digest('base64url');
  const sigBuf = Buffer.from(sig);
  const expBuf = Buffer.from(expectedSig);
  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
    return null;
  }
  try {
    const decoded = JSON.parse(Buffer.from(payload, 'base64url').toString('utf-8')) as {
      sub?: string;
      exp?: number;
    };
    if (!decoded.sub || typeof decoded.exp !== 'number' || decoded.exp <= Date.now()) {
      return null;
    }
    return { sub: decoded.sub, exp: decoded.exp };
  } catch {
    return null;
  }
}

export function getSignalsAutoUpdateEnabled(): boolean {
  return loadStore().signalsAutoUpdateEnabled !== false;
}

export function setSignalsAutoUpdateEnabled(enabled: boolean): boolean {
  const store = loadStore();
  store.signalsAutoUpdateEnabled = Boolean(enabled);
  saveStore(store);
  return store.signalsAutoUpdateEnabled;
}

export function authenticatePhoneAdmin(
  countryCode: string,
  phone: string,
  pin: string
): { isAdminAccount: boolean; authenticated: boolean; adminToken?: string; vipToken?: string; expiresAtMs?: number } {
  const cleanCountry = countryCode.trim();
  const cleanDigits = phone.replace(/\D/g, '');
  const normalizedPhone = cleanDigits.startsWith('223') && cleanDigits.length > 8 ? cleanDigits.slice(3) : cleanDigits;
  const isAdminPhone = cleanCountry === '+223' && normalizedPhone === '96158059';
  if (!isAdminPhone) {
    return { isAdminAccount: false, authenticated: false };
  }
  const candidateHash = crypto
    .createHash('sha256')
    .update(`${cleanCountry}:${normalizedPhone}:${pin.trim()}`)
    .digest('hex');
  const expectedHash = process.env.ADMIN_PHONE_CRED_HASH || ADMIN_PHONE_CRED_HASH;
  const candBuf = Buffer.from(candidateHash, 'utf-8');
  const expBuf = Buffer.from(expectedHash, 'utf-8');
  if (candBuf.length !== expBuf.length || !crypto.timingSafeEqual(candBuf, expBuf)) {
    return { isAdminAccount: true, authenticated: false };
  }
  const expiresAtMs = Date.now() + 30 * 24 * 60 * 60 * 1000;
  const adminPhoneKey = `${cleanCountry}:${normalizedPhone}`;
  const phoneSubjectId = `phone:${adminPhoneKey}`;
  const uidSubjectId = 'uid:phone-admin-22396158059';
  const legacySubjectId = `phone-admin:${cleanCountry}${normalizedPhone}`;
  const payload = Buffer.from(
    JSON.stringify({ uid: 'phone-admin-22396158059', email: 'djinvektor@gmail.com', exp: expiresAtMs, role: 'admin' }),
    'utf-8'
  ).toString('base64url');
  const sig = crypto.createHmac('sha256', getSigningSecret()).update(payload).digest('base64url');
  const adminToken = `admphone.${payload}.${sig}`;
  const vipToken = signVipToken(phoneSubjectId, expiresAtMs);
  grantVipToSubject(phoneSubjectId, 'admin', 30, 'ADMIN-PHONE');
  grantVipToSubject(uidSubjectId, 'admin', 30, 'ADMIN-PHONE');
  grantVipToSubject(legacySubjectId, 'admin', 30, 'ADMIN-PHONE');
  return { isAdminAccount: true, authenticated: true, adminToken, vipToken, expiresAtMs };
}

export type PhoneAuthMode = 'auto' | 'register' | 'login';

export function normalizePhoneKey(countryCode: string, phone: string): string | null {
  const res = validateAndNormalizePhone(countryCode, phone);
  return res.ok ? res.phoneKey : null;
}

export function parsePhoneKeyFromLabel(label?: string | null): string | null {
  const res = validatePhoneLabel(label);
  return res.ok ? res.phoneKey : null;
}

export function signPhoneToken(phoneKey: string, isAdmin = false): string {
  const exp = Date.now() + 30 * 24 * 60 * 60 * 1000;
  const payload = Buffer.from(
    JSON.stringify({ phoneKey, isAdmin, exp }),
    'utf-8'
  ).toString('base64url');
  const sig = crypto.createHmac('sha256', getSigningSecret()).update(payload).digest('base64url');
  return `phuser.${payload}.${sig}`;
}

export function verifyPhoneToken(token?: string | null): { phoneKey: string; isAdmin: boolean } | null {
  if (!token || typeof token !== 'string' || !token.startsWith('phuser.')) return null;
  const parts = token.split('.');
  if (parts.length !== 3) return null;
  const [, payload, sig] = parts;
  if (!payload || !sig) return null;
  const expectedSig = crypto.createHmac('sha256', getSigningSecret()).update(payload).digest('base64url');
  const sigBuf = Buffer.from(sig);
  const expBuf = Buffer.from(expectedSig);
  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
    return null;
  }
  try {
    const decoded = JSON.parse(Buffer.from(payload, 'base64url').toString('utf-8')) as {
      phoneKey?: string;
      isAdmin?: boolean;
      exp?: number;
    };
    if (!decoded.phoneKey || typeof decoded.exp !== 'number' || decoded.exp <= Date.now()) {
      return null;
    }
    const phoneCheck = validatePhoneLabel(decoded.phoneKey);
    if (!phoneCheck.ok) {
      return null;
    }
    return {
      phoneKey: phoneCheck.phoneKey,
      isAdmin: Boolean(decoded.isAdmin || phoneCheck.phoneKey === ADMIN_PHONE_KEY),
    };
  } catch {
    return null;
  }
}

export function authenticateOrRegisterPhoneUser(
  countryCode: string,
  phone: string,
  pin: string,
  mode: PhoneAuthMode = 'auto',
  accepted18 = true
): {
  ok: boolean;
  status: number;
  error?: string;
  isNewAccount?: boolean;
  isAdmin?: boolean;
  isVip?: boolean;
  adminToken?: string;
  phoneToken?: string;
  phoneKey?: string;
  vipToken?: string;
  expiresAtMs?: number;
} {
  const phoneCheck = validateAndNormalizePhone(countryCode, phone);
  const cleanPin = pin.trim();

  if (!phoneCheck.ok) {
    return { ok: false, status: 400, error: phoneCheck.error };
  }
  if (!/^\d{6}$/.test(cleanPin)) {
    return { ok: false, status: 400, error: 'Le code PIN doit comporter exactement 6 chiffres.' };
  }
  if (!accepted18) {
    return { ok: false, status: 400, error: 'Vous devez confirmer avoir 18 ans ou plus.' };
  }

  const cleanCountry = phoneCheck.countryCode;
  const cleanDigits = phoneCheck.normalizedPhone;

  const adminRes = authenticatePhoneAdmin(cleanCountry, cleanDigits, cleanPin);
  if (adminRes.isAdminAccount) {
    if (mode === 'register') {
      return {
        ok: false,
        status: 409,
        error: 'Ce numéro est déjà enregistré. Utilisez le mode « Se connecter ».',
      };
    }
    if (!adminRes.authenticated) {
      return { ok: false, status: 401, error: 'Code PIN incorrect pour ce numéro.' };
    }
    const adminPhoneKey = `${cleanCountry}:96158059`;
    return {
      ok: true,
      status: 200,
      isNewAccount: false,
      isAdmin: true,
      isVip: true,
      adminToken: adminRes.adminToken,
      phoneToken: signPhoneToken(adminPhoneKey, true),
      phoneKey: adminPhoneKey,
      vipToken: adminRes.vipToken,
      expiresAtMs: adminRes.expiresAtMs,
    };
  }

  const store = loadStore();
  const phoneKey = phoneCheck.phoneKey;
  const pinHash = crypto
    .createHash('sha256')
    .update(`${phoneKey}:${cleanPin}`)
    .digest('hex');
  const existing = store.phoneAccounts[phoneKey];
  const nowIso = new Date().toISOString();

  if (existing) {
    if (mode === 'register') {
      return {
        ok: false,
        status: 409,
        error: 'Ce numéro WhatsApp possède déjà un compte. Utilisez « Se connecter ».',
      };
    }
    const storedBuf = Buffer.from(existing.pinHash, 'utf-8');
    const candidateBuf = Buffer.from(pinHash, 'utf-8');
    if (storedBuf.length !== candidateBuf.length || !crypto.timingSafeEqual(storedBuf, candidateBuf)) {
      return {
        ok: false,
        status: 401,
        error: 'Code PIN incorrect pour ce numéro.',
      };
    }
    existing.updatedAt = nowIso;
    saveStore(store);

    const phoneVip = checkVipStatus(`phone:${phoneKey}`, null, phoneKey);
    return {
      ok: true,
      status: 200,
      isNewAccount: false,
      isAdmin: false,
      isVip: phoneVip.isVip,
      phoneToken: signPhoneToken(phoneKey, false),
      phoneKey,
      vipToken:
        phoneVip.isVip && phoneVip.expiresAtMs
          ? signVipToken(`phone:${phoneKey}`, phoneVip.expiresAtMs)
          : undefined,
      expiresAtMs: phoneVip.expiresAtMs ?? undefined,
    };
  }

  if (mode === 'login') {
    return {
      ok: false,
      status: 404,
      error: 'Aucun compte trouvé pour ce numéro. Sélectionnez « Créer un compte ».',
    };
  }

  store.phoneAccounts[phoneKey] = {
    phoneKey,
    countryCode: cleanCountry,
    phone: cleanDigits,
    pinHash,
    accepted18: true,
    vipDisabled: false,
    vipExpiresAtMs: null,
    vipSource: null,
    createdAt: nowIso,
    updatedAt: nowIso,
  };
  saveStore(store);

  return {
    ok: true,
    status: 200,
    isNewAccount: true,
    isAdmin: false,
    isVip: false,
    phoneToken: signPhoneToken(phoneKey, false),
    phoneKey,
  };
}

export function verifyAdminPhoneToken(token?: string | null): VerifiedFirebaseUser | null {
  if (!token || typeof token !== 'string' || !token.startsWith('admphone.')) return null;
  const parts = token.split('.');
  if (parts.length !== 3) return null;
  const [, payload, sig] = parts;
  if (!payload || !sig) return null;
  const expectedSig = crypto.createHmac('sha256', getSigningSecret()).update(payload).digest('base64url');
  const sigBuf = Buffer.from(sig);
  const expBuf = Buffer.from(expectedSig);
  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
    return null;
  }
  try {
    const decoded = JSON.parse(Buffer.from(payload, 'base64url').toString('utf-8')) as {
      uid?: string;
      email?: string;
      exp?: number;
      role?: string;
    };
    if (!decoded.uid || decoded.role !== 'admin' || typeof decoded.exp !== 'number' || decoded.exp <= Date.now()) {
      return null;
    }
    return {
      uid: decoded.uid,
      email: decoded.email ?? 'djinphassa7@gmail.com',
      emailVerified: true,
      isAdmin: true,
    };
  } catch {
    return null;
  }
}

export type EmailAuthMode = 'register' | 'login' | 'auto';

function getConfiguredAdminEmail(): string {
  return (process.env.ADMIN_EMAIL || 'djinphassa7@gmail.com').trim().toLowerCase();
}

function hashPasswordScrypt(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

function verifyPasswordScrypt(password: string, stored: string): boolean {
  const parts = stored.split(':');
  if (parts.length !== 2) return false;
  const [salt, expectedHex] = parts;
  if (!salt || !expectedHex) return false;
  try {
    const derived = crypto.scryptSync(password, salt, 64);
    const expected = Buffer.from(expectedHex, 'hex');
    if (derived.length !== expected.length) return false;
    return crypto.timingSafeEqual(derived, expected);
  } catch {
    return false;
  }
}

function timingSafePasswordEquals(candidate: string, expected: string): boolean {
  const candDigest = crypto.createHash('sha256').update(candidate, 'utf-8').digest();
  const expDigest = crypto.createHash('sha256').update(expected, 'utf-8').digest();
  return crypto.timingSafeEqual(candDigest, expDigest);
}

export function signEmailToken(email: string, isAdmin = false): string {
  const exp = Date.now() + 30 * 24 * 60 * 60 * 1000;
  const payload = Buffer.from(
    JSON.stringify({ email: email.toLowerCase(), isAdmin, exp }),
    'utf-8'
  ).toString('base64url');
  const sig = crypto.createHmac('sha256', getSigningSecret()).update(payload).digest('base64url');
  return `emuser.${payload}.${sig}`;
}

export function verifyEmailToken(token?: string | null): { email: string; isAdmin: boolean } | null {
  if (!token || typeof token !== 'string' || !token.startsWith('emuser.')) return null;
  const parts = token.split('.');
  if (parts.length !== 3) return null;
  const [, payload, sig] = parts;
  if (!payload || !sig) return null;
  const expectedSig = crypto.createHmac('sha256', getSigningSecret()).update(payload).digest('base64url');
  const sigBuf = Buffer.from(sig);
  const expBuf = Buffer.from(expectedSig);
  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
    return null;
  }
  try {
    const decoded = JSON.parse(Buffer.from(payload, 'base64url').toString('utf-8')) as {
      email?: string;
      isAdmin?: boolean;
      exp?: number;
    };
    if (!decoded.email || typeof decoded.exp !== 'number' || decoded.exp <= Date.now()) {
      return null;
    }
    const cleanEmail = decoded.email.trim().toLowerCase();
    return {
      email: cleanEmail,
      isAdmin: Boolean(decoded.isAdmin || ADMIN_EMAILS.has(cleanEmail) || cleanEmail === getConfiguredAdminEmail()),
    };
  } catch {
    return null;
  }
}

export function getAdminEmailAuthStatus(): { adminEmail: string; hasPasswordConfigured: boolean } {
  const adminEmail = getConfiguredAdminEmail();
  const envConfigured = Boolean((process.env.ADMIN_PASSWORD || '').trim());
  const store = loadStore();
  const claimedInStore = Boolean(store.emailAccounts?.[adminEmail]?.passwordHash);
  return {
    adminEmail,
    hasPasswordConfigured: envConfigured || claimedInStore,
  };
}

function issueAdminEmailTokens(email: string): {
  adminToken: string;
  vipToken: string;
  emailToken: string;
  expiresAtMs: number;
} {
  const expiresAtMs = Date.now() + 30 * 24 * 60 * 60 * 1000;
  const emailHashId = crypto.createHash('sha256').update(email).digest('hex').slice(0, 12);
  const adminUid = `email-admin-${emailHashId}`;
  const subjectId = `email:${email}`;
  const payload = Buffer.from(
    JSON.stringify({ uid: adminUid, email, exp: expiresAtMs, role: 'admin' }),
    'utf-8'
  ).toString('base64url');
  const sig = crypto.createHmac('sha256', getSigningSecret()).update(payload).digest('base64url');
  const adminToken = `admphone.${payload}.${sig}`;
  const vipToken = signVipToken(subjectId, expiresAtMs);
  grantVipToSubject(subjectId, 'admin', 30, 'ADMIN-EMAIL');
  grantVipToSubject(`uid:${adminUid}`, 'admin', 30, 'ADMIN-EMAIL');
  return {
    adminToken,
    vipToken,
    emailToken: signEmailToken(email, true),
    expiresAtMs,
  };
}

export function authenticateOrRegisterEmailUser(params: {
  email: string;
  password: string;
  firstName?: string;
  lastName?: string;
  countryCode?: string;
  mode?: EmailAuthMode;
  accepted18?: boolean;
}): {
  ok: boolean;
  status: number;
  error?: string;
  isNewAccount?: boolean;
  isAdmin?: boolean;
  isVip?: boolean;
  email?: string;
  firstName?: string;
  lastName?: string;
  countryCode?: string;
  adminToken?: string;
  emailToken?: string;
  vipToken?: string;
  expiresAtMs?: number;
} {
  const cleanEmail = canonicalizeEmail(String(params.email || ''));
  const rawDisplayEmail = String(params.email || '').trim().toLowerCase();
  const password = String(params.password || '');
  const mode: EmailAuthMode =
    params.mode === 'register' || params.mode === 'login' ? params.mode : 'auto';
  const accepted18 = params.accepted18 === undefined ? true : Boolean(params.accepted18);
  const firstName = String(params.firstName || '').trim().slice(0, 60);
  const lastName = String(params.lastName || '').trim().slice(0, 60);
  const countryCode = String(params.countryCode || '+223').trim().slice(0, 8) || '+223';

  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(rawDisplayEmail) || rawDisplayEmail.length > 160) {
    return { ok: false, status: 400, error: 'Veuillez saisir une adresse e-mail valide.' };
  }
  if (password.length < 6 || password.length > 128) {
    return { ok: false, status: 400, error: 'Le mot de passe doit contenir au moins 6 caractères.' };
  }
  if (!accepted18) {
    return { ok: false, status: 400, error: 'Vous devez accepter les conditions et confirmer +18 ans.' };
  }

  const configuredAdminEmail = canonicalizeEmail(getConfiguredAdminEmail());
  const isAdminEmailAddr = ADMIN_EMAILS.has(cleanEmail) || cleanEmail === configuredAdminEmail;
  const envAdminPass = (process.env.ADMIN_PASSWORD || '').trim();
  const store = loadStore();
  if (!store.emailAccounts) {
    store.emailAccounts = {};
  }
  const existingKey = findExistingEmailAccountKey(store, rawDisplayEmail);
  const existing = existingKey ? store.emailAccounts[existingKey] : undefined;
  const nowIso = new Date().toISOString();

  // If ADMIN_PASSWORD env var is set, it governs all configured admin emails across stateless serverless cold starts
  if (isAdminEmailAddr && envAdminPass) {
    if (mode === 'register') {
      return {
        ok: false,
        status: 409,
        error: 'Ce compte administrateur existe déjà. Impossible de le créer deux fois — utilisez « Se connecter ».',
      };
    }
    if (!timingSafePasswordEquals(password, envAdminPass)) {
      return { ok: false, status: 401, error: 'E-mail ou mot de passe incorrect.' };
    }
    const tokens = issueAdminEmailTokens(cleanEmail);
    return {
      ok: true,
      status: 200,
      isNewAccount: false,
      isAdmin: true,
      isVip: true,
      email: cleanEmail,
      firstName: existing?.firstName || firstName || 'Moustapha',
      lastName: existing?.lastName || lastName || 'Diarra',
      countryCode: existing?.countryCode || countryCode,
      ...tokens,
    };
  }

  if (existing) {
    // Strictly forbid creating a second account with the same Google / Gmail mailbox
    if (mode === 'register') {
      return {
        ok: false,
        status: 409,
        error: 'Un compte existe déjà avec cette adresse Gmail / e-mail. Impossible de le créer deux fois — utilisez « Se connecter ».',
      };
    }
    if (!verifyPasswordScrypt(password, existing.passwordHash)) {
      return {
        ok: false,
        status: 401,
        error: 'E-mail ou mot de passe incorrect.',
      };
    }
    existing.updatedAt = nowIso;
    saveStore(store);

    if (isAdminEmailAddr || existing.isAdmin) {
      const tokens = issueAdminEmailTokens(cleanEmail);
      return {
        ok: true,
        status: 200,
        isNewAccount: false,
        isAdmin: true,
        isVip: true,
        email: cleanEmail,
        firstName: existing.firstName,
        lastName: existing.lastName,
        countryCode: existing.countryCode,
        ...tokens,
      };
    }

    const vipStatus = checkVipStatus(`email:${cleanEmail}`, null, null);
    return {
      ok: true,
      status: 200,
      isNewAccount: false,
      isAdmin: false,
      isVip: vipStatus.isVip,
      email: cleanEmail,
      firstName: existing.firstName,
      lastName: existing.lastName,
      countryCode: existing.countryCode,
      emailToken: signEmailToken(cleanEmail, false),
      vipToken:
        vipStatus.isVip && vipStatus.expiresAtMs
          ? signVipToken(`email:${cleanEmail}`, vipStatus.expiresAtMs)
          : undefined,
      expiresAtMs: vipStatus.expiresAtMs ?? undefined,
    };
  }

  if (mode === 'login') {
    return {
      ok: false,
      status: 404,
      error: isAdminEmailAddr
        ? 'Aucun mot de passe enregistré pour ce compte administrateur. Utilisez « Créer un compte » pour le configurer une première fois (ou connectez-vous avec Google).'
        : 'Aucun compte trouvé pour cet e-mail. Sélectionnez « Créer un compte ».',
    };
  }

  const record: EmailAccountRecord = {
    email: cleanEmail,
    firstName: firstName || (isAdminEmailAddr ? 'Moustapha' : ''),
    lastName: lastName || (isAdminEmailAddr ? 'Diarra' : ''),
    countryCode,
    passwordHash: hashPasswordScrypt(password),
    isAdmin: isAdminEmailAddr,
    accepted18: true,
    createdAt: nowIso,
    updatedAt: nowIso,
  };
  store.emailAccounts[cleanEmail] = record;
  saveStore(store);

  if (isAdminEmailAddr) {
    const tokens = issueAdminEmailTokens(cleanEmail);
    return {
      ok: true,
      status: 200,
      isNewAccount: true,
      isAdmin: true,
      isVip: true,
      email: cleanEmail,
      firstName: record.firstName,
      lastName: record.lastName,
      countryCode: record.countryCode,
      ...tokens,
    };
  }

  return {
    ok: true,
    status: 200,
    isNewAccount: true,
    isAdmin: false,
    isVip: false,
    email: cleanEmail,
    firstName: record.firstName,
    lastName: record.lastName,
    countryCode: record.countryCode,
    emailToken: signEmailToken(cleanEmail, false),
  };
}

// Google x509 public certs verification for Firebase ID Tokens (no IAM needed)
let certCache: { expiresAt: number; certs: Record<string, string> } | null = null;

async function getFirebasePublicCerts(forceRefresh = false): Promise<Record<string, string>> {
  if (!forceRefresh && certCache && certCache.expiresAt > Date.now()) {
    return certCache.certs;
  }
  try {
    const res = await fetch(
      'https://www.googleapis.com/robot/v1/metadata/x509/securetoken@system.gserviceaccount.com',
      { signal: AbortSignal.timeout(10000) }
    );
    if (!res.ok) {
      throw new Error(`HTTP ${res.status} lors de la récupération des certificats Firebase`);
    }
    const cacheControl = res.headers.get('cache-control') || '';
    const maxAgeMatch = cacheControl.match(/max-age=(\d+)/i);
    const ttlSec = maxAgeMatch ? Number.parseInt(maxAgeMatch[1], 10) : 3600;
    const certs = (await res.json()) as Record<string, string>;
    certCache = { expiresAt: Date.now() + ttlSec * 1000, certs };
    return certs;
  } catch (err) {
    if (certCache?.certs) {
      return certCache.certs;
    }
    throw err;
  }
}

let cachedFirebaseConfig: { projectId: string; firestoreDatabaseId: string } | null = null;
function getFirebaseConfig(): { projectId: string; firestoreDatabaseId: string } | null {
  if (cachedFirebaseConfig) return cachedFirebaseConfig;
  try {
    const candidates = [
      path.join(PROJECT_ROOT, 'firebase-applet-config.json'),
      path.join(process.cwd(), 'firebase-applet-config.json'),
    ];
    const cfgPath = candidates.find((p) => fs.existsSync(p));
    if (cfgPath) {
      const cfg = JSON.parse(fs.readFileSync(cfgPath, 'utf-8')) as {
        projectId?: string;
        firestoreDatabaseId?: string;
      };
      if (cfg.projectId) {
        cachedFirebaseConfig = {
          projectId: cfg.projectId,
          firestoreDatabaseId:
            cfg.firestoreDatabaseId || 'ai-studio-livefeed1x-a0be2da8-850d-410f-899d-8c2b6f44fb53',
        };
        return cachedFirebaseConfig;
      }
    }
  } catch {
    // Ignore missing config
  }
  return null;
}

export interface VerifiedFirebaseUser {
  uid: string;
  email: string | null;
  emailVerified: boolean;
  isAdmin: boolean;
}

export function extractRawAuthToken(authHeaderOrToken?: string | string[]): string | null {
  const raw = Array.isArray(authHeaderOrToken) ? authHeaderOrToken[0] : authHeaderOrToken;
  if (!raw || typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;
  if (trimmed.toLowerCase().startsWith('bearer ')) {
    return trimmed.slice(7).trim() || null;
  }
  return trimmed;
}

export async function verifyFirebaseIdToken(
  authHeaderOrToken?: string | string[]
): Promise<VerifiedFirebaseUser | null> {
  const token = extractRawAuthToken(authHeaderOrToken);
  if (!token) return null;
  if (token.startsWith('admphone.')) {
    return verifyAdminPhoneToken(token);
  }
  const parts = token.split('.');
  if (parts.length !== 3) return null;

  try {
    const header = JSON.parse(Buffer.from(parts[0], 'base64url').toString('utf-8')) as {
      alg?: string;
      kid?: string;
    };
    const payload = JSON.parse(Buffer.from(parts[1], 'base64url').toString('utf-8')) as {
      aud?: string;
      iss?: string;
      sub?: string;
      exp?: number;
      email?: string;
      email_verified?: boolean;
    };

    const cfg = getFirebaseConfig();
    const projectId = cfg?.projectId ?? null;
    if (!projectId || header.alg !== 'RS256' || !header.kid) return null;
    if (payload.aud !== projectId) return null;
    if (payload.iss !== `https://securetoken.google.com/${projectId}`) return null;
    if (!payload.sub || typeof payload.exp !== 'number' || payload.exp * 1000 <= Date.now()) {
      return null;
    }

    let certs = await getFirebasePublicCerts(false);
    let pem = certs[header.kid];
    if (!pem) {
      certs = await getFirebasePublicCerts(true);
      pem = certs[header.kid];
    }
    if (!pem) return null;

    const verifier = crypto.createVerify('RSA-SHA256');
    verifier.update(`${parts[0]}.${parts[1]}`);
    verifier.end();
    const valid = verifier.verify(pem, Buffer.from(parts[2], 'base64url'));
    if (!valid) return null;

    const email = typeof payload.email === 'string' ? payload.email.toLowerCase() : null;
    const emailVerified = Boolean(payload.email_verified);
    const isAdmin = Boolean(email && emailVerified && ADMIN_EMAILS.has(email));

    return {
      uid: payload.sub,
      email,
      emailVerified,
      isAdmin,
    };
  } catch {
    return null;
  }
}

const firestoreVipCache = new Map<
  string,
  { checkedAt: number; isVip: boolean; expiresAtMs: number | null; source: string | null }
>();

export async function checkFirestoreVipEntitlement(
  uid: string,
  rawFirebaseToken: string
): Promise<{ isVip: boolean; expiresAtMs: number | null; source: string | null; plan: string | null }> {
  const cached = firestoreVipCache.get(uid);
  const now = Date.now();
  if (cached && now - cached.checkedAt < 2 * 60 * 1000) {
    if (cached.isVip && cached.expiresAtMs && cached.expiresAtMs > now) {
      return { isVip: true, expiresAtMs: cached.expiresAtMs, source: cached.source, plan: 'vip_premium_30d' };
    }
    return { isVip: false, expiresAtMs: null, source: null, plan: null };
  }

  const cfg = getFirebaseConfig();
  if (!cfg) {
    return { isVip: false, expiresAtMs: null, source: null, plan: null };
  }

  try {
    const dbName = encodeURIComponent(cfg.firestoreDatabaseId);
    const url = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(cfg.projectId)}/databases/${dbName}/documents/vipEntitlements/${encodeURIComponent(uid)}`;
    const res = await fetch(url, {
      headers: { Authorization: `Bearer ${rawFirebaseToken}` },
      signal: AbortSignal.timeout(4500),
    });
    if (!res.ok) {
      firestoreVipCache.set(uid, { checkedAt: now, isVip: false, expiresAtMs: null, source: null });
      return { isVip: false, expiresAtMs: null, source: null, plan: null };
    }
    const docJson = (await res.json()) as {
      fields?: {
        active?: { booleanValue?: boolean };
        expiresAtMs?: { integerValue?: string; doubleValue?: number };
        source?: { stringValue?: string };
      };
    };
    const active = Boolean(docJson.fields?.active?.booleanValue);
    const rawExp = docJson.fields?.expiresAtMs?.integerValue ?? docJson.fields?.expiresAtMs?.doubleValue;
    const expiresAtMs = rawExp !== undefined ? Number(rawExp) : 0;
    const source = docJson.fields?.source?.stringValue ?? 'wave';
    const valid = active && Number.isFinite(expiresAtMs) && expiresAtMs > now;
    firestoreVipCache.set(uid, {
      checkedAt: now,
      isVip: valid,
      expiresAtMs: valid ? expiresAtMs : null,
      source: valid ? source : null,
    });
    if (valid) {
      return { isVip: true, expiresAtMs, source, plan: 'vip_premium_30d' };
    }
  } catch {
    // Ignore transient Firestore REST lookup error
  }
  return { isVip: false, expiresAtMs: null, source: null, plan: null };
}

export function resolveSubjectId(
  firebaseUser: VerifiedFirebaseUser | null,
  clientId?: string | null,
  phoneKey?: string | null
): string {
  if (firebaseUser?.uid) return `uid:${firebaseUser.uid}`;
  if (phoneKey) return `phone:${phoneKey}`;
  const cleanClient = (clientId || '').replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 64);
  return cleanClient ? `anon:${cleanClient}` : 'anon:guest';
}

export function isIdentityVipDisabled(
  subjectId: string,
  phoneKey?: string | null,
  email?: string | null
): boolean {
  const cleanEmail = email ? email.trim().toLowerCase() : null;
  if (isProtectedAdminIdentity(subjectId, phoneKey, cleanEmail)) return false;
  const store = loadStore();
  if (phoneKey) {
    const acc = store.phoneAccounts[phoneKey];
    if (acc?.vipDisabled) return true;
    const phoneGrant = store.vipGrants[`phone:${phoneKey}`];
    if (phoneGrant && !phoneGrant.active) return true;
  }
  if (cleanEmail) {
    const emailAcc = store.emailAccounts?.[cleanEmail];
    if (emailAcc?.vipDisabled) return true;
    const emailGrant = store.vipGrants[`email:${cleanEmail}`];
    if (emailGrant && !emailGrant.active) return true;
  }
  const subjectGrant = store.vipGrants[subjectId];
  if (subjectGrant && !subjectGrant.active) return true;
  return false;
}

export function checkVipStatus(
  subjectId: string,
  vipToken?: string | null,
  phoneKey?: string | null,
  email?: string | null
): { isVip: boolean; expiresAtMs: number | null; source: string | null; plan: string | null } {
  const store = loadStore();
  const now = Date.now();
  const cleanEmail = email ? email.trim().toLowerCase() : null;

  if (isProtectedAdminIdentity(subjectId, phoneKey, cleanEmail)) {
    const adminGrant =
      store.vipGrants[`phone:${ADMIN_PHONE_KEY}`] ||
      store.vipGrants[`uid:${ADMIN_PHONE_UID}`] ||
      store.vipGrants[subjectId];
    return {
      isVip: true,
      expiresAtMs:
        adminGrant && adminGrant.expiresAtMs > now
          ? adminGrant.expiresAtMs
          : now + 30 * 24 * 60 * 60 * 1000,
      source: 'admin',
      plan: 'vip_premium_30d',
    };
  }

  if (phoneKey) {
    const acc = store.phoneAccounts[phoneKey];
    if (acc?.vipDisabled) {
      return { isVip: false, expiresAtMs: null, source: null, plan: null };
    }
  }

  if (cleanEmail) {
    const emailAcc = store.emailAccounts?.[cleanEmail];
    if (emailAcc?.vipDisabled) {
      return { isVip: false, expiresAtMs: null, source: null, plan: null };
    }
  }

  const subjectGrant = store.vipGrants[subjectId];
  const phoneGrant = phoneKey ? store.vipGrants[`phone:${phoneKey}`] : undefined;
  const emailGrant = cleanEmail ? store.vipGrants[`email:${cleanEmail}`] : undefined;

  if (subjectGrant && !subjectGrant.active) {
    return { isVip: false, expiresAtMs: null, source: null, plan: null };
  }
  if (phoneGrant && !phoneGrant.active) {
    return { isVip: false, expiresAtMs: null, source: null, plan: null };
  }
  if (emailGrant && !emailGrant.active) {
    return { isVip: false, expiresAtMs: null, source: null, plan: null };
  }

  const activeGrant =
    phoneGrant && phoneGrant.active && phoneGrant.expiresAtMs > now
      ? phoneGrant
      : emailGrant && emailGrant.active && emailGrant.expiresAtMs > now
        ? emailGrant
        : subjectGrant && subjectGrant.active && subjectGrant.expiresAtMs > now
          ? subjectGrant
          : null;

  if (activeGrant) {
    return {
      isVip: true,
      expiresAtMs: activeGrant.expiresAtMs,
      source: activeGrant.source,
      plan: activeGrant.plan,
    };
  }

  if (phoneKey) {
    const acc = store.phoneAccounts[phoneKey];
    if (acc && !acc.vipDisabled && acc.vipExpiresAtMs && acc.vipExpiresAtMs > now) {
      return {
        isVip: true,
        expiresAtMs: acc.vipExpiresAtMs,
        source: acc.vipSource || 'wave',
        plan: 'vip_premium_30d',
      };
    }
  }

  if (cleanEmail) {
    const emailAcc = store.emailAccounts?.[cleanEmail];
    if (emailAcc && !emailAcc.vipDisabled && emailAcc.vipExpiresAtMs && emailAcc.vipExpiresAtMs > now) {
      return {
        isVip: true,
        expiresAtMs: emailAcc.vipExpiresAtMs,
        source: emailAcc.vipSource || 'admin',
        plan: 'vip_premium_30d',
      };
    }
  }

  const verifiedToken = verifyVipToken(vipToken);
  if (verifiedToken && verifiedToken.exp > now) {
    const tokGrant = store.vipGrants[verifiedToken.sub];
    if (tokGrant && !tokGrant.active) {
      return { isVip: false, expiresAtMs: null, source: null, plan: null };
    }
    return {
      isVip: true,
      expiresAtMs: verifiedToken.exp,
      source: 'code',
      plan: 'vip_premium_30d',
    };
  }
  return { isVip: false, expiresAtMs: null, source: null, plan: null };
}

export function activateVipWithCode(
  rawCode: string,
  subjectId: string,
  redeemedByLabel?: string
): { ok: true; expiresAtMs: number; vipToken: string } | { ok: false; error: string } {
  const normalized = rawCode.trim().toUpperCase();
  if (normalized.length < 4 || normalized.length > 48) {
    return { ok: false, error: 'Format de code VIP invalide.' };
  }

  const candidateHash = hashCode(normalized);
  const store = loadStore();

  const envHashes = (process.env.VIP_CODE_HASHES || '')
    .split(',')
    .map((h) => h.trim().toLowerCase())
    .filter(Boolean);

  let durationDays = 30;
  let matchedLabel = 'VIP-30D';
  let matchedExtra: ExtraVipCodeRecord | undefined;

  if (candidateHash === BOOTSTRAP_VIP_HASH || envHashes.includes(candidateHash)) {
    store.bootstrapUsedCount += 1;
  } else {
    matchedExtra = store.extraCodes.find(
      (c) => c.codeHash === candidateHash && c.active && c.usedCount < c.maxUses
    );
    if (!matchedExtra) {
      return { ok: false, error: 'Code VIP inconnu, expiré ou limite atteinte.' };
    }
    matchedExtra.usedCount += 1;
    if (redeemedByLabel && redeemedByLabel.trim()) {
      matchedExtra.redeemedBy = redeemedByLabel.trim().slice(0, 120);
    } else if (!matchedExtra.redeemedBy) {
      matchedExtra.redeemedBy = subjectId.slice(0, 80);
    }
    durationDays = matchedExtra.durationDays;
    matchedLabel = matchedExtra.label;
  }

  const expiresAtMs = Date.now() + durationDays * 24 * 60 * 60 * 1000;
  store.vipGrants[subjectId] = {
    subjectId,
    plan: 'vip_premium_30d',
    active: true,
    expiresAtMs,
    source: 'code',
    label: matchedLabel,
    updatedAt: new Date().toISOString(),
  };
  saveStore(store);

  const vipToken = signVipToken(subjectId, expiresAtMs);
  return { ok: true, expiresAtMs, vipToken };
}

export function grantVipToSubject(
  subjectId: string,
  source: 'wave' | 'moov' | 'melbet' | 'admin',
  durationDays = 30,
  label = 'VIP-ADMIN'
) {
  const store = loadStore();
  const expiresAtMs = Date.now() + durationDays * 24 * 60 * 60 * 1000;
  store.vipGrants[subjectId] = {
    subjectId,
    plan: 'vip_premium_30d',
    active: true,
    expiresAtMs,
    source,
    label,
    updatedAt: new Date().toISOString(),
  };
  saveStore(store);
  return store.vipGrants[subjectId];
}

export const FREE_WINDOW_MS = 24 * 60 * 60 * 1000; // 24 heures (réinitialisation quotidienne)
export const FREE_SIGNAL_WINDOW_MS = 60 * 60 * 1000; // 1 heure (1 signal gratuit / 1h)
export const VIP_SIGNAL_WINDOW_MS = 2 * 60 * 60 * 1000; // 2 heures (1 signal VIP / 2h)
export const VIP_WINDOW_MS = VIP_SIGNAL_WINDOW_MS;
export const FREE_FOOTBALL_DAILY_LIMIT = 2;
export const FREE_BASKETBALL_DAILY_LIMIT = 1;
export const FREE_MATCH_LIMIT = FREE_FOOTBALL_DAILY_LIMIT + FREE_BASKETBALL_DAILY_LIMIT;

export type FreeQuotaSportCategory = 'football' | 'basketball' | 'other';

export function resolveMatchQuotaSport(sportId?: number, sportName?: string): FreeQuotaSportCategory {
  if (sportId === 1) return 'football';
  if (sportId === 3) return 'basketball';
  if (typeof sportId === 'number' && sportId > 0) {
    return 'other';
  }
  const sn = String(sportName || '').trim().toLowerCase();
  if (/(football|soccer)/i.test(sn) && !/(virtuel|virtual|fifa|sega)/i.test(sn)) {
    return 'football';
  }
  if (/basket/i.test(sn) && !/(virtuel|virtual)/i.test(sn)) {
    return 'basketball';
  }
  return 'other';
}

function getNextUtcMidnightMs(): number {
  const now = new Date();
  return Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + 1, 0, 0, 0, 0);
}

export interface FreeQuotaInfo {
  remaining: number;
  usedCount: number;
  limit: number;
  footballRemaining: number;
  footballUsed: number;
  footballLimit: number;
  basketballRemaining: number;
  basketballUsed: number;
  basketballLimit: number;
  dateKey: string;
  windowResetAtMs: number;
  matchIds: number[];
  footballMatchIds: number[];
  basketballMatchIds: number[];
}

export function getFreeQuotaInfo(subjectId: string): FreeQuotaInfo {
  const store = loadStore();
  const dateKey = getTodayDateKey();
  const entry = store.freeQuotas[subjectId];
  const isToday = entry?.dateKey === dateKey;
  const footballMatchIds =
    isToday && Array.isArray(entry?.footballMatchIds) ? entry.footballMatchIds : [];
  const basketballMatchIds =
    isToday && Array.isArray(entry?.basketballMatchIds) ? entry.basketballMatchIds : [];

  const footballRemaining = Math.max(0, FREE_FOOTBALL_DAILY_LIMIT - footballMatchIds.length);
  const basketballRemaining = Math.max(0, FREE_BASKETBALL_DAILY_LIMIT - basketballMatchIds.length);

  return {
    remaining: footballRemaining + basketballRemaining,
    usedCount: footballMatchIds.length + basketballMatchIds.length,
    limit: FREE_MATCH_LIMIT,
    footballRemaining,
    footballUsed: footballMatchIds.length,
    footballLimit: FREE_FOOTBALL_DAILY_LIMIT,
    basketballRemaining,
    basketballUsed: basketballMatchIds.length,
    basketballLimit: FREE_BASKETBALL_DAILY_LIMIT,
    dateKey,
    windowResetAtMs: getNextUtcMidnightMs(),
    matchIds: [...footballMatchIds, ...basketballMatchIds],
    footballMatchIds,
    basketballMatchIds,
  };
}

export function consumeFreeMatchQuota(
  subjectId: string,
  matchId: number,
  sportId?: number,
  sportName?: string
): {
  allowed: boolean;
  sportCategory: FreeQuotaSportCategory;
  reason?: string;
  remaining: number;
  footballRemaining: number;
  footballLimit: number;
  basketballRemaining: number;
  basketballLimit: number;
  windowResetAtMs: number;
} {
  const store = loadStore();
  const dateKey = getTodayDateKey();
  const sportCategory = resolveMatchQuotaSport(sportId, sportName);

  if (isProtectedAdminIdentity(subjectId)) {
    return {
      allowed: true,
      sportCategory,
      remaining: 999,
      footballRemaining: FREE_FOOTBALL_DAILY_LIMIT,
      footballLimit: FREE_FOOTBALL_DAILY_LIMIT,
      basketballRemaining: FREE_BASKETBALL_DAILY_LIMIT,
      basketballLimit: FREE_BASKETBALL_DAILY_LIMIT,
      windowResetAtMs: getNextUtcMidnightMs(),
    };
  }

  let entry = store.freeQuotas[subjectId];
  if (!entry || entry.dateKey !== dateKey) {
    entry = {
      dateKey,
      footballMatchIds: [],
      basketballMatchIds: [],
    };
  }
  const footballMatchIds = Array.isArray(entry.footballMatchIds) ? [...entry.footballMatchIds] : [];
  const basketballMatchIds = Array.isArray(entry.basketballMatchIds) ? [...entry.basketballMatchIds] : [];

  const buildSnapshot = (allowed: boolean, reason?: string) => {
    const footballRemaining = Math.max(0, FREE_FOOTBALL_DAILY_LIMIT - footballMatchIds.length);
    const basketballRemaining = Math.max(0, FREE_BASKETBALL_DAILY_LIMIT - basketballMatchIds.length);
    return {
      allowed,
      sportCategory,
      reason,
      remaining: footballRemaining + basketballRemaining,
      footballRemaining,
      footballLimit: FREE_FOOTBALL_DAILY_LIMIT,
      basketballRemaining,
      basketballLimit: FREE_BASKETBALL_DAILY_LIMIT,
      windowResetAtMs: getNextUtcMidnightMs(),
    };
  };

  if (sportCategory === 'other') {
    return buildSnapshot(
      false,
      'Ce sport est réservé à l’Abonnement VIP Premium. Accès gratuit du jour : 2 matchs Football + 1 match Basket (3 matchs gratuits/jour) par numéro de compte.'
    );
  }

  if (sportCategory === 'football') {
    if (footballMatchIds.includes(matchId)) {
      return buildSnapshot(true);
    }
    if (footballMatchIds.length >= FREE_FOOTBALL_DAILY_LIMIT) {
      return buildSnapshot(
        false,
        'Vos 2 matchs de Football gratuits du jour sont déjà utilisés pour ce numéro de compte. Passez à l’Abonnement VIP Premium pour débloquer tous les détails.'
      );
    }
    footballMatchIds.push(matchId);
  } else {
    if (basketballMatchIds.includes(matchId)) {
      return buildSnapshot(true);
    }
    if (basketballMatchIds.length >= FREE_BASKETBALL_DAILY_LIMIT) {
      return buildSnapshot(
        false,
        'Votre match de Basketball gratuit du jour est déjà utilisé pour ce numéro de compte. Passez à l’Abonnement VIP Premium pour débloquer tous les détails.'
      );
    }
    basketballMatchIds.push(matchId);
  }

  store.freeQuotas[subjectId] = {
    dateKey,
    footballMatchIds,
    basketballMatchIds,
  };
  saveStore(store);
  return buildSnapshot(true);
}

export function isPaymentRefUsed(provider: 'wave' | 'moov' | 'melbet', reference: string): boolean {
  const store = loadStore();
  const refKey = `${provider}_${reference.trim().toUpperCase()}`;
  return Boolean(store.paymentRefs[refKey]);
}

export function registerPaymentRef(record: UsedPaymentRefRecord) {
  const store = loadStore();
  store.paymentRefs[record.refKey] = record;
  saveStore(store);
}

export function listAllPaymentRefs(): UsedPaymentRefRecord[] {
  const store = loadStore();
  return Object.values(store.paymentRefs).sort((a, b) =>
    b.createdAt.localeCompare(a.createdAt)
  );
}

export function listPaymentsForViewer(
  subjectId: string,
  phoneKey?: string | null
): UsedPaymentRefRecord[] {
  const store = loadStore();
  return Object.values(store.paymentRefs)
    .filter((p) => {
      if (p.subjectId === subjectId) return true;
      if (phoneKey) {
        if (p.subjectId === `phone:${phoneKey}`) return true;
        const pKey = parsePhoneKeyFromLabel(p.accountPhone || p.email);
        if (pKey && pKey === phoneKey) return true;
      }
      return false;
    })
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
    .map((p) => ({
      ...p,
      screenshotDataUrl: undefined,
    }));
}

function revokeSubjectAndPhoneVip(store: ServerStoreData, subjectId: string, phoneKey: string | null, reason: string) {
  if (isProtectedAdminIdentity(subjectId, phoneKey)) {
    return;
  }
  const nowIso = new Date().toISOString();
  const existingGrant = store.vipGrants[subjectId];
  store.vipGrants[subjectId] = {
    subjectId,
    plan: 'vip_premium_30d',
    active: false,
    expiresAtMs: 0,
    source: existingGrant?.source ?? 'admin',
    label: reason,
    updatedAt: nowIso,
  };
  if (phoneKey) {
    const phoneSubject = `phone:${phoneKey}`;
    const existingPhoneGrant = store.vipGrants[phoneSubject];
    store.vipGrants[phoneSubject] = {
      subjectId: phoneSubject,
      plan: 'vip_premium_30d',
      active: false,
      expiresAtMs: 0,
      source: existingPhoneGrant?.source ?? 'admin',
      label: reason,
      updatedAt: nowIso,
    };
    const acc = store.phoneAccounts[phoneKey];
    if (acc) {
      acc.vipDisabled = true;
      acc.vipDisabledReason = reason;
      acc.vipExpiresAtMs = null;
      acc.vipSource = null;
      acc.updatedAt = nowIso;
    }
  }
}

export function reviewServerPaymentRef(
  refKey: string,
  status: 'validé' | 'refusé' | 'désactivé',
  reviewedBy: string,
  reviewNote?: string
): UsedPaymentRefRecord | null {
  const store = loadStore();
  const existing = store.paymentRefs[refKey];
  if (!existing) return null;
  const nowIso = new Date().toISOString();
  const phoneKey =
    parsePhoneKeyFromLabel(existing.accountPhone || existing.email) ||
    (existing.subjectId.startsWith('phone:') ? existing.subjectId.slice(6) : null);

  existing.status = status;
  existing.reviewedBy = reviewedBy;
  existing.reviewNote =
    reviewNote ||
    (status === 'validé'
      ? 'Validé pour 30 jours par administrateur'
      : status === 'refusé'
        ? 'Refusé : Faux reçu / Fausse date — Pas de VIP'
        : 'Compte désactivé — Pas de VIP');
  existing.updatedAt = nowIso;

  if (status === 'validé') {
    const expiresAtMs = Date.now() + 30 * 24 * 60 * 60 * 1000;
    existing.vipExpiresAtMs = expiresAtMs;
    store.vipGrants[existing.subjectId] = {
      subjectId: existing.subjectId,
      plan: 'vip_premium_30d',
      active: true,
      expiresAtMs,
      source: existing.provider,
      label: existing.reference,
      updatedAt: nowIso,
    };
    if (phoneKey) {
      store.vipGrants[`phone:${phoneKey}`] = {
        subjectId: `phone:${phoneKey}`,
        plan: 'vip_premium_30d',
        active: true,
        expiresAtMs,
        source: existing.provider,
        label: existing.reference,
        updatedAt: nowIso,
      };
      const acc = store.phoneAccounts[phoneKey];
      if (acc) {
        acc.vipDisabled = false;
        acc.vipDisabledReason = undefined;
        acc.vipExpiresAtMs = expiresAtMs;
        acc.vipSource = existing.provider;
        acc.updatedAt = nowIso;
      }
    }
  } else {
    existing.vipExpiresAtMs = null;
    revokeSubjectAndPhoneVip(
      store,
      existing.subjectId,
      phoneKey,
      status === 'refusé' ? 'Faux reçu / Date invalide — Pas de VIP' : 'Désactivé — Pas de VIP'
    );
  }

  saveStore(store);
  return existing;
}

export interface AdminPhoneAccountSummary {
  accountType?: 'phone' | 'email';
  accountKey?: string;
  email?: string | null;
  displayName?: string | null;
  uid?: string | null;
  phoneKey: string;
  accountPhone: string;
  countryCode: string;
  phone: string;
  isAdmin: boolean;
  isVip: boolean;
  vipDisabled: boolean;
  vipExpiresAtMs: number | null;
  vipSource: string | null;
  paymentsCount: number;
  lastPaymentStatus: string | null;
  lastPaymentRef: string | null;
  lastPaymentDate: string | null;
  createdAt: string;
  updatedAt: string;
}

export function listAdminPhoneAccounts(): AdminPhoneAccountSummary[] {
  const store = loadStore();
  const now = Date.now();
  const byKey = new Map<string, AdminPhoneAccountSummary>();

  for (const acc of Object.values(store.phoneAccounts)) {
    const grant = store.vipGrants[`phone:${acc.phoneKey}`];
    const isAdminAcc = acc.countryCode === '+223' && acc.phone === '96158059';
    const expiresAtMs = grant?.active ? grant.expiresAtMs : acc.vipExpiresAtMs ?? null;
    const isVip =
      isAdminAcc ||
      Boolean(
        !acc.vipDisabled &&
          ((grant?.active && grant.expiresAtMs > now) || (expiresAtMs && expiresAtMs > now))
      );
    byKey.set(acc.phoneKey, {
      accountType: 'phone',
      accountKey: acc.phoneKey,
      email: null,
      displayName: null,
      phoneKey: acc.phoneKey,
      accountPhone: `${acc.countryCode} ${acc.phone}`,
      countryCode: acc.countryCode,
      phone: acc.phone,
      isAdmin: isAdminAcc,
      isVip,
      vipDisabled: isAdminAcc ? false : Boolean(acc.vipDisabled),
      vipExpiresAtMs: isVip ? expiresAtMs ?? now + 30 * 24 * 60 * 60 * 1000 : null,
      vipSource: isAdminAcc ? 'admin' : isVip ? grant?.source ?? acc.vipSource ?? null : null,
      paymentsCount: 0,
      lastPaymentStatus: null,
      lastPaymentRef: null,
      lastPaymentDate: null,
      createdAt: acc.createdAt,
      updatedAt: acc.updatedAt,
    });
  }

  for (const emailAcc of Object.values(store.emailAccounts ?? {})) {
    const cleanEmail = emailAcc.email.trim().toLowerCase();
    const key = `email:${cleanEmail}`;
    const grant = store.vipGrants[key];
    const isAdminAcc = Boolean(emailAcc.isAdmin || ADMIN_EMAILS.has(cleanEmail));
    const expiresAtMs = grant?.active ? grant.expiresAtMs : emailAcc.vipExpiresAtMs ?? null;
    const isVip =
      isAdminAcc ||
      Boolean(
        !emailAcc.vipDisabled &&
          (!grant || grant.active) &&
          ((grant?.active && grant.expiresAtMs > now) || (expiresAtMs && expiresAtMs > now))
      );
    const fullName = `${emailAcc.firstName || ''} ${emailAcc.lastName || ''}`.trim();
    byKey.set(key, {
      accountType: 'email',
      accountKey: key,
      email: cleanEmail,
      displayName: fullName || null,
      phoneKey: key,
      accountPhone: cleanEmail,
      countryCode: emailAcc.countryCode || '',
      phone: '',
      isAdmin: isAdminAcc,
      isVip,
      vipDisabled: isAdminAcc ? false : Boolean(emailAcc.vipDisabled || (grant && !grant.active)),
      vipExpiresAtMs: isVip ? expiresAtMs ?? now + 30 * 24 * 60 * 60 * 1000 : null,
      vipSource: isAdminAcc ? 'admin' : isVip ? grant?.source ?? emailAcc.vipSource ?? null : null,
      paymentsCount: 0,
      lastPaymentStatus: null,
      lastPaymentRef: null,
      lastPaymentDate: null,
      createdAt: emailAcc.createdAt,
      updatedAt: emailAcc.updatedAt,
    });
  }

  // Include standalone email VIP grants created by admin (e.g. Google users before email login)
  for (const [subKey, grant] of Object.entries(store.vipGrants)) {
    if (!subKey.startsWith('email:')) continue;
    if (byKey.has(subKey)) continue;
    const cleanEmail = subKey.slice(6).trim().toLowerCase();
    if (!cleanEmail) continue;
    const isAdminAcc = ADMIN_EMAILS.has(cleanEmail);
    const isVip = isAdminAcc || Boolean(grant.active && grant.expiresAtMs > now);
    byKey.set(subKey, {
      accountType: 'email',
      accountKey: subKey,
      email: cleanEmail,
      displayName: null,
      phoneKey: subKey,
      accountPhone: cleanEmail,
      countryCode: '',
      phone: '',
      isAdmin: isAdminAcc,
      isVip,
      vipDisabled: isAdminAcc ? false : !grant.active,
      vipExpiresAtMs: isVip ? grant.expiresAtMs : null,
      vipSource: isAdminAcc ? 'admin' : isVip ? grant.source : null,
      paymentsCount: 0,
      lastPaymentStatus: null,
      lastPaymentRef: null,
      lastPaymentDate: null,
      createdAt: grant.updatedAt,
      updatedAt: grant.updatedAt,
    });
  }

  const sortedPayments = listAllPaymentRefs();
  for (const pay of sortedPayments) {
    const pKey =
      parsePhoneKeyFromLabel(pay.accountPhone || pay.email) ||
      (pay.subjectId.startsWith('phone:') ? pay.subjectId.slice(6) : null);
    const emailFromPay =
      pay.email && pay.email.includes('@')
        ? pay.email.trim().toLowerCase()
        : pay.subjectId.startsWith('email:')
          ? pay.subjectId.slice(6).trim().toLowerCase()
          : null;

    const targetKey = pKey || (emailFromPay ? `email:${emailFromPay}` : null);
    if (!targetKey) continue;

    let entry = byKey.get(targetKey);
    if (!entry) {
      if (pKey) {
        const [countryCode, phone] = pKey.split(':');
        const grant = store.vipGrants[`phone:${pKey}`] || store.vipGrants[pay.subjectId];
        const isVip = Boolean(grant?.active && grant.expiresAtMs > now);
        entry = {
          accountType: 'phone',
          accountKey: pKey,
          email: null,
          displayName: null,
          phoneKey: pKey,
          accountPhone: `${countryCode} ${phone}`,
          countryCode,
          phone,
          isAdmin: false,
          isVip,
          vipDisabled: grant ? !grant.active : false,
          vipExpiresAtMs: isVip ? grant.expiresAtMs : null,
          vipSource: isVip ? grant.source : null,
          paymentsCount: 0,
          lastPaymentStatus: null,
          lastPaymentRef: null,
          lastPaymentDate: null,
          createdAt: pay.createdAt,
          updatedAt: pay.updatedAt,
        };
      } else if (emailFromPay) {
        const grant = store.vipGrants[`email:${emailFromPay}`] || store.vipGrants[pay.subjectId];
        const isAdminAcc = ADMIN_EMAILS.has(emailFromPay);
        const isVip = isAdminAcc || Boolean(grant?.active && grant.expiresAtMs > now);
        entry = {
          accountType: 'email',
          accountKey: targetKey,
          email: emailFromPay,
          displayName: null,
          phoneKey: targetKey,
          accountPhone: emailFromPay,
          countryCode: '',
          phone: '',
          isAdmin: isAdminAcc,
          isVip,
          vipDisabled: isAdminAcc ? false : grant ? !grant.active : false,
          vipExpiresAtMs: isVip && grant ? grant.expiresAtMs : null,
          vipSource: isAdminAcc ? 'admin' : isVip && grant ? grant.source : null,
          paymentsCount: 0,
          lastPaymentStatus: null,
          lastPaymentRef: null,
          lastPaymentDate: null,
          createdAt: pay.createdAt,
          updatedAt: pay.updatedAt,
        };
      }
      if (entry) byKey.set(targetKey, entry);
    }
    if (!entry) continue;
    entry.paymentsCount += 1;
    if (!entry.lastPaymentRef) {
      entry.lastPaymentStatus = pay.status;
      entry.lastPaymentRef = pay.reference;
      entry.lastPaymentDate = pay.detectedDate || pay.createdAt.slice(0, 10);
    }
  }

  return Array.from(byKey.values()).sort((a, b) => {
    if (a.isVip !== b.isVip) return a.isVip ? -1 : 1;
    if (b.paymentsCount !== a.paymentsCount) return b.paymentsCount - a.paymentsCount;
    return b.updatedAt.localeCompare(a.updatedAt);
  });
}

export function setAdminEmailAccountVip(
  rawEmail: string,
  action: 'grant_30d' | 'grant' | 'disable' | 'revoke',
  reviewedBy: string,
  durationDays = 30
): AdminPhoneAccountSummary | null {
  const cleanEmail = rawEmail.trim().toLowerCase().replace(/^email:/, '');
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail) || cleanEmail.length > 160) return null;
  const isGrant = action === 'grant_30d' || action === 'grant';
  const key = `email:${cleanEmail}`;
  if (!isGrant && isProtectedAdminIdentity(key, null, cleanEmail)) {
    return listAdminPhoneAccounts().find((a) => a.phoneKey === key) ?? null;
  }

  const store = loadStore();
  if (!store.emailAccounts) {
    store.emailAccounts = {};
  }
  const nowIso = new Date().toISOString();
  const safeDays = Math.max(1, Math.min(365, Math.round(durationDays || 30)));

  if (!store.emailAccounts[cleanEmail]) {
    store.emailAccounts[cleanEmail] = {
      email: cleanEmail,
      firstName: '',
      lastName: '',
      countryCode: '',
      passwordHash: '',
      isAdmin: ADMIN_EMAILS.has(cleanEmail),
      accepted18: true,
      createdAt: nowIso,
      updatedAt: nowIso,
    };
  }
  const acc = store.emailAccounts[cleanEmail];

  if (isGrant) {
    const expiresAtMs = Date.now() + safeDays * 24 * 60 * 60 * 1000;
    acc.vipDisabled = false;
    acc.vipDisabledReason = undefined;
    acc.vipExpiresAtMs = expiresAtMs;
    acc.vipSource = 'admin';
    acc.updatedAt = nowIso;
    store.vipGrants[key] = {
      subjectId: key,
      plan: 'vip_premium_30d',
      active: true,
      expiresAtMs,
      source: 'admin',
      label: `VIP-${safeDays}J (${reviewedBy})`,
      updatedAt: nowIso,
    };
    for (const pay of Object.values(store.paymentRefs)) {
      const payEmail = (pay.email || '').trim().toLowerCase();
      if (payEmail === cleanEmail || pay.subjectId === key) {
        store.vipGrants[pay.subjectId] = {
          subjectId: pay.subjectId,
          plan: 'vip_premium_30d',
          active: true,
          expiresAtMs,
          source: pay.provider,
          label: pay.reference,
          updatedAt: nowIso,
        };
      }
    }
  } else {
    const reason = 'VIP retiré par l’administrateur';
    acc.vipDisabled = true;
    acc.vipDisabledReason = reason;
    acc.vipExpiresAtMs = null;
    acc.vipSource = null;
    acc.updatedAt = nowIso;
    const existingGrant = store.vipGrants[key];
    store.vipGrants[key] = {
      subjectId: key,
      plan: 'vip_premium_30d',
      active: false,
      expiresAtMs: 0,
      source: existingGrant?.source ?? 'admin',
      label: reason,
      updatedAt: nowIso,
    };
    for (const pay of Object.values(store.paymentRefs)) {
      const payEmail = (pay.email || '').trim().toLowerCase();
      if (payEmail === cleanEmail || pay.subjectId === key) {
        revokeSubjectAndPhoneVip(store, pay.subjectId, null, reason);
        if (pay.status === 'validé' || pay.status === 'en attente') {
          pay.status = 'désactivé';
          pay.vipExpiresAtMs = null;
          pay.reviewedBy = reviewedBy;
          pay.reviewNote = reason;
          pay.updatedAt = nowIso;
        }
      }
    }
  }

  saveStore(store);
  return listAdminPhoneAccounts().find((a) => a.phoneKey === key) ?? null;
}

export function setAdminPhoneAccountVip(
  phoneKey: string,
  action: 'grant_30d' | 'grant' | 'disable' | 'revoke',
  reviewedBy: string,
  durationDays = 30
): AdminPhoneAccountSummary | null {
  const cleanKey = parsePhoneKeyFromLabel(phoneKey) || phoneKey.trim();
  if (!/^\+\d{1,4}:\d{6,15}$/.test(cleanKey)) return null;
  const isGrant = action === 'grant_30d' || action === 'grant';
  if (!isGrant && isProtectedAdminIdentity(null, cleanKey)) {
    return listAdminPhoneAccounts().find((a) => a.phoneKey === cleanKey) ?? null;
  }
  const store = loadStore();
  const [countryCode, phone] = cleanKey.split(':');
  const nowIso = new Date().toISOString();
  const safeDays = Math.max(1, Math.min(365, Math.round(durationDays || 30)));

  if (!store.phoneAccounts[cleanKey]) {
    store.phoneAccounts[cleanKey] = {
      phoneKey: cleanKey,
      countryCode,
      phone,
      pinHash: '',
      accepted18: true,
      createdAt: nowIso,
      updatedAt: nowIso,
    };
  }
  const acc = store.phoneAccounts[cleanKey];

  if (isGrant) {
    const expiresAtMs = Date.now() + safeDays * 24 * 60 * 60 * 1000;
    acc.vipDisabled = false;
    acc.vipDisabledReason = undefined;
    acc.vipExpiresAtMs = expiresAtMs;
    acc.vipSource = 'admin';
    acc.updatedAt = nowIso;
    store.vipGrants[`phone:${cleanKey}`] = {
      subjectId: `phone:${cleanKey}`,
      plan: 'vip_premium_30d',
      active: true,
      expiresAtMs,
      source: 'admin',
      label: `VIP-${safeDays}J (${reviewedBy})`,
      updatedAt: nowIso,
    };
    for (const pay of Object.values(store.paymentRefs)) {
      const pKey = parsePhoneKeyFromLabel(pay.accountPhone || pay.email);
      if (pKey === cleanKey || pay.subjectId === `phone:${cleanKey}`) {
        store.vipGrants[pay.subjectId] = {
          subjectId: pay.subjectId,
          plan: 'vip_premium_30d',
          active: true,
          expiresAtMs,
          source: pay.provider,
          label: pay.reference,
          updatedAt: nowIso,
        };
      }
    }
  } else {
    const reason = 'VIP retiré par l’administrateur';
    revokeSubjectAndPhoneVip(store, `phone:${cleanKey}`, cleanKey, reason);
    for (const pay of Object.values(store.paymentRefs)) {
      const pKey = parsePhoneKeyFromLabel(pay.accountPhone || pay.email);
      if (pKey === cleanKey || pay.subjectId === `phone:${cleanKey}`) {
        revokeSubjectAndPhoneVip(store, pay.subjectId, cleanKey, reason);
        if (pay.status === 'validé' || pay.status === 'en attente') {
          pay.status = 'désactivé';
          pay.vipExpiresAtMs = null;
          pay.reviewedBy = reviewedBy;
          pay.reviewNote = reason;
          pay.updatedAt = nowIso;
        }
      }
    }
  }

  saveStore(store);
  return listAdminPhoneAccounts().find((a) => a.phoneKey === cleanKey) ?? null;
}

export function listAdminExtraCodes(): ExtraVipCodeRecord[] {
  const store = loadStore();
  return store.extraCodes;
}

function generateRandomVipCode(existingCodes: ExtraVipCodeRecord[]): string {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  for (let attempt = 0; attempt < 20; attempt += 1) {
    const bytes = crypto.randomBytes(8);
    let candidate = '';
    for (let i = 0; i < 8; i += 1) {
      candidate += alphabet[bytes[i] % alphabet.length];
    }
    const candidateHash = hashCode(candidate);
    if (!existingCodes.some((c) => c.codeHash === candidateHash)) {
      return candidate;
    }
  }
  return `RM${Date.now().toString(36).toUpperCase().slice(-6)}`;
}

export function addAdminVipCode(params: {
  rawCode?: string;
  plan?: string;
  label?: string;
  note?: string;
  durationDays: number;
  maxUses?: number;
  createdBy: string;
}): ExtraVipCodeRecord {
  const store = loadStore();
  const normalizedInput = (params.rawCode || '').trim().toUpperCase().replace(/\s+/g, '');
  const finalCode = normalizedInput.length >= 4 ? normalizedInput.slice(0, 48) : generateRandomVipCode(store.extraCodes);
  const codeHash = hashCode(finalCode);
  const cleanPlan = (params.plan || 'premium').trim().slice(0, 40) || 'premium';
  const cleanNote = (params.note || '').trim().slice(0, 120);
  const cleanLabel = (params.label || `${cleanPlan} · ${params.durationDays} j`).trim().slice(0, 60);
  const record: ExtraVipCodeRecord = {
    id: `code_${Date.now()}`,
    codeHash,
    displayCode: finalCode,
    plan: cleanPlan,
    label: cleanLabel,
    note: cleanNote || undefined,
    durationDays: Math.min(365, Math.max(1, params.durationDays || 30)),
    active: true,
    maxUses: Math.min(10000, Math.max(1, params.maxUses ?? 1)),
    usedCount: 0,
    createdBy: params.createdBy,
    createdAt: new Date().toISOString(),
  };
  store.extraCodes.unshift(record);
  saveStore(store);
  return record;
}

export function toggleAdminVipCode(id: string, active: boolean): ExtraVipCodeRecord | null {
  const store = loadStore();
  const found = store.extraCodes.find((c) => c.id === id);
  if (!found) return null;
  found.active = active;
  saveStore(store);
  return found;
}

export function recordDetectedSignals(signals: DetectedSignal[]): number {
  if (!Array.isArray(signals) || signals.length === 0) return 0;
  const store = loadStore();
  const nowIso = new Date().toISOString();
  let added = 0;

  for (const sig of signals) {
    if (!sig.id || !sig.matchId) continue;
    const existing = store.autoSignals[sig.id];
    if (existing) {
      // Never overwrite an already settled outcome or mutate the original prediction once recorded
      if (!existing.homeLogo && sig.homeLogo) existing.homeLogo = sig.homeLogo;
      if (!existing.awayLogo && sig.awayLogo) existing.awayLogo = sig.awayLogo;
      if (!existing.kickoffUnix && sig.kickoffUnix) existing.kickoffUnix = sig.kickoffUnix;
      continue;
    }

    store.autoSignals[sig.id] = {
      id: sig.id,
      matchId: sig.matchId,
      sportId: sig.sportId,
      sportLabel: sig.sportLabel,
      league: sig.league,
      homeTeam: sig.homeTeam,
      awayTeam: sig.awayTeam,
      homeLogo: sig.homeLogo,
      awayLogo: sig.awayLogo,
      marketType: sig.marketCategory,
      prediction: sig.marketSelection,
      exactScorePrediction: sig.exactScoreEstimation,
      halfTimePrediction: sig.firstHalfEstimation,
      odds: sig.odds,
      confidence: sig.confidence,
      tier: sig.tier,
      status: 'active',
      finalScore: '',
      kickoffUnix: sig.kickoffUnix,
      createdAt: nowIso,
      updatedAt: nowIso,
      settledAt: null,
    };
    added += 1;
  }

  if (added > 0) {
    const nowMs = Date.now();
    const maxAgeMs = 48 * 60 * 60 * 1000;
    const freshList = Object.values(store.autoSignals).filter((item) => {
      const ts = Date.parse(item.settledAt || item.createdAt);
      return Number.isNaN(ts) || nowMs - ts <= maxAgeMs;
    });
    if (freshList.length > 350) {
      freshList.sort((a, b) => (b.settledAt || b.createdAt).localeCompare(a.settledAt || a.createdAt));
    }
    const trimmed: Record<string, AutoRecordedSignalRecord> = {};
    for (const item of freshList.slice(0, 350)) {
      trimmed[item.id] = item;
    }
    store.autoSignals = trimmed;
    saveStore(store);
  }

  return added;
}

export function listAutoSignals(limitCount = 200): AutoRecordedSignalRecord[] {
  const store = loadStore();
  return Object.values(store.autoSignals)
    .sort((a, b) => (b.settledAt || b.createdAt).localeCompare(a.settledAt || a.createdAt))
    .slice(0, limitCount);
}

export function applyAutoSignalUpdates(
  updates: Array<{ id: string; status: 'won' | 'lost' | 'cancelled'; finalScore: string }>
): number {
  if (!Array.isArray(updates) || updates.length === 0) return 0;
  const store = loadStore();
  const nowIso = new Date().toISOString();
  let changed = 0;

  for (const upd of updates) {
    const existing = store.autoSignals[upd.id];
    if (!existing || existing.status !== 'active') continue;
    existing.status = upd.status;
    existing.finalScore = upd.finalScore;
    existing.updatedAt = nowIso;
    existing.settledAt = nowIso;
    changed += 1;
  }

  if (changed > 0) {
    saveStore(store);
  }
  return changed;
}

export function purgeAutoSignals(
  mode: 'all' | 'old' | 'settled' = 'all',
  maxAgeHours = 6
): { deletedCount: number; remainingCount: number } {
  const store = loadStore();
  const entries = Object.values(store.autoSignals);
  const before = entries.length;

  if (mode === 'all') {
    store.autoSignals = {};
    store.signalSlots = {};
    saveStore(store);
    return { deletedCount: before, remainingCount: 0 };
  }

  const nowMs = Date.now();
  const cutoffMs = Math.max(1, maxAgeHours) * 60 * 60 * 1000;
  const kept: Record<string, AutoRecordedSignalRecord> = {};

  for (const item of entries) {
    if (mode === 'settled' && item.status !== 'active') {
      continue;
    }
    if (mode === 'old') {
      const refIso = item.settledAt || item.createdAt;
      const ts = Date.parse(refIso);
      if (!Number.isNaN(ts) && nowMs - ts > cutoffMs) {
        continue;
      }
      if (item.status !== 'active' && !Number.isNaN(ts) && nowMs - ts > 60 * 60 * 1000) {
        continue;
      }
    }
    kept[item.id] = item;
  }

  store.autoSignals = kept;
  const remainingCount = Object.keys(kept).length;
  const deletedCount = before - remainingCount;
  if (deletedCount > 0) {
    saveStore(store);
  }
  return { deletedCount, remainingCount };
}

export function deleteSingleAutoSignal(id: string): boolean {
  const store = loadStore();
  if (!store.autoSignals[id]) return false;
  delete store.autoSignals[id];
  saveStore(store);
  return true;
}

export function resolveCuratedSignalsForSlot(
  sportId: number,
  candidates: DetectedSignal[]
): DetectedSignal[] {
  const store = loadStore();
  const now = Date.now();
  const freeWindowIdx = Math.floor(now / FREE_SIGNAL_WINDOW_MS);
  const vipWindowIdx = Math.floor(now / VIP_SIGNAL_WINDOW_MS);
  const freeKey = `free:${sportId}:${freeWindowIdx}`;
  const vipKey = `vip:${sportId}:${vipWindowIdx}`;
  let dirty = false;

  // Prune expired signal slots older than 6 hours
  for (const [key, slot] of Object.entries(store.signalSlots)) {
    if (slot.windowEndMs < now - 6 * 60 * 60 * 1000) {
      delete store.signalSlots[key];
      dirty = true;
    }
  }

  const candidateByMatch = new Map<number, DetectedSignal>();
  for (const c of candidates) {
    if (!candidateByMatch.has(c.matchId)) candidateByMatch.set(c.matchId, c);
  }

  // When signal updates are paused/stopped, return existing slots frozen without overwriting or rotating
  if (store.signalsAutoUpdateEnabled === false) {
    const frozenSlots = Object.values(store.signalSlots)
      .filter((s) => s.sportId === sportId)
      .sort((a, b) => b.windowStartMs - a.windowStartMs);
    const latestVip = frozenSlots.find((s) => s.tier === 'vip')?.signal;
    const latestFree = frozenSlots.find((s) => s.tier === 'free')?.signal;
    const frozenOut: DetectedSignal[] = [];
    if (latestFree) frozenOut.push(latestFree);
    if (latestVip && latestVip.matchId !== latestFree?.matchId) frozenOut.push(latestVip);
    return frozenOut;
  }

  // 1. Resolve VIP 2-hour slot (1 match / 2h — highest confidence)
  let vipSlot = store.signalSlots[vipKey];
  if (vipSlot) {
    const liveUpdate = candidateByMatch.get(vipSlot.signal.matchId);
    if (liveUpdate) {
      if (
        vipSlot.signal.isLive !== liveUpdate.isLive ||
        vipSlot.signal.minuteText !== liveUpdate.minuteText ||
        vipSlot.signal.currentScore !== liveUpdate.currentScore
      ) {
        dirty = true;
      }
      vipSlot.signal = {
        ...vipSlot.signal,
        isLive: liveUpdate.isLive,
        minuteText: liveUpdate.minuteText,
        currentScore: liveUpdate.currentScore,
      };
    }
  } else if (candidates.length > 0) {
    const existingFreeMatchId = store.signalSlots[freeKey]?.signal.matchId;
    const chosen =
      candidates.find((c) => c.matchId !== existingFreeMatchId) ?? candidates[0];
    vipSlot = {
      slotKey: vipKey,
      tier: 'vip',
      sportId,
      windowIdx: vipWindowIdx,
      windowStartMs: vipWindowIdx * VIP_SIGNAL_WINDOW_MS,
      windowEndMs: (vipWindowIdx + 1) * VIP_SIGNAL_WINDOW_MS,
      signal: {
        ...chosen,
        tier: 'vip',
        locked: false,
        cadenceLabel: '2 heures',
      },
      createdAt: new Date(now).toISOString(),
    };
    store.signalSlots[vipKey] = vipSlot;
    dirty = true;
  }

  // 2. Resolve Free 1-hour slot (1 match / 1h — distinct from VIP slot when possible)
  let freeSlot = store.signalSlots[freeKey];
  if (freeSlot) {
    const liveUpdate = candidateByMatch.get(freeSlot.signal.matchId);
    if (liveUpdate) {
      if (
        freeSlot.signal.isLive !== liveUpdate.isLive ||
        freeSlot.signal.minuteText !== liveUpdate.minuteText ||
        freeSlot.signal.currentScore !== liveUpdate.currentScore
      ) {
        dirty = true;
      }
      freeSlot.signal = {
        ...freeSlot.signal,
        isLive: liveUpdate.isLive,
        minuteText: liveUpdate.minuteText,
        currentScore: liveUpdate.currentScore,
      };
    }
  } else if (candidates.length > 0) {
    const vipMatchId = vipSlot?.signal.matchId;
    const chosen =
      candidates.find((c) => c.matchId !== vipMatchId) ?? candidates[0];
    freeSlot = {
      slotKey: freeKey,
      tier: 'free',
      sportId,
      windowIdx: freeWindowIdx,
      windowStartMs: freeWindowIdx * FREE_SIGNAL_WINDOW_MS,
      windowEndMs: (freeWindowIdx + 1) * FREE_SIGNAL_WINDOW_MS,
      signal: {
        ...chosen,
        tier: 'free',
        locked: false,
        cadenceLabel: '1 heure',
      },
      createdAt: new Date(now).toISOString(),
    };
    store.signalSlots[freeKey] = freeSlot;
    dirty = true;
  }

  if (dirty) {
    saveStore(store);
  }

  const out: DetectedSignal[] = [];
  if (freeSlot) out.push(freeSlot.signal);
  if (vipSlot && vipSlot.signal.matchId !== freeSlot?.signal.matchId) {
    out.push(vipSlot.signal);
  }
  return out;
}

export const FREE_COUPON_DAILY_LIMIT = 2;

function getTodayDateKey(): string {
  return new Date().toISOString().slice(0, 10);
}

export function getFreeCouponQuota(subjectId: string): {
  remaining: number;
  used: number;
  limit: number;
  dateKey: string;
} {
  const store = loadStore();
  const dateKey = getTodayDateKey();
  const entry = store.couponDailyQuotas[subjectId];
  const used = entry && entry.dateKey === dateKey ? entry.used : 0;
  return {
    remaining: Math.max(0, FREE_COUPON_DAILY_LIMIT - used),
    used,
    limit: FREE_COUPON_DAILY_LIMIT,
    dateKey,
  };
}

export function consumeFreeCouponQuota(subjectId: string): {
  allowed: boolean;
  remaining: number;
  used: number;
  limit: number;
  dateKey: string;
} {
  const store = loadStore();
  const dateKey = getTodayDateKey();
  let entry = store.couponDailyQuotas[subjectId];
  if (!entry || entry.dateKey !== dateKey) {
    entry = { dateKey, used: 0 };
  }
  if (entry.used >= FREE_COUPON_DAILY_LIMIT) {
    return {
      allowed: false,
      remaining: 0,
      used: entry.used,
      limit: FREE_COUPON_DAILY_LIMIT,
      dateKey,
    };
  }
  entry.used += 1;
  store.couponDailyQuotas[subjectId] = entry;
  saveStore(store);
  return {
    allowed: true,
    remaining: Math.max(0, FREE_COUPON_DAILY_LIMIT - entry.used),
    used: entry.used,
    limit: FREE_COUPON_DAILY_LIMIT,
    dateKey,
  };
}

export function saveGeneratedCoupon(subjectId: string, coupon: GeneratedCouponRecord): GeneratedCouponRecord[] {
  const store = loadStore();
  const existing = Array.isArray(store.generatedCoupons[subjectId])
    ? store.generatedCoupons[subjectId]
    : [];
  const next = [coupon, ...existing].slice(0, 20);
  store.generatedCoupons[subjectId] = next;
  saveStore(store);
  return next;
}

export function listGeneratedCoupons(subjectId: string): GeneratedCouponRecord[] {
  const store = loadStore();
  const list = store.generatedCoupons[subjectId];
  return Array.isArray(list) ? list : [];
}

export function deleteGeneratedCoupon(
  subjectId: string,
  couponId: string
): { deleted: boolean; deletedId: string | null; coupons: GeneratedCouponRecord[] } {
  const store = loadStore();
  const existing = Array.isArray(store.generatedCoupons[subjectId])
    ? store.generatedCoupons[subjectId]
    : [];
  const next = existing.filter((c) => c.id !== couponId);
  if (next.length === existing.length) {
    return { deleted: false, deletedId: null, coupons: existing };
  }
  store.generatedCoupons[subjectId] = next;
  saveStore(store);
  return { deleted: true, deletedId: couponId, coupons: next };
}

export function deleteLastGeneratedCoupon(
  subjectId: string
): { deleted: boolean; deletedId: string | null; coupons: GeneratedCouponRecord[] } {
  const store = loadStore();
  const existing = Array.isArray(store.generatedCoupons[subjectId])
    ? store.generatedCoupons[subjectId]
    : [];
  if (existing.length === 0) {
    return { deleted: false, deletedId: null, coupons: [] };
  }
  const [removed, ...rest] = existing;
  store.generatedCoupons[subjectId] = rest;
  saveStore(store);
  return { deleted: true, deletedId: removed.id, coupons: rest };
}

export const VIP_DAILY_PACK_VERSION = 2;

export function getVipDailyPack(dateKey: string): VipDailyPackRecord | null {
  const store = loadStore();
  const pack = store.vipDailyPacks[dateKey];
  if (!pack || pack.packVersion !== VIP_DAILY_PACK_VERSION) {
    return null;
  }
  return pack;
}

export function getLatestVipDailyPack(): VipDailyPackRecord | null {
  const store = loadStore();
  const keys = Object.keys(store.vipDailyPacks).sort((a, b) => b.localeCompare(a));
  for (const key of keys) {
    const candidate = store.vipDailyPacks[key];
    if (candidate && candidate.packVersion === VIP_DAILY_PACK_VERSION) {
      return candidate;
    }
  }
  return null;
}

function collectPackHistoryEntries(pack: VipDailyPackRecord): VipHistoryRecord[] {
  const entries: VipHistoryRecord[] = [];
  const publishedAt = pack.publishedAt || new Date().toISOString();

  if (pack.safePick) {
    const s = pack.safePick;
    entries.push({
      id: `${pack.dateKey}:safe:${s.matchId}`,
      dateKey: pack.dateKey,
      matchId: s.matchId,
      sportId: 1,
      category: 'safe',
      categoryLabel: 'Safe ⭐️',
      league: s.league,
      homeTeam: s.homeTeam,
      awayTeam: s.awayTeam,
      homeLogo: s.homeLogo,
      awayLogo: s.awayLogo,
      kickoffUnix: s.kickoffUnix,
      marketCategory: s.marketCategory,
      selection: s.selection,
      odds: s.odds,
      confidence: s.confidence,
      status: 'pending',
      finalScore: '',
      publishedAt,
      settledAt: null,
    });
  }

  for (const m of pack.exactScoreMatches ?? []) {
    entries.push({
      id: `${pack.dateKey}:exact:${m.matchId}`,
      dateKey: pack.dateKey,
      matchId: m.matchId,
      sportId: 1,
      category: 'exact',
      categoryLabel: 'Score Exact',
      league: m.league,
      homeTeam: m.homeTeam,
      awayTeam: m.awayTeam,
      homeLogo: m.homeLogo,
      awayLogo: m.awayLogo,
      kickoffUnix: m.kickoffUnix,
      marketCategory: 'Score Exact',
      selection: m.primaryScore,
      secondarySelection: m.secondaryScore,
      odds: m.primaryOdds,
      confidence: m.overallConfidence,
      status: 'pending',
      finalScore: '',
      publishedAt,
      settledAt: null,
    });
  }

  for (const m of pack.firstHalfExactMatches ?? []) {
    entries.push({
      id: `${pack.dateKey}:first_half:${m.matchId}`,
      dateKey: pack.dateKey,
      matchId: m.matchId,
      sportId: 1,
      category: 'first_half',
      categoryLabel: '1ère MT Score Exact',
      league: m.league,
      homeTeam: m.homeTeam,
      awayTeam: m.awayTeam,
      homeLogo: m.homeLogo,
      awayLogo: m.awayLogo,
      kickoffUnix: m.kickoffUnix,
      marketCategory: '1ère Mi-temps Score Exact',
      selection: m.exactScore,
      secondarySelection: m.altScore,
      odds: m.odds,
      confidence: m.confidence,
      status: 'pending',
      finalScore: '',
      publishedAt,
      settledAt: null,
    });
  }

  for (const m of pack.topFiveMatches ?? []) {
    entries.push({
      id: `${pack.dateKey}:top5:${m.matchId}`,
      dateKey: pack.dateKey,
      matchId: m.matchId,
      sportId: 1,
      category: 'top5',
      categoryLabel: 'Top 5 VIP',
      league: m.league,
      homeTeam: m.homeTeam,
      awayTeam: m.awayTeam,
      homeLogo: m.homeLogo,
      awayLogo: m.awayLogo,
      kickoffUnix: m.kickoffUnix,
      marketCategory: m.marketCategory,
      selection: m.selection,
      odds: m.odds,
      confidence: m.confidence,
      status: 'pending',
      finalScore: '',
      publishedAt,
      settledAt: null,
    });
  }

  for (const m of pack.fifaUpcomingMatches ?? []) {
    entries.push({
      id: `${pack.dateKey}:fifa:${m.matchId}`,
      dateKey: pack.dateKey,
      matchId: m.matchId,
      sportId: 85,
      category: 'fifa',
      categoryLabel: 'FIFA Virtuel',
      league: m.league,
      homeTeam: m.homeTeam,
      awayTeam: m.awayTeam,
      homeLogo: m.homeLogo,
      awayLogo: m.awayLogo,
      kickoffUnix: m.kickoffUnix,
      marketCategory: m.marketCategory,
      selection: m.selection,
      secondarySelection: m.exactScore,
      odds: m.odds,
      confidence: m.confidence,
      status: 'pending',
      finalScore: '',
      publishedAt,
      settledAt: null,
    });
  }

  return entries;
}

function mergePackIntoStoreHistory(store: ServerStoreData, pack: VipDailyPackRecord): boolean {
  let dirty = false;
  const entries = collectPackHistoryEntries(pack);
  for (const entry of entries) {
    const existing = store.vipHistoryEntries[entry.id];
    if (!existing) {
      store.vipHistoryEntries[entry.id] = entry;
      dirty = true;
    } else if (existing.status === 'pending') {
      store.vipHistoryEntries[entry.id] = {
        ...entry,
        status: existing.status,
        finalScore: existing.finalScore,
        halfTimeScore: existing.halfTimeScore,
        settledAt: existing.settledAt,
      };
      dirty = true;
    }
  }
  return dirty;
}

export function saveVipDailyPack(pack: VipDailyPackRecord): VipDailyPackRecord {
  const store = loadStore();
  store.vipDailyPacks[pack.dateKey] = pack;
  mergePackIntoStoreHistory(store, pack);

  const keys = Object.keys(store.vipDailyPacks).sort((a, b) => b.localeCompare(a));
  if (keys.length > 30) {
    for (const oldKey of keys.slice(30)) {
      delete store.vipDailyPacks[oldKey];
    }
  }

  const allEntries = Object.values(store.vipHistoryEntries);
  if (allEntries.length > 600) {
    allEntries.sort((a, b) =>
      b.dateKey.localeCompare(a.dateKey) ||
      (b.kickoffUnix ?? 0) - (a.kickoffUnix ?? 0) ||
      b.publishedAt.localeCompare(a.publishedAt)
    );
    const trimmed: Record<string, VipHistoryRecord> = {};
    for (const item of allEntries.slice(0, 600)) {
      trimmed[item.id] = item;
    }
    store.vipHistoryEntries = trimmed;
  }

  saveStore(store);
  return pack;
}

function collectFreePicksHistoryEntries(record: FreeDailyPicksRecord): VipHistoryRecord[] {
  const entries: VipHistoryRecord[] = [];
  const publishedAt = record.generatedAt || new Date().toISOString();
  const picks: FreeDailyPickRecord[] = [
    ...(record.footballPicks ?? []),
    ...(record.basketballPick ? [record.basketballPick] : []),
  ];

  for (const p of picks) {
    entries.push({
      id: `${record.dateKey}:free:${p.sportId}:${p.matchId}`,
      dateKey: record.dateKey,
      matchId: p.matchId,
      sportId: p.sportId,
      category: 'free',
      categoryLabel: `Gratuit · ${p.sportLabel}`,
      league: p.league,
      homeTeam: p.homeTeam,
      awayTeam: p.awayTeam,
      homeLogo: p.homeLogo,
      awayLogo: p.awayLogo,
      kickoffUnix: p.kickoffUnix,
      marketCategory: p.marketCategory,
      selection: p.selection,
      odds: p.odds,
      confidence: p.confidence,
      status: 'pending',
      finalScore: '',
      publishedAt,
      settledAt: null,
    });
  }

  return entries;
}

function mergeFreePicksIntoStoreHistory(store: ServerStoreData, record: FreeDailyPicksRecord): boolean {
  let dirty = false;
  const entries = collectFreePicksHistoryEntries(record);
  for (const entry of entries) {
    const existing = store.vipHistoryEntries[entry.id];
    if (!existing) {
      store.vipHistoryEntries[entry.id] = entry;
      dirty = true;
    } else if (existing.status === 'pending') {
      store.vipHistoryEntries[entry.id] = {
        ...entry,
        status: existing.status,
        finalScore: existing.finalScore,
        halfTimeScore: existing.halfTimeScore,
        settledAt: existing.settledAt,
      };
      dirty = true;
    }
  }
  return dirty;
}

function collectVipEliteHistoryEntries(pack: VipEliteDailyPackRecord): VipHistoryRecord[] {
  const entries: VipHistoryRecord[] = [];
  const { dateKey, publishedAt } = pack;

  for (const p of pack.picks ?? []) {
    if (!p.selection || !p.odds) continue;
    const catLower = `${p.marketFamily || ''} ${p.marketCategory || ''}`.toLowerCase();
    let historyCategory: VipHistoryCategory = 'elite';
    if (/score\s*exact/.test(catLower)) {
      continue;
    } else if (p.statType === 'corners' || /corner/.test(catLower)) {
      historyCategory = 'corners';
    } else if (p.statType === 'yellow_cards' || /carton|jaune/.test(catLower)) {
      historyCategory = 'yellow_cards';
    } else if (p.statType === 'fouls' || /faute|foul/.test(catLower)) {
      historyCategory = 'fouls';
    } else if (
      p.statType !== 'shots_on_target' &&
      p.statType !== 'throw_ins' &&
      (p.periodLabel === 'HT' || /1[eè]re\s*mt|mi[- ]?temps/.test(catLower))
    ) {
      historyCategory = 'first_half';
    }
    entries.push({
      id: `elite:${dateKey}:pick:${p.matchId}`,
      dateKey,
      matchId: p.matchId,
      sportId: 1,
      category: historyCategory,
      categoryLabel: p.marketFamily || 'VIP Élite',
      league: p.league,
      homeTeam: p.homeTeam,
      awayTeam: p.awayTeam,
      homeLogo: p.homeLogo,
      awayLogo: p.awayLogo,
      kickoffUnix: p.kickoffUnix,
      marketCategory: p.marketCategory || 'Marché 1xBet',
      selection: p.selection,
      secondarySelection: p.secondarySelection,
      odds: p.odds,
      confidence: p.probability ?? 0,
      status: 'pending',
      finalScore: '',
      publishedAt,
      settledAt: null,
    });
  }

  for (const h of pack.firstHalfZeroZeroPicks ?? []) {
    const isUnder15 =
      h.direction === 'under' &&
      (h.line === 1.5 || /1\.5/.test(h.selection || ''));
    if (!isUnder15) {
      // Skip legacy 0 - 0 exact score picks when populating new active history entries
      continue;
    }
    const selectionText = h.selection || 'Moins de 1.5 buts';
    entries.push({
      id: `elite:${dateKey}:ht_u15:${h.matchId}`,
      dateKey,
      matchId: h.matchId,
      sportId: 1,
      category: 'first_half',
      categoryLabel: '1ère MT -1.5 buts',
      league: h.league,
      homeTeam: h.homeTeam,
      awayTeam: h.awayTeam,
      homeLogo: h.homeLogo,
      awayLogo: h.awayLogo,
      kickoffUnix: h.kickoffUnix,
      marketCategory: '1ère Mi-temps Total Buts',
      selection: selectionText,
      odds: h.odds,
      confidence: h.probability,
      status: 'pending',
      finalScore: '',
      publishedAt,
      settledAt: null,
    });
  }

  // Score exact picks disabled per user request — do not record new entries


  const pushSpecialStats = (
    list: VipEliteSpecialStatPick[] | undefined,
    cat: 'yellow_cards' | 'fouls' | 'corners',
    catLabel: string,
    marketLabel: string,
    idPrefix: string
  ) => {
    for (const st of list ?? []) {
      entries.push({
        id: `elite:${dateKey}:${idPrefix}:${st.matchId}`,
        dateKey,
        matchId: st.matchId,
        sportId: 1,
        category: cat,
        categoryLabel: catLabel,
        league: st.league,
        homeTeam: st.homeTeam,
        awayTeam: st.awayTeam,
        homeLogo: st.homeLogo,
        awayLogo: st.awayLogo,
        kickoffUnix: st.kickoffUnix,
        marketCategory: marketLabel,
        selection: `${st.direction === 'over' ? 'Plus de' : 'Moins de'} ${st.line}`,
        odds: st.odds,
        confidence: st.probability,
        status: 'pending',
        finalScore: '',
        publishedAt,
        settledAt: null,
      });
    }
  };

  pushSpecialStats(
    pack.yellowCardsSpecialPicks,
    'yellow_cards',
    'Cartons Jaunes',
    'Cartons Jaunes (+/-)',
    'yc'
  );
  pushSpecialStats(pack.foulsSpecialPicks, 'fouls', 'Fautes', 'Fautes (+/-)', 'fouls');
  pushSpecialStats(pack.cornersSpecialPicks, 'corners', 'Corners', 'Corners (+/-)', 'corners');

  const pushMultiSport = (list: VipEliteMultiSportPick[] | undefined, idPrefix: string) => {
    for (const m of list ?? []) {
      if (!m.selection || !m.odds) continue;
      entries.push({
        id: `elite:${dateKey}:${idPrefix}:${m.matchId}`,
        dateKey,
        matchId: m.matchId,
        sportId: m.sportId,
        category: 'elite',
        categoryLabel: m.sportLabel,
        league: m.league,
        homeTeam: m.homeTeam,
        awayTeam: m.awayTeam,
        homeLogo: m.homeLogo,
        awayLogo: m.awayLogo,
        kickoffUnix: m.kickoffUnix,
        marketCategory: m.marketCategory || 'Marché 1xBet',
        selection: m.selection,
        odds: m.odds,
        confidence: m.probability ?? 0,
        status: 'pending',
        finalScore: '',
        publishedAt,
        settledAt: null,
      });
    }
  };

  pushMultiSport(pack.basketballPicks, 'basket');

  if (pack.safePick && pack.safePick.selection && pack.safePick.odds) {
    const sp = pack.safePick;
    entries.push({
      id: `elite:${dateKey}:safe:${sp.matchId}`,
      dateKey,
      matchId: sp.matchId,
      sportId: sp.sportId,
      category: 'safe',
      categoryLabel: `Safe 1.80+ · ${sp.sportLabel}`,
      league: sp.league,
      homeTeam: sp.homeTeam,
      awayTeam: sp.awayTeam,
      homeLogo: sp.homeLogo,
      awayLogo: sp.awayLogo,
      kickoffUnix: sp.kickoffUnix,
      marketCategory: sp.marketCategory || 'Marché 1xBet',
      selection: sp.selection,
      odds: sp.odds,
      confidence: sp.probability ?? 0,
      status: 'pending',
      finalScore: '',
      publishedAt,
      settledAt: null,
    });
  }

  return entries;
}

function mergeVipElitePackIntoStoreHistory(
  store: ServerStoreData,
  pack: VipEliteDailyPackRecord
): boolean {
  let dirty = false;
  const entries = collectVipEliteHistoryEntries(pack);
  for (const entry of entries) {
    // Strictly immutable once recorded: never overwrite analysis, odds, selection, or kickoff
    if (!store.vipHistoryEntries[entry.id]) {
      store.vipHistoryEntries[entry.id] = entry;
      dirty = true;
    }
  }
  return dirty;
}

export function ensureVipDailyPacksArchivedToHistory(): void {
  const store = loadStore();
  let dirty = false;
  const clearedAtMs = store.vipHistoryClearedAt ? Date.parse(store.vipHistoryClearedAt) : 0;
  for (const pack of Object.values(store.vipDailyPacks)) {
    if (pack && pack.packVersion === VIP_DAILY_PACK_VERSION) {
      if (clearedAtMs > 0 && Date.parse(pack.publishedAt) <= clearedAtMs) continue;
      if (mergePackIntoStoreHistory(store, pack)) {
        dirty = true;
      }
    }
  }
  for (const elitePack of Object.values(store.vipEliteDailyPicks ?? {})) {
    if (elitePack && elitePack.status === 'ready') {
      if (clearedAtMs > 0 && Date.parse(elitePack.publishedAt) <= clearedAtMs) continue;
      if (mergeVipElitePackIntoStoreHistory(store, elitePack)) {
        dirty = true;
      }
    }
  }
  for (const freeRec of Object.values(store.freeDailyPicks)) {
    if (freeRec && freeRec.version === FREE_DAILY_PICKS_VERSION) {
      if (clearedAtMs > 0 && Date.parse(freeRec.generatedAt) <= clearedAtMs) continue;
      if (mergeFreePicksIntoStoreHistory(store, freeRec)) {
        dirty = true;
      }
    }
  }
  if (dirty) {
    saveStore(store);
  }
}

export function listVipHistoryEntries(limit = 350): VipHistoryRecord[] {
  ensureVipDailyPacksArchivedToHistory();
  const store = loadStore();
  return Object.values(store.vipHistoryEntries)
    .sort(
      (a, b) =>
        b.dateKey.localeCompare(a.dateKey) ||
        (b.kickoffUnix ?? 0) - (a.kickoffUnix ?? 0) ||
        b.publishedAt.localeCompare(a.publishedAt)
    )
    .slice(0, limit);
}

export function applyVipHistorySettlements(
  updates: Array<{
    id: string;
    status: VipHistoryStatus;
    finalScore: string;
    halfTimeScore?: string;
  }>
): number {
  if (!Array.isArray(updates) || updates.length === 0) return 0;
  const store = loadStore();
  const nowIso = new Date().toISOString();
  let changed = 0;
  for (const upd of updates) {
    const existing = store.vipHistoryEntries[upd.id];
    if (!existing || existing.status !== 'pending') continue;
    existing.status = upd.status;
    existing.finalScore = upd.finalScore;
    if (upd.halfTimeScore) {
      existing.halfTimeScore = upd.halfTimeScore;
    }
    existing.settledAt = nowIso;
    changed += 1;
  }
  if (changed > 0) {
    saveStore(store);
  }
  return changed;
}

export const FREE_DAILY_PICKS_VERSION = 3;

export function getFreeDailyPicks(dateKey = getTodayDateKey()): FreeDailyPicksRecord | null {
  const store = loadStore();
  const record = store.freeDailyPicks[dateKey];
  if (!record || record.version !== FREE_DAILY_PICKS_VERSION) {
    return null;
  }
  return record;
}

export function getLatestFreeDailyPicks(): FreeDailyPicksRecord | null {
  const store = loadStore();
  const keys = Object.keys(store.freeDailyPicks).sort((a, b) => b.localeCompare(a));
  for (const key of keys) {
    const record = store.freeDailyPicks[key];
    if (
      record &&
      record.version === FREE_DAILY_PICKS_VERSION &&
      (record.footballPicks.length > 0 || record.basketballPick !== null)
    ) {
      return record;
    }
  }
  return null;
}

export function saveFreeDailyPicks(record: FreeDailyPicksRecord): FreeDailyPicksRecord {
  const store = loadStore();
  store.freeDailyPicks[record.dateKey] = record;
  if (!store.vipPackAutoPaused) {
    mergeFreePicksIntoStoreHistory(store, record);
  }

  const keys = Object.keys(store.freeDailyPicks).sort((a, b) => b.localeCompare(a));
  if (keys.length > 14) {
    for (const oldKey of keys.slice(14)) {
      delete store.freeDailyPicks[oldKey];
    }
  }

  saveStore(store);
  return record;
}

export function isFreeDailyFeaturedMatch(matchId: number, dateKey = getTodayDateKey()): boolean {
  const record = getFreeDailyPicks(dateKey);
  if (!record) return false;
  if (record.footballPicks.some((p) => p.matchId === matchId)) return true;
  if (record.basketballPick && record.basketballPick.matchId === matchId) return true;
  return false;
}

export function getVipPackAutoPaused(): boolean {
  return Boolean(loadStore().vipPackAutoPaused);
}

export function setVipPackAutoPaused(paused: boolean): boolean {
  const store = loadStore();
  store.vipPackAutoPaused = Boolean(paused);
  saveStore(store);
  return store.vipPackAutoPaused;
}

export function clearVipPackData(dateKey?: string): { clearedPacks: number } {
  const store = loadStore();
  let clearedPacks = 0;
  if (dateKey) {
    if (store.vipDailyPacks[dateKey]) {
      delete store.vipDailyPacks[dateKey];
      clearedPacks = 1;
    }
  } else {
    clearedPacks = Object.keys(store.vipDailyPacks).length;
    store.vipDailyPacks = {};
  }
  store.vipPackAutoPaused = true;
  saveStore(store);
  return { clearedPacks };
}

export function clearVipHistoryData(): { clearedHistory: number; clearedSignals: number } {
  const store = loadStore();
  const clearedHistory = Object.keys(store.vipHistoryEntries).length;
  const clearedSignals = Object.keys(store.autoSignals).length;
  store.vipHistoryEntries = {};
  store.autoSignals = {};
  store.signalsAutoUpdateEnabled = false;
  store.vipHistoryClearedAt = new Date().toISOString();
  saveStore(store);
  return { clearedHistory, clearedSignals };
}

export function clearAllVipEliteData(): {
  clearedPacks: number;
  clearedHistory: number;
  clearedSignals: number;
  clearedSlots: number;
} {
  const store = loadStore();
  const clearedPacks = Object.keys(store.vipDailyPacks).length;
  const clearedHistory = Object.keys(store.vipHistoryEntries).length;
  const clearedSignals = Object.keys(store.autoSignals).length;
  const clearedSlots = Object.keys(store.signalSlots).length;
  store.vipDailyPacks = {};
  store.vipEliteDailyPicks = {};
  store.vipEliteTomorrowSnapshots = {};
  store.vipHistoryEntries = {};
  store.autoSignals = {};
  store.signalSlots = {};
  store.liveHourlySignalSlots = {};
  store.vipPackAutoPaused = true;
  store.signalsAutoUpdateEnabled = false;
  store.vipHistoryClearedAt = new Date().toISOString();
  saveStore(store);
  return { clearedPacks, clearedHistory, clearedSignals, clearedSlots };
}

export function getVipEliteDailyPack(dateKey = getTodayDateKey()): VipEliteDailyPackRecord | null {
  const store = loadStore();
  const map = store.vipEliteDailyPicks ?? {};
  return map[dateKey] ?? null;
}

export function backfillVipEliteMultiSportSections(
  dateKey: string,
  patch: {
    basketballPicks?: VipEliteMultiSportPick[];
    tennisPicks?: VipEliteMultiSportPick[];
    hockeyPicks?: VipEliteMultiSportPick[];
    safePick?: VipEliteSafePick | null;
  }
): VipEliteDailyPackRecord | null {
  const store = loadStore();
  const existing = store.vipEliteDailyPicks?.[dateKey];
  if (!existing || existing.status !== 'ready') return existing ?? null;

  let dirty = false;
  if (existing.basketballPicks === undefined && patch.basketballPicks !== undefined) {
    existing.basketballPicks = patch.basketballPicks;
    dirty = true;
  }
  if (existing.tennisPicks === undefined && patch.tennisPicks !== undefined) {
    existing.tennisPicks = patch.tennisPicks;
    dirty = true;
  }
  if (existing.hockeyPicks === undefined && patch.hockeyPicks !== undefined) {
    existing.hockeyPicks = patch.hockeyPicks;
    dirty = true;
  }
  if (existing.safePick === undefined && patch.safePick !== undefined) {
    existing.safePick = patch.safePick;
    dirty = true;
  }

  if (mergeVipElitePackIntoStoreHistory(store, existing)) {
    dirty = true;
  }
  if (dirty) {
    saveStore(store);
  }
  return existing;
}

export function replaceVipEliteFirstHalfWithUnder15(
  dateKey: string,
  picks: VipEliteFirstHalfZeroPick[]
): VipEliteDailyPackRecord | null {
  const store = loadStore();
  const existing = store.vipEliteDailyPicks?.[dateKey];
  if (!existing || existing.status !== 'ready') return existing ?? null;

  existing.firstHalfZeroZeroPicks = picks;
  // Remove pending legacy ht00 entries for this dateKey while keeping already settled history intact
  for (const [id, entry] of Object.entries(store.vipHistoryEntries)) {
    if (id.startsWith(`elite:${dateKey}:ht00:`) && entry.status === 'pending') {
      delete store.vipHistoryEntries[id];
    }
  }
  mergeVipElitePackIntoStoreHistory(store, existing);
  saveStore(store);
  return existing;
}

export function saveVipEliteDailyPack(record: VipEliteDailyPackRecord): VipEliteDailyPackRecord {
  const store = loadStore();
  if (!store.vipEliteDailyPicks) {
    store.vipEliteDailyPicks = {};
  }
  // Never replace or change an already-saved ready VIP Élite pack of the same version
  const existing = store.vipEliteDailyPicks[record.dateKey];
  if (
    existing &&
    existing.status === 'ready' &&
    (existing.packVersion ?? 0) >= (record.packVersion ?? 0)
  ) {
    if (mergeVipElitePackIntoStoreHistory(store, existing)) {
      saveStore(store);
    }
    return existing;
  }

  // Upgrading packVersion (e.g., stricter championship rules): clear pending entries for this dateKey only
  if (existing && (record.packVersion ?? 0) > (existing.packVersion ?? 0)) {
    for (const [id, entry] of Object.entries(store.vipHistoryEntries)) {
      if (id.startsWith(`elite:${record.dateKey}:`) && entry.status === 'pending') {
        delete store.vipHistoryEntries[id];
      }
    }
  }

  store.vipEliteDailyPicks[record.dateKey] = record;
  if (record.status === 'ready') {
    mergeVipElitePackIntoStoreHistory(store, record);
  }

  const keys = Object.keys(store.vipEliteDailyPicks).sort((a, b) => b.localeCompare(a));
  if (keys.length > 60) {
    for (const oldKey of keys.slice(60)) {
      delete store.vipEliteDailyPicks[oldKey];
    }
  }

  const allEntries = Object.values(store.vipHistoryEntries);
  if (allEntries.length > 2000) {
    allEntries.sort(
      (a, b) =>
        b.dateKey.localeCompare(a.dateKey) ||
        (b.kickoffUnix ?? 0) - (a.kickoffUnix ?? 0) ||
        b.publishedAt.localeCompare(a.publishedAt)
    );
    const trimmed: Record<string, VipHistoryRecord> = {};
    for (const e of allEntries.slice(0, 2000)) {
      trimmed[e.id] = e;
    }
    store.vipHistoryEntries = trimmed;
  }

  saveStore(store);
  return record;
}

export function hashPushEndpoint(endpoint: string): string {
  return crypto.createHash('sha256').update(endpoint.trim()).digest('hex').slice(0, 24);
}

export function getStoredVapidKeys(): VapidKeysRecord | null {
  return loadStore().vapidKeys ?? null;
}

export function saveStoredVapidKeys(keys: VapidKeysRecord): VapidKeysRecord {
  const store = loadStore();
  store.vapidKeys = keys;
  saveStore(store);
  return keys;
}

export function upsertPushSubscription(params: {
  endpoint: string;
  keys: { p256dh: string; auth: string };
  subjectId: string | null;
  phoneKey: string | null;
  notifyDailyPicks?: boolean;
  notifyResults?: boolean;
}): PushSubscriptionRecord {
  const store = loadStore();
  if (!store.pushSubscriptions) {
    store.pushSubscriptions = {};
  }
  const id = hashPushEndpoint(params.endpoint);
  const existing = store.pushSubscriptions[id];
  const nowIso = new Date().toISOString();
  const record: PushSubscriptionRecord = {
    id,
    endpoint: params.endpoint.trim(),
    keys: {
      p256dh: params.keys.p256dh.trim(),
      auth: params.keys.auth.trim(),
    },
    subjectId: params.subjectId ?? existing?.subjectId ?? null,
    phoneKey: params.phoneKey ?? existing?.phoneKey ?? null,
    notifyDailyPicks:
      typeof params.notifyDailyPicks === 'boolean'
        ? params.notifyDailyPicks
        : existing?.notifyDailyPicks ?? true,
    notifyResults:
      typeof params.notifyResults === 'boolean'
        ? params.notifyResults
        : existing?.notifyResults ?? true,
    createdAt: existing?.createdAt ?? nowIso,
    updatedAt: nowIso,
  };
  store.pushSubscriptions[id] = record;
  saveStore(store);
  return record;
}

export function getPushSubscriptionByEndpoint(endpoint: string): PushSubscriptionRecord | null {
  const id = hashPushEndpoint(endpoint);
  const map = loadStore().pushSubscriptions ?? {};
  return map[id] ?? null;
}

export function removePushSubscription(endpoint: string): boolean {
  const store = loadStore();
  const map = store.pushSubscriptions ?? {};
  const id = hashPushEndpoint(endpoint);
  if (!map[id]) return false;
  delete map[id];
  store.pushSubscriptions = map;
  saveStore(store);
  return true;
}

export function removePushSubscriptionsByIds(ids: string[]): number {
  if (ids.length === 0) return 0;
  const store = loadStore();
  const map = store.pushSubscriptions ?? {};
  let removed = 0;
  for (const id of ids) {
    if (map[id]) {
      delete map[id];
      removed += 1;
    }
  }
  if (removed > 0) {
    store.pushSubscriptions = map;
    saveStore(store);
  }
  return removed;
}

export function listPushSubscriptions(): PushSubscriptionRecord[] {
  return Object.values(loadStore().pushSubscriptions ?? {});
}

export function getPushMeta(): {
  lastDailyDateKey: string | null;
  lastDailyMatchesDateKey: string | null;
  lastResultsKey: string | null;
} {
  const store = loadStore();
  return {
    lastDailyDateKey: store.pushLastDailyDateKey ?? null,
    lastDailyMatchesDateKey: store.pushLastDailyMatchesDateKey ?? null,
    lastResultsKey: store.pushLastResultsKey ?? null,
  };
}

export function setPushMeta(patch: {
  lastDailyDateKey?: string | null;
  lastDailyMatchesDateKey?: string | null;
  lastResultsKey?: string | null;
}): void {
  const store = loadStore();
  if (patch.lastDailyDateKey !== undefined) {
    store.pushLastDailyDateKey = patch.lastDailyDateKey;
  }
  if (patch.lastDailyMatchesDateKey !== undefined) {
    store.pushLastDailyMatchesDateKey = patch.lastDailyMatchesDateKey;
  }
  if (patch.lastResultsKey !== undefined) {
    store.pushLastResultsKey = patch.lastResultsKey;
  }
  saveStore(store);
}

export function getVipEliteTomorrowSnapshot<T = unknown>(dateKey: string): T | null {
  const store = loadStore();
  const hit = store.vipEliteTomorrowSnapshots?.[dateKey];
  return (hit ?? null) as T | null;
}

export function saveVipEliteTomorrowSnapshot<T extends { dateKey: string; count?: number }>(
  snapshot: T
): T {
  const store = loadStore();
  if (!store.vipEliteTomorrowSnapshots) {
    store.vipEliteTomorrowSnapshots = {};
  }
  const existing = store.vipEliteTomorrowSnapshots[snapshot.dateKey] as T | undefined;
  if (existing && (existing.count ?? 0) > 0) {
    return existing;
  }
  store.vipEliteTomorrowSnapshots[snapshot.dateKey] = snapshot;
  const keys = Object.keys(store.vipEliteTomorrowSnapshots).sort((a, b) => b.localeCompare(a));
  if (keys.length > 30) {
    for (const oldKey of keys.slice(30)) {
      delete store.vipEliteTomorrowSnapshots[oldKey];
    }
  }
  saveStore(store);
  return snapshot;
}

export function getLiveHourlySignalSlot<T = unknown>(slotKey: string): T | null {
  const store = loadStore();
  const hit = store.liveHourlySignalSlots?.[slotKey];
  return (hit as T) ?? null;
}

export function listLiveHourlySignalSlots<T extends { slotKey: string }>(): T[] {
  const store = loadStore();
  const map = store.liveHourlySignalSlots;
  if (!map) return [];
  return Object.values(map)
    .filter((entry): entry is T => Boolean(entry && typeof (entry as T).slotKey === 'string'))
    .sort((a, b) => b.slotKey.localeCompare(a.slotKey));
}

export function saveLiveHourlySignalSlot<T extends { slotKey: string }>(slot: T): T {
  const store = loadStore();
  if (!store.liveHourlySignalSlots) {
    store.liveHourlySignalSlots = {};
  }
  store.liveHourlySignalSlots[slot.slotKey] = slot;
  const keys = Object.keys(store.liveHourlySignalSlots).sort((a, b) => b.localeCompare(a));
  if (keys.length > 500) {
    for (const oldKey of keys.slice(500)) {
      delete store.liveHourlySignalSlots[oldKey];
    }
  }
  saveStore(store);
  return slot;
}

export function getLiveTwoHourSignalSlot(slotKey: string): LiveTwoHourSignalSlotRecord | null {
  const store = loadStore();
  return store.liveTwoHourSignals?.[slotKey] ?? null;
}

export function listLiveTwoHourSignalSlots(): LiveTwoHourSignalSlotRecord[] {
  const store = loadStore();
  const map = store.liveTwoHourSignals;
  if (!map) return [];
  return Object.values(map)
    .filter((entry): entry is LiveTwoHourSignalSlotRecord =>
      Boolean(entry && typeof entry.slotKey === 'string' && typeof entry.lockedAt === 'string')
    )
    .sort((a, b) => Date.parse(b.lockedAt) - Date.parse(a.lockedAt));
}

export function getLatestLiveTwoHourSignalSlot(): LiveTwoHourSignalSlotRecord | null {
  const slots = listLiveTwoHourSignalSlots();
  return slots[0] ?? null;
}

export function saveLiveTwoHourSignalSlot(
  slot: LiveTwoHourSignalSlotRecord
): LiveTwoHourSignalSlotRecord {
  const store = loadStore();
  if (!store.liveTwoHourSignals) {
    store.liveTwoHourSignals = {};
  }
  store.liveTwoHourSignals[slot.slotKey] = slot;
  const keys = Object.keys(store.liveTwoHourSignals).sort((a, b) => {
    const tA = Date.parse(store.liveTwoHourSignals?.[a]?.lockedAt || '') || 0;
    const tB = Date.parse(store.liveTwoHourSignals?.[b]?.lockedAt || '') || 0;
    return tB - tA;
  });
  if (keys.length > 96) {
    for (const oldKey of keys.slice(96)) {
      delete store.liveTwoHourSignals[oldKey];
    }
  }
  saveStore(store);
  return slot;
}

export interface UserReviewRecord {
  id: string;
  subjectId: string;
  authorName: string;
  authorRole: string;
  category: 'vip_elite' | 'radar_prediction';
  rating: 1 | 2 | 3 | 4 | 5;
  title: string;
  comment: string;
  isVipMember: boolean;
  createdAt: string;
}

export function listUserReviews(): {
  reviews: Omit<UserReviewRecord, 'subjectId'>[];
  totalCount: number;
  averageRating: number;
  distribution: Record<1 | 2 | 3 | 4 | 5, number>;
} {
  const store = loadStore();
  const raw = Array.isArray(store.userReviews) ? store.userReviews : [];
  const sorted = [...raw].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  const distribution: Record<1 | 2 | 3 | 4 | 5, number> = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 };
  let sum = 0;
  for (const r of sorted) {
    const k = Math.max(1, Math.min(5, Math.round(r.rating))) as 1 | 2 | 3 | 4 | 5;
    distribution[k] += 1;
    sum += k;
  }
  const totalCount = sorted.length;
  const averageRating = totalCount > 0 ? Number((sum / totalCount).toFixed(1)) : 0;
  return {
    reviews: sorted.map(({ subjectId: _ignored, ...pub }) => pub),
    totalCount,
    averageRating,
    distribution,
  };
}

export function addUserReview(record: UserReviewRecord): UserReviewRecord {
  const store = loadStore();
  if (!Array.isArray(store.userReviews)) {
    store.userReviews = [];
  }
  store.userReviews.unshift(record);
  if (store.userReviews.length > 200) {
    store.userReviews = store.userReviews.slice(0, 200);
  }
  saveStore(store);
  return record;
}

export function deleteUserReview(id: string): boolean {
  const store = loadStore();
  if (!Array.isArray(store.userReviews)) return false;
  const before = store.userReviews.length;
  store.userReviews = store.userReviews.filter((r) => r.id !== id);
  if (store.userReviews.length === before) return false;
  saveStore(store);
  return true;
}

export function getLastReviewTimeForSubject(subjectId: string): number {
  const store = loadStore();
  const hit = (store.userReviews ?? []).find((r) => r.subjectId === subjectId);
  if (!hit) return 0;
  const ms = Date.parse(hit.createdAt);
  return Number.isFinite(ms) ? ms : 0;
}

export function canonicalizeEmail(email: string): string {
  const lower = String(email || '').trim().toLowerCase();
  const atIdx = lower.indexOf('@');
  if (atIdx <= 0) return lower;
  let local = lower.slice(0, atIdx);
  let domain = lower.slice(atIdx + 1);
  if (domain === 'googlemail.com') domain = 'gmail.com';
  if (domain === 'gmail.com') {
    const plusIdx = local.indexOf('+');
    if (plusIdx >= 0) local = local.slice(0, plusIdx);
    local = local.replace(/\./g, '');
  }
  return `${local}@${domain}`;
}

function findExistingEmailAccountKey(store: ServerStoreData, email: string): string | null {
  const accounts = store.emailAccounts;
  if (!accounts) return null;
  const canonical = canonicalizeEmail(email);
  if (accounts[canonical]) return canonical;
  const lower = String(email || '').trim().toLowerCase();
  if (accounts[lower]) return lower;
  for (const key of Object.keys(accounts)) {
    if (canonicalizeEmail(key) === canonical) return key;
  }
  return null;
}

export function hasEmailAccount(email: string): boolean {
  const store = loadStore();
  return Boolean(findExistingEmailAccountKey(store, email));
}

export function getVipEliteRadarDailyPack(dateKey: string): VipEliteRadarDailyPackRecord | null {
  const store = loadStore();
  return store.vipEliteRadarDaily?.[dateKey] ?? null;
}

export function saveVipEliteRadarDailyPack(
  pack: VipEliteRadarDailyPackRecord
): VipEliteRadarDailyPackRecord {
  const store = loadStore();
  if (!store.vipEliteRadarDaily) {
    store.vipEliteRadarDaily = {};
  }
  store.vipEliteRadarDaily[pack.dateKey] = pack;
  const keys = Object.keys(store.vipEliteRadarDaily).sort((a, b) => b.localeCompare(a));
  for (const oldKey of keys.slice(30)) {
    delete store.vipEliteRadarDaily[oldKey];
  }
  saveStore(store);
  return pack;
}

export function getVipEliteDailyTotals(dateKey: string): VipEliteDailyTotalsRecord | null {
  const store = loadStore();
  return store.vipEliteDailyTotals?.[dateKey] ?? null;
}

export function saveVipEliteDailyTotals(
  record: VipEliteDailyTotalsRecord
): VipEliteDailyTotalsRecord {
  const store = loadStore();
  if (!store.vipEliteDailyTotals) {
    store.vipEliteDailyTotals = {};
  }
  // Never overwrite an already frozen day that already has analyzed matches
  const existing = store.vipEliteDailyTotals[record.dateKey];
  if (
    existing &&
    existing.footballPicks.length + existing.basketballPicks.length > 0 &&
    existing.lockedForDay
  ) {
    return existing;
  }
  store.vipEliteDailyTotals[record.dateKey] = record;
  const keys = Object.keys(store.vipEliteDailyTotals).sort((a, b) => b.localeCompare(a));
  if (keys.length > 30) {
    for (const oldKey of keys.slice(30)) {
      delete store.vipEliteDailyTotals[oldKey];
    }
  }
  saveStore(store);
  return record;
}

export function listAllVipEliteDailyTotals(): VipEliteDailyTotalsRecord[] {
  const store = loadStore();
  return Object.values(store.vipEliteDailyTotals ?? {}).sort((a, b) =>
    b.dateKey.localeCompare(a.dateKey)
  );
}

export function listAllFreeDailyPicks(): FreeDailyPicksRecord[] {
  const store = loadStore();
  return Object.values(store.freeDailyPicks ?? {}).sort((a, b) =>
    b.dateKey.localeCompare(a.dateKey)
  );
}

export function upsertDailyMatchHistoryEntries(entries: DailyMatchHistoryEntry[]): number {
  if (entries.length === 0) return 0;
  const store = loadStore();
  if (!store.dailyMatchHistory) {
    store.dailyMatchHistory = {};
  }
  let added = 0;
  for (const entry of entries) {
    if (!entry?.id) continue;
    if (store.dailyMatchHistory[entry.id]) continue;
    store.dailyMatchHistory[entry.id] = entry;
    added += 1;
  }
  if (added > 0) {
    const sorted = Object.values(store.dailyMatchHistory).sort(
      (a, b) => (Date.parse(b.settledAt) || 0) - (Date.parse(a.settledAt) || 0)
    );
    if (sorted.length > 300) {
      const kept: Record<string, DailyMatchHistoryEntry> = {};
      for (const item of sorted.slice(0, 300)) {
        kept[item.id] = item;
      }
      store.dailyMatchHistory = kept;
    }
    saveStore(store);
  }
  return added;
}

export function listDailyMatchHistory(limit = 200): DailyMatchHistoryEntry[] {
  const store = loadStore();
  return Object.values(store.dailyMatchHistory ?? {})
    .sort((a, b) => (Date.parse(b.settledAt) || 0) - (Date.parse(a.settledAt) || 0))
    .slice(0, limit);
}
