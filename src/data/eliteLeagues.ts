export interface EliteChampionship {
  id: string;
  label: string;
  shortLabel: string;
  country: string;
  countryCode: string;
  countryMatch: RegExp;
  div1Match: RegExp;
  div2Match: RegExp;
  excludeMatch?: RegExp;
}

export const ALL_ELITE_FILTER_ID = 'all_elite';

export const ELITE_CHAMPIONSHIPS: readonly EliteChampionship[] = [
  {
    id: 'en',
    label: 'Premier League',
    shortLabel: 'Premier League',
    country: 'Angleterre',
    countryCode: 'EN',
    countryMatch: /\b(angleterre|england)\b/i,
    div1Match: /(?<!southern\s)(?<!northern\s)(?<!isthmian\s)\bpremier\s*league\b/i,
    div2Match: /\bchampionship\b/i,
    excludeMatch:
      /league\s*one|league\s*two|ligue\s*1|ligue\s*2|national\s*league|southern|northern|isthmian|trophy|fa\s*cup|efl\s*cup|carabao|u\d{2}|women|wsl|pl2|reserve|f[eé]m/i,
  },
  {
    id: 'es',
    label: 'La Liga',
    shortLabel: 'La Liga',
    country: 'Espagne',
    countryCode: 'ES',
    countryMatch: /\b(espagne|spain)\b/i,
    div1Match: /la\s*liga(?!\s*2)|\bprimera\s*divisi[oó]n\b/i,
    div2Match: /la\s*liga\s*2|\bsegunda\s*divisi[oó]n\b|\bdivision\s*2\b|hypermotion/i,
    excludeMatch: /rfef|tercera|juvenil|f[eé]m|women|reserve|u\d{2}|coupe|copa|super\s*coupe/i,
  },
  {
    id: 'it',
    label: 'Serie A',
    shortLabel: 'Serie A',
    country: 'Italie',
    countryCode: 'IT',
    countryMatch: /\b(italie|italy)\b/i,
    div1Match: /\bserie\s*a\b/i,
    div2Match: /\bserie\s*b\b/i,
    excludeMatch:
      /serie\s*c|serie\s*d|primavera|femminile|women|f[eé]m|u\d{2}|coupe|coppa|super\s*coupe/i,
  },
  {
    id: 'de',
    label: 'Bundesliga',
    shortLabel: 'Bundesliga',
    country: 'Allemagne',
    countryCode: 'DE',
    countryMatch: /\b(allemagne|germany)\b/i,
    div1Match: /(?<!2\.\s*)(?<!2\s)\bbundesliga\b/i,
    div2Match: /\b2\.\s*bundesliga\b|\b2\s+bundesliga\b/i,
    excludeMatch:
      /3\.\s*liga|regionalliga|oberliga|frauen|women|f[eé]m|u\d{2}|coupe|cup|super\s*coupe/i,
  },
  {
    id: 'fr',
    label: 'Ligue 1',
    shortLabel: 'Ligue 1',
    country: 'France',
    countryCode: 'FR',
    countryMatch: /\bfrance\b/i,
    div1Match: /\bligue\s*1\b/i,
    div2Match: /\bligue\s*2\b/i,
    excludeMatch: /national|f[eé]min|women|arkema|u\d{2}|r[eé]serve|gambardella|coupe/i,
  },
  {
    id: 'pt',
    label: 'Liga Portugal',
    shortLabel: 'Portugal',
    country: 'Portugal',
    countryCode: 'PT',
    countryMatch: /\bportugal\b/i,
    div1Match: /primeira\s*liga|liga\s*portugal(?!\s*2)/i,
    div2Match: /liga\s*portugal\s*2|segunda\s*liga|liga\s*pro\b/i,
    excludeMatch: /liga\s*3|campeonato\s*de\s*portugal|revelacao|u\d{2}|women|f[eé]m|futsal|coupe|cup/i,
  },
  {
    id: 'nl',
    label: 'Eredivisie',
    shortLabel: 'Eredivisie',
    country: 'Pays-Bas',
    countryCode: 'NL',
    countryMatch: /\b(pays[- ]?bas|netherlands|holland)\b/i,
    div1Match: /\beredivisie\b/i,
    div2Match: /\beerste\s*divisie\b/i,
    excludeMatch: /vrouwen|women|f[eé]m|u\d{2}|tweede|derde|amateur|coupe|cup/i,
  },
  {
    id: 'be',
    label: 'Jupiler Pro League',
    shortLabel: 'Belgique',
    country: 'Belgique',
    countryCode: 'BE',
    countryMatch: /\b(belgique|belgium)\b/i,
    div1Match:
      /(?<!challenger\s)(?:pro\s*league|jupiler|division\s*1a|\b1a\b|premi[eè]re\s*division(?!\s*b))/i,
    div2Match:
      /challenger\s*pro\s*league|division\s*1b|\b1b\b|premi[eè]re\s*division\s*b|deuxi[eè]me\s*division/i,
    excludeMatch: /nationale\s*1|amateur|women|f[eé]m|u\d{2}|reserve|coupe|cup|super\s*coupe/i,
  },
  {
    id: 'tr',
    label: 'Süper Lig',
    shortLabel: 'Süper Lig',
    country: 'Turquie',
    countryCode: 'TR',
    countryMatch: /\b(turquie|turkey|t[uü]rkiye)\b/i,
    div1Match: /s[uü]per\s*lig|super\s*lig|premi[eè]re\s*ligue/i,
    div2Match: /\b1\.\s*lig\b|\b1st\s*lig\b/i,
    excludeMatch: /2\.\s*lig|3\.\s*lig|women|f[eé]m|u\d{2}|u19|reserve|coupe|cup/i,
  },
  {
    id: 'at',
    label: 'Bundesliga Aut.',
    shortLabel: 'Autriche',
    country: 'Autriche',
    countryCode: 'AT',
    countryMatch: /\b(autriche|austria)\b/i,
    div1Match: /\bbundesliga\b/i,
    div2Match: /\b2\.\s*liga\b|\b2\s+liga\b/i,
    excludeMatch: /regionalliga|frauen|women|f[eé]m|u\d{2}|amateur|coupe|cup/i,
  },
  {
    id: 'dk',
    label: 'Superliga',
    shortLabel: 'Danemark',
    country: 'Danemark',
    countryCode: 'DK',
    countryMatch: /\b(danemark|denmark)\b/i,
    div1Match: /\bsuperliga\b/i,
    div2Match: /\b1\.?\s*division\b|\b1st\s*division\b/i,
    excludeMatch: /2\.\s*division|3\.\s*division|women|kvinder|f[eé]m|u\d{2}|reserve|coupe|cup/i,
  },
  {
    id: 'no',
    label: 'Eliteserien',
    shortLabel: 'Norvège',
    country: 'Norvège',
    countryCode: 'NO',
    countryMatch: /\b(norv[eè]ge|norway)\b/i,
    div1Match: /\beliteserien\b/i,
    div2Match: /obos[- ]?ligaen|\b1\.?\s*division\b|\b1st\s*division\b/i,
    excludeMatch: /2\.\s*division|3\.\s*division|toppserien|women|kvinner|f[eé]m|u\d{2}|coupe|cup/i,
  },
  {
    id: 'br',
    label: 'Brasileirão',
    shortLabel: 'Brésil',
    country: 'Brésil',
    countryCode: 'BR',
    countryMatch: /\b(br[eé]sil|brazil)\b/i,
    div1Match: /s[eé]rie\s*a\b|brasileir[aã]o(?!\s*s[eé]rie\s*b)/i,
    div2Match: /s[eé]rie\s*b\b/i,
    excludeMatch:
      /s[eé]rie\s*c|s[eé]rie\s*d|paulista|carioca|mineiro|gaucho|baiano|paranaense|catarinense|nordeste|copa|coupe|f[eé]m|women|u\d{2}|sub[- ]?\d{2}|reserve/i,
  },
  {
    id: 'ar',
    label: 'Liga Profesional',
    shortLabel: 'Argentine',
    country: 'Argentine',
    countryCode: 'AR',
    countryMatch: /\bargentin[ea]?\b/i,
    div1Match: /liga\s*profesional|primera\s*divisi[oó]n|copa\s*de\s*la\s*liga|torneo\s*betano/i,
    div2Match: /primera\s*nacional|primera\s*b\s*nacional/i,
    excludeMatch: /reserve|reserva|u\d{2}|f[eé]m|women|primera\s*c|primera\s*d|metropolitana/i,
  },
  {
    id: 'ml',
    label: 'Première Div. (Mali)',
    shortLabel: 'Mali',
    country: 'Mali',
    countryCode: 'ML',
    countryMatch: /\bmali\b/i,
    div1Match: /premi[eè]re\s*division|ligue\s*1|championnat|mali/i,
    div2Match: /deuxi[eè]me\s*division|ligue\s*2/i,
    excludeMatch: /f[eé]m|women|u\d{2}/i,
  },
  {
    id: 'sc',
    label: 'Scottish Premiership',
    shortLabel: 'Écosse',
    country: 'Écosse',
    countryCode: 'SC',
    countryMatch: /(?:^|[\s'’.,-])([eéEÉ]cosse|scotland|scottish)(?=$|[\s'’.,-])/i,
    div1Match: /premi[eè]re\s*ligue|premier\s*league|premiership/i,
    div2Match: /\bchampionship\b/i,
    excludeMatch:
      /league\s*one|league\s*two|ligue\s*1|ligue\s*2|highland|lowland|f[eé]m|women|u\d{2}|reserve|coupe|cup|statistique|alternatif/i,
  },
];

