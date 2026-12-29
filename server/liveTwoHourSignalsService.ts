import {
  getLatestLiveTwoHourSignalSlot,
  listLiveTwoHourSignalSlots,
  saveLiveTwoHourSignalSlot,
  type LiveTwoHourSignalPick,
  type LiveTwoHourSignalSlotRecord,
} from './radarStore.ts';

export const LIVE_TWO_HOUR_VERSION = 1;
export const LIVE_TWO_HOUR_DURATION_MS = 2 * 60 * 60 * 1000;
export const LIVE_TWO_HOUR_EMPTY_RETRY_MS = 5 * 60 * 1000;
export const LIVE_TWO_HOUR_MAX_PICKS = 2;
export const LIVE_TWO_HOUR_MIN_ODDS = 1.45;
export const LIVE_TWO_HOUR_MAX_ODDS = 3.2;

const ONEXBET_MIRRORS = [
  'https://1xbit.com',
  'https://melbet.org',
  'https://1xbet.ci',
] as const;

const LOGO_BASE_URL = 'https://v2l.traincdn.com/sfiles/logo_teams/';
const UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36';

const EXCLUDED_LEAGUE_RE =
  /fifa|esport|cyber|srl|simulated|penalty|[2-8]\s*[x×х]\s*[2-8]|rush|short\s*football|student\s*league|subsoccer|acl\s*indoor|indoor|futsal|beach\s*soccer|budnesliga|\blfl\b|virtual|table\s*football|soap|marble|derby\s*league|electronic|e-?league|fc\s*2[4-6]|\bpes\b|amateur|alternatif|alternative|statistique|duels?\s*de\s*joueurs|matchs?\s*du\s*jour|specials?|sp[eé]ciaux|paris\s*sp[eé]ciaux|\bu-?(?:1[4-9]|2[0-3])\b|youth|junior|r[eé]serve|reserve|\b(?:ii|b)\b|f[eé]minin|women|ladies|\.\s*w\b|\(w\)|amical|amicaux|friendly|friendlies|club\s*friendlies|test\s*match/i;

const PLUS_LEAGUE_RE =
  /\+\s*$|\b(?:mls|epl|laliga|la\s*liga|serie\s*a|bundesliga|ligue\s*1|uefa|super\s*league|premier\s*league|championship|europa|world\s*cup)\s*\+/i;

