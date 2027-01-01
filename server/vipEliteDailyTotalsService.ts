import { GoogleGenAI } from '@google/genai';
import type { RawSportFixture } from './freeDailyPicksService.ts';
import {
  getVipEliteDailyTotals,
  saveVipEliteDailyTotals,
  type VipEliteDailyTotalPickRecord,
  type VipEliteDailyTotalsRecord,
} from './radarStore.ts';

const GEMINI_API_KEY = process.env.GEMINI_API_KEY || '';
const ai = GEMINI_API_KEY
  ? new GoogleGenAI({
      apiKey: GEMINI_API_KEY,
      httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
    })
  : null;

const EXCLUDED_SPECIAL_RE =
  /statistiques|special|cartons|corners|tirs|fautes|hors-jeu|équipe\s*vs|équipes\s*vs|team\s*vs|teams\s*vs|vs\s*joueur|joueur\s*vs|alternatif|duels?\s*de\s*joueurs|points\s*des\s*joueurs/i;

const EXCLUDED_VIRTUAL_RE =
  /e-?sports?\s*battle|esoccer|virtual\s*ecomp|\bfifa\s*\d+|\bfc\s*2[4-9]\b|volta\s*daily|amateur\s*daily|cyber|\bvirtual\b|srl\b|simulated/i;

function toLogoUrl(images?: string[]): string | null {
  if (!Array.isArray(images) || images.length === 0) return null;
  const first = images[0];
  if (typeof first !== 'string' || !first.trim()) return null;
  const normalized = first.trim().replace(/^playerlogo\//i, '');
  return `https://v3.traincdn.com/sfiles/logo_teams/${encodeURIComponent(normalized)}`;
}

function normalizeTeamKey(home: string, away: string): string {
  const clean = (s: string) =>
    s
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-z0-9]/g, '');
  return `${clean(home)}::${clean(away)}`;
}

function isValidRealMatch(m: RawSportFixture, sportId: 1 | 3): boolean {
  if (!m?.I || !m.O1 || !m.O2) return false;
  const league = String(m.L || '');
  const teams = `${m.O1} ${m.O2}`;
  if (EXCLUDED_SPECIAL_RE.test(league) || EXCLUDED_SPECIAL_RE.test(teams)) return false;
  if (EXCLUDED_VIRTUAL_RE.test(league) || EXCLUDED_VIRTUAL_RE.test(teams)) return false;
  if (sportId === 3 && /\b3x3\b/i.test(league)) return false;
  return true;
}

interface TotalLineOption {
  line: number;
  overOdd: number;
  underOdd: number;
  balanceDiff: number;
}

function extractMainTotalLine(m: RawSportFixture, sportId: 1 | 3): TotalLineOption | null {
  if (!Array.isArray(m.E) || m.E.length === 0) return null;
  const byLine = new Map<number, { over?: number; under?: number }>();

  for (const ev of m.E) {
    if (ev?.G !== 17) continue;
    const line = Number(ev.P);
    const odd = Number(ev.C);
    if (!Number.isFinite(line) || !Number.isFinite(odd) || odd <= 1.05 || odd > 10) continue;
    // Ignore integer/quarter asian totals when cleaner .5 lines exist; still allow all real lines
    if (sportId === 1 && (line < 1.5 || line > 4.5)) continue;
    if (sportId === 3 && (line < 110 || line > 270)) continue;
    const entry = byLine.get(line) ?? {};
    if (ev.T === 9) entry.over = odd;
    else if (ev.T === 10) entry.under = odd;
    byLine.set(line, entry);
  }

  const options: TotalLineOption[] = [];
  for (const [line, odds] of byLine.entries()) {
    if (!odds.over || !odds.under) continue;
    // Prefer half-point (.5) lines so outcomes never push/void
    const isHalf = Math.abs((line * 10) % 10) === 5;
    const balanceDiff = Math.abs(odds.over - odds.under) + (isHalf ? 0 : 0.25);
    options.push({
      line,
      overOdd: Number(odds.over.toFixed(2)),
      underOdd: Number(odds.under.toFixed(2)),
      balanceDiff,
    });
  }

  if (options.length === 0) return null;
  options.sort((a, b) => a.balanceDiff - b.balanceDiff);
  return options[0];
}