export const ELITE_CHAMPIONSHIP_BY_ID: Record<string, EliteChampionship> = Object.fromEntries(
  ELITE_CHAMPIONSHIPS.map((item) => [item.id, item])
);

const GLOBAL_ELITE_EXCLUDE = /statistique|alternatif|alternative|specials?|sp[eé]ciaux|matchs?\s*du\s*jour|duels?\s*de\s*joueurs|srl\b|simulated|cyber|e[- ]?sports?|fifa\b|volleyball|basket|hockey|handball|futsal|beach/i;

export function matchEliteChampionshipId(leagueName: string): string | null {
  const raw = (leagueName || '').trim();
  if (!raw) return null;
  if (GLOBAL_ELITE_EXCLUDE.test(raw)) return null;
  for (const rule of ELITE_CHAMPIONSHIPS) {
    if (!rule.countryMatch.test(raw)) continue;
    if (rule.excludeMatch && rule.excludeMatch.test(raw)) continue;
    if (rule.div1Match.test(raw) || rule.div2Match.test(raw)) {
      return rule.id;
    }
  }
  return null;
}

export function matchesEliteChampionshipFilter(
  leagueName: string,
  selectedEliteId: string | null
): boolean {
  if (!selectedEliteId) return true;
  const matchedId = matchEliteChampionshipId(leagueName);
  if (selectedEliteId === ALL_ELITE_FILTER_ID) {
    return matchedId !== null;
  }
  return matchedId === selectedEliteId;
}
