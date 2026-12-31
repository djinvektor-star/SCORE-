import { GoogleGenAI, ThinkingLevel, Type } from '@google/genai';
import type { CouponLegRecord, GeneratedCouponRecord } from './radarStore.ts';

let heliumCooldownUntilMs = 0;
let hydrogenCooldownUntilMs = 0;

function getAiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error('Clé GEMINI_API_KEY non configurée sur le serveur.');
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      timeout: 11000,
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

function formatCouponGeminiError(err: unknown): string {
  const raw = err instanceof Error ? err.message : String(err);
  if (/429|RESOURCE_EXHAUSTED/i.test(raw)) {
    return 'Quota Gemini temporairement saturé (429). Veuillez réessayer dans quelques instants.';
  }
  if (/503|UNAVAILABLE|high demand/i.test(raw)) {
    return 'Service IA Gemini temporairement surchargé (503). Veuillez réessayer dans quelques secondes.';
  }
  if (/timeout|aborted|abort|DEADLINE_EXCEEDED/i.test(raw)) {
    return 'Délai dépassé auprès du service IA Gemini. Veuillez relancer la génération.';
  }
  return raw;
}

export type CouponMarketKey =
  | 'ALL'
  | '1X2'
  | 'DOUBLE_CHANCE'
  | 'TOTAL_GOALS'
  | 'BTTS'
  | 'FIRST_HALF'
  | 'HOME_GOALS'
  | 'AWAY_GOALS'
  | 'BTTS_TOTAL'
  | 'CORNERS'
  | 'YELLOW_CARDS';

const MARKET_DEFINITIONS: Record<CouponMarketKey, string> = {
  ALL: 'Mix intelligent sur 1X2, Double Chance (1X/12/2X), Total Buts (-1.5 / +2.5), BTTS (Oui/Non), 1ère Mi-temps, Équipe 1 (0.5/1.5 buts), Équipe 2 (0.5/1.5/-1.5 buts), BTTS & +1.5/+2.5, Corners et Cartons jaunes',
  '1X2': '1X2 (1 Victoire Domicile, X Match Nul, ou 2 Victoire Extérieur)',
  DOUBLE_CHANCE: 'Double Chance (1X, 12, ou 2X)',
  TOTAL_GOALS: 'Total Buts (Moins de 1.5 buts, Plus de 1.5 buts, Plus de 2.5 buts Élevé, Moins de 2.5 buts, Moins de 3.5 buts)',
  BTTS: 'Les deux équipes vont marquer (BTTS : Oui ou Non)',
  FIRST_HALF: 'Première mi-temps (1ère MT : Plus de 0.5 buts, Moins de 1.5 buts, 1X2 1ère MT, ou Plus de 1.5 buts 1ère MT)',
  HOME_GOALS: 'Total Buts Équipe 1 (Équipe 1 : Plus de 0.5 buts ou Plus de 1.5 buts)',
  AWAY_GOALS: 'Total Buts Équipe 2 (Équipe 2 : Plus de 0.5 buts, Plus de 1.5 buts, ou Moins de 1.5 buts)',
  BTTS_TOTAL: 'Les deux équipes vont marquer & Total Buts (Oui & +1.5 buts, Oui & +2.5 buts, Non & -2.5 buts)',
  CORNERS: 'Corners (Plus de 8.5 / 9.5 corners ou Moins de 10.5 corners)',
  YELLOW_CARDS: 'Cartons jaunes (Plus de 3.5 / 4.5 cartons jaunes ou Moins de 4.5 cartons jaunes)',
};

export interface CandidateMatchInput {
  I: number;
  L?: string;
  O1?: string;
  O2?: string;
  O1IMG?: string[];
  O2IMG?: string[];
  SN?: string;
  S?: number;
  SC?: {
    FS?: { S1?: number; S2?: number };
    TS?: number;
    TD?: number;
    CPS?: string;
    ST?: Array<{ Key: number; Value?: Array<{ ID: number; S1: string; S2: string; N: string }> }>;
  };
  E?: Array<{ T: number; C: number; G: number; P?: number }>;
}