interface TotalCandidate {
  sportId: 1 | 3;
  sportLabel: 'Football' | 'Basketball';
  matchId: number;
  league: string;
  homeTeam: string;
  awayTeam: string;
  homeLogo: string | null;
  awayLogo: string | null;
  kickoffUnix: number | null;
  isLive: boolean;
  totalLine: TotalLineOption;
  defaultDirection: 'over' | 'under';
  defaultOdds: number;
  oppositeOdds: number;
  impliedProbPct: number;
  defaultConfidence: number;
  priority: number;
}

function scoreLeaguePrestige(league: string, sportId: 1 | 3): number {
  if (sportId === 1) {
    if (
      /premier league|la liga|serie a|bundesliga|ligue 1|champions league|europa league|conference league|eredivisie|primeira liga|championship/i.test(
        league
      )
    ) {
      return 30;
    }
    if (/coupe|cup|super|serie b|segunda|ligue 2|mls|brasileir|liga mx/i.test(league)) {
      return 15;
    }
    return 5;
  }
  if (/nba|euroleague|eurocup|acb|lnb|serie a|bbl|super lig|vtb/i.test(league)) {
    return 30;
  }
  if (/ncaa|nbl|cba|pro a|g league/i.test(league)) {
    return 15;
  }
  return 5;
}

function getUtcDateKey(unix?: number | null): string {
  if (!unix || !Number.isFinite(unix)) return '';
  return new Date(unix * 1000).toISOString().slice(0, 10);
}

function buildCandidates(
  upcomingItems: RawSportFixture[],
  liveItems: RawSportFixture[],
  sportId: 1 | 3,
  targetCount: number,
  dateKey: string
): TotalCandidate[] {
  const seenMatchIds = new Set<number>();
  const seenTeamKeys = new Set<string>();
  const candidates: TotalCandidate[] = [];

  const consider = (m: RawSportFixture, isLive: boolean) => {
    if (!isValidRealMatch(m, sportId)) return;
    const matchId = Number(m.I);
    if (!Number.isFinite(matchId) || matchId <= 0 || seenMatchIds.has(matchId)) return;
    const teamKey = normalizeTeamKey(m.O1 || '', m.O2 || '');
    if (!teamKey || seenTeamKeys.has(teamKey)) return;

    const totalLine = extractMainTotalLine(m, sportId);
    if (!totalLine) return;

    // Pick slightly more probable real side (lower odd in a balanced 1xBet pair)
    const chooseOver = totalLine.overOdd <= totalLine.underOdd;
    const defaultDirection: 'over' | 'under' = chooseOver ? 'over' : 'under';
    const defaultOdds = chooseOver ? totalLine.overOdd : totalLine.underOdd;
    const oppositeOdds = chooseOver ? totalLine.underOdd : totalLine.overOdd;

    // Avoid extreme skewed odds
    if (defaultOdds < 1.38 || defaultOdds > 2.35) return;

    const invSum = 1 / defaultOdds + 1 / oppositeOdds;
    const fairProb = invSum > 0 ? Math.round(((1 / defaultOdds) / invSum) * 100) : 52;
    const confidence = Math.min(78, Math.max(50, fairProb + 4));

    const kickoff = typeof m.S === 'number' && m.S > 0 ? m.S : null;
    const isTodayUtc = getUtcDateKey(kickoff) === dateKey;
    const prestige = scoreLeaguePrestige(m.L || '', sportId);
    const balanceBonus = Math.max(0, 10 - totalLine.balanceDiff * 12);
    // Strictly deterministic ranking independent of current wall clock (nowSec)
    const priority = prestige + balanceBonus + (isTodayUtc ? 20 : 0);

    seenMatchIds.add(matchId);
    seenTeamKeys.add(teamKey);

    candidates.push({
      sportId,
      sportLabel: sportId === 1 ? 'Football' : 'Basketball',
      matchId,
      league: String(m.L || (sportId === 1 ? 'Football' : 'Basketball')).slice(0, 120),
      homeTeam: String(m.O1 || '').slice(0, 80),
      awayTeam: String(m.O2 || '').slice(0, 80),
      homeLogo: toLogoUrl(m.O1IMG),
      awayLogo: toLogoUrl(m.O2IMG),
      kickoffUnix: kickoff,
      isLive,
      totalLine,
      defaultDirection,
      defaultOdds,
      oppositeOdds,
      impliedProbPct: fairProb,
      defaultConfidence: confidence,
      priority,
    });
  };

  for (const m of upcomingItems) consider(m, false);
  for (const m of liveItems) consider(m, true);

  candidates.sort(
    (a, b) =>
      b.priority - a.priority ||
      (a.kickoffUnix ?? 0) - (b.kickoffUnix ?? 0) ||
      a.matchId - b.matchId
  );
  return candidates.slice(0, targetCount);
}

