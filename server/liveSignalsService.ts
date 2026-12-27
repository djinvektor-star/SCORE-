// Real-time 1xBet Live Signaux Radar scanner
// Verifies ALL available live market options via LiveFeed/GetGameZip (including Corners,
// Cartons jaunes, Fautes, Touches, Tirs cadrés, Totaux, BTTS, 1X2, Double Chance, Handicap)
// and selects STRICTLY 1 single best market per live match using live match statistics.
// Strictly 1 match signal per 1-hour slot, frozen & persisted in radarStore.

import {
  getLiveHourlySignalSlot,
  listLiveHourlySignalSlots,
  saveLiveHourlySignalSlot,
  type VipHistoryRecord,
} from './radarStore.ts';
import {
  evaluateVipHistoryEntry,
  type FinishedGameSettlementItem,
} from './signalSettlement.ts';

const LIVE_HOSTS = [
  'https://1xbit.com',
  'https://melbet.org',
  'https://1xbet.ci',
] as const;

const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36';

interface RawZipEvent {
  T?: number;
  P?: number;
  C?: number;
  G?: number;
}

interface RawZipGroup {
  G?: number;
  E?: RawZipEvent[][];
}

interface RawZipSubGame {
  I?: number;
  PN?: string;
  TG?: string;
  P?: number;
}

interface RawStatEntry {
  ID?: number;
  N?: string;
  S1?: string;
  S2?: string;
}

interface RawLiveGame {
  I?: number;
  L?: string;
  LE?: string;
  O1?: string;
  O2?: string;
  O1IMG?: string[];
  O2IMG?: string[];
  E?: RawZipEvent[];
  SG?: RawZipSubGame[];
  GE?: RawZipGroup[];
  SC?: {
    FS?: { S1?: number; S2?: number };
    TS?: number;
    CP?: number;
    CPS?: string;
    ST?: Array<{ Key?: number; Value?: RawStatEntry[] }>;
  };
}

export interface LiveSignalMatchStats {
  attacksHome: number | null;
  attacksAway: number | null;
  dangerousAttacksHome: number | null;
  dangerousAttacksAway: number | null;
  shotsOnTargetHome: number | null;
  shotsOnTargetAway: number | null;
  cornersHome: number | null;
  cornersAway: number | null;
  yellowCardsHome: number | null;
  yellowCardsAway: number | null;
  foulsHome: number | null;
  foulsAway: number | null;
}

export interface LiveRadarOption {
  marketFamily: string;
  periodLabel: 'FT' | 'HT';
  selection: string;
  odds: number;
  impliedProbability: number;
  radarConfidence: number;
  isStatMarket: boolean;
  radarReason: string;
  score: number;
}

export interface LiveRadarSignalOutput {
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
  liveStats: LiveSignalMatchStats;
  availableFamilies: string[];
  availableFamiliesCount: number;
  availableOptionsCount: number;
  isLocked: boolean;
  bestPick: {
    marketFamily: string;
    periodLabel: 'FT' | 'HT';
    selection: string | null;
    odds: number | null;
    impliedProbability: number | null;
    radarConfidence: number;
    isStatMarket: boolean;
    radarReason: string | null;
  };
}

export type LiveRadarSignalOutcome = 'pending' | 'won' | 'lost' | 'cancelled';

export interface LiveRadarHistorySummary {
  total: number;
  won: number;
  lost: number;
  cancelled: number;
  pending: number;
  winRate: number | null;
}

export interface LiveRadarSignalHistoryOutput extends LiveRadarSignalOutput {
  slotKey: string;
  slotStartIso: string;
  slotEndsAtIso: string;
  savedAt: string;
  slotStatus: 'finished' | 'active';
  outcome: LiveRadarSignalOutcome;
  finalScore: string | null;
  statResultLabel: string | null;
  settledAt: string | null;
}

export interface LiveRadarSignalsPayload {
  updatedAt: string;
  slotKey: string;
  slotStartIso: string;
  slotEndsAtIso: string;
  nextSlotInSec: number;
  isFrozen: boolean;
  isRestricted: boolean;
  restrictedUntilIso: string | null;
  totalLiveScanned: number;
  totalOptionsVerified: number;
  signals: LiveRadarSignalOutput[];
  history: LiveRadarSignalHistoryOutput[];
  historySummary: LiveRadarHistorySummary;
  cached: boolean;
}

interface PersistedHourlySlot {
  slotKey: string;
  slotStartIso: string;
  slotEndsAtIso: string;
  updatedAt: string;
  totalLiveScanned: number;
  totalOptionsVerified: number;
  item: Omit<LiveRadarSignalOutput, 'isLocked'> | null;
  restricted?: boolean;
  outcome?: LiveRadarSignalOutcome;
  finalScore?: string | null;
  statResultLabel?: string | null;
  settledAt?: string | null;
}

interface InternalScanCache {
  fetchedAtMs: number;
  totalLiveScanned: number;
  totalOptionsVerified: number;
  items: Array<Omit<LiveRadarSignalOutput, 'isLocked'>>;
}

const CACHE_TTL_MS = 45_000;
const FORCE_REFRESH_MIN_GAP_MS = 12_000;
let liveScanCache: InternalScanCache | null = null;
let inFlightSlotScan: Promise<PersistedHourlySlot | null> | null = null;

function getCurrentHourSlot(nowMs = Date.now()): {
  slotKey: string;
  slotStartMs: number;
  slotEndMs: number;
  slotStartIso: string;
  slotEndsAtIso: string;
  nextSlotInSec: number;
} {
  const hourMs = 3_600_000;
  const slotStartMs = Math.floor(nowMs / hourMs) * hourMs;
  const slotEndMs = slotStartMs + hourMs;
  const d = new Date(slotStartMs);
  const slotKey = d.toISOString().slice(0, 13); // YYYY-MM-DDTHH
  return {
    slotKey,
    slotStartMs,
    slotEndMs,
    slotStartIso: d.toISOString(),
    slotEndsAtIso: new Date(slotEndMs).toISOString(),
    nextSlotInSec: Math.max(1, Math.ceil((slotEndMs - nowMs) / 1000)),
  };
}

