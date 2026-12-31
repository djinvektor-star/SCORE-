// Real-time 1xBet Cyber Poker (Sport ID 167: Texas Hold'em & IndianPoker) decoder, analyzer & settled history tracker.
// Fetches live card states, market options, and finished-hand results directly from 1xBet Get1x2_VZip / GetGameZip.

import fs from 'node:fs';
import path from 'node:path';

const XBET_HOSTS = [
  'https://1xbit.com',
  'https://melbet.org',
  'https://1xbet.ci',
  'https://melbet.com',
] as const;

const POKER_HISTORY_FILE = path.join(process.cwd(), '.data', 'poker-history.json');
const MAX_POKER_HISTORY_ENTRIES = 100;
const POKER_SYNC_MIN_INTERVAL_MS = 6000;

export interface PokerCard {
  rank: number;
  suit: number;
  rankLabel: string;
  suitSymbol: '♠' | '♥' | '♦' | '♣';
  suitName: 'Pique' | 'Cœur' | 'Carreau' | 'Trèfle';
  isRed: boolean;
  display: string;
}

export interface PokerMarketOption {
  groupId: number;
  typeId: number;
  label: string;
  shortLabel: string;
  odds: number;
  impliedProbabilityPct: number;
  winnerSide?: 'p1' | 'draw' | 'p2';
  handName?: string;
}

export interface PokerMarketGroup {
  groupId: number;
  key: 'result' | 'combination' | 'winner_combo' | 'other';
  title: string;
  description: string;
  overroundPct: number | null;
  options: PokerMarketOption[];
}

export type PokerOutcome = 'won' | 'lost' | 'cancelled' | 'pending' | 'untracked';

export interface PokerTrackingInfo {
  predictedWinnerSide: 'p1' | 'draw' | 'p2' | null;
  predictedWinnerLabel: string | null;
  predictedWinnerOdds: number | null;
  predictedWinnerPct: number | null;
  predictedCombo: string | null;
  predictedComboOdds: number | null;
  predictedPhase: string | null;
  lockedAt: string | null;
  outcome: PokerOutcome;
  comboOutcome: PokerOutcome;
}

export interface PokerHistoryEntry {
  matchId: number;
  variant: 'texas_holdem' | 'indian_poker' | 'cyber_poker';
  variantLabel: string;
  player1Name: string;
  player2Name: string;
  firstSeenAt: string;
  updatedAt: string;
  finishedAt: string | null;
  phase: string;
  isFinished: boolean;
  predictedWinnerSide: 'p1' | 'draw' | 'p2' | null;
  predictedWinnerLabel: string | null;
  predictedWinnerOdds: number | null;
  predictedWinnerPct: number | null;
  predictedCombo: string | null;
  predictedComboOdds: number | null;
  predictedPhase: string | null;
  lockedAt: string | null;
  winnerSide: 'p1' | 'draw' | 'p2' | null;
  winnerLabel: string | null;
  winningCombination: string | null;
  player1Cards: PokerCard[];
  player2Cards: PokerCard[];
  boardCards: PokerCard[];
  player1Combination: string;
  player2Combination: string;
  outcome: PokerOutcome;
  comboOutcome: PokerOutcome;
}

export interface PokerHistorySummary {
  total: number;
  finishedCount: number;
  tracked: number;
  won: number;
  lost: number;
  cancelled: number;
  pending: number;
  untrackedFinished: number;
  winRate: number | null;
  comboTracked: number;
  comboWon: number;
  comboLost: number;
  comboWinRate: number | null;
}

export interface PokerHistoryPayload {
  updatedAt: string;
  summary: PokerHistorySummary;
  entries: PokerHistoryEntry[];
}

export interface PokerDetailedAnalysis {
  matchId: number;
  variant: 'texas_holdem' | 'indian_poker' | 'cyber_poker';
  variantLabel: string;
  phase: string;
  isFinished: boolean;
  infoText: string;
  statusText: string;
  timerText: string;
  remainingCards: number | null;
  totalDeckCards: number | null;
  player1Name: string;
  player2Name: string;
  player1Cards: PokerCard[];
  player2Cards: PokerCard[];
  boardCards: PokerCard[];
  player1Combination: string;
  player2Combination: string;
  winnerSide: 'p1' | 'draw' | 'p2' | null;
  winnerLabel: string | null;
  winningCombination: string | null;
  tracking?: PokerTrackingInfo | null;
  probabilities: {
    p1Pct: number;
    drawPct: number;
    p2Pct: number;
    overroundPct: number;
    favoriteSide: 'p1' | 'p2' | 'balanced';
    favoriteLabel: string;
    favoriteOdds: number | null;
  } | null;
  bestValueOption: PokerMarketOption | null;
  mostLikelyComboOption: PokerMarketOption | null;
  totalOptionsCount: number;
  marketGroups: PokerMarketGroup[];
  riskLevel: 'modéré' | 'élevé' | 'très élevé';
  analysisSummary: string;
  analysisPoints: string[];
  fetchedAt: string;
}

const RANK_LABELS: Record<number, string> = {
  2: '2',
  3: '3',
  4: '4',
  5: '5',
  6: '6',
  7: '7',
  8: '8',
  9: '9',
  10: '10',
  11: 'J',
  12: 'Q',
  13: 'K',
  14: 'A',
};

const SUIT_META: Record<
  number,
  { symbol: '♠' | '♥' | '♦' | '♣'; name: 'Pique' | 'Cœur' | 'Carreau' | 'Trèfle'; isRed: boolean }
> = {
  0: { symbol: '♣', name: 'Trèfle', isRed: false },
  1: { symbol: '♦', name: 'Carreau', isRed: true },
  2: { symbol: '♥', name: 'Cœur', isRed: true },
  3: { symbol: '♠', name: 'Pique', isRed: false },
};