function formatSelectionLabel(
  sportId: 1 | 3,
  direction: 'over' | 'under',
  line: number
): string {
  const dirLabel = direction === 'over' ? 'Plus de' : 'Moins de';
  const unit = sportId === 1 ? 'buts' : 'pts';
  return `Total ${dirLabel} ${line} ${unit}`;
}

function buildFallbackRationale(c: TotalCandidate, direction: 'over' | 'under', odds: number): string {
  const opp = direction === 'over' ? c.totalLine.underOdd : c.totalLine.overOdd;
  const invSum = 1 / odds + 1 / opp;
  const fair = invSum > 0 ? Math.round(((1 / odds) / invSum) * 100) : c.impliedProbPct;
  const unit = c.sportId === 1 ? 'buts' : 'points';
  return `Ligne principale 1xBet (${c.totalLine.line} ${unit}) : probabilité implicite ajustée estimée à ~${fair}% sur ${formatSelectionLabel(c.sportId, direction, c.totalLine.line)} (@${odds.toFixed(2)} vs @${opp.toFixed(2)}). Estimation incertaine, sans garantie de résultat.`;
}

interface AiPickChoice {
  matchId: number;
  direction: 'over' | 'under';
  confidence: number;
  riskLevel: 'faible' | 'modéré' | 'élevé';
  rationale: string;
}

async function analyzeCandidatesWithGemini(
  candidates: TotalCandidate[]
): Promise<{ choices: Map<number, AiPickChoice>; engine: string }> {
  const choices = new Map<number, AiPickChoice>();
  if (!ai || candidates.length === 0) {
    return { choices, engine: 'quant-1xbet' };
  }

  const inputItems = candidates.map((c) => ({
    matchId: c.matchId,
    sport: c.sportLabel,
    league: c.league,
    match: `${c.homeTeam} vs ${c.awayTeam}`,
    line: c.totalLine.line,
    overOdd: c.totalLine.overOdd,
    underOdd: c.totalLine.underOdd,
  }));

  const prompt = `Analyse factuellement ces matchs VIP Élite pour le marché Total (${candidates.filter((c) => c.sportId === 1).length} Football = Total buts, ${candidates.filter((c) => c.sportId === 3).length} Basketball = Total points).
Règles strictes :
- Ne pas inventer de statistiques, blessures, météo, compositions ou sources externes non fournies.
- Choisis "over" ou "under" pour chaque matchId en te basant uniquement sur l'équilibre réel des cotes 1xBet et la cohérence de la ligne.
- Donne une justification concise (1 à 2 phrases en français), nuancée, précisant la probabilité implicite de la cote choisie.
- Calibre riskLevel sur "faible" | "modéré" | "élevé" (sois honnête : en absence d'historique détaillé, privilégie "modéré").

Matchs :
${JSON.stringify(inputItems)}`;

  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 14_000);
    const interaction = await Promise.race([
      ai.interactions.create({
        model: 'gemini-3.5-flash-lite',
        system_instruction:
          'Tu es un analyste sportif factuel et nuancé. Tu ne garantis jamais un résultat et tu n’inventes aucune donnée absente.',
        input: prompt,
        generation_config: { thinking_level: 'minimal' },
        store: false,
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: {
            type: 'object',
            properties: {
              picks: {
                type: 'array',
                items: {
                  type: 'object',
                  properties: {
                    matchId: { type: 'integer' },
                    direction: { type: 'string', enum: ['over', 'under'] },
                    confidence: { type: 'number' },
                    riskLevel: { type: 'string', enum: ['faible', 'modéré', 'élevé'] },
                    rationale: { type: 'string' },
                  },
                  required: ['matchId', 'direction', 'confidence', 'riskLevel', 'rationale'],
                },
              },
            },
            required: ['picks'],
          },
        },
      }),
      new Promise<never>((_, reject) =>
        controller.signal.addEventListener('abort', () => reject(new Error('timeout')))
      ),
    ]).finally(() => clearTimeout(timer));

    const text = interaction.output_text?.trim();
    if (!text) return { choices, engine: 'quant-1xbet' };
    const parsed = JSON.parse(text) as { picks?: AiPickChoice[] };
    if (Array.isArray(parsed.picks)) {
      for (const p of parsed.picks) {
        if (!p || typeof p.matchId !== 'number') continue;
        const dir: 'over' | 'under' = p.direction === 'under' ? 'under' : 'over';
        const risk: 'faible' | 'modéré' | 'élevé' =
          p.riskLevel === 'faible' || p.riskLevel === 'élevé' ? p.riskLevel : 'modéré';
        const conf = Math.min(82, Math.max(48, Math.round(Number(p.confidence) || 58)));
        const rationale = String(p.rationale || '').trim();
        if (rationale) {
          choices.set(p.matchId, {
            matchId: p.matchId,
            direction: dir,
            confidence: conf,
            riskLevel: risk,
            rationale: rationale.slice(0, 260),
          });
        }
      }
    }
    return { choices, engine: choices.size > 0 ? 'gemini-3.5-flash-lite' : 'quant-1xbet' };
  } catch {
    return { choices, engine: 'quant-1xbet' };
  }
}

