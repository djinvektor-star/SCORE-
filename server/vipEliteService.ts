import { GoogleGenAI } from '@google/genai';
import { getGeminiApiKey } from './aiProviders.ts';
import { fetchOneXBetAvailableMarkets, type OneXBetAvailableMarkets } from './oneXBetMarketsService.ts';
import type { RawSportFixture } from './freeDailyPicksService.ts';
import { fetchFlashscoreMatchData } from './flashscoreService.ts';
import type {
  VipEliteDailyPackRecord,
  VipEliteFirstHalfZeroPick,
  VipEliteFlashscoreSummary,
  VipEliteHighExactScoreOption,
  VipEliteHighExactScorePick,
  VipEliteMultiSportPick,
  VipElitePickRecord,
  VipEliteSafePick,
  VipEliteSpecialStatPick,
  VipEliteSportId,
  VipEliteSportLabel,
  VipEliteStatPick,
} from './radarStore.ts';

export const VIP_ELITE_PACK_VERSION = 8;
export const VIP_ELITE_MAX_PICKS = 15;
export const VIP_ELITE_MIN_ODDS = 1.5;

export interface VerifiedOneXBetOption {
  optionKey: string;
  marketCategory: string;
  selection: string;
  odds: number;
  impliedProbPct: number;
  marketFamily?: string;
  periodLabel?: 'FT' | 'HT';
  statType?: 'corners' | 'yellow_cards' | 'shots_on_target' | 'fouls' | 'throw_ins';
  targetSide?: 'total' | 'home' | 'away';
  direction?: 'over' | 'under';
  line?: number;
  secondarySelection?: string;
  secondaryOdds?: number;
  secondaryProbability?: number;
}

interface PriorityCountryRule {
  country: string;
  countryCode: string;
  countryMatch: RegExp;
  div1Match: RegExp;
  div2Match: RegExp;
  excludeMatch?: RegExp;
}

const PRIORITY_COUNTRIES: PriorityCountryRule[] = [
  {
    country: 'Espagne',
    countryCode: 'ES',
    countryMatch: /\b(espagne|spain)\b/i,
    div1Match: /la\s*liga(?!\s*2)|\bprimera\s*divisi[oó]n\b/i,
    div2Match: /la\s*liga\s*2|\bsegunda\s*divisi[oó]n\b|hypermotion/i,
    excludeMatch: /rfef|tercera|juvenil|f[eé]m|women|reserve|u\d{2}|coupe|copa|super\s*coupe/i,
  },
  {
    country: 'Allemagne',
    countryCode: 'DE',
    countryMatch: /\b(allemagne|germany)\b/i,
    div1Match: /(?<!2\.\s*)(?<!2\s)\bbundesliga\b/i,
    div2Match: /\b2\.\s*bundesliga\b|\b2\s+bundesliga\b/i,
    excludeMatch: /3\.\s*liga|regionalliga|oberliga|frauen|women|f[eé]m|u\d{2}|coupe|cup|super\s*coupe/i,
  },
  {
    country: 'Portugal',
    countryCode: 'PT',
    countryMatch: /\bportugal\b/i,
    div1Match: /primeira\s*liga|liga\s*portugal(?!\s*2)/i,
    div2Match: /liga\s*portugal\s*2|segunda\s*liga|liga\s*pro\b/i,
    excludeMatch: /liga\s*3|campeonato\s*de\s*portugal|revelacao|u\d{2}|women|f[eé]m|futsal|coupe|cup/i,
  },
  {
    country: 'France',
    countryCode: 'FR',
    countryMatch: /\bfrance\b/i,
    div1Match: /\bligue\s*1\b/i,
    div2Match: /\bligue\s*2\b/i,
    excludeMatch: /national|f[eé]min|women|arkema|u\d{2}|r[eé]serve|gambardella|coupe/i,
  },
  {
    country: 'Italie',
    countryCode: 'IT',
    countryMatch: /\b(italie|italy)\b/i,
    div1Match: /\bserie\s*a\b/i,
    div2Match: /\bserie\s*b\b/i,
    excludeMatch: /serie\s*c|serie\s*d|primavera|femminile|women|f[eé]m|u\d{2}|coupe|coppa|super\s*coupe/i,
  },
  {
    country: 'Danemark',
    countryCode: 'DK',
    countryMatch: /\b(danemark|denmark)\b/i,
    div1Match: /\bsuperliga\b/i,
    div2Match: /\b1\.?\s*division\b|\b1st\s*division\b/i,
    excludeMatch: /2\.\s*division|3\.\s*division|women|kvinder|f[eé]m|u\d{2}|reserve|coupe|cup/i,
  },
  {
    country: 'Mali',
    countryCode: 'ML',
    countryMatch: /\bmali\b/i,
    div1Match: /premi[eè]re\s*division|ligue\s*1|championnat|mali/i,
    div2Match: /deuxi[eè]me\s*division|ligue\s*2/i,
    excludeMatch: /f[eé]m|women|u\d{2}/i,
  },
  {
    country: 'Norvège',
    countryCode: 'NO',
    countryMatch: /\b(norv[eè]ge|norway)\b/i,
    div1Match: /\beliteserien\b/i,
    div2Match: /obos[- ]?ligaen|\b1\.?\s*division\b|\b1st\s*division\b/i,
    excludeMatch: /2\.\s*division|3\.\s*division|toppserien|women|kvinner|f[eé]m|u\d{2}|coupe|cup/i,
  },
  {
    country: 'Turquie',
    countryCode: 'TR',
    countryMatch: /\b(turquie|turkey|t[uü]rkiye)\b/i,
    div1Match: /s[uü]per\s*lig|super\s*lig|premi[eè]re\s*ligue/i,
    div2Match: /\b1\.\s*lig\b|\b1st\s*lig\b/i,
    excludeMatch: /2\.\s*lig|3\.\s*lig|women|f[eé]m|u\d{2}|u19|reserve|coupe|cup/i,
  },
  {
    country: 'Pays-Bas',
    countryCode: 'NL',
    countryMatch: /\b(pays[- ]?bas|netherlands|holland)\b/i,
    div1Match: /\beredivisie\b/i,
    div2Match: /\beerste\s*divisie\b/i,
    excludeMatch: /vrouwen|women|f[eé]m|u\d{2}|tweede|derde|amateur|coupe|cup/i,
  },
  {
    country: 'Autriche',
    countryCode: 'AT',
    countryMatch: /\b(autriche|austria)\b/i,
    div1Match: /\bbundesliga\b/i,
    div2Match: /\b2\.\s*liga\b|\b2\s+liga\b/i,
    excludeMatch: /regionalliga|frauen|women|f[eé]m|u\d{2}|amateur|coupe|cup/i,
  },
  {
    country: 'Belgique',
    countryCode: 'BE',
    countryMatch: /\b(belgique|belgium)\b/i,
    div1Match: /(?<!challenger\s)(?:pro\s*league|jupiler|division\s*1a|\b1a\b|premi[eè]re\s*division(?!\s*b))/i,
    div2Match: /challenger\s*pro\s*league|division\s*1b|\b1b\b|premi[eè]re\s*division\s*b|deuxi[eè]me\s*division/i,
    excludeMatch: /nationale\s*1|amateur|women|f[eé]m|u\d{2}|reserve|coupe|cup|super\s*coupe/i,
  },
  {
    country: 'Brésil',
    countryCode: 'BR',
    countryMatch: /\b(br[eé]sil|brazil)\b/i,
    div1Match: /s[eé]rie\s*a\b|brasileir[aã]o(?!\s*s[eé]rie\s*b)/i,
    div2Match: /s[eé]rie\s*b\b/i,
    excludeMatch: /s[eé]rie\s*c|s[eé]rie\s*d|paulista|carioca|mineiro|gaucho|baiano|paranaense|catarinense|nordeste|copa|coupe|f[eé]m|women|u\d{2}|sub[- ]?\d{2}|reserve/i,
  },
  {
    country: 'Angleterre',
    countryCode: 'EN',
    countryMatch: /\b(angleterre|england)\b/i,
    div1Match: /(?<!southern\s)(?<!northern\s)(?<!isthmian\s)\bpremier\s*league\b/i,
    div2Match: /\bchampionship\b/i,
    excludeMatch: /league\s*one|league\s*two|ligue\s*1|ligue\s*2|national\s*league|southern|northern|isthmian|trophy|fa\s*cup|efl\s*cup|carabao|u\d{2}|women|wsl|pl2|reserve|f[eé]m/i,
  },
  {
    country: 'Argentine',
    countryCode: 'AR',
    countryMatch: /\bargentin[ea]?\b/i,
    div1Match: /liga\s*profesional|primera\s*divisi[oó]n|copa\s*de\s*la\s*liga|torneo\s*betano/i,
    div2Match: /primera\s*nacional|primera\s*b\s*nacional/i,
    excludeMatch: /reserve|reserva|u\d{2}|f[eé]m|women|primera\s*c|primera\s*d|metropolitana/i,
  },
];

const EXACT_SCORE_HOSTS = [
  'https://1xbit.com',
  'https://melbet.org',
  'https://1xbet.ci',
] as const;

const EXACT_SCORE_UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36';

function isTurkeyLeague(league: string): boolean {
  return /\b(turquie|turkey|t[uü]rkiye|s[uü]per\s*lig)\b/i.test(league || '');
}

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

interface RealExactScoreMarketData {
  firstHalfUnder15Odd: number | null;
  highExactScores: Array<{ score: string; totalGoals: number; odds: number; impliedProb: number }>;
}

async function fetchGameZipRaw(id: number, isSubGames: boolean): Promise<{ GE?: RawZipGroup[]; SG?: RawZipSubGame[] } | null> {
  const subParam = isSubGames
    ? 'isSubGames=true&allEventsGroupSubGames=true&countevents=400'
    : 'isSubGames=false&countevents=300';
  const path = `/service-api/LineFeed/GetGameZip?id=${encodeURIComponent(
    String(id)
  )}&lng=fr&${subParam}&GroupEvents=true&grMode=4&marketType=1`;
  for (const host of EXACT_SCORE_HOSTS) {
    try {
      const res = await fetch(`${host}${path}`, {
        headers: { 'User-Agent': EXACT_SCORE_UA, Accept: 'application/json' },
        signal: AbortSignal.timeout(4000),
      });
      if (!res.ok) continue;
      const json = (await res.json()) as { Value?: { GE?: RawZipGroup[]; SG?: RawZipSubGame[] } };
      if (json?.Value && Array.isArray(json.Value.GE) && json.Value.GE.length > 0) {
        return json.Value;
      }
    } catch {
      // Try next mirror
    }
  }
  return null;
}

function decodeExactScoreP(rawP: number | undefined): { home: number; away: number; label: string } | null {
  const p = typeof rawP === 'number' && Number.isFinite(rawP) ? rawP : 0;
  if (p < 0 || p > 12) return null;
  const home = Math.floor(p + 1e-6);
  const away = Math.round((p - home) * 1000);
  if (home < 0 || away < 0 || home > 9 || away > 9) return null;
  return { home, away, label: `${home} - ${away}` };
}

function findEventsInGroup(ge: RawZipGroup[] | undefined, groupId: number): RawZipEvent[] {
  const grp = (ge ?? []).find((g) => g.G === groupId);
  if (!grp || !Array.isArray(grp.E)) return [];
  const flat: RawZipEvent[] = [];
  for (const col of grp.E) {
    if (!Array.isArray(col)) continue;
    for (const ev of col) {
      if (ev && typeof ev.C === 'number' && Number.isFinite(ev.C) && ev.C > 1.0) {
        flat.push(ev);
      }
    }
  }
  return flat;
}

function findOddInGroup(
  ge: RawZipGroup[] | undefined,
  groupId: number,
  t: number,
  p?: number
): number | null {
  const evs = findEventsInGroup(ge, groupId);
  const hit = evs.find(
    (e) =>
      e.T === t &&
      typeof e.C === 'number' &&
      e.C > 1.0 &&
      (p === undefined || Math.abs((e.P ?? 0) - p) < 0.01)
  );
  return hit?.C ?? null;
}

function extractBalancedTeamLines(
  ge: RawZipGroup[] | undefined,
  groupId: number,
  overT: number,
  underT: number
): StatLineCandidate[] {
  const evs = findEventsInGroup(ge, groupId);
  const map = new Map<number, { over?: number; under?: number }>();
  for (const ev of evs) {
    if (typeof ev.P !== 'number' || typeof ev.C !== 'number' || ev.C <= 1.05) continue;
    if (ev.T !== overT && ev.T !== underT) continue;
    const entry = map.get(ev.P) ?? {};
    if (ev.T === overT) entry.over = ev.C;
    if (ev.T === underT) entry.under = ev.C;
    map.set(ev.P, entry);
  }
  const list: StatLineCandidate[] = [];
  for (const [line, pair] of map.entries()) {
    if (pair.over && pair.under) {
      list.push({ line, overOdd: pair.over, underOdd: pair.under });
    }
  }
  return list.sort((a, b) => Math.abs(a.overOdd - a.underOdd) - Math.abs(b.overOdd - b.underOdd));
}

function selectDiverseOptionsForAi(options: VerifiedOneXBetOption[], maxTotal = 26): VerifiedOneXBetOption[] {
  const byFamily = new Map<string, VerifiedOneXBetOption[]>();
  for (const opt of options) {
    const fam = opt.marketFamily || opt.marketCategory || 'Autre';
    const arr = byFamily.get(fam) ?? [];
    arr.push(opt);
    byFamily.set(fam, arr);
  }
  // Within each family, prefer playable balanced odds (1.55..3.20) then implied probability
  for (const arr of byFamily.values()) {
    arr.sort((a, b) => {
      const score = (o: VerifiedOneXBetOption) => {
        let s = o.impliedProbPct;
        if (o.odds >= 1.55 && o.odds <= 2.35) s += 20;
        else if (o.odds > 2.35 && o.odds <= 3.6) s += 10;
        else if (o.odds > 6.5) s -= 15;
        return s;
      };
      return score(b) - score(a);
    });
  }
  const out: VerifiedOneXBetOption[] = [];
  const familyKeys = Array.from(byFamily.keys());
  let round = 0;
  while (out.length < maxTotal && round < 5) {
    let added = false;
    for (const fam of familyKeys) {
      const arr = byFamily.get(fam)!;
      if (round < arr.length) {
        out.push(arr[round]);
        added = true;
        if (out.length >= maxTotal) break;
      }
    }
    if (!added) break;
    round++;
  }
  return out;
}