function buildTeamLogoUrl(imgArr?: string[]): string | null {
  const first = Array.isArray(imgArr) ? imgArr[0] : '';
  if (!first || typeof first !== 'string') return null;
  if (/^https?:\/\//i.test(first)) return first;
  return `https://v2l.traincdn.com/sfiles/logo_teams/${first}`;
}

function isExcludedLiveLeague(league: string): boolean {
  const l = (league || '').trim();
  if (!l) return true;
  // Catch 1xBet virtual/short '+' leagues such as "MLS+", "EPL+", "La Liga+", "UEFA+"
  if (/\+\s*$/.test(l) || /\b(?:mls|epl|laliga|la\s*liga|serie\s*a|bundesliga|ligue\s*1|uefa|super\s*league|premier\s*league|championship|europa|world\s*cup)\s*\+/i.test(l)) {
    return true;
  }
  return /fifa|esport|cyber|srl|simulated|penalty|[2-8]\s*[x×х]\s*[2-8]|rush|short\s*football|student\s*league|subsoccer|acl\s*indoor|indoor|futsal|beach\s*soccer|budnesliga|\blfl\b|virtual|table\s*football|soap|marble|derby\s*league|electronic|e-?league|fc\s*2[4-6]|\bpes\b|amateur/i.test(
    l
  );
}

function hasAnyLiveStats(stats?: LiveSignalMatchStats | null): boolean {
  if (!stats) return false;
  return (
    (stats.attacksHome ?? 0) +
      (stats.attacksAway ?? 0) +
      (stats.dangerousAttacksHome ?? 0) +
      (stats.dangerousAttacksAway ?? 0) +
      (stats.shotsOnTargetHome ?? 0) +
      (stats.shotsOnTargetAway ?? 0) +
      (stats.cornersHome ?? 0) +
      (stats.cornersAway ?? 0) >
    0
  );
}

function parseStatNumber(raw?: string): number | null {
  if (typeof raw !== 'string') return null;
  const cleaned = raw.trim().replace(',', '.');
  const m = cleaned.match(/-?\d+(?:\.\d+)?/);
  if (!m) return null;
  const n = Number.parseFloat(m[0]);
  return Number.isFinite(n) ? n : null;
}

function extractLiveStats(sc?: RawLiveGame['SC']): LiveSignalMatchStats {
  const out: LiveSignalMatchStats = {
    attacksHome: null,
    attacksAway: null,
    dangerousAttacksHome: null,
    dangerousAttacksAway: null,
    shotsOnTargetHome: null,
    shotsOnTargetAway: null,
    cornersHome: null,
    cornersAway: null,
    yellowCardsHome: null,
    yellowCardsAway: null,
    foulsHome: null,
    foulsAway: null,
  };
  const blocks = Array.isArray(sc?.ST) ? sc.ST : [];
  for (const blk of blocks) {
    const entries = Array.isArray(blk?.Value) ? blk.Value : [];
    for (const s of entries) {
      const name = String(s?.N || '').toLowerCase();
      const h = parseStatNumber(s?.S1);
      const a = parseStatNumber(s?.S2);
      if (h === null || a === null) continue;
      if (/attaques?\s*dang|dangerous\s*attacks?/i.test(name) || s.ID === 58) {
        out.dangerousAttacksHome = h;
        out.dangerousAttacksAway = a;
      } else if (/^attaques?$|^attacks?$/i.test(name) || s.ID === 45) {
        out.attacksHome = h;
        out.attacksAway = a;
      } else if (/tirs?\s*cadr|shots?\s*on\s*target|on\s*target/i.test(name) || s.ID === 59) {
        out.shotsOnTargetHome = h;
        out.shotsOnTargetAway = a;
      } else if (/corner/i.test(name) || s.ID === 70) {
        out.cornersHome = h;
        out.cornersAway = a;
      } else if (/carton.*jaun|yellow\s*card/i.test(name) || s.ID === 26) {
        out.yellowCardsHome = h;
        out.yellowCardsAway = a;
      } else if (/faute|foul/i.test(name)) {
        out.foulsHome = h;
        out.foulsAway = a;
      }
    }
  }
  return out;
}

function getLeaguePriorityScore(league: string): number {
  const l = (league || '').toLowerCase();
  if (
    /premier league|la liga|laliga|serie a|bundesliga|ligue 1|champions league|europa league|conference league|eredivisie|primeira liga|jupiler|super lig|süper lig|brasileir|liga profesional|superligaen|eliteserien|tipico|bundesliga\. autriche/.test(
      l
    )
  ) {
    return 40;
  }
  if (/espagne|angleterre|italie|allemagne|france|portugal|pays-bas|belgique|turquie|br[eé]sil|argentine|danemark|norv[eè]ge|autriche|mali/.test(l)) {
    return 24;
  }
  if (/championship|serie b|ligue 2|segunda|2\. bundesliga|liga 2|premiership|ekstraklasa|super league/.test(l)) {
    return 14;
  }
  return 0;
}

async function fetchJsonWithMirrors<T>(path: string, timeoutMs = 3800): Promise<T | null> {
  for (const host of LIVE_HOSTS) {
    try {
      const res = await fetch(`${host}${path}`, {
        headers: { 'User-Agent': UA, Accept: 'application/json' },
        signal: AbortSignal.timeout(timeoutMs),
      });
      if (!res.ok) continue;
      return (await res.json()) as T;
    } catch {
      // Try next mirror
    }
  }
  return null;
}

async function fetchLiveZip(id: number, withSubGames: boolean): Promise<RawLiveGame | null> {
  const subParam = withSubGames
    ? 'isSubGames=true&allEventsGroupSubGames=true&countevents=350'
    : 'isSubGames=false&countevents=250';
  const json = await fetchJsonWithMirrors<{ Value?: RawLiveGame }>(
    `/service-api/LiveFeed/GetGameZip?id=${encodeURIComponent(String(id))}&lng=fr&${subParam}&GroupEvents=true&grMode=4&marketType=1`,
    3600
  );
  if (json?.Value && Array.isArray(json.Value.GE) && json.Value.GE.length > 0) {
    return json.Value;
  }
  return null;
}

function flattenGroupEvents(ge: RawZipGroup[] | undefined, groupId: number): RawZipEvent[] {
  const grp = (ge ?? []).find((g) => g.G === groupId);
  if (!grp || !Array.isArray(grp.E)) return [];
  const out: RawZipEvent[] = [];
  for (const col of grp.E) {
    if (!Array.isArray(col)) continue;
    for (const ev of col) {
      if (ev && typeof ev.C === 'number' && Number.isFinite(ev.C) && ev.C > 1.01) {
        out.push(ev);
      }
    }
  }
  return out;
}

function clamp(n: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, n));
}