// Official 1xBet Cyber Poker (SI=167) combination names decoded from G=9180 & G=9535
const HAND_NAMES_BY_9180: Record<number, string> = {
  9520: 'Carte haute',
  9521: 'Paire',
  9522: 'Deux paires',
  9523: 'Brelan',
  9524: 'Quinte',
  9525: 'Couleur',
  9526: 'Full',
  9527: 'Carré',
  9528: 'Quinte Flush',
};

const HAND_ORDER = [
  'Carte haute',
  'Paire',
  'Deux paires',
  'Brelan',
  'Quinte',
  'Couleur',
  'Full',
  'Carré',
  'Quinte Flush',
] as const;

function parseJsonValue<T>(raw: unknown, fallback: T): T {
  if (typeof raw !== 'string') return fallback;
  const trimmed = raw.trim();
  if (!trimmed) return fallback;
  try {
    return JSON.parse(trimmed) as T;
  } catch {
    return fallback;
  }
}

function normalizeCard(raw: Record<string, unknown>): PokerCard | null {
  // Texas Hold'em format: { Rank: "13", Suit: "3" }
  // IndianPoker format:   { CS: 1, CV: 9, V: 9 }
  const rawRank = raw.Rank ?? raw.CV ?? raw.V;
  const rawSuit = raw.Suit ?? raw.CS;
  const parsedRank = Number.parseInt(String(rawRank ?? ''), 10);
  const parsedSuit = Number.parseInt(String(rawSuit ?? '0'), 10);
  if (!Number.isFinite(parsedRank) || parsedRank < 1 || parsedRank > 14) return null;
  const rank = parsedRank === 1 ? 14 : parsedRank;
  const suit = Number.isFinite(parsedSuit) && parsedSuit >= 0 && parsedSuit <= 3 ? parsedSuit : 0;
  const rankLabel = RANK_LABELS[rank] || String(rank);
  const meta = SUIT_META[suit] || SUIT_META[0];
  return {
    rank,
    suit,
    rankLabel,
    suitSymbol: meta.symbol,
    suitName: meta.name,
    isRed: meta.isRed,
    display: `${rankLabel}${meta.symbol}`,
  };
}

function normalizeCardArray(raw: unknown): PokerCard[] {
  const parsed = parseJsonValue<unknown>(raw, []);
  if (!Array.isArray(parsed)) return [];
  return parsed
    .map((item) => (item && typeof item === 'object' ? normalizeCard(item as Record<string, unknown>) : null))
    .filter((c): c is PokerCard => c !== null);
}

function cleanQuotedString(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  const parsed = parseJsonValue<unknown>(raw, raw);
  return typeof parsed === 'string' ? parsed.trim() : String(raw).replace(/^"|"$/g, '').trim();
}

function round1(n: number): number {
  return Math.round(n * 10) / 10;
}

function decodeResultOption(typeId: number, p1Name: string, p2Name: string): {
  label: string;
  shortLabel: string;
  winnerSide?: 'p1' | 'draw' | 'p2';
} {
  if (typeId === 1) return { label: `Victoire ${p1Name}`, shortLabel: 'V1', winnerSide: 'p1' };
  if (typeId === 2) return { label: 'Égalité (Split Pot)', shortLabel: 'X', winnerSide: 'draw' };
  if (typeId === 3) return { label: `Victoire ${p2Name}`, shortLabel: 'V2', winnerSide: 'p2' };
  return { label: `Issue #${typeId}`, shortLabel: `T${typeId}` };
}

function decodeWinnerComboOption(
  typeId: number,
  p1Name: string,
  p2Name: string
): {
  label: string;
  shortLabel: string;
  winnerSide?: 'p1' | 'draw' | 'p2';
  handName?: string;
} {
  if (typeId >= 10716 && typeId <= 10724) {
    const hand = HAND_ORDER[typeId - 10716];
    return {
      label: `${p1Name} gagne · ${hand}`,
      shortLabel: `J1 · ${hand}`,
      winnerSide: 'p1',
      handName: hand,
    };
  }
  if (typeId >= 10726 && typeId <= 10734) {
    const hand = HAND_ORDER[typeId - 10726];
    return {
      label: `${p2Name} gagne · ${hand}`,
      shortLabel: `J2 · ${hand}`,
      winnerSide: 'p2',
      handName: hand,
    };
  }
  if (typeId >= 10738 && typeId <= 10746) {
    const hand = HAND_ORDER[typeId - 10738];
    return {
      label: `Égalité · ${hand}`,
      shortLabel: `X · ${hand}`,
      winnerSide: 'draw',
      handName: hand,
    };
  }
  return {
    label: `Combo exact #${typeId}`,
    shortLabel: `T${typeId}`,
  };
}