async function extractAll1xBetOptionsFromZip(
  matchId: number,
  home: string,
  away: string
): Promise<{ zipAvailable: boolean; options: VerifiedOneXBetOption[] }> {
  const mainZip = await fetchGameZipRaw(matchId, true);
  if (!mainZip || !Array.isArray(mainZip.GE) || mainZip.GE.length === 0) {
    return { zipAvailable: false, options: [] };
  }

  const sg = Array.isArray(mainZip.SG) ? mainZip.SG : [];
  const htSub = sg.find((s) => {
    const pn = (s?.PN || '').trim();
    const tg = (s?.TG || '').trim();
    if (tg && /corner|carton|yellow|faute|foul|touche|hors[- ]?jeu|tirs|shot/i.test(tg)) return false;
    return /1[èe]re\s*mi[- ]?temps|1st\s*half|1re\s*mi[- ]?temps|1re\s*mt/i.test(`${pn} ${tg}`);
  });
  const cornersSub = sg.find((s) => {
    const pn = (s?.PN || '').trim();
    const tg = (s?.TG || '').trim();
    if (pn && /mi[- ]?temps|half|period/i.test(pn)) return false;
    if (s?.P === 1 || s?.P === 2) return false;
    return /^corners?$/i.test(tg);
  });
  const cardsSub = sg.find((s) => {
    const pn = (s?.PN || '').trim();
    const tg = (s?.TG || '').trim();
    if (pn && /mi[- ]?temps|half|period/i.test(pn)) return false;
    if (s?.P === 1 || s?.P === 2) return false;
    return /cartons?\s*jaunes?|yellow\s*cards?/i.test(tg);
  });
  const sotFtSub = sg.find((s) => {
    const pn = (s?.PN || '').trim();
    const tg = (s?.TG || '').trim();
    if (pn && /mi[- ]?temps|half|period/i.test(pn)) return false;
    if (s?.P === 1 || s?.P === 2) return false;
    return /tirs?\s*cadr|shots?\s*on\s*target/i.test(tg);
  });
  const sotHtSub = sg.find((s) => {
    const pn = (s?.PN || '').trim();
    const tg = (s?.TG || '').trim();
    const isSot = /tirs?\s*cadr|shots?\s*on\s*target/i.test(tg);
    const isHt = /1[èe]re\s*mi[- ]?temps|1st\s*half|1re\s*mi[- ]?temps|1re\s*mt/i.test(pn);
    return isSot && isHt;
  });
  const foulsFtSub = sg.find((s) => {
    const pn = (s?.PN || '').trim();
    const tg = (s?.TG || '').trim();
    if (pn && /mi[- ]?temps|half|period/i.test(pn)) return false;
    if (s?.P === 1 || s?.P === 2) return false;
    return /^fautes?$|^fouls?$/i.test(tg);
  });
  const foulsHtSub = sg.find((s) => {
    const pn = (s?.PN || '').trim();
    const tg = (s?.TG || '').trim();
    const isFouls = /^fautes?$|^fouls?$/i.test(tg);
    const isHt = /1[èe]re\s*mi[- ]?temps|1st\s*half|1re\s*mi[- ]?temps|1re\s*mt/i.test(pn);
    return isFouls && isHt;
  });
  const throwsFtSub = sg.find((s) => {
    const pn = (s?.PN || '').trim();
    const tg = (s?.TG || '').trim();
    if (pn && /mi[- ]?temps|half|period/i.test(pn)) return false;
    if (s?.P === 1 || s?.P === 2) return false;
    return /^touches?$|^throw[- ]?ins?$/i.test(tg);
  });
  const throwsHtSub = sg.find((s) => {
    const pn = (s?.PN || '').trim();
    const tg = (s?.TG || '').trim();
    const isThrows = /^touches?$|^throw[- ]?ins?$/i.test(tg);
    const isHt = /1[èe]re\s*mi[- ]?temps|1st\s*half|1re\s*mi[- ]?temps|1re\s*mt/i.test(pn);
    return isThrows && isHt;
  });

  const [htZip, cornersZip, cardsZip, sotFtZip, sotHtZip, foulsFtZip, foulsHtZip, throwsFtZip, throwsHtZip] =
    await Promise.all([
      htSub?.I ? fetchGameZipRaw(htSub.I, false).catch(() => null) : Promise.resolve(null),
      cornersSub?.I ? fetchGameZipRaw(cornersSub.I, false).catch(() => null) : Promise.resolve(null),
      cardsSub?.I ? fetchGameZipRaw(cardsSub.I, false).catch(() => null) : Promise.resolve(null),
      sotFtSub?.I ? fetchGameZipRaw(sotFtSub.I, false).catch(() => null) : Promise.resolve(null),
      sotHtSub?.I ? fetchGameZipRaw(sotHtSub.I, false).catch(() => null) : Promise.resolve(null),
      foulsFtSub?.I ? fetchGameZipRaw(foulsFtSub.I, false).catch(() => null) : Promise.resolve(null),
      foulsHtSub?.I ? fetchGameZipRaw(foulsHtSub.I, false).catch(() => null) : Promise.resolve(null),
      throwsFtSub?.I ? fetchGameZipRaw(throwsFtSub.I, false).catch(() => null) : Promise.resolve(null),
      throwsHtSub?.I ? fetchGameZipRaw(throwsHtSub.I, false).catch(() => null) : Promise.resolve(null),
    ]);

  const options: VerifiedOneXBetOption[] = [];
  const seenKeys = new Set<string>();
  const pushOpt = (opt: VerifiedOneXBetOption) => {
    if (!Number.isFinite(opt.odds) || opt.odds < VIP_ELITE_MIN_ODDS || opt.odds > 15.0) return;
    if (seenKeys.has(opt.optionKey)) return;
    seenKeys.add(opt.optionKey);
    options.push({
      ...opt,
      odds: roundOdd(opt.odds),
      impliedProbPct: Math.max(6, Math.min(88, Math.round(opt.impliedProbPct))),
    });
  };

  const ge = mainZip.GE;

  // 1) 1X2 (G=1)
  const w1 = findOddInGroup(ge, 1, 1);
  const draw = findOddInGroup(ge, 1, 2);
  const w2 = findOddInGroup(ge, 1, 3);
  const sum1x2 = (w1 ? 1 / w1 : 0) + (draw ? 1 / draw : 0) + (w2 ? 1 / w2 : 0);
  if (w1) {
    pushOpt({
      optionKey: '1X2_1',
      marketCategory: '1X2',
      marketFamily: '1X2',
      periodLabel: 'FT',
      selection: `Victoire ${home}`,
      odds: w1,
      impliedProbPct: sum1x2 > 0 ? ((1 / w1) / sum1x2) * 100 : (1 / w1) * 94,
    });
  }
  if (draw) {
    pushOpt({
      optionKey: '1X2_X',
      marketCategory: '1X2',
      marketFamily: '1X2',
      periodLabel: 'FT',
      selection: 'Match nul',
      odds: draw,
      impliedProbPct: sum1x2 > 0 ? ((1 / draw) / sum1x2) * 100 : (1 / draw) * 94,
    });
  }
  if (w2) {
    pushOpt({
      optionKey: '1X2_2',
      marketCategory: '1X2',
      marketFamily: '1X2',
      periodLabel: 'FT',
      selection: `Victoire ${away}`,
      odds: w2,
      impliedProbPct: sum1x2 > 0 ? ((1 / w2) / sum1x2) * 100 : (1 / w2) * 94,
    });
  }

  // 2) Double Chance (G=8)
  const dc1X = findOddInGroup(ge, 8, 4);
  const dc12 = findOddInGroup(ge, 8, 5);
  const dcX2 = findOddInGroup(ge, 8, 6);
  if (dc1X) {
    pushOpt({
      optionKey: 'DC_1X',
      marketCategory: 'Double chance',
      marketFamily: 'Double chance',
      periodLabel: 'FT',
      selection: `1X (${home} ou Nul)`,
      odds: dc1X,
      impliedProbPct: (1 / dc1X) * 94,
    });
  }
  if (dc12) {
    pushOpt({
      optionKey: 'DC_12',
      marketCategory: 'Double chance',
      marketFamily: 'Double chance',
      periodLabel: 'FT',
      selection: `12 (${home} ou ${away})`,
      odds: dc12,
      impliedProbPct: (1 / dc12) * 94,
    });
  }
  if (dcX2) {
    pushOpt({
      optionKey: 'DC_X2',
      marketCategory: 'Double chance',
      marketFamily: 'Double chance',
      periodLabel: 'FT',
      selection: `X2 (Nul ou ${away})`,
      odds: dcX2,
      impliedProbPct: (1 / dcX2) * 94,
    });
  }

  // 3) Handicap (G=2)
  const hcpCandidates = findEventsInGroup(ge, 2)
    .filter(
      (e) =>
        (e.T === 7 || e.T === 8) &&
        typeof e.P === 'number' &&
        typeof e.C === 'number' &&
        e.C >= VIP_ELITE_MIN_ODDS &&
        e.C <= 4.0
    )
    .sort((a, b) => Math.abs((a.C ?? 2) - 1.85) - Math.abs((b.C ?? 2) - 1.85))
    .slice(0, 2);
  for (const hcp of hcpCandidates) {
    if (typeof hcp.P !== 'number' || typeof hcp.C !== 'number') continue;
    const team = hcp.T === 7 ? home : away;
    const sign = hcp.P > 0 ? `+${hcp.P}` : `${hcp.P}`;
    pushOpt({
      optionKey: `HCP_${hcp.T}_${hcp.P}`,
      marketCategory: 'Handicap',
      marketFamily: 'Handicap',
      periodLabel: 'FT',
      targetSide: hcp.T === 7 ? 'home' : 'away',
      line: hcp.P,
      selection: `${team} (${sign})`,
      odds: hcp.C,
      impliedProbPct: (1 / hcp.C) * 93,
    });
  }

  // 4) Total buts FT (G=17) — clean playable lines
  for (const line of [1.5, 2.5, 3.5]) {
    const ov = findOddInGroup(ge, 17, 9, line);
    const un = findOddInGroup(ge, 17, 10, line);
    if (ov) {
      pushOpt({
        optionKey: `OVER_${line}`,
        marketCategory: 'Total de buts',
        marketFamily: 'Total buts',
        periodLabel: 'FT',
        targetSide: 'total',
        direction: 'over',
        line,
        selection: `Plus de ${line} buts`,
        odds: ov,
        impliedProbPct: normalizePairProb(ov, un, 'a'),
      });
    }
    if (un) {
      pushOpt({
        optionKey: `UNDER_${line}`,
        marketCategory: 'Total de buts',
        marketFamily: 'Total buts',
        periodLabel: 'FT',
        targetSide: 'total',
        direction: 'under',
        line,
        selection: `Moins de ${line} buts`,
        odds: un,
        impliedProbPct: normalizePairProb(ov, un, 'b'),
      });
    }
  }

  // 5) BTTS Oui / Non (G=19)
  const bttsYes = findOddInGroup(ge, 19, 180);
  const bttsNo = findOddInGroup(ge, 19, 181);
  if (bttsYes) {
    pushOpt({
      optionKey: 'BTTS_YES',
      marketCategory: 'Les 2 équipes marquent',
      marketFamily: 'BTTS',
      periodLabel: 'FT',
      selection: 'Les 2 équipes marquent : Oui',
      odds: bttsYes,
      impliedProbPct: normalizePairProb(bttsYes, bttsNo, 'a'),
    });
  }
  if (bttsNo) {
    pushOpt({
      optionKey: 'BTTS_NO',
      marketCategory: 'Les 2 équipes marquent',
      marketFamily: 'BTTS',
      periodLabel: 'FT',
      selection: 'Les 2 équipes marquent : Non',
      odds: bttsNo,
      impliedProbPct: normalizePairProb(bttsYes, bttsNo, 'b'),
    });
  }

  // 6) 1ère Mi-temps · Total buts 0.5 & 1.5
  if (htZip?.GE) {
    for (const line of [0.5, 1.5]) {
      const ov = findOddInGroup(htZip.GE, 17, 9, line);
      const un = findOddInGroup(htZip.GE, 17, 10, line);
      if (ov) {
        pushOpt({
          optionKey: `HT_OVER_${line}`,
          marketCategory: '1ère mi-temps · Total buts',
          marketFamily: '1ère mi-temps',
          periodLabel: 'HT',
          targetSide: 'total',
          direction: 'over',
          line,
          selection: `1ère MT : Plus de ${line} buts`,
          odds: ov,
          impliedProbPct: normalizePairProb(ov, un, 'a'),
        });
      }
      if (un) {
        pushOpt({
          optionKey: `HT_UNDER_${line}`,
          marketCategory: '1ère mi-temps · Total buts',
          marketFamily: '1ère mi-temps',
          periodLabel: 'HT',
          targetSide: 'total',
          direction: 'under',
          line,
          selection: `1ère MT : Moins de ${line} buts`,
          odds: un,
          impliedProbPct: normalizePairProb(ov, un, 'b'),
        });
      }
    }
  }

  // 7) Score exact 2 confiance (G=136, T=731) — top 2 lowest-odd (highest-probability) scores with odds 1.50..12.0
  const exactScores = findEventsInGroup(ge, 136)
    .filter((e) => e.T === 731 && typeof e.C === 'number' && e.C >= VIP_ELITE_MIN_ODDS && e.C <= 12.0)
    .map((e) => ({ ev: e, decoded: decodeExactScoreP(e.P) }))
    .filter((x): x is { ev: RawZipEvent; decoded: { home: number; away: number; label: string } } => x.decoded !== null)
    .sort((a, b) => (a.ev.C ?? 99) - (b.ev.C ?? 99));
  const topUniqueScores: Array<{ home: number; away: number; label: string; odd: number; prob: number }> = [];
  const seenScores = new Set<string>();
  for (const item of exactScores) {
    if (topUniqueScores.length >= 2) break;
    if (seenScores.has(item.decoded.label)) continue;
    seenScores.add(item.decoded.label);
    const odd = item.ev.C!;
    topUniqueScores.push({
      home: item.decoded.home,
      away: item.decoded.away,
      label: item.decoded.label,
      odd: roundOdd(odd),
      prob: Math.max(8, Math.min(28, Math.round((1 / odd) * 90))),
    });
  }
  if (topUniqueScores.length >= 2) {
    const s1 = topUniqueScores[0];
    const s2 = topUniqueScores[1];
    pushOpt({
      optionKey: `EXACT2_${s1.home}_${s1.away}_${s2.home}_${s2.away}`,
      marketCategory: 'Score exact (2 confiance)',
      marketFamily: 'Score exact 2 confiance',
      periodLabel: 'FT',
      selection: s1.label,
      odds: s1.odd,
      secondarySelection: s2.label,
      secondaryOdds: s2.odd,
      secondaryProbability: s2.prob,
      impliedProbPct: Math.min(45, s1.prob + s2.prob),
    });
  } else if (topUniqueScores.length === 1) {
    const s1 = topUniqueScores[0];
    pushOpt({
      optionKey: `EXACT_${s1.home}_${s1.away}`,
      marketCategory: 'Score exact',
      marketFamily: 'Score exact',
      periodLabel: 'FT',
      selection: s1.label,
      odds: s1.odd,
      impliedProbPct: s1.prob,
    });
  }

  // 8) Équipe 1 / 2 & +1.5 / +2.5 buts (verified G=2663 / G=2665)
  for (const line of [1.5, 2.5]) {
    const hWinOver = findOddInGroup(ge, 2663, 197, line);
    if (hWinOver) {
      pushOpt({
        optionKey: `HOME_AND_OVER_${line}`,
        marketCategory: 'Résultat & Buts',
        marketFamily: 'Résultat & Buts',
        periodLabel: 'FT',
        targetSide: 'home',
        direction: 'over',
        line,
        selection: `${home} & Plus de ${line} buts`,
        odds: hWinOver,
        impliedProbPct: (1 / hWinOver) * 92,
      });
    }
    const aWinOver = findOddInGroup(ge, 2665, 192, line);
    if (aWinOver) {
      pushOpt({
        optionKey: `AWAY_AND_OVER_${line}`,
        marketCategory: 'Résultat & Buts',
        marketFamily: 'Résultat & Buts',
        periodLabel: 'FT',
        targetSide: 'away',
        direction: 'over',
        line,
        selection: `${away} & Plus de ${line} buts`,
        odds: aWinOver,
        impliedProbPct: (1 / aWinOver) * 92,
      });
    }
  }

  // 9) BTTS & +1.5 / +2.5 buts (verified G=2444 / G=2851)
  for (const line of [1.5, 2.5]) {
    const bttsYesOver = findOddInGroup(ge, 2444, 3523, line) ?? (line === 2.5 ? findOddInGroup(ge, 2851, 2837, 2.5) : null);
    if (bttsYesOver) {
      pushOpt({
        optionKey: `BTTS_YES_OVER_${line}`,
        marketCategory: 'BTTS & Buts',
        marketFamily: 'BTTS & Buts',
        periodLabel: 'FT',
        targetSide: 'total',
        direction: 'over',
        line,
        selection: `Les 2 équipes marquent : Oui & Plus de ${line} buts`,
        odds: bttsYesOver,
        impliedProbPct: (1 / bttsYesOver) * 92,
      });
    }
  }
  const bttsNoUnder25 = findOddInGroup(ge, 2851, 2840, 2.5);
  if (bttsNoUnder25) {
    pushOpt({
      optionKey: 'BTTS_NO_UNDER_2.5',
      marketCategory: 'BTTS & Buts',
      marketFamily: 'BTTS & Buts',
      periodLabel: 'FT',
      targetSide: 'total',
      direction: 'under',
      line: 2.5,
      selection: 'Les 2 équipes marquent : Non & Moins de 2.5 buts',
      odds: bttsNoUnder25,
      impliedProbPct: (1 / bttsNoUnder25) * 92,
    });
  }

  // 10) Corners FT (subgame TG='Corners')
  if (cornersZip?.GE) {
    const balanced = extractBalancedStatLines(cornersZip.GE).slice(0, 2);
    for (const ln of balanced) {
      pushOpt({
        optionKey: `CORNERS_OVER_${ln.line}`,
        marketCategory: 'Corners',
        marketFamily: 'Corners',
        periodLabel: 'FT',
        statType: 'corners',
        targetSide: 'total',
        direction: 'over',
        line: ln.line,
        selection: `Corners : Plus de ${ln.line}`,
        odds: ln.overOdd,
        impliedProbPct: normalizePairProb(ln.overOdd, ln.underOdd, 'a'),
      });
      pushOpt({
        optionKey: `CORNERS_UNDER_${ln.line}`,
        marketCategory: 'Corners',
        marketFamily: 'Corners',
        periodLabel: 'FT',
        statType: 'corners',
        targetSide: 'total',
        direction: 'under',
        line: ln.line,
        selection: `Corners : Moins de ${ln.line}`,
        odds: ln.underOdd,
        impliedProbPct: normalizePairProb(ln.overOdd, ln.underOdd, 'b'),
      });
    }
  }

  // 11) Cartons jaunes FT (subgame TG='Cartons jaunes')
  if (cardsZip?.GE) {
    const balanced = extractBalancedStatLines(cardsZip.GE).slice(0, 2);
    for (const ln of balanced) {
      pushOpt({
        optionKey: `YELLOW_OVER_${ln.line}`,
        marketCategory: 'Cartons jaunes',
        marketFamily: 'Cartons jaunes',
        periodLabel: 'FT',
        statType: 'yellow_cards',
        targetSide: 'total',
        direction: 'over',
        line: ln.line,
        selection: `Cartons jaunes : Plus de ${ln.line}`,
        odds: ln.overOdd,
        impliedProbPct: normalizePairProb(ln.overOdd, ln.underOdd, 'a'),
      });
      pushOpt({
        optionKey: `YELLOW_UNDER_${ln.line}`,
        marketCategory: 'Cartons jaunes',
        marketFamily: 'Cartons jaunes',
        periodLabel: 'FT',
        statType: 'yellow_cards',
        targetSide: 'total',
        direction: 'under',
        line: ln.line,
        selection: `Cartons jaunes : Moins de ${ln.line}`,
        odds: ln.underOdd,
        impliedProbPct: normalizePairProb(ln.overOdd, ln.underOdd, 'b'),
      });
    }
  }

  // 12) Tirs cadrés — FT (Total, Équipe 1 Plus, Équipe 2 Plus)
  if (sotFtZip?.GE) {
    const totalLines = extractBalancedStatLines(sotFtZip.GE).slice(0, 1);
    for (const ln of totalLines) {
      pushOpt({
        optionKey: `SOT_FT_OVER_${ln.line}`,
        marketCategory: 'Tirs cadrés',
        marketFamily: 'Tirs cadrés',
        periodLabel: 'FT',
        statType: 'shots_on_target',
        targetSide: 'total',
        direction: 'over',
        line: ln.line,
        selection: `Tirs cadrés : Plus de ${ln.line}`,
        odds: ln.overOdd,
        impliedProbPct: normalizePairProb(ln.overOdd, ln.underOdd, 'a'),
      });
      pushOpt({
        optionKey: `SOT_FT_UNDER_${ln.line}`,
        marketCategory: 'Tirs cadrés',
        marketFamily: 'Tirs cadrés',
        periodLabel: 'FT',
        statType: 'shots_on_target',
        targetSide: 'total',
        direction: 'under',
        line: ln.line,
        selection: `Tirs cadrés : Moins de ${ln.line}`,
        odds: ln.underOdd,
        impliedProbPct: normalizePairProb(ln.overOdd, ln.underOdd, 'b'),
      });
    }
    const homeSotLines = extractBalancedTeamLines(sotFtZip.GE, 15, 11, 12).slice(0, 1);
    for (const ln of homeSotLines) {
      pushOpt({
        optionKey: `SOT_FT_H_OVER_${ln.line}`,
        marketCategory: 'Tirs cadrés',
        marketFamily: 'Tirs cadrés',
        periodLabel: 'FT',
        statType: 'shots_on_target',
        targetSide: 'home',
        direction: 'over',
        line: ln.line,
        selection: `Tirs cadrés (${home}) : Plus de ${ln.line}`,
        odds: ln.overOdd,
        impliedProbPct: normalizePairProb(ln.overOdd, ln.underOdd, 'a'),
      });
    }
    const awaySotLines = extractBalancedTeamLines(sotFtZip.GE, 62, 13, 14).slice(0, 1);
    for (const ln of awaySotLines) {
      pushOpt({
        optionKey: `SOT_FT_A_OVER_${ln.line}`,
        marketCategory: 'Tirs cadrés',
        marketFamily: 'Tirs cadrés',
        periodLabel: 'FT',
        statType: 'shots_on_target',
        targetSide: 'away',
        direction: 'over',
        line: ln.line,
        selection: `Tirs cadrés (${away}) : Plus de ${ln.line}`,
        odds: ln.overOdd,
        impliedProbPct: normalizePairProb(ln.overOdd, ln.underOdd, 'a'),
      });
    }
  }

  // 13) Tirs cadrés — 1ère MT (Équipe 1 Moins, Équipe 2 Moins, Total)
  if (sotHtZip?.GE) {
    const htTotalLines = extractBalancedStatLines(sotHtZip.GE).slice(0, 1);
    for (const ln of htTotalLines) {
      pushOpt({
        optionKey: `SOT_HT_UNDER_${ln.line}`,
        marketCategory: '1ère MT · Tirs cadrés',
        marketFamily: 'Tirs cadrés',
        periodLabel: 'HT',
        statType: 'shots_on_target',
        targetSide: 'total',
        direction: 'under',
        line: ln.line,
        selection: `1ère MT · Tirs cadrés : Moins de ${ln.line}`,
        odds: ln.underOdd,
        impliedProbPct: normalizePairProb(ln.overOdd, ln.underOdd, 'b'),
      });
    }
    const htHomeLines = extractBalancedTeamLines(sotHtZip.GE, 15, 11, 12).slice(0, 1);
    for (const ln of htHomeLines) {
      pushOpt({
        optionKey: `SOT_HT_H_UNDER_${ln.line}`,
        marketCategory: '1ère MT · Tirs cadrés',
        marketFamily: 'Tirs cadrés',
        periodLabel: 'HT',
        statType: 'shots_on_target',
        targetSide: 'home',
        direction: 'under',
        line: ln.line,
        selection: `1ère MT · Tirs cadrés (${home}) : Moins de ${ln.line}`,
        odds: ln.underOdd,
        impliedProbPct: normalizePairProb(ln.overOdd, ln.underOdd, 'b'),
      });
    }
    const htAwayLines = extractBalancedTeamLines(sotHtZip.GE, 62, 13, 14).slice(0, 1);
    for (const ln of htAwayLines) {
      pushOpt({
        optionKey: `SOT_HT_A_UNDER_${ln.line}`,
        marketCategory: '1ère MT · Tirs cadrés',
        marketFamily: 'Tirs cadrés',
        periodLabel: 'HT',
        statType: 'shots_on_target',
        targetSide: 'away',
        direction: 'under',
        line: ln.line,
        selection: `1ère MT · Tirs cadrés (${away}) : Moins de ${ln.line}`,
        odds: ln.underOdd,
        impliedProbPct: normalizePairProb(ln.overOdd, ln.underOdd, 'b'),
      });
    }
  }

  // 14) Fautes — FT (Total, Équipe 1, Équipe 2) & 1ère MT (Total)
  if (foulsFtZip?.GE) {
    const totalLines = extractBalancedStatLines(foulsFtZip.GE).slice(0, 1);
    for (const ln of totalLines) {
      pushOpt({
        optionKey: `FOULS_FT_OVER_${ln.line}`,
        marketCategory: 'Fautes',
        marketFamily: 'Fautes',
        periodLabel: 'FT',
        statType: 'fouls',
        targetSide: 'total',
        direction: 'over',
        line: ln.line,
        selection: `Fautes : Plus de ${ln.line}`,
        odds: ln.overOdd,
        impliedProbPct: normalizePairProb(ln.overOdd, ln.underOdd, 'a'),
      });
      pushOpt({
        optionKey: `FOULS_FT_UNDER_${ln.line}`,
        marketCategory: 'Fautes',
        marketFamily: 'Fautes',
        periodLabel: 'FT',
        statType: 'fouls',
        targetSide: 'total',
        direction: 'under',
        line: ln.line,
        selection: `Fautes : Moins de ${ln.line}`,
        odds: ln.underOdd,
        impliedProbPct: normalizePairProb(ln.overOdd, ln.underOdd, 'b'),
      });
    }
    const homeFoulLines = extractBalancedTeamLines(foulsFtZip.GE, 15, 11, 12).slice(0, 1);
    for (const ln of homeFoulLines) {
      pushOpt({
        optionKey: `FOULS_FT_H_OVER_${ln.line}`,
        marketCategory: 'Fautes',
        marketFamily: 'Fautes',
        periodLabel: 'FT',
        statType: 'fouls',
        targetSide: 'home',
        direction: 'over',
        line: ln.line,
        selection: `Fautes (${home}) : Plus de ${ln.line}`,
        odds: ln.overOdd,
        impliedProbPct: normalizePairProb(ln.overOdd, ln.underOdd, 'a'),
      });
      pushOpt({
        optionKey: `FOULS_FT_H_UNDER_${ln.line}`,
        marketCategory: 'Fautes',
        marketFamily: 'Fautes',
        periodLabel: 'FT',
        statType: 'fouls',
        targetSide: 'home',
        direction: 'under',
        line: ln.line,
        selection: `Fautes (${home}) : Moins de ${ln.line}`,
        odds: ln.underOdd,
        impliedProbPct: normalizePairProb(ln.overOdd, ln.underOdd, 'b'),
      });
    }
    const awayFoulLines = extractBalancedTeamLines(foulsFtZip.GE, 62, 13, 14).slice(0, 1);
    for (const ln of awayFoulLines) {
      pushOpt({
        optionKey: `FOULS_FT_A_OVER_${ln.line}`,
        marketCategory: 'Fautes',
        marketFamily: 'Fautes',
        periodLabel: 'FT',
        statType: 'fouls',
        targetSide: 'away',
        direction: 'over',
        line: ln.line,
        selection: `Fautes (${away}) : Plus de ${ln.line}`,
        odds: ln.overOdd,
        impliedProbPct: normalizePairProb(ln.overOdd, ln.underOdd, 'a'),
      });
      pushOpt({
        optionKey: `FOULS_FT_A_UNDER_${ln.line}`,
        marketCategory: 'Fautes',
        marketFamily: 'Fautes',
        periodLabel: 'FT',
        statType: 'fouls',
        targetSide: 'away',
        direction: 'under',
        line: ln.line,
        selection: `Fautes (${away}) : Moins de ${ln.line}`,
        odds: ln.underOdd,
        impliedProbPct: normalizePairProb(ln.overOdd, ln.underOdd, 'b'),
      });
    }
  }
  if (foulsHtZip?.GE) {
    const htLines = extractBalancedStatLines(foulsHtZip.GE).slice(0, 1);
    for (const ln of htLines) {
      pushOpt({
        optionKey: `FOULS_HT_OVER_${ln.line}`,
        marketCategory: '1ère MT · Fautes',
        marketFamily: 'Fautes',
        periodLabel: 'HT',
        statType: 'fouls',
        targetSide: 'total',
        direction: 'over',
        line: ln.line,
        selection: `1ère MT · Fautes : Plus de ${ln.line}`,
        odds: ln.overOdd,
        impliedProbPct: normalizePairProb(ln.overOdd, ln.underOdd, 'a'),
      });
      pushOpt({
        optionKey: `FOULS_HT_UNDER_${ln.line}`,
        marketCategory: '1ère MT · Fautes',
        marketFamily: 'Fautes',
        periodLabel: 'HT',
        statType: 'fouls',
        targetSide: 'total',
        direction: 'under',
        line: ln.line,
        selection: `1ère MT · Fautes : Moins de ${ln.line}`,
        odds: ln.underOdd,
        impliedProbPct: normalizePairProb(ln.overOdd, ln.underOdd, 'b'),
      });
    }
  }

  // 15) Touches — FT (Total, Équipe 1, Équipe 2) & 1ère MT (Total)
  if (throwsFtZip?.GE) {
    const totalLines = extractBalancedStatLines(throwsFtZip.GE).slice(0, 1);
    for (const ln of totalLines) {
      pushOpt({
        optionKey: `THROWS_FT_OVER_${ln.line}`,
        marketCategory: 'Touches',
        marketFamily: 'Touches',
        periodLabel: 'FT',
        statType: 'throw_ins',
        targetSide: 'total',
        direction: 'over',
        line: ln.line,
        selection: `Touches : Plus de ${ln.line}`,
        odds: ln.overOdd,
        impliedProbPct: normalizePairProb(ln.overOdd, ln.underOdd, 'a'),
      });
      pushOpt({
        optionKey: `THROWS_FT_UNDER_${ln.line}`,
        marketCategory: 'Touches',
        marketFamily: 'Touches',
        periodLabel: 'FT',
        statType: 'throw_ins',
        targetSide: 'total',
        direction: 'under',
        line: ln.line,
        selection: `Touches : Moins de ${ln.line}`,
        odds: ln.underOdd,
        impliedProbPct: normalizePairProb(ln.overOdd, ln.underOdd, 'b'),
      });
    }
    const homeThrowLines = extractBalancedTeamLines(throwsFtZip.GE, 15, 11, 12).slice(0, 1);
    for (const ln of homeThrowLines) {
      pushOpt({
        optionKey: `THROWS_FT_H_OVER_${ln.line}`,
        marketCategory: 'Touches',
        marketFamily: 'Touches',
        periodLabel: 'FT',
        statType: 'throw_ins',
        targetSide: 'home',
        direction: 'over',
        line: ln.line,
        selection: `Touches (${home}) : Plus de ${ln.line}`,
        odds: ln.overOdd,
        impliedProbPct: normalizePairProb(ln.overOdd, ln.underOdd, 'a'),
      });
      pushOpt({
        optionKey: `THROWS_FT_H_UNDER_${ln.line}`,
        marketCategory: 'Touches',
        marketFamily: 'Touches',
        periodLabel: 'FT',
        statType: 'throw_ins',
        targetSide: 'home',
        direction: 'under',
        line: ln.line,
        selection: `Touches (${home}) : Moins de ${ln.line}`,
        odds: ln.underOdd,
        impliedProbPct: normalizePairProb(ln.overOdd, ln.underOdd, 'b'),
      });
    }
    const awayThrowLines = extractBalancedTeamLines(throwsFtZip.GE, 62, 13, 14).slice(0, 1);
    for (const ln of awayThrowLines) {
      pushOpt({
        optionKey: `THROWS_FT_A_OVER_${ln.line}`,
        marketCategory: 'Touches',
        marketFamily: 'Touches',
        periodLabel: 'FT',
        statType: 'throw_ins',
        targetSide: 'away',
        direction: 'over',
        line: ln.line,
        selection: `Touches (${away}) : Plus de ${ln.line}`,
        odds: ln.overOdd,
        impliedProbPct: normalizePairProb(ln.overOdd, ln.underOdd, 'a'),
      });
      pushOpt({
        optionKey: `THROWS_FT_A_UNDER_${ln.line}`,
        marketCategory: 'Touches',
        marketFamily: 'Touches',
        periodLabel: 'FT',
        statType: 'throw_ins',
        targetSide: 'away',
        direction: 'under',
        line: ln.line,
        selection: `Touches (${away}) : Moins de ${ln.line}`,
        odds: ln.underOdd,
        impliedProbPct: normalizePairProb(ln.overOdd, ln.underOdd, 'b'),
      });
    }
  }
  if (throwsHtZip?.GE) {
    const htLines = extractBalancedStatLines(throwsHtZip.GE).slice(0, 1);
    for (const ln of htLines) {
      pushOpt({
        optionKey: `THROWS_HT_OVER_${ln.line}`,
        marketCategory: '1ère MT · Touches',
        marketFamily: 'Touches',
        periodLabel: 'HT',
        statType: 'throw_ins',
        targetSide: 'total',
        direction: 'over',
        line: ln.line,
        selection: `1ère MT · Touches : Plus de ${ln.line}`,
        odds: ln.overOdd,
        impliedProbPct: normalizePairProb(ln.overOdd, ln.underOdd, 'a'),
      });
      pushOpt({
        optionKey: `THROWS_HT_UNDER_${ln.line}`,
        marketCategory: '1ère MT · Touches',
        marketFamily: 'Touches',
        periodLabel: 'HT',
        statType: 'throw_ins',
        targetSide: 'total',
        direction: 'under',
        line: ln.line,
        selection: `1ère MT · Touches : Moins de ${ln.line}`,
        odds: ln.underOdd,
        impliedProbPct: normalizePairProb(ln.overOdd, ln.underOdd, 'b'),
      });
    }
  }

  return { zipAvailable: true, options };
}