function formatLine(n: number): string {
  return Number.isInteger(n) ? `${n}.0` : String(n);
}

function scoreStatProjection(
  currentTotal: number,
  minute: number,
  expectedFullMin: number,
  direction: 'over' | 'under',
  line: number,
  odds: number,
  statName: string,
  periodLabel: 'FT' | 'HT',
  pressureBoost = 0
): { prob: number; score: number; reason: string } {
  const effectiveMin = clamp(minute, 5, periodLabel === 'HT' ? 44 : 88);
  const targetEnd = periodLabel === 'HT' ? 46 : 92;
  const remainingFraction = Math.max(0.05, (targetEnd - effectiveMin) / targetEnd);
  const livePace = currentTotal / Math.max(8, effectiveMin);
  const projectedTotal =
    currentTotal + (livePace * 0.65 + (expectedFullMin / targetEnd) * 0.35) * (targetEnd - effectiveMin) + pressureBoost * remainingFraction;
  const diff = direction === 'over' ? projectedTotal - line : line - projectedTotal;
  const implied = clamp(Math.round((1 / odds) * 100), 8, 92);
  const rawProb = clamp(Math.round(50 + diff * 11), 32, 86);
  // Blend Radar live projection with bookmaker implied probability for honest calibration
  const blended = clamp(Math.round(rawProb * 0.62 + implied * 0.38), 35, 86);
  let score = blended + 16; // Strong priority for verified statistical live markets
  if (odds >= 1.5 && odds <= 2.35) score += 16;
  else if (odds >= 1.38 && odds < 1.5) score += 8;
  else if (odds > 2.35 && odds <= 3.0) score += 6;
  else if (odds < 1.25 || odds > 3.6) score -= 18;
  if (diff > 0.4) score += 8;
  else if (diff < -0.6) score -= 12;
  const reason = `Actuel : ${currentTotal} ${statName.toLowerCase()} à la ${minute}’ · Projection Radar ${periodLabel === 'HT' ? '1re MT' : 'FT'} : ~${projectedTotal.toFixed(1)}`;
  return { prob: blended, score, reason };
}

function collectStatGroupOptions(params: {
  ge: RawZipGroup[] | undefined;
  marketFamily: string;
  periodLabel: 'FT' | 'HT';
  currentTotal: number | null;
  minute: number;
  expectedFull: number;
  pressureBoost?: number;
}): LiveRadarOption[] {
  const { ge, marketFamily, periodLabel, currentTotal, minute, expectedFull, pressureBoost = 0 } = params;
  const evs = flattenGroupEvents(ge, 17);
  const out: LiveRadarOption[] = [];
  for (const ev of evs) {
    if (typeof ev.P !== 'number' || typeof ev.C !== 'number') continue;
    if (ev.C < 1.32 || ev.C > 3.6) continue;
    if (ev.T !== 9 && ev.T !== 10) continue;
    const direction: 'over' | 'under' = ev.T === 9 ? 'over' : 'under';
    const implied = clamp(Math.round((1 / ev.C) * 100), 10, 90);
    const label = `${direction === 'over' ? 'Plus de' : 'Moins de'} ${formatLine(ev.P)} ${marketFamily.toLowerCase()}${
      periodLabel === 'HT' ? ' (1ère MT)' : ''
    }`;
    if (currentTotal !== null) {
      const proj = scoreStatProjection(
        currentTotal,
        minute,
        expectedFull,
        direction,
        ev.P,
        ev.C,
        marketFamily,
        periodLabel,
        pressureBoost
      );
      out.push({
        marketFamily,
        periodLabel,
        selection: label,
        odds: Number(ev.C.toFixed(2)),
        impliedProbability: implied,
        radarConfidence: proj.prob,
        isStatMarket: true,
        radarReason: proj.reason,
        score: proj.score,
      });
    } else {
      let score = implied + 24;
      if (ev.C >= 1.5 && ev.C <= 2.35) score += 18;
      else if (ev.C >= 1.38 && ev.C < 1.5) score += 10;
      else if (ev.C > 2.35 && ev.C <= 2.8) score += 6;
      out.push({
        marketFamily,
        periodLabel,
        selection: label,
        odds: Number(ev.C.toFixed(2)),
        impliedProbability: implied,
        radarConfidence: clamp(Math.round(implied + 2), 40, 82),
        isStatMarket: true,
        radarReason: `Marché statistique vérifié en direct sur 1xBet (${periodLabel === 'HT' ? '1re MT' : 'Match entier'})`,
        score,
      });
    }
  }
  return out;
}

