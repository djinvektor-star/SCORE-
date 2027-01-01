import firebaseConfig from '../../firebase-applet-config.json';
import type { FreeDailyPickItem, FreeDailyPicksApiResponse } from '../types/radarMatch';

const PROJECT_ID = String((firebaseConfig as { projectId?: string }).projectId || '').trim();
const DATABASE_ID =
  String((firebaseConfig as { firestoreDatabaseId?: string }).firestoreDatabaseId || '').trim() ||
  'ai-studio-livefeed1x-a0be2da8-850d-410f-899d-8c2b6f44fb53';

function getRestBase(): string {
  return `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(PROJECT_ID)}/databases/${encodeURIComponent(DATABASE_ID)}/documents`;
}

function getDocRoot(): string {
  return `projects/${encodeURIComponent(PROJECT_ID)}/databases/${encodeURIComponent(DATABASE_ID)}/documents`;
}

function sanitizeDocId(raw: string): string {
  const cleaned = String(raw || '')
    .replace(/[^a-zA-Z0-9_-]/g, '_')
    .replace(/_+/g, '_')
    .replace(/^_+|_+$/g, '');
  return (cleaned || 'entry').slice(0, 128);
}

type RestValue =
  | { stringValue: string }
  | { integerValue: string }
  | { doubleValue: number }
  | { booleanValue: boolean }
  | { timestampValue: string }
  | { nullValue: null };

function toRestFields(obj: Record<string, unknown>): Record<string, RestValue> {
  const out: Record<string, RestValue> = {};
  for (const [k, v] of Object.entries(obj)) {
    if (v === undefined) continue;
    if (v === null) {
      out[k] = { nullValue: null };
    } else if (typeof v === 'string') {
      out[k] = { stringValue: v };
    } else if (typeof v === 'boolean') {
      out[k] = { booleanValue: v };
    } else if (typeof v === 'number' && Number.isFinite(v)) {
      if (Number.isInteger(v)) {
        out[k] = { integerValue: String(v) };
      } else {
        out[k] = { doubleValue: v };
      }
    }
  }
  return out;
}

function compactFreePick(p: FreeDailyPickItem): FreeDailyPickItem {
  return {
    matchId: p.matchId,
    sportId: p.sportId,
    sportLabel: p.sportLabel,
    league: p.league,
    homeTeam: p.homeTeam,
    awayTeam: p.awayTeam,
    homeLogo: p.homeLogo ?? null,
    awayLogo: p.awayLogo ?? null,
    homeImages: Array.isArray(p.homeImages) ? p.homeImages.slice(0, 1) : undefined,
    awayImages: Array.isArray(p.awayImages) ? p.awayImages.slice(0, 1) : undefined,
    kickoffUnix: p.kickoffUnix ?? null,
    isLive: Boolean(p.isLive),
    minuteText: p.minuteText,
    currentScore: p.currentScore,
    marketCategory: p.marketCategory,
    selection: p.selection,
    odds: p.odds,
    confidence: p.confidence,
    rationale: p.rationale,
  };
}

export async function loadSharedFreeDailyPicksFromFirestore(
  dateKey: string
): Promise<FreeDailyPicksApiResponse | null> {
  if (!PROJECT_ID || !/^\d{4}-\d{2}-\d{2}$/.test(dateKey)) return null;
  try {
    const res = await fetch(
      `${getRestBase()}/dailyFreePicks/${encodeURIComponent(dateKey)}`,
      { signal: AbortSignal.timeout(4000) }
    );
    if (!res.ok) return null;
    const doc = (await res.json()) as { fields?: { payloadJson?: { stringValue?: string } } };
    const rawJson = doc.fields?.payloadJson?.stringValue;
    if (!rawJson) return null;
    const parsed = JSON.parse(rawJson) as FreeDailyPicksApiResponse;
    if (
      parsed &&
      Array.isArray(parsed.footballPicks) &&
      (parsed.footballPicks.length > 0 || parsed.basketballPick)
    ) {
      return parsed;
    }
  } catch {
    // Ignore transient REST error
  }
  return null;
}