async function fetchRealExactScoresFrom1xBet(matchId: number): Promise<RealExactScoreMarketData> {
  const out: RealExactScoreMarketData = { firstHalfUnder15Odd: null, highExactScores: [] };
  const val = await fetchGameZipRaw(matchId, true);
  if (!val) return out;

  // 1) Full-time high exact scores from G=136, T=731 (P = home + away / 1000)
  const ft136 = (val.GE ?? []).find((g) => g.G === 136);
  if (ft136 && Array.isArray(ft136.E)) {
    const seen = new Set<string>();
    for (const col of ft136.E) {
      if (!Array.isArray(col)) continue;
      for (const ev of col) {
        if (ev?.T !== 731 || typeof ev.C !== 'number' || ev.C < 4.5 || ev.C > 35) continue;
        const decoded = decodeExactScoreP(ev.P);
        if (!decoded) continue;
        const totalGoals = decoded.home + decoded.away;
        // Strictly "Score Élevé": >= 3 total goals (e.g., 2-1, 3-0, 3-1, 2-2, 3-2, 1-2, 1-3, 4-1...)
        if (totalGoals < 3 || totalGoals > 6) continue;
        if (seen.has(decoded.label)) continue;
        seen.add(decoded.label);
        out.highExactScores.push({
          score: decoded.label,
          totalGoals,
          odds: roundOdd(ev.C),
          impliedProb: Math.max(4, Math.min(28, Math.round((1 / ev.C) * 90))),
        });
      }
    }
    out.highExactScores.sort((a, b) => a.odds - b.odds);
  }

  // 2) First-half Under 1.5 goals odd (1ère MT · Moins de 1.5 buts) from 1ère mi-temps subgame
  const sg = Array.isArray(val.SG) ? val.SG : [];
  const htSub = sg.find((s) => {
    const txt = `${s?.PN || ''} ${s?.TG || ''}`;
    if (/corner|carton|yellow|faute|foul|touche|hors[- ]?jeu/i.test(txt)) return false;
    return /1[èe]re\s*mi[- ]?temps|1st\s*half|1re\s*mi[- ]?temps|1re\s*mt/i.test(txt);
  });
  if (htSub?.I) {
    const htVal = await fetchGameZipRaw(htSub.I, false);
    if (htVal?.GE) {
      const ht17 = htVal.GE.find((g) => g.G === 17);
      if (ht17 && Array.isArray(ht17.E)) {
        for (const col of ht17.E) {
          if (!Array.isArray(col)) continue;
          const under15 = col.find(
            (ev) =>
              ev?.T === 10 &&
              Math.abs((ev.P ?? -1) - 1.5) < 0.01 &&
              typeof ev.C === 'number' &&
              ev.C >= 1.12 &&
              ev.C <= 2.8
          );
          if (under15?.C) {
            out.firstHalfUnder15Odd = roundOdd(under15.C);
            break;
          }
        }
      }
    }
  }

  return out;
}

interface StatLineCandidate {
  line: number;
  overOdd: number;
  underOdd: number;
}

function extractBalancedStatLines(ge: RawZipGroup[] | undefined): StatLineCandidate[] {
  const g17 = (ge ?? []).find((g) => g.G === 17);
  if (!g17 || !Array.isArray(g17.E)) return [];
  const map = new Map<number, { over?: number; under?: number }>();
  for (const col of g17.E) {
    if (!Array.isArray(col)) continue;
    for (const ev of col) {
      if (typeof ev?.P !== 'number' || typeof ev?.C !== 'number' || ev.C <= 1.05) continue;
      if (ev.T !== 9 && ev.T !== 10) continue;
      const entry = map.get(ev.P) ?? {};
      if (ev.T === 9) entry.over = ev.C;
      if (ev.T === 10) entry.under = ev.C;
      map.set(ev.P, entry);
    }
  }
  const list: StatLineCandidate[] = [];
  for (const [line, pair] of map.entries()) {
    if (pair.over && pair.under) {
      list.push({ line, overOdd: pair.over, underOdd: pair.under });
    }
  }
  return list.sort((a, b) => Math.abs(a.overOdd - a.underOdd) - Math.abs(b.overOdd - b.underOdd));
}