function collectMainMarketOptions(params: {
  ge: RawZipGroup[] | undefined;
  homeTeam: string;
  awayTeam: string;
  homeScore: number;
  awayScore: number;
  minute: number;
  stats: LiveSignalMatchStats;
}): LiveRadarOption[] {
  const { ge, homeTeam, awayTeam, homeScore, awayScore, minute, stats } = params;
  const out: LiveRadarOption[] = [];
  const totalGoals = homeScore + awayScore;
  const sotTotal =
    stats.shotsOnTargetHome !== null && stats.shotsOnTargetAway !== null
      ? stats.shotsOnTargetHome + stats.shotsOnTargetAway
      : null;
  const daHome = stats.dangerousAttacksHome ?? 0;
  const daAway = stats.dangerousAttacksAway ?? 0;
  const daTotal = daHome + daAway;
  const hasStats = sotTotal !== null || daTotal > 0;
  const attackMomentum =
    hasStats ? (daHome - daAway) / Math.max(15, daTotal) + ((stats.shotsOnTargetHome ?? 0) - (stats.shotsOnTargetAway ?? 0)) * 0.08 : 0;

  // Totaux Buts (G=17)
  for (const ev of flattenGroupEvents(ge, 17)) {
    if (typeof ev.P !== 'number' || typeof ev.C !== 'number') continue;
    if (ev.C < 1.42 || ev.C > 3.2) continue;
    if (ev.T !== 9 && ev.T !== 10) continue;
    if (ev.P > 5.5 && totalGoals <= 2) continue;
    const isOver = ev.T === 9;
    const implied = clamp(Math.round((1 / ev.C) * 100), 10, 90);
    const remainingMin = Math.max(4, 92 - minute);
    const shotRate = sotTotal !== null ? sotTotal / Math.max(8, minute) : 0.1;
    const daRate = daTotal > 0 ? daTotal / Math.max(8, minute) : 0.9;
    const estRemainingGoals = (shotRate * 0.28 + daRate * 0.012) * remainingMin;
    const projTotal = totalGoals + estRemainingGoals;
    const diff = isOver ? projTotal - ev.P : ev.P - projTotal;
    const rawProb = clamp(Math.round(50 + diff * 14), 34, 84);
    const blended = clamp(Math.round(rawProb * 0.55 + implied * 0.45), 35, 84);
    let score = blended + 6;
    if (ev.C >= 1.5 && ev.C <= 2.35) score += 14;
    else if (ev.C >= 1.38 && ev.C < 1.5) score += 6;
    if (diff > 0.3) score += 6;
    out.push({
      marketFamily: 'Totaux buts',
      periodLabel: 'FT',
      selection: `${isOver ? 'Plus de' : 'Moins de'} ${formatLine(ev.P)} buts`,
      odds: Number(ev.C.toFixed(2)),
      impliedProbability: implied,
      radarConfidence: blended,
      isStatMarket: false,
      radarReason: `Score ${homeScore}-${awayScore} à la ${minute}’ · Projection buts Radar : ~${projTotal.toFixed(1)}${
        sotTotal !== null ? ` (${sotTotal} tirs cadrés)` : ''
      }`,
      score,
    });
  }

  // BTTS (G=19)
  if (homeScore === 0 || awayScore === 0) {
    for (const ev of flattenGroupEvents(ge, 19)) {
      if (typeof ev.C !== 'number' || ev.C < 1.38 || ev.C > 3.1) continue;
      if (ev.T !== 180 && ev.T !== 181) continue;
      const isYes = ev.T === 180;
      const implied = clamp(Math.round((1 / ev.C) * 100), 10, 90);
      const trailingActive =
        (homeScore === 0 && (stats.shotsOnTargetHome ?? 0) >= 2) ||
        (awayScore === 0 && (stats.shotsOnTargetAway ?? 0) >= 2);
      const bonus = isYes && trailingActive && minute <= 72 ? 8 : !isYes && minute >= 65 ? 5 : 0;
      let score = implied + 4 + bonus;
      if (ev.C >= 1.5 && ev.C <= 2.3) score += 11;
      out.push({
        marketFamily: 'BTTS',
        periodLabel: 'FT',
        selection: isYes ? 'Les deux équipes marquent · Oui' : 'Les deux équipes marquent · Non',
        odds: Number(ev.C.toFixed(2)),
        impliedProbability: implied,
        radarConfidence: clamp(Math.round(implied + bonus * 0.6), 36, 82),
        isStatMarket: false,
        radarReason: trailingActive
          ? `L’équipe muette cadre déjà des tirs à la ${minute}’`
          : `Contexte score ${homeScore}-${awayScore} à la ${minute}’`,
        score,
      });
    }
  }

  // 1X2 (G=1)
  for (const ev of flattenGroupEvents(ge, 1)) {
    if (typeof ev.C !== 'number' || ev.C < 1.42 || ev.C > 3.2) continue;
    if (ev.T !== 1 && ev.T !== 2 && ev.T !== 3) continue;
    const implied = clamp(Math.round((1 / ev.C) * 100), 10, 90);
    const label =
      ev.T === 1 ? `Victoire ${homeTeam}` : ev.T === 3 ? `Victoire ${awayTeam}` : 'Match nul';
    let momBonus = 0;
    if (ev.T === 1 && attackMomentum > 0.15) momBonus = 7;
    if (ev.T === 3 && attackMomentum < -0.15) momBonus = 7;
    let score = implied + 2 + momBonus;
    if (ev.C >= 1.5 && ev.C <= 2.35) score += 10;
    out.push({
      marketFamily: '1X2',
      periodLabel: 'FT',
      selection: label,
      odds: Number(ev.C.toFixed(2)),
      impliedProbability: implied,
      radarConfidence: clamp(Math.round(implied + momBonus * 0.5), 36, 84),
      isStatMarket: false,
      radarReason: `Dynamique en direct (${homeScore}-${awayScore} à la ${minute}’${
        daTotal > 0 ? `, attaques dang. ${daHome}-${daAway}` : ''
      })`,
      score,
    });
  }

  // Double Chance (G=8)
  for (const ev of flattenGroupEvents(ge, 8)) {
    if (typeof ev.C !== 'number' || ev.C < 1.38 || ev.C > 2.6) continue;
    if (ev.T !== 4 && ev.T !== 5 && ev.T !== 6) continue;
    const implied = clamp(Math.round((1 / ev.C) * 100), 10, 90);
    const label = ev.T === 4 ? `1X (${homeTeam} ou Nul)` : ev.T === 6 ? `X2 (Nul ou ${awayTeam})` : '12 (Pas de nul)';
    let score = implied + 2;
    if (ev.C >= 1.5 && ev.C <= 2.2) score += 10;
    out.push({
      marketFamily: 'Double Chance',
      periodLabel: 'FT',
      selection: label,
      odds: Number(ev.C.toFixed(2)),
      impliedProbability: implied,
      radarConfidence: clamp(implied, 38, 84),
      isStatMarket: false,
      radarReason: `Sécurité Double Chance vérifiée à la ${minute}’ (${homeScore}-${awayScore})`,
      score,
    });
  }

  return out;
}

