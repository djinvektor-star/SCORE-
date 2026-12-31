import type {
  FlashscoreH2HMatch,
  FlashscoreMatchData,
  FlashscoreRecentMatch,
  FlashscoreStandingRow,
  FlashscoreStreakItem,
} from './flashscoreService.ts';

export interface FifaTeamStatSnapshot {
  team: string;
  logoUrl?: string;
  rank: number;
  mj: number;
  wins: number;
  draws: number;
  losses: number;
  pts: number;
  goalsFor: number;
  goalsAgainst: number;
  form5: string;
  form10: string;
  form10Pts: number;
  form15Pts: number;
  winRatePct: number;
  avgGoalsFor: number;
  avgGoalsAgainst: number;
}

export interface FifaTournamentCrossTableTeam {
  code: string;
  name: string;
  logoUrl?: string;
  isHomeTeam?: boolean;
  isAwayTeam?: boolean;
}

export interface FifaTournamentCrossTable {
  leagueName: string;
  teams: FifaTournamentCrossTableTeam[];
  /** Matrix keyed by `${rowIndex}:${colIndex}` -> latest score "S1:S2" or null */
  cells: Record<string, string | null>;
}

export interface FifaHalfMatchDetail {
  shortDate: string;
  opponent: string;
  isHome: boolean;
  score: string;
  scored: number;
  conceded: number;
  total: number;
}

export interface FifaHalfGoalSummary {
  gamesCount: number;
  totalScored: number;
  totalConceded: number;
  avgScored: number;
  avgConceded: number;
  avgTotal: number;
  goalsScoredList: number[];
  matches: FifaHalfMatchDetail[];
}

export interface FifaWindowGoalStats {
  gamesCount: number;
  wins: number;
  draws: number;
  losses: number;
  totalScored: number;
  totalConceded: number;
  avgScored: number;
  avgConceded: number;
  avgTotal: number;
  bttsCount: number;
}

export interface FifaTeamGoalBreakdown {
  team: string;
  last10: FifaWindowGoalStats;
  last5: FifaWindowGoalStats;
  firstHalf5: FifaHalfGoalSummary;
  secondHalf5: FifaHalfGoalSummary;
}

export interface FifaFirstHalfScoreCandidate {
  rank: 1 | 2;
  score: string;
  homeGoals: number;
  awayGoals: number;
  totalGoals: number;
  probabilityPct: number;
  fairOdds: number;
  label: string;
  profile: string;
  rationale: string;
}

export interface FifaFirstHalfTrickTip {
  id: string;
  category:
    | 'Score exact MT'
    | 'Total buts MT'
    | 'Chaque équipe MT'
    | 'Écart / 1X2 MT'
    | 'Gestion risque';
  title: string;
  pick: string;
  confidencePct: number;
  explanation: string;
  riskTag: 'Prudent' | 'Équilibré' | 'Agressif';
}

export interface FifaFirstHalfH2HSample {
  shortDate: string;
  homeTeam: string;
  awayTeam: string;
  score: string;
  total: number;
}

export interface FifaFirstHalfDeepAnalysis {
  expectedHomeFirstHalfGoals: number;
  expectedAwayFirstHalfGoals: number;
  expectedTotalFirstHalfGoals: number;
  sampleGamesHome: number;
  sampleGamesAway: number;
  h2hFirstHalfSampleCount: number;
  h2hFirstHalfRecent: FifaFirstHalfH2HSample[];
  overLines: Array<{ line: number; overPct: number; underPct: number }>;
  bttsFirstHalfPct: number;
  eachTeam2PlusPct: number;
  eachTeam3PlusPct: number;
  eachTeam4PlusPct: number;
  homeWinFirstHalfPct: number;
  drawFirstHalfPct: number;
  awayWinFirstHalfPct: number;
  tempoLabel: 'Explosif' | 'Très offensif' | 'Équilibré' | 'Fermé';
  topTwoExactScores: FifaFirstHalfScoreCandidate[];
  tricksAndTips: FifaFirstHalfTrickTip[];
  summary: string;
  reliabilityNote: string;
}

export interface FifaDetailedFormatAnalysis {
  format: '3x3' | '4x4' | '5x5' | 'penalty' | 'virtual';
  formatLabel: string;
  leagueName: string;
  hasHalves: boolean;
  expectedTotalGoals: number;
  expectedHomeGoals: number;
  expectedAwayGoals: number;
  expectedFirstHalfGoals: number | null;
  expectedSecondHalfGoals: number | null;
  avgTotal10Combined: number;
  avgTotal5Combined: number;
  strongestHalf: '1H' | '2H' | 'balanced' | 'single';
  home: FifaTeamGoalBreakdown;
  away: FifaTeamGoalBreakdown;
  firstHalfDeep?: FifaFirstHalfDeepAnalysis | null;
  analysisPoints: string[];
}

interface RawResultChamp {
  id: number;
  name: string;
  sportId: number;
  gamesCount: number;
}

interface RawResultGame {
  id: number;
  sportId: number;
  champId?: number;
  champName: string;
  opp1: string;
  opp2: string;
  opp1Images?: string[];
  opp2Images?: string[];
  opp1Ids?: number[];
  opp2Ids?: number[];
  scoreBase?: string;
  scoreAdd?: string;
  dateStart?: number;
}

const FIFA_HOSTS = [
  'https://1xbit.com',
  'https://melbet.org',
  'https://1xbet.ci',
  'https://melbet.com',
] as const;

const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36';
const CHAMPS_CACHE_TTL_MS = 60 * 1000;
const CHAMP_GAMES_CACHE_TTL_MS = 25 * 1000;
const MATCH_DATA_CACHE_TTL_MS = 25 * 1000;

const champsCache = new Map<string, { expiresAt: number; items: RawResultChamp[] }>();
const champGamesCache = new Map<string, { expiresAt: number; items: RawResultGame[] }>();
const fifaDataCache = new Map<string, { expiresAt: number; data: FlashscoreMatchData }>();

const inFlightChamps = new Map<string, Promise<RawResultChamp[]>>();
const inFlightChampGames = new Map<string, Promise<RawResultGame[]>>();
const inFlightFifaMatch = new Map<string, Promise<FlashscoreMatchData | null>>();

export function isFifaVirtualMatch(
  sportId?: number,
  sportName?: string,
  league?: string
): boolean {
  if (sportId === 85 || sportId === 276) return true;
  const combined = `${sportName || ''} ${league || ''}`.toLowerCase();
  if (/\bfifa\b|\bsega\s*football\b|\bfc\s*2[3456]\b|\bfifa\s*2[3456]\b|\b5x5\s*rush\b|\b4x4\b|\b3x3\b|\be-?football\b/i.test(combined)) {
    return true;
  }
  return false;
}

function norm(val: string): string {
  return val
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/\([^)]*\)/g, ' ')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

const FIFA_TEAM_ALIASES: Array<[RegExp, string]> = [
  [/\b(club\s+)?atletico(\s+de)?\s+madrid\b|\batl\.?\s*madrid\b/g, 'atletico madrid'],
  [/\bparis\s+saint[\s-]+germain\b|\bpsg\b/g, 'paris saint germain'],
  [/\bbarcelone\b|\bfc\s*barcelona\b/g, 'barcelona'],
  [/\bman(\.|chester)?\s+city\b/g, 'manchester city'],
  [/\bman(\.|chester)?\s+(utd|united)\b/g, 'manchester united'],
  [/\bbayern\s+munchen\b|\bbayern\s+munich\b/g, 'bayern munich'],
  [/\blombardia\b|\binternazionale\b|\binter\s+milan\b/g, 'inter'],
  [/\bmilan\s+ac\b|\bac\s+milan\b/g, 'ac milan'],
  [/\bborussia\s+dortmund\b|\bdortmund\b/g, 'borussia dortmund'],
  [/\bnewcastle\s+united\b/g, 'newcastle'],
  [/\bwest\s+ham\s+united\b/g, 'west ham'],
  [/\bwolverhampton(\s+wanderers)?\b/g, 'wolves'],
  [/\btottenham(\s+hotspur)?\b/g, 'tottenham'],
  [/\bbrighton(\s+hove\s+albion)?\b/g, 'brighton'],
  [/\bsheffield\s+united\b/g, 'sheffield united'],
  [/\bnottingham\s+forest\b/g, 'nottingham forest'],
  [/\bsporting(\s+cp|\s+clube\s+de\s+portugal)?\b/g, 'sporting cp'],
  [/\bfeyenoord\b/g, 'feyenoord'],
  [/\bpsv\s+eindhoven\b/g, 'psv'],
];