function pickStatMarket(
  candidates: StatLineCandidate[],
  avgExpected: number | null | undefined
): VipEliteStatPick | undefined {
  if (candidates.length === 0) return undefined;
  const best = candidates[0];
  let direction: 'over' | 'under';
  let odds: number;
  let probPct: number;

  if (typeof avgExpected === 'number' && Number.isFinite(avgExpected) && avgExpected > 0) {
    // Compare real Flashscore average vs real 1xBet line
    if (avgExpected >= best.line) {
      direction = 'over';
      odds = best.overOdd;
      const edge = Math.min(18, Math.max(2, Math.round((avgExpected - best.line) * 4)));
      const invO = 1 / best.overOdd;
      const invU = 1 / best.underOdd;
      probPct = Math.round((invO / (invO + invU)) * 100) + edge;
    } else {
      direction = 'under';
      odds = best.underOdd;
      const edge = Math.min(18, Math.max(2, Math.round((best.line - avgExpected) * 4)));
      const invO = 1 / best.overOdd;
      const invU = 1 / best.underOdd;
      probPct = Math.round((invU / (invO + invU)) * 100) + edge;
    }
  } else {
    // Pick the higher-probability side directly from real 1xBet odds
    if (best.overOdd <= best.underOdd) {
      direction = 'over';
      odds = best.overOdd;
    } else {
      direction = 'under';
      odds = best.underOdd;
    }
    const invO = 1 / best.overOdd;
    const invU = 1 / best.underOdd;
    const chosenInv = direction === 'over' ? invO : invU;
    probPct = Math.round((chosenInv / (invO + invU)) * 100);
  }

  return {
    direction,
    line: best.line,
    odds: roundOdd(odds),
    probability: Math.max(40, Math.min(82, probPct)),
    avgExpected:
      typeof avgExpected === 'number' && Number.isFinite(avgExpected) && avgExpected > 0
        ? Number(avgExpected.toFixed(1))
        : null,
  };
}

async function fetchStatsMarketsAndFlashscore(params: {
  matchId: number;
  homeTeam: string;
  awayTeam: string;
  league: string;
  kickoffUnix: number;
}): Promise<{
  statsMarkets?: VipElitePickRecord['statsMarkets'];
  flashscore?: VipEliteFlashscoreSummary;
}> {
  const [zipVal, fsData] = await Promise.all([
    fetchGameZipRaw(params.matchId, true).catch(() => null),
    fetchFlashscoreMatchData({
      homeTeam: params.homeTeam,
      awayTeam: params.awayTeam,
      league: params.league,
      sportId: 1,
      kickoffUnix: params.kickoffUnix,
    }).catch(() => null),
  ]);

  let flashscore: VipEliteFlashscoreSummary | undefined;
  let avgCorners: number | null = null;
  let avgFouls: number | null = null;
  let avgYellowCards: number | null = null;

  if (fsData) {
    const cca = fsData.cornersCardsAnalysis;
    if (cca) {
      const hC = cca.homeAvg?.avgTotalCorners ?? 0;
      const aC = cca.awayAvg?.avgTotalCorners ?? 0;
      const h2hC = cca.h2hAvg?.avgTotalCorners ?? 0;
      if (h2hC > 0) avgCorners = h2hC;
      else if (hC > 0 && aC > 0) avgCorners = (hC + aC) / 2;
      else if (hC > 0 || aC > 0) avgCorners = Math.max(hC, aC);

      const hF = cca.homeAvg?.avgTotalFouls ?? 0;
      const aF = cca.awayAvg?.avgTotalFouls ?? 0;
      const h2hF = cca.h2hAvg?.avgTotalFouls ?? 0;
      if (h2hF > 0) avgFouls = h2hF;
      else if (hF > 0 && aF > 0) avgFouls = (hF + aF) / 2;
      else if (hF > 0 || aF > 0) avgFouls = Math.max(hF, aF);

      const hY = cca.homeAvg?.avgTotalYellowCards ?? 0;
      const aY = cca.awayAvg?.avgTotalYellowCards ?? 0;
      const h2hY = cca.h2hAvg?.avgTotalYellowCards ?? 0;
      if (h2hY > 0) avgYellowCards = h2hY;
      else if (hY > 0 && aY > 0) avgYellowCards = (hY + aY) / 2;
      else if (hY > 0 || aY > 0) avgYellowCards = Math.max(hY, aY);
    }

    const hasUsefulFs =
      Boolean(fsData.homeForm5) ||
      Boolean(fsData.awayForm5) ||
      (fsData.h2hTotals?.total ?? 0) > 0 ||
      Boolean(fsData.homeSnapshot) ||
      Boolean(fsData.awaySnapshot);

    if (hasUsefulFs) {
      const cleanForm = (raw: string | undefined) =>
        (raw || '').toUpperCase().replace(/[^VNDWL]/g, '').slice(0, 5);
      flashscore = {
        homeForm5: cleanForm(fsData.homeForm5),
        awayForm5: cleanForm(fsData.awayForm5),
        homeRank:
          fsData.homeSnapshot && fsData.homeSnapshot.rank > 0 ? fsData.homeSnapshot.rank : null,
        homePts:
          fsData.homeSnapshot && fsData.homeSnapshot.rank > 0
            ? fsData.homeSnapshot.pts ?? null
            : null,
        awayRank:
          fsData.awaySnapshot && fsData.awaySnapshot.rank > 0 ? fsData.awaySnapshot.rank : null,
        awayPts:
          fsData.awaySnapshot && fsData.awaySnapshot.rank > 0
            ? fsData.awaySnapshot.pts ?? null
            : null,
        h2hTotal: fsData.h2hTotals?.total ?? 0,
        h2hHomeWins: fsData.h2hTotals?.homeWins ?? 0,
        h2hDraws: fsData.h2hTotals?.draws ?? 0,
        h2hAwayWins: fsData.h2hTotals?.awayWins ?? 0,
        h2hOver25: fsData.h2hTotals?.over25Count ?? 0,
        h2hBtts: fsData.h2hTotals?.bttsCount ?? 0,
        avgCorners: avgCorners && avgCorners > 0 ? Number(avgCorners.toFixed(1)) : null,
        avgFouls: avgFouls && avgFouls > 0 ? Number(avgFouls.toFixed(1)) : null,
        avgYellowCards: avgYellowCards && avgYellowCards > 0 ? Number(avgYellowCards.toFixed(1)) : null,
      };
    }
  }

  let statsMarkets: VipElitePickRecord['statsMarkets'];
  if (zipVal?.SG && Array.isArray(zipVal.SG)) {
    const findFullSub = (rx: RegExp) =>
      zipVal.SG!.find((s) => {
        const pn = (s?.PN || '').trim();
        const tg = (s?.TG || '').trim();
        if (pn && /mi[- ]?temps|half|period/i.test(pn)) return false;
        if (s?.P === 1 || s?.P === 2) return false;
        return rx.test(tg);
      });

    const cornersSub = findFullSub(/^corners?$/i);
    const foulsSub = findFullSub(/^fautes?$|^fouls?$/i);
    const cardsSub = findFullSub(/cartons?\s*jaunes?|yellow\s*cards?/i);

    const [cZip, fZip, yZip] = await Promise.all([
      cornersSub?.I ? fetchGameZipRaw(cornersSub.I, false).catch(() => null) : Promise.resolve(null),
      foulsSub?.I ? fetchGameZipRaw(foulsSub.I, false).catch(() => null) : Promise.resolve(null),
      cardsSub?.I ? fetchGameZipRaw(cardsSub.I, false).catch(() => null) : Promise.resolve(null),
    ]);

    const corners = cZip ? pickStatMarket(extractBalancedStatLines(cZip.GE), avgCorners) : undefined;
    const fouls = fZip ? pickStatMarket(extractBalancedStatLines(fZip.GE), avgFouls) : undefined;
    const yellowCards = yZip ? pickStatMarket(extractBalancedStatLines(yZip.GE), avgYellowCards) : undefined;

    if (corners || fouls || yellowCards) {
      statsMarkets = { corners, fouls, yellowCards };
    }
  }

  return { statsMarkets, flashscore };
}

const EXCLUDED_SPECIAL_RE =
  /statistiques|special|cartons|corners|tirs|fautes|hors[- ]jeu|équipe\s*vs|équipes\s*vs|team\s*vs|teams\s*vs|vs\s*joueur|joueur\s*vs|alternatif|duels?\s*de\s*joueurs|futsal|beach\s*soccer|handicap\s*spécial|buts\s*de\s*la\s*journée/i;

const EXCLUDED_VIRTUAL_RE =
  /esports?\s*battle|esoccer|virtual\s*ecomp|\bfifa\s*\d+|\bfc\s*2[4-9]\b|volta\s*daily|amateur\s*daily|cyber|\bvirtual\b|\bsrl\b|simulated|short\s*football/i;

const EXCLUDED_NOISE_RE =
  /\bu1[6-9]\b|\bu2[0-3]\b|women|f[eé]minin|fem\.?\b|vrouwen|frauen|kvinder|kvinner|femminile|juvenil|reserve|reserva|\bii\b/i;

function toLogoUrl(images?: string[]): string | null {
  if (!Array.isArray(images) || images.length === 0) return null;
  const first = images[0];
  if (typeof first !== 'string' || !first.trim()) return null;
  const normalized = first.trim().replace(/^playerlogo\//i, '');
  return `https://v3.traincdn.com/sfiles/logo_teams/${encodeURIComponent(normalized)}`;
}

export function normalizeVipEliteFixtureKey(home: string, away: string): string {
  const clean = (s: string) =>
    s
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/\b(fc|cf|sc|ac|as|us|cd|ud|sd|rc|ca|bk|fk|sk|if|sv|vfb|vfl|tsg|rb|ssc|afc)\b/g, '')
      .replace(/[^a-z0-9]/g, '');
  const a = clean(home);
  const b = clean(away);
  return a <= b ? `${a}::${b}` : `${b}::${a}`;
}

function getDateKeyFromUnix(unix?: number | null): string {
  if (!unix || !Number.isFinite(unix)) return '';
  return new Date(unix * 1000).toISOString().slice(0, 10);
}

interface LeagueClassification {
  isPriority: boolean;
  countryLabel: string;
  countryCode: string;
  divisionLabel: string;
  priorityScore: number;
}

function classifyLeague(leagueName: string): LeagueClassification {
  const clean = (leagueName || '').trim();
  for (let i = 0; i < PRIORITY_COUNTRIES.length; i++) {
    const rule = PRIORITY_COUNTRIES[i];
    if (!rule.countryMatch.test(clean)) continue;
    // Prevent France from matching Mali Ligue 1 and vice-versa
    if (rule.country === 'France' && /\bmali\b/i.test(clean)) continue;
    if (rule.country === 'Allemagne' && /autriche|austria/i.test(clean)) continue;
    if (rule.country === 'Autriche' && /allemagne|germany/i.test(clean)) continue;
    if (rule.country === 'Angleterre' && /ecosse|scotland|irlande|ireland|russie|russia|ukraine|egypte|egypt|maroc|morocco|ghana|nigeria|afrique|africa/i.test(clean)) {
      continue;
    }
    if (rule.excludeMatch && rule.excludeMatch.test(clean)) continue;

    // Check D2 before D1 for leagues like "Challenger Pro League" or "Primera Division B"
    if (rule.div2Match.test(clean)) {
      return {
        isPriority: true,
        countryLabel: rule.country,
        countryCode: rule.countryCode,
        divisionLabel: 'Ligue 2',
        priorityScore: 900 - i,
      };
    }
    if (rule.div1Match.test(clean)) {
      return {
        isPriority: true,
        countryLabel: rule.country,
        countryCode: rule.countryCode,
        divisionLabel: 'Ligue 1',
        priorityScore: 1000 - i,
      };
    }
  }

  // Extract a readable country prefix if formatted as "Pays. Compétition"
  const dotIdx = clean.indexOf('.');
  const countryGuess = dotIdx > 1 && dotIdx < 28 ? clean.slice(0, dotIdx).trim() : 'Football';
  return {
    isPriority: false,
    countryLabel: countryGuess,
    countryCode: 'INT',
    divisionLabel: 'Autre championnat',
    priorityScore: 0,
  };
}

export function isAllowedEliteFootballLeague(leagueName: string): boolean {
  if (!leagueName) return false;
  if (EXCLUDED_SPECIAL_RE.test(leagueName) || EXCLUDED_VIRTUAL_RE.test(leagueName)) return false;
  if (EXCLUDED_NOISE_RE.test(leagueName)) return false;
  return classifyLeague(leagueName).isPriority;
}

export function isAllowedEliteCountryLeague(leagueName: string): boolean {
  const clean = (leagueName || '').trim();
  if (!clean) return false;
  if (EXCLUDED_SPECIAL_RE.test(clean) || EXCLUDED_VIRTUAL_RE.test(clean)) return false;
  if (EXCLUDED_NOISE_RE.test(clean) || EXCLUDED_MULTI_NOISE_RE.test(clean)) return false;
  for (const rule of PRIORITY_COUNTRIES) {
    if (!rule.countryMatch.test(clean)) continue;
    if (rule.country === 'France' && /\bmali\b/i.test(clean)) continue;
    if (rule.country === 'Allemagne' && /autriche|austria/i.test(clean)) continue;
    if (rule.country === 'Autriche' && /allemagne|germany/i.test(clean)) continue;
    if (rule.country === 'Angleterre' && /ecosse|scotland|irlande|ireland|russie|russia|ukraine|egypte|egypt|maroc|morocco|ghana|nigeria|afrique|africa/i.test(clean)) {
      continue;
    }
    return true;
  }
  return false;
}

function isValidRealFootballFixture(m: RawSportFixture, nowSec: number, targetDateKey: string): boolean {
  if (!m?.I || !m.O1 || !m.O2) return false;
  if (typeof m.S !== 'number' || !Number.isFinite(m.S)) return false;
  // Must not have already kicked off
  if (m.S <= nowSec + 5 * 60) return false;
  // Must belong to today's UTC calendar date
  if (getDateKeyFromUnix(m.S) !== targetDateKey) return false;
  const league = m.L || '';
  const teams = `${m.O1} ${m.O2}`;
  if (EXCLUDED_SPECIAL_RE.test(league)) return false;
  if (EXCLUDED_VIRTUAL_RE.test(league) || EXCLUDED_VIRTUAL_RE.test(teams)) return false;
  if (!Array.isArray(m.E) || m.E.length === 0) return false;
  return true;
}

function roundOdd(val: number): number {
  return Number(val.toFixed(2));
}

function normalizePairProb(oddA: number | null, oddB: number | null, target: 'a' | 'b'): number {
  if (oddA && oddA > 1 && oddB && oddB > 1) {
    const invA = 1 / oddA;
    const invB = 1 / oddB;
    const pctA = Math.round((invA / (invA + invB)) * 100);
    return target === 'a' ? Math.max(5, Math.min(95, pctA)) : Math.max(5, Math.min(95, 100 - pctA));
  }
  const odd = target === 'a' ? oddA : oddB;
  if (odd && odd > 1) {
    return Math.max(5, Math.min(92, Math.round((1 / odd) * 94)));
  }
  return 50;
}

