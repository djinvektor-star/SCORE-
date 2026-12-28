import {
  ELITE_CHAMPIONSHIPS,
  matchEliteChampionshipId,
} from '../src/data/eliteLeagues.ts';
import {
  getVipEliteRadarDailyPack,
  saveVipEliteRadarDailyPack,
  type VipEliteRadarDailyPackRecord,
  type VipEliteRadarMarketFamily,
  type VipEliteRadarPickRecord,
} from './radarStore.ts';

export const VIP_ELITE_RADAR_VERSION = 1;
export const VIP_ELITE_RADAR_MAX_PICKS = 10;

const ONEXBET_MIRRORS = [
  'https://1xbit.com',
  'https://melbet.org',
  'https://1xbet.ci',
] as const;

const LOGO_BASE_URL = 'https://v2l.traincdn.com/sfiles/logo_teams/';

const USER_AGENT =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36';

const EXCLUDED_UNVERIFIED_MARKETS = [
  'Remplaçant marque (Oui/Non) — non exposé dans le flux public 1xBet',
];

const FT_TOTAL_LINES = new Set([0.5, 1.5, 2.5, 3.5]);
const HT_TOTAL_LINES = new Set([0.5, 1.5, 2.5]);
const TEAM_TOTAL_LINES = new Set([0.5, 1.5]);