function canonicalFifaTeam(name: string): string {
  let n = norm(name);
  for (const [rx, rep] of FIFA_TEAM_ALIASES) {
    n = n.replace(rx, rep);
  }
  return n
    .replace(/\b(fc|cf|sc|ac|as|afc|cfc|club|de|la|el)\b/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function fifaTeamsMatch(a: string, b: string): boolean {
  const ca = canonicalFifaTeam(a);
  const cb = canonicalFifaTeam(b);
  if (!ca || !cb) return false;
  if (ca === cb) return true;

  // Reject conflicting rival identities
  const has = (s: string, word: string) => new RegExp(`\\b${word}\\b`).test(s);
  if ((has(ca, 'real') && has(cb, 'atletico')) || (has(cb, 'real') && has(ca, 'atletico'))) return false;
  if ((has(ca, 'city') && has(cb, 'united')) || (has(cb, 'city') && has(ca, 'united'))) return false;
  if ((has(ca, 'inter') && has(cb, 'milan')) || (has(cb, 'inter') && has(ca, 'milan'))) return false;

  if (ca.length >= 5 && cb.length >= 5 && (ca.includes(cb) || cb.includes(ca))) {
    const tokensA = ca.split(' ').filter(Boolean);
    const tokensB = cb.split(' ').filter(Boolean);
    if (tokensA.length === 1 && tokensB.length === 1) return true;
    // Allow substring if every token of shorter appears in longer
    const shorter = tokensA.length <= tokensB.length ? tokensA : tokensB;
    const longer = tokensA.length <= tokensB.length ? tokensB : tokensA;
    if (shorter.every((t) => longer.includes(t))) return true;
  }
  return false;
}

function buildTeamLogoUrl(images?: string[]): string | undefined {
  if (!Array.isArray(images) || images.length === 0) return undefined;
  const raw = String(images[0] || '').trim();
  if (!raw) return undefined;
  if (raw.startsWith('http://') || raw.startsWith('https://')) return raw;
  const fileName = raw.replace(/^.*\//, '');
  if (!fileName) return undefined;
  return `https://v3.traincdn.com/sfiles/logo_teams/${fileName}`;
}

function parseScorePair(rawScore?: string): { home: number; away: number } | null {
  if (!rawScore) return null;
  const clean = rawScore.replace(/\([^)]*\)/g, '').trim();
  const m = clean.match(/(\d+)\s*[:\-–]\s*(\d+)/);
  if (!m) return null;
  const home = Number.parseInt(m[1], 10);
  const away = Number.parseInt(m[2], 10);
  if (!Number.isFinite(home) || !Number.isFinite(away)) return null;
  return { home, away };
}

interface ParsedHalfScores {
  h1Home: number;
  h1Away: number;
  h2Home: number;
  h2Away: number;
}

/**
 * Parse real 1xBet/MelBet half-time splits from scoreAdd (e.g. "6:4,1:3" or "3:2,8:7").
 * Strictly validates that h1 + h2 === fullScore so penalty strings are never misread.
 */
function parseHalfScores(
  scoreAdd: string | undefined,
  fullScore: { home: number; away: number }
): ParsedHalfScores | null {
  if (!scoreAdd) return null;
  const parts = scoreAdd
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
  if (parts.length < 2) return null;
  const p1 = parseScorePair(parts[0]);
  const p2 = parseScorePair(parts[1]);
  if (!p1 || !p2) return null;
  if (p1.home + p2.home !== fullScore.home || p1.away + p2.away !== fullScore.away) {
    return null;
  }
  return {
    h1Home: p1.home,
    h1Away: p1.away,
    h2Home: p2.home,
    h2Away: p2.away,
  };
}

function detectFifaFormat(
  leagueName: string
): { format: FifaDetailedFormatAnalysis['format']; formatLabel: string; hasHalves: boolean } {
  const l = (leagueName || '').toLowerCase();
  if (/\b4\s*[x×]\s*4\b/.test(l)) {
    return { format: '4x4', formatLabel: 'FIFA 4x4', hasHalves: true };
  }
  if (/\b3\s*[x×]\s*3\b/.test(l)) {
    return { format: '3x3', formatLabel: 'FIFA 3x3', hasHalves: true };
  }
  if (/\b5\s*[x×]\s*5\b|rush/.test(l)) {
    return { format: '5x5', formatLabel: 'FIFA 5x5 Rush', hasHalves: false };
  }
  if (/penalty|tirs\s*au\s*but/.test(l)) {
    return { format: 'penalty', formatLabel: 'FIFA Penalty', hasHalves: false };
  }
  return { format: 'virtual', formatLabel: 'FIFA Virtuel', hasHalves: true };
}

function avgNum(sum: number, count: number): number {
  if (count <= 0) return 0;
  return Number((sum / count).toFixed(2));
}

function buildTeamGoalBreakdown(
  teamName: string,
  games: RawResultGame[],
  matcher: (name: string) => boolean
): FifaTeamGoalBreakdown {
  interface ParsedRow {
    shortDate: string;
    opponent: string;
    isHome: boolean;
    scored: number;
    conceded: number;
    outcome: 'V' | 'N' | 'D';
    halves: ParsedHalfScores | null;
  }

  const rows: ParsedRow[] = [];
  for (const g of games) {
    const isH = matcher(g.opp1);
    const isA = matcher(g.opp2);
    if (!isH && !isA) continue;
    const full = parseScorePair(g.scoreBase || g.scoreAdd);
    if (!full) continue;
    const scored = isH ? full.home : full.away;
    const conceded = isH ? full.away : full.home;
    const outcome: 'V' | 'N' | 'D' = scored > conceded ? 'V' : scored < conceded ? 'D' : 'N';
    const dates = formatUnixDateTime(g.dateStart);
    rows.push({
      shortDate: dates.short,
      opponent: isH ? g.opp2 : g.opp1,
      isHome: isH,
      scored,
      conceded,
      outcome,
      halves: parseHalfScores(g.scoreAdd, full),
    });
    if (rows.length >= 10) break;
  }

  const summarizeWindow = (slice: ParsedRow[]): FifaWindowGoalStats => {
    const n = slice.length;
    const totalScored = slice.reduce((s, r) => s + r.scored, 0);
    const totalConceded = slice.reduce((s, r) => s + r.conceded, 0);
    const wins = slice.filter((r) => r.outcome === 'V').length;
    const draws = slice.filter((r) => r.outcome === 'N').length;
    const losses = slice.filter((r) => r.outcome === 'D').length;
    const bttsCount = slice.filter((r) => r.scored > 0 && r.conceded > 0).length;
    return {
      gamesCount: n,
      wins,
      draws,
      losses,
      totalScored,
      totalConceded,
      avgScored: avgNum(totalScored, n),
      avgConceded: avgNum(totalConceded, n),
      avgTotal: avgNum(totalScored + totalConceded, n),
      bttsCount,
    };
  };

  const summarizeHalf = (half: '1H' | '2H'): FifaHalfGoalSummary => {
    const withHalves = rows.filter((r) => r.halves !== null).slice(0, 5);
    const matches: FifaHalfMatchDetail[] = withHalves.map((r) => {
      const hs = r.halves!;
      const scored =
        half === '1H'
          ? r.isHome
            ? hs.h1Home
            : hs.h1Away
          : r.isHome
          ? hs.h2Home
          : hs.h2Away;
      const conceded =
        half === '1H'
          ? r.isHome
            ? hs.h1Away
            : hs.h1Home
          : r.isHome
          ? hs.h2Away
          : hs.h2Home;
      return {
        shortDate: r.shortDate,
        opponent: r.opponent,
        isHome: r.isHome,
        score: `${scored}-${conceded}`,
        scored,
        conceded,
        total: scored + conceded,
      };
    });
    const n = matches.length;
    const totalScored = matches.reduce((s, m) => s + m.scored, 0);
    const totalConceded = matches.reduce((s, m) => s + m.conceded, 0);
    return {
      gamesCount: n,
      totalScored,
      totalConceded,
      avgScored: avgNum(totalScored, n),
      avgConceded: avgNum(totalConceded, n),
      avgTotal: avgNum(totalScored + totalConceded, n),
      goalsScoredList: matches.map((m) => m.scored),
      matches,
    };
  };

  return {
    team: teamName,
    last10: summarizeWindow(rows.slice(0, 10)),
    last5: summarizeWindow(rows.slice(0, 5)),
    firstHalf5: summarizeHalf('1H'),
    secondHalf5: summarizeHalf('2H'),
  };
}

function buildFifaDetailedAnalysis(params: {
  leagueName: string;
  homeTeam: string;
  awayTeam: string;
  games: RawResultGame[];
  isTargetHome: (name: string) => boolean;
  isTargetAway: (name: string) => boolean;
}): FifaDetailedFormatAnalysis {
  const { leagueName, homeTeam, awayTeam, games, isTargetHome, isTargetAway } = params;
  const fmtInfo = detectFifaFormat(leagueName);
  const sorted = [...games].sort((a, b) => (b.dateStart || 0) - (a.dateStart || 0));

  const home = buildTeamGoalBreakdown(homeTeam, sorted, isTargetHome);
  const away = buildTeamGoalBreakdown(awayTeam, sorted, isTargetAway);

  const hasAnyHalfData =
    fmtInfo.hasHalves &&
    (home.firstHalf5.gamesCount > 0 || away.firstHalf5.gamesCount > 0);

  const avgTotal10Combined = avgNum(
    home.last10.avgTotal + away.last10.avgTotal,
    (home.last10.gamesCount > 0 ? 1 : 0) + (away.last10.gamesCount > 0 ? 1 : 0)
  );
  const avgTotal5Combined = avgNum(
    home.last5.avgTotal + away.last5.avgTotal,
    (home.last5.gamesCount > 0 ? 1 : 0) + (away.last5.gamesCount > 0 ? 1 : 0)
  );

  // Weighted attack vs defense projection (55% recent 5 games, 45% last 10 games)
  const hScoredBlend =
    home.last5.gamesCount > 0 && home.last10.gamesCount > 0
      ? home.last5.avgScored * 0.55 + home.last10.avgScored * 0.45
      : home.last5.avgScored || home.last10.avgScored;
  const hConcededBlend =
    home.last5.gamesCount > 0 && home.last10.gamesCount > 0
      ? home.last5.avgConceded * 0.55 + home.last10.avgConceded * 0.45
      : home.last5.avgConceded || home.last10.avgConceded;
  const aScoredBlend =
    away.last5.gamesCount > 0 && away.last10.gamesCount > 0
      ? away.last5.avgScored * 0.55 + away.last10.avgScored * 0.45
      : away.last5.avgScored || away.last10.avgScored;
  const aConcededBlend =
    away.last5.gamesCount > 0 && away.last10.gamesCount > 0
      ? away.last5.avgConceded * 0.55 + away.last10.avgConceded * 0.45
      : away.last5.avgConceded || away.last10.avgConceded;

  const expectedHomeGoals = Number(((hScoredBlend + aConcededBlend) / 2).toFixed(2));
  const expectedAwayGoals = Number(((aScoredBlend + hConcededBlend) / 2).toFixed(2));
  const expectedTotalGoals = Number((expectedHomeGoals + expectedAwayGoals).toFixed(2));

  let expectedFirstHalfGoals: number | null = null;
  let expectedSecondHalfGoals: number | null = null;
  let strongestHalf: FifaDetailedFormatAnalysis['strongestHalf'] = 'single';

  if (hasAnyHalfData) {
    const h1Denom =
      (home.firstHalf5.gamesCount > 0 ? 1 : 0) + (away.firstHalf5.gamesCount > 0 ? 1 : 0);
    const h2Denom =
      (home.secondHalf5.gamesCount > 0 ? 1 : 0) + (away.secondHalf5.gamesCount > 0 ? 1 : 0);
    if (h1Denom > 0) {
      expectedFirstHalfGoals = avgNum(
        home.firstHalf5.avgTotal + away.firstHalf5.avgTotal,
        h1Denom
      );
    }
    if (h2Denom > 0) {
      expectedSecondHalfGoals = avgNum(
        home.secondHalf5.avgTotal + away.secondHalf5.avgTotal,
        h2Denom
      );
    }
    if (expectedFirstHalfGoals !== null && expectedSecondHalfGoals !== null) {
      const diff = expectedFirstHalfGoals - expectedSecondHalfGoals;
      if (diff >= 0.45) strongestHalf = '1H';
      else if (diff <= -0.45) strongestHalf = '2H';
      else strongestHalf = 'balanced';
    }
  }

  let firstHalfDeep: FifaFirstHalfDeepAnalysis | null = null;
  if (fmtInfo.hasHalves) {
    firstHalfDeep = buildFifaFirstHalfDeepAnalysis({
      format: fmtInfo.format,
      formatLabel: fmtInfo.formatLabel,
      homeTeam,
      awayTeam,
      home,
      away,
      expectedHomeGoals,
      expectedAwayGoals,
      expectedFirstHalfGoals,
      expectedSecondHalfGoals,
      strongestHalf,
      games: sorted,
      isTargetHome,
      isTargetAway,
    });
  }

  const analysisPoints: string[] = [];
  analysisPoints.push(
    `Format détecté : ${fmtInfo.formatLabel} · Total attendu estimé : ${expectedTotalGoals.toFixed(2)} buts (${homeTeam} ${expectedHomeGoals.toFixed(2)} vs ${awayTeam} ${expectedAwayGoals.toFixed(2)}).`
  );
  if (home.last10.gamesCount > 0 || away.last10.gamesCount > 0) {
    analysisPoints.push(
      `Rythme 10 derniers matchs : ${homeTeam} ${home.last10.avgScored} marqués / ${home.last10.avgConceded} encaissés (moy. ${home.last10.avgTotal}) · ${awayTeam} ${away.last10.avgScored} marqués / ${away.last10.avgConceded} encaissés (moy. ${away.last10.avgTotal}).`
    );
  }
  if (home.last5.gamesCount > 0 || away.last5.gamesCount > 0) {
    analysisPoints.push(
      `Forme récente (5 derniers) : ${homeTeam} ${home.last5.avgScored} marqués (BTTS ${home.last5.bttsCount}/${home.last5.gamesCount}) · ${awayTeam} ${away.last5.avgScored} marqués (BTTS ${away.last5.bttsCount}/${away.last5.gamesCount}).`
    );
  }
  if (hasAnyHalfData && expectedFirstHalfGoals !== null && expectedSecondHalfGoals !== null) {
    const halfLabel =
      strongestHalf === '1H'
        ? '1ère mi-temps plus prolifique'
        : strongestHalf === '2H'
        ? '2ème mi-temps plus prolifique'
        : 'rythme équilibré entre les deux mi-temps';
    analysisPoints.push(
      `1ère MT (5 derniers) : ${homeTeam} ${home.firstHalf5.avgScored} buts/MT · ${awayTeam} ${away.firstHalf5.avgScored} buts/MT (moy. combinée ${expectedFirstHalfGoals.toFixed(2)}).`
    );
    analysisPoints.push(
      `2ème MT (5 derniers) : ${homeTeam} ${home.secondHalf5.avgScored} buts/MT · ${awayTeam} ${away.secondHalf5.avgScored} buts/MT (moy. combinée ${expectedSecondHalfGoals.toFixed(2)} — ${halfLabel}).`
    );
  } else if (!fmtInfo.hasHalves) {
    analysisPoints.push(
      `Format ${fmtInfo.formatLabel} : rencontre jouée en une seule période (aucune mi-temps enregistrée sur 1xBet/MelBet).`
    );
  }

  return {
    format: fmtInfo.format,
    formatLabel: fmtInfo.formatLabel,
    leagueName,
    hasHalves: hasAnyHalfData,
    expectedTotalGoals,
    expectedHomeGoals,
    expectedAwayGoals,
    expectedFirstHalfGoals,
    expectedSecondHalfGoals,
    avgTotal10Combined,
    avgTotal5Combined,
    strongestHalf,
    home,
    away,
    firstHalfDeep,
    analysisPoints,
  };
}

function poissonProb(k: number, lambda: number): number {
  if (lambda <= 0) return k === 0 ? 1 : 0;
  let logFact = 0;
  for (let i = 2; i <= k; i += 1) logFact += Math.log(i);
  return Math.exp(k * Math.log(lambda) - lambda - logFact);
}

function round1(val: number): number {
  return Math.round(val * 10) / 10;
}

function clampLambda(val: number, format: FifaDetailedFormatAnalysis['format']): number {
  if (format === '3x3' || format === '4x4') {
    return Math.max(1.1, Math.min(7.8, val));
  }
  return Math.max(0.6, Math.min(5.5, val));
}

function buildFifaFirstHalfDeepAnalysis(params: {
  format: FifaDetailedFormatAnalysis['format'];
  formatLabel: string;
  homeTeam: string;
  awayTeam: string;
  home: FifaTeamGoalBreakdown;
  away: FifaTeamGoalBreakdown;
  expectedHomeGoals: number;
  expectedAwayGoals: number;
  expectedFirstHalfGoals: number | null;
  expectedSecondHalfGoals: number | null;
  strongestHalf: FifaDetailedFormatAnalysis['strongestHalf'];
  games: RawResultGame[];
  isTargetHome: (name: string) => boolean;
  isTargetAway: (name: string) => boolean;
}): FifaFirstHalfDeepAnalysis {
  const {
    format,
    formatLabel,
    homeTeam,
    awayTeam,
    home,
    away,
    expectedHomeGoals,
    expectedAwayGoals,
    expectedSecondHalfGoals,
    strongestHalf,
    games,
    isTargetHome,
    isTargetAway,
  } = params;

  const isSmallSided = format === '3x3' || format === '4x4';

  // Extract deeper 1st-half histories (strictly 10 last matches for 4x4/3x3, up to 12 otherwise)
  const maxTeam1HGames = isSmallSided ? 10 : 12;
  const extractTeam1H = (matcher: (n: string) => boolean) => {
    const list: Array<{ scored: number; conceded: number; shortDate: string }> = [];
    for (const g of games) {
      const isH = matcher(g.opp1);
      const isA = matcher(g.opp2);
      if (!isH && !isA) continue;
      const full = parseScorePair(g.scoreBase || g.scoreAdd);
      if (!full) continue;
      const hs = parseHalfScores(g.scoreAdd, full);
      if (!hs) continue;
      list.push({
        scored: isH ? hs.h1Home : hs.h1Away,
        conceded: isH ? hs.h1Away : hs.h1Home,
        shortDate: formatUnixDateTime(g.dateStart).short,
      });
      if (list.length >= maxTeam1HGames) break;
    }
    return list;
  };

  const home1HList = extractTeam1H(isTargetHome);
  const away1HList = extractTeam1H(isTargetAway);

  // Extract H2H 1st-half samples oriented to current (homeTeam, awayTeam)
  // FIFA 4x4 / 3x3 rule: strictly last 10 matches per team — NEVER use H2H!
  const h2h1HList: Array<{
    shortDate: string;
    homeTeam: string;
    awayTeam: string;
    homeGoals: number;
    awayGoals: number;
  }> = [];
  if (!isSmallSided) {
    for (const g of games) {
      const hMatchesOpp1 = isTargetHome(g.opp1) && isTargetAway(g.opp2);
      const hMatchesOpp2 = isTargetAway(g.opp1) && isTargetHome(g.opp2);
      if (!hMatchesOpp1 && !hMatchesOpp2) continue;
      const full = parseScorePair(g.scoreBase || g.scoreAdd);
      if (!full) continue;
      const hs = parseHalfScores(g.scoreAdd, full);
      if (!hs) continue;
      h2h1HList.push({
        shortDate: formatUnixDateTime(g.dateStart).short,
        homeTeam: g.opp1,
        awayTeam: g.opp2,
        homeGoals: hMatchesOpp1 ? hs.h1Home : hs.h1Away,
        awayGoals: hMatchesOpp1 ? hs.h1Away : hs.h1Home,
      });
      if (h2h1HList.length >= 6) break;
    }
  }

  // Weighted average helper (60% recent 5, 40% older games)
  const weightedAvg = (nums: number[]): number | null => {
    if (nums.length === 0) return null;
    if (nums.length <= 5) return nums.reduce((s, x) => s + x, 0) / nums.length;
    const r5 = nums.slice(0, 5);
    const older = nums.slice(5);
    const avg5 = r5.reduce((s, x) => s + x, 0) / r5.length;
    const avgOlder = older.reduce((s, x) => s + x, 0) / older.length;
    return avg5 * 0.6 + avgOlder * 0.4;
  };

  const hScored1H = weightedAvg(home1HList.map((r) => r.scored));
  const hConc1H = weightedAvg(home1HList.map((r) => r.conceded));
  const aScored1H = weightedAvg(away1HList.map((r) => r.scored));
  const aConc1H = weightedAvg(away1HList.map((r) => r.conceded));

  const fallbackHome1H =
    expectedHomeGoals > 0 ? expectedHomeGoals * 0.49 : isSmallSided ? 3.5 : 1.6;
  const fallbackAway1H =
    expectedAwayGoals > 0 ? expectedAwayGoals * 0.49 : isSmallSided ? 3.2 : 1.4;

  let lambdaH =
    hScored1H !== null && aConc1H !== null
      ? hScored1H * 0.55 + aConc1H * 0.45
      : hScored1H !== null
        ? hScored1H
        : aConc1H !== null
          ? aConc1H
          : fallbackHome1H;

  let lambdaA =
    aScored1H !== null && hConc1H !== null
      ? aScored1H * 0.55 + hConc1H * 0.45
      : aScored1H !== null
        ? aScored1H
        : hConc1H !== null
          ? hConc1H
          : fallbackAway1H;

  // Blend direct H2H 1st-half averages (15%–20%) when available
  if (h2h1HList.length > 0) {
    const h2hWeight = h2h1HList.length >= 3 ? 0.2 : 0.14;
    const h2hHomeAvg = h2h1HList.reduce((s, r) => s + r.homeGoals, 0) / h2h1HList.length;
    const h2hAwayAvg = h2h1HList.reduce((s, r) => s + r.awayGoals, 0) / h2h1HList.length;
    lambdaH = lambdaH * (1 - h2hWeight) + h2hHomeAvg * h2hWeight;
    lambdaA = lambdaA * (1 - h2hWeight) + h2hAwayAvg * h2hWeight;
  }

  lambdaH = Number(clampLambda(lambdaH, format).toFixed(2));
  lambdaA = Number(clampLambda(lambdaA, format).toFixed(2));
  const lambdaTotal = Number((lambdaH + lambdaA).toFixed(2));

  // Build empirical frequency map of exact 1H scorelines from H2H (weighted higher) + team 1H games
  const empiricalCounts = new Map<string, number>();
  let empiricalTotalWeight = 0;
  for (const r of h2h1HList) {
    const key = `${r.homeGoals}:${r.awayGoals}`;
    empiricalCounts.set(key, (empiricalCounts.get(key) ?? 0) + 2.0);
    empiricalTotalWeight += 2.0;
  }
  for (const r of home1HList) {
    const key = `${r.scored}:${r.conceded}`;
    empiricalCounts.set(key, (empiricalCounts.get(key) ?? 0) + 0.6);
    empiricalTotalWeight += 0.6;
  }
  for (const r of away1HList) {
    // Orient from home perspective: away conceded = home scored
    const key = `${r.conceded}:${r.scored}`;
    empiricalCounts.set(key, (empiricalCounts.get(key) ?? 0) + 0.6);
    empiricalTotalWeight += 0.6;
  }

  // Exact Poisson grid (0..10 x 0..10) blended lightly with empirical 1H frequency
  const maxGoals = 10;
  const grid: Array<{ h: number; a: number; prob: number }> = [];
  let sumPoisson = 0;
  const poissonMatrix: number[][] = [];
  for (let h = 0; h <= maxGoals; h += 1) {
    poissonMatrix[h] = [];
    const ph = poissonProb(h, lambdaH);
    for (let a = 0; a <= maxGoals; a += 1) {
      const p = ph * poissonProb(a, lambdaA);
      poissonMatrix[h][a] = p;
      sumPoisson += p;
    }
  }

  const empBlend = empiricalTotalWeight >= 5 ? 0.14 : empiricalTotalWeight > 0 ? 0.08 : 0;
  let totalBlended = 0;
  for (let h = 0; h <= maxGoals; h += 1) {
    for (let a = 0; a <= maxGoals; a += 1) {
      const pNorm = sumPoisson > 0 ? poissonMatrix[h][a] / sumPoisson : 0;
      const empKey = `${h}:${a}`;
      const empFreq =
        empiricalTotalWeight > 0 ? (empiricalCounts.get(empKey) ?? 0) / empiricalTotalWeight : 0;
      const blended = pNorm * (1 - empBlend) + empFreq * empBlend;
      grid.push({ h, a, prob: blended });
      totalBlended += blended;
    }
  }

  if (totalBlended > 0) {
    for (const cell of grid) cell.prob /= totalBlended;
  }

  // Compute exact 1H probabilities directly from calibrated grid
  let homeWinProb = 0;
  let drawProb = 0;
  let awayWinProb = 0;
  let bttsProb = 0;
  let both2Prob = 0;
  let both3Prob = 0;
  let both4Prob = 0;

  for (const cell of grid) {
    if (cell.h > cell.a) homeWinProb += cell.prob;
    else if (cell.h === cell.a) drawProb += cell.prob;
    else awayWinProb += cell.prob;
    if (cell.h >= 1 && cell.a >= 1) bttsProb += cell.prob;
    if (cell.h >= 2 && cell.a >= 2) both2Prob += cell.prob;
    if (cell.h >= 3 && cell.a >= 3) both3Prob += cell.prob;
    if (cell.h >= 4 && cell.a >= 4) both4Prob += cell.prob;
  }

  const homeWinFirstHalfPct = round1(homeWinProb * 100);
  const drawFirstHalfPct = round1(drawProb * 100);
  const awayWinFirstHalfPct = round1(Math.max(0, 100 - homeWinFirstHalfPct - drawFirstHalfPct));

  // Center dynamic Over/Under 1st-half lines around lambdaTotal
  const baseLine = Math.max(2, Math.floor(lambdaTotal));
  const candidateLineNums = Array.from(
    new Set([
      Math.max(2.5, baseLine - 1.5),
      Math.max(2.5, baseLine - 0.5),
      Math.max(2.5, baseLine + 0.5),
      Math.max(3.5, baseLine + 1.5),
    ])
  ).slice(0, 4);

  const overLines = candidateLineNums.map((line) => {
    const overP = grid.reduce((s, c) => (c.h + c.a > line ? s + c.prob : s), 0);
    const overPct = round1(overP * 100);
    return {
      line,
      overPct,
      underPct: round1(Math.max(0, 100 - overPct)),
    };
  });

  // Sort grid to pick the 2 BEST possible exact 1st-half scores.
  // In high-scoring FIFA 4x4 / 3x3, draws occur only ~12-16% of the time yet a symmetric
  // cell like 3-3 or 4-4 can edge out neighbors on a flat Poisson grid. Prefer the highest-
  // probability decisive scoreline when a win is strictly more likely than a draw.
  const sortedGrid = [...grid].sort((x, y) => y.prob - x.prob);
  const preferDecisive =
    isSmallSided && Math.max(homeWinFirstHalfPct, awayWinFirstHalfPct) > drawFirstHalfPct;
  const favoredSideIsHome = homeWinFirstHalfPct >= awayWinFirstHalfPct;
  const top1 =
    (preferDecisive
      ? sortedGrid.find((c) => (favoredSideIsHome ? c.h > c.a : c.a > c.h)) ??
        sortedGrid.find((c) => c.h !== c.a)
      : sortedGrid[0]) ??
    sortedGrid[0] ?? { h: Math.round(lambdaH), a: Math.round(lambdaA), prob: 0.08 };
  const top2 =
    (preferDecisive
      ? sortedGrid.find(
          (c) => !(c.h === top1.h && c.a === top1.a) && c.h !== c.a
        )
      : undefined) ??
    sortedGrid.find((c) => !(c.h === top1.h && c.a === top1.a)) ?? {
      h: top1.h,
      a: Math.max(0, top1.a - 1),
      prob: top1.prob * 0.85,
    };

  const describeScoreProfile = (h: number, a: number): string => {
    const tot = h + a;
    if (h === a) return tot >= 6 ? 'Duel explosif · Égalité à la pause' : 'Match serré · Nul à la MT';
    if (h > a) {
      return h - a >= 2
        ? `Pression forte · Avantage ${homeTeam}`
        : `Court avantage ${homeTeam} à la MT`;
    }
    return a - h >= 2
      ? `Démarrage canon · Avantage ${awayTeam}`
      : `Court avantage ${awayTeam} à la MT`;
  };

  const makeRationale = (h: number, a: number, rank: 1 | 2): string => {
    const empHits = h2h1HList.filter((r) => r.homeGoals === h && r.awayGoals === a).length;
    const baseTxt = `Projection 1ère MT : ${homeTeam} ${lambdaH.toFixed(1)} – ${lambdaA.toFixed(1)} ${awayTeam} (total moyen ${(
      lambdaH + lambdaA
    ).toFixed(1)} buts).`;
    if (empHits > 0) {
      return `${baseTxt} Ce score exact ${h}-${a} est déjà apparu ${empHits} fois sur les derniers H2H analysés.`;
    }
    if (rank === 1) {
      return `${baseTxt} Combinaison n°1 au croisement attaque/défense 1ère MT sur ${
        home1HList.length + away1HList.length
      } mi-temps réelles.`;
    }
    const diffDesc =
      h + a > top1.h + top1.a
        ? 'scénario plus ouvert (+1 but ou plus)'
        : h + a < top1.h + top1.a
          ? 'scénario légèrement plus fermé'
          : 'répartition inversée ou plus serrée';
    return `${baseTxt} Meilleure alternative exacte (${diffDesc}) à forte probabilité résiduelle.`;
  };

  const topTwoExactScores: FifaFirstHalfScoreCandidate[] = [
    {
      rank: 1,
      score: `${top1.h} - ${top1.a}`,
      homeGoals: top1.h,
      awayGoals: top1.a,
      totalGoals: top1.h + top1.a,
      probabilityPct: round1(top1.prob * 100),
      fairOdds: Number(Math.max(1.2, 1 / Math.max(0.01, top1.prob)).toFixed(2)),
      label: 'Score exact MT #1 · Principal',
      profile: describeScoreProfile(top1.h, top1.a),
      rationale: makeRationale(top1.h, top1.a, 1),
    },
    {
      rank: 2,
      score: `${top2.h} - ${top2.a}`,
      homeGoals: top2.h,
      awayGoals: top2.a,
      totalGoals: top2.h + top2.a,
      probabilityPct: round1(top2.prob * 100),
      fairOdds: Number(Math.max(1.2, 1 / Math.max(0.01, top2.prob)).toFixed(2)),
      label: 'Score exact MT #2 · Possible',
      profile: describeScoreProfile(top2.h, top2.a),
      rationale: makeRationale(top2.h, top2.a, 2),
    },
  ];

  const tempoLabel: FifaFirstHalfDeepAnalysis['tempoLabel'] = isSmallSided
    ? lambdaTotal >= 8.2
      ? 'Explosif'
      : lambdaTotal >= 6.4
        ? 'Très offensif'
        : lambdaTotal >= 4.8
          ? 'Équilibré'
          : 'Fermé'
    : lambdaTotal >= 3.2
      ? 'Explosif'
      : lambdaTotal >= 2.2
        ? 'Très offensif'
        : lambdaTotal >= 1.5
          ? 'Équilibré'
          : 'Fermé';

  // Build sharp actionable "Triques" / tactical keys for 1st Half
  const tricksAndTips: FifaFirstHalfTrickTip[] = [];

  tricksAndTips.push({
    id: 'ht-exact-duo',
    category: 'Score exact MT',
    title: 'Trique Duo Scores Exacts Mi-temps',
    pick: `${topTwoExactScores[0].score} (60%) + ${topTwoExactScores[1].score} (40%)`,
    confidencePct: Math.min(
      45,
      Math.round(topTwoExactScores[0].probabilityPct + topTwoExactScores[1].probabilityPct)
    ),
    explanation: `En ${formatLabel}, miser un seul score exact est très risqué. Couvrir les 2 scores exacts les plus probables (${topTwoExactScores[0].score} et ${topTwoExactScores[1].score}) représente ${(
      topTwoExactScores[0].probabilityPct + topTwoExactScores[1].probabilityPct
    ).toFixed(1)}% de probabilité cumulée avec des cotes élevées — mise unitaire réduite recommandée.`,
    riskTag: 'Agressif',
  });

  // Safest Over/Under 1st-half goals line (prefer strongest clear probability, favoring Over on ties)
  const bestOverCandidate =
    overLines
      .slice()
      .sort((a, b) => {
        const scoreA = Math.min(82, Math.max(a.overPct, a.underPct)) + (a.overPct >= a.underPct ? 2 : 0);
        const scoreB = Math.min(82, Math.max(b.overPct, b.underPct)) + (b.overPct >= b.underPct ? 2 : 0);
        return scoreB - scoreA;
      })[0] ?? overLines[0];
  if (bestOverCandidate) {
    const goOver = bestOverCandidate.overPct >= bestOverCandidate.underPct;
    const bestPct = goOver ? bestOverCandidate.overPct : bestOverCandidate.underPct;
    tricksAndTips.push({
      id: 'ht-total-line',
      category: 'Total buts MT',
      title: 'Option sécurité · Total buts 1ère MT',
      pick: `1ère MT : ${goOver ? 'Plus de' : 'Moins de'} ${bestOverCandidate.line} buts`,
      confidencePct: Math.round(bestPct),
      explanation: `Base statistique la plus propre avant de tenter un score exact : avec une moyenne attendue de ${lambdaTotal.toFixed(2)} buts en 1ère MT, cette ligne atteint ~${bestPct.toFixed(1)}% selon le modèle Poisson + historique réel.`,
      riskTag: bestPct >= 66 ? 'Prudent' : 'Équilibré',
    });
  }

  // Real 1xBet FIFA 1H "Chaque équipe marque X+ buts" market
  const eachCandidates = [
    { line: 2, pct: round1(both2Prob * 100) },
    { line: 3, pct: round1(both3Prob * 100) },
    { line: 4, pct: round1(both4Prob * 100) },
  ];
  const strongestEach =
    eachCandidates
      .slice()
      .sort((a, b) => Math.abs(a.pct - 72) - Math.abs(b.pct - 72))[0] ?? eachCandidates[0];
  const eachYes = strongestEach.pct >= 52;
  const eachConf = eachYes ? strongestEach.pct : round1(100 - strongestEach.pct);
  tricksAndTips.push({
    id: 'ht-each-team',
    category: 'Chaque équipe MT',
    title: 'Astuce 1xBet · Chaque équipe marque (MT)',
    pick: `1ère MT : Chaque équipe ${strongestEach.line}+ buts · ${eachYes ? 'Oui' : 'Non'}`,
    confidencePct: Math.round(eachConf),
    explanation: `Marché officiel très rentable sur ${formatLabel}. Probabilités réelles 1ère MT : 2+ (${(
      both2Prob * 100
    ).toFixed(0)}%) · 3+ (${(both3Prob * 100).toFixed(0)}%) · 4+ (${(both4Prob * 100).toFixed(0)}%).`,
    riskTag: eachConf >= 68 ? 'Prudent' : 'Équilibré',
  });

  // 1X2 / Double Chance 1H edge
  const edgeGap = Math.abs(homeWinFirstHalfPct - awayWinFirstHalfPct);
  if (edgeGap >= 14) {
    const leaderIsHome = homeWinFirstHalfPct > awayWinFirstHalfPct;
    const leaderName = leaderIsHome ? homeTeam : awayTeam;
    const dcPct = Math.round((leaderIsHome ? homeWinFirstHalfPct : awayWinFirstHalfPct) + drawFirstHalfPct);
    tricksAndTips.push({
      id: 'ht-1x2',
      category: 'Écart / 1X2 MT',
      title: 'Couverture Double Chance Mi-temps',
      pick: `${leaderIsHome ? '1X' : 'X2'} Mi-temps (${leaderName} ne perd pas la MT)`,
      confidencePct: Math.min(88, dcPct),
      explanation: `${leaderName} domine les entames de match (${(leaderIsHome
        ? homeWinFirstHalfPct
        : awayWinFirstHalfPct
      ).toFixed(1)}% de victoires MT vs ${(leaderIsHome
        ? awayWinFirstHalfPct
        : homeWinFirstHalfPct
      ).toFixed(1)}%). La Double Chance MT sécurise le scénario nul (${drawFirstHalfPct.toFixed(1)}%).`,
      riskTag: dcPct >= 70 ? 'Prudent' : 'Équilibré',
    });
  } else {
    tricksAndTips.push({
      id: 'ht-1x2-balanced',
      category: 'Écart / 1X2 MT',
      title: 'Trique Piège 1X2 à éviter',
      pick: 'Éviter le 1X2 MT sec · Privilégier les buts',
      confidencePct: 68,
      explanation: `Duel très équilibré en 1ère MT (${homeWinFirstHalfPct.toFixed(0)}% / ${drawFirstHalfPct.toFixed(0)}% / ${awayWinFirstHalfPct.toFixed(0)}%). Sur ${formatLabel}, l’issue sec à la pause varie fortement d’un tirage à l’autre.`,
      riskTag: 'Prudent',
    });
  }

  // Tempo & Bankroll management trick
  const tempoNote =
    strongestHalf === '1H'
      ? `Les données récentes montrent une 1ère MT PLUS prolifique que la 2ème MT (${lambdaTotal.toFixed(1)} vs ${expectedSecondHalfGoals?.toFixed(1) ?? '—'} buts).`
      : strongestHalf === '2H'
        ? `Attention : la 2ème MT est souvent plus ouverte (${expectedSecondHalfGoals?.toFixed(1) ?? '—'} buts) que la 1ère MT (${lambdaTotal.toFixed(1)} buts) — évitez de surjouer l’Over MT extrême.`
        : `Rythme stable entre 1ère MT (${lambdaTotal.toFixed(1)} buts) et 2ème MT (${expectedSecondHalfGoals?.toFixed(1) ?? '—'} buts).`;
  tricksAndTips.push({
    id: 'ht-risk-mgmt',
    category: 'Gestion risque',
    title: 'Discipline 4x4 / 3x3 & timing',
    pick: 'Mise max 1% par score exact · Ne jamais chasser',
    confidencePct: 80,
    explanation: `${tempoNote} Ne validez votre pari MT que lorsque les cotes 1xBet réelles dépassent la cote juste (${topTwoExactScores[0].fairOdds.toFixed(2)} pour ${topTwoExactScores[0].score}, ${topTwoExactScores[1].fairOdds.toFixed(2)} pour ${topTwoExactScores[1].score}).`,
    riskTag: 'Prudent',
  });

  const sampleGamesHome = home1HList.length || home.firstHalf5.gamesCount;
  const sampleGamesAway = away1HList.length || away.firstHalf5.gamesCount;
  const hasRealSamples = sampleGamesHome > 0 || sampleGamesAway > 0;

  return {
    expectedHomeFirstHalfGoals: lambdaH,
    expectedAwayFirstHalfGoals: lambdaA,
    expectedTotalFirstHalfGoals: lambdaTotal,
    sampleGamesHome,
    sampleGamesAway,
    h2hFirstHalfSampleCount: h2h1HList.length,
    h2hFirstHalfRecent: h2h1HList.slice(0, 5).map((r) => ({
      shortDate: r.shortDate,
      homeTeam: r.homeTeam,
      awayTeam: r.awayTeam,
      score: `${r.homeGoals}-${r.awayGoals}`,
      total: r.homeGoals + r.awayGoals,
    })),
    overLines,
    bttsFirstHalfPct: round1(bttsProb * 100),
    eachTeam2PlusPct: round1(both2Prob * 100),
    eachTeam3PlusPct: round1(both3Prob * 100),
    eachTeam4PlusPct: round1(both4Prob * 100),
    homeWinFirstHalfPct,
    drawFirstHalfPct,
    awayWinFirstHalfPct,
    tempoLabel,
    topTwoExactScores,
    tricksAndTips,
    summary: `1ère MT ${formatLabel} (${tempoLabel}) : projection ${lambdaH.toFixed(1)} - ${lambdaA.toFixed(1)} (${lambdaTotal.toFixed(1)} buts). Les 2 scores exacts mi-temps prioritaires sont ${topTwoExactScores[0].score} (${topTwoExactScores[0].probabilityPct.toFixed(1)}%) et ${topTwoExactScores[1].score} (${topTwoExactScores[1].probabilityPct.toFixed(1)}%).`,
    reliabilityNote: hasRealSamples
      ? isSmallSided
        ? `Basé uniquement sur les ${sampleGamesHome} derniers matchs 1ère MT de ${homeTeam} et ${sampleGamesAway} de ${awayTeam} (10 derniers matchs max, sans H2H · données officielles 1xBet / MelBet).`
        : `Basé sur ${sampleGamesHome} mi-temps réelles de ${homeTeam}, ${sampleGamesAway} de ${awayTeam}${
            h2h1HList.length > 0 ? ` et ${h2h1HList.length} H2H directs 1ère MT` : ''
          } (données officielles 1xBet / MelBet).`
      : `Estimation calibrée depuis la projection globale du format ${formatLabel} (scores MT détaillés en cours d’alimentation sur 1xBet).`,
  };
}

function formatUnixDateTime(unixSeconds?: number): { full: string; short: string } {
  if (!unixSeconds || !Number.isFinite(unixSeconds)) {
    return { full: '—', short: '—' };
  }
  const d = new Date(unixSeconds * 1000);
  const dd = String(d.getUTCDate()).padStart(2, '0');
  const mm = String(d.getUTCMonth() + 1).padStart(2, '0');
  const yyyy = d.getUTCFullYear();
  const hh = String(d.getUTCHours()).padStart(2, '0');
  const min = String(d.getUTCMinutes()).padStart(2, '0');
  return {
    full: `${dd}-${mm}-${yyyy} ${hh}:${min}`,
    short: `${dd}/${mm} ${hh}:${min}`,
  };
}

async function fetchJsonFromHost<T>(host: string, pathAndQuery: string, timeoutMs = 4000): Promise<T> {
  const res = await fetch(`${host}${pathAndQuery}`, {
    headers: {
      'User-Agent': UA,
      Accept: 'application/json',
      Referer: `${host}/`,
    },
    signal: AbortSignal.timeout(timeoutMs),
  });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return (await res.json()) as T;
}

async function fetchJsonWithHosts<T>(pathAndQuery: string, timeoutMs = 3800): Promise<T | null> {
  try {
    return await Promise.any(FIFA_HOSTS.slice(0, 2).map((h) => fetchJsonFromHost<T>(h, pathAndQuery, timeoutMs)));
  } catch {
    try {
      return await Promise.any(FIFA_HOSTS.slice(2).map((h) => fetchJsonFromHost<T>(h, pathAndQuery, timeoutMs + 500)));
    } catch {
      return null;
    }
  }
}

/** Fetch live/upcoming FIFA games merged from both 1xBet and MelBet mirrors */
async function fetchChampsForSports(sportIds: number[], dateFrom: number, dateTo: number): Promise<RawResultChamp[]> {
  const key = `${sportIds.join(',')}:${dateFrom}:${dateTo}`;
  const cached = champsCache.get(key);
  if (cached && cached.expiresAt > Date.now()) {
    return cached.items;
  }
  const existing = inFlightChamps.get(key);
  if (existing) return existing;

  const task = (async () => {
    const sportParam = sportIds.join(',');
    const [res1x, resMel] = await Promise.all([
      fetchJsonFromHost<{ items?: RawResultChamp[] }>(
        'https://1xbit.com',
        `/service-api/result/web/api/v2/champs?dateFrom=${dateFrom}&dateTo=${dateTo}&lng=fr&sportIds=${sportParam}`,
        2600
      ).catch(() => null),
      fetchJsonFromHost<{ items?: RawResultChamp[] }>(
        'https://melbet.org',
        `/service-api/result/web/api/v2/champs?dateFrom=${dateFrom}&dateTo=${dateTo}&lng=fr&sportIds=${sportParam}`,
        2600
      ).catch(() => null),
    ]);

    const byId = new Map<number, RawResultChamp>();
    for (const c of [...(res1x?.items || []), ...(resMel?.items || [])]) {
      if (!c || typeof c.id !== 'number') continue;
      const prev = byId.get(c.id);
      if (!prev || (c.gamesCount || 0) > (prev.gamesCount || 0)) {
        byId.set(c.id, c);
      }
    }

    const items = Array.from(byId.values());
    if (items.length > 0) {
      champsCache.set(key, { expiresAt: Date.now() + CHAMPS_CACHE_TTL_MS, items });
    }
    return items;
  })().finally(() => {
    inFlightChamps.delete(key);
  });

  inFlightChamps.set(key, task);
  return task;
}

async function fetchChampGamesWindow(
  champId: number,
  days = 2,
  fresh = false
): Promise<RawResultGame[]> {
  const key = `${champId}:${days}`;
  if (!fresh) {
    const cached = champGamesCache.get(key);
    if (cached && cached.expiresAt > Date.now()) {
      return cached.items;
    }
  }
  const existing = inFlightChampGames.get(key);
  if (existing) return existing;

  const task = (async () => {
    const nowDate = new Date();
    const todayUtcMidnight = Math.floor(
      Date.UTC(nowDate.getUTCFullYear(), nowDate.getUTCMonth(), nowDate.getUTCDate()) / 1000
    );

    const fetchDays = async (dayIndices: number[]) =>
      Promise.all(
        dayIndices.map(async (d) => {
          const df = todayUtcMidnight - d * 86400;
          const dt = df + 86400;
          const path = `/service-api/result/mobile/api/v2/games?dateFrom=${df}&dateTo=${dt}&lng=fr&champIds=${champId}`;
          const json = await fetchJsonWithHosts<{ items?: RawResultGame[] }>(path, 3800);
          return Array.isArray(json?.items) ? json.items : [];
        })
      );

    const primaryIndices = Array.from({ length: Math.min(2, days) }, (_, d) => d);
    const dayResults = await fetchDays(primaryIndices);
    const flatCount = dayResults.reduce((s, list) => s + list.length, 0);
    if (days > 2 && flatCount < 15) {
      const extraIndices = Array.from({ length: days - 2 }, (_, idx) => idx + 2);
      const extraResults = await fetchDays(extraIndices);
      dayResults.push(...extraResults);
    }

    const dedup = new Map<number, RawResultGame>();
    for (const list of dayResults) {
      for (const g of list) {
        if (!g || typeof g.id !== 'number') continue;
        if (!dedup.has(g.id)) {
          dedup.set(g.id, { ...g, champId });
        }
      }
    }

    const items = Array.from(dedup.values()).sort(
      (a, b) => (b.dateStart || 0) - (a.dateStart || 0)
    );
    if (items.length > 0) {
      champGamesCache.set(key, { expiresAt: Date.now() + CHAMP_GAMES_CACHE_TTL_MS, items });
    }
    return items;
  })().finally(() => {
    inFlightChampGames.delete(key);
  });

  inFlightChampGames.set(key, task);
  return task;
}

function leagueMatchScore(a: string, b: string): number {
  const na = norm(a);
  const nb = norm(b);
  if (!na || !nb) return 0;
  if (na === nb) return 100;
  if (na.includes(nb) || nb.includes(na)) return 85;
  const ta = na.split(' ').filter((w) => w.length >= 2);
  const tb = nb.split(' ').filter((w) => w.length >= 2);
  if (ta.length === 0 || tb.length === 0) return 0;
  let hits = 0;
  for (const x of ta) {
    if (tb.includes(x)) hits += 1;
  }
  return Math.round((hits / Math.max(ta.length, tb.length)) * 80);
}

function makeShortCode(teamName: string, used: Set<string>): string {
  const words = norm(teamName)
    .replace(/\b(club|fc|cf|sc|ac|as|de|la|el)\b/g, ' ')
    .trim()
    .split(/\s+/)
    .filter(Boolean);

  let base = '';
  if (words.length >= 2 && words[0] === 'manchester') {
    base = words[1].startsWith('city') ? 'MCI' : 'MUN';
  } else if (words.length >= 2 && words[0] === 'atletico') {
    base = 'ATM';
  } else if (words.length >= 2 && words[0] === 'real') {
    base = 'RMA';
  } else if (words.length >= 2 && words[0] === 'paris') {
    base = 'PSG';
  } else if (words.length >= 2 && words[0] === 'borussia') {
    base = 'BVB';
  } else if (words.length >= 1) {
    base = words[0].slice(0, 3).toUpperCase();
  }
  if (!base) base = 'EQP';

  let candidate = base;
  let idx = 2;
  while (used.has(candidate)) {
    candidate = `${base.slice(0, 2)}${idx}`;
    idx += 1;
  }
  used.add(candidate);
  return candidate;
}

function summarizeFifaMatchesToRow(
  base: FlashscoreStandingRow,
  matches: FlashscoreRecentMatch[]
): FlashscoreStandingRow {
  if (matches.length === 0) return { ...base };
  const mj = matches.length;
  const wins = matches.filter((m) => m.outcome === 'V').length;
  const draws = matches.filter((m) => m.outcome === 'N').length;
  const losses = matches.filter((m) => m.outcome === 'D').length;
  const goalsFor = matches.reduce((s, m) => s + (m.isHome ? m.homeGoals : m.awayGoals), 0);
  const goalsAgainst = matches.reduce((s, m) => s + (m.isHome ? m.awayGoals : m.homeGoals), 0);
  const pts = wins * 3 + draws;
  const form = matches
    .slice(0, 5)
    .map((m) => m.outcome)
    .join('');
  return {
    ...base,
    mj,
    wins,
    draws,
    losses,
    goalsFor,
    goalsAgainst,
    pts,
    form: form || base.form,
  };
}

function sortRows(rows: FlashscoreStandingRow[]): FlashscoreStandingRow[] {
  return [...rows]
    .sort((a, b) => {
      if (b.pts !== a.pts) return b.pts - a.pts;
      const gdA = a.goalsFor - a.goalsAgainst;
      const gdB = b.goalsFor - b.goalsAgainst;
      if (gdB !== gdA) return gdB - gdA;
      if (b.goalsFor !== a.goalsFor) return b.goalsFor - a.goalsFor;
      return a.team.localeCompare(b.team, 'fr');
    })
    .map((r, i) => ({ ...r, rank: i + 1 }));
}

function computeFifaStreaks(params: {
  homeTeam: string;
  awayTeam: string;
  homeRecent: FlashscoreRecentMatch[];
  awayRecent: FlashscoreRecentMatch[];
  h2h: FlashscoreH2HMatch[];
}): FlashscoreStreakItem[] {
  const streaks: FlashscoreStreakItem[] = [];

  const countLeading = (list: FlashscoreRecentMatch[], pred: (m: FlashscoreRecentMatch) => boolean): number => {
    let c = 0;
    for (const m of list) {
      if (pred(m)) c += 1;
      else break;
    }
    return c;
  };
  const myG = (m: FlashscoreRecentMatch) => (m.isHome ? m.homeGoals : m.awayGoals);

  const hw = countLeading(params.homeRecent, (m) => m.outcome === 'V');
  const hs = countLeading(params.homeRecent, (m) => myG(m) > 0);
  const hu = countLeading(params.homeRecent, (m) => m.outcome !== 'D');
  if (hw >= 3) {
    streaks.push({ value: hw, tone: 'home', title: `${params.homeTeam} reste sur ${hw} victoires FIFA de suite`, subtitle: 'Forme FIFA temps réel' });
  } else if (hs >= 3) {
    streaks.push({ value: hs, tone: 'home', title: `${params.homeTeam} marque depuis ${hs} matchs FIFA`, subtitle: 'Forme FIFA temps réel' });
  } else if (hu >= 3) {
    streaks.push({ value: hu, tone: 'home', title: `${params.homeTeam} invaincu depuis ${hu} matchs FIFA`, subtitle: 'Forme FIFA temps réel' });
  }

  const h2h5 = params.h2h.slice(0, 5);
  if (h2h5.length >= 3) {
    const btts = h2h5.filter((m) => m.homeGoals > 0 && m.awayGoals > 0).length;
    const o25 = h2h5.filter((m) => m.homeGoals + m.awayGoals >= 3).length;
    if (o25 >= Math.ceil(h2h5.length * 0.6)) {
      streaks.push({ value: o25, tone: 'h2h', title: `${o25} des ${h2h5.length} derniers H2H FIFA à +2.5 buts`, subtitle: 'Têtes-à-têtes FIFA' });
    } else if (btts >= Math.ceil(h2h5.length * 0.6)) {
      streaks.push({ value: btts, tone: 'h2h', title: `${btts} des ${h2h5.length} derniers H2H FIFA avec BTTS Oui`, subtitle: 'Têtes-à-têtes FIFA' });
    }
  }

  const aw = countLeading(params.awayRecent, (m) => m.outcome === 'V');
  const as = countLeading(params.awayRecent, (m) => myG(m) > 0);
  const au = countLeading(params.awayRecent, (m) => m.outcome !== 'D');
  if (aw >= 3) {
    streaks.push({ value: aw, tone: 'away', title: `${params.awayTeam} reste sur ${aw} victoires FIFA de suite`, subtitle: 'Forme FIFA temps réel' });
  } else if (as >= 3) {
    streaks.push({ value: as, tone: 'away', title: `${params.awayTeam} marque depuis ${as} matchs FIFA`, subtitle: 'Forme FIFA temps réel' });
  } else if (au >= 3) {
    streaks.push({ value: au, tone: 'away', title: `${params.awayTeam} invaincu depuis ${au} matchs FIFA`, subtitle: 'Forme FIFA temps réel' });
  }

  return streaks.slice(0, 4);
}

export async function fetchFifaVirtualMatchData(params: {
  homeTeam: string;
  awayTeam: string;
  homeTeamEn?: string;
  awayTeamEn?: string;
  league?: string;
  leagueId?: number;
  sportId?: number;
  sportName?: string;
  fresh?: boolean;
}): Promise<FlashscoreMatchData | null> {
  const key = `fifa:${params.sportId ?? 85}:${params.leagueId ?? norm(params.league || '')}:${norm(params.homeTeam)}:${norm(params.awayTeam)}`;
  if (!params.fresh) {
    const cached = fifaDataCache.get(key);
    if (cached && cached.expiresAt > Date.now()) {
      return cached.data;
    }
  }

  const existing = inFlightFifaMatch.get(key);
  if (existing) return existing;

  const task = computeFifaVirtualMatchData(key, params).finally(() => {
    inFlightFifaMatch.delete(key);
  });
  inFlightFifaMatch.set(key, task);
  return task;
}

async function computeFifaVirtualMatchData(
  key: string,
  params: {
    homeTeam: string;
    awayTeam: string;
    homeTeamEn?: string;
    awayTeamEn?: string;
    league?: string;
    leagueId?: number;
    sportId?: number;
    sportName?: string;
    fresh?: boolean;
  }
): Promise<FlashscoreMatchData | null> {

  const nowDate = new Date();
  const todayUtcMidnight = Math.floor(
    Date.UTC(nowDate.getUTCFullYear(), nowDate.getUTCMonth(), nowDate.getUTCDate()) / 1000
  );
  const sportIds = params.sportId === 276 ? [276, 85] : [85, 276];

  let targetChampId = typeof params.leagueId === 'number' && params.leagueId > 0 ? params.leagueId : 0;
  let resolvedLeagueName = (params.league || '').trim() || 'FIFA Virtuel';

  const allChamps = await fetchChampsForSports(
    sportIds,
    todayUtcMidnight - 86400,
    todayUtcMidnight + 86400
  );

  if (!targetChampId && allChamps.length > 0) {
    let bestChamp: RawResultChamp | null = null;
    let bestScore = 0;
    for (const c of allChamps) {
      const s = leagueMatchScore(resolvedLeagueName, c.name);
      if (s > bestScore) {
        bestScore = s;
        bestChamp = c;
      }
    }
    if (bestChamp && bestScore >= 40) {
      targetChampId = bestChamp.id;
      resolvedLeagueName = bestChamp.name || resolvedLeagueName;
    }
  } else if (targetChampId) {
    const found = allChamps.find((c) => c.id === targetChampId);
    if (found?.name) resolvedLeagueName = found.name;
  }

  let primaryGames: RawResultGame[] = targetChampId
    ? await fetchChampGamesWindow(targetChampId, 4, Boolean(params.fresh))
    : [];

  // If still empty or not a league match, gather top non-penalty FIFA champs to resolve teams cleanly
  let supplementalGames: RawResultGame[] = [];
  if (primaryGames.length === 0) {
    const candidateChamps = allChamps
      .filter((c) => !/penalty/i.test(c.name) || /penalty/i.test(resolvedLeagueName))
      .slice(0, 6);
    const lists = await Promise.all(candidateChamps.map((c) => fetchChampGamesWindow(c.id, 2, Boolean(params.fresh))));
    supplementalGames = lists.flat();
    // Pick champ containing both home & away if targetChampId wasn't found
    for (const c of candidateChamps) {
      const cg = supplementalGames.filter((g) => g.champId === c.id);
      const hasH = cg.some((g) => fifaTeamsMatch(g.opp1, params.homeTeam) || fifaTeamsMatch(g.opp2, params.homeTeam));
      const hasA = cg.some((g) => fifaTeamsMatch(g.opp1, params.awayTeam) || fifaTeamsMatch(g.opp2, params.awayTeam));
      if (hasH && hasA) {
        primaryGames = cg;
        targetChampId = c.id;
        resolvedLeagueName = c.name;
        break;
      }
    }
  }

  const poolGames = primaryGames.length > 0 ? primaryGames : supplementalGames;
  if (poolGames.length === 0) {
    return null;
  }

  const homeCandidates = Array.from(new Set([params.homeTeam, params.homeTeamEn].filter((s): s is string => Boolean(s && s.trim()))));
  const awayCandidates = Array.from(new Set([params.awayTeam, params.awayTeamEn].filter((s): s is string => Boolean(s && s.trim()))));

  const isTargetHome = (name: string) => homeCandidates.some((c) => fifaTeamsMatch(name, c));
  const isTargetAway = (name: string) => awayCandidates.some((c) => fifaTeamsMatch(name, c));

  // Build overall, home, away, form5/10/15 tables from primaryGames (tournament table)
  interface TeamAcc {
    name: string;
    logoUrl?: string;
    isHomeTeam: boolean;
    isAwayTeam: boolean;
    allMatches: FlashscoreRecentMatch[];
    homeMatches: FlashscoreRecentMatch[];
    awayMatches: FlashscoreRecentMatch[];
  }

  const teamAccMap = new Map<string, TeamAcc>();
  const ensureTeam = (rawName: string, logo?: string): TeamAcc => {
    const keyName = canonicalFifaTeam(rawName) || norm(rawName);
    let acc = teamAccMap.get(keyName);
    if (!acc) {
      acc = {
        name: rawName.trim(),
        logoUrl: logo,
        isHomeTeam: isTargetHome(rawName),
        isAwayTeam: isTargetAway(rawName),
        allMatches: [],
        homeMatches: [],
        awayMatches: [],
      };
      teamAccMap.set(keyName, acc);
    } else if (!acc.logoUrl && logo) {
      acc.logoUrl = logo;
    }
    return acc;
  };

  // Also track latest H2H cell scores for tournament cross-table
  const pairLatestScore = new Map<string, string>();

  const tableSource = primaryGames.length > 0 ? primaryGames : poolGames;
  for (const g of tableSource) {
    const score = parseScorePair(g.scoreBase || g.scoreAdd);
    if (!score) continue;

    const l1 = buildTeamLogoUrl(g.opp1Images);
    const l2 = buildTeamLogoUrl(g.opp2Images);
    const t1 = ensureTeam(g.opp1, l1);
    const t2 = ensureTeam(g.opp2, l2);
    const dates = formatUnixDateTime(g.dateStart);

    const out1: 'V' | 'N' | 'D' = score.home > score.away ? 'V' : score.home < score.away ? 'D' : 'N';
    const out2: 'V' | 'N' | 'D' = score.away > score.home ? 'V' : score.away < score.home ? 'D' : 'N';

    const rec1: FlashscoreRecentMatch = {
      date: dates.full,
      shortDate: dates.short,
      competition: g.champName || resolvedLeagueName,
      homeTeam: g.opp1,
      awayTeam: g.opp2,
      homeGoals: score.home,
      awayGoals: score.away,
      score: `${score.home} - ${score.away}`,
      outcome: out1,
      isHome: true,
    };
    const rec2: FlashscoreRecentMatch = {
      date: dates.full,
      shortDate: dates.short,
      competition: g.champName || resolvedLeagueName,
      homeTeam: g.opp1,
      awayTeam: g.opp2,
      homeGoals: score.home,
      awayGoals: score.away,
      score: `${score.home} - ${score.away}`,
      outcome: out2,
      isHome: false,
    };

    t1.allMatches.push(rec1);
    t1.homeMatches.push(rec1);
    t2.allMatches.push(rec2);
    t2.awayMatches.push(rec2);

    const k1 = canonicalFifaTeam(g.opp1);
    const k2 = canonicalFifaTeam(g.opp2);
    const pairKey = `${k1}::${k2}`;
    if (!pairLatestScore.has(pairKey)) {
      pairLatestScore.set(pairKey, `${score.home}:${score.away}`);
    }
    const revKey = `${k2}::${k1}`;
    if (!pairLatestScore.has(revKey)) {
      pairLatestScore.set(revKey, `${score.away}:${score.home}`);
    }
  }

  const allAccs = Array.from(teamAccMap.values());
  const overallRows = sortRows(
    allAccs.map((acc) =>
      summarizeFifaMatchesToRow(
        {
          rank: 0,
          team: acc.name,
          logoUrl: acc.logoUrl,
          mj: 0,
          goalsFor: 0,
          goalsAgainst: 0,
          pts: 0,
          isHomeTeam: acc.isHomeTeam || undefined,
          isAwayTeam: acc.isAwayTeam || undefined,
        },
        acc.allMatches
      )
    )
  );

  const homeStandingsRows = sortRows(
    allAccs.map((acc) =>
      summarizeFifaMatchesToRow(
        {
          rank: 0,
          team: acc.name,
          logoUrl: acc.logoUrl,
          mj: 0,
          goalsFor: 0,
          goalsAgainst: 0,
          pts: 0,
          isHomeTeam: acc.isHomeTeam || undefined,
          isAwayTeam: acc.isAwayTeam || undefined,
        },
        acc.homeMatches
      )
    )
  );

  const awayStandingsRows = sortRows(
    allAccs.map((acc) =>
      summarizeFifaMatchesToRow(
        {
          rank: 0,
          team: acc.name,
          logoUrl: acc.logoUrl,
          mj: 0,
          goalsFor: 0,
          goalsAgainst: 0,
          pts: 0,
          isHomeTeam: acc.isHomeTeam || undefined,
          isAwayTeam: acc.isAwayTeam || undefined,
        },
        acc.awayMatches
      )
    )
  );

  const buildWindowRows = (limit: number) =>
    sortRows(
      allAccs.map((acc) =>
        summarizeFifaMatchesToRow(
          {
            rank: 0,
            team: acc.name,
            logoUrl: acc.logoUrl,
            mj: 0,
            goalsFor: 0,
            goalsAgainst: 0,
            pts: 0,
            isHomeTeam: acc.isHomeTeam || undefined,
            isAwayTeam: acc.isAwayTeam || undefined,
          },
          acc.allMatches.slice(0, limit)
        )
      )
    );

  const form5Rows = buildWindowRows(5);
  const form10Rows = buildWindowRows(10);
  const form15Rows = buildWindowRows(15);

  const homeAcc = allAccs.find((a) => a.isHomeTeam);
  const awayAcc = allAccs.find((a) => a.isAwayTeam);

  // Extract 10 recent matches per target team (if < 10 in tournament, fallback across all FIFA champs)
  const extractTeamRecentFromGames = (
    games: RawResultGame[],
    matcher: (name: string) => boolean
  ): FlashscoreRecentMatch[] => {
    const out: FlashscoreRecentMatch[] = [];
    for (const g of games) {
      const m1 = matcher(g.opp1);
      const m2 = matcher(g.opp2);
      if (!m1 && !m2) continue;
      const score = parseScorePair(g.scoreBase || g.scoreAdd);
      if (!score) continue;
      const isHome = m1;
      const myG = isHome ? score.home : score.away;
      const oppG = isHome ? score.away : score.home;
      const outcome: 'V' | 'N' | 'D' = myG > oppG ? 'V' : myG < oppG ? 'D' : 'N';
      const dates = formatUnixDateTime(g.dateStart);
      out.push({
        date: dates.full,
        shortDate: dates.short,
        competition: g.champName || resolvedLeagueName,
        homeTeam: g.opp1,
        awayTeam: g.opp2,
        homeGoals: score.home,
        awayGoals: score.away,
        score: `${score.home} - ${score.away}`,
        outcome,
        isHome,
      });
      if (out.length >= 15) break;
    }
    return out;
  };

  let homeRecent = homeAcc ? homeAcc.allMatches.slice(0, 15) : extractTeamRecentFromGames(poolGames, isTargetHome);
  let awayRecent = awayAcc ? awayAcc.allMatches.slice(0, 15) : extractTeamRecentFromGames(poolGames, isTargetAway);

  // Extract 5+ H2H matches between the two FIFA clubs
  let h2hRaw = tableSource.filter(
    (g) =>
      (isTargetHome(g.opp1) && isTargetAway(g.opp2)) ||
      (isTargetAway(g.opp1) && isTargetHome(g.opp2))
  );

  // If fewer than 5 H2H in this tournament, supplement from other active FIFA leagues (excluding penalty shoots unless current is penalty)
  if (h2hRaw.length < 5 && allChamps.length > 0) {
    const extraChamps = allChamps
      .filter((c) => c.id !== targetChampId && (/penalty/i.test(resolvedLeagueName) ? /penalty/i.test(c.name) : !/penalty/i.test(c.name)))
      .slice(0, 4);
    if (extraChamps.length > 0) {
      const extraLists = await Promise.all(extraChamps.map((c) => fetchChampGamesWindow(c.id, 2, false)));
      const extraGames = extraLists.flat();
      if (homeRecent.length < 10) {
        const moreH = extractTeamRecentFromGames(extraGames, isTargetHome);
        const seen = new Set(homeRecent.map((m) => `${m.date}|${m.homeTeam}|${m.awayTeam}`));
        for (const m of moreH) {
          if (!seen.has(`${m.date}|${m.homeTeam}|${m.awayTeam}`)) {
            homeRecent.push(m);
            if (homeRecent.length >= 15) break;
          }
        }
      }
      if (awayRecent.length < 10) {
        const moreA = extractTeamRecentFromGames(extraGames, isTargetAway);
        const seen = new Set(awayRecent.map((m) => `${m.date}|${m.homeTeam}|${m.awayTeam}`));
        for (const m of moreA) {
          if (!seen.has(`${m.date}|${m.homeTeam}|${m.awayTeam}`)) {
            awayRecent.push(m);
            if (awayRecent.length >= 15) break;
          }
        }
      }
      const extraH2H = extraGames.filter(
        (g) =>
          (isTargetHome(g.opp1) && isTargetAway(g.opp2)) ||
          (isTargetAway(g.opp1) && isTargetHome(g.opp2))
      );
      const seenIds = new Set(h2hRaw.map((g) => g.id));
      for (const g of extraH2H) {
        if (!seenIds.has(g.id)) {
          h2hRaw.push(g);
          seenIds.add(g.id);
        }
      }
      h2hRaw.sort((a, b) => (b.dateStart || 0) - (a.dateStart || 0));
    }
  }

  const headToHead: FlashscoreH2HMatch[] = h2hRaw
    .map((g) => {
      const score = parseScorePair(g.scoreBase || g.scoreAdd);
      if (!score) return null;
      let winner: 'home' | 'away' | 'draw' = 'draw';
      if (score.home !== score.away) {
        const winName = score.home > score.away ? g.opp1 : g.opp2;
        if (isTargetHome(winName)) winner = 'home';
        else if (isTargetAway(winName)) winner = 'away';
        else winner = score.home > score.away ? 'home' : 'away';
      }
      const badgeForHome: 'V' | 'N' | 'D' = winner === 'home' ? 'V' : winner === 'away' ? 'D' : 'N';
      const dates = formatUnixDateTime(g.dateStart);
      return {
        date: dates.full,
        shortDate: dates.short,
        competition: g.champName || resolvedLeagueName,
        homeTeam: g.opp1,
        awayTeam: g.opp2,
        homeGoals: score.home,
        awayGoals: score.away,
        score: `${score.home} - ${score.away}`,
        winner,
        badgeForHome,
        note: g.champName || resolvedLeagueName,
      };
    })
    .filter((x): x is FlashscoreH2HMatch => x !== null)
    .slice(0, 10);

  let homeSnapshot = overallRows.find((r) => r.isHomeTeam);
  let awaySnapshot = overallRows.find((r) => r.isAwayTeam);

  if (!homeSnapshot && homeRecent.length > 0) {
    homeSnapshot = summarizeFifaMatchesToRow(
      {
        rank: 0,
        team: params.homeTeam,
        mj: homeRecent.length,
        goalsFor: 0,
        goalsAgainst: 0,
        pts: 0,
        isHomeTeam: true,
      },
      homeRecent
    );
  }
  if (!awaySnapshot && awayRecent.length > 0) {
    awaySnapshot = summarizeFifaMatchesToRow(
      {
        rank: 0,
        team: params.awayTeam,
        mj: awayRecent.length,
        goalsFor: 0,
        goalsAgainst: 0,
        pts: 0,
        isAwayTeam: true,
      },
      awayRecent
    );
  }

  const calcFormPts = (list: FlashscoreRecentMatch[], n: number) =>
    list.slice(0, n).reduce((s, m) => s + (m.outcome === 'V' ? 3 : m.outcome === 'N' ? 1 : 0), 0);

  const homeForm5 = homeRecent.slice(0, 5).map((m) => m.outcome).join('-');
  const awayForm5 = awayRecent.slice(0, 5).map((m) => m.outcome).join('-');
  const homeForm10 = homeRecent.slice(0, 10).map((m) => m.outcome).join('-');
  const awayForm10 = awayRecent.slice(0, 10).map((m) => m.outcome).join('-');

  const isSmallSidedFmt = (() => {
    const f = detectFifaFormat(resolvedLeagueName).format;
    return f === '3x3' || f === '4x4';
  })();

  const h2h5 = isSmallSidedFmt ? [] : headToHead.slice(0, 5);
  const h2hTotals = {
    total: h2h5.length,
    homeWins: h2h5.filter((m) => m.winner === 'home').length,
    draws: h2h5.filter((m) => m.winner === 'draw').length,
    awayWins: h2h5.filter((m) => m.winner === 'away').length,
    bttsCount: h2h5.filter((m) => m.homeGoals > 0 && m.awayGoals > 0).length,
    over25Count: h2h5.filter((m) => m.homeGoals + m.awayGoals >= 3).length,
  };

  // Build MelBet-style Tournament Cross-Table (top 12 clubs + always home & away)
  const usedCodes = new Set<string>();
  const pickedForCross: FlashscoreStandingRow[] = [];
  for (const r of overallRows) {
    if (r.isHomeTeam || r.isAwayTeam || pickedForCross.length < 10) {
      if (!pickedForCross.some((x) => x.team === r.team)) {
        pickedForCross.push(r);
      }
    }
    if (pickedForCross.length >= 12) break;
  }

  const crossTeams: FifaTournamentCrossTableTeam[] = pickedForCross.map((r) => ({
    code: makeShortCode(r.team, usedCodes),
    name: r.team,
    logoUrl: r.logoUrl,
    isHomeTeam: r.isHomeTeam,
    isAwayTeam: r.isAwayTeam,
  }));

  const crossCells: Record<string, string | null> = {};
  for (let i = 0; i < crossTeams.length; i += 1) {
    for (let j = 0; j < crossTeams.length; j += 1) {
      if (i === j) {
        crossCells[`${i}:${j}`] = null;
        continue;
      }
      const ki = canonicalFifaTeam(crossTeams[i].name);
      const kj = canonicalFifaTeam(crossTeams[j].name);
      crossCells[`${i}:${j}`] = pairLatestScore.get(`${ki}::${kj}`) ?? null;
    }
  }

  const buildTeamStatSnap = (
    snap: FlashscoreStandingRow | undefined,
    recent: FlashscoreRecentMatch[],
    form5Str: string,
    form10Str: string,
    fallbackName: string
  ): FifaTeamStatSnapshot | undefined => {
    const mj = snap?.mj || recent.length;
    if (mj === 0) return undefined;
    const wins = snap?.wins ?? recent.filter((m) => m.outcome === 'V').length;
    const draws = snap?.draws ?? recent.filter((m) => m.outcome === 'N').length;
    const losses = snap?.losses ?? recent.filter((m) => m.outcome === 'D').length;
    const gf = snap?.goalsFor ?? recent.reduce((s, m) => s + (m.isHome ? m.homeGoals : m.awayGoals), 0);
    const ga = snap?.goalsAgainst ?? recent.reduce((s, m) => s + (m.isHome ? m.awayGoals : m.homeGoals), 0);
    const pts = snap?.pts ?? wins * 3 + draws;
    return {
      team: snap?.team || fallbackName,
      logoUrl: snap?.logoUrl,
      rank: snap?.rank || 0,
      mj,
      wins,
      draws,
      losses,
      pts,
      goalsFor: gf,
      goalsAgainst: ga,
      form5: form5Str,
      form10: form10Str,
      form10Pts: calcFormPts(recent, 10),
      form15Pts: calcFormPts(recent, 15),
      winRatePct: Math.round((wins / Math.max(1, mj)) * 100),
      avgGoalsFor: Number((gf / Math.max(1, mj)).toFixed(2)),
      avgGoalsAgainst: Number((ga / Math.max(1, mj)).toFixed(2)),
    };
  };

  const activeStreaks = computeFifaStreaks({
    homeTeam: params.homeTeam,
    awayTeam: params.awayTeam,
    homeRecent,
    awayRecent,
    h2h: isSmallSidedFmt ? [] : headToHead,
  });

  const fifaHomeStats = buildTeamStatSnap(homeSnapshot, homeRecent, homeForm5, homeForm10, params.homeTeam);
  const fifaAwayStats = buildTeamStatSnap(awaySnapshot, awayRecent, awayForm5, awayForm10, params.awayTeam);

  const fifaDetailedAnalysis = buildFifaDetailedAnalysis({
    leagueName: resolvedLeagueName,
    homeTeam: homeSnapshot?.team || params.homeTeam,
    awayTeam: awaySnapshot?.team || params.awayTeam,
    games: poolGames,
    isTargetHome,
    isTargetAway,
  });

  const result: FlashscoreMatchData & {
    providerLabel?: string;
    isFifaVirtual?: boolean;
    homeForm10?: string;
    awayForm10?: string;
    fifaTeamStats?: {
      home?: FifaTeamStatSnapshot;
      away?: FifaTeamStatSnapshot;
    };
    fifaDetailedAnalysis?: FifaDetailedFormatAnalysis;
    crossTable?: FifaTournamentCrossTable;
  } = {
    provider: 'Flashscore',
    providerLabel: '1xBet · MelBet FIFA Virtuel',
    isFifaVirtual: true,
    fsMatchId: String(targetChampId || 'fifa'),
    fsSportId: params.sportId ?? 85,
    leagueName: resolvedLeagueName,
    homeTeam: homeSnapshot?.team || params.homeTeam,
    awayTeam: awaySnapshot?.team || params.awayTeam,
    fetchedAtIso: new Date().toISOString(),
    homeRecentMatches: homeRecent.slice(0, 10),
    awayRecentMatches: awayRecent.slice(0, 10),
    homeForm5,
    awayForm5,
    homeForm10,
    awayForm10,
    homeForm10Pts: homeRecent.length > 0 ? calcFormPts(homeRecent, 10) : homeSnapshot?.pts ?? 0,
    awayForm10Pts: awayRecent.length > 0 ? calcFormPts(awayRecent, 10) : awaySnapshot?.pts ?? 0,
    homeForm15Pts: homeRecent.length > 0 ? calcFormPts(homeRecent, 15) : homeSnapshot?.pts ?? 0,
    awayForm15Pts: awayRecent.length > 0 ? calcFormPts(awayRecent, 15) : awaySnapshot?.pts ?? 0,
    headToHead: isSmallSidedFmt ? [] : headToHead.slice(0, 5),
    h2hTotals,
    activeStreaks,
    zonesLegend: [
      { label: 'Top 4 · Zone Champions FIFA', color: '#2563EB' },
      { label: 'Milieu de tableau FIFA', color: '#16A34A' },
    ],
    standings: {
      overall: overallRows,
      home: homeStandingsRows,
      away: awayStandingsRows,
      form5: form5Rows,
      form10: form10Rows,
      form15: form15Rows,
    },
    homeSnapshot,
    awaySnapshot,
    fifaTeamStats: {
      home: fifaHomeStats,
      away: fifaAwayStats,
    },
    fifaDetailedAnalysis,
    crossTable: crossTeams.length >= 3 ? {
      leagueName: resolvedLeagueName,
      teams: crossTeams,
      cells: crossCells,
    } : undefined,
  };

  fifaDataCache.set(key, {
    expiresAt: Date.now() + MATCH_DATA_CACHE_TTL_MS,
    data: result,
  });
  return result;
}
