import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import type {
  DailyMatchHistoryEntry,
  FreeDailyPicksRecord,
} from './radarStore.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const PROJECT_ROOT = path.resolve(__dirname, '..');

let cachedCfg: { projectId: string; databaseId: string } | null = null;

function getFirestoreBase(): string | null {
  if (!cachedCfg) {
    try {
      const cfgPath = [
        path.join(PROJECT_ROOT, 'firebase-applet-config.json'),
        path.join(process.cwd(), 'firebase-applet-config.json'),
      ].find((p) => fs.existsSync(p));
      if (!cfgPath) return null;
      const cfg = JSON.parse(fs.readFileSync(cfgPath, 'utf-8')) as {
        projectId?: string;
        firestoreDatabaseId?: string;
      };
      if (!cfg.projectId) return null;
      cachedCfg = {
        projectId: cfg.projectId,
        databaseId:
          cfg.firestoreDatabaseId ||
          'ai-studio-livefeed1x-a0be2da8-850d-410f-899d-8c2b6f44fb53',
      };
    } catch {
      return null;
    }
  }
  return `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
    cachedCfg.projectId
  )}/databases/${encodeURIComponent(cachedCfg.databaseId)}/documents`;
}

type RestValue =
  | { stringValue: string }
  | { integerValue: string }
  | { doubleValue: number }
  | { booleanValue: boolean }
  | { timestampValue: string }
  | { nullValue: null };

function fromVal(v?: RestValue): unknown {
  if (!v) return undefined;
  if ('stringValue' in v) return v.stringValue;
  if ('integerValue' in v) return Number(v.integerValue);
  if ('doubleValue' in v) return Number(v.doubleValue);
  if ('booleanValue' in v) return v.booleanValue;
  if ('timestampValue' in v) return v.timestampValue;
  if ('nullValue' in v) return null;
  return undefined;
}

const freePicksRestCache = new Map<
  string,
  { checkedAt: number; record: FreeDailyPicksRecord | null }
>();

export async function fetchSharedFreeDailyPicksFromFirestore(
  dateKey: string
): Promise<FreeDailyPicksRecord | null> {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateKey)) return null;
  const cached = freePicksRestCache.get(dateKey);
  const now = Date.now();
  // Once found, cache longer since Firestore doc is immutable
  if (cached && cached.record && now - cached.checkedAt < 10 * 60 * 1000) {
    return cached.record;
  }
  if (cached && !cached.record && now - cached.checkedAt < 60 * 1000) {
    return null;
  }

  const base = getFirestoreBase();
  if (!base) return null;

  try {
    const res = await fetch(`${base}/dailyFreePicks/${encodeURIComponent(dateKey)}`, {
      signal: AbortSignal.timeout(4000),
    });
    if (!res.ok) {
      freePicksRestCache.set(dateKey, { checkedAt: now, record: null });
      return null;
    }
    const doc = (await res.json()) as { fields?: Record<string, RestValue> };
    const rawJson = fromVal(doc.fields?.payloadJson);
    if (typeof rawJson !== 'string' || rawJson.length < 2) {
      freePicksRestCache.set(dateKey, { checkedAt: now, record: null });
      return null;
    }
    const parsed = JSON.parse(rawJson) as FreeDailyPicksRecord;
    if (
      parsed &&
      Array.isArray(parsed.footballPicks) &&
      (parsed.footballPicks.length > 0 || parsed.basketballPick)
    ) {
      freePicksRestCache.set(dateKey, { checkedAt: now, record: parsed });
      return parsed;
    }
  } catch {
    // Ignore transient REST error
  }
  freePicksRestCache.set(dateKey, { checkedAt: now, record: null });
  return null;
}

let historyRestCache: { checkedAt: number; entries: DailyMatchHistoryEntry[] } | null = null;

export async function fetchSharedDailyHistoryFromFirestore(
  limit = 150
): Promise<DailyMatchHistoryEntry[]> {
  const now = Date.now();
  if (historyRestCache && now - historyRestCache.checkedAt < 60 * 1000) {
    return historyRestCache.entries.slice(0, limit);
  }

  const base = getFirestoreBase();
  if (!base) return [];

  try {
    const res = await fetch(`${base}:runQuery`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        structuredQuery: {
          from: [{ collectionId: 'dailyMatchHistory' }],
          where: {
            fieldFilter: {
              field: { fieldPath: 'outcome' },
              op: 'IN',
              value: {
                arrayValue: {
                  values: [
                    { stringValue: 'won' },
                    { stringValue: 'lost' },
                    { stringValue: 'cancelled' },
                  ],
                },
              },
            },
          },
          limit: Math.min(200, Math.max(20, limit)),
        },
      }),
      signal: AbortSignal.timeout(4500),
    });
    if (!res.ok) return historyRestCache?.entries ?? [];
    const rows = (await res.json()) as Array<{
      document?: { name?: string; fields?: Record<string, RestValue> };
    }>;
    const entries: DailyMatchHistoryEntry[] = [];
    for (const row of rows) {
      const fields = row.document?.fields;
      if (!fields) continue;
      const outcome = String(fromVal(fields.outcome) ?? '');
      if (outcome !== 'won' && outcome !== 'lost' && outcome !== 'cancelled') continue;
      const id = String(fromVal(fields.id) ?? '');
      const tier = fromVal(fields.tier) === 'vip' ? 'vip' : 'free';
      const sportId = Number(fromVal(fields.sportId)) === 3 ? 3 : 1;
      if (!id) continue;
      entries.push({
        id,
        tier,
        dateKey: String(fromVal(fields.dateKey) ?? ''),
        matchId: Number(fromVal(fields.matchId) ?? 0),
        sportId,
        sportLabel: sportId === 3 ? 'Basketball' : 'Football',
        league: String(fromVal(fields.league) ?? ''),
        homeTeam: String(fromVal(fields.homeTeam) ?? ''),
        awayTeam: String(fromVal(fields.awayTeam) ?? ''),
        homeLogo: (fromVal(fields.homeLogo) as string | null) ?? null,
        awayLogo: (fromVal(fields.awayLogo) as string | null) ?? null,
        marketLabel: String(fromVal(fields.marketLabel) ?? ''),
        selection: String(fromVal(fields.selection) ?? ''),
        odds: Number(fromVal(fields.odds) ?? 1),
        finalScore: String(fromVal(fields.finalScore) ?? ''),
        homeScore: Number(fromVal(fields.homeScore) ?? 0),
        awayScore: Number(fromVal(fields.awayScore) ?? 0),
        outcome,
        settledAt: String(fromVal(fields.settledAt) ?? ''),
        capturedAt: String(fromVal(fields.capturedAt) ?? ''),
      });
    }
    historyRestCache = { checkedAt: now, entries };
    return entries.slice(0, limit);
  } catch {
    return historyRestCache?.entries ?? [];
  }
}