function buildMarketGroups(
  geRaw: unknown,
  p1Name: string,
  p2Name: string
): PokerMarketGroup[] {
  if (!Array.isArray(geRaw)) return [];
  const groups: PokerMarketGroup[] = [];

  for (const grpRaw of geRaw) {
    if (!grpRaw || typeof grpRaw !== 'object') continue;
    const grp = grpRaw as { G?: number; E?: unknown };
    const groupId = Number(grp.G);
    if (!Number.isFinite(groupId) || !Array.isArray(grp.E)) continue;

    const flatEvents = grp.E.flatMap((row) => (Array.isArray(row) ? row : [row])).filter(
      (ev): ev is { T?: number; C?: number; P?: number } =>
        Boolean(ev && typeof ev === 'object' && Number.isFinite(Number((ev as { C?: unknown }).C)))
    );
    if (flatEvents.length === 0) continue;

    let key: PokerMarketGroup['key'] = 'other';
    let title = `Options spéciales (G${groupId})`;
    let description = 'Marchés complémentaires proposés par 1xBet sur cette table.';

    if (groupId === 1) {
      key = 'result';
      title = 'Résultat de la manche (1X2)';
      description = 'Choisir le joueur gagnant ou l’égalité (partage du pot).';
    } else if (groupId === 9180) {
      key = 'combination';
      title = 'Combinaison gagnante';
      description = 'Miser sur la nature de la main qui remporte la manche (Paire, Deux paires, Couleur, Quinte…).';
    } else if (groupId === 9535) {
      key = 'winner_combo';
      title = 'Gagnant + Combinaison exacte';
      description = 'Pari combiné exact : joueur gagnant (ou égalité) associé à la main finale.';
    }

    const options: PokerMarketOption[] = flatEvents
      .map((ev) => {
        const typeId = Number(ev.T);
        const odds = Number(ev.C);
        if (!Number.isFinite(odds) || odds <= 1) return null;
        const impliedProbabilityPct = round1(100 / odds);

        if (groupId === 1) {
          const decoded = decodeResultOption(typeId, p1Name, p2Name);
          return {
            groupId,
            typeId,
            label: decoded.label,
            shortLabel: decoded.shortLabel,
            odds,
            impliedProbabilityPct,
            winnerSide: decoded.winnerSide,
          };
        }
        if (groupId === 9180) {
          const handName = HAND_NAMES_BY_9180[typeId] || `Combinaison #${typeId}`;
          return {
            groupId,
            typeId,
            label: handName,
            shortLabel: handName,
            odds,
            impliedProbabilityPct,
            handName,
          };
        }
        if (groupId === 9535) {
          const decoded = decodeWinnerComboOption(typeId, p1Name, p2Name);
          return {
            groupId,
            typeId,
            label: decoded.label,
            shortLabel: decoded.shortLabel,
            odds,
            impliedProbabilityPct,
            winnerSide: decoded.winnerSide,
            handName: decoded.handName,
          };
        }
        return {
          groupId,
          typeId,
          label: `Option #${typeId}${ev.P !== undefined ? ` (${ev.P})` : ''}`,
          shortLabel: `T${typeId}`,
          odds,
          impliedProbabilityPct,
        };
      })
      .filter((item): item is PokerMarketOption => item !== null)
      .sort((a, b) => {
        if (groupId === 1) return a.typeId - b.typeId;
        if (groupId === 9180) return a.odds - b.odds;
        if (groupId === 9535) {
          const sideRank = (s?: string) => (s === 'p1' ? 0 : s === 'draw' ? 1 : s === 'p2' ? 2 : 3);
          const diff = sideRank(a.winnerSide) - sideRank(b.winnerSide);
          return diff !== 0 ? diff : a.odds - b.odds;
        }
        return a.odds - b.odds;
      });

    if (options.length === 0) continue;

    const sumImplied = options.reduce((acc, o) => acc + 100 / o.odds, 0);
    const overroundPct =
      groupId === 1 || groupId === 9180 || groupId === 9535 ? round1(Math.max(0, sumImplied - 100)) : null;

    groups.push({ groupId, key, title, description, overroundPct, options });
  }

  const order: Record<PokerMarketGroup['key'], number> = {
    result: 0,
    combination: 1,
    winner_combo: 2,
    other: 3,
  };
  groups.sort((a, b) => order[a.key] - order[b.key]);
  return groups;
}

function formatPokerTimer(raw: string): string {
  const cleaned = cleanQuotedString(raw);
  if (!cleaned) return '';
  const match = cleaned.match(/(\d{2}):(\d{2}):(\d{2})/);
  if (match) {
    const mins = Number.parseInt(match[2], 10);
    const secs = Number.parseInt(match[3], 10);
    return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  }
  return cleaned;
}