const DUMMY_TEAM_RE =
  /^(?:[àa]\s*domicile|domicile|home|team\s*1|[àa]\s*l['’]?ext[eé]rieur|ext[eé]rieur|away|team\s*2)\b|paris\s*sp[eé]ciaux|special\s*bets?|sp[eé]ciaux|matchs?\s*du\s*jour|duels?\s*de\s*joueurs|\(buts\)|\(corners\)|\(cartons\)/i;
const DUMMY_LEAGUE_RE =
  /alternatif|alternative|statistique|duels?\s*de\s*joueurs|matchs?\s*du\s*jour|specials?|sp[eé]ciaux|paris\s*sp[eé]ciaux/i;
const SUBGAME_EXCLUDE_RE =
  /corner|carton|faute|hors[- ]?jeu|tir|touche|arr[êe]t|poteau|remplacement|buteur|statistique|alternatif|penalty|var\b|rouge|jaune|coup\s*franc|d[eé]gagement|offside/i;

export const MARKET_FAMILY_LABELS: Record<VipEliteRadarMarketFamily, string> = {
  '1x2': '1X2',
  total_ft: 'Total buts',
  total_1h: '1ère MT Total',
  total_2h: '2ème MT Total',
  team1_total: 'Total Équipe 1',
  team2_total: 'Total Équipe 2',
  any_team_15: '1 équipe +1.5',
};

interface RawChamp {
  LI?: number;
  L?: string;
}

interface RawEvent {
  G?: number;
  T?: number;
  C?: number;
  P?: number;
  B?: boolean;
  CE?: number;
}

interface RawGame {
  I?: number;
  CI?: number;
  LI?: number;
  L?: string;
  O1?: string;
  O2?: string;
  O1IMG?: string[];
  O2IMG?: string[];
  S?: number;
  SG?: Array<{
    I?: number;
    PN?: string;
    P?: number;
    TG?: string;
  }>;
  GE?: Array<{
    G?: number;
    E?: RawEvent[][];
  }>;
  E?: RawEvent[];
}

interface CandidateOption {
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
  score: number;
}

export interface VipEliteRadarPublicPick
  extends Omit<
    VipEliteRadarPickRecord,
    'selection' | 'odds' | 'impliedProbability' | 'radarConfidence' | 'radarReason'
  > {
  selection: string | null;
  odds: number | null;
  impliedProbability: number | null;
  radarConfidence: number | null;
  radarReason: string | null;
  locked: boolean;
}

export interface VipEliteRadarApiResponse {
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
  picks: VipEliteRadarPublicPick[];
}

function getTodayDateKey(): string {
  return new Date().toISOString().slice(0, 10);
}

function formatLine(val: number): string {
  return Number.isInteger(val) ? val.toFixed(1) : String(val);
}

function normalizeTeamKey(name: string): string {
  return (name || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

function buildLogoUrl(images?: string[]): string | null {
  const first = Array.isArray(images) && typeof images[0] === 'string' ? images[0].trim() : '';
  if (!first) return null;
  if (first.startsWith('http://') || first.startsWith('https://')) return first;
  return `${LOGO_BASE_URL}${first}`;
}

async function fetchJsonWithMirrors<T>(
  apiPath: string,
  preferredMirror?: string,
  timeoutMs = 9500
): Promise<{ data: T; mirror: string } | null> {
  const mirrors = preferredMirror
    ? [preferredMirror, ...ONEXBET_MIRRORS.filter((m) => m !== preferredMirror)]
    : [...ONEXBET_MIRRORS];

  for (const mirror of mirrors) {
    try {
      const url = `${mirror}${apiPath}`;
      const res = await fetch(url, {
        headers: {
          'User-Agent': USER_AGENT,
          Accept: 'application/json',
        },
        signal: AbortSignal.timeout(timeoutMs),
      });
      if (!res.ok) continue;
      const text = await res.text();
      if (!text || text.trim().startsWith('<')) continue;
      const parsed = JSON.parse(text) as { Success?: boolean; Value?: T };
      if (!parsed || parsed.Success === false || parsed.Value === undefined || parsed.Value === null) {
        continue;
      }
      return { data: parsed.Value, mirror };
    } catch {
      // Try next mirror
    }
  }
  return null;
}

function collectEventsByGroup(game: RawGame): Map<number, RawEvent[]> {
  const map = new Map<number, RawEvent[]>();
  const add = (ev: RawEvent, fallbackG?: number) => {
    const g = typeof ev.G === 'number' ? ev.G : fallbackG;
    const t = ev.T;
    const c = ev.C;
    if (typeof g !== 'number' || typeof t !== 'number' || typeof c !== 'number') return;
    if (ev.B === true) return;
    if (!Number.isFinite(c) || c <= 1.01 || c > 35) return;
    const list = map.get(g) ?? [];
    list.push({
      G: g,
      T: t,
      C: c,
      P: typeof ev.P === 'number' ? ev.P : 0,
      CE: ev.CE,
    });
    map.set(g, list);
  };

  if (Array.isArray(game.GE)) {
    for (const grp of game.GE) {
      if (typeof grp?.G !== 'number' || !Array.isArray(grp.E)) continue;
      for (const col of grp.E) {
        if (!Array.isArray(col)) continue;
        for (const ev of col) {
          add(ev, grp.G);
        }
      }
    }
  }

  if (Array.isArray(game.E)) {
    for (const ev of game.E) {
      add(ev);
    }
  }

  // Deduplicate exact (G, T, P) keeping first valid quote
  for (const [g, list] of map.entries()) {
    const seen = new Set<string>();
    const deduped: RawEvent[] = [];
    for (const ev of list) {
      const key = `${ev.T}:${(ev.P ?? 0).toFixed(2)}`;
      if (seen.has(key)) continue;
      seen.add(key);
      deduped.push(ev);
    }
    map.set(g, deduped);
  }

  return map;
}

function findHalfSubgameId(game: RawGame, half: 1 | 2): number | null {
  const sgs = game.SG;
  if (!Array.isArray(sgs) || sgs.length === 0) return null;

  for (const sg of sgs) {
    if (typeof sg?.I !== 'number' || sg.I <= 0) continue;
    const label = String(sg.PN || sg.TG || '').trim();
    if (label && SUBGAME_EXCLUDE_RE.test(label)) continue;

    if (half === 1) {
      const matchesLabel = /(?:^|\b)(1[èe]re\s*mi[- ]?temps|1st\s*half|1re\s*mi[- ]?temps)(?:\b|$)/i.test(
        label
      );
      if (matchesLabel || (sg.P === 1 && !label)) {
        return sg.I;
      }
    } else {
      const matchesLabel = /(?:^|\b)(2[èe]me\s*mi[- ]?temps|2nd\s*half|2e\s*mi[- ]?temps)(?:\b|$)/i.test(
        label
      );
      if (matchesLabel || (sg.P === 2 && !label)) {
        return sg.I;
      }
    }
  }
  return null;
}

function devigPair(odd: number, oppositeOdd: number | undefined): number {
  const raw = 1 / odd;
  if (typeof oppositeOdd === 'number' && Number.isFinite(oppositeOdd) && oppositeOdd > 1.01) {
    const opp = 1 / oppositeOdd;
    return raw / (raw + opp);
  }
  // Standard single-side margin discount (~5.5%)
  return Math.max(0.05, Math.min(0.95, raw * 0.945));
}

function computeConfidence(impliedProb: number, odds: number): number {
  // Ground confidence directly in de-vigged real 1xBet implied probability
  // Gently capped between 50% and 88% so it never overpromises certainty
  const pct = impliedProb * 100;
  const stabilityAdj = odds >= 1.35 && odds <= 1.95 ? 2 : odds > 2.25 ? -2 : 0;
  return Math.max(50, Math.min(88, Math.round(pct + stabilityAdj)));
}

function riskFromOdds(odds: number): 'faible' | 'modéré' | 'élevé' {
  if (odds <= 1.55) return 'faible';
  if (odds <= 2.05) return 'modéré';
  return 'élevé';
}

function scoreCandidate(impliedProb: number, odds: number): number {
  // Prefer realistic, verified playable quotes in [1.28, 2.25]
  const inSweetSpot = odds >= 1.28 && odds <= 2.25;
  const inFallback = odds >= 1.16 && odds <= 2.85;
  if (!inFallback) return -1;

  // Sweet spot reward centered near ~1.52–1.65 (strong probability + fair value)
  const distFromTarget = Math.abs(odds - 1.55);
  const oddsFit = Math.max(0, 1 - distFromTarget / 1.2);
  return impliedProb * 0.72 + oddsFit * 0.28 + (inSweetSpot ? 0.12 : 0);
}

function buildCandidatesForMatch(params: {
  homeTeam: string;
  awayTeam: string;
  ftGroups: Map<number, RawEvent[]>;
  h1Groups: Map<number, RawEvent[]> | null;
  h2Groups: Map<number, RawEvent[]> | null;
}): {
  candidates: CandidateOption[];
  verifiedOptionsCount: number;
  verifiedMarketLabels: string[];
} {
  const { homeTeam, awayTeam, ftGroups, h1Groups, h2Groups } = params;
  const candidates: CandidateOption[] = [];
  const presentFamilies = new Set<VipEliteRadarMarketFamily>();
  let verifiedOptionsCount = 0;

  const pushCandidate = (
    opt: Omit<CandidateOption, 'radarConfidence' | 'score'>
  ) => {
    const score = scoreCandidate(opt.impliedProbability, opt.odds);
    verifiedOptionsCount += 1;
    presentFamilies.add(opt.marketFamily);
    if (score < 0) return;
    candidates.push({
      ...opt,
      radarConfidence: computeConfidence(opt.impliedProbability, opt.odds),
      score,
    });
  };

  // 1) 1X2 (G=1: T=1, T=2, T=3)
  const g1 = ftGroups.get(1) ?? [];
  const ev1 = g1.find((e) => e.T === 1);
  const evX = g1.find((e) => e.T === 2);
  const ev2 = g1.find((e) => e.T === 3);
  if (ev1?.C && evX?.C && ev2?.C) {
    const sumInv = 1 / ev1.C + 1 / evX.C + 1 / ev2.C;
    const items: Array<{ t: number; c: number; sel: string; label: string }> = [
      { t: 1, c: ev1.C, sel: `${homeTeam} gagne (1)`, label: 'Victoire domicile' },
      { t: 2, c: evX.C, sel: 'Match nul (X)', label: 'Match nul' },
      { t: 3, c: ev2.C, sel: `${awayTeam} gagne (2)`, label: 'Victoire extérieur' },
    ];
    for (const item of items) {
      const prob = 1 / item.c / sumInv;
      pushCandidate({
        marketFamily: '1x2',
        marketLabel: MARKET_FAMILY_LABELS['1x2'],
        groupId: 1,
        typeId: item.t,
        param: null,
        selection: item.sel,
        odds: Number(item.c.toFixed(3)),
        impliedProbability: Number(prob.toFixed(4)),
        radarReason: `${item.label} vérifiée sur le marché 1X2 1xBet (probabilité implicite ${(prob * 100).toFixed(0)} %).`,
      });
    }
  }

  // 2) Total buts FT (G=17: T=9 Plus, T=10 Moins, P in {0.5, 1.5, 2.5, 3.5})
  const pushTotals = (
    groups: Map<number, RawEvent[]> | null,
    groupId: number,
    overType: number,
    underType: number,
    allowedLines: Set<number>,
    family: VipEliteRadarMarketFamily,
    labelPrefix: string
  ) => {
    if (!groups) return;
    const list = groups.get(groupId) ?? [];
    const byLine = new Map<number, { over?: number; under?: number }>();
    for (const ev of list) {
      const line = Number((ev.P ?? 0).toFixed(2));
      if (!allowedLines.has(line)) continue;
      if (ev.T !== overType && ev.T !== underType) continue;
      const entry = byLine.get(line) ?? {};
      if (ev.T === overType && typeof ev.C === 'number') entry.over = ev.C;
      if (ev.T === underType && typeof ev.C === 'number') entry.under = ev.C;
      byLine.set(line, entry);
    }

    for (const [line, pair] of byLine.entries()) {
      const lineStr = formatLine(line);
      if (typeof pair.over === 'number') {
        const prob = devigPair(pair.over, pair.under);
        pushCandidate({
          marketFamily: family,
          marketLabel: MARKET_FAMILY_LABELS[family],
          groupId,
          typeId: overType,
          param: line,
          selection: `Plus de ${lineStr} buts (${labelPrefix})`,
          odds: Number(pair.over.toFixed(3)),
          impliedProbability: Number(prob.toFixed(4)),
          radarReason: `Ligne ${lineStr} ouverte et vérifiée sur 1xBet (${labelPrefix}, proba. ${(prob * 100).toFixed(0)} %).`,
        });
      }
      if (typeof pair.under === 'number') {
        const prob = devigPair(pair.under, pair.over);
        pushCandidate({
          marketFamily: family,
          marketLabel: MARKET_FAMILY_LABELS[family],
          groupId,
          typeId: underType,
          param: line,
          selection: `Moins de ${lineStr} buts (${labelPrefix})`,
          odds: Number(pair.under.toFixed(3)),
          impliedProbability: Number(prob.toFixed(4)),
          radarReason: `Ligne ${lineStr} ouverte et vérifiée sur 1xBet (${labelPrefix}, proba. ${(prob * 100).toFixed(0)} %).`,
        });
      }
    }
  };

  pushTotals(ftGroups, 17, 9, 10, FT_TOTAL_LINES, 'total_ft', 'Match');
  pushTotals(h1Groups, 17, 9, 10, HT_TOTAL_LINES, 'total_1h', '1ère MT');
  pushTotals(h2Groups, 17, 9, 10, HT_TOTAL_LINES, 'total_2h', '2ème MT');
  pushTotals(ftGroups, 15, 11, 12, TEAM_TOTAL_LINES, 'team1_total', homeTeam);
  pushTotals(ftGroups, 62, 13, 14, TEAM_TOTAL_LINES, 'team2_total', awayTeam);

  // 7) Au moins une équipe va marquer 1.5 (Oui/Non) — mathematically verified G=8931 (T=8788 Oui / T=8789 Non, P=1.5)
  const g8931 = ftGroups.get(8931) ?? [];
  let yes15: number | undefined;
  let no15: number | undefined;
  for (const ev of g8931) {
    const p = Number((ev.P ?? 0).toFixed(2));
    if (p !== 1.5) continue;
    if (ev.T === 8788 && typeof ev.C === 'number') yes15 = ev.C;
    if (ev.T === 8789 && typeof ev.C === 'number') no15 = ev.C;
  }
  if (typeof yes15 === 'number') {
    const prob = devigPair(yes15, no15);
    pushCandidate({
      marketFamily: 'any_team_15',
      marketLabel: MARKET_FAMILY_LABELS.any_team_15,
      groupId: 8931,
      typeId: 8788,
      param: 1.5,
      selection: 'Au moins une équipe marque +1.5 — Oui',
      odds: Number(yes15.toFixed(3)),
      impliedProbability: Number(prob.toFixed(4)),
      radarReason: `Marché 1xBet vérifié : au moins une équipe dépasse 1.5 but (proba. ${(prob * 100).toFixed(0)} %).`,
    });
  }
  if (typeof no15 === 'number') {
    const prob = devigPair(no15, yes15);
    pushCandidate({
      marketFamily: 'any_team_15',
      marketLabel: MARKET_FAMILY_LABELS.any_team_15,
      groupId: 8931,
      typeId: 8789,
      param: 1.5,
      selection: 'Au moins une équipe marque +1.5 — Non',
      odds: Number(no15.toFixed(3)),
      impliedProbability: Number(prob.toFixed(4)),
      radarReason: `Marché 1xBet vérifié : aucune équipe n'atteint 2 buts (proba. ${(prob * 100).toFixed(0)} %).`,
    });
  }

  return {
    candidates,
    verifiedOptionsCount,
    verifiedMarketLabels: Array.from(presentFamilies).map((f) => MARKET_FAMILY_LABELS[f]),
  };
}

const TWENTY_FOUR_HOURS_MS = 24 * 60 * 60 * 1000;
const inFlightScans = new Map<string, Promise<VipEliteRadarDailyPackRecord>>();

export function getTomorrowDateKey(): string {
  return new Date(Date.now() + TWENTY_FOUR_HOURS_MS).toISOString().slice(0, 10);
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

async function generateFreshRadarDailyPack(dateKey: string): Promise<VipEliteRadarDailyPackRecord> {
  const authorizedCountries = ELITE_CHAMPIONSHIPS.map((c) => ({
    id: c.id,
    country: c.country,
    shortLabel: c.shortLabel,
    countryCode: c.countryCode,
  }));

  const champsRes = await fetchJsonWithMirrors<RawChamp[]>(
    '/service-api/LineFeed/GetChampsZip?sport=1&lng=fr'
  );

  if (!champsRes || !Array.isArray(champsRes.data)) {
    return saveVipEliteRadarDailyPack({
      version: VIP_ELITE_RADAR_VERSION,
      dateKey,
      status: 'no_matches_today',
      generatedAt: new Date().toISOString(),
      lockedForDay: false,
      maxPicks: VIP_ELITE_RADAR_MAX_PICKS,
      authorizedCountriesCount: authorizedCountries.length,
      authorizedCountries,
      matchedLeagues: [],
      totalFixturesFoundToday: 0,
      totalOptionsVerified: 0,
      excludedUnverifiedMarkets: EXCLUDED_UNVERIFIED_MARKETS,
      mirrorUsed: 'none',
      picks: [],
      shortfallNote: 'Flux 1xBet temporairement indisponible. Nouvelle vérification automatique sous peu.',
    });
  }

  const mirror = champsRes.mirror;
  const matchedChamps = champsRes.data
    .filter((ch): ch is { LI: number; L: string } => {
      if (typeof ch.LI !== 'number' || typeof ch.L !== 'string') return false;
      if (DUMMY_LEAGUE_RE.test(ch.L)) return false;
      return matchEliteChampionshipId(ch.L) !== null;
    });

  const matchedLeagues = Array.from(new Set(matchedChamps.map((c) => c.L))).sort((a, b) =>
    a.localeCompare(b, 'fr')
  );

  // Fetch upcoming games per matched Élite championship (today's UTC date only)
  const champGamesLists = await runWithConcurrency(matchedChamps, 5, async (champ) => {
    const res = await fetchJsonWithMirrors<RawGame[]>(
      `/service-api/LineFeed/Get1x2_VZip?sports=1&champs=${champ.LI}&count=40&lng=fr&mode=4`,
      mirror
    );
    if (!res || !Array.isArray(res.data)) return [];
    return res.data.map((g) => ({
      game: g,
      champId: champ.LI,
      champName: champ.L,
      mirrorUsed: res.mirror,
    }));
  });

  const nowSec = Math.floor(Date.now() / 1000);
  const seenMatchIds = new Set<number>();
  const seenFixtureKeys = new Set<string>();
  const todayFixtures: Array<{
    matchId: number;
    fixtureKey: string;
    champId: number;
    league: string;
    countryId: string;
    homeTeam: string;
    awayTeam: string;
    homeLogo: string | null;
    awayLogo: string | null;
    kickoffUnix: number;
    mirrorUsed: string;
  }> = [];

  for (const list of champGamesLists) {
    for (const entry of list) {
      const g = entry.game;
      const matchId = typeof g.I === 'number' ? g.I : 0;
      const kickoffUnix = typeof g.S === 'number' ? g.S : 0;
      const homeTeam = typeof g.O1 === 'string' ? g.O1.trim() : '';
      const awayTeam = typeof g.O2 === 'string' ? g.O2.trim() : '';
      const league = typeof g.L === 'string' && g.L.trim() ? g.L.trim() : entry.champName;

      if (!matchId || !kickoffUnix || !homeTeam || !awayTeam) continue;
      if (DUMMY_TEAM_RE.test(homeTeam) || DUMMY_TEAM_RE.test(awayTeam)) continue;
      if (DUMMY_LEAGUE_RE.test(league)) continue;

      const gameDateKey = new Date(kickoffUnix * 1000).toISOString().slice(0, 10);
      if (gameDateKey !== dateKey) continue;
      // Only upcoming matches (allow slight 5-min grace for imminent kickoff)
      if (kickoffUnix < nowSec - 300) continue;

      const countryId = matchEliteChampionshipId(league) ?? matchEliteChampionshipId(entry.champName);
      if (!countryId) continue;

      const fixtureKey = `${dateKey}:${normalizeTeamKey(homeTeam)}|${normalizeTeamKey(awayTeam)}`;
      if (seenMatchIds.has(matchId) || seenFixtureKeys.has(fixtureKey)) continue;
      seenMatchIds.add(matchId);
      seenFixtureKeys.add(fixtureKey);

      todayFixtures.push({
        matchId,
        fixtureKey,
        champId: entry.champId,
        league,
        countryId,
        homeTeam,
        awayTeam,
        homeLogo: buildLogoUrl(g.O1IMG),
        awayLogo: buildLogoUrl(g.O2IMG),
        kickoffUnix,
        mirrorUsed: entry.mirrorUsed,
      });
    }
  }

  // Sort chronologically so earlier upcoming matches are always inspected cleanly
  todayFixtures.sort((a, b) => a.kickoffUnix - b.kickoffUnix);

  const inspected = await runWithConcurrency(todayFixtures, 4, async (fixture) => {
    const mainZip = await fetchJsonWithMirrors<RawGame>(
      `/service-api/LineFeed/GetGameZip?id=${fixture.matchId}&lng=fr&isSubGames=true&GroupEvents=true&allEventsGroupSubGames=true&countevents=2500&grMode=4&marketType=1&isNewBuilder=true`,
      fixture.mirrorUsed,
      11000
    );
    if (!mainZip?.data) return null;

    const ftGroups = collectEventsByGroup(mainZip.data);
    const h1Id = findHalfSubgameId(mainZip.data, 1);
    const h2Id = findHalfSubgameId(mainZip.data, 2);

    const [h1Zip, h2Zip] = await Promise.all([
      h1Id
        ? fetchJsonWithMirrors<RawGame>(
            `/service-api/LineFeed/GetGameZip?id=${h1Id}&lng=fr&GroupEvents=true&countevents=250&grMode=4&marketType=1`,
            mainZip.mirror,
            9000
          )
        : Promise.resolve(null),
      h2Id
        ? fetchJsonWithMirrors<RawGame>(
            `/service-api/LineFeed/GetGameZip?id=${h2Id}&lng=fr&GroupEvents=true&countevents=250&grMode=4&marketType=1`,
            mainZip.mirror,
            9000
          )
        : Promise.resolve(null),
    ]);

    const h1Groups = h1Zip?.data ? collectEventsByGroup(h1Zip.data) : null;
    const h2Groups = h2Zip?.data ? collectEventsByGroup(h2Zip.data) : null;

    const built = buildCandidatesForMatch({
      homeTeam: fixture.homeTeam,
      awayTeam: fixture.awayTeam,
      ftGroups,
      h1Groups,
      h2Groups,
    });

    if (built.candidates.length === 0) return null;
    built.candidates.sort((a, b) => b.score - a.score);

    return {
      fixture: {
        ...fixture,
        mirrorUsed: mainZip.mirror,
      },
      candidates: built.candidates,
      verifiedOptionsCount: built.verifiedOptionsCount,
      verifiedMarketLabels: built.verifiedMarketLabels,
    };
  });

  const validEntries = inspected.filter((item): item is NonNullable<typeof item> => item !== null);
  const totalOptionsVerified = validEntries.reduce((sum, e) => sum + e.verifiedOptionsCount, 0);

  // Pick 1 single best verified option per match while gently encouraging market diversity
  const familyUsedCount = new Map<VipEliteRadarMarketFamily, number>();
  const pickedRecords: VipEliteRadarPickRecord[] = [];

  // Process matches with strongest peak candidate first
  validEntries.sort((a, b) => b.candidates[0].score - a.candidates[0].score);

  for (const entry of validEntries) {
    if (pickedRecords.length >= VIP_ELITE_RADAR_MAX_PICKS) break;

    let bestCand = entry.candidates[0];
    let bestAdjustedScore = -1;

    for (const cand of entry.candidates) {
      const used = familyUsedCount.get(cand.marketFamily) ?? 0;
      // Mild diversity penalty so the 10-pick daily card spreads cleanly across allowed markets
      const diversityPenalty = Math.min(0.18, used * 0.045);
      const adjusted = cand.score - diversityPenalty;
      if (adjusted > bestAdjustedScore) {
        bestAdjustedScore = adjusted;
        bestCand = cand;
      }
    }

    familyUsedCount.set(
      bestCand.marketFamily,
      (familyUsedCount.get(bestCand.marketFamily) ?? 0) + 1
    );

    const countryMeta =
      ELITE_CHAMPIONSHIPS.find((c) => c.id === entry.fixture.countryId) ??
      ELITE_CHAMPIONSHIPS[0];

    pickedRecords.push({
      matchId: entry.fixture.matchId,
      fixtureKey: entry.fixture.fixtureKey,
      countryId: entry.fixture.countryId,
      country: countryMeta.country,
      countryCode: countryMeta.countryCode,
      league: entry.fixture.league,
      champId: entry.fixture.champId,
      homeTeam: entry.fixture.homeTeam,
      awayTeam: entry.fixture.awayTeam,
      homeLogo: entry.fixture.homeLogo,
      awayLogo: entry.fixture.awayLogo,
      kickoffUnix: entry.fixture.kickoffUnix,
      kickoffIso: new Date(entry.fixture.kickoffUnix * 1000).toISOString(),
      marketFamily: bestCand.marketFamily,
      marketLabel: bestCand.marketLabel,
      groupId: bestCand.groupId,
      typeId: bestCand.typeId,
      param: bestCand.param,
      selection: bestCand.selection,
      odds: bestCand.odds,
      impliedProbability: bestCand.impliedProbability,
      radarConfidence: bestCand.radarConfidence,
      radarReason: bestCand.radarReason,
      riskLevel: riskFromOdds(bestCand.odds),
      verifiedOptionsCount: entry.verifiedOptionsCount,
      verifiedMarketLabels: entry.verifiedMarketLabels,
      mirrorUsed: entry.fixture.mirrorUsed,
    });
  }

  // Final sort: strongest Radar confidence first, then earliest kickoff
  pickedRecords.sort(
    (a, b) => b.radarConfidence - a.radarConfidence || a.kickoffUnix - b.kickoffUnix
  );

  const status: 'ready' | 'no_matches_today' =
    pickedRecords.length > 0 ? 'ready' : 'no_matches_today';

  const shortfallNote =
    pickedRecords.length === 0
      ? `Aucun match à venir vérifié aujourd'hui (${dateKey}) dans les 16 championnats autorisés (dont Écosse).`
      : pickedRecords.length < VIP_ELITE_RADAR_MAX_PICKS
        ? `${pickedRecords.length} / ${VIP_ELITE_RADAR_MAX_PICKS} matchs qualifiés aujourd'hui : seuls les vrais matchs programmés dans les 16 championnats autorisés sont retenus.`
        : null;

  return saveVipEliteRadarDailyPack({
    version: VIP_ELITE_RADAR_VERSION,
    dateKey,
    status,
    generatedAt: new Date().toISOString(),
    lockedForDay: status === 'ready',
    maxPicks: VIP_ELITE_RADAR_MAX_PICKS,
    authorizedCountriesCount: authorizedCountries.length,
    authorizedCountries,
    matchedLeagues,
    totalFixturesFoundToday: todayFixtures.length,
    totalOptionsVerified,
    excludedUnverifiedMarkets: EXCLUDED_UNVERIFIED_MARKETS,
    mirrorUsed: mirror,
    picks: pickedRecords,
    shortfallNote,
  });
}

export async function ensureVipEliteRadarPackForDate(
  dateKey: string,
  force = false
): Promise<{ pack: VipEliteRadarDailyPackRecord; cached: boolean }> {
  const existing = getVipEliteRadarDailyPack(dateKey);

  if (!force && existing && existing.version === VIP_ELITE_RADAR_VERSION) {
    const ageMs = Date.now() - Date.parse(existing.generatedAt);
    if (
      existing.status === 'ready' &&
      existing.lockedForDay &&
      Number.isFinite(ageMs) &&
      ageMs < TWENTY_FOUR_HOURS_MS
    ) {
      return { pack: existing, cached: true };
    }
    if (existing.status === 'no_matches_today') {
      if (Number.isFinite(ageMs) && ageMs < 15 * 60 * 1000) {
        return { pack: existing, cached: true };
      }
    }
  }

  const running = inFlightScans.get(dateKey);
  if (running) {
    const pack = await running;
    return { pack, cached: false };
  }

  const promise = generateFreshRadarDailyPack(dateKey).finally(() => {
    inFlightScans.delete(dateKey);
  });
  inFlightScans.set(dateKey, promise);

  const pack = await promise;
  return { pack, cached: false };
}

export async function ensureTodayVipEliteRadarPack(
  force = false
): Promise<{ pack: VipEliteRadarDailyPackRecord; cached: boolean }> {
  return ensureVipEliteRadarPackForDate(getTodayDateKey(), force);
}

export async function ensureTomorrowVipEliteRadarPack(
  force = false
): Promise<{ pack: VipEliteRadarDailyPackRecord; cached: boolean }> {
  return ensureVipEliteRadarPackForDate(getTomorrowDateKey(), force);
}

export function maskVipEliteRadarPayload(params: {
  pack: VipEliteRadarDailyPackRecord;
  cached: boolean;
  isVip: boolean;
  isAdmin: boolean;
}): VipEliteRadarApiResponse {
  const { pack, cached, isVip, isAdmin } = params;
  const canReveal = Boolean(isVip || isAdmin);

  return {
    version: pack.version,
    dateKey: pack.dateKey,
    status: pack.status,
    generatedAt: pack.generatedAt,
    lockedForDay: pack.lockedForDay,
    cached,
    maxPicks: pack.maxPicks,
    authorizedCountriesCount: pack.authorizedCountriesCount,
    authorizedCountries: pack.authorizedCountries,
    matchedLeagues: pack.matchedLeagues,
    totalFixturesFoundToday: pack.totalFixturesFoundToday,
    totalOptionsVerified: pack.totalOptionsVerified,
    excludedUnverifiedMarkets: pack.excludedUnverifiedMarkets,
    shortfallNote: pack.shortfallNote,
    isVip,
    isAdmin,
    picks: pack.picks.map((pick) => ({
      ...pick,
      selection: canReveal ? pick.selection : null,
      odds: canReveal ? pick.odds : null,
      impliedProbability: canReveal ? pick.impliedProbability : null,
      radarConfidence: canReveal ? pick.radarConfidence : null,
      radarReason: canReveal ? pick.radarReason : null,
      locked: !canReveal,
    })),
  };
}