export async function syncFreeDailyPicksToFirestore(params: {
  data: FreeDailyPicksApiResponse;
  adminUid: string;
  idToken: string;
}): Promise<boolean> {
  const { data, adminUid, idToken } = params;
  if (!PROJECT_ID || !adminUid || !idToken || idToken.startsWith('admphone.')) return false;
  if (!data?.dateKey || !/^\d{4}-\d{2}-\d{2}$/.test(data.dateKey)) return false;
  if ((data.footballPicks?.length ?? 0) === 0 && !data.basketballPick) return false;

  const compactPayload: FreeDailyPicksApiResponse = {
    dateKey: data.dateKey,
    generatedAt: data.generatedAt || new Date().toISOString(),
    footballPicks: (data.footballPicks ?? []).slice(0, 2).map(compactFreePick),
    basketballPick: data.basketballPick ? compactFreePick(data.basketballPick) : null,
    totalSelected:
      Math.min(2, data.footballPicks?.length ?? 0) + (data.basketballPick ? 1 : 0),
  };

  const payloadJson = JSON.stringify(compactPayload).slice(0, 23900);
  const docName = `${getDocRoot()}/dailyFreePicks/${encodeURIComponent(data.dateKey)}`;

  try {
    const res = await fetch(`${getRestBase()}:commit`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${idToken}`,
      },
      body: JSON.stringify({
        writes: [
          {
            update: {
              name: docName,
              fields: toRestFields({
                dateKey: data.dateKey,
                generatedAt: compactPayload.generatedAt,
                payloadJson,
                createdBy: adminUid,
              }),
            },
            updateTransforms: [
              { fieldPath: 'createdAt', setToServerValue: 'REQUEST_TIME' },
              { fieldPath: 'updatedAt', setToServerValue: 'REQUEST_TIME' },
            ],
            // Immutable: NEVER overwrite an already-locked day!
            currentDocument: { exists: false },
          },
        ],
      }),
      signal: AbortSignal.timeout(5000),
    });
    return res.ok;
  } catch {
    return false;
  }
}

export interface SharedHistoryEntryInput {
  id: string;
  tier: 'vip' | 'free';
  dateKey: string;
  matchId: number;
  sportId: 1 | 3;
  sportLabel: 'Football' | 'Basketball';
  league: string;
  homeTeam: string;
  awayTeam: string;
  homeLogo: string | null;
  awayLogo: string | null;
  marketLabel: string;
  selection: string;
  odds: number;
  finalScore: string;
  homeScore: number;
  awayScore: number;
  outcome: 'won' | 'lost' | 'cancelled';
  settledAt: string;
  capturedAt: string;
}

const syncedHistoryIds = new Set<string>();

export async function syncDailyHistoryEntriesToFirestore(params: {
  entries: SharedHistoryEntryInput[];
  adminUid: string;
  idToken: string;
}): Promise<number> {
  const { entries, adminUid, idToken } = params;
  if (!PROJECT_ID || !adminUid || !idToken || idToken.startsWith('admphone.')) return 0;

  const pending = entries
    .filter((e) => {
      if (!e || !e.id || syncedHistoryIds.has(e.id)) return false;
      return e.outcome === 'won' || e.outcome === 'lost' || e.outcome === 'cancelled';
    })
    .slice(0, 20);

  if (pending.length === 0) return 0;

  const writes = pending.map((e) => {
    const docId = sanitizeDocId(e.id);
    const fieldsObj: Record<string, unknown> = {
      id: docId,
      tier: e.tier === 'vip' ? 'vip' : 'free',
      dateKey: String(e.dateKey || '').slice(0, 10),
      matchId: Number(e.matchId || 0),
      sportId: e.sportId === 3 ? 3 : 1,
      sportLabel: e.sportId === 3 ? 'Basketball' : 'Football',
      league: String(e.league || 'Match').slice(0, 160),
      homeTeam: String(e.homeTeam || 'Équipe 1').slice(0, 120),
      awayTeam: String(e.awayTeam || 'Équipe 2').slice(0, 120),
      marketLabel: String(e.marketLabel || 'Marché').slice(0, 100),
      selection: String(e.selection || 'Sélection').slice(0, 160),
      odds: Math.max(1, Math.min(1000, Number(e.odds || 1))),
      finalScore: String(e.finalScore || '0-0').slice(0, 40),
      homeScore: Math.max(0, Math.min(500, Math.round(Number(e.homeScore || 0)))),
      awayScore: Math.max(0, Math.min(500, Math.round(Number(e.awayScore || 0)))),
      outcome: e.outcome,
      settledAt: String(e.settledAt || new Date().toISOString()).slice(0, 60),
      capturedAt: String(e.capturedAt || new Date().toISOString()).slice(0, 60),
      createdBy: adminUid,
    };
    if (e.homeLogo) fieldsObj.homeLogo = String(e.homeLogo).slice(0, 300);
    if (e.awayLogo) fieldsObj.awayLogo = String(e.awayLogo).slice(0, 300);

    return {
      update: {
        name: `${getDocRoot()}/dailyMatchHistory/${encodeURIComponent(docId)}`,
        fields: toRestFields(fieldsObj),
      },
      updateTransforms: [
        { fieldPath: 'createdAt', setToServerValue: 'REQUEST_TIME' },
        { fieldPath: 'updatedAt', setToServerValue: 'REQUEST_TIME' },
      ],
      currentDocument: { exists: false },
    };
  });

  try {
    const res = await fetch(`${getRestBase()}:commit`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${idToken}`,
      },
      body: JSON.stringify({ writes }),
      signal: AbortSignal.timeout(6000),
    });
    if (res.ok || res.status === 400 || res.status === 409) {
      for (const e of pending) syncedHistoryIds.add(e.id);
    }
    return res.ok ? pending.length : 0;
  } catch {
    return 0;
  }
}