function extractVerifiedOptionsFromRaw(fixture: RawSportFixture): VerifiedOneXBetOption[] {
  const events = Array.isArray(fixture.E) ? fixture.E : [];
  const home = fixture.O1 || 'Domicile';
  const away = fixture.O2 || 'Extérieur';
  const options: VerifiedOneXBetOption[] = [];
  const seenKeys = new Set<string>();

  const pushOpt = (opt: VerifiedOneXBetOption) => {
    if (!Number.isFinite(opt.odds) || opt.odds < 1.12 || opt.odds > 25) return;
    if (seenKeys.has(opt.optionKey)) return;
    seenKeys.add(opt.optionKey);
    options.push({
      ...opt,
      odds: roundOdd(opt.odds),
      impliedProbPct: Math.max(5, Math.min(92, Math.round(opt.impliedProbPct))),
    });
  };

  const findOdd = (g: number, t: number, p?: number): number | null => {
    const hit = events.find(
      (e) =>
        e.G === g &&
        e.T === t &&
        typeof e.C === 'number' &&
        e.C > 1.0 &&
        (p === undefined || Math.abs((e.P ?? 0) - p) < 0.01)
    );
    return hit?.C ?? null;
  };

  // 1X2
  const w1 = findOdd(1, 1);
  const draw = findOdd(1, 2);
  const w2 = findOdd(1, 3);
  const sum1x2 = (w1 ? 1 / w1 : 0) + (draw ? 1 / draw : 0) + (w2 ? 1 / w2 : 0);
  if (w1) {
    pushOpt({
      optionKey: '1X2_1',
      marketCategory: '1X2',
      selection: `Victoire ${home}`,
      odds: w1,
      impliedProbPct: sum1x2 > 0 ? ((1 / w1) / sum1x2) * 100 : (1 / w1) * 94,
    });
  }
  if (draw) {
    pushOpt({
      optionKey: '1X2_X',
      marketCategory: '1X2',
      selection: 'Match nul',
      odds: draw,
      impliedProbPct: sum1x2 > 0 ? ((1 / draw) / sum1x2) * 100 : (1 / draw) * 94,
    });
  }
  if (w2) {
    pushOpt({
      optionKey: '1X2_2',
      marketCategory: '1X2',
      selection: `Victoire ${away}`,
      odds: w2,
      impliedProbPct: sum1x2 > 0 ? ((1 / w2) / sum1x2) * 100 : (1 / w2) * 94,
    });
  }

  // Double chance
  const dc1X = findOdd(8, 4);
  const dc12 = findOdd(8, 5);
  const dc2X = findOdd(8, 6);
  if (dc1X) {
    pushOpt({
      optionKey: 'DC_1X',
      marketCategory: 'Double chance',
      selection: `1X (${home} ou Nul)`,
      odds: dc1X,
      impliedProbPct: (1 / dc1X) * 94,
    });
  }
  if (dc12) {
    pushOpt({
      optionKey: 'DC_12',
      marketCategory: 'Double chance',
      selection: `12 (${home} ou ${away})`,
      odds: dc12,
      impliedProbPct: (1 / dc12) * 94,
    });
  }
  if (dc2X) {
    pushOpt({
      optionKey: 'DC_X2',
      marketCategory: 'Double chance',
      selection: `X2 (Nul ou ${away})`,
      odds: dc2X,
      impliedProbPct: (1 / dc2X) * 94,
    });
  }

  // BTTS
  const bttsYes = findOdd(19, 180);
  const bttsNo = findOdd(19, 181);
  if (bttsYes) {
    pushOpt({
      optionKey: 'BTTS_YES',
      marketCategory: 'Les 2 équipes marquent',
      selection: 'Les 2 équipes marquent : Oui',
      odds: bttsYes,
      impliedProbPct: normalizePairProb(bttsYes, bttsNo, 'a'),
    });
  }
  if (bttsNo) {
    pushOpt({
      optionKey: 'BTTS_NO',
      marketCategory: 'Les 2 équipes marquent',
      selection: 'Les 2 équipes marquent : Non',
      odds: bttsNo,
      impliedProbPct: normalizePairProb(bttsYes, bttsNo, 'b'),
    });
  }

  // Total Goals (keep common clean lines 1.5, 2.5, 3.5 or main line)
  const totalLines = new Set<number>();
  for (const e of events) {
    if (e.G === 17 && (e.T === 9 || e.T === 10) && typeof e.P === 'number') {
      if (e.P >= 1.5 && e.P <= 3.5) {
        totalLines.add(e.P);
      }
    }
  }
  if (totalLines.size === 0) {
    for (const e of events) {
      if (e.G === 17 && (e.T === 9 || e.T === 10) && typeof e.P === 'number' && e.P > 0 && e.P <= 4.5) {
        totalLines.add(e.P);
      }
    }
  }
  for (const line of Array.from(totalLines).sort((a, b) => a - b)) {
    const ov = findOdd(17, 9, line);
    const un = findOdd(17, 10, line);
    if (ov) {
      pushOpt({
        optionKey: `OVER_${line}`,
        marketCategory: 'Total de buts',
        selection: `Plus de ${line} buts`,
        odds: ov,
        impliedProbPct: normalizePairProb(ov, un, 'a'),
      });
    }
    if (un) {
      pushOpt({
        optionKey: `UNDER_${line}`,
        marketCategory: 'Total de buts',
        selection: `Moins de ${line} buts`,
        odds: un,
        impliedProbPct: normalizePairProb(ov, un, 'b'),
      });
    }
  }

  // Handicap (balanced line near 1.60–2.20)
  const hcpEvents = events
    .filter((e) => e.G === 2 && (e.T === 7 || e.T === 8) && typeof e.P === 'number' && typeof e.C === 'number' && e.C >= 1.35 && e.C <= 2.4)
    .sort((a, b) => Math.abs((a.C ?? 2) - 1.85) - Math.abs((b.C ?? 2) - 1.85));
  const bestHcp = hcpEvents[0];
  if (bestHcp && typeof bestHcp.P === 'number' && typeof bestHcp.C === 'number') {
    const team = bestHcp.T === 7 ? home : away;
    const sign = bestHcp.P > 0 ? `+${bestHcp.P}` : `${bestHcp.P}`;
    pushOpt({
      optionKey: `HCP_${bestHcp.T}_${bestHcp.P}`,
      marketCategory: 'Handicap',
      selection: `${team} (${sign})`,
      odds: bestHcp.C,
      impliedProbPct: (1 / bestHcp.C) * 93,
    });
  }

  return options;
}

function mergeGameZipOptions(
  baseOptions: VerifiedOneXBetOption[],
  markets: OneXBetAvailableMarkets | null,
  home: string,
  away: string
): VerifiedOneXBetOption[] {
  if (!markets || markets.sourceFeed === 'fallback') return baseOptions;
  const byKey = new Map<string, VerifiedOneXBetOption>();
  for (const o of baseOptions) {
    byKey.set(o.optionKey, o);
  }
  const upsert = (opt: VerifiedOneXBetOption) => {
    if (!Number.isFinite(opt.odds) || opt.odds < 1.12 || opt.odds > 25) return;
    byKey.set(opt.optionKey, {
      ...opt,
      odds: roundOdd(opt.odds),
      impliedProbPct: Math.max(5, Math.min(92, Math.round(opt.impliedProbPct))),
    });
  };

  if (markets.oneXTwo) {
    const { w1, draw, w2 } = markets.oneXTwo;
    const sum = (w1 ? 1 / w1 : 0) + (draw ? 1 / draw : 0) + (w2 ? 1 / w2 : 0);
    if (w1) upsert({ optionKey: '1X2_1', marketCategory: '1X2', selection: `Victoire ${home}`, odds: w1, impliedProbPct: sum > 0 ? ((1 / w1) / sum) * 100 : (1 / w1) * 94 });
    if (draw) upsert({ optionKey: '1X2_X', marketCategory: '1X2', selection: 'Match nul', odds: draw, impliedProbPct: sum > 0 ? ((1 / draw) / sum) * 100 : (1 / draw) * 94 });
    if (w2) upsert({ optionKey: '1X2_2', marketCategory: '1X2', selection: `Victoire ${away}`, odds: w2, impliedProbPct: sum > 0 ? ((1 / w2) / sum) * 100 : (1 / w2) * 94 });
  }
  if (markets.doubleChance) {
    const { dc1X, dc12, dc2X } = markets.doubleChance;
    if (dc1X) upsert({ optionKey: 'DC_1X', marketCategory: 'Double chance', selection: `1X (${home} ou Nul)`, odds: dc1X, impliedProbPct: (1 / dc1X) * 94 });
    if (dc12) upsert({ optionKey: 'DC_12', marketCategory: 'Double chance', selection: `12 (${home} ou ${away})`, odds: dc12, impliedProbPct: (1 / dc12) * 94 });
    if (dc2X) upsert({ optionKey: 'DC_X2', marketCategory: 'Double chance', selection: `X2 (Nul ou ${away})`, odds: dc2X, impliedProbPct: (1 / dc2X) * 94 });
  }
  if (markets.mainTotal) {
    const { line, over, under } = markets.mainTotal;
    if (over) upsert({ optionKey: `OVER_${line}`, marketCategory: 'Total de buts', selection: `Plus de ${line} buts`, odds: over, impliedProbPct: normalizePairProb(over, under, 'a') });
    if (under) upsert({ optionKey: `UNDER_${line}`, marketCategory: 'Total de buts', selection: `Moins de ${line} buts`, odds: under, impliedProbPct: normalizePairProb(over, under, 'b') });
  }
  if (markets.hasFirstHalf && markets.firstHalfMainTotal) {
    const { line, over, under } = markets.firstHalfMainTotal;
    if (over) upsert({ optionKey: `HT_OVER_${line}`, marketCategory: '1ère mi-temps', selection: `1ère MT : Plus de ${line} buts`, odds: over, impliedProbPct: normalizePairProb(over, under, 'a') });
    if (under) upsert({ optionKey: `HT_UNDER_${line}`, marketCategory: '1ère mi-temps', selection: `1ère MT : Moins de ${line} buts`, odds: under, impliedProbPct: normalizePairProb(over, under, 'b') });
  }
  if (markets.mainHandicap) {
    const { team, line, odd } = markets.mainHandicap;
    const tName = team === 'home' ? home : away;
    const sign = line > 0 ? `+${line}` : `${line}`;
    upsert({
      optionKey: `HCP_${team === 'home' ? 'H' : 'A'}_${line}`,
      marketCategory: 'Handicap',
      selection: `${tName} (${sign})`,
      odds: odd,
      impliedProbPct: (1 / odd) * 93,
    });
  }

  return Array.from(byKey.values());
}

function getAiClient(): GoogleGenAI {
  const apiKey = getGeminiApiKey();
  if (!apiKey) {
    throw new Error('Clé GEMINI_API_KEY non configurée sur le serveur.');
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      timeout: 45000,
      headers: { 'User-Agent': 'aistudio-build' },
    },
  });
}

function isTransientQuotaOrServerError(err: unknown): boolean {
  const msg = err instanceof Error ? err.message : String(err ?? '');
  return /\b429\b|rate.?limit|quota|resource_exhausted|\b500\b|\b503\b|internal\s*server|overloaded|unavailable/i.test(msg);
}

interface CandidateMatch {
  fixture: RawSportFixture;
  matchId: number;
  fixtureKey: string;
  league: string;
  homeTeam: string;
  awayTeam: string;
  homeLogo: string | null;
  awayLogo: string | null;
  kickoffUnix: number;
  classification: LeagueClassification;
  verifiedOptions: VerifiedOneXBetOption[];
  availableMarketCategories: string[];
}

interface GeminiSelectionItem {
  matchId: number;
  optionKey: string;
  probability: number;
  riskLevel: 'faible' | 'modéré' | 'élevé';
  analysis: string;
}

const SELECTION_RESPONSE_SCHEMA = {
  type: 'object',
  properties: {
    picks: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          matchId: { type: 'integer' },
          optionKey: { type: 'string' },
          probability: { type: 'integer' },
          riskLevel: { type: 'string', enum: ['faible', 'modéré', 'élevé'] },
          analysis: { type: 'string' },
        },
        required: ['matchId', 'optionKey', 'probability', 'riskLevel', 'analysis'],
      },
    },
  },
  required: ['picks'],
};

async function runGeminiSelection(
  dateKey: string,
  candidates: CandidateMatch[]
): Promise<{ selections: Map<number, GeminiSelectionItem>; modelUsed: string }> {
  const ai = getAiClient();

  const compactInput = candidates.map((c) => ({
    matchId: c.matchId,
    championnat: `${c.classification.countryLabel} (${c.classification.divisionLabel}) · ${c.league}`,
    match: `${c.homeTeam} vs ${c.awayTeam}`,
    heureUTC: new Date(c.kickoffUnix * 1000).toISOString().slice(11, 16),
    options1xBet: selectDiverseOptionsForAi(c.verifiedOptions, 26).map((o) => ({
      optionKey: o.optionKey,
      famille: o.marketFamily || o.marketCategory,
      marche: o.marketCategory,
      periode: o.periodLabel === 'HT' ? '1ère MT' : 'Match entier',
      selection: o.secondarySelection ? `${o.selection} / ${o.secondarySelection}` : o.selection,
      cote: o.odds,
      ...(o.secondaryOdds ? { cote2: o.secondaryOdds } : {}),
      probaImplicite: o.impliedProbPct,
    })),
  }));

  const systemInstruction = `Tu es l'analyste sportif senior de VIP Élite.
Ta mission : analyser objectivement chaque match de football autorisé du jour (${dateKey}) et choisir **EXACTEMENT 1** meilleur marché vérifié 1xBet par match (AUCUN doublon de matchId).
Règles strictes :
- Toutes les options fournies ont déjà été vérifiées sur 1xBet avec une **cote >= ${VIP_ELITE_MIN_ODDS.toFixed(2)}**. Utilise EXACTEMENT un \`optionKey\` présent dans \`options1xBet\` du match correspondant. N'invente jamais de cote ni de marché.
- Privilégie la valeur et la cohérence statistique entre tous les marchés disponibles (1X2, Double chance, Handicap, Total buts, BTTS, 1ère mi-temps 0.5/1.5, Score exact 2 confiance, Résultat & Buts, BTTS & Buts, Corners, Cartons jaunes, Tirs cadrés FT / 1ère MT, Fautes FT / 1ère MT, Touches FT / 1ère MT).
- Varie les familles de marchés sur l'ensemble du pack pour éviter de répéter uniquement du 1X2 ou Double chance. Lorsque disponibles, intègre idéalement 1 à 2 sélections **Fautes**, 1 à 2 sélections **Touches**, et 1 à 2 sélections **Score exact 2 confiance** (2 scores exacts les plus probables sur un même match).
- \`probability\` : entier réaliste entre 35 et 82 cohérent avec la cote 1xBet (ex: cote ~1.60 -> ~58-64%, cote ~2.20 -> ~42-48%, Score exact 2 confiance -> probabilité combinée réaliste ~18-38%).
- \`analysis\` : 1 à 2 phrases courtes en français clair et factuel (aucune promesse de gain garanti).`;

  const prompt = `Analyse ces ${candidates.length} matchs uniques du ${dateKey} et sélectionne exactement 1 meilleur pronostic 1xBet (cote >= ${VIP_ELITE_MIN_ODDS.toFixed(2)}) par match :\n${JSON.stringify(compactInput)}`;

  const attempts: Array<{ model: string; thinkingLevel: 'low' | 'minimal' }> = [
    { model: 'gemini-helium', thinkingLevel: 'low' },
    { model: 'gemini-3.5-flash-lite', thinkingLevel: 'minimal' },
  ];

  let lastErr: unknown = null;
  for (const attempt of attempts) {
    try {
      const interaction = await ai.interactions.create({
        model: attempt.model,
        input: prompt,
        system_instruction: systemInstruction,
        generation_config: { thinking_level: attempt.thinkingLevel },
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: SELECTION_RESPONSE_SCHEMA,
        },
        store: false,
      });
      const text = interaction.output_text?.trim();
      if (!text) {
        throw new Error(`Réponse vide du modèle ${attempt.model}.`);
      }
      const parsed = JSON.parse(text) as { picks?: GeminiSelectionItem[] };
      const rawPicks = Array.isArray(parsed?.picks) ? parsed.picks : [];
      const map = new Map<number, GeminiSelectionItem>();
      for (const item of rawPicks) {
        if (!item || !Number.isFinite(item.matchId) || typeof item.optionKey !== 'string') continue;
        if (!map.has(item.matchId)) {
          map.set(item.matchId, item);
        }
      }
      if (map.size === 0) {
        throw new Error('Aucun pronostic exploitable retourné par Gemini.');
      }
      return { selections: map, modelUsed: attempt.model };
    } catch (err) {
      lastErr = err;
      if (!isTransientQuotaOrServerError(err)) {
        break;
      }
    }
  }

  const msg = lastErr instanceof Error ? lastErr.message : 'Service Gemini indisponible.';
  if (/429|quota|rate.?limit/i.test(msg)) {
    throw new Error('Quota Gemini temporairement atteint. Réessayez dans un instant.');
  }
  throw new Error(`Analyse Gemini indisponible : ${msg}`);
}

export const VIP_ELITE_SAFE_MIN_ODDS = 1.8;

const EXCLUDED_MULTI_NOISE_RE =
  /esports?|esoccer|cyber|\bvirtual\b|virtuel|\bsrl\b|simulated|short\s*football|alt\.\s*matches|special|statistiques|team\s*vs|teams\s*vs|duels?\s*de\s*joueurs|u1[4-9]\b|youth|junior|boys|girls|simulated\s*reality|3x3\s*cyber|e-?basketball|e-?hockey|e-?tennis|table\s*tennis|ip\s*cup/i;

function isValidRealMultiSportFixture(
  m: RawSportFixture,
  nowSec: number,
  targetDateKey: string,
  allowNextDayFallback: boolean
): boolean {
  if (!m?.I || !m.O1 || !m.O2) return false;
  if (typeof m.S !== 'number' || !Number.isFinite(m.S)) return false;
  if (m.S <= nowSec + 5 * 60) return false;
  if (m.S > nowSec + 36 * 3600) return false;
  if (!allowNextDayFallback && getDateKeyFromUnix(m.S) !== targetDateKey) return false;
  const league = m.L || '';
  const teams = `${m.O1} ${m.O2}`;
  if (EXCLUDED_MULTI_NOISE_RE.test(league) || EXCLUDED_MULTI_NOISE_RE.test(teams)) return false;
  if (EXCLUDED_VIRTUAL_RE.test(league) || EXCLUDED_VIRTUAL_RE.test(teams)) return false;
  if (!Array.isArray(m.E) || m.E.length === 0) return false;
  return true;
}