export async function generateOrGetFrozenVipEliteDailyTotals(params: {
  dateKey: string;
  upcomingFootball: RawSportFixture[];
  liveFootball: RawSportFixture[];
  upcomingBasketball: RawSportFixture[];
  liveBasketball: RawSportFixture[];
}): Promise<VipEliteDailyTotalsRecord> {
  // STRICT FREEZE: Never analyze twice for the same dateKey
  const existing = getVipEliteDailyTotals(params.dateKey);
  if (
    existing &&
    existing.lockedForDay &&
    existing.footballPicks.length + existing.basketballPicks.length > 0
  ) {
    return existing;
  }

  const footCandidates = buildCandidates(params.upcomingFootball, params.liveFootball, 1, 4, params.dateKey);
  const basketCandidates = buildCandidates(params.upcomingBasketball, params.liveBasketball, 3, 3, params.dateKey);
  const allCandidates = [...basketCandidates, ...footCandidates];

  const { choices, engine } = await analyzeCandidatesWithGemini(allCandidates);
  const nowIso = new Date().toISOString();

  const toRecord = (c: TotalCandidate): VipEliteDailyTotalPickRecord => {
    const aiPick = choices.get(c.matchId);
    const direction = c.defaultDirection;
    const odds = direction === 'over' ? c.totalLine.overOdd : c.totalLine.underOdd;
    const oppositeOdds = direction === 'over' ? c.totalLine.underOdd : c.totalLine.overOdd;
    return {
      matchId: c.matchId,
      sportId: c.sportId,
      sportLabel: c.sportLabel,
      league: c.league,
      homeTeam: c.homeTeam,
      awayTeam: c.awayTeam,
      homeLogo: c.homeLogo,
      awayLogo: c.awayLogo,
      kickoffUnix: c.kickoffUnix,
      direction,
      line: c.totalLine.line,
      selection: formatSelectionLabel(c.sportId, direction, c.totalLine.line),
      odds,
      oppositeOdds,
      confidence: aiPick?.confidence ?? c.defaultConfidence,
      riskLevel: aiPick?.riskLevel ?? 'modéré',
      rationale: aiPick?.rationale || buildFallbackRationale(c, direction, odds),
      capturedAt: nowIso,
      matchStatus: c.isLive ? 'live' : 'upcoming',
      currentScore: '',
      minuteText: '',
      finalScore: null,
      outcome: 'pending',
    };
  };

  const record: VipEliteDailyTotalsRecord = {
    version: 1,
    dateKey: params.dateKey,
    generatedAt: nowIso,
    lockedForDay: true,
    analysisEngine: engine,
    footballPicks: footCandidates.map(toRecord),
    basketballPicks: basketCandidates.map(toRecord),
  };

  if (record.footballPicks.length + record.basketballPicks.length > 0) {
    return saveVipEliteDailyTotals(record);
  }
  return record;
}

function evaluateTotalOutcome(
  direction: 'over' | 'under',
  line: number,
  totalScore: number
): 'won' | 'lost' | 'cancelled' {
  if (totalScore === line) return 'cancelled';
  if (direction === 'over') return totalScore > line ? 'won' : 'lost';
  return totalScore < line ? 'won' : 'lost';
}