function buildPokerInsights(params: {
  variant: PokerDetailedAnalysis['variant'];
  variantLabel: string;
  phase: string;
  isFinished: boolean;
  p1Name: string;
  p2Name: string;
  p1Cards: PokerCard[];
  p2Cards: PokerCard[];
  boardCards: PokerCard[];
  p1Combo: string;
  p2Combo: string;
  probabilities: PokerDetailedAnalysis['probabilities'];
  mostLikelyComboOption: PokerMarketOption | null;
  totalOptionsCount: number;
}): {
  riskLevel: PokerDetailedAnalysis['riskLevel'];
  analysisSummary: string;
  analysisPoints: string[];
} {
  const {
    variant,
    variantLabel,
    phase,
    isFinished,
    p1Name,
    p2Name,
    p1Cards,
    p2Cards,
    boardCards,
    p1Combo,
    p2Combo,
    probabilities,
    mostLikelyComboOption,
    totalOptionsCount,
  } = params;

  const points: string[] = [];

  if (variant === 'texas_holdem') {
    points.push(
      `Variante Texas Hold'em : 2 cartes privatives par joueur + jusqu'à 5 cartes communes (Flop / Turn / River). Phase actuelle : ${phase || 'Distribution'}.`
    );
  } else if (variant === 'indian_poker') {
    points.push(
      `Variante IndianPoker (3 cartes) : pas de Deux paires ni de Full ; la Couleur est statistiquement plus fréquente que la Quinte.`
    );
  }

  if (p1Cards.length > 0 || p2Cards.length > 0) {
    const p1Text = p1Cards.length ? p1Cards.map((c) => c.display).join(' ') : 'Non distribuées';
    const p2Text = p2Cards.length ? p2Cards.map((c) => c.display).join(' ') : 'Non distribuées';
    const boardText = boardCards.length ? ` · Board : ${boardCards.map((c) => c.display).join(' ')}` : '';
    points.push(`Cartes visibles : ${p1Name} [${p1Text}] vs ${p2Name} [${p2Text}]${boardText}.`);
  }

  if (p1Combo || p2Combo) {
    points.push(
      `Mains actuelles : ${p1Name} (${p1Combo || 'En attente'}) vs ${p2Name} (${p2Combo || 'En attente'}).`
    );
  }

  if (probabilities) {
    const edgeText =
      probabilities.favoriteSide === 'balanced'
        ? 'Équilibre quasi parfait entre les deux joueurs avant les prochaines cartes.'
        : `${probabilities.favoriteLabel} mène avec ${
            probabilities.favoriteSide === 'p1' ? probabilities.p1Pct : probabilities.p2Pct
          } % de probabilité normalisée (cote ${probabilities.favoriteOdds?.toFixed(2) ?? '—'}).`;
    points.push(`${edgeText} Marge bookmaker 1xBet sur le 1X2 : ~${probabilities.overroundPct.toFixed(1)} %.`);
  }

  if (mostLikelyComboOption) {
    points.push(
      `Combinaison gagnante la plus probable selon 1xBet : « ${mostLikelyComboOption.label} » @ ${mostLikelyComboOption.odds.toFixed(2)} (${mostLikelyComboOption.impliedProbabilityPct.toFixed(1)} % implicite).`
    );
  }

  points.push(
    `Gestion du risque : le Cyber Poker fonctionne en manches ultra-rapides (tirage RNG) — la variance sur une main isolée reste élevée, privilégiez de petites mises unitaires.`
  );

  let riskLevel: PokerDetailedAnalysis['riskLevel'] = 'élevé';
  if (probabilities) {
    const favPct = Math.max(probabilities.p1Pct, probabilities.p2Pct);
    if (favPct >= 72) riskLevel = 'modéré';
    else if (favPct <= 56) riskLevel = 'très élevé';
  } else {
    riskLevel = 'très élevé';
  }

  const analysisSummary = isFinished
    ? `Manche ${variantLabel} terminée. Consultez les cartes finales et la combinaison gagnante ci-dessous.`
    : probabilities
      ? `Analyse temps réel ${variantLabel} (${phase || 'En cours'}) : ${
          probabilities.favoriteSide === 'balanced'
            ? 'table équilibrée'
            : `${probabilities.favoriteLabel} est favori (${Math.max(probabilities.p1Pct, probabilities.p2Pct)} %)`
        } avec ${totalOptionsCount} option${totalOptionsCount > 1 ? 's' : ''} réelle${totalOptionsCount > 1 ? 's' : ''} ouverte${totalOptionsCount > 1 ? 's' : ''} sur 1xBet.`
      : `Table ${variantLabel} prête (${totalOptionsCount} option${totalOptionsCount > 1 ? 's' : ''} détectée${totalOptionsCount > 1 ? 's' : ''}). En attente de distribution des cartes.`;

  return { riskLevel, analysisSummary, analysisPoints: points };
}

