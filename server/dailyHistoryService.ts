import {
  listAllFreeDailyPicks,
  listAllVipEliteDailyTotals,
  listDailyMatchHistory,
  upsertDailyMatchHistoryEntries,
  type DailyMatchHistoryEntry,
  type FreeDailyPickRecord,
  type VipEliteDailyTotalPickRecord,
} from './radarStore.ts';

export interface FinishedMatchLookupItem {
  id: number;
  sportId?: number;
  opp1?: string;
  opp2?: string;
  scoreBase?: string;
}

function normalizeTeamToken(name?: string): string {
  return String(name || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]/g, '');
}

function buildTeamPairKey(home?: string, away?: string): string {
  return `${normalizeTeamToken(home)}::${normalizeTeamToken(away)}`;
}

function parseFinalScore(raw?: string): { home: number; away: number; text: string } | null {
  if (!raw) return null;
  const m = String(raw).match(/(\d+)\s*[:\-]\s*(\d+)/);
  if (!m) return null;
  const home = Number(m[1]);
  const away = Number(m[2]);
  if (!Number.isFinite(home) || !Number.isFinite(away)) return null;
  return { home, away, text: `${home} - ${away}` };
}

function evaluateTotalPick(
  direction: 'over' | 'under',
  line: number,
  home: number,
  away: number
): 'won' | 'lost' | 'cancelled' {
  const total = home + away;
  if (total === line) return 'cancelled';
  if (direction === 'over') return total > line ? 'won' : 'lost';
  return total < line ? 'won' : 'lost';
}

function evaluateFreeSelection(
  pick: FreeDailyPickRecord,
  home: number,
  away: number
): 'won' | 'lost' | 'cancelled' {
  const sel = String(pick.selection || '').trim();
  const selNorm = sel
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
  const homeNorm = normalizeTeamToken(pick.homeTeam);
  const awayNorm = normalizeTeamToken(pick.awayTeam);
  const selCompact = normalizeTeamToken(sel);
  const total = home + away;

  // Total Over / Under
  const totalMatch = selNorm.match(/(plus|moins|over|under)\s+(?:de\s+)?(\d+(?:[.,]\d+)?)/i);
  if (totalMatch) {
    const dir: 'over' | 'under' = /plus|over/i.test(totalMatch[1]) ? 'over' : 'under';
    const line = Number(totalMatch[2].replace(',', '.'));
    if (Number.isFinite(line)) {
      return evaluateTotalPick(dir, line, home, away);
    }
  }

  // BTTS (Both Teams To Score)
  if (/deux\s+equipes\s+marquent|les\s+deux\s+marquent|\bbtts\b/i.test(selNorm)) {
    const bothScored = home > 0 && away > 0;
    const isNo = /\b(non|no)\b/i.test(selNorm);
    return (isNo ? !bothScored : bothScored) ? 'won' : 'lost';
  }

  // Double Chance
  if (/\(\s*1x\s*\)|\b1x\b/i.test(selNorm) || selNorm.includes('ou nul')) {
    if (homeNorm && selCompact.includes(homeNorm)) {
      return home >= away ? 'won' : 'lost';
    }
  }
  if (/\(\s*[x2]{2}\s*\)|\bx2\b|\b2x\b/i.test(selNorm) || selNorm.includes('nul ou')) {
    return away >= home ? 'won' : 'lost';
  }
  if (/\(\s*12\s*\)|\b12\b/i.test(selNorm) && !/vainqueur\s*\(\s*12\s*\)/i.test(pick.marketCategory || '')) {
    return home !== away ? 'won' : 'lost';
  }

  // Draw
  if (/\b(match\s*nul|nul|draw)\b/i.test(selNorm) && !selNorm.includes('ou')) {
    return home === away ? 'won' : 'lost';
  }

  // 1X2 / Winner
  if (homeNorm && selCompact.includes(homeNorm)) {
    return home > away ? 'won' : 'lost';
  }
  if (awayNorm && selCompact.includes(awayNorm)) {
    return away > home ? 'won' : 'lost';
  }

  return 'cancelled';
}

function buildLookup(items: FinishedMatchLookupItem[]) {
  const byId = new Map<number, { home: number; away: number; text: string }>();
  const byTeamPair = new Map<string, { home: number; away: number; text: string }>();
  for (const item of items) {
    const parsed = parseFinalScore(item?.scoreBase);
    if (!parsed) continue;
    if (item.id && Number.isFinite(Number(item.id))) {
      byId.set(Number(item.id), parsed);
    }
    const pairKey = buildTeamPairKey(item.opp1, item.opp2);
    if (pairKey !== '::') {
      byTeamPair.set(pairKey, parsed);
    }
  }
  return { byId, byTeamPair };
}