const DUMMY_TEAM_RE =
  /^(?:[àa]\s*domicile|domicile|home|team\s*1|[àa]\s*l['’]?ext[eé]rieur|ext[eé]rieur|away|team\s*2)\b|paris\s*sp[eé]ciaux|special\s*bets?|sp[eé]ciaux|matchs?\s*du\s*jour|duels?\s*de\s*joueurs|\(buts\)|\(corners\)|\(cartons\)|\b(?:u-?1[4-9]|u-?2[0-3]|women|f[eé]minin|reserve|r[eé]serve|youth|junior)\b/i;

const BAD_PERIOD_RE =
  /termin[eé]|finished|full\s*time|\bft\b|^\s*(?:mi-?temps|half\s*time|ht)\s*$|pause|break|suspendu|suspended|interrompu|interrupted|report[eé]|postponed|annul[eé]|cancelled|abandoned|p[eé]nalt|prolongation|extra\s*time|\bet\b|avant[- ]match|not\s*started/i;

const TOP_LEAGUE_RE =
  /premier league|la liga|laliga|serie a|bundesliga|ligue 1|champions league|europa league|conference league|eredivisie|primeira liga|jupiler|süper lig|super lig|brasileir|liga profesional|superligaen|eliteserien|premiership|championship|serie b|ligue 2|segunda|2\. bundesliga|ekstraklasa|super league|liga mx|mls\b/i;

interface RawStatEntry {
  ID?: number;
  N?: string;
  S1?: string;
  S2?: string;
}

interface RawEvent {
  G?: number;
  T?: number;
  C?: number;
  P?: number;
  B?: boolean;
}

interface RawGroup {
  G?: number;
  E?: RawEvent[][];
}

interface RawLiveGame {
  I?: number;
  SI?: number;
  L?: string;
  O1?: string;
  O2?: string;
  O1IMG?: string[];
  O2IMG?: string[];
  E?: RawEvent[];
  GE?: RawGroup[];
  SC?: {
    FS?: { S1?: number; S2?: number };
    TS?: number;
    CP?: number;
    CPS?: string;
    ST?: Array<{ Key?: number; Value?: RawStatEntry[] }>;
  };
}

interface LiveStatsSummary {
  shotsOnTargetTotal: number | null;
  dangerousAttacksTotal: number | null;
}

interface RankedCandidate {
  pick: LiveTwoHourSignalPick;
  rankScore: number;
}

export type LiveFeedFetcher = (
  kind: 'live' | 'upcoming',
  sports: number,
  count: number,
  lng: string,
  tfMinutes: number,
  forceFresh: boolean
) => Promise<{ fetchedAt: string; cached: boolean; data: unknown }>;

export interface LiveTwoHourPublicPick
  extends Omit<
    LiveTwoHourSignalPick,
    'selection' | 'odds' | 'impliedProbability' | 'confidence' | 'analysisSummary'
  > {
  selection: string | null;
  odds: number | null;
  impliedProbability: number | null;
  confidence: number | null;
  analysisSummary: string | null;
  locked: boolean;
}

export interface LiveTwoHourApiResponse {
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

export type LiveTwoHourOutcome = 'pending' | 'won' | 'lost' | 'cancelled';

export interface LiveTwoHourHistoryEntry extends LiveTwoHourPublicPick {
  slotKey: string;
  slotLockedAt: string;
  slotExpiresAt: string;
  slotActive: boolean;
  outcome: LiveTwoHourOutcome;
  finalScore: string | null;
  settledAt: string | null;
}

export interface LiveTwoHourHistorySummary {
  total: number;
  won: number;
  lost: number;
  cancelled: number;
  pending: number;
  winRate: number | null;
}

export interface LiveTwoHourHistoryApiResponse {
  updatedAt: string;
  minOdds: number;
  isVip: boolean;
  isAdmin: boolean;
  summary: LiveTwoHourHistorySummary;
  entries: LiveTwoHourHistoryEntry[];
}

const REALTIME_SYNC_COOLDOWN_MS = 25_000;
let lastRealtimeSyncMs = 0;
let lastRealtimeSyncIso: string | null = null;
let inFlightRealtimeSync: Promise<void> | null = null;
let inFlightScan: Promise<LiveTwoHourSignalSlotRecord> | null = null;

function buildTeamLogoUrl(imgArr?: string[]): string | null {
  const first = Array.isArray(imgArr) ? imgArr[0] : '';
  if (!first || typeof first !== 'string') return null;
  if (/^https?:\/\//i.test(first)) return first;
  return `${LOGO_BASE_URL}${first}`;
}

function clamp(n: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, n));
}

function formatLine(n: number): string {
  return Number.isInteger(n) ? `${n}.0` : String(Number(n.toFixed(1)));
}

function parseStatNumber(raw?: string): number | null {
  if (typeof raw !== 'string') return null;
  const match = raw.trim().replace(',', '.').match(/-?\d+(?:\.\d+)?/);
  if (!match) return null;
  const value = Number.parseFloat(match[0]);
  return Number.isFinite(value) && value >= 0 ? value : null;
}

function extractLiveStatsSummary(sc?: RawLiveGame['SC']): LiveStatsSummary {
  let shotsOnTargetTotal: number | null = null;
  let dangerousAttacksTotal: number | null = null;
  const blocks = Array.isArray(sc?.ST) ? sc.ST : [];
  for (const blk of blocks) {
    const entries = Array.isArray(blk?.Value) ? blk.Value : [];
    for (const s of entries) {
      const name = String(s?.N || '').toLowerCase();
      const h = parseStatNumber(s?.S1);
      const a = parseStatNumber(s?.S2);
      if (h === null || a === null) continue;
      if (/tirs?\s*cadr|shots?\s*on\s*target|on\s*target/i.test(name) || s.ID === 59) {
        shotsOnTargetTotal = h + a;
      } else if (/attaques?\s*dang|dangerous\s*attacks?/i.test(name) || s.ID === 58) {
        dangerousAttacksTotal = h + a;
      }
    }
  }
  return { shotsOnTargetTotal, dangerousAttacksTotal };
}

function isExcludedMatch(game: RawLiveGame): boolean {
  if (typeof game.SI === 'number' && game.SI !== 1) return true;
  const league = String(game.L || '').trim();
  const home = String(game.O1 || '').trim();
  const away = String(game.O2 || '').trim();
  if (!league || !home || !away || home.length < 2 || away.length < 2) return true;
  if (PLUS_LEAGUE_RE.test(league) || EXCLUDED_LEAGUE_RE.test(league)) return true;
  if (DUMMY_TEAM_RE.test(home) || DUMMY_TEAM_RE.test(away)) return true;
  return false;
}

function extractLiveClockAndScore(
  game: RawLiveGame
): { homeScore: number; awayScore: number; minute: number; periodText: string } | null {
  const sc = game.SC;
  if (!sc) return null;
  const rawS1 = sc.FS?.S1 ?? 0;
  const rawS2 = sc.FS?.S2 ?? 0;
  if (!Number.isFinite(rawS1) || !Number.isFinite(rawS2)) return null;
  const homeScore = Math.max(0, Math.round(rawS1));
  const awayScore = Math.max(0, Math.round(rawS2));
  if (homeScore > 12 || awayScore > 12) return null;

  const periodText = String(sc.CPS || '').trim();
  if (periodText && BAD_PERIOD_RE.test(periodText)) return null;
  if (typeof sc.CP === 'number' && sc.CP > 2) return null;

  const ts = typeof sc.TS === 'number' ? sc.TS : 0;
  if (!Number.isFinite(ts) || ts <= 0) return null;
  const minute = Math.floor(ts / 60);
  if (minute < 12 || minute > 78) return null;

  return {
    homeScore,
    awayScore,
    minute,
    periodText: periodText || `${minute}’`,
  };
}

function flattenTotalGoalsEvents(game: RawLiveGame): RawEvent[] {
  const collected: RawEvent[] = [];

  if (Array.isArray(game.GE)) {
    for (const grp of game.GE) {
      if (grp?.G !== 17 || !Array.isArray(grp.E)) continue;
      for (const col of grp.E) {
        if (!Array.isArray(col)) continue;
        for (const ev of col) {
          if (ev && !ev.B && (ev.T === 9 || ev.T === 10)) {
            collected.push(ev);
          }
        }
      }
    }
  }

  if (Array.isArray(game.E)) {
    for (const ev of game.E) {
      if (ev && !ev.B && ev.G === 17 && (ev.T === 9 || ev.T === 10)) {
        collected.push(ev);
      }
    }
  }

  return collected;
}

function isHalfOrWholeLine(line: number): boolean {
  const scaled = Math.round(line * 100);
  // Allow only clean .0 or .5 lines (exclude Asian .25/.75 quarter lines)
  return scaled % 50 === 0 && line >= 0.5 && line <= 8.5;
}

function devigPair(odds: number, opposite?: number): number {
  if (opposite && Number.isFinite(opposite) && opposite > 1.01) {
    const invA = 1 / odds;
    const invB = 1 / opposite;
    const sum = invA + invB;
    if (sum >= 0.96 && sum <= 1.25) {
      return clamp(invA / sum, 0.08, 0.92);
    }
  }
  return clamp(1 / odds, 0.08, 0.92);
}

async function fetchJsonWithMirrors<T>(path: string, timeoutMs = 3600): Promise<T | null> {
  for (const host of ONEXBET_MIRRORS) {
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

async function fetchGameZip(matchId: number): Promise<RawLiveGame | null> {
  const json = await fetchJsonWithMirrors<{ Value?: RawLiveGame }>(
    `/service-api/LiveFeed/GetGameZip?id=${encodeURIComponent(String(matchId))}&lng=fr&isSubGames=false&countevents=250&GroupEvents=true&grMode=4&marketType=1`,
    3400
  );
  if (!json?.Value || typeof json.Value !== 'object') return null;
  return json.Value;
}

async function runWithConcurrency<T, R>(
  items: T[],
  limit: number,
  worker: (item: T) => Promise<R>
): Promise<R[]> {
  const results: R[] = new Array(items.length);
  let idx = 0;
  const runners = Array.from({ length: Math.min(limit, items.length) }, async () => {
    while (idx < items.length) {
      const current = idx++;
      results[current] = await worker(items[current]);
    }
  });
  await Promise.all(runners);
  return results;
}

function evaluateGameCandidate(game: RawLiveGame, capturedAt: string): RankedCandidate | null {
  const matchId = typeof game.I === 'number' ? game.I : 0;
  if (!matchId || isExcludedMatch(game)) return null;

  const live = extractLiveClockAndScore(game);
  if (!live) return null;

  const events = flattenTotalGoalsEvents(game);
  if (events.length === 0) return null;

  const byLine = new Map<number, { over?: number; under?: number }>();
  for (const ev of events) {
    const line = Number((ev.P ?? NaN).toFixed(2));
    const odd = typeof ev.C === 'number' ? ev.C : NaN;
    if (!Number.isFinite(line) || !isHalfOrWholeLine(line)) continue;
    if (!Number.isFinite(odd) || odd <= 1.02 || odd > 12) continue;
    const entry = byLine.get(line) ?? {};
    if (ev.T === 9) entry.over = odd;
    if (ev.T === 10) entry.under = odd;
    byLine.set(line, entry);
  }

  const currentTotal = live.homeScore + live.awayScore;
  const remainingMinutes = Math.max(10, 92 - live.minute);
  const stats = extractLiveStatsSummary(game.SC);
  const league = String(game.L || '').trim();
  const isTopLeague = TOP_LEAGUE_RE.test(league);

  // Estimate full-time goal expectation blended with live tempo and stats
  const liveGoalPace = currentTotal / Math.max(18, live.minute);
  const baseExpectedFull = 2.65;
  let shotsAdj = 0;
  if (stats.shotsOnTargetTotal !== null) {
    const sotPerMin = stats.shotsOnTargetTotal / Math.max(18, live.minute);
    const projectedSot = sotPerMin * 90;
    shotsAdj = clamp((projectedSot - 8.5) * 0.08, -0.55, 0.75);
  }
  let daAdj = 0;
  if (stats.dangerousAttacksTotal !== null) {
    const daPerMin = stats.dangerousAttacksTotal / Math.max(18, live.minute);
    const projectedDa = daPerMin * 90;
    daAdj = clamp((projectedDa - 95) * 0.004, -0.35, 0.45);
  }

  const blendedRate =
    liveGoalPace * 0.48 + (baseExpectedFull / 92) * 0.52;
  const projectedTotal = clamp(
    currentTotal + blendedRate * remainingMinutes + shotsAdj + daAdj,
    currentTotal,
    8.5
  );

  let best: RankedCandidate | null = null;

  for (const [line, pair] of byLine.entries()) {
    const options: Array<{ direction: 'over' | 'under'; odd: number; opp?: number }> = [];
    if (typeof pair.over === 'number') {
      options.push({ direction: 'over', odd: pair.over, opp: pair.under });
    }
    if (typeof pair.under === 'number') {
      options.push({ direction: 'under', odd: pair.under, opp: pair.over });
    }

    for (const opt of options) {
      // STRICT user requirement: minimum odd 1.45, capped at 3.20 for low-risk live signals
      if (opt.odd < LIVE_TWO_HOUR_MIN_ODDS || opt.odd > LIVE_TWO_HOUR_MAX_ODDS) continue;

      // Require opposite line sanity if present to avoid broken/suspended feeds
      if (typeof opt.opp === 'number') {
        const margin = 1 / opt.odd + 1 / opt.opp;
        if (margin < 0.96 || margin > 1.24) continue;
      }

      // Anti-false-alert hard gates on score vs line
      const remainingToLine = line - currentTotal;
      if (opt.direction === 'under') {
        // Never pick Under that is already lost or tied on a whole-number line
        if (remainingToLine <= 0.49) continue;
        // Avoid risky Under early in a wide-open game with heavy shots on target
        if (
          live.minute < 50 &&
          stats.shotsOnTargetTotal !== null &&
          stats.shotsOnTargetTotal >= 8 &&
          remainingToLine < 1.5
        ) {
          continue;
        }
      } else {
        // Never chase unrealistic Over needing 3+ goals late
        if (remainingToLine > 2.5) continue;
        if (live.minute > 65 && remainingToLine > 1.5) continue;
      }

      const impliedProb = devigPair(opt.odd, opt.opp);
      const edge = opt.direction === 'over' ? projectedTotal - line : line - projectedTotal;

      // Reject clearly misaligned live projections (anti-false-alert)
      if (edge < -0.55) continue;

      let rankScore = 0;

      // 1) Low-risk odds preference (1.45 - 1.95 is safest for Total Goals live)
      if (opt.odd <= 1.95) rankScore += 40;
      else if (opt.odd <= 2.25) rankScore += 32;
      else if (opt.odd <= 2.65) rankScore += 20;
      else rankScore += 6;

      // 2) Clock sweet spot (25' - 70')
      if (live.minute >= 25 && live.minute <= 70) rankScore += 22;
      else if (live.minute >= 18 && live.minute <= 74) rankScore += 14;
      else rankScore += 4;

      // 3) Live projection alignment
      rankScore += clamp(Math.round(edge * 22), -14, 28);

      // 4) Live stats availability & confirmation bonus
      if (stats.shotsOnTargetTotal !== null) rankScore += 10;
      if (stats.dangerousAttacksTotal !== null) rankScore += 6;

      // 5) Half-point lines avoid push confusion
      if (!Number.isInteger(line)) rankScore += 8;

      // 6) Top/known league quality bonus
      if (isTopLeague) rankScore += 12;

      // 7) Prefer matches with active opposite odds verification
      if (typeof opt.opp === 'number') rankScore += 6;

      // Minimum quality gate — never emit weak/noisy signals
      if (rankScore < 42) continue;

      const rawConfidence = Math.round(
        clamp(impliedProb * 100 * 0.55 + clamp(50 + edge * 14, 34, 78) * 0.45, 38, 76)
      );

      const riskLevel: LiveTwoHourSignalPick['riskLevel'] =
        opt.odd <= 1.95 && edge >= 0.1 && live.minute >= 22 && live.minute <= 74
          ? 'très faible'
          : opt.odd <= 2.35 && edge >= -0.15
          ? 'faible'
          : 'modéré';

      const lineStr = formatLine(line);
      const selection =
        opt.direction === 'over'
          ? `Plus de ${lineStr} buts`
          : `Moins de ${lineStr} buts`;

      const statParts: string[] = [`Score live ${live.homeScore}-${live.awayScore} à la ${live.minute}’`];
      if (stats.shotsOnTargetTotal !== null) {
        statParts.push(`${stats.shotsOnTargetTotal} tirs cadrés`);
      }
      if (stats.dangerousAttacksTotal !== null) {
        statParts.push(`${stats.dangerousAttacksTotal} attaques dangereuses`);
      }
      const analysisSummary = `${statParts.join(' · ')} · Projection Radar : ~${projectedTotal.toFixed(1)} buts (risque ${riskLevel}).`;

      const pick: LiveTwoHourSignalPick = {
        matchId,
        league,
        homeTeam: String(game.O1 || '').trim(),
        awayTeam: String(game.O2 || '').trim(),
        homeLogo: buildTeamLogoUrl(game.O1IMG),
        awayLogo: buildTeamLogoUrl(game.O2IMG),
        homeScore: live.homeScore,
        awayScore: live.awayScore,
        minute: live.minute,
        periodText: live.periodText,
        marketLabel: 'Total buts (Plus/Moins)',
        direction: opt.direction,
        line,
        selection,
        odds: Number(opt.odd.toFixed(2)),
        impliedProbability: Number(impliedProb.toFixed(4)),
        confidence: rawConfidence,
        riskLevel,
        analysisSummary,
        shotsOnTargetTotal: stats.shotsOnTargetTotal,
        dangerousAttacksTotal: stats.dangerousAttacksTotal,
        capturedAt,
      };

      if (!best || rankScore > best.rankScore) {
        best = { pick, rankScore };
      }
    }
  }

  return best;
}

function buildSlotKey(nowMs: number): string {
  const bucketMs = Math.floor(nowMs / LIVE_TWO_HOUR_DURATION_MS) * LIVE_TWO_HOUR_DURATION_MS;
  return `2h-${new Date(bucketMs).toISOString().slice(0, 16)}`;
}

async function scanLiveTwoHourSignals(
  fetchLiveFeed: LiveFeedFetcher
): Promise<LiveTwoHourSignalSlotRecord> {
  const nowMs = Date.now();
  const capturedAt = new Date(nowMs).toISOString();
  const slotKey = buildSlotKey(nowMs);

  let rawGames: RawLiveGame[] = [];
  try {
    const feedRes = await fetchLiveFeed('live', 1, 160, 'fr', 0, false);
    const payload = feedRes?.data as { Value?: RawLiveGame[] } | null;
    if (Array.isArray(payload?.Value)) {
      rawGames = payload.Value;
    }
  } catch {
    rawGames = [];
  }

  // Fallback direct mirror fetch if server cache had nothing
  if (rawGames.length === 0) {
    const direct = await fetchJsonWithMirrors<{ Value?: RawLiveGame[] }>(
      '/service-api/LiveFeed/Get1x2_VZip?sports=1&count=120&lng=fr&mode=4',
      4500
    );
    if (Array.isArray(direct?.Value)) {
      rawGames = direct.Value;
    }
  }

  const eligibleGames: RawLiveGame[] = [];
  for (const game of rawGames) {
    if (!game || typeof game.I !== 'number') continue;
    if (isExcludedMatch(game)) continue;
    if (!extractLiveClockAndScore(game)) continue;
    eligibleGames.push(game);
  }

  // Prioritize known/top leagues and games that already carry live stats
  const prioritized = [...eligibleGames].sort((a, b) => {
    const topA = TOP_LEAGUE_RE.test(String(a.L || '')) ? 1 : 0;
    const topB = TOP_LEAGUE_RE.test(String(b.L || '')) ? 1 : 0;
    if (topA !== topB) return topB - topA;
    const sA = extractLiveStatsSummary(a.SC);
    const sB = extractLiveStatsSummary(b.SC);
    const hasA = sA.shotsOnTargetTotal !== null ? 1 : 0;
    const hasB = sB.shotsOnTargetTotal !== null ? 1 : 0;
    return hasB - hasA;
  });

  // First evaluate games that already expose G=17 Total Goals inline
  const rankedById = new Map<number, RankedCandidate>();
  const needingZip: RawLiveGame[] = [];

  for (const game of prioritized) {
    if (flattenTotalGoalsEvents(game).length > 0) {
      const candidate = evaluateGameCandidate(game, capturedAt);
      if (candidate && game.I) {
        rankedById.set(game.I, candidate);
      }
    } else if (needingZip.length < 18) {
      needingZip.push(game);
    }
  }

  // Fetch GetGameZip for up to 18 live matches missing inline Total Goals (bounded concurrency)
  if (needingZip.length > 0 && rankedById.size < 6) {
    const zipResults = await runWithConcurrency(needingZip, 4, async (game) => {
      if (!game.I) return null;
      const full = await fetchGameZip(game.I);
      if (!full) return null;
      // Preserve metadata from live feed if GetGameZip omitted any field
      const merged: RawLiveGame = {
        ...game,
        ...full,
        L: full.L || game.L,
        O1: full.O1 || game.O1,
        O2: full.O2 || game.O2,
        O1IMG: full.O1IMG?.length ? full.O1IMG : game.O1IMG,
        O2IMG: full.O2IMG?.length ? full.O2IMG : game.O2IMG,
        SC: full.SC || game.SC,
      };
      return evaluateGameCandidate(merged, capturedAt);
    });

    for (const candidate of zipResults) {
      if (candidate) {
        rankedById.set(candidate.pick.matchId, candidate);
      }
    }
  }

  const allCandidates = Array.from(rankedById.values()).sort((a, b) => b.rankScore - a.rankScore);

  // Pick strictly max 2 genuine matches, favoring distinct leagues and lowest risk
  const selected: LiveTwoHourSignalPick[] = [];
  const usedLeagues = new Set<string>();
  const usedMatchIds = new Set<number>();

  for (const c of allCandidates) {
    if (selected.length >= LIVE_TWO_HOUR_MAX_PICKS) break;
    if (usedMatchIds.has(c.pick.matchId)) continue;
    const leagueKey = c.pick.league.toLowerCase();
    if (selected.length > 0 && usedLeagues.has(leagueKey)) continue;
    selected.push(c.pick);
    usedLeagues.add(leagueKey);
    usedMatchIds.add(c.pick.matchId);
  }

  // Fallback pass if only same-league genuine candidates passed strict filters
  if (selected.length < LIVE_TWO_HOUR_MAX_PICKS) {
    for (const c of allCandidates) {
      if (selected.length >= LIVE_TWO_HOUR_MAX_PICKS) break;
      if (usedMatchIds.has(c.pick.matchId)) continue;
      selected.push(c.pick);
      usedMatchIds.add(c.pick.matchId);
    }
  }

  if (selected.length > 0) {
    const slot: LiveTwoHourSignalSlotRecord = {
      version: LIVE_TWO_HOUR_VERSION,
      slotKey,
      status: 'locked',
      lockedForTwoHours: true,
      lockedAt: capturedAt,
      expiresAt: new Date(nowMs + LIVE_TWO_HOUR_DURATION_MS).toISOString(),
      retryAfter: null,
      scannedLiveCount: rawGames.length,
      qualifiedCount: allCandidates.length,
      maxPicks: LIVE_TWO_HOUR_MAX_PICKS,
      minOdds: LIVE_TWO_HOUR_MIN_ODDS,
      picks: selected,
    };
    return saveLiveTwoHourSignalSlot(slot);
  }

  // Zero qualifying live matches: DO NOT emit fake/low-odd picks and DO NOT lock empty for 2h.
  const emptyRecord: LiveTwoHourSignalSlotRecord = {
    version: LIVE_TWO_HOUR_VERSION,
    slotKey,
    status: 'no_live_qualified',
    lockedForTwoHours: false,
    lockedAt: capturedAt,
    expiresAt: new Date(nowMs + LIVE_TWO_HOUR_EMPTY_RETRY_MS).toISOString(),
    retryAfter: new Date(nowMs + LIVE_TWO_HOUR_EMPTY_RETRY_MS).toISOString(),
    scannedLiveCount: rawGames.length,
    qualifiedCount: 0,
    maxPicks: LIVE_TWO_HOUR_MAX_PICKS,
    minOdds: LIVE_TWO_HOUR_MIN_ODDS,
    picks: [],
  };
  return saveLiveTwoHourSignalSlot(emptyRecord);
}

export async function ensureLiveTwoHourSignalSlot(
  fetchLiveFeed: LiveFeedFetcher
): Promise<{ slot: LiveTwoHourSignalSlotRecord; cached: boolean }> {
  const existing = getLatestLiveTwoHourSignalSlot();
  const nowMs = Date.now();

  if (existing) {
    const expiresMs = Date.parse(existing.expiresAt);
    // Strict 2-hour lock when 1 or 2 real picks are stored: NEVER mutate matches/odds/analysis
    if (
      existing.status === 'locked' &&
      existing.minOdds === LIVE_TWO_HOUR_MIN_ODDS &&
      Array.isArray(existing.picks) &&
      existing.picks.length > 0 &&
      Number.isFinite(expiresMs) &&
      nowMs < expiresMs
    ) {
      await syncLiveTwoHourRealTimeState(fetchLiveFeed);
      const refreshed = getLatestLiveTwoHourSignalSlot() ?? existing;
      return { slot: refreshed, cached: true };
    }

    // Short retry cooldown when no live matches qualified (avoid hammering mirrors)
    if (
      existing.status === 'no_live_qualified' &&
      existing.retryAfter &&
      nowMs < Date.parse(existing.retryAfter)
    ) {
      return { slot: existing, cached: true };
    }
  }

  if (inFlightScan) {
    const slot = await inFlightScan;
    return { slot, cached: false };
  }

  inFlightScan = scanLiveTwoHourSignals(fetchLiveFeed).finally(() => {
    inFlightScan = null;
  });

  const slot = await inFlightScan;
  await syncLiveTwoHourRealTimeState(fetchLiveFeed);
  return { slot: getLatestLiveTwoHourSignalSlot() ?? slot, cached: false };
}

function foldText(input: string): string {
  return (input || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

function evaluateTotalGoalsOutcome(
  direction: 'over' | 'under',
  line: number,
  homeGoals: number,
  awayGoals: number
): LiveTwoHourOutcome {
  const total = homeGoals + awayGoals;
  if (total === line) return 'cancelled';
  if (direction === 'over') {
    return total > line ? 'won' : 'lost';
  }
  return total < line ? 'won' : 'lost';
}

interface RawFinishedItem {
  id?: number;
  opp1?: string;
  opp2?: string;
  score?: string;
  fullScore?: string;
  scores?: {
    full?: { score1?: number; score2?: number };
  };
}

function parseFinishedScore(item: RawFinishedItem): { s1: number; s2: number; label: string } | null {
  const f = item.scores?.full;
  if (f && typeof f.score1 === 'number' && typeof f.score2 === 'number' && Number.isFinite(f.score1) && Number.isFinite(f.score2)) {
    return { s1: f.score1, s2: f.score2, label: `${f.score1}-${f.score2}` };
  }
  const raw = String(item.fullScore || item.score || '').trim();
  const m = raw.match(/(\d+)\s*[:\-]\s*(\d+)/);
  if (!m) return null;
  const s1 = Number.parseInt(m[1], 10);
  const s2 = Number.parseInt(m[2], 10);
  if (!Number.isFinite(s1) || !Number.isFinite(s2)) return null;
  return { s1, s2, label: `${s1}-${s2}` };
}

async function fetchFinishedMatchesForDay(
  dayUtcMidnightSec: number,
  leagueHints: string[]
): Promise<RawFinishedItem[]> {
  const dateFrom = dayUtcMidnightSec;
  const dateTo = dateFrom + 86400;
  const champsJson = await fetchJsonWithMirrors<{ items?: Array<{ id: number; name?: string }> }>(
    `/service-api/result/web/api/v2/champs?dateFrom=${dateFrom}&dateTo=${dateTo}&lng=fr&sportIds=1`,
    4200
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
    .slice(0, 12);

  if (matchedIds.length === 0) return [];

  const batches = await Promise.all(
    matchedIds.map(async (cId) => {
      const json = await fetchJsonWithMirrors<{ items?: RawFinishedItem[] }>(
        `/service-api/result/mobile/api/v2/games?dateFrom=${dateFrom}&dateTo=${dateTo}&lng=fr&champIds=${cId}`,
        4200
      );
      return Array.isArray(json?.items) ? json.items : [];
    })
  );

  return batches.flat();
}

export async function syncLiveTwoHourRealTimeState(
  fetchLiveFeed: LiveFeedFetcher,
  force = false
): Promise<void> {
  const nowMs = Date.now();
  if (!force && nowMs - lastRealtimeSyncMs < REALTIME_SYNC_COOLDOWN_MS) {
    return;
  }
  if (inFlightRealtimeSync) {
    return inFlightRealtimeSync;
  }

  inFlightRealtimeSync = (async () => {
    try {
      const allSlots = listLiveTwoHourSignalSlots().filter(
        (s) => s.status === 'locked' && Array.isArray(s.picks) && s.picks.length > 0
      );
      if (allSlots.length === 0) {
        lastRealtimeSyncMs = Date.now();
        lastRealtimeSyncIso = new Date().toISOString();
        return;
      }

      const unsettledPicksExist = allSlots.some((s) =>
        s.picks.some((p) => !p.outcome || p.outcome === 'pending')
      );
      if (!unsettledPicksExist) {
        lastRealtimeSyncMs = Date.now();
        lastRealtimeSyncIso = new Date().toISOString();
        return;
      }

      const nowIso = new Date().toISOString();
      // 1) Fetch current live feed to update score/minute in real time (without changing locked odds/selection!)
      let liveGames: RawLiveGame[] = [];
      try {
        const feedRes = await fetchLiveFeed('live', 1, 160, 'fr', 0, false);
        const payload = feedRes?.data as { Value?: RawLiveGame[] } | null;
        if (Array.isArray(payload?.Value)) {
          liveGames = payload.Value;
        }
      } catch {
        liveGames = [];
      }

      const liveById = new Map<number, RawLiveGame>();
      const liveByTeams = new Map<string, RawLiveGame>();
      for (const g of liveGames) {
        if (typeof g.I === 'number') liveById.set(g.I, g);
        const k = `${foldText(g.O1 || '')}|${foldText(g.O2 || '')}`;
        if (k !== '|') liveByTeams.set(k, g);
      }

      const needResultLookup: Array<{ slot: LiveTwoHourSignalSlotRecord; pick: LiveTwoHourSignalPick }> = [];

      for (const slot of allSlots) {
        let dirty = false;
        const updatedPicks = slot.picks.map((pick) => {
          if (pick.outcome && pick.outcome !== 'pending') {
            return pick;
          }

          const teamKey = `${foldText(pick.homeTeam)}|${foldText(pick.awayTeam)}`;
          const liveHit = liveById.get(pick.matchId) ?? liveByTeams.get(teamKey);

          if (liveHit?.SC) {
            const s1 = typeof liveHit.SC.FS?.S1 === 'number' && Number.isFinite(liveHit.SC.FS.S1)
              ? Math.max(0, Math.round(liveHit.SC.FS.S1))
              : pick.liveHomeScore ?? pick.homeScore;
            const s2 = typeof liveHit.SC.FS?.S2 === 'number' && Number.isFinite(liveHit.SC.FS.S2)
              ? Math.max(0, Math.round(liveHit.SC.FS.S2))
              : pick.liveAwayScore ?? pick.awayScore;
            const ts = typeof liveHit.SC.TS === 'number' && Number.isFinite(liveHit.SC.TS) ? liveHit.SC.TS : 0;
            const minute = ts > 0 ? Math.floor(ts / 60) : pick.liveMinute ?? pick.minute;
            const periodText = String(liveHit.SC.CPS || '').trim() || `${minute}’`;
            const isFinishedLive = /termin[eé]|finished|full\s*time|\bft\b/i.test(periodText);

            dirty = true;
            if (isFinishedLive) {
              const outcome = evaluateTotalGoalsOutcome(pick.direction, pick.line, s1, s2);
              return {
                ...pick,
                liveHomeScore: s1,
                liveAwayScore: s2,
                liveMinute: minute,
                livePeriodText: 'Terminé',
                matchStatus: 'finished' as const,
                liveUpdatedAt: nowIso,
                finalScore: `${s1}-${s2}`,
                outcome,
                settledAt: nowIso,
              };
            }

            return {
              ...pick,
              liveHomeScore: s1,
              liveAwayScore: s2,
              liveMinute: minute,
              livePeriodText: periodText,
              matchStatus: 'live' as const,
              liveUpdatedAt: nowIso,
              outcome: 'pending' as const,
            };
          }

          // Not currently in live feed — queue for real 1xBet finished-game lookup
          needResultLookup.push({ slot, pick });
          return pick;
        });

        if (dirty) {
          saveLiveTwoHourSignalSlot({ ...slot, picks: updatedPicks });
        }
      }

      // 2) Settle picks missing from the live feed using real 1xBet finished-game results
      if (needResultLookup.length > 0) {
        const leagueHints = Array.from(new Set(needResultLookup.map((x) => x.pick.league)));
        const dayBuckets = new Set<number>();
        for (const item of needResultLookup) {
          const tMs = Date.parse(item.pick.capturedAt) || Date.now();
          const d = new Date(tMs);
          const utcMidnightSec = Math.floor(
            Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()) / 1000
          );
          dayBuckets.add(utcMidnightSec);
        }

        const finishedById = new Map<number, RawFinishedItem>();
        const finishedByTeams = new Map<string, RawFinishedItem>();
        for (const daySec of Array.from(dayBuckets).slice(0, 4)) {
          const games = await fetchFinishedMatchesForDay(daySec, leagueHints);
          for (const g of games) {
            if (typeof g.id === 'number') finishedById.set(g.id, g);
            const k = `${foldText(g.opp1 || '')}|${foldText(g.opp2 || '')}`;
            if (k !== '|') finishedByTeams.set(k, g);
          }
        }

        const slotUpdates = new Map<string, LiveTwoHourSignalSlotRecord>();
        for (const { slot, pick } of needResultLookup) {
          const currentSlot = slotUpdates.get(slot.slotKey) ?? slot;
          const teamKey = `${foldText(pick.homeTeam)}|${foldText(pick.awayTeam)}`;
          const hit = finishedById.get(pick.matchId) ?? finishedByTeams.get(teamKey);
          if (!hit) continue;
          const parsed = parseFinishedScore(hit);
          if (!parsed) continue;
          const outcome = evaluateTotalGoalsOutcome(pick.direction, pick.line, parsed.s1, parsed.s2);
          const nextPicks = currentSlot.picks.map((p) =>
            p.matchId === pick.matchId
              ? {
                  ...p,
                  liveHomeScore: parsed.s1,
                  liveAwayScore: parsed.s2,
                  livePeriodText: 'Terminé',
                  matchStatus: 'finished' as const,
                  liveUpdatedAt: nowIso,
                  finalScore: parsed.label,
                  outcome,
                  settledAt: nowIso,
                }
              : p
          );
          slotUpdates.set(slot.slotKey, { ...currentSlot, picks: nextPicks });
        }

        for (const updatedSlot of slotUpdates.values()) {
          saveLiveTwoHourSignalSlot(updatedSlot);
        }
      }

      lastRealtimeSyncMs = Date.now();
      lastRealtimeSyncIso = nowIso;
    } finally {
      inFlightRealtimeSync = null;
    }
  })();

  return inFlightRealtimeSync;
}

function toPublicPick(
  p: LiveTwoHourSignalPick,
  canSeeActive: boolean,
  revealSettled: boolean
): LiveTwoHourPublicPick {
  const isSettled = Boolean(p.outcome && p.outcome !== 'pending');
  const canReveal = canSeeActive || (revealSettled && isSettled);
  return {
    matchId: p.matchId,
    league: p.league,
    homeTeam: p.homeTeam,
    awayTeam: p.awayTeam,
    homeLogo: p.homeLogo,
    awayLogo: p.awayLogo,
    homeScore: p.homeScore,
    awayScore: p.awayScore,
    minute: p.minute,
    periodText: p.periodText,
    marketLabel: p.marketLabel,
    direction: p.direction,
    line: p.line,
    riskLevel: p.riskLevel,
    shotsOnTargetTotal: p.shotsOnTargetTotal,
    dangerousAttacksTotal: p.dangerousAttacksTotal,
    capturedAt: p.capturedAt,
    liveHomeScore: p.liveHomeScore ?? p.homeScore,
    liveAwayScore: p.liveAwayScore ?? p.awayScore,
    liveMinute: p.liveMinute ?? p.minute,
    livePeriodText: p.livePeriodText ?? p.periodText,
    matchStatus: p.matchStatus ?? (isSettled ? 'finished' : 'live'),
    liveUpdatedAt: p.liveUpdatedAt ?? p.capturedAt,
    finalScore: p.finalScore ?? null,
    outcome: p.outcome ?? 'pending',
    settledAt: p.settledAt ?? null,
    selection: canReveal ? p.selection : null,
    odds: canReveal ? p.odds : null,
    impliedProbability: canReveal ? p.impliedProbability : null,
    confidence: canReveal ? p.confidence : null,
    analysisSummary: canReveal ? p.analysisSummary : null,
    locked: !canReveal,
  };
}

export function maskLiveTwoHourPayload(params: {
  slot: LiveTwoHourSignalSlotRecord;
  cached: boolean;
  isVip: boolean;
  isAdmin: boolean;
}): LiveTwoHourApiResponse {
  const { slot, cached, isVip, isAdmin } = params;
  const canSee = isVip || isAdmin;
  const remainingSec = Math.max(
    0,
    Math.ceil((Date.parse(slot.expiresAt) - Date.now()) / 1000)
  );

  return {
    version: slot.version,
    slotKey: slot.slotKey,
    status: slot.status,
    lockedForTwoHours: slot.lockedForTwoHours,
    lockedAt: slot.lockedAt,
    expiresAt: slot.expiresAt,
    retryAfter: slot.retryAfter,
    remainingSec,
    cached,
    scannedLiveCount: slot.scannedLiveCount,
    qualifiedCount: slot.qualifiedCount,
    maxPicks: slot.maxPicks,
    minOdds: slot.minOdds,
    isVip,
    isAdmin,
    realtimeUpdatedAt: lastRealtimeSyncIso,
    picks: slot.picks.map((p) => toPublicPick(p, canSee, true)),
  };
}

export function getLiveTwoHourHistoryPayload(params: {
  isVip: boolean;
  isAdmin: boolean;
}): LiveTwoHourHistoryApiResponse {
  const { isVip, isAdmin } = params;
  const canSee = isVip || isAdmin;
  const nowMs = Date.now();

  const lockedSlots = listLiveTwoHourSignalSlots().filter(
    (s) => s.status === 'locked' && Array.isArray(s.picks) && s.picks.length > 0
  );

  const entries: LiveTwoHourHistoryEntry[] = [];
  let won = 0;
  let lost = 0;
  let cancelled = 0;
  let pending = 0;

  for (const slot of lockedSlots) {
    const slotActive = nowMs < Date.parse(slot.expiresAt);
    for (const p of slot.picks) {
      const outcome: LiveTwoHourOutcome = p.outcome ?? 'pending';
      if (outcome === 'won') won++;
      else if (outcome === 'lost') lost++;
      else if (outcome === 'cancelled') cancelled++;
      else pending++;

      const pub = toPublicPick(p, canSee, true);
      entries.push({
        ...pub,
        slotKey: slot.slotKey,
        slotLockedAt: slot.lockedAt,
        slotExpiresAt: slot.expiresAt,
        slotActive,
        outcome,
        finalScore: pub.finalScore ?? null,
        settledAt: pub.settledAt ?? null,
      });
    }
  }

  const decided = won + lost;
  return {
    updatedAt: lastRealtimeSyncIso || new Date().toISOString(),
    minOdds: LIVE_TWO_HOUR_MIN_ODDS,
    isVip,
    isAdmin,
    summary: {
      total: entries.length,
      won,
      lost,
      cancelled,
      pending,
      winRate: decided > 0 ? Math.round((won / decided) * 100) : null,
    },
    entries,
  };
}