export async function fetchPokerGameDetails(
  matchId: number,
  lang = 'fr'
): Promise<PokerDetailedAnalysis | null> {
  if (!Number.isFinite(matchId) || matchId <= 0) return null;

  let value: Record<string, unknown> | null = null;
  for (const host of XBET_HOSTS) {
    const url = `${host}/service-api/LiveFeed/GetGameZip?id=${encodeURIComponent(String(matchId))}&lng=${encodeURIComponent(lang)}&isSubGames=true&GroupEvents=true&grMode=4&marketType=1`;
    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 5000);
      const res = await fetch(url, {
        headers: {
          Accept: 'application/json',
          'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36',
        },
        signal: controller.signal,
      });
      clearTimeout(timeout);
      if (!res.ok) continue;
      const json = (await res.json()) as { Value?: Record<string, unknown> };
      if (json?.Value && typeof json.Value === 'object') {
        value = json.Value;
        break;
      }
    } catch {
      // Try next host
    }
  }

  if (!value) return null;

  const leagueRaw = String(value.L || value.LE || 'Cyber Poker');
  const isHoldem = /texas|hold/i.test(leagueRaw);
  const isIndian = /indian/i.test(leagueRaw);
  const variant: PokerDetailedAnalysis['variant'] = isHoldem
    ? 'texas_holdem'
    : isIndian
      ? 'indian_poker'
      : 'cyber_poker';
  const variantLabel = isHoldem ? "Texas Hold'em" : isIndian ? 'IndianPoker (3 cartes)' : leagueRaw;

  const p1Name = String(value.O1 || 'Joueur 1').trim() || 'Joueur 1';
  const p2Name = String(value.O2 || 'Joueur 2').trim() || 'Joueur 2';

  const sc = (value.SC && typeof value.SC === 'object' ? value.SC : {}) as Record<string, unknown>;
  const scStateArr = Array.isArray(sc.S) ? (sc.S as Array<{ Key?: string; Value?: unknown }>) : [];
  const stateMap = new Map<string, unknown>();
  for (const entry of scStateArr) {
    if (entry?.Key) stateMap.set(String(entry.Key), entry.Value);
  }

  const p1Cards = normalizeCardArray(stateMap.get('P1Cards') ?? stateMap.get('P1'));
  const p2Cards = normalizeCardArray(stateMap.get('P2Cards') ?? stateMap.get('P2'));
  const boardCards = normalizeCardArray(stateMap.get('Board'));

  const p1Combo = cleanQuotedString(stateMap.get('Combination1'));
  const p2Combo = cleanQuotedString(stateMap.get('Combination2'));

  const rawStatus = cleanQuotedString(stateMap.get('Status'));
  const stateCode = cleanQuotedString(stateMap.get('STATE'));
  const cps = String(sc.CPS || '').trim();
  const sls = String(sc.SLS || '').trim();
  const infoText = String(sc.I || '').trim();
  const isFinished = /termin|fini|finished|ended/i.test(`${cps} ${infoText} ${rawStatus}`);

  let phase = rawStatus || cps || '';
  if (!phase && isIndian) {
    if (stateCode === '0') phase = 'Avant distribution';
    else if (stateCode === '1') phase = '1ère carte distribuée';
    else if (stateCode === '2') phase = '2e carte distribuée';
    else if (stateCode === '3') phase = 'Abattage (Showdown)';
  }
  if (!phase) phase = isFinished ? 'Jeu terminé' : sls || 'En cours';

  let timerText = formatPokerTimer(String(stateMap.get('Timer') ?? ''));
  if (!timerText) {
    const ptRaw = Number.parseFloat(cleanQuotedString(stateMap.get('PT')));
    if (Number.isFinite(ptRaw) && ptRaw > 0) {
      timerText = `${Math.ceil(ptRaw)}s`;
    } else if (typeof sc.TS === 'number' && sc.TS > 0) {
      timerText = `${Math.floor(sc.TS)}s`;
    }
  }

  const rcRaw = Number.parseInt(cleanQuotedString(stateMap.get('RC')), 10);
  const acRaw = Number.parseInt(cleanQuotedString(stateMap.get('AC')), 10);
  const remainingCards = Number.isFinite(rcRaw) ? rcRaw : null;
  const totalDeckCards = Number.isFinite(acRaw) ? acRaw : null;

  const fsScore = (sc.FS && typeof sc.FS === 'object' ? sc.FS : {}) as { S1?: number; S2?: number };
  let winnerSide: 'p1' | 'draw' | 'p2' | null = null;
  let winnerLabel: string | null = null;
  if (isFinished) {
    if (fsScore.S1 === 1 && !fsScore.S2) {
      winnerSide = 'p1';
      winnerLabel = p1Name;
    } else if (fsScore.S2 === 1 && !fsScore.S1) {
      winnerSide = 'p2';
      winnerLabel = p2Name;
    } else if (fsScore.S1 === 1 && fsScore.S2 === 1) {
      winnerSide = 'draw';
      winnerLabel = 'Égalité (Split Pot)';
    } else if (/joueur 1|player 1/i.test(rawStatus) && /gagne|win/i.test(rawStatus)) {
      winnerSide = 'p1';
      winnerLabel = p1Name;
    } else if (/joueur 2|player 2/i.test(rawStatus) && /gagne|win/i.test(rawStatus)) {
      winnerSide = 'p2';
      winnerLabel = p2Name;
    } else if (/égalité|draw|split/i.test(rawStatus)) {
      winnerSide = 'draw';
      winnerLabel = 'Égalité (Split Pot)';
    }
  }

  let winningCombination: string | null = null;
  if (isFinished) {
    const rawFromWinner =
      winnerSide === 'p1'
        ? p1Combo
        : winnerSide === 'p2'
          ? p2Combo
          : winnerSide === 'draw'
            ? p1Combo || p2Combo
            : '';
    winningCombination = extractCanonicalHandName(rawFromWinner || rawStatus) || (rawFromWinner || null);
  }

  const marketGroups = buildMarketGroups(value.GE, p1Name, p2Name);
  const resultGroup = marketGroups.find((g) => g.key === 'result');
  const comboGroup = marketGroups.find((g) => g.key === 'combination');

  let probabilities: PokerDetailedAnalysis['probabilities'] = null;
  if (resultGroup && resultGroup.options.length > 0) {
    const p1Opt = resultGroup.options.find((o) => o.winnerSide === 'p1');
    const drawOpt = resultGroup.options.find((o) => o.winnerSide === 'draw');
    const p2Opt = resultGroup.options.find((o) => o.winnerSide === 'p2');
    const rawP1 = p1Opt ? 100 / p1Opt.odds : 0;
    const rawDraw = drawOpt ? 100 / drawOpt.odds : 0;
    const rawP2 = p2Opt ? 100 / p2Opt.odds : 0;
    const totalRaw = rawP1 + rawDraw + rawP2;
    if (totalRaw > 0) {
      const p1Pct = round1((rawP1 / totalRaw) * 100);
      const drawPct = drawOpt ? round1((rawDraw / totalRaw) * 100) : 0;
      const p2Pct = round1(Math.max(0, 100 - p1Pct - drawPct));
      const diff = Math.abs(p1Pct - p2Pct);
      const favoriteSide: 'p1' | 'p2' | 'balanced' =
        diff < 2.5 ? 'balanced' : p1Pct > p2Pct ? 'p1' : 'p2';
      const favoriteLabel =
        favoriteSide === 'p1' ? p1Name : favoriteSide === 'p2' ? p2Name : 'Équilibré';
      const favoriteOdds =
        favoriteSide === 'p1'
          ? p1Opt?.odds ?? null
          : favoriteSide === 'p2'
            ? p2Opt?.odds ?? null
            : null;
      probabilities = {
        p1Pct,
        drawPct,
        p2Pct,
        overroundPct: round1(Math.max(0, totalRaw - 100)),
        favoriteSide,
        favoriteLabel,
        favoriteOdds,
      };
    }
  }

  const bestValueOption =
    resultGroup?.options
      .filter((o) => o.odds >= 1.25 && o.odds <= 2.3)
      .sort((a, b) => a.odds - b.odds)[0] ?? null;

  const mostLikelyComboOption = comboGroup?.options[0] ?? null;
  const totalOptionsCount = marketGroups.reduce((sum, g) => sum + g.options.length, 0);

  const insights = buildPokerInsights({
    variant,
    variantLabel,
    phase,
    isFinished,
    p1Name,
    p2Name,
    p1Cards,
    p2Cards,
    boardCards,
    p1Combo,
    p2Combo,
    probabilities,
    mostLikelyComboOption,
    totalOptionsCount,
  });

  const analysis: PokerDetailedAnalysis = {
    matchId,
    variant,
    variantLabel,
    phase,
    isFinished,
    infoText,
    statusText: sls,
    timerText,
    remainingCards,
    totalDeckCards,
    player1Name: p1Name,
    player2Name: p2Name,
    player1Cards: p1Cards,
    player2Cards: p2Cards,
    boardCards,
    player1Combination: p1Combo,
    player2Combination: p2Combo,
    winnerSide,
    winnerLabel,
    winningCombination,
    probabilities,
    bestValueOption,
    mostLikelyComboOption,
    totalOptionsCount,
    marketGroups,
    riskLevel: insights.riskLevel,
    analysisSummary: insights.analysisSummary,
    analysisPoints: insights.analysisPoints,
    fetchedAt: new Date().toISOString(),
  };

  const trackedEntry = recordOrUpdatePokerHistoryEntry(analysis);
  analysis.tracking = toTrackingInfo(trackedEntry);
  return analysis;
}