function extractMultiSportOptionsFromRaw(
  fixture: RawSportFixture,
  sportId: VipEliteSportId
): VerifiedOneXBetOption[] {
  if (sportId === 1) return extractVerifiedOptionsFromRaw(fixture);
  const events = Array.isArray(fixture.E) ? fixture.E : [];
  const home = (fixture.O1 || 'Domicile').trim();
  const away = (fixture.O2 || 'Extérieur').trim();
  const options: VerifiedOneXBetOption[] = [];
  const seenKeys = new Set<string>();

  const pushOpt = (opt: VerifiedOneXBetOption) => {
    if (!Number.isFinite(opt.odds) || opt.odds < 1.15 || opt.odds > 12) return;
    if (seenKeys.has(opt.optionKey)) return;
    seenKeys.add(opt.optionKey);
    options.push({
      ...opt,
      odds: roundOdd(opt.odds),
      impliedProbPct: Math.max(8, Math.min(90, Math.round(opt.impliedProbPct))),
    });
  };

  const findOdd = (g: number, t: number, p?: number): number | null => {
    const hit = events.find(
      (e) =>
        e.G === g &&
        e.T === t &&
        typeof e.C === 'number' &&
        e.C > 1.0 &&
        (p === undefined || Math.abs((e.P ?? 0) - p) < 0.01)
    );
    return hit?.C ?? null;
  };

  const isTwoWay = sportId === 3 || sportId === 4;
  const w1 = findOdd(1, 1);
  const draw = isTwoWay ? null : findOdd(1, 2);
  const w2 = findOdd(1, 3);
  const sumMain = (w1 ? 1 / w1 : 0) + (draw ? 1 / draw : 0) + (w2 ? 1 / w2 : 0);

  if (w1) {
    pushOpt({
      optionKey: '1X2_1',
      marketCategory: isTwoWay ? 'Vainqueur' : '1X2',
      selection: `Victoire ${home}`,
      odds: w1,
      impliedProbPct: sumMain > 0 ? ((1 / w1) / sumMain) * 100 : (1 / w1) * 94,
    });
  }
  if (draw) {
    pushOpt({
      optionKey: '1X2_X',
      marketCategory: '1X2',
      selection: 'Match nul',
      odds: draw,
      impliedProbPct: sumMain > 0 ? ((1 / draw) / sumMain) * 100 : (1 / draw) * 94,
    });
  }
  if (w2) {
    pushOpt({
      optionKey: '1X2_2',
      marketCategory: isTwoWay ? 'Vainqueur' : '1X2',
      selection: `Victoire ${away}`,
      odds: w2,
      impliedProbPct: sumMain > 0 ? ((1 / w2) / sumMain) * 100 : (1 / w2) * 94,
    });
  }

  // Double chance (Hockey / Football)
  if (!isTwoWay) {
    const dc1X = findOdd(8, 4);
    const dc12 = findOdd(8, 5);
    const dc2X = findOdd(8, 6);
    if (dc1X) {
      pushOpt({
        optionKey: 'DC_1X',
        marketCategory: 'Double chance',
        selection: `1X (${home} ou Nul)`,
        odds: dc1X,
        impliedProbPct: (1 / dc1X) * 94,
      });
    }
    if (dc12) {
      pushOpt({
        optionKey: 'DC_12',
        marketCategory: 'Double chance',
        selection: `12 (${home} ou ${away})`,
        odds: dc12,
        impliedProbPct: (1 / dc12) * 94,
      });
    }
    if (dc2X) {
      pushOpt({
        optionKey: 'DC_X2',
        marketCategory: 'Double chance',
        selection: `X2 (Nul ou ${away})`,
        odds: dc2X,
        impliedProbPct: (1 / dc2X) * 94,
      });
    }
  }

  // Total (Points for Basket, Jeux for Tennis, Buts for Hockey)
  const unit = sportId === 3 ? 'points' : sportId === 4 ? 'jeux' : 'buts';
  const minLine = sportId === 3 ? 105 : sportId === 4 ? 14 : 2.5;
  const maxLine = sportId === 3 ? 270 : sportId === 4 ? 52 : 8.5;
  const totalLabel = sportId === 3 ? 'Total points' : sportId === 4 ? 'Total jeux' : 'Total buts';

  const lineScores = new Map<number, number>();
  for (const e of events) {
    if (e.G === 17 && (e.T === 9 || e.T === 10) && typeof e.P === 'number' && typeof e.C === 'number') {
      if (e.P < minLine || e.P > maxLine) continue;
      const dist = Math.abs(e.C - 1.88);
      const prev = lineScores.get(e.P);
      if (prev === undefined || dist < prev) lineScores.set(e.P, dist);
    }
  }
  const bestLines = Array.from(lineScores.entries())
    .sort((a, b) => a[1] - b[1])
    .slice(0, 3)
    .map(([line]) => line);

  for (const line of bestLines) {
    const ov = findOdd(17, 9, line);
    const un = findOdd(17, 10, line);
    if (ov) {
      pushOpt({
        optionKey: `OVER_${line}`,
        marketCategory: totalLabel,
        selection: `Plus de ${line} ${unit}`,
        odds: ov,
        impliedProbPct: normalizePairProb(ov, un, 'a'),
      });
    }
    if (un) {
      pushOpt({
        optionKey: `UNDER_${line}`,
        marketCategory: totalLabel,
        selection: `Moins de ${line} ${unit}`,
        odds: un,
        impliedProbPct: normalizePairProb(ov, un, 'b'),
      });
    }
  }

  // Handicap (balanced line near 1.85)
  const hcpEvents = events
    .filter(
      (e) =>
        e.G === 2 &&
        (e.T === 7 || e.T === 8) &&
        typeof e.P === 'number' &&
        typeof e.C === 'number' &&
        e.C >= 1.35 &&
        e.C <= 2.35
    )
    .sort((a, b) => Math.abs((a.C ?? 2) - 1.88) - Math.abs((b.C ?? 2) - 1.88));
  for (const bestHcp of hcpEvents.slice(0, 2)) {
    if (typeof bestHcp.P !== 'number' || typeof bestHcp.C !== 'number') continue;
    const team = bestHcp.T === 7 ? home : away;
    const sign = bestHcp.P > 0 ? `+${bestHcp.P}` : `${bestHcp.P}`;
    pushOpt({
      optionKey: `HCP_${bestHcp.T}_${bestHcp.P}`,
      marketCategory: 'Handicap',
      selection: `${team} (${sign})`,
      odds: bestHcp.C,
      impliedProbPct: (1 / bestHcp.C) * 93,
    });
  }

  return options;
}

interface MultiSportCandidate {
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
  options: VerifiedOneXBetOption[];
  availableMarkets: string[];
}

function collectMultiSportCandidates(
  fixtures: RawSportFixture[],
  sportId: VipEliteSportId,
  sportLabel: VipEliteSportLabel,
  nowSec: number,
  dateKey: string
): MultiSportCandidate[] {
  const buildList = (allowNextDay: boolean): MultiSportCandidate[] => {
    const seenIds = new Set<number>();
    const seenKeys = new Set<string>();
    const out: MultiSportCandidate[] = [];
    for (const fixture of fixtures) {
      if (!isValidRealMultiSportFixture(fixture, nowSec, dateKey, allowNextDay)) continue;
      if (seenIds.has(fixture.I)) continue;
      const homeTeam = (fixture.O1 || '').trim();
      const awayTeam = (fixture.O2 || '').trim();
      if (!homeTeam || !awayTeam) continue;
      const league = (fixture.L || '').trim();
      // Strictly restrict to the 13 allowed championships (never Egypt, Taiwan, Japan, etc.)
      const leagueAllowed =
        sportId === 1 ? isAllowedEliteFootballLeague(league) : isAllowedEliteCountryLeague(league);
      if (!leagueAllowed) continue;
      const fixtureKey = normalizeVipEliteFixtureKey(homeTeam, awayTeam);
      if (seenKeys.has(fixtureKey)) continue;

      const options = extractMultiSportOptionsFromRaw(fixture, sportId);
      if (options.length === 0) continue;

      seenIds.add(fixture.I);
      seenKeys.add(fixtureKey);
      out.push({
        sportId,
        sportLabel,
        matchId: fixture.I,
        fixtureKey,
        league: league || sportLabel,
        homeTeam,
        awayTeam,
        homeLogo: toLogoUrl(fixture.O1IMG),
        awayLogo: toLogoUrl(fixture.O2IMG),
        kickoffUnix: Number(fixture.S),
        options,
        availableMarkets: Array.from(new Set(options.map((o) => o.marketCategory))),
      });
    }
    return out;
  };

  // Strictly today's matches only inside the allowed championships
  return buildList(false);
}

function buildMultiSportPick(
  c: MultiSportCandidate,
  opt: VerifiedOneXBetOption
): VipEliteMultiSportPick {
  const probability = Math.max(45, Math.min(86, opt.impliedProbPct));
  const riskLevel: 'faible' | 'modéré' | 'élevé' =
    opt.odds <= 1.55 ? 'faible' : opt.odds <= 2.15 ? 'modéré' : 'élevé';
  return {
    sportId: c.sportId,
    sportLabel: c.sportLabel,
    matchId: c.matchId,
    fixtureKey: c.fixtureKey,
    league: c.league,
    homeTeam: c.homeTeam,
    awayTeam: c.awayTeam,
    homeLogo: c.homeLogo,
    awayLogo: c.awayLogo,
    kickoffUnix: c.kickoffUnix,
    marketCategory: opt.marketCategory,
    selection: opt.selection,
    optionKey: opt.optionKey,
    odds: opt.odds,
    probability,
    impliedProbability: opt.impliedProbPct,
    riskLevel,
    analysis: `Option ${opt.marketCategory} vérifiée sur 1xBet (${c.sportLabel}) à ${opt.odds.toFixed(2)} · Probabilité implicite estimée à ${probability}%.`,
    availableMarkets: c.availableMarkets,
    availableOptionsCount: c.options.length,
  };
}

function selectTopTwoForSport(candidates: MultiSportCandidate[]): VipEliteMultiSportPick[] {
  const ranked = candidates
    .map((c) => {
      const sortedOpts = [...c.options].sort((a, b) => {
        const scoreOpt = (o: VerifiedOneXBetOption) => {
          let s = o.impliedProbPct;
          if (o.odds >= 1.28 && o.odds <= 2.15) s += 22;
          else if (o.odds > 2.15 && o.odds <= 2.45) s += 8;
          if (/double chance/i.test(o.marketCategory)) s += 8;
          else if (/total/i.test(o.marketCategory)) s += 5;
          else if (/vainqueur|1x2/i.test(o.marketCategory)) s += 4;
          return s;
        };
        return scoreOpt(b) - scoreOpt(a);
      });
      const bestOpt = sortedOpts[0];
      const matchScore =
        bestOpt.impliedProbPct +
        Math.min(10, c.options.length * 1.5) +
        (bestOpt.odds >= 1.3 && bestOpt.odds <= 2.1 ? 15 : 0);
      return { c, bestOpt, matchScore };
    })
    .sort((a, b) => b.matchScore - a.matchScore || a.c.kickoffUnix - b.c.kickoffUnix);

  const out: VipEliteMultiSportPick[] = [];
  const usedIds = new Set<number>();
  const usedKeys = new Set<string>();
  for (const item of ranked) {
    if (out.length >= 2) break;
    if (usedIds.has(item.c.matchId) || usedKeys.has(item.c.fixtureKey)) continue;
    usedIds.add(item.c.matchId);
    usedKeys.add(item.c.fixtureKey);
    out.push(buildMultiSportPick(item.c, item.bestOpt));
  }
  return out;
}

function selectSafeCrossSportPick(
  allCandidates: MultiSportCandidate[],
  preferredExcludedIds: Set<number>
): VipEliteSafePick | null {
  interface ScoredSafe {
    c: MultiSportCandidate;
    opt: VerifiedOneXBetOption;
    score: number;
  }
  const scored: ScoredSafe[] = [];

  for (const c of allCandidates) {
    for (const opt of c.options) {
      // Strictly enforce minimum odd >= 1.80
      if (opt.odds < VIP_ELITE_SAFE_MIN_ODDS || opt.odds > 2.6) continue;
      let score = opt.impliedProbPct;
      // Sweet spot right around 1.80 – 2.10 ("cote minimum 1.8, 2")
      if (opt.odds >= 1.8 && opt.odds <= 2.1) score += 28;
      else if (opt.odds > 2.1 && opt.odds <= 2.25) score += 16;
      else score -= 8;
      if (/double chance/i.test(opt.marketCategory)) score += 10;
      else if (/total/i.test(opt.marketCategory)) score += 8;
      else if (/handicap/i.test(opt.marketCategory)) score += 6;
      else if (/vainqueur|1x2/i.test(opt.marketCategory)) score += 4;
      score += Math.min(8, c.options.length);
      if (!preferredExcludedIds.has(c.matchId)) score += 6;
      scored.push({ c, opt, score });
    }
  }

  if (scored.length === 0) return null;
  scored.sort((a, b) => b.score - a.score || a.opt.odds - b.opt.odds);
  const top = scored[0];
  const base = buildMultiSportPick(top.c, top.opt);
  return {
    ...base,
    riskLevel: top.opt.odds <= 2.0 ? 'faible' : 'modéré',
    minOddsTarget: VIP_ELITE_SAFE_MIN_ODDS,
    analysis: `Pronostic Safe vérifié 1xBet (${top.c.sportLabel}) · ${top.opt.marketCategory} à cote ${top.opt.odds.toFixed(2)} (≥ 1.80) · Probabilité estimée ${base.probability}%.`,
  };
}

export function generateVipEliteMultiSportSections(options: {
  dateKey: string;
  footballFixtures?: RawSportFixture[];
  basketballFixtures?: RawSportFixture[];
  tennisFixtures?: RawSportFixture[];
  hockeyFixtures?: RawSportFixture[];
}): {
  basketballPicks: VipEliteMultiSportPick[];
  tennisPicks: VipEliteMultiSportPick[];
  hockeyPicks: VipEliteMultiSportPick[];
  safePick: VipEliteSafePick | null;
} {
  const nowSec = Math.floor(Date.now() / 1000);
  const footballCandidates = collectMultiSportCandidates(
    options.footballFixtures ?? [],
    1,
    'Football',
    nowSec,
    options.dateKey
  );
  const basketCandidates = collectMultiSportCandidates(
    options.basketballFixtures ?? [],
    3,
    'Basketball',
    nowSec,
    options.dateKey
  );
  const basketballPicks = selectTopTwoForSport(basketCandidates);
  const tennisPicks: VipEliteMultiSportPick[] = [];
  const hockeyPicks: VipEliteMultiSportPick[] = [];

  const usedIds = new Set<number>(basketballPicks.map((p) => p.matchId));

  const safePick = selectSafeCrossSportPick(
    [...footballCandidates, ...basketCandidates],
    usedIds
  );

  return {
    basketballPicks,
    tennisPicks,
    hockeyPicks,
    safePick,
  };
}