export function syncFinishedMatchesToHistory(params: {
  finishedFootball: FinishedMatchLookupItem[];
  finishedBasketball: FinishedMatchLookupItem[];
}): { added: number } {
  const footLookup = buildLookup(params.finishedFootball);
  const basketLookup = buildLookup(params.finishedBasketball);
  const nowIso = new Date().toISOString();
  const newEntries: DailyMatchHistoryEntry[] = [];

  const findScore = (sportId: 1 | 3, matchId: number, homeTeam: string, awayTeam: string) => {
    const lookup = sportId === 1 ? footLookup : basketLookup;
    return (
      lookup.byId.get(matchId) ??
      lookup.byTeamPair.get(buildTeamPairKey(homeTeam, awayTeam)) ??
      null
    );
  };

  // 1. Settle VIP Élite daily Total picks (3 Basket + 4 Football)
  for (const record of listAllVipEliteDailyTotals()) {
    const allVipPicks: VipEliteDailyTotalPickRecord[] = [
      ...record.basketballPicks,
      ...record.footballPicks,
    ];
    for (const pick of allVipPicks) {
      const score = findScore(pick.sportId, pick.matchId, pick.homeTeam, pick.awayTeam);
      if (!score) continue;
      const outcome = evaluateTotalPick(pick.direction, pick.line, score.home, score.away);
      newEntries.push({
        id: `vip:${record.dateKey}:${pick.sportId}:${pick.matchId}`,
        tier: 'vip',
        dateKey: record.dateKey,
        matchId: pick.matchId,
        sportId: pick.sportId,
        sportLabel: pick.sportLabel,
        league: pick.league,
        homeTeam: pick.homeTeam,
        awayTeam: pick.awayTeam,
        homeLogo: pick.homeLogo,
        awayLogo: pick.awayLogo,
        marketLabel: pick.sportId === 1 ? 'Total buts' : 'Total points',
        selection: pick.selection,
        odds: pick.odds,
        finalScore: score.text,
        homeScore: score.home,
        awayScore: score.away,
        outcome,
        settledAt: nowIso,
        capturedAt: pick.capturedAt || record.generatedAt,
      });
    }
  }

  // 2. Settle Gratuit Match daily picks (2 Football + 1 Basketball)
  for (const record of listAllFreeDailyPicks()) {
    const freePicks: FreeDailyPickRecord[] = [
      ...(record.footballPicks ?? []),
      ...(record.basketballPick ? [record.basketballPick] : []),
    ];
    for (const pick of freePicks) {
      const score = findScore(pick.sportId, pick.matchId, pick.homeTeam, pick.awayTeam);
      if (!score) continue;
      const outcome = evaluateFreeSelection(pick, score.home, score.away);
      newEntries.push({
        id: `free:${record.dateKey}:${pick.sportId}:${pick.matchId}`,
        tier: 'free',
        dateKey: record.dateKey,
        matchId: pick.matchId,
        sportId: pick.sportId,
        sportLabel: pick.sportLabel,
        league: pick.league,
        homeTeam: pick.homeTeam,
        awayTeam: pick.awayTeam,
        homeLogo: pick.homeLogo,
        awayLogo: pick.awayLogo,
        marketLabel: pick.marketCategory,
        selection: pick.selection,
        odds: pick.odds,
        finalScore: score.text,
        homeScore: score.home,
        awayScore: score.away,
        outcome,
        settledAt: nowIso,
        capturedAt: record.generatedAt,
      });
    }
  }

  const added = upsertDailyMatchHistoryEntries(newEntries);
  return { added };
}

function summarize(entries: DailyMatchHistoryEntry[]) {
  let won = 0;
  let lost = 0;
  let cancelled = 0;
  for (const e of entries) {
    if (e.outcome === 'won') won += 1;
    else if (e.outcome === 'lost') lost += 1;
    else cancelled += 1;
  }
  const decided = won + lost;
  return {
    total: entries.length,
    won,
    lost,
    cancelled,
    winRate: decided > 0 ? Math.round((won / decided) * 100) : null,
  };
}

export function buildDailyMatchHistoryPayload(limit = 150) {
  const entries = listDailyMatchHistory(limit);
  const vipEntries = entries.filter((e) => e.tier === 'vip');
  const freeEntries = entries.filter((e) => e.tier === 'free');
  return {
    updatedAt: new Date().toISOString(),
    summary: summarize(entries),
    vipSummary: summarize(vipEntries),
    freeSummary: summarize(freeEntries),
    entries,
  };
}