function normalizeTextForHandMatch(raw: string): string {
  return raw
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim();
}

function extractCanonicalHandName(raw: string | null | undefined): string | null {
  if (!raw) return null;
  const s = normalizeTextForHandMatch(raw);
  if (!s) return null;
  // Ordered from most specific to least specific to avoid "paire" matching "deux paires".
  const patterns: Array<{ regex: RegExp; canonical: string }> = [
    { regex: /quinte\s*flush|straight\s*flush|royal\s*flush/, canonical: 'Quinte Flush' },
    { regex: /carre|four of a kind|quads/, canonical: 'Carré' },
    { regex: /full\s*house|\bfull\b/, canonical: 'Full' },
    { regex: /couleur|flush/, canonical: 'Couleur' },
    { regex: /quinte|straight/, canonical: 'Quinte' },
    { regex: /brelan|three of a kind|set|trips/, canonical: 'Brelan' },
    { regex: /deux\s*paires|two\s*pair/, canonical: 'Deux paires' },
    { regex: /\bpaire\b|\bpair\b/, canonical: 'Paire' },
    { regex: /carte\s*haute|high\s*card/, canonical: 'Carte haute' },
  ];
  for (const p of patterns) {
    if (p.regex.test(s)) return p.canonical;
  }
  return null;
}

function toTrackingInfo(entry: PokerHistoryEntry | null): PokerTrackingInfo | null {
  if (!entry) return null;
  return {
    predictedWinnerSide: entry.predictedWinnerSide,
    predictedWinnerLabel: entry.predictedWinnerLabel,
    predictedWinnerOdds: entry.predictedWinnerOdds,
    predictedWinnerPct: entry.predictedWinnerPct,
    predictedCombo: entry.predictedCombo,
    predictedComboOdds: entry.predictedComboOdds,
    predictedPhase: entry.predictedPhase,
    lockedAt: entry.lockedAt,
    outcome: entry.outcome,
    comboOutcome: entry.comboOutcome,
  };
}

let memoryHistoryCache: PokerHistoryEntry[] | null = null;
let lastSyncMs = 0;
let activeSyncPromise: Promise<PokerHistoryPayload> | null = null;

function loadPokerHistoryStore(): PokerHistoryEntry[] {
  if (memoryHistoryCache) return memoryHistoryCache;
  try {
    if (fs.existsSync(POKER_HISTORY_FILE)) {
      const raw = fs.readFileSync(POKER_HISTORY_FILE, 'utf8');
      const parsed = JSON.parse(raw) as unknown;
      if (Array.isArray(parsed)) {
        memoryHistoryCache = parsed.filter(
          (item): item is PokerHistoryEntry =>
            Boolean(item && typeof item === 'object' && Number.isFinite(Number((item as PokerHistoryEntry).matchId)))
        );
        return memoryHistoryCache;
      }
    }
  } catch {
    // Fallback to empty history if file is corrupt
  }
  memoryHistoryCache = [];
  return memoryHistoryCache;
}

function savePokerHistoryStore(entries: PokerHistoryEntry[]): void {
  const trimmed = entries
    .slice()
    .sort((a, b) => Date.parse(b.updatedAt || b.firstSeenAt) - Date.parse(a.updatedAt || a.firstSeenAt))
    .slice(0, MAX_POKER_HISTORY_ENTRIES);
  memoryHistoryCache = trimmed;
  try {
    const dir = path.dirname(POKER_HISTORY_FILE);
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }
    fs.writeFileSync(POKER_HISTORY_FILE, JSON.stringify(trimmed, null, 2), 'utf8');
  } catch {
    // Non-fatal on read-only filesystems
  }
}

function computePokerOutcomes(entry: PokerHistoryEntry): {
  outcome: PokerOutcome;
  comboOutcome: PokerOutcome;
} {
  let outcome: PokerOutcome = 'untracked';
  if (entry.predictedWinnerSide) {
    if (!entry.isFinished) {
      outcome = 'pending';
    } else if (!entry.winnerSide) {
      outcome = 'cancelled';
    } else {
      outcome = entry.winnerSide === entry.predictedWinnerSide ? 'won' : 'lost';
    }
  } else if (!entry.isFinished) {
    outcome = 'pending';
  }

  let comboOutcome: PokerOutcome = 'untracked';
  if (entry.predictedCombo) {
    if (!entry.isFinished) {
      comboOutcome = 'pending';
    } else {
      const actualCanonical = extractCanonicalHandName(entry.winningCombination);
      const predictedCanonical = extractCanonicalHandName(entry.predictedCombo);
      if (!actualCanonical) {
        comboOutcome = 'cancelled';
      } else if (predictedCanonical && actualCanonical === predictedCanonical) {
        comboOutcome = 'won';
      } else {
        comboOutcome = 'lost';
      }
    }
  } else if (!entry.isFinished) {
    comboOutcome = 'pending';
  }

  return { outcome, comboOutcome };
}