async function analyzeLiveGame(game: RawLiveGame): Promise<Omit<LiveRadarSignalOutput, 'isLocked'> | null> {
  const id = Number(game.I);
  const homeTeam = String(game.O1 || '').trim();
  const awayTeam = String(game.O2 || '').trim();
  const league = String(game.L || game.LE || '').trim();
  if (!Number.isFinite(id) || id <= 0 || !homeTeam || !awayTeam) return null;

  const mainZip = await fetchLiveZip(id, true);
  if (!mainZip || !Array.isArray(mainZip.GE) || mainZip.GE.length === 0) return null;

  const sc = mainZip.SC ?? game.SC;
  const rawTs = typeof sc?.TS === 'number' && Number.isFinite(sc.TS) ? sc.TS : 0;
  const minute = clamp(Math.floor(rawTs / 60), 0, 95);
  const periodText = String(sc?.CPS || (minute === 0 ? 'Imminent' : sc?.CP === 2 ? '2e MT' : '1re MT')).trim();
  if (/termin|finish|annul|report/i.test(periodText)) return null;

  const homeScore = Number(sc?.FS?.S1 ?? 0);
  const awayScore = Number(sc?.FS?.S2 ?? 0);
  const stats = extractLiveStats(sc);
  const hasActiveStats = hasAnyLiveStats(stats);
  // Reject unstarted 0-minute matches with zero live match stats
  if (minute < 2 && !hasActiveStats) return null;
  const statCurrent = (h: number | null, a: number | null) =>
    hasActiveStats && minute >= 3 && h !== null && a !== null ? h + a : null;

  const sg = Array.isArray(mainZip.SG) ? mainZip.SG : [];
  const cornersSub = sg.find((s) => !/mi[- ]?temps|half|period/i.test(s?.PN || '') && s?.P !== 1 && s?.P !== 2 && /^corners?$/i.test((s?.TG || '').trim()));
  const cardsSub = sg.find((s) => !/mi[- ]?temps|half|period/i.test(s?.PN || '') && s?.P !== 1 && s?.P !== 2 && /cartons?\s*jaunes?|yellow\s*cards?/i.test((s?.TG || '').trim()));
  const sotFtSub = sg.find((s) => !/mi[- ]?temps|half|period/i.test(s?.PN || '') && s?.P !== 1 && s?.P !== 2 && /tirs?\s*cadr|shots?\s*on\s*target/i.test((s?.TG || '').trim()));
  const foulsFtSub = sg.find((s) => !/mi[- ]?temps|half|period/i.test(s?.PN || '') && s?.P !== 1 && s?.P !== 2 && /^fautes?$|^fouls?$/i.test((s?.TG || '').trim()));
  const throwsFtSub = sg.find((s) => !/mi[- ]?temps|half|period/i.test(s?.PN || '') && s?.P !== 1 && s?.P !== 2 && /^touches?$|^throw[- ]?ins?$/i.test((s?.TG || '').trim()));

  const [cornersZip, cardsZip, sotZip, foulsZip, throwsZip] = await Promise.all([
    cornersSub?.I ? fetchLiveZip(cornersSub.I, false).catch(() => null) : Promise.resolve(null),
    cardsSub?.I ? fetchLiveZip(cardsSub.I, false).catch(() => null) : Promise.resolve(null),
    sotFtSub?.I ? fetchLiveZip(sotFtSub.I, false).catch(() => null) : Promise.resolve(null),
    foulsFtSub?.I ? fetchLiveZip(foulsFtSub.I, false).catch(() => null) : Promise.resolve(null),
    throwsFtSub?.I ? fetchLiveZip(throwsFtSub.I, false).catch(() => null) : Promise.resolve(null),
  ]);

  const daBoost =
    stats.dangerousAttacksHome !== null && stats.dangerousAttacksAway !== null
      ? clamp((stats.dangerousAttacksHome + stats.dangerousAttacksAway) / Math.max(12, minute) - 0.8, -0.6, 1.4)
      : 0;

  const cornersTotal = statCurrent(stats.cornersHome, stats.cornersAway);
  const cardsTotal = statCurrent(stats.yellowCardsHome, stats.yellowCardsAway);
  const sotTotal = statCurrent(stats.shotsOnTargetHome, stats.shotsOnTargetAway);
  const foulsTotal = statCurrent(stats.foulsHome, stats.foulsAway);

  const candidates: LiveRadarOption[] = [
    ...collectMainMarketOptions({
      ge: mainZip.GE,
      homeTeam,
      awayTeam,
      homeScore,
      awayScore,
      minute,
      stats,
    }),
    ...(cornersZip
      ? collectStatGroupOptions({
          ge: cornersZip.GE,
          marketFamily: 'Corners',
          periodLabel: 'FT',
          currentTotal: cornersTotal,
          minute,
          expectedFull: 9.8,
          pressureBoost: daBoost * 1.4,
        })
      : []),
    ...(sotZip
      ? collectStatGroupOptions({
          ge: sotZip.GE,
          marketFamily: 'Tirs cadrés',
          periodLabel: 'FT',
          currentTotal: sotTotal,
          minute,
          expectedFull: 8.6,
          pressureBoost: daBoost * 1.1,
        })
      : []),
    ...(cardsZip
      ? collectStatGroupOptions({
          ge: cardsZip.GE,
          marketFamily: 'Cartons jaunes',
          periodLabel: 'FT',
          currentTotal: cardsTotal,
          minute,
          expectedFull: 4.2,
          pressureBoost: Math.abs(homeScore - awayScore) <= 1 ? 0.5 : 0,
        })
      : []),
    ...(foulsZip
      ? collectStatGroupOptions({
          ge: foulsZip.GE,
          marketFamily: 'Fautes',
          periodLabel: 'FT',
          currentTotal: foulsTotal,
          minute,
          expectedFull: 23.5,
          pressureBoost: Math.abs(homeScore - awayScore) <= 1 ? 1.8 : 0,
        })
      : []),
    ...(throwsZip
      ? collectStatGroupOptions({
          ge: throwsZip.GE,
          marketFamily: 'Touches',
          periodLabel: 'FT',
          currentTotal: null,
          minute,
          expectedFull: 38,
        })
      : []),
  ];

  // Count ALL verified raw open events across main + stat subgames
  const countEvents = (z: RawLiveGame | null) =>
    (z?.GE ?? []).reduce((sum, g) => sum + (g.E ?? []).reduce((s2, c) => s2 + (Array.isArray(c) ? c.length : 0), 0), 0);
  const totalOptions =
    countEvents(mainZip) +
    countEvents(cornersZip) +
    countEvents(cardsZip) +
    countEvents(sotZip) +
    countEvents(foulsZip) +
    countEvents(throwsZip);

  if (candidates.length === 0) return null;

  const families = Array.from(new Set(candidates.map((c) => c.marketFamily)));
  candidates.sort((a, b) => b.score - a.score);
  const best = candidates[0];

  return {
    matchId: id,
    league,
    homeTeam,
    awayTeam,
    homeLogo: buildTeamLogoUrl(mainZip.O1IMG ?? game.O1IMG),
    awayLogo: buildTeamLogoUrl(mainZip.O2IMG ?? game.O2IMG),
    homeScore,
    awayScore,
    minute,
    periodText,
    liveStats: stats,
    availableFamilies: families,
    availableFamiliesCount: families.length,
    availableOptionsCount: Math.max(candidates.length, totalOptions),
    bestPick: {
      marketFamily: best.marketFamily,
      periodLabel: best.periodLabel,
      selection: best.selection,
      odds: best.odds,
      impliedProbability: best.impliedProbability,
      radarConfidence: best.radarConfidence,
      isStatMarket: best.isStatMarket,
      radarReason: best.radarReason,
    },
  };
}