export async function generateVipEliteDailyPack(options: {
  dateKey: string;
  upcomingFixtures: RawSportFixture[];
  basketballFixtures?: RawSportFixture[];
  tennisFixtures?: RawSportFixture[];
  hockeyFixtures?: RawSportFixture[];
}): Promise<VipEliteDailyPackRecord> {
  const { dateKey, upcomingFixtures } = options;
  const nowSec = Math.floor(Date.now() / 1000);

  // Deduplicate and filter strictly to real upcoming Football matches kicking off today in the 15 allowed championships
  const seenIds = new Set<number>();
  const seenFixtureKeys = new Set<string>();
  const rawCandidates: Array<{
    fixture: RawSportFixture;
    matchId: number;
    fixtureKey: string;
    league: string;
    homeTeam: string;
    awayTeam: string;
    homeLogo: string | null;
    awayLogo: string | null;
    kickoffUnix: number;
    classification: LeagueClassification;
    baseEventCount: number;
  }> = [];

  for (const fixture of upcomingFixtures) {
    if (!isValidRealFootballFixture(fixture, nowSec, dateKey)) continue;
    if (seenIds.has(fixture.I)) continue;
    const homeTeam = (fixture.O1 || '').trim();
    const awayTeam = (fixture.O2 || '').trim();
    if (!homeTeam || !awayTeam) continue;
    const fixtureKey = normalizeVipEliteFixtureKey(homeTeam, awayTeam);
    if (seenFixtureKeys.has(fixtureKey)) continue;

    const league = (fixture.L || '').trim();
    const classification = classifyLeague(league);
    // Strictly allow ONLY the 15 configured championships (Premier / Ligue 1 / Ligue 2)
    if (!classification.isPriority) continue;

    seenIds.add(fixture.I);
    seenFixtureKeys.add(fixtureKey);

    rawCandidates.push({
      fixture,
      matchId: fixture.I,
      fixtureKey,
      league,
      homeTeam,
      awayTeam,
      homeLogo: toLogoUrl(fixture.O1IMG),
      awayLogo: toLogoUrl(fixture.O2IMG),
      kickoffUnix: fixture.S!,
      classification,
      baseEventCount: Array.isArray(fixture.E) ? fixture.E.length : 0,
    });
  }

  // Sort: priority tier (D1 then D2), country order, market depth, earliest kickoff
  rawCandidates.sort((a, b) => {
    if (a.classification.priorityScore !== b.classification.priorityScore) {
      return b.classification.priorityScore - a.classification.priorityScore;
    }
    if (a.baseEventCount !== b.baseEventCount) {
      return b.baseEventCount - a.baseEventCount;
    }
    return a.kickoffUnix - b.kickoffUnix;
  });

  // Inspect up to 28 candidates against live 1xBet GetGameZip to verify team/match availability and >= 1.50 markets
  const toInspect = rawCandidates.slice(0, 28);
  let excludedUnavailableCount = 0;
  let excludedLowOddsCount = 0;
  const qualifiedPool: CandidateMatch[] = [];

  // Process in small batches to avoid hammering 1xBet while finishing quickly
  const batchSize = 6;
  for (let i = 0; i < toInspect.length; i += batchSize) {
    const batch = toInspect.slice(i, i + batchSize);
    const results = await Promise.all(
      batch.map(async (item) => {
        try {
          const zipRes = await extractAll1xBetOptionsFromZip(
            item.matchId,
            item.homeTeam,
            item.awayTeam
          );
          return { item, zipRes };
        } catch {
          return { item, zipRes: { zipAvailable: false, options: [] as VerifiedOneXBetOption[] } };
        }
      })
    );

    for (const { item, zipRes } of results) {
      if (!zipRes.zipAvailable) {
        excludedUnavailableCount += 1;
        continue;
      }
      const eligibleOptions = zipRes.options.filter(
        (o) => Number.isFinite(o.odds) && o.odds >= VIP_ELITE_MIN_ODDS
      );
      if (eligibleOptions.length === 0) {
        excludedLowOddsCount += 1;
        continue;
      }
      qualifiedPool.push({
        fixture: item.fixture,
        matchId: item.matchId,
        fixtureKey: item.fixtureKey,
        league: item.league,
        homeTeam: item.homeTeam,
        awayTeam: item.awayTeam,
        homeLogo: item.homeLogo,
        awayLogo: item.awayLogo,
        kickoffUnix: item.kickoffUnix,
        classification: item.classification,
        verifiedOptions: eligibleOptions,
        availableMarketCategories: Array.from(
          new Set(eligibleOptions.map((o) => o.marketFamily || o.marketCategory))
        ),
      });
    }

    if (qualifiedPool.length >= VIP_ELITE_MAX_PICKS + 3) {
      break;
    }
  }

  // Re-sort qualified matches so richest 1xBet markets and top divisions are picked first (max 15)
  qualifiedPool.sort((a, b) => {
    if (a.classification.priorityScore !== b.classification.priorityScore) {
      return b.classification.priorityScore - a.classification.priorityScore;
    }
    if (a.availableMarketCategories.length !== b.availableMarketCategories.length) {
      return b.availableMarketCategories.length - a.availableMarketCategories.length;
    }
    if (a.verifiedOptions.length !== b.verifiedOptions.length) {
      return b.verifiedOptions.length - a.verifiedOptions.length;
    }
    return a.kickoffUnix - b.kickoffUnix;
  });

  const selected = qualifiedPool.slice(0, VIP_ELITE_MAX_PICKS);

  if (selected.length === 0) {
    return {
      packVersion: VIP_ELITE_PACK_VERSION,
      dateKey,
      publishedAt: new Date().toISOString(),
      status: 'no_matches_today',
      sourceCount: rawCandidates.length,
      priorityCount: 0,
      fallbackCount: 0,
      aiModelUsed: 'none',
      picks: [],
      firstHalfZeroZeroPicks: [],
      highExactScorePicks: [],
      yellowCardsSpecialPicks: [],
      foulsSpecialPicks: [],
      cornersSpecialPicks: [],
      basketballPicks: [],
      tennisPicks: [],
      hockeyPicks: [],
      safePick: null,
      minOddsRequired: VIP_ELITE_MIN_ODDS,
      targetCount: VIP_ELITE_MAX_PICKS,
      excludedUnavailableCount,
      excludedLowOddsCount,
    };
  }

  // Run Gemini AI selection strictly grounded in real 1xBet options >= 1.50
  let selections = new Map<number, GeminiSelectionItem>();
  let modelUsed = 'fallback-balanced';
  try {
    const aiRes = await runGeminiSelection(dateKey, selected);
    selections = aiRes.selections;
    modelUsed = aiRes.modelUsed;
  } catch {
    // Fall back deterministically to the best verified >= 1.50 1xBet option per match
    selections = new Map();
    modelUsed = 'verified-1xbet-selector';
  }

  const picks: VipElitePickRecord[] = [];
  const finalSeenIds = new Set<number>();
  const finalSeenKeys = new Set<string>();
  const familyUsage = new Map<string, number>();

  for (const c of selected) {
    if (finalSeenIds.has(c.matchId) || finalSeenKeys.has(c.fixtureKey)) continue;
    const aiPick = selections.get(c.matchId);
    // Match exact verified 1xBet optionKey with odds >= 1.50
    let chosenOpt = aiPick
      ? c.verifiedOptions.find(
          (o) => o.optionKey === aiPick.optionKey && o.odds >= VIP_ELITE_MIN_ODDS
        )
      : undefined;

    if (!chosenOpt) {
      // Choose balanced verified option >= 1.50 while encouraging family diversity
      const ranked = [...c.verifiedOptions]
        .filter((o) => o.odds >= VIP_ELITE_MIN_ODDS)
        .sort((a, b) => {
          const score = (o: VerifiedOneXBetOption) => {
            const fam = o.marketFamily || o.marketCategory;
            const usedCount = familyUsage.get(fam) ?? 0;
            let s = o.impliedProbPct;
            if (o.odds >= 1.5 && o.odds <= 2.25) s += 24;
            else if (o.odds > 2.25 && o.odds <= 3.1) s += 12;
            else if (o.odds > 5.0) s -= 20;
            s -= usedCount * 8;
            return s;
          };
          return score(b) - score(a);
        });
      chosenOpt = ranked[0];
    }
    if (!chosenOpt || chosenOpt.odds < VIP_ELITE_MIN_ODDS) continue;

    const chosenFamily = chosenOpt.marketFamily || chosenOpt.marketCategory;
    familyUsage.set(chosenFamily, (familyUsage.get(chosenFamily) ?? 0) + 1);
    finalSeenIds.add(c.matchId);
    finalSeenKeys.add(c.fixtureKey);

    const rawProb = aiPick?.probability;
    const isExact = /score\s*exact/i.test(chosenFamily);
    const hasDualExact = Boolean(chosenOpt.secondarySelection);
    const probability =
      typeof rawProb === 'number' && Number.isFinite(rawProb)
        ? Math.max(isExact ? (hasDualExact ? 15 : 10) : 35, Math.min(hasDualExact ? 48 : 82, Math.round(rawProb)))
        : Math.max(isExact ? (hasDualExact ? 15 : 10) : 35, Math.min(hasDualExact ? 48 : 82, chosenOpt.impliedProbPct));

    const riskLevel: 'faible' | 'modéré' | 'élevé' =
      aiPick?.riskLevel === 'faible' || aiPick?.riskLevel === 'modéré' || aiPick?.riskLevel === 'élevé'
        ? aiPick.riskLevel
        : chosenOpt.odds <= 1.7
          ? 'faible'
          : chosenOpt.odds <= 2.35
            ? 'modéré'
            : 'élevé';

    const analysis =
      aiPick?.analysis && aiPick.analysis.trim().length > 8
        ? aiPick.analysis.trim()
        : hasDualExact
          ? `Double score exact vérifié sur 1xBet : ${chosenOpt.selection} (${chosenOpt.odds.toFixed(2)}) et ${chosenOpt.secondarySelection} (${chosenOpt.secondaryOdds?.toFixed(2)}) · Confiance combinée estimée à ${probability}%.`
          : `Option ${chosenOpt.marketCategory} vérifiée sur 1xBet à ${chosenOpt.odds.toFixed(2)} (≥ 1.50) · Probabilité estimée à ${probability}%.`;

    picks.push({
      matchId: c.matchId,
      fixtureKey: c.fixtureKey,
      league: c.league,
      countryLabel: c.classification.countryLabel,
      countryCode: c.classification.countryCode,
      divisionLabel: c.classification.divisionLabel,
      isPriorityLeague: c.classification.isPriority,
      homeTeam: c.homeTeam,
      awayTeam: c.awayTeam,
      homeLogo: c.homeLogo,
      awayLogo: c.awayLogo,
      kickoffUnix: c.kickoffUnix,
      marketCategory: chosenOpt.marketCategory,
      selection: chosenOpt.selection,
      secondarySelection: chosenOpt.secondarySelection,
      secondaryOdds: chosenOpt.secondaryOdds,
      secondaryProbability: chosenOpt.secondaryProbability,
      optionKey: chosenOpt.optionKey,
      odds: chosenOpt.odds,
      probability,
      impliedProbability: chosenOpt.impliedProbPct,
      riskLevel,
      analysis,
      availableMarkets: c.availableMarketCategories,
      availableOptionsCount: c.verifiedOptions.length,
      marketFamily: chosenFamily,
      periodLabel: chosenOpt.periodLabel ?? 'FT',
      statType: chosenOpt.statType,
      targetSide: chosenOpt.targetSide,
      direction: chosenOpt.direction,
      line: chosenOpt.line,
    });
  }

  // Lightweight Flashscore form/H2H enrichment (capped at 7s so generation stays snappy)
  await Promise.race([
    Promise.allSettled(
      picks.map(async (pick) => {
        try {
          const fsData = await fetchFlashscoreMatchData({
            homeTeam: pick.homeTeam,
            awayTeam: pick.awayTeam,
            league: pick.league,
            sportId: 1,
            kickoffUnix: pick.kickoffUnix,
          });
          if (!fsData) return;
          const cleanForm = (raw: string | undefined) =>
            (raw || '').toUpperCase().replace(/[^VNDWL]/g, '').slice(0, 5);
          const cca = fsData.cornersCardsAnalysis;
          const avgCorners =
            cca?.h2hAvg?.avgTotalCorners ||
            (cca?.homeAvg?.avgTotalCorners && cca?.awayAvg?.avgTotalCorners
              ? (cca.homeAvg.avgTotalCorners + cca.awayAvg.avgTotalCorners) / 2
              : null);
          const avgYellowCards =
            cca?.h2hAvg?.avgTotalYellowCards ||
            (cca?.homeAvg?.avgTotalYellowCards && cca?.awayAvg?.avgTotalYellowCards
              ? (cca.homeAvg.avgTotalYellowCards + cca.awayAvg.avgTotalYellowCards) / 2
              : null);
          if (fsData.homeForm5 || fsData.awayForm5 || (fsData.h2hTotals?.total ?? 0) > 0) {
            pick.flashscore = {
              homeForm5: cleanForm(fsData.homeForm5),
              awayForm5: cleanForm(fsData.awayForm5),
              homeRank: fsData.homeSnapshot && fsData.homeSnapshot.rank > 0 ? fsData.homeSnapshot.rank : null,
              homePts: fsData.homeSnapshot && fsData.homeSnapshot.rank > 0 ? fsData.homeSnapshot.pts ?? null : null,
              awayRank: fsData.awaySnapshot && fsData.awaySnapshot.rank > 0 ? fsData.awaySnapshot.rank : null,
              awayPts: fsData.awaySnapshot && fsData.awaySnapshot.rank > 0 ? fsData.awaySnapshot.pts ?? null : null,
              h2hTotal: fsData.h2hTotals?.total ?? 0,
              h2hHomeWins: fsData.h2hTotals?.homeWins ?? 0,
              h2hDraws: fsData.h2hTotals?.draws ?? 0,
              h2hAwayWins: fsData.h2hTotals?.awayWins ?? 0,
              h2hOver25: fsData.h2hTotals?.over25Count ?? 0,
              h2hBtts: fsData.h2hTotals?.bttsCount ?? 0,
              avgCorners: avgCorners && avgCorners > 0 ? Number(avgCorners.toFixed(1)) : null,
              avgFouls: null,
              avgYellowCards: avgYellowCards && avgYellowCards > 0 ? Number(avgYellowCards.toFixed(1)) : null,
            };
          }
        } catch {
          // Optional metadata only
        }
      })
    ),
    new Promise((resolve) => setTimeout(resolve, 7000)),
  ]);

  const rawPack: VipEliteDailyPackRecord = {
    packVersion: VIP_ELITE_PACK_VERSION,
    dateKey,
    publishedAt: new Date().toISOString(),
    status: picks.length > 0 ? 'ready' : 'no_matches_today',
    sourceCount: rawCandidates.length,
    priorityCount: picks.length,
    fallbackCount: 0,
    aiModelUsed: modelUsed,
    picks,
    firstHalfZeroZeroPicks: [],
    highExactScorePicks: [],
    yellowCardsSpecialPicks: [],
    foulsSpecialPicks: [],
    cornersSpecialPicks: [],
    basketballPicks: [],
    tennisPicks: [],
    hockeyPicks: [],
    safePick: null,
    minOddsRequired: VIP_ELITE_MIN_ODDS,
    targetCount: VIP_ELITE_MAX_PICKS,
    excludedUnavailableCount,
    excludedLowOddsCount,
  };
  return capVipElitePackToDailyLimit(rawPack, VIP_ELITE_MAX_PICKS);
}

/**
 * Enforce strict daily total cap (15 matches max):
 * - For v7+: strictly 1 best verified market per match, odds >= 1.50, 15 allowed countries only, legacy split arrays empty.
 * - For legacy v6 and earlier: preserve bounded caps while strictly removing disallowed leagues.
 */
export function capVipElitePackToDailyLimit(
  pack: VipEliteDailyPackRecord,
  maxTotal = VIP_ELITE_MAX_PICKS
): VipEliteDailyPackRecord {
  if ((pack.packVersion ?? 0) >= 7) {
    const seenIds = new Set<number>();
    const seenKeys = new Set<string>();
    const picks: VipElitePickRecord[] = [];
    for (const p of pack.picks ?? []) {
      if (picks.length >= maxTotal) break;
      if (!isAllowedEliteFootballLeague(p.league)) continue;
      if (typeof p.odds !== 'number' || p.odds < VIP_ELITE_MIN_ODDS) continue;
      if (seenIds.has(p.matchId) || seenKeys.has(p.fixtureKey)) continue;
      seenIds.add(p.matchId);
      seenKeys.add(p.fixtureKey);
      picks.push(p);
    }
    return {
      ...pack,
      status: picks.length > 0 ? pack.status : 'no_matches_today',
      picks,
      priorityCount: picks.length,
      fallbackCount: 0,
      firstHalfZeroZeroPicks: [],
      highExactScorePicks: [],
      yellowCardsSpecialPicks: [],
      foulsSpecialPicks: [],
      cornersSpecialPicks: [],
      basketballPicks: [],
      tennisPicks: [],
      hockeyPicks: [],
      safePick: null,
      minOddsRequired: pack.minOddsRequired ?? VIP_ELITE_MIN_ODDS,
      targetCount: pack.targetCount ?? maxTotal,
      excludedUnavailableCount: pack.excludedUnavailableCount ?? 0,
      excludedLowOddsCount: pack.excludedLowOddsCount ?? 0,
    };
  }

  const safeCandidate = pack.safePick ?? null;
  const safePick =
    safeCandidate &&
    (safeCandidate.sportId === 1
      ? isAllowedEliteFootballLeague(safeCandidate.league)
      : isAllowedEliteCountryLeague(safeCandidate.league))
      ? safeCandidate
      : null;
  const firstHalfUnder15 = (pack.firstHalfZeroZeroPicks ?? [])
    .filter(
      (p) =>
        p.direction === 'under' &&
        (p.line === 1.5 || /1\.5/.test(p.selection || '')) &&
        isAllowedEliteFootballLeague(p.league)
    )
    .slice(0, 2);
  const highExactScorePicks = (pack.highExactScorePicks ?? [])
    .filter((p) => isAllowedEliteFootballLeague(p.league))
    .slice(0, 2);
  const yellowCardsSpecialPicks = (pack.yellowCardsSpecialPicks ?? [])
    .filter((p) => isAllowedEliteFootballLeague(p.league))
    .slice(0, 1);
  const foulsSpecialPicks = (pack.foulsSpecialPicks ?? [])
    .filter((p) => isAllowedEliteFootballLeague(p.league))
    .slice(0, 1);
  const cornersSpecialPicks = (pack.cornersSpecialPicks ?? [])
    .filter((p) => isAllowedEliteFootballLeague(p.league))
    .slice(0, 1);
  const basketballPicks = (pack.basketballPicks ?? [])
    .filter((p) => isAllowedEliteCountryLeague(p.league))
    .slice(0, 1);

  const usedSpecialCount =
    (safePick ? 1 : 0) +
    firstHalfUnder15.length +
    highExactScorePicks.length +
    yellowCardsSpecialPicks.length +
    foulsSpecialPicks.length +
    cornersSpecialPicks.length +
    basketballPicks.length;

  const remainingForMain = Math.max(0, maxTotal - usedSpecialCount);
  const picks = (pack.picks ?? [])
    .filter((p) => isAllowedEliteFootballLeague(p.league))
    .slice(0, remainingForMain);
  const priorityCount = picks.length;
  const totalCount = usedSpecialCount + picks.length;

  return {
    ...pack,
    status: totalCount > 0 ? pack.status : 'no_matches_today',
    picks,
    priorityCount,
    fallbackCount: 0,
    firstHalfZeroZeroPicks: firstHalfUnder15,
    highExactScorePicks,
    yellowCardsSpecialPicks,
    foulsSpecialPicks,
    cornersSpecialPicks,
    basketballPicks,
    tennisPicks: [],
    hockeyPicks: [],
    safePick,
  };
}