function pickInitialPrediction(analysis: PokerDetailedAnalysis): {
  predictedWinnerSide: 'p1' | 'draw' | 'p2' | null;
  predictedWinnerLabel: string | null;
  predictedWinnerOdds: number | null;
  predictedWinnerPct: number | null;
  predictedCombo: string | null;
  predictedComboOdds: number | null;
} {
  let predictedWinnerSide: 'p1' | 'draw' | 'p2' | null = null;
  let predictedWinnerLabel: string | null = null;
  let predictedWinnerOdds: number | null = null;
  let predictedWinnerPct: number | null = null;

  const resultOptions = analysis.marketGroups.find((g) => g.key === 'result')?.options ?? [];
  if (analysis.bestValueOption?.winnerSide) {
    predictedWinnerSide = analysis.bestValueOption.winnerSide;
    predictedWinnerLabel = analysis.bestValueOption.label;
    predictedWinnerOdds = analysis.bestValueOption.odds;
    if (analysis.probabilities) {
      predictedWinnerPct =
        predictedWinnerSide === 'p1'
          ? analysis.probabilities.p1Pct
          : predictedWinnerSide === 'p2'
            ? analysis.probabilities.p2Pct
            : analysis.probabilities.drawPct;
    }
  } else if (analysis.probabilities && analysis.probabilities.favoriteSide !== 'balanced') {
    const favSide = analysis.probabilities.favoriteSide;
    const opt = resultOptions.find((o) => o.winnerSide === favSide);
    predictedWinnerSide = favSide;
    predictedWinnerLabel = opt?.label ?? `Victoire ${analysis.probabilities.favoriteLabel}`;
    predictedWinnerOdds = opt?.odds ?? analysis.probabilities.favoriteOdds ?? null;
    predictedWinnerPct =
      favSide === 'p1' ? analysis.probabilities.p1Pct : analysis.probabilities.p2Pct;
  }

  const comboOpt = analysis.mostLikelyComboOption;
  const predictedCombo = comboOpt ? comboOpt.handName || comboOpt.label : null;
  const predictedComboOdds = comboOpt ? comboOpt.odds : null;

  return {
    predictedWinnerSide,
    predictedWinnerLabel,
    predictedWinnerOdds,
    predictedWinnerPct,
    predictedCombo,
    predictedComboOdds,
  };
}

function recordOrUpdatePokerHistoryEntry(analysis: PokerDetailedAnalysis): PokerHistoryEntry {
  const store = loadPokerHistoryStore();
  const nowIso = new Date().toISOString();
  const existingIdx = store.findIndex((e) => e.matchId === analysis.matchId);
  const existing = existingIdx >= 0 ? store[existingIdx] : null;

  let entry: PokerHistoryEntry;
  if (!existing) {
    // Only lock a prediction when the table is still live/pre-deal.
    // Hands first seen already finished are saved as "untracked" (never retroactively fabricated).
    const lockable = !analysis.isFinished ? pickInitialPrediction(analysis) : null;
    const hasLocked = Boolean(lockable?.predictedWinnerSide || lockable?.predictedCombo);
    entry = {
      matchId: analysis.matchId,
      variant: analysis.variant,
      variantLabel: analysis.variantLabel,
      player1Name: analysis.player1Name,
      player2Name: analysis.player2Name,
      firstSeenAt: nowIso,
      updatedAt: nowIso,
      finishedAt: analysis.isFinished ? nowIso : null,
      phase: analysis.phase,
      isFinished: analysis.isFinished,
      predictedWinnerSide: lockable?.predictedWinnerSide ?? null,
      predictedWinnerLabel: lockable?.predictedWinnerLabel ?? null,
      predictedWinnerOdds: lockable?.predictedWinnerOdds ?? null,
      predictedWinnerPct: lockable?.predictedWinnerPct ?? null,
      predictedCombo: lockable?.predictedCombo ?? null,
      predictedComboOdds: lockable?.predictedComboOdds ?? null,
      predictedPhase: hasLocked ? analysis.phase : null,
      lockedAt: hasLocked ? nowIso : null,
      winnerSide: analysis.winnerSide,
      winnerLabel: analysis.winnerLabel,
      winningCombination: analysis.winningCombination,
      player1Cards: analysis.player1Cards,
      player2Cards: analysis.player2Cards,
      boardCards: analysis.boardCards,
      player1Combination: analysis.player1Combination,
      player2Combination: analysis.player2Combination,
      outcome: 'untracked',
      comboOutcome: 'untracked',
    };
  } else {
    // Never overwrite an already-locked prediction once set.
    let predictedWinnerSide = existing.predictedWinnerSide;
    let predictedWinnerLabel = existing.predictedWinnerLabel;
    let predictedWinnerOdds = existing.predictedWinnerOdds;
    let predictedWinnerPct = existing.predictedWinnerPct;
    let predictedCombo = existing.predictedCombo;
    let predictedComboOdds = existing.predictedComboOdds;
    let predictedPhase = existing.predictedPhase;
    let lockedAt = existing.lockedAt;

    if (!analysis.isFinished && !existing.isFinished) {
      const candidate = pickInitialPrediction(analysis);
      if (!predictedWinnerSide && candidate.predictedWinnerSide) {
        predictedWinnerSide = candidate.predictedWinnerSide;
        predictedWinnerLabel = candidate.predictedWinnerLabel;
        predictedWinnerOdds = candidate.predictedWinnerOdds;
        predictedWinnerPct = candidate.predictedWinnerPct;
        predictedPhase = predictedPhase || analysis.phase;
        lockedAt = lockedAt || nowIso;
      }
      if (!predictedCombo && candidate.predictedCombo) {
        predictedCombo = candidate.predictedCombo;
        predictedComboOdds = candidate.predictedComboOdds;
        predictedPhase = predictedPhase || analysis.phase;
        lockedAt = lockedAt || nowIso;
      }
    }

    const becameFinished = analysis.isFinished && !existing.isFinished;
    entry = {
      ...existing,
      variant: analysis.variant,
      variantLabel: analysis.variantLabel,
      player1Name: analysis.player1Name,
      player2Name: analysis.player2Name,
      updatedAt: nowIso,
      finishedAt: existing.finishedAt || (becameFinished || analysis.isFinished ? nowIso : null),
      phase: analysis.phase,
      isFinished: existing.isFinished || analysis.isFinished,
      predictedWinnerSide,
      predictedWinnerLabel,
      predictedWinnerOdds,
      predictedWinnerPct,
      predictedCombo,
      predictedComboOdds,
      predictedPhase,
      lockedAt,
      winnerSide: analysis.winnerSide ?? existing.winnerSide,
      winnerLabel: analysis.winnerLabel ?? existing.winnerLabel,
      winningCombination: analysis.winningCombination ?? existing.winningCombination,
      player1Cards: analysis.player1Cards.length > 0 ? analysis.player1Cards : existing.player1Cards,
      player2Cards: analysis.player2Cards.length > 0 ? analysis.player2Cards : existing.player2Cards,
      boardCards: analysis.boardCards.length > 0 ? analysis.boardCards : existing.boardCards,
      player1Combination: analysis.player1Combination || existing.player1Combination,
      player2Combination: analysis.player2Combination || existing.player2Combination,
    };
  }

  const outcomes = computePokerOutcomes(entry);
  entry.outcome = outcomes.outcome;
  entry.comboOutcome = outcomes.comboOutcome;

  const next = store.slice();
  if (existingIdx >= 0) next[existingIdx] = entry;
  else next.unshift(entry);
  savePokerHistoryStore(next);
  return entry;
}