async function runLiveRadarScan(): Promise<InternalScanCache> {
  const feed = await fetchJsonWithMirrors<{ Value?: RawLiveGame[] }>(
    '/service-api/LiveFeed/Get1x2_VZip?sports=1&count=80&lng=fr&mode=4',
    6000
  );
  const rawGames = Array.isArray(feed?.Value) ? feed.Value : [];

  const eligible = rawGames
    .filter((g) => {
      const league = String(g?.L || g?.LE || '');
      if (isExcludedLiveLeague(league)) return false;
      if (!g?.I || !g?.O1 || !g?.O2) return false;
      const period = String(g?.SC?.CPS || '');
      if (/termin|finish|annul|report/i.test(period)) return false;
      const min = typeof g?.SC?.TS === 'number' ? Math.floor(g.SC.TS / 60) : 0;
      const stCount = (g.SC?.ST ?? []).reduce(
        (s, blk) => s + (Array.isArray(blk.Value) ? blk.Value.length : 0),
        0
      );
      if (min > 60) return false;
      if (min < 2 && stCount === 0) return false;
      return true;
    })
    .sort((a, b) => {
      const scoreGame = (g: RawLiveGame) => {
        const leagueScore = getLeaguePriorityScore(String(g.L || g.LE || ''));
        const stCount = (g.SC?.ST ?? []).reduce((s, blk) => s + (Array.isArray(blk.Value) ? blk.Value.length : 0), 0);
        const min = typeof g.SC?.TS === 'number' ? Math.floor(g.SC.TS / 60) : 0;
        const activeBonus = min >= 5 && min <= 50 ? 40 : min >= 2 ? 24 : 0;
        return leagueScore + Math.min(24, stCount * 2) + activeBonus;
      };
      return scoreGame(b) - scoreGame(a);
    })
    .slice(0, 12);

  const items: Array<Omit<LiveRadarSignalOutput, 'isLocked'>> = [];
  let totalOptionsVerified = 0;
  const startedAt = Date.now();
  const batchSize = 4;

  for (let i = 0; i < eligible.length; i += batchSize) {
    if (Date.now() - startedAt > 18_000) break;
    const batch = eligible.slice(i, i + batchSize);
    const results = await Promise.all(batch.map((g) => analyzeLiveGame(g).catch(() => null)));
    for (const r of results) {
      if (r) {
        items.push(r);
        totalOptionsVerified += r.availableOptionsCount;
      }
    }
  }

  items.sort((a, b) => {
    const rankItem = (x: Omit<LiveRadarSignalOutput, 'isLocked'>) =>
      x.bestPick.radarConfidence +
      (x.bestPick.isStatMarket ? 10 : 0) +
      (hasAnyLiveStats(x.liveStats) ? 8 : 0);
    return rankItem(b) - rankItem(a);
  });

  const snapshot: InternalScanCache = {
    fetchedAtMs: Date.now(),
    totalLiveScanned: eligible.length,
    totalOptionsVerified,
    items,
  };
  liveScanCache = snapshot;
  return snapshot;
}

const RESTRICTED_SLOT_KEYS = new Set<string>(['2026-12-27T10']);
const SETTLE_COOLDOWN_MS = 120_000;
let lastSettleAttemptMs = 0;
let inFlightSettlement: Promise<void> | null = null;

function foldText(raw: string): string {
  return (raw || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim();
}

function mapFamilyToCategory(family: string): VipHistoryRecord['category'] {
  if (/corner/i.test(family)) return 'corners';
  if (/carton|jaune|yellow/i.test(family)) return 'yellow_cards';
  if (/faute|foul/i.test(family)) return 'fouls';
  return 'elite';
}

function splitScoreAndStat(rawFinalScore: string): { score: string; stat: string | null } {
  const m = rawFinalScore.match(/^(.+?)\s*\(([^)]+)\)\s*$/);
  if (!m) return { score: rawFinalScore.trim(), stat: null };
  const statRaw = m[2].trim();
  const pretty = statRaw
    .replace(/\bcart\./i, 'cartons jaunes')
    .replace(/\bcorn\./i, 'corners')
    .replace(/\btirs\s*cadr\./i, 'tirs cadrés');
  return { score: m[1].trim(), stat: pretty };
}