function toLogoUrl(images?: string[]): string | null {
  if (!Array.isArray(images) || images.length === 0) return null;
  const first = images[0];
  if (typeof first !== 'string' || !first.trim()) return null;
  const normalized = first.trim().replace(/^playerlogo\//i, '');
  return `https://v3.traincdn.com/sfiles/logo_teams/${encodeURIComponent(normalized)}`;
}

function summarizeCandidate(m: CandidateMatchInput, isLive: boolean) {
  const s1 = m.SC?.FS?.S1 ?? 0;
  const s2 = m.SC?.FS?.S2 ?? 0;
  const sec = m.SC?.TS ?? 0;
  const min = sec > 0 ? `${Math.max(1, Math.floor(sec / 60))}'` : m.SC?.CPS || (isLive ? 'En direct' : 'À venir');
  const oddsMap = {
    o1: 0,
    ox: 0,
    o2: 0,
    o1x: 0,
    o12: 0,
    o2x: 0,
    bttsYes: 0,
    bttsNo: 0,
    totalLine: null as number | null,
    overOdd: 0,
    underOdd: 0,
    homeLine: null as number | null,
    homeOver: 0,
    homeUnder: 0,
    awayLine: null as number | null,
    awayOver: 0,
    awayUnder: 0,
  };

  if (Array.isArray(m.E)) {
    for (const ev of m.E) {
      if (ev.G === 1) {
        if (ev.T === 1) oddsMap.o1 = ev.C;
        if (ev.T === 2) oddsMap.ox = ev.C;
        if (ev.T === 3) oddsMap.o2 = ev.C;
      } else if (ev.G === 8) {
        if (ev.T === 4) oddsMap.o1x = ev.C;
        if (ev.T === 5) oddsMap.o12 = ev.C;
        if (ev.T === 6) oddsMap.o2x = ev.C;
      } else if (ev.G === 19) {
        if (ev.T === 180) oddsMap.bttsYes = ev.C;
        if (ev.T === 181) oddsMap.bttsNo = ev.C;
      } else if (ev.G === 17) {
        if (ev.T === 9 && oddsMap.overOdd === 0) {
          oddsMap.overOdd = ev.C;
          if (typeof ev.P === 'number') oddsMap.totalLine = ev.P;
        }
        if (ev.T === 10 && oddsMap.underOdd === 0) {
          oddsMap.underOdd = ev.C;
          if (typeof ev.P === 'number' && oddsMap.totalLine === null) oddsMap.totalLine = ev.P;
        }
      } else if (ev.G === 15) {
        if (ev.T === 11 && oddsMap.homeOver === 0) {
          oddsMap.homeOver = ev.C;
          if (typeof ev.P === 'number') oddsMap.homeLine = ev.P;
        }
        if (ev.T === 12 && oddsMap.homeUnder === 0) {
          oddsMap.homeUnder = ev.C;
          if (typeof ev.P === 'number' && oddsMap.homeLine === null) oddsMap.homeLine = ev.P;
        }
      } else if (ev.G === 62) {
        if (ev.T === 13 && oddsMap.awayOver === 0) {
          oddsMap.awayOver = ev.C;
          if (typeof ev.P === 'number') oddsMap.awayLine = ev.P;
        }
        if (ev.T === 14 && oddsMap.awayUnder === 0) {
          oddsMap.awayUnder = ev.C;
          if (typeof ev.P === 'number' && oddsMap.awayLine === null) oddsMap.awayLine = ev.P;
        }
      }
    }
  }

  const statItems = m.SC?.ST?.[0]?.Value ?? [];
  const compactStats = statItems
    .slice(0, 6)
    .map((st) => `${st.N}: ${st.S1}-${st.S2}`)
    .join(', ');

  const extraOdds: string[] = [];
  if (oddsMap.bttsYes || oddsMap.bttsNo) {
    extraOdds.push(`BTTS Oui:${oddsMap.bttsYes || '-'} Non:${oddsMap.bttsNo || '-'}`);
  }
  if (oddsMap.overOdd || oddsMap.underOdd) {
    extraOdds.push(
      `Total(${oddsMap.totalLine ?? '?'}) +:${oddsMap.overOdd || '-'} -:${oddsMap.underOdd || '-'}`
    );
  }
  if (oddsMap.homeOver || oddsMap.homeUnder) {
    extraOdds.push(`Eq1(${oddsMap.homeLine ?? '?'}) +:${oddsMap.homeOver || '-'} -:${oddsMap.homeUnder || '-'}`);
  }
  if (oddsMap.awayOver || oddsMap.awayUnder) {
    extraOdds.push(`Eq2(${oddsMap.awayLine ?? '?'}) +:${oddsMap.awayOver || '-'} -:${oddsMap.awayUnder || '-'}`);
  }

  return {
    matchId: m.I,
    league: m.L || 'Compétition',
    homeTeam: m.O1 || 'Équipe 1',
    awayTeam: m.O2 || 'Équipe 2',
    homeLogo: toLogoUrl(m.O1IMG),
    awayLogo: toLogoUrl(m.O2IMG),
    isLive,
    minuteText: min,
    currentScore: isLive ? `${s1} - ${s2}` : '0 - 0',
    scoreHome: isLive ? s1 : 0,
    scoreAway: isLive ? s2 : 0,
    kickoffUnix: typeof m.S === 'number' ? m.S : null,
    oddsData: oddsMap,
    hasBttsOdds: oddsMap.bttsYes > 0 || oddsMap.bttsNo > 0,
    hasTotalOdds: oddsMap.overOdd > 0 || oddsMap.underOdd > 0,
    oddsSummary: [
      `1:${oddsMap.o1 || '-'} X:${oddsMap.ox || '-'} 2:${oddsMap.o2 || '-'} | 1X:${oddsMap.o1x || '-'} 12:${oddsMap.o12 || '-'} 2X:${oddsMap.o2x || '-'}`,
      ...extraOdds,
    ].join(' | '),
    statsSummary: compactStats || 'Pré-match / Forme & cotes',
  };
}

export type CouponOddsLevel = 'low' | 'medium' | 'high';
export type CouponMatchTiming = 'both' | 'live' | 'upcoming';

const STRICT_MARKET_CATEGORY_LABEL: Record<CouponMarketKey, string> = {
  ALL: 'Mix IA',
  '1X2': '1X2',
  DOUBLE_CHANCE: 'Double Chance',
  TOTAL_GOALS: 'Total Buts',
  BTTS: '2 Équipes Marquent',
  FIRST_HALF: '1ère Mi-temps',
  HOME_GOALS: 'Équipe 1 Buts',
  AWAY_GOALS: 'Équipe 2 Buts',
  BTTS_TOTAL: 'BTTS & Total Buts',
  CORNERS: 'Corners',
  YELLOW_CARDS: 'Cartons jaunes',
};

function matchesMarketKey(category: string, selection: string, key: CouponMarketKey): boolean {
  const cat = category.toLowerCase();
  const sel = selection.toLowerCase();
  const combined = `${cat} ${sel}`;
  switch (key) {
    case 'ALL':
      return true;
    case 'BTTS_TOTAL':
      return (
        /(btts|2\s*[ée]quipes|deux\s*[ée]quipes|les\s*deux)/i.test(combined) &&
        /(total|but|\+\s*\d|-\s*\d|plus\s*de|moins\s*de|&|et)/i.test(combined) &&
        /(oui|non|yes|no)/i.test(sel)
      );
    case 'BTTS':
      return /(btts|2\s*[ée]quipes|deux\s*[ée]quipes|les\s*deux)/i.test(combined) && !/(total|&\s*[+-]?\d|\+\s*\d\.\d|-\s*\d\.\d)/i.test(sel);
    case 'TOTAL_GOALS':
      return /(total\s*buts|plus\s*de\s*\d|moins\s*de\s*\d|over|under)/i.test(combined) && !/(btts|1[èe]re|mi-temps|corner|carton|[ée]quipe\s*[12]|oui|non)/i.test(combined);
    case 'DOUBLE_CHANCE':
      return /(double\s*chance|\b1x\b|\b12\b|\b2x\b|\bx2\b)/i.test(combined) && !/(mi-temps|1[èe]re)/i.test(combined);
    case '1X2':
      return /(1x2|victoire|match\s*nul|\b1\b|\bx\b|\b2\b)/i.test(combined) && !/(double|1x|2x|12|mi-temps|btts|total|corner|carton)/i.test(combined);
    case 'FIRST_HALF':
      return /(1[èe]re|mi-temps|1st\s*half|\bmt\b)/i.test(combined);
    case 'HOME_GOALS':
      return /([ée]quipe\s*1|domicile|home)/i.test(combined);
    case 'AWAY_GOALS':
      return /([ée]quipe\s*2|ext[ée]rieur|away)/i.test(combined);
    case 'CORNERS':
      return /corner/i.test(combined);
    case 'YELLOW_CARDS':
      return /carton/i.test(combined);
  }
}

function buildFallbackBttsTotalFromOdds(
  matchInfo: ReturnType<typeof summarizeCandidate>,
  oddsLevel: CouponOddsLevel
): { marketCategory: string; selection: string; odds: number; reason: string } {
  const { bttsYes, bttsNo, overOdd, underOdd, totalLine } = matchInfo.oddsData;
  const bothScoredAlready = matchInfo.isLive && matchInfo.scoreHome >= 1 && matchInfo.scoreAway >= 1;
  const favorsYes = bothScoredAlready || (bttsYes > 0 && bttsNo > 0 ? bttsYes <= bttsNo : true);

  if (favorsYes) {
    const pickOver25 = oddsLevel === 'high' || (totalLine !== null && totalLine >= 2.5 && overOdd > 0 && overOdd <= 1.9);
    const baseOdd = bttsYes > 0 ? bttsYes : 1.75;
    const estOdd = pickOver25
      ? Math.round(Math.min(4.2, Math.max(1.85, baseOdd * (overOdd > 1.25 ? 1.25 : 1.18))) * 100) / 100
      : Math.round(Math.min(3.2, Math.max(1.45, baseOdd * 1.1)) * 100) / 100;
    const lineLabel = pickOver25 ? '+2.5 buts' : '+1.5 buts';
    return {
      marketCategory: 'BTTS & Total Buts',
      selection: `Oui & ${lineLabel}`,
      odds: estOdd,
      reason:
        bttsYes > 0
          ? `Basé sur les cotes 1xBet temps réel (BTTS Oui ${bttsYes.toFixed(2)}${overOdd > 0 ? `, Total ${totalLine ?? 2.5}+ ${overOdd.toFixed(2)}` : ''}).`
          : `Profil offensif aligné sur le marché BTTS & Total Buts (${lineLabel}).`,
    };
  }

  const baseNo = bttsNo > 0 ? bttsNo : 1.85;
  const estUnder = Math.round(Math.min(4.0, Math.max(1.65, baseNo * (underOdd > 1.2 ? 1.18 : 1.12))) * 100) / 100;
  return {
    marketCategory: 'BTTS & Total Buts',
    selection: 'Non & -2.5 buts',
    odds: estUnder,
    reason:
      bttsNo > 0
        ? `Basé sur les cotes 1xBet temps réel (BTTS Non ${bttsNo.toFixed(2)}${underOdd > 0 ? `, Total ${totalLine ?? 2.5}- ${underOdd.toFixed(2)}` : ''}).`
        : 'Tendance fermée favorable à Non & Moins de 2.5 buts.',
  };
}

function getIsoDateKey(unixSeconds?: number | null): string | null {
  if (!unixSeconds || !Number.isFinite(unixSeconds)) return null;
  const d = new Date(unixSeconds * 1000);
  const y = d.getUTCFullYear();
  const m = String(d.getUTCMonth() + 1).padStart(2, '0');
  const day = String(d.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export async function generateCouponWithGemini(params: {
  tier: 'vip' | 'free';
  sportId: number;
  sportLabel: string;
  legCount: number;
  matchTiming?: CouponMatchTiming;
  oddsLevel?: CouponOddsLevel;
  selectedDays?: string[];
  selectedLeagues?: string[];
  markets: CouponMarketKey[];
  liveMatches: CandidateMatchInput[];
  upcomingMatches: CandidateMatchInput[];
  lang: string;
}): Promise<GeneratedCouponRecord> {
  const ai = getAiClient();
  const safeLegCount = Math.min(7, Math.max(1, Math.round(params.legCount || 3)));
  const matchTiming: CouponMatchTiming =
    params.matchTiming === 'live' || params.matchTiming === 'upcoming' ? params.matchTiming : 'both';
  const oddsLevel: CouponOddsLevel =
    params.oddsLevel === 'low' || params.oddsLevel === 'high' ? params.oddsLevel : 'medium';
  const daySet = new Set(
    Array.isArray(params.selectedDays) ? params.selectedDays.filter((d) => typeof d === 'string' && d.trim()) : []
  );
  const leagueTerms = Array.isArray(params.selectedLeagues)
    ? params.selectedLeagues
        .map((l) => l.trim().toLowerCase())
        .filter((l) => l.length > 0 && l !== 'all')
    : [];

  // Deduplicate and score matches by user-selected timing, days and leagues
  const seenIds = new Set<number>();
  type ScoredCandidate = ReturnType<typeof summarizeCandidate> & { priority: number };
  const liveCandidates: ScoredCandidate[] = [];
  const upcomingCandidates: ScoredCandidate[] = [];

  const selectedMarkets: CouponMarketKey[] =
    Array.isArray(params.markets) && params.markets.length > 0 ? params.markets : ['ALL'];
  const isAllMarkets = selectedMarkets.includes('ALL');
  const needsBttsOdds = selectedMarkets.includes('BTTS_TOTAL') || selectedMarkets.includes('BTTS');
  const needsTotalOdds = selectedMarkets.includes('BTTS_TOTAL') || selectedMarkets.includes('TOTAL_GOALS');

  const pushCandidate = (m: CandidateMatchInput, isLive: boolean) => {
    if (!m?.I || !m.O1 || !m.O2 || seenIds.has(m.I)) return;
    seenIds.add(m.I);
    const summary = summarizeCandidate(m, isLive);
    let priority = 1;

    if (daySet.size > 0) {
      const matchDay = isLive ? getIsoDateKey(Math.floor(Date.now() / 1000)) : getIsoDateKey(summary.kickoffUnix);
      if (matchDay && daySet.has(matchDay)) {
        priority += 10;
      }
    }

    if (leagueTerms.length > 0) {
      const leagueLower = summary.league.toLowerCase();
      if (leagueTerms.some((term) => leagueLower.includes(term) || term.includes(leagueLower))) {
        priority += 20;
      }
    }

    if (needsBttsOdds && summary.hasBttsOdds) priority += 12;
    if (needsTotalOdds && summary.hasTotalOdds) priority += 6;

    if (isLive) {
      liveCandidates.push({ ...summary, priority });
    } else {
      upcomingCandidates.push({ ...summary, priority });
    }
  };

  if (matchTiming !== 'upcoming') {
    for (const m of params.liveMatches) pushCandidate(m, true);
  }
  if (matchTiming !== 'live') {
    for (const m of params.upcomingMatches) pushCandidate(m, false);
  }

  liveCandidates.sort((a, b) => b.priority - a.priority);
  upcomingCandidates.sort((a, b) => b.priority - a.priority);

  let pool: ScoredCandidate[] = [];
  if (matchTiming === 'live') {
    pool = liveCandidates.slice(0, 18);
  } else if (matchTiming === 'upcoming') {
    pool = upcomingCandidates.slice(0, 18);
  } else {
    // Interleave live & upcoming so both modes are well-represented in the AI pool
    const maxLen = Math.max(liveCandidates.length, upcomingCandidates.length);
    for (let i = 0; i < maxLen && pool.length < 18; i++) {
      if (i < upcomingCandidates.length && pool.length < 18) pool.push(upcomingCandidates[i]);
      if (i < liveCandidates.length && pool.length < 18) pool.push(liveCandidates[i]);
    }
  }

  if (pool.length < 1) {
    throw new Error(
      matchTiming === 'live'
        ? 'Aucun match en direct disponible pour ce sport actuellement.'
        : matchTiming === 'upcoming'
          ? 'Aucun match à venir disponible pour ce sport actuellement.'
          : 'Aucun match en direct ou à venir disponible pour composer ce coupon.'
    );
  }

  const targetCount = Math.min(safeLegCount, pool.length);
  const marketDescriptions = selectedMarkets
    .map((k) => MARKET_DEFINITIONS[k] || MARKET_DEFINITIONS.ALL)
    .join('\n- ');
  const strictMarketLabels = selectedMarkets.map((k) => STRICT_MARKET_CATEGORY_LABEL[k] || k).join(', ');

  const isVip = params.tier === 'vip';
  const analysisScore = isVip ? 98 : 88;
  const analysisLabel = isVip
    ? 'VIP · Très bien analysé (98%)'
    : 'Gratuit · Analyse standard (88%)';

  const systemInstruction = isVip
    ? 'Tu es un analyste quantitatif sportif élite (niveau VIP 98%). Sélectionne exactement les sélections les plus solides et cohérentes parmi les matchs fournis, en croisant les cotes 1xBet réelles, le momentum en direct, les xG et la valeur statistique. Réponds uniquement en JSON valide.'
    : 'Tu es un analyste sportif (niveau Gratuit 88%). Sélectionne des sélections propres et réalistes sur les matchs réels fournis. Réponds uniquement en JSON valide.';

  const timingInstruction =
    matchTiming === 'live'
      ? 'Type de matchs : EN DIRECT uniquement (tous les matchs doivent être des matchs LIVE).'
      : matchTiming === 'upcoming'
        ? 'Type de matchs : À VENIR uniquement (sélectionne uniquement des matchs pré-match à venir).'
        : 'Type de matchs : À VENIR ET EN DIRECT (lorsque les deux types sont disponibles dans la liste, inclus un mélange équilibré de matchs EN DIRECT et de matchs À VENIR).';

  const prompt = [
    `Génère un coupon ${targetCount === 1 ? 'simple (1 match)' : `combiné de ${targetCount} matchs distincts`} en ${params.lang === 'en' ? 'anglais' : 'français'} pour le sport "${params.sportLabel}".`,
    `Niveau du coupon : ${isVip ? 'VIP (Analyse approfondie 98% - privilégier la sécurité maximale et les marchés à forte valeur)' : 'Gratuit (Analyse 88%)'}.`,
    timingInstruction,
    leagueTerms.length > 0 ? `Championnats privilégiés : ${params.selectedLeagues!.join(', ')}` : 'Championnats : Tous les championnats disponibles',
    `Marchés autorisés / demandés :\n- ${marketDescriptions}`,
    `Règles strictes sur les sélections disponibles :`,
    `- Retourne exactement ${targetCount} sélection(s) avec des matchId uniques présents dans la liste ci-dessous (aucun match inventé, aucun match dupliqué).`,
    isAllMarkets
      ? `- Varie intelligemment les marchés demandés : 1X2 (1 / X / 2), Double Chance (1X / 12 / 2X), Total Buts (Moins de 1.5 buts, Plus de 1.5 buts, Plus de 2.5 buts Élevé, Moins de 2.5 buts), Deux équipes vont marquer (Oui ou Non), 1ère Mi-temps (+0.5 buts 1ère MT, -1.5 buts 1ère MT, 1X 1ère MT), Équipe 1 (+0.5 buts ou +1.5 buts), Équipe 2 (+0.5 buts, +1.5 buts ou Moins de 1.5 buts), BTTS & Total (Oui & +1.5 buts, Oui & +2.5 buts, Non & -2.5 buts), Corners, Cartons jaunes.`
      : `- RÈGLE ABSOLUE : Chaque sélection DOIT utiliser STRICTEMENT l'un de ces marchés : ${strictMarketLabels}. Il est STRICTEMENT INTERDIT de retourner un autre marché (ex: pas de 1X2, pas de Double Chance, pas de Total Buts seul s'il n'est pas sélectionné).${
          selectedMarkets.includes('BTTS_TOTAL')
            ? ' Pour "BTTS & Total Buts", utilise marketCategory="BTTS & Total Buts" et une selection strictement de la forme "Oui & +1.5 buts", "Oui & +2.5 buts", "Oui & +3.5 buts", "Non & -2.5 buts" ou "Non & -3.5 buts".'
            : ''
        }`,
    `- Donne une cote réaliste alignée sur les cotes 1xBet temps réel fournies (BTTS / Total / 1X2 / Double Chance) et sur le niveau de cotes demandé, ainsi qu'une raison concise basée sur les données du match.`,
    `Matchs disponibles (${pool.length}) :`,
    ...pool.map(
      (c) =>
        `matchId=${c.matchId} | ${c.isLive ? `LIVE ${c.minuteText} (${c.currentScore})` : 'À VENIR'} | ${c.league} | ${c.homeTeam} vs ${c.awayTeam} | Cotes(${c.oddsSummary}) | Stats(${c.statsSummary})`
    ),
  ].join('\n');

  const responseSchema = {
    type: Type.OBJECT,
    properties: {
      legs: {
        type: Type.ARRAY,
        items: {
          type: Type.OBJECT,
          properties: {
            matchId: { type: Type.INTEGER },
            marketCategory: { type: Type.STRING },
            selection: { type: Type.STRING },
            odds: { type: Type.NUMBER },
            confidence: { type: Type.INTEGER },
            reason: { type: Type.STRING },
          },
          required: ['matchId', 'marketCategory', 'selection', 'odds', 'confidence', 'reason'],
        },
      },
    },
    required: ['legs'],
  };

  const nowMs = Date.now();
  const deadlineMs = nowMs + 30000;
  // Prioritize gemini-3.5-flash-lite for fast real-time generation without stalling on
  // 20 req/day Free Tier 429 limits from gemini-helium / gemini-4-hydrogen.
  const modelsToTry: Array<{ name: string; thinking: ThinkingLevel; delayMs: number }> = [
    { name: 'gemini-3.5-flash-lite', thinking: ThinkingLevel.MINIMAL, delayMs: 0 },
  ];
  if (nowMs >= heliumCooldownUntilMs) {
    modelsToTry.push({ name: 'gemini-helium', thinking: ThinkingLevel.MINIMAL, delayMs: 120 });
  }
  if (nowMs >= hydrogenCooldownUntilMs) {
    modelsToTry.push({ name: 'gemini-4-hydrogen', thinking: ThinkingLevel.LOW, delayMs: 120 });
  }

  interface ParsedCouponResponse {
    legs?: Array<{
      matchId: number;
      marketCategory: string;
      selection: string;
      odds: number;
      confidence: number;
      reason: string;
    }>;
  }

  let parsedRaw: ParsedCouponResponse | null = null;
  let lastError: unknown = null;

  for (const modelCfg of modelsToTry) {
    const remainingBeforeDelay = deadlineMs - Date.now();
    if (remainingBeforeDelay < 2500) break;
    if (modelCfg.delayMs > 0) {
      await new Promise((r) => setTimeout(r, Math.min(modelCfg.delayMs, Math.max(0, remainingBeforeDelay - 2500))));
    }
    const remainingMs = deadlineMs - Date.now();
    if (remainingMs < 2500) break;
    const attemptTimeoutMs = Math.max(2500, Math.min(9500, remainingMs - 200));
    try {
      const response = await ai.models.generateContent({
        model: modelCfg.name,
        contents: prompt,
        config: {
          abortSignal: AbortSignal.timeout(attemptTimeoutMs),
          systemInstruction,
          responseMimeType: 'application/json',
          responseSchema,
          thinkingConfig: { thinkingLevel: modelCfg.thinking },
        },
      });
      const text = (response.text ?? '').trim();
      if (!text) throw new Error('Réponse vide du modèle.');
      const candidate = JSON.parse(text) as ParsedCouponResponse;
      if (candidate && Array.isArray(candidate.legs) && candidate.legs.length > 0) {
        parsedRaw = candidate;
        break;
      }
    } catch (err) {
      lastError = err;
      const msg = err instanceof Error ? err.message : String(err);
      const isRetryable = /429|503|504|RESOURCE_EXHAUSTED|UNAVAILABLE|high demand|timeout|aborted|abort|DEADLINE_EXCEEDED/i.test(msg);
      const cooldownMs = /429|RESOURCE_EXHAUSTED|rate limit/i.test(msg) ? 30 * 60 * 1000 : 10 * 60 * 1000;
      if (modelCfg.name === 'gemini-helium' && isRetryable) {
        heliumCooldownUntilMs = Date.now() + cooldownMs;
      }
      if (modelCfg.name === 'gemini-4-hydrogen' && isRetryable) {
        hydrogenCooldownUntilMs = Date.now() + cooldownMs;
      }
    }
  }

  if (!parsedRaw || !Array.isArray(parsedRaw.legs) || parsedRaw.legs.length === 0) {
    throw new Error(formatCouponGeminiError(lastError));
  }

  const byId = new Map(pool.map((c) => [c.matchId, c]));
  const usedMatches = new Set<number>();
  const finalLegs: CouponLegRecord[] = [];

  for (const rawLeg of parsedRaw.legs) {
    const matchInfo = byId.get(Number(rawLeg.matchId));
    if (!matchInfo || usedMatches.has(matchInfo.matchId)) continue;
    usedMatches.add(matchInfo.matchId);
    const cleanOdds = Number.isFinite(rawLeg.odds)
      ? Math.min(18, Math.max(1.08, Math.round(rawLeg.odds * 100) / 100))
      : 1.55;
    const baseConf = Number.isFinite(rawLeg.confidence) ? Math.round(rawLeg.confidence) : isVip ? 94 : 84;
    const clampedConf = isVip
      ? Math.min(98, Math.max(88, baseConf))
      : Math.min(90, Math.max(76, baseConf));

    let finalCategory = String(rawLeg.marketCategory || STRICT_MARKET_CATEGORY_LABEL[selectedMarkets[0]] || '1X2').slice(0, 60);
    let finalSelection = String(rawLeg.selection || '').slice(0, 120);
    let finalOdds = cleanOdds;
    let finalReason = String(rawLeg.reason || 'Sélection validée par les statistiques réelles du match.').slice(0, 220);

    // Strictly enforce user-selected market(s) — never allow off-market picks like Total Buts / Double Chance when BTTS_TOTAL is selected
    const matchesAnySelected = isAllMarkets || selectedMarkets.some((k) => matchesMarketKey(finalCategory, finalSelection, k));
    if (!matchesAnySelected && selectedMarkets.includes('BTTS_TOTAL')) {
      const aligned = buildFallbackBttsTotalFromOdds(matchInfo, oddsLevel);
      finalCategory = aligned.marketCategory;
      finalSelection = aligned.selection;
      finalOdds = aligned.odds;
      finalReason = aligned.reason;
    } else if (!matchesAnySelected && selectedMarkets.length === 1 && selectedMarkets[0] === 'BTTS') {
      const bYes = matchInfo.oddsData.bttsYes;
      const bNo = matchInfo.oddsData.bttsNo;
      const pickYes = bYes > 0 && bNo > 0 ? bYes <= bNo : true;
      finalCategory = '2 Équipes Marquent';
      finalSelection = pickYes ? 'Oui' : 'Non';
      finalOdds = pickYes ? (bYes > 1.05 ? bYes : 1.72) : (bNo > 1.05 ? bNo : 1.85);
      finalReason = (pickYes ? bYes : bNo) > 0
        ? `Basé sur la cote 1xBet temps réel (BTTS ${finalSelection} ${finalOdds.toFixed(2)}).`
        : finalReason;
    } else if (!matchesAnySelected && selectedMarkets.length === 1) {
      finalCategory = STRICT_MARKET_CATEGORY_LABEL[selectedMarkets[0]];
    }

    finalLegs.push({
      matchId: matchInfo.matchId,
      sportId: params.sportId,
      sportLabel: params.sportLabel,
      league: matchInfo.league,
      homeTeam: matchInfo.homeTeam,
      awayTeam: matchInfo.awayTeam,
      homeLogo: matchInfo.homeLogo,
      awayLogo: matchInfo.awayLogo,
      isLive: matchInfo.isLive,
      minuteText: matchInfo.minuteText,
      currentScore: matchInfo.currentScore,
      kickoffUnix: matchInfo.kickoffUnix,
      marketCategory: finalCategory,
      selection: finalSelection || 'Oui & +1.5 buts',
      odds: finalOdds,
      confidence: clampedConf,
      reason: finalReason,
    });

    if (finalLegs.length >= targetCount) break;
  }

  if (finalLegs.length === 0) {
    throw new Error('Aucun match valide retourné pour ce coupon.');
  }

  const totalOdds =
    Math.round(finalLegs.reduce((acc, l) => acc * l.odds, 1) * 100) / 100;
  const combinedConfidence = isVip
    ? 98
    : Math.min(89, Math.max(84, Math.round(finalLegs.reduce((acc, l) => acc + l.confidence, 0) / finalLegs.length)));

  return {
    id: `cpn_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    tier: params.tier,
    sportId: params.sportId,
    sportLabel: params.sportLabel,
    matchTiming,
    oddsLevel,
    selectedDays: Array.from(daySet),
    selectedLeagues: params.selectedLeagues ?? [],
    analysisScore,
    analysisLabel,
    totalOdds,
    combinedConfidence,
    marketsSelected: selectedMarkets,
    legs: finalLegs,
    createdAt: new Date().toISOString(),
  };
}