function buildPokerHistoryPayload(entries: PokerHistoryEntry[]): PokerHistoryPayload {
  const sorted = entries
    .slice()
    .sort((a, b) => Date.parse(b.finishedAt || b.updatedAt || b.firstSeenAt) - Date.parse(a.finishedAt || a.updatedAt || a.firstSeenAt));

  let finishedCount = 0;
  let won = 0;
  let lost = 0;
  let cancelled = 0;
  let pending = 0;
  let untrackedFinished = 0;
  let comboWon = 0;
  let comboLost = 0;

  for (const e of sorted) {
    if (e.isFinished) finishedCount++;
    if (e.outcome === 'won') won++;
    else if (e.outcome === 'lost') lost++;
    else if (e.outcome === 'cancelled') cancelled++;
    else if (e.outcome === 'pending') pending++;
    else if (e.outcome === 'untracked' && e.isFinished) untrackedFinished++;

    if (e.comboOutcome === 'won') comboWon++;
    else if (e.comboOutcome === 'lost') comboLost++;
  }

  const tracked = won + lost;
  const comboTracked = comboWon + comboLost;

  return {
    updatedAt: new Date().toISOString(),
    summary: {
      total: sorted.length,
      finishedCount,
      tracked,
      won,
      lost,
      cancelled,
      pending,
      untrackedFinished,
      winRate: tracked > 0 ? round1((won / tracked) * 100) : null,
      comboTracked,
      comboWon,
      comboLost,
      comboWinRate: comboTracked > 0 ? round1((comboWon / comboTracked) * 100) : null,
    },
    entries: sorted,
  };
}

async function fetchLivePokerGameIds(lang: string): Promise<number[]> {
  for (const host of XBET_HOSTS) {
    const url = `${host}/service-api/LiveFeed/Get1x2_VZip?sports=167&count=30&lng=${encodeURIComponent(lang)}`;
    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 5000);
      const res = await fetch(url, {
        headers: {
          Accept: 'application/json',
          'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36',
        },
        signal: controller.signal,
      });
      clearTimeout(timeout);
      if (!res.ok) continue;
      const json = (await res.json()) as { Value?: Array<{ I?: number }> };
      if (Array.isArray(json?.Value)) {
        return Array.from(
          new Set(
            json.Value.map((v) => Number(v?.I)).filter((id) => Number.isFinite(id) && id > 0)
          )
        );
      }
    } catch {
      // Try next host
    }
  }
  return [];
}

export async function syncAndGetPokerHistory(lang = 'fr'): Promise<PokerHistoryPayload> {
  const now = Date.now();
  if (activeSyncPromise) return activeSyncPromise;
  if (memoryHistoryCache && now - lastSyncMs < POKER_SYNC_MIN_INTERVAL_MS) {
    return buildPokerHistoryPayload(memoryHistoryCache);
  }

  activeSyncPromise = (async () => {
    try {
      const liveIds = await fetchLivePokerGameIds(lang);
      const existing = loadPokerHistoryStore();
      const pendingIds = existing
        .filter((e) => !e.isFinished)
        .slice(0, 12)
        .map((e) => e.matchId);
      const allIds = Array.from(new Set([...liveIds, ...pendingIds])).slice(0, 20);

      // Bounded concurrency so 1xBet responds fast without throttling
      const batchSize = 5;
      for (let i = 0; i < allIds.length; i += batchSize) {
        const batch = allIds.slice(i, i + batchSize);
        await Promise.allSettled(batch.map((id) => fetchPokerGameDetails(id, lang)));
      }

      lastSyncMs = Date.now();
      return buildPokerHistoryPayload(loadPokerHistoryStore());
    } finally {
      activeSyncPromise = null;
    }
  })();

  return activeSyncPromise;
}