async function fetchFinishedGamesForDay(
  dayUtcMidnightSec: number,
  leagueHints: string[]
): Promise<FinishedGameSettlementItem[]> {
  const dateFrom = dayUtcMidnightSec;
  const dateTo = dateFrom + 86400;
  const champsJson = await fetchJsonWithMirrors<{ items?: Array<{ id: number; name?: string }> }>(
    `/service-api/result/web/api/v2/champs?dateFrom=${dateFrom}&dateTo=${dateTo}&lng=fr&sportIds=1`,
    4500
  );
  const allChamps = Array.isArray(champsJson?.items) ? champsJson.items : [];
  if (allChamps.length === 0) return [];

  const foldedHints = Array.from(new Set(leagueHints.map(foldText).filter(Boolean)));
  const matchedIds = allChamps
    .filter((c) => {
      const name = foldText(c.name || '');
      if (!name) return false;
      return foldedHints.some((h) => name === h || name.includes(h) || h.includes(name));
    })
    .map((c) => c.id)
    .slice(0, 15);

  if (matchedIds.length === 0) return [];

  const batches = await Promise.all(
    matchedIds.map(async (cId) => {
      const json = await fetchJsonWithMirrors<{ items?: FinishedGameSettlementItem[] }>(
        `/service-api/result/mobile/api/v2/games?dateFrom=${dateFrom}&dateTo=${dateTo}&lng=fr&champIds=${cId}`,
        4500
      );
      return Array.isArray(json?.items) ? json.items : [];
    })
  );

  return batches.flat();
}

async function settleHourlySignalSlots(
  currentSlotKey: string,
  forceFresh: boolean
): Promise<void> {
  const allSlots = listLiveHourlySignalSlots<PersistedHourlySlot>();
  type SettledCandidateSlot = PersistedHourlySlot & {
    item: Omit<LiveRadarSignalOutput, 'isLocked'>;
  };
  const pendingSlots = allSlots.filter(
    (s): s is SettledCandidateSlot =>
      Boolean(
        s &&
          !s.restricted &&
          !RESTRICTED_SLOT_KEYS.has(s.slotKey) &&
          s.item &&
          s.item.bestPick?.selection &&
          s.slotKey !== currentSlotKey &&
          (!s.outcome || s.outcome === 'pending')
      )
  );
  if (pendingSlots.length === 0) return;

  const hasNeverChecked = pendingSlots.some((s) => !s.outcome);
  const now = Date.now();
  if (!forceFresh && !hasNeverChecked && now - lastSettleAttemptMs < SETTLE_COOLDOWN_MS) {
    return;
  }
  if (inFlightSettlement) {
    await inFlightSettlement;
    return;
  }

  inFlightSettlement = (async () => {
    try {
      lastSettleAttemptMs = Date.now();
      const byDay = new Map<number, SettledCandidateSlot[]>();
      for (const slot of pendingSlots) {
        const d = new Date(slot.slotStartIso || slot.updatedAt);
        if (Number.isNaN(d.getTime())) continue;
        const midnightSec = Math.floor(
          Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()) / 1000
        );
        const list = byDay.get(midnightSec) ?? [];
        list.push(slot);
        byDay.set(midnightSec, list);
      }

      const todayUtcMidnight = Math.floor(
        Date.UTC(new Date().getUTCFullYear(), new Date().getUTCMonth(), new Date().getUTCDate()) /
          1000
      );

      for (const [daySec, slots] of byDay.entries()) {
        const leagueHints = slots.map((s) => s.item.league).filter(Boolean);
        const games = await fetchFinishedGamesForDay(daySec, leagueHints);
        const nextDayGames =
          daySec < todayUtcMidnight
            ? await fetchFinishedGamesForDay(daySec + 86400, leagueHints)
            : [];
        const combined = [...games, ...nextDayGames];

        for (const slot of slots) {
          const fakeEntry: VipHistoryRecord = {
            id: `live-hour-${slot.slotKey}`,
            dateKey: slot.slotKey.slice(0, 10),
            matchId: slot.item.matchId,
            sportId: 1,
            league: slot.item.league,
            homeTeam: slot.item.homeTeam,
            awayTeam: slot.item.awayTeam,
            homeLogo: slot.item.homeLogo,
            awayLogo: slot.item.awayLogo,
            kickoffUnix: null,
            category: mapFamilyToCategory(slot.item.bestPick.marketFamily),
            categoryLabel: 'Live Signal 1h',
            marketCategory: slot.item.bestPick.marketFamily,
            selection: String(slot.item.bestPick.selection || ''),
            odds: slot.item.bestPick.odds ?? 0,
            confidence: slot.item.bestPick.radarConfidence,
            finalScore: '',
            publishedAt: slot.updatedAt,
            settledAt: null,
            status: 'pending',
          };

          const result = evaluateVipHistoryEntry(fakeEntry, combined);
          if (
            result &&
            (result.status === 'won' || result.status === 'lost' || result.status === 'cancelled')
          ) {
            const { score, stat } = splitScoreAndStat(result.finalScore);
            saveLiveHourlySignalSlot<PersistedHourlySlot>({
              ...slot,
              outcome: result.status,
              finalScore: score,
              statResultLabel: stat,
              settledAt: new Date().toISOString(),
            });
          } else if (!slot.outcome) {
            saveLiveHourlySignalSlot<PersistedHourlySlot>({
              ...slot,
              outcome: 'pending',
            });
          }
        }
      }
    } catch {
      // Keep existing slots untouched if result feed temporarily fails
    } finally {
      inFlightSettlement = null;
    }
  })();

  await inFlightSettlement;
}