function formatLiveMinute(sc?: RawSportFixture['SC']): string {
  if (!sc) return 'EN DIRECT';
  if (typeof sc.TS === 'number' && sc.TS > 0) {
    return `${Math.floor(sc.TS / 60)}’`;
  }
  if (typeof sc.CPS === 'string' && sc.CPS.trim()) return sc.CPS.trim().slice(0, 18);
  if (typeof sc.SLS === 'string' && sc.SLS.trim()) return sc.SLS.trim().slice(0, 18);
  return 'LIVE';
}

export interface FinishedScoreLookup {
  id: number;
  scoreBase?: string;
}

export function enrichVipEliteTotalsWithLiveState(
  record: VipEliteDailyTotalsRecord,
  liveFootball: RawSportFixture[],
  liveBasketball: RawSportFixture[],
  finishedFootball: FinishedScoreLookup[],
  finishedBasketball: FinishedScoreLookup[]
): VipEliteDailyTotalsRecord {
  const liveById = new Map<number, RawSportFixture>();
  for (const m of liveFootball) if (m?.I) liveById.set(Number(m.I), m);
  for (const m of liveBasketball) if (m?.I) liveById.set(Number(m.I), m);

  const finById = new Map<number, string>();
  const parseBase = (raw?: string): string | null => {
    if (!raw) return null;
    const match = raw.match(/(\d+)\s*[:\-]\s*(\d+)/);
    return match ? `${match[1]}-${match[2]}` : null;
  };
  for (const g of finishedFootball) {
    const sc = parseBase(g.scoreBase);
    if (g?.id && sc) finById.set(Number(g.id), sc);
  }
  for (const g of finishedBasketball) {
    const sc = parseBase(g.scoreBase);
    if (g?.id && sc) finById.set(Number(g.id), sc);
  }

  const updatePick = (p: VipEliteDailyTotalPickRecord): VipEliteDailyTotalPickRecord => {
    const fin = finById.get(p.matchId);
    if (fin) {
      const [hStr, aStr] = fin.split('-');
      const total = Number(hStr) + Number(aStr);
      return {
        ...p,
        matchStatus: 'finished',
        currentScore: fin.replace('-', ' - '),
        finalScore: fin,
        minuteText: 'FT',
        outcome: Number.isFinite(total) ? evaluateTotalOutcome(p.direction, p.line, total) : 'pending',
      };
    }

    const live = liveById.get(p.matchId);
    if (live?.SC?.FS) {
      const s1 = Number(live.SC.FS.S1 ?? 0);
      const s2 = Number(live.SC.FS.S2 ?? 0);
      if (Number.isFinite(s1) && Number.isFinite(s2)) {
        const total = s1 + s2;
        const alreadyWonOver = p.direction === 'over' && total > p.line;
        return {
          ...p,
          matchStatus: 'live',
          currentScore: `${s1} - ${s2}`,
          minuteText: formatLiveMinute(live.SC),
          outcome: alreadyWonOver ? 'won' : 'pending',
        };
      }
    }

    return p;
  };

  return {
    ...record,
    footballPicks: record.footballPicks.map(updatePick),
    basketballPicks: record.basketballPicks.map(updatePick),
  };
}

export function maskVipEliteDailyTotalsPayload(params: {
  record: VipEliteDailyTotalsRecord;
  isVip: boolean;
  isAdmin: boolean;
}) {
  const unlocked = params.isVip || params.isAdmin;
  const maskPick = (p: VipEliteDailyTotalPickRecord) => ({
    ...p,
    selection: unlocked ? p.selection : null,
    odds: unlocked ? p.odds : null,
    oppositeOdds: unlocked ? p.oppositeOdds : null,
    confidence: unlocked ? p.confidence : null,
    riskLevel: unlocked ? p.riskLevel : null,
    rationale: unlocked ? p.rationale : null,
    line: unlocked ? p.line : null,
    direction: unlocked ? p.direction : null,
    locked: !unlocked,
  });

  return {
    version: params.record.version,
    dateKey: params.record.dateKey,
    generatedAt: params.record.generatedAt,
    lockedForDay: true,
    isVip: params.isVip,
    isAdmin: params.isAdmin,
    footballCount: params.record.footballPicks.length,
    basketballCount: params.record.basketballPicks.length,
    footballPicks: params.record.footballPicks.map(maskPick),
    basketballPicks: params.record.basketballPicks.map(maskPick),
  };
}