export async function generateVipEliteFirstHalfUnder15Picks(options: {
  dateKey: string;
  upcomingFixtures: RawSportFixture[];
  excludeMatchIds?: Set<number>;
}): Promise<VipEliteFirstHalfZeroPick[]> {
  const { dateKey, upcomingFixtures, excludeMatchIds } = options;
  const nowSec = Math.floor(Date.now() / 1000);
  const seenIds = new Set<number>();
  const seenKeys = new Set<string>();
  const candidates: Array<{
    c: CandidateMatch;
    tightScore: number;
    turkey: boolean;
  }> = [];

  for (const fixture of upcomingFixtures) {
    if (!isValidRealFootballFixture(fixture, nowSec, dateKey)) continue;
    if (excludeMatchIds?.has(fixture.I)) continue;
    if (seenIds.has(fixture.I)) continue;
    const homeTeam = (fixture.O1 || '').trim();
    const awayTeam = (fixture.O2 || '').trim();
    if (!homeTeam || !awayTeam) continue;
    const fixtureKey = normalizeVipEliteFixtureKey(homeTeam, awayTeam);
    if (seenKeys.has(fixtureKey)) continue;
    const league = (fixture.L || '').trim();
    if (EXCLUDED_NOISE_RE.test(league)) continue;
    const classification = classifyLeague(league);
    // Strictly allow ONLY the 13 configured championships
    if (!classification.isPriority) continue;
    const verifiedOptions = extractVerifiedOptionsFromRaw(fixture);
    if (verifiedOptions.length === 0) continue;
    seenIds.add(fixture.I);
    seenKeys.add(fixtureKey);

    const getOpt = (k: string) => verifiedOptions.find((o) => o.optionKey === k)?.odds ?? null;
    const under25 = getOpt('UNDER_2.5');
    const over25 = getOpt('OVER_2.5');
    const bttsNo = getOpt('BTTS_NO');
    const turkey = isTurkeyLeague(league);
    const tightScore =
      (under25 ?? 2.35) * 10 +
      (bttsNo ?? 2.2) * 4 -
      (over25 && over25 < 1.65 ? -3 : 0) -
      (classification.isPriority ? 1.5 : 0) -
      (turkey ? 0.6 : 0);

    candidates.push({
      c: {
        fixture,
        matchId: fixture.I,
        fixtureKey,
        league,
        homeTeam,
        awayTeam,
        homeLogo: toLogoUrl(fixture.O1IMG),
        awayLogo: toLogoUrl(fixture.O2IMG),
        kickoffUnix: fixture.S!,
        classification,
        verifiedOptions,
        availableMarketCategories: Array.from(new Set(verifiedOptions.map((o) => o.marketCategory))),
      },
      tightScore,
      turkey,
    });
  }

  const topPool = candidates.sort((a, b) => a.tightScore - b.tightScore).slice(0, 12);
  const oddMap = new Map<number, number | null>();
  await Promise.race([
    Promise.allSettled(
      topPool.map(async (item) => {
        const data = await fetchRealExactScoresFrom1xBet(item.c.matchId);
        oddMap.set(item.c.matchId, data.firstHalfUnder15Odd);
      })
    ),
    new Promise((resolve) => setTimeout(resolve, 9000)),
  ]);

  const picks: VipEliteFirstHalfZeroPick[] = [];
  const ranked = topPool
    .map((item) => ({ ...item, oddUnder15: oddMap.get(item.c.matchId) ?? null }))
    .filter((item) => typeof item.oddUnder15 === 'number' && item.oddUnder15 >= 1.12)
    .sort((a, b) => (a.oddUnder15 ?? 99) - (b.oddUnder15 ?? 99));

  for (const item of ranked) {
    if (picks.length >= 3) break;
    const oddUnder15 = item.oddUnder15!;
    picks.push({
      matchId: item.c.matchId,
      fixtureKey: item.c.fixtureKey,
      league: item.c.league,
      countryLabel: item.c.classification.countryLabel,
      homeTeam: item.c.homeTeam,
      awayTeam: item.c.awayTeam,
      homeLogo: item.c.homeLogo,
      awayLogo: item.c.awayLogo,
      kickoffUnix: item.c.kickoffUnix,
      isTurkey: item.turkey,
      score: 'Moins de 1.5 buts',
      selection: 'Moins de 1.5 buts',
      marketLabel: '1ère MT · Total buts',
      direction: 'under',
      line: 1.5,
      odds: oddUnder15,
      probability: Math.max(52, Math.min(89, Math.round((1 / oddUnder15) * 94))),
    });
  }
  return picks;
}

export function buildVipElitePayload(options: {
  pack: VipEliteDailyPackRecord | null;
  dateKey: string;
  isVip: boolean;
  isAdmin: boolean;
  generating: boolean;
  error: string | null;
}) {
  const { pack, dateKey, isVip, isAdmin, generating, error } = options;
  const unlocked = Boolean(isVip || isAdmin);

  if (!pack) {
    return {
      dateKey,
      publishedAt: null,
      status: generating ? 'generating' : 'no_matches_today',
      isLocked: !unlocked,
      isVip,
      isAdmin,
      generating,
      error,
      sourceCount: 0,
      priorityCount: 0,
      fallbackCount: 0,
      totalPicks: 0,
      maxPicks: VIP_ELITE_MAX_PICKS,
      aiLabel: 'Intelligence Artificielle Gemini',
      priorityCountries: PRIORITY_COUNTRIES.map((c) => c.country),
      picks: [],
      firstHalfZeroZeroPicks: [],
      highExactScorePicks: [],
      yellowCardsSpecialPicks: [],
      foulsSpecialPicks: [],
      cornersSpecialPicks: [],
      basketballPicks: [],
      tennisPicks: [],
      hockeyPicks: [],
      safePick: null,
      packVersion: VIP_ELITE_PACK_VERSION,
      minOddsRequired: VIP_ELITE_MIN_ODDS,
      targetCount: VIP_ELITE_MAX_PICKS,
      qualifiedCount: 0,
      excludedUnavailableCount: 0,
      excludedLowOddsCount: 0,
      shortfallAlert: false,
      shortfallMessage: null,
    };
  }

  const cappedPack = capVipElitePackToDailyLimit(pack, VIP_ELITE_MAX_PICKS);
  const sanitizedPicks = cappedPack.picks.map((p) => {
    if (unlocked) {
      return p;
    }
    // Server-side gating for non-VIP visitors: never leak selection, market family, odds, probability, or analysis
    return {
      matchId: p.matchId,
      fixtureKey: p.fixtureKey,
      league: p.league,
      countryLabel: p.countryLabel,
      countryCode: p.countryCode,
      divisionLabel: p.divisionLabel,
      isPriorityLeague: p.isPriorityLeague,
      homeTeam: p.homeTeam,
      awayTeam: p.awayTeam,
      homeLogo: p.homeLogo,
      awayLogo: p.awayLogo,
      kickoffUnix: p.kickoffUnix,
      marketCategory: null,
      selection: null,
      secondarySelection: null,
      secondaryOdds: null,
      secondaryProbability: null,
      optionKey: null,
      odds: null,
      probability: null,
      impliedProbability: null,
      riskLevel: null,
      analysis: null,
      availableMarkets: [],
      availableOptionsCount: p.availableOptionsCount,
      marketFamily: null,
      periodLabel: null,
      statType: null,
      targetSide: null,
      direction: null,
      line: null,
    };
  });

  const sanitizedFirstHalf = (cappedPack.firstHalfZeroZeroPicks ?? [])
    .map((p) => {
      if (unlocked) return p;
      return {
        matchId: p.matchId,
        fixtureKey: p.fixtureKey,
        league: p.league,
        countryLabel: p.countryLabel,
        homeTeam: p.homeTeam,
        awayTeam: p.awayTeam,
        homeLogo: p.homeLogo,
        awayLogo: p.awayLogo,
        kickoffUnix: p.kickoffUnix,
        isTurkey: p.isTurkey,
        score: null,
        selection: null,
        marketLabel: null,
        direction: null,
        line: null,
        odds: null,
        probability: null,
      };
    });

  const sanitizedHighScores = (cappedPack.highExactScorePicks ?? []).map((p) => {
    if (unlocked) return p;
    return {
      matchId: p.matchId,
      fixtureKey: p.fixtureKey,
      league: p.league,
      countryLabel: p.countryLabel,
      homeTeam: p.homeTeam,
      awayTeam: p.awayTeam,
      homeLogo: p.homeLogo,
      awayLogo: p.awayLogo,
      kickoffUnix: p.kickoffUnix,
      isTurkey: p.isTurkey,
      scores: [],
    };
  });

  const sanitizeSpecialStatList = (list?: VipEliteSpecialStatPick[]) =>
    (list ?? []).map((p) => {
      if (unlocked) return p;
      return {
        statType: p.statType,
        matchId: p.matchId,
        fixtureKey: p.fixtureKey,
        league: p.league,
        countryLabel: p.countryLabel,
        homeTeam: p.homeTeam,
        awayTeam: p.awayTeam,
        homeLogo: p.homeLogo,
        awayLogo: p.awayLogo,
        kickoffUnix: p.kickoffUnix,
        isTurkey: p.isTurkey,
        direction: null,
        line: null,
        odds: null,
        probability: null,
      };
    });

  const sanitizeMultiSportList = (list?: VipEliteMultiSportPick[]) =>
    (list ?? []).map((p) => {
      if (unlocked) return p;
      return {
        sportId: p.sportId,
        sportLabel: p.sportLabel,
        matchId: p.matchId,
        fixtureKey: p.fixtureKey,
        league: p.league,
        homeTeam: p.homeTeam,
        awayTeam: p.awayTeam,
        homeLogo: p.homeLogo,
        awayLogo: p.awayLogo,
        kickoffUnix: p.kickoffUnix,
        marketCategory: null,
        selection: null,
        optionKey: null,
        odds: null,
        probability: null,
        impliedProbability: null,
        riskLevel: null,
        analysis: null,
        availableMarkets: [],
        availableOptionsCount: p.availableOptionsCount,
      };
    });

  const sanitizedSafePick = cappedPack.safePick
    ? unlocked
      ? cappedPack.safePick
      : {
          sportId: cappedPack.safePick.sportId,
          sportLabel: cappedPack.safePick.sportLabel,
          matchId: cappedPack.safePick.matchId,
          fixtureKey: cappedPack.safePick.fixtureKey,
          league: cappedPack.safePick.league,
          homeTeam: cappedPack.safePick.homeTeam,
          awayTeam: cappedPack.safePick.awayTeam,
          homeLogo: cappedPack.safePick.homeLogo,
          awayLogo: cappedPack.safePick.awayLogo,
          kickoffUnix: cappedPack.safePick.kickoffUnix,
          marketCategory: null,
          selection: null,
          optionKey: null,
          odds: null,
          probability: null,
          impliedProbability: null,
          riskLevel: null,
          analysis: null,
          availableMarkets: [],
          availableOptionsCount: cappedPack.safePick.availableOptionsCount,
          minOddsTarget: cappedPack.safePick.minOddsTarget,
        }
    : null;

  const sanitizedHighScoresCapped = sanitizedHighScores;
  const sanitizedYellow = sanitizeSpecialStatList(cappedPack.yellowCardsSpecialPicks);
  const sanitizedFouls = sanitizeSpecialStatList(cappedPack.foulsSpecialPicks);
  const sanitizedCorners = sanitizeSpecialStatList(cappedPack.cornersSpecialPicks);
  const sanitizedBasket = sanitizeMultiSportList(cappedPack.basketballPicks);
  const totalDisplayed =
    sanitizedPicks.length +
    sanitizedFirstHalf.length +
    sanitizedHighScoresCapped.length +
    sanitizedYellow.length +
    sanitizedFouls.length +
    sanitizedCorners.length +
    sanitizedBasket.length +
    (sanitizedSafePick ? 1 : 0);

  return {
    dateKey: cappedPack.dateKey,
    publishedAt: cappedPack.publishedAt,
    status: cappedPack.status,
    isLocked: !unlocked,
    isVip,
    isAdmin,
    generating,
    error,
    sourceCount: cappedPack.sourceCount,
    priorityCount: cappedPack.priorityCount,
    fallbackCount: cappedPack.fallbackCount,
    totalPicks: totalDisplayed,
    maxPicks: VIP_ELITE_MAX_PICKS,
    aiLabel: 'Intelligence Artificielle Gemini',
    priorityCountries: PRIORITY_COUNTRIES.map((c) => c.country),
    picks: sanitizedPicks,
    firstHalfZeroZeroPicks: sanitizedFirstHalf,
    highExactScorePicks: sanitizedHighScoresCapped,
    yellowCardsSpecialPicks: sanitizedYellow,
    foulsSpecialPicks: sanitizedFouls,
    cornersSpecialPicks: sanitizedCorners,
    basketballPicks: sanitizedBasket,
    tennisPicks: [],
    hockeyPicks: [],
    safePick: sanitizedSafePick,
    packVersion: cappedPack.packVersion ?? VIP_ELITE_PACK_VERSION,
    minOddsRequired: cappedPack.minOddsRequired ?? VIP_ELITE_MIN_ODDS,
    targetCount: cappedPack.targetCount ?? VIP_ELITE_MAX_PICKS,
    qualifiedCount: totalDisplayed,
    excludedUnavailableCount: cappedPack.excludedUnavailableCount ?? 0,
    excludedLowOddsCount: cappedPack.excludedLowOddsCount ?? 0,
    shortfallAlert: totalDisplayed < (cappedPack.targetCount ?? VIP_ELITE_MAX_PICKS),
    shortfallMessage:
      totalDisplayed === 0
        ? 'Aucun match autorisé ne dispose d’une option 1xBet vérifiée à cote ≥ 1.50 aujourd’hui.'
        : totalDisplayed < (cappedPack.targetCount ?? VIP_ELITE_MAX_PICKS)
          ? `${totalDisplayed} / ${cappedPack.targetCount ?? VIP_ELITE_MAX_PICKS} matchs qualifiés avec option 1xBet vérifiée à cote ≥ 1.50.`
          : null,
  };
}

export interface VipEliteTomorrowMatchRecord {
  matchId: number;
  fixtureKey: string;
  league: string;
  countryLabel: string;
  countryCode: string;
  divisionLabel: string;
  homeTeam: string;
  awayTeam: string;
  homeLogo: string | null;
  awayLogo: string | null;
  kickoffUnix: number;
  homeRank: number | null;
  awayRank: number | null;
  homeForm5: string;
  awayForm5: string;
  predictionStatus: 'pending_tomorrow';
}

export async function buildVipEliteTomorrowMatches(options: {
  tomorrowDateKey: string;
  upcomingFixtures: RawSportFixture[];
  maxMatches?: number;
}): Promise<{
  dateKey: string;
  generatedAt: string;
  count: number;
  totalAvailable: number;
  priorityCountries: string[];
  matches: VipEliteTomorrowMatchRecord[];
}> {
  const { tomorrowDateKey, upcomingFixtures, maxMatches = VIP_ELITE_MAX_PICKS } = options;
  const nowSec = Math.floor(Date.now() / 1000);
  const seenIds = new Set<number>();
  const seenKeys = new Set<string>();
  const candidates: Array<{
    matchId: number;
    fixtureKey: string;
    league: string;
    homeTeam: string;
    awayTeam: string;
    homeLogo: string | null;
    awayLogo: string | null;
    kickoffUnix: number;
    classification: LeagueClassification;
  }> = [];

  for (const fixture of upcomingFixtures) {
    if (!fixture?.I || !fixture.O1 || !fixture.O2) continue;
    if (typeof fixture.S !== 'number' || !Number.isFinite(fixture.S)) continue;
    if (fixture.S <= nowSec + 5 * 60) continue;
    if (getDateKeyFromUnix(fixture.S) !== tomorrowDateKey) continue;
    const league = (fixture.L || '').trim();
    const teams = `${fixture.O1} ${fixture.O2}`;
    if (EXCLUDED_SPECIAL_RE.test(league)) continue;
    if (EXCLUDED_VIRTUAL_RE.test(league) || EXCLUDED_VIRTUAL_RE.test(teams)) continue;
    if (EXCLUDED_NOISE_RE.test(league)) continue;
    if (seenIds.has(fixture.I)) continue;
    const homeTeam = (fixture.O1 || '').trim();
    const awayTeam = (fixture.O2 || '').trim();
    if (!homeTeam || !awayTeam) continue;
    const fixtureKey = normalizeVipEliteFixtureKey(homeTeam, awayTeam);
    if (seenKeys.has(fixtureKey)) continue;
    const classification = classifyLeague(league);
    if (!classification.isPriority) continue;

    seenIds.add(fixture.I);
    seenKeys.add(fixtureKey);
    candidates.push({
      matchId: fixture.I,
      fixtureKey,
      league,
      homeTeam,
      awayTeam,
      homeLogo: toLogoUrl(fixture.O1IMG),
      awayLogo: toLogoUrl(fixture.O2IMG),
      kickoffUnix: fixture.S,
      classification,
    });
  }

  candidates.sort((a, b) => {
    if (a.classification.priorityScore !== b.classification.priorityScore) {
      return b.classification.priorityScore - a.classification.priorityScore;
    }
    return a.kickoffUnix - b.kickoffUnix;
  });

  const selected = candidates.slice(0, maxMatches);
  const matches: VipEliteTomorrowMatchRecord[] = selected.map((c) => ({
    matchId: c.matchId,
    fixtureKey: c.fixtureKey,
    league: c.league,
    countryLabel: c.classification.countryLabel,
    countryCode: c.classification.countryCode,
    divisionLabel: c.classification.divisionLabel,
    homeTeam: c.homeTeam,
    awayTeam: c.awayTeam,
    homeLogo: c.homeLogo,
    awayLogo: c.awayLogo,
    kickoffUnix: c.kickoffUnix,
    homeRank: null,
    awayRank: null,
    homeForm5: '',
    awayForm5: '',
    predictionStatus: 'pending_tomorrow',
  }));

  // Optional real Flashscore enrichment for rank & last-5 form badges (capped at 5s; zero 1xBet odds verification)
  if (matches.length > 0) {
    const cleanForm = (raw: string | undefined) =>
      (raw || '')
        .toUpperCase()
        .replace(/W/g, 'V')
        .replace(/L/g, 'D')
        .replace(/[^VND]/g, '')
        .slice(0, 5);
    await Promise.race([
      Promise.allSettled(
        matches.map(async (m) => {
          try {
            const fsData = await fetchFlashscoreMatchData({
              homeTeam: m.homeTeam,
              awayTeam: m.awayTeam,
              league: m.league,
              sportId: 1,
              kickoffUnix: m.kickoffUnix,
            });
            if (!fsData) return;
            m.homeForm5 = cleanForm(fsData.homeForm5);
            m.awayForm5 = cleanForm(fsData.awayForm5);
            m.homeRank =
              fsData.homeSnapshot && fsData.homeSnapshot.rank > 0 ? fsData.homeSnapshot.rank : null;
            m.awayRank =
              fsData.awaySnapshot && fsData.awaySnapshot.rank > 0 ? fsData.awaySnapshot.rank : null;
          } catch {
            // Leave blank when unavailable (never fabricate)
          }
        })
      ),
      new Promise((resolve) => setTimeout(resolve, 5000)),
    ]);
  }

  return {
    dateKey: tomorrowDateKey,
    generatedAt: new Date().toISOString(),
    count: matches.length,
    totalAvailable: candidates.length,
    priorityCountries: PRIORITY_COUNTRIES.map((c) => c.country),
    matches,
  };
}