export async function getVipEliteLiveSignals(options: {
  isVip: boolean;
  forceFresh?: boolean;
}): Promise<LiveRadarSignalsPayload> {
  const slotInfo = getCurrentHourSlot();
  let persisted = getLiveHourlySignalSlot<PersistedHourlySlot>(slotInfo.slotKey);
  let cached = false;

  const isValidActiveSlotItem = (item?: Omit<LiveRadarSignalOutput, 'isLocked'> | null) => {
    if (!item) return false;
    if (isExcludedLiveLeague(item.league)) return false;
    if (item.minute < 2 && !hasAnyLiveStats(item.liveStats)) return false;
    return true;
  };

  const isRestricted =
    RESTRICTED_SLOT_KEYS.has(slotInfo.slotKey) || Boolean(persisted?.restricted);
  if (isRestricted) {
    if (!persisted?.restricted || persisted?.item !== null) {
      const restrictedSlot: PersistedHourlySlot = {
        slotKey: slotInfo.slotKey,
        slotStartIso: slotInfo.slotStartIso,
        slotEndsAtIso: slotInfo.slotEndsAtIso,
        updatedAt: new Date().toISOString(),
        totalLiveScanned: 0,
        totalOptionsVerified: 0,
        item: null,
        restricted: true,
      };
      saveLiveHourlySignalSlot(restrictedSlot);
      persisted = restrictedSlot;
    }
    cached = true;
  } else if (persisted && persisted.item && isValidActiveSlotItem(persisted.item)) {
    cached = true;
  } else {
    persisted = null;
    // Only scan once per hour to freeze strictly 1 best real live match signal for this hour
    const now = Date.now();
    const recentlyFailed =
      !options.forceFresh &&
      liveScanCache &&
      liveScanCache.items.length === 0 &&
      now - liveScanCache.fetchedAtMs < CACHE_TTL_MS;
    const tooSoonRetry =
      options.forceFresh &&
      liveScanCache &&
      liveScanCache.items.length === 0 &&
      now - liveScanCache.fetchedAtMs < FORCE_REFRESH_MIN_GAP_MS;

    if (!recentlyFailed && !tooSoonRetry) {
      if (!inFlightSlotScan) {
        inFlightSlotScan = (async () => {
          const snap = await runLiveRadarScan();
          if (snap.items.length === 0) return null;
          const topItem = snap.items[0];
          const saved: PersistedHourlySlot = {
            slotKey: slotInfo.slotKey,
            slotStartIso: slotInfo.slotStartIso,
            slotEndsAtIso: slotInfo.slotEndsAtIso,
            updatedAt: new Date(snap.fetchedAtMs).toISOString(),
            totalLiveScanned: snap.totalLiveScanned,
            totalOptionsVerified: snap.totalOptionsVerified,
            item: topItem,
          };
          saveLiveHourlySignalSlot(saved);
          return saved;
        })().finally(() => {
          inFlightSlotScan = null;
        });
      }
      persisted = await inFlightSlotScan;
    }
  }



  const maskSignal = (
    item: Omit<LiveRadarSignalOutput, 'isLocked'>
  ): LiveRadarSignalOutput =>
    options.isVip
      ? { ...item, isLocked: false }
      : {
          ...item,
          isLocked: true,
          bestPick: {
            ...item.bestPick,
            selection: null,
            odds: null,
            impliedProbability: null,
            radarReason: null,
          },
        };

  await settleHourlySignalSlots(slotInfo.slotKey, Boolean(options.forceFresh));

  const nowMs = Date.now();
  const history: LiveRadarSignalHistoryOutput[] = listLiveHourlySignalSlots<PersistedHourlySlot>()
    .filter(
      (slot): slot is PersistedHourlySlot & { item: Omit<LiveRadarSignalOutput, 'isLocked'> } =>
        Boolean(
          slot &&
            slot.item &&
            !slot.restricted &&
            !RESTRICTED_SLOT_KEYS.has(slot.slotKey) &&
            slot.slotKey !== slotInfo.slotKey
        )
    )
    .map((slot) => {
      const endMs = Date.parse(slot.slotEndsAtIso);
      const isFinished = Number.isFinite(endMs) ? endMs <= nowMs : true;
      const outcome: LiveRadarSignalOutcome = slot.outcome ?? 'pending';
      return {
        ...maskSignal(slot.item),
        slotKey: slot.slotKey,
        slotStartIso: slot.slotStartIso,
        slotEndsAtIso: slot.slotEndsAtIso,
        savedAt: slot.updatedAt,
        slotStatus: isFinished ? 'finished' : 'active',
        outcome,
        finalScore: slot.finalScore ?? null,
        statResultLabel: slot.statResultLabel ?? null,
        settledAt: slot.settledAt ?? null,
      };
    });

  let won = 0;
  let lost = 0;
  let cancelled = 0;
  let pending = 0;
  for (const h of history) {
    if (h.outcome === 'won') won += 1;
    else if (h.outcome === 'lost') lost += 1;
    else if (h.outcome === 'cancelled') cancelled += 1;
    else pending += 1;
  }
  const settledTotal = won + lost;
  const historySummary: LiveRadarHistorySummary = {
    total: history.length,
    won,
    lost,
    cancelled,
    pending,
    winRate: settledTotal > 0 ? Math.round((won / settledTotal) * 100) : null,
  };

  const chosen = !isRestricted && persisted?.item ? [persisted.item] : [];
  return {
    updatedAt: persisted?.updatedAt ?? new Date().toISOString(),
    slotKey: slotInfo.slotKey,
    slotStartIso: slotInfo.slotStartIso,
    slotEndsAtIso: slotInfo.slotEndsAtIso,
    nextSlotInSec: getCurrentHourSlot().nextSlotInSec,
    isFrozen: !isRestricted && Boolean(persisted?.item),
    isRestricted,
    restrictedUntilIso: isRestricted ? slotInfo.slotEndsAtIso : null,
    totalLiveScanned: isRestricted
      ? 0
      : persisted?.totalLiveScanned ?? liveScanCache?.totalLiveScanned ?? 0,
    totalOptionsVerified: isRestricted
      ? 0
      : persisted?.totalOptionsVerified ?? liveScanCache?.totalOptionsVerified ?? 0,
    cached,
    signals: chosen.map(maskSignal),
    history,
    historySummary,
  };
}
