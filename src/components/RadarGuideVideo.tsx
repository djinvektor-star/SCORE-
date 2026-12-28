import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Captions,
  ChevronLeft,
  ChevronRight,
  Download,
  Maximize2,
  Minimize2,
  Pause,
  Play,
  RotateCcw,
  ShieldCheck,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';

export interface GuideChapter {
  id: string;
  indexLabel: string;
  title: string;
  shortTitle: string;
  subtitle: string;
  durationSec: number;
  narration: string;
  highlights: string[];
  accent: string;
}

export const GUIDE_CHAPTERS: GuideChapter[] = [
  {
    id: 'radar',
    indexLabel: '01',
    title: 'Bienvenue sur Radar Match',
    shortTitle: 'Radar en direct',
    subtitle: 'Détection multi-sports en temps réel',
    durationSec: 18,
    narration:
      'Bienvenue sur Radar Match. Notre radar scanne en continu les matchs en direct et à venir sur tous les sports : Football, Basketball, Tennis, Tennis de table, Hockey, Volleyball, Handball et compétitions virtuelles FIFA.',
    highlights: ['Multi-sports temps réel', 'Alertes instantanées', 'Interface mobile & desktop'],
    accent: '#22d3ee',
  },
  {
    id: 'navigation',
    indexLabel: '02',
    title: 'Navigation & Matchs',
    shortTitle: 'Navigation',
    subtitle: 'En direct, À venir et 7 derniers jours',
    durationSec: 18,
    narration:
      'Naviguez facilement entre les matchs en direct, à venir et terminés sur les sept derniers jours. Utilisez le filtre rapide des seize championnats Élite pour cibler les meilleures affiches et touchez un match pour ouvrir sa fiche complète.',
    highlights: ['En direct / À venir / Terminés', '16 championnats Élite', 'Fiche match & classements'],
    accent: '#38bdf8',
  },
  {
    id: 'analysis',
    indexLabel: '03',
    title: 'Analyse IA Détaillée',
    shortTitle: 'Analyse IA',
    subtitle: '7 volets tactiques & statistiques par sport',
    durationSec: 20,
    narration:
      'Pour chaque rencontre, lancez une analyse détaillée adaptée à sa discipline. Le rapport présente sept volets complets : profil et dynamique, classement, forme récente, momentum, style de jeu, duel clé et évaluation des risques avec score projeté.',
    highlights: ['Adapté à chaque sport', '7 paragraphes structurés', 'Score, confiance & risques'],
    accent: '#34d399',
  },
  {
    id: 'vip',
    indexLabel: '04',
    title: 'VIP Élite & Radar 24h',
    shortTitle: 'VIP Élite',
    subtitle: '16 pays autorisés · 10 matchs max / jour',
    durationSec: 20,
    narration:
      'L’espace VIP Élite analyse seize pays autorisés dont l’Écosse pour sélectionner jusqu’à dix matchs par jour, verrouillés automatiquement vingt-quatre heures. Basculez entre Aujourd’hui et Demain pour préparer vos choix à l’avance.',
    highlights: ['16 pays dont Écosse', 'Aujourd’hui / Demain', 'Verrouillage auto 24h'],
    accent: '#fbbf24',
  },
  {
    id: 'coupons',
    indexLabel: '05',
    title: 'Coupons & Quotas d’accès',
    shortTitle: 'Coupons & Quotas',
    subtitle: 'Accès gratuit quotidien & formules VIP',
    durationSec: 16,
    narration:
      'Chaque compte gratuit dispose chaque jour de deux analyses Football et une analyse Basketball. Les formules VIP débloquent tous les sports, les coupons combinés et les pronostics VIP Élite complets avec cotes Radar.',
    highlights: ['Gratuit : 2 Foot + 1 Basket / j', 'Coupons combinés', 'VIP Élite complet'],
    accent: '#818cf8',
  },
  {
    id: 'conditions',
    indexLabel: '06',
    title: 'Conditions & Jeu responsable',
    shortTitle: 'Conditions & +18',
    subtitle: 'Règles d’utilisation et avertissement légal',
    durationSec: 16,
    narration:
      'Les analyses Radar Match sont fournies uniquement à titre informatif et statistique, sans aucune garantie de gain. Vérifiez toujours les informations avant décision. L’application est réservée aux personnes majeures de dix-huit ans et plus.',
    highlights: ['Titre informatif uniquement', 'Aucune garantie de gain', 'Réservé aux +18 ans'],
    accent: '#34d399',
  },
];

const TOTAL_DURATION = GUIDE_CHAPTERS.reduce((sum, ch) => sum + ch.durationSec, 0);
const CHAPTER_STARTS = GUIDE_CHAPTERS.reduce<number[]>((acc, ch, idx) => {
  acc.push(idx === 0 ? 0 : acc[idx - 1] + GUIDE_CHAPTERS[idx - 1].durationSec);
  return acc;
}, []);

const CANVAS_W = 1280;
const CANVAS_H = 720;

function formatTime(sec: number): string {
  const clamped = Math.max(0, Math.floor(sec));
  const m = Math.floor(clamped / 60);
  const s = clamped % 60;
  return `${m}:${String(s).padStart(2, '0')}`;
}

function easeOutCubic(t: number): number {
  const c = Math.max(0, Math.min(1, t));
  return 1 - Math.pow(1 - c, 3);
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}

function drawWrappedText(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  maxWidth: number,
  lineHeight: number,
  maxLines = 4
): number {
  const words = text.split(' ');
  let line = '';
  let drawn = 0;
  for (let i = 0; i < words.length; i++) {
    const testLine = line ? `${line} ${words[i]}` : words[i];
    if (ctx.measureText(testLine).width > maxWidth && line) {
      ctx.fillText(line, x, y + drawn * lineHeight);
      drawn += 1;
      line = words[i];
      if (drawn >= maxLines - 1) {
        let rest = words.slice(i + 1).join(' ');
        if (rest) {
          line = `${line} ${rest}`;
          while (ctx.measureText(line + '…').width > maxWidth && line.length > 0) {
            line = line.slice(0, -1);
          }
          if (ctx.measureText(words.slice(i).join(' ')).width > maxWidth) {
            line = `${line.trim()}…`;
          }
        }
        break;
      }
    } else {
      line = testLine;
    }
  }
  if (line) {
    ctx.fillText(line, x, y + drawn * lineHeight);
    drawn += 1;
  }
  return drawn;
}

function findChapterAtTime(timeSec: number): { index: number; localSec: number } {
  const clamped = Math.max(0, Math.min(TOTAL_DURATION - 0.001, timeSec));
  for (let i = GUIDE_CHAPTERS.length - 1; i >= 0; i--) {
    if (clamped >= CHAPTER_STARTS[i]) {
      return { index: i, localSec: clamped - CHAPTER_STARTS[i] };
    }
  }
  return { index: 0, localSec: 0 };
}

function renderFrame(
  ctx: CanvasRenderingContext2D,
  globalTime: number,
  showSubtitles: boolean
) {
  const { index: chIdx, localSec } = findChapterAtTime(globalTime);
  const chapter = GUIDE_CHAPTERS[chIdx];
  const progress = Math.max(0, Math.min(1, localSec / chapter.durationSec));
  const enter = easeOutCubic(Math.min(1, localSec / 0.85));

  // Background deep navy canvas
  const bg = ctx.createLinearGradient(0, 0, CANVAS_W, CANVAS_H);
  bg.addColorStop(0, '#040B1A');
  bg.addColorStop(0.55, '#07142A');
  bg.addColorStop(1, '#04101F');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);

  // Accent radial glow
  const glow = ctx.createRadialGradient(
    CANVAS_W * 0.72,
    CANVAS_H * 0.42,
    40,
    CANVAS_W * 0.72,
    CANVAS_H * 0.42,
    560
  );
  glow.addColorStop(0, `${chapter.accent}26`);
  glow.addColorStop(0.6, `${chapter.accent}08`);
  glow.addColorStop(1, 'rgba(4,11,26,0)');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);

  // Subtle architectural grid
  ctx.save();
  ctx.strokeStyle = 'rgba(148, 163, 184, 0.06)';
  ctx.lineWidth = 1;
  for (let gx = 0; gx < CANVAS_W; gx += 64) {
    ctx.beginPath();
    ctx.moveTo(gx, 0);
    ctx.lineTo(gx, CANVAS_H);
    ctx.stroke();
  }
  for (let gy = 0; gy < CANVAS_H; gy += 64) {
    ctx.beginPath();
    ctx.moveTo(0, gy);
    ctx.lineTo(CANVAS_W, gy);
    ctx.stroke();
  }
  ctx.restore();

  // Top Broadcast Bar
  ctx.save();
  drawRoundedRect(ctx, 52, 34, 42, 42, 12);
  ctx.fillStyle = '#0B1D36';
  ctx.fill();
  ctx.strokeStyle = `${chapter.accent}70`;
  ctx.lineWidth = 1.5;
  ctx.stroke();
  // Radar icon ring inside logo mark
  ctx.beginPath();
  ctx.arc(73, 55, 11, 0, Math.PI * 2);
  ctx.strokeStyle = chapter.accent;
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(73, 55);
  ctx.lineTo(73 + Math.cos(globalTime * 2.5) * 9, 55 + Math.sin(globalTime * 2.5) * 9);
  ctx.stroke();

  ctx.fillStyle = '#F8FAFC';
  ctx.font = '700 22px "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.fillText('Radar Match', 108, 56);
  ctx.fillStyle = 'rgba(148,163,184,0.85)';
  ctx.font = '500 14px "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.fillText('GUIDE OFFICIEL & CONDITIONS', 108, 74);

  // Chapter Counter & Clock (top-right)
  ctx.textAlign = 'right';
  ctx.fillStyle = chapter.accent;
  ctx.font = '700 15px "JetBrains Mono", ui-monospace, monospace';
  ctx.fillText(`CHAPITRE ${chapter.indexLabel} / 06`, CANVAS_W - 56, 52);
  ctx.fillStyle = 'rgba(203,213,225,0.8)';
  ctx.font = '500 14px "JetBrains Mono", ui-monospace, monospace';
  ctx.fillText(`${formatTime(globalTime)} / ${formatTime(TOTAL_DURATION)}`, CANVAS_W - 56, 73);
  ctx.textAlign = 'left';
  ctx.restore();

  // Left Editorial Text Column
  const leftX = 56;
  const slideOffset = (1 - enter) * 28;
  ctx.save();
  ctx.globalAlpha = enter;

  // Chapter Kicker
  ctx.fillStyle = chapter.accent;
  ctx.font = '700 15px "JetBrains Mono", ui-monospace, monospace';
  ctx.fillText(`${chapter.indexLabel} · ${chapter.shortTitle.toUpperCase()}`, leftX, 186 + slideOffset);

  // Main Title
  ctx.fillStyle = '#FFFFFF';
  ctx.font = '800 44px "Plus Jakarta Sans", system-ui, sans-serif';
  drawWrappedText(ctx, chapter.title, leftX, 240 + slideOffset, 500, 52, 2);

  // Subtitle
  ctx.fillStyle = '#CBD5E1';
  ctx.font = '500 20px "Plus Jakarta Sans", system-ui, sans-serif';
  drawWrappedText(ctx, chapter.subtitle, leftX, 344 + slideOffset, 490, 28, 2);

  // Highlight rows (clean, unboxed typographic markers)
  chapter.highlights.forEach((h, i) => {
    const itemT = easeOutCubic(Math.min(1, Math.max(0, (localSec - 0.35 - i * 0.25) / 0.5)));
    const hy = 420 + i * 48 + (1 - itemT) * 14;
    ctx.save();
    ctx.globalAlpha = itemT * enter;
    drawRoundedRect(ctx, leftX, hy - 22, 10, 10, 3);
    ctx.fillStyle = chapter.accent;
    ctx.fill();
    ctx.fillStyle = '#F1F5F9';
    ctx.font = '600 21px "Plus Jakarta Sans", system-ui, sans-serif';
    ctx.fillText(h, leftX + 24, hy - 10);
    ctx.restore();
  });
  ctx.restore();

  // Right Animated Scene Panel
  ctx.save();
  const px = 610;
  const py = 128;
  const pw = 614;
  const ph = 428;
  drawRoundedRect(ctx, px, py, pw, ph, 26);
  ctx.fillStyle = 'rgba(13, 30, 46, 0.88)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.12)';
  ctx.lineWidth = 1.5;
  ctx.stroke();
  ctx.clip();

  if (chIdx === 0) {
    // SCENE 1: Rotating Radar Sweep + Sports
    const cx = px + pw * 0.5;
    const cy = py + ph * 0.46;
    const maxR = 148;
    for (let r = 1; r <= 4; r++) {
      ctx.beginPath();
      ctx.arc(cx, cy, (maxR / 4) * r, 0, Math.PI * 2);
      ctx.strokeStyle = `rgba(34, 211, 238, ${0.14 + r * 0.05})`;
      ctx.lineWidth = 1.25;
      ctx.stroke();
    }
    ctx.beginPath();
    ctx.moveTo(cx - maxR, cy);
    ctx.lineTo(cx + maxR, cy);
    ctx.moveTo(cx, cy - maxR);
    ctx.lineTo(cx, cy + maxR);
    ctx.strokeStyle = 'rgba(34, 211, 238, 0.12)';
    ctx.stroke();

    // Sweep wedge
    const sweepAngle = localSec * 1.4;
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.arc(cx, cy, maxR, sweepAngle - 0.85, sweepAngle);
    ctx.closePath();
    const sg = ctx.createRadialGradient(cx, cy, 8, cx, cy, maxR);
    sg.addColorStop(0, 'rgba(34,211,238,0.02)');
    sg.addColorStop(1, 'rgba(34,211,238,0.38)');
    ctx.fillStyle = sg;
    ctx.fill();

    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.lineTo(cx + Math.cos(sweepAngle) * maxR, cy + Math.sin(sweepAngle) * maxR);
    ctx.strokeStyle = '#22d3ee';
    ctx.lineWidth = 2.5;
    ctx.stroke();

    // Animated blips
    const blips = [
      { a: 0.7, r: 0.58, label: 'Football', col: '#34d399' },
      { a: 2.0, r: 0.74, label: 'Basket', col: '#fbbf24' },
      { a: 3.3, r: 0.45, label: 'Tennis', col: '#22d3ee' },
      { a: 4.5, r: 0.82, label: 'Hockey', col: '#38bdf8' },
      { a: 5.5, r: 0.62, label: 'FIFA Virtuel', col: '#a78bfa' },
    ];
    blips.forEach((b) => {
      const bx = cx + Math.cos(b.a) * (maxR * b.r);
      const by = cy + Math.sin(b.a) * (maxR * b.r);
      const pulse = 5 + Math.sin(localSec * 4 + b.a) * 2.5;
      ctx.beginPath();
      ctx.arc(bx, by, pulse + 4, 0, Math.PI * 2);
      ctx.fillStyle = `${b.col}30`;
      ctx.fill();
      ctx.beginPath();
      ctx.arc(bx, by, 5.5, 0, Math.PI * 2);
      ctx.fillStyle = b.col;
      ctx.fill();
      ctx.fillStyle = '#E2E8F0';
      ctx.font = '600 13px "Plus Jakarta Sans", system-ui, sans-serif';
      ctx.fillText(b.label, bx + 11, by + 5);
    });

    // Bottom ticker strip
    const sportsRow = 'Football · Basketball · Tennis · Tennis de table · Hockey · Volleyball · Handball · FIFA';
    ctx.fillStyle = '#94A3B8';
    ctx.font = '600 14px "Plus Jakarta Sans", system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(sportsRow, cx, py + ph - 32);
    ctx.textAlign = 'left';
  } else if (chIdx === 1) {
    // SCENE 2: Navigation tabs & live match feed rows
    const tabs = ['En direct', 'À venir', 'Terminés (7j)'];
    const activeTabIdx = Math.floor(localSec / 4) % 3;
    tabs.forEach((t, i) => {
      const tx = px + 34 + i * 176;
      const ty = py + 34;
      const active = i === activeTabIdx;
      drawRoundedRect(ctx, tx, ty, 162, 42, 12);
      ctx.fillStyle = active ? '#2563EB' : '#081523';
      ctx.fill();
      ctx.strokeStyle = active ? '#38BDF8' : 'rgba(255,255,255,0.12)';
      ctx.lineWidth = 1.25;
      ctx.stroke();
      ctx.fillStyle = active ? '#FFFFFF' : '#94A3B8';
      ctx.font = '700 15px "Plus Jakarta Sans", system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(t, tx + 81, ty + 27);
    });
    ctx.textAlign = 'left';

    // Elite quick filter bar
    drawRoundedRect(ctx, px + 34, py + 94, pw - 68, 40, 10);
    ctx.fillStyle = 'rgba(245, 158, 11, 0.14)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(251, 191, 36, 0.4)';
    ctx.stroke();
    ctx.fillStyle = '#FBBF24';
    ctx.font = '700 14px "Plus Jakarta Sans", system-ui, sans-serif';
    ctx.fillText('Filtre rapide : 16 championnats Élite · Angleterre, Espagne, Écosse…', px + 52, py + 119);

    // Match rows
    const rows = [
      { league: 'Premier League', home: 'Liverpool', away: 'Arsenal', score: '2 - 1', min: "64'" },
      { league: 'Liga', home: 'Real Madrid', away: 'Séville', score: '1 - 0', min: "41'" },
      { league: 'NBA', home: 'Lakers', away: 'Celtics', score: '88 - 84', min: 'QT3' },
      { league: 'Écosse · Premiership', home: 'Celtic', away: 'Rangers', score: '18:30', min: 'À venir' },
    ];
    rows.forEach((r, i) => {
      const rt = easeOutCubic(Math.min(1, Math.max(0, (localSec - 0.3 - i * 0.22) / 0.5)));
      const ry = py + 156 + i * 62;
      ctx.save();
      ctx.globalAlpha = rt;
      const highlight = i === Math.floor((localSec * 0.7) % rows.length);
      drawRoundedRect(ctx, px + 34, ry, pw - 68, 50, 12);
      ctx.fillStyle = highlight ? '#112945' : '#081523';
      ctx.fill();
      ctx.strokeStyle = highlight ? '#38BDF8' : 'rgba(255,255,255,0.08)';
      ctx.stroke();
      ctx.fillStyle = '#64748B';
      ctx.font = '600 12px "Plus Jakarta Sans", system-ui, sans-serif';
      ctx.fillText(r.league, px + 52, ry + 20);
      ctx.fillStyle = '#F8FAFC';
      ctx.font = '700 16px "Plus Jakarta Sans", system-ui, sans-serif';
      ctx.fillText(`${r.home}  vs  ${r.away}`, px + 52, ry + 39);
      ctx.textAlign = 'right';
      ctx.fillStyle = r.min === 'À venir' ? '#38BDF8' : '#34D399';
      ctx.font = '700 16px "JetBrains Mono", ui-monospace, monospace';
      ctx.fillText(r.score, px + pw - 108, ry + 32);
      ctx.fillStyle = '#94A3B8';
      ctx.font = '600 12px "JetBrains Mono", ui-monospace, monospace';
      ctx.fillText(r.min, px + pw - 52, ry + 31);
      ctx.textAlign = 'left';
      ctx.restore();
    });
  } else if (chIdx === 2) {
    // SCENE 3: Sigma Radar + 7 Analysis Pillars
    const rx = px + 178;
    const ry = py + 195;
    const maxR = 112;
    const axes = ['Attaque', 'Défense', 'Forme', 'Rythme', 'Duel', 'Valeur'];
    const valsA = [0.84, 0.72, 0.9, 0.78, 0.75, 0.8];
    const animFactor = easeOutCubic(Math.min(1, localSec / 1.4));

    // Hex grid
    for (let ring = 1; ring <= 4; ring++) {
      ctx.beginPath();
      for (let i = 0; i < 6; i++) {
        const ang = (Math.PI * 2 * i) / 6 - Math.PI / 2;
        const rr = (maxR / 4) * ring;
        const x = rx + Math.cos(ang) * rr;
        const y = ry + Math.sin(ang) * rr;
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.closePath();
      ctx.strokeStyle = 'rgba(148,163,184,0.18)';
      ctx.lineWidth = 1;
      ctx.stroke();
    }
    // Polygon
    ctx.beginPath();
    for (let i = 0; i < 6; i++) {
      const ang = (Math.PI * 2 * i) / 6 - Math.PI / 2;
      const rr = maxR * valsA[i] * animFactor;
      const x = rx + Math.cos(ang) * rr;
      const y = ry + Math.sin(ang) * rr;
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.closePath();
    ctx.fillStyle = 'rgba(52, 211, 153, 0.28)';
    ctx.fill();
    ctx.strokeStyle = '#34D399';
    ctx.lineWidth = 2.5;
    ctx.stroke();

    // Axis labels
    ctx.fillStyle = '#CBD5E1';
    ctx.font = '600 13px "Plus Jakarta Sans", system-ui, sans-serif';
    ctx.textAlign = 'center';
    axes.forEach((lbl, i) => {
      const ang = (Math.PI * 2 * i) / 6 - Math.PI / 2;
      ctx.fillText(lbl, rx + Math.cos(ang) * (maxR + 24), ry + Math.sin(ang) * (maxR + 22) + 4);
    });
    ctx.textAlign = 'left';

    // Score card below radar
    drawRoundedRect(ctx, px + 44, py + 340, 268, 54, 14);
    ctx.fillStyle = '#081523';
    ctx.fill();
    ctx.strokeStyle = 'rgba(52,211,153,0.45)';
    ctx.stroke();
    ctx.fillStyle = '#94A3B8';
    ctx.font = '600 12px "Plus Jakarta Sans", system-ui, sans-serif';
    ctx.fillText('SCORE PROJETÉ', px + 62, py + 362);
    ctx.fillStyle = '#FFFFFF';
    ctx.font = '800 18px "JetBrains Mono", ui-monospace, monospace';
    ctx.fillText('2 - 1  ·  74%', px + 62, py + 383);

    // 7 structured bars on right
    const sections = [
      { label: '1. Profil & dynamique', pct: 0.92 },
      { label: '2. Classement & écart', pct: 0.85 },
      { label: '3. Forme récente', pct: 0.88 },
      { label: '4. Momentum & bascule', pct: 0.76 },
      { label: '5. Style & tempo', pct: 0.82 },
      { label: '6. Duel clé', pct: 0.79 },
      { label: '7. Gestion du risque', pct: 0.9 },
    ];
    ctx.fillStyle = '#34D399';
    ctx.font = '700 14px "Plus Jakarta Sans", system-ui, sans-serif';
    ctx.fillText('RAPPORT IA EN 7 VOLETS', px + 344, py + 58);
    sections.forEach((s, i) => {
      const bt = easeOutCubic(Math.min(1, Math.max(0, (localSec - 0.25 - i * 0.18) / 0.55)));
      const sy = py + 86 + i * 44;
      ctx.fillStyle = '#E2E8F0';
      ctx.font = '600 14px "Plus Jakarta Sans", system-ui, sans-serif';
      ctx.fillText(s.label, px + 344, sy);
      drawRoundedRect(ctx, px + 344, sy + 10, 224, 9, 5);
      ctx.fillStyle = '#081523';
      ctx.fill();
      drawRoundedRect(ctx, px + 344, sy + 10, 224 * s.pct * bt, 9, 5);
      ctx.fillStyle = '#34D399';
      ctx.fill();
    });
  } else if (chIdx === 3) {
    // SCENE 4: VIP Élite Model Card replica (locked -> unlocked transition)
    const showUnlocked = (localSec % 10) >= 5;

    // Top toggle: Aujourd'hui / Demain
    drawRoundedRect(ctx, px + 182, py + 34, 250, 40, 11);
    ctx.fillStyle = '#081523';
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.12)';
    ctx.stroke();
    drawRoundedRect(ctx, px + (showUnlocked ? 309 : 186), py + 38, 119, 32, 8);
    ctx.fillStyle = '#2563EB';
    ctx.fill();
    ctx.textAlign = 'center';
    ctx.font = '700 13px "Plus Jakarta Sans", system-ui, sans-serif';
    ctx.fillStyle = showUnlocked ? '#94A3B8' : '#FFFFFF';
    ctx.fillText("Aujourd'hui", px + 245, py + 59);
    ctx.fillStyle = showUnlocked ? '#FFFFFF' : '#94A3B8';
    ctx.fillText('Demain', px + 368, py + 59);
    ctx.textAlign = 'left';

    // Model card frame
    const cardX = px + 44;
    const cardY = py + 106;
    const cardW = pw - 88;
    const cardH = 224;
    drawRoundedRect(ctx, cardX, cardY, cardW, cardH, 24);
    ctx.fillStyle = '#0B1B2B';
    ctx.fill();
    ctx.strokeStyle = showUnlocked ? 'rgba(52,211,153,0.45)' : 'rgba(255,255,255,0.14)';
    ctx.lineWidth = 1.6;
    ctx.stroke();

    // Left shield
    drawRoundedRect(ctx, cardX + 76, cardY + 34, 58, 64, 14);
    ctx.fillStyle = '#1D4ED8';
    ctx.fill();
    ctx.strokeStyle = '#93C5FD';
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.textAlign = 'center';
    ctx.fillStyle = '#FFFFFF';
    ctx.font = '800 18px "Plus Jakarta Sans", system-ui, sans-serif';
    ctx.fillText('SYD', cardX + 105, cardY + 73);
    ctx.fillText('Sydney', cardX + 105, cardY + 124);

    // Middle VS + time
    ctx.fillStyle = '#94A3B8';
    ctx.font = '700 14px "Plus Jakarta Sans", system-ui, sans-serif';
    ctx.fillText('VS', cardX + cardW / 2, cardY + 62);
    ctx.fillStyle = '#34D399';
    ctx.font = '800 28px "JetBrains Mono", ui-monospace, monospace';
    ctx.fillText('18:00', cardX + cardW / 2, cardY + 96);

    // Right shield
    drawRoundedRect(ctx, cardX + cardW - 134, cardY + 34, 58, 64, 14);
    ctx.fillStyle = '#111827';
    ctx.fill();
    ctx.strokeStyle = '#FBBF24';
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.fillStyle = '#FBBF24';
    ctx.font = '800 18px "Plus Jakarta Sans", system-ui, sans-serif';
    ctx.fillText('MAC', cardX + cardW - 105, cardY + 73);
    ctx.fillStyle = '#FFFFFF';
    ctx.fillText('Macarthur', cardX + cardW - 105, cardY + 124);

    // Bottom recessed bar
    drawRoundedRect(ctx, cardX + 26, cardY + 148, cardW - 52, 54, 14);
    ctx.fillStyle = '#07121E';
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.12)';
    ctx.stroke();

    if (!showUnlocked) {
      // Blurred pill + Cyan lock text
      ctx.save();
      ctx.fillStyle = 'rgba(148, 163, 184, 0.35)';
      ctx.filter = 'blur(5px)';
      drawRoundedRect(ctx, cardX + 76, cardY + 168, 92, 14, 7);
      ctx.fill();
      ctx.restore();
      ctx.fillStyle = '#22D3EE';
      ctx.font = '700 16px "Plus Jakarta Sans", system-ui, sans-serif';
      ctx.fillText('🔒 Prono réservé aux membres VIP', cardX + cardW / 2 + 44, cardY + 181);
    } else {
      ctx.textAlign = 'left';
      ctx.fillStyle = '#94A3B8';
      ctx.font = '600 12px "Plus Jakarta Sans", system-ui, sans-serif';
      ctx.fillText('Total buts', cardX + 46, cardY + 169);
      ctx.fillStyle = '#FFFFFF';
      ctx.font = '700 16px "Plus Jakarta Sans", system-ui, sans-serif';
      ctx.fillText('Plus de 1.5 buts', cardX + 46, cardY + 190);
      ctx.textAlign = 'right';
      ctx.fillStyle = '#94A3B8';
      ctx.font = '600 14px "JetBrains Mono", ui-monospace, monospace';
      ctx.fillText('74%', cardX + cardW - 122, cardY + 181);
      ctx.fillStyle = '#34D399';
      ctx.font = '800 21px "JetBrains Mono", ui-monospace, monospace';
      ctx.fillText('1.42', cardX + cardW - 46, cardY + 183);
    }
    ctx.textAlign = 'center';
    ctx.fillStyle = '#FBBF24';
    ctx.font = '600 14px "Plus Jakarta Sans", system-ui, sans-serif';
    ctx.fillText('16 pays autorisés (dont Écosse) · Verrouillé 24h · Max 10 matchs / jour', px + pw / 2, py + 378);
    ctx.textAlign = 'left';
  } else if (chIdx === 4) {
    // SCENE 5: Quotas & Plans comparison
    const cards = [
      {
        title: 'Gratuit',
        accent: '#64748B',
        big: '3 / jour',
        lines: ['2 Football / jour', '1 Basketball / jour', 'Matchs & résultats'],
      },
      {
        title: 'VIP Premium',
        accent: '#38BDF8',
        big: 'Multi-sports',
        lines: ['Tous les sports', 'Analyse IA complète', 'Coupons combinés'],
      },
      {
        title: 'VIP Élite',
        accent: '#FBBF24',
        big: '10 / jour',
        lines: ['16 pays dont Écosse', 'Radar auto 24h', 'Aujourd’hui / Demain'],
      },
    ];
    cards.forEach((c, i) => {
      const ct = easeOutCubic(Math.min(1, Math.max(0, (localSec - 0.25 - i * 0.28) / 0.55)));
      const cw = 174;
      const cx = px + 32 + i * (cw + 14);
      const cy = py + 84 + (1 - ct) * 24;
      ctx.save();
      ctx.globalAlpha = ct;
      drawRoundedRect(ctx, cx, cy, cw, 240, 18);
      ctx.fillStyle = i === 2 ? '#12263C' : '#081523';
      ctx.fill();
      ctx.strokeStyle = `${c.accent}85`;
      ctx.lineWidth = i === 2 ? 2 : 1.25;
      ctx.stroke();

      ctx.fillStyle = c.accent;
      ctx.font = '700 15px "Plus Jakarta Sans", system-ui, sans-serif';
      ctx.fillText(c.title, cx + 18, cy + 36);
      ctx.fillStyle = '#FFFFFF';
      ctx.font = '800 22px "Plus Jakarta Sans", system-ui, sans-serif';
      ctx.fillText(c.big, cx + 18, cy + 72);

      c.lines.forEach((ln, li) => {
        ctx.fillStyle = '#CBD5E1';
        ctx.font = '500 13.5px "Plus Jakarta Sans", system-ui, sans-serif';
        ctx.fillText(`• ${ln}`, cx + 16, cy + 118 + li * 34);
      });
      ctx.restore();
    });
    ctx.textAlign = 'center';
    ctx.fillStyle = '#94A3B8';
    ctx.font = '600 14px "Plus Jakarta Sans", system-ui, sans-serif';
    ctx.fillText('Quotas renouvelés chaque jour automatiquement · Gestion simple dans Paramètres', px + pw / 2, py + 372);
    ctx.textAlign = 'left';
  } else {
    // SCENE 6: Conditions & +18 ans
    const cx = px + pw / 2;
    const shieldPulse = 1 + Math.sin(localSec * 3) * 0.04;
    ctx.save();
    ctx.translate(cx, py + 106);
    ctx.scale(shieldPulse, shieldPulse);
    ctx.beginPath();
    ctx.arc(0, 0, 54, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(52,211,153,0.14)';
    ctx.fill();
    ctx.strokeStyle = '#34D399';
    ctx.lineWidth = 2.5;
    ctx.stroke();
    ctx.fillStyle = '#34D399';
    ctx.font = '800 28px "JetBrains Mono", ui-monospace, monospace';
    ctx.textAlign = 'center';
    ctx.fillText('+18', 0, 10);
    ctx.restore();

    const rules = [
      { title: 'Usage informatif', desc: 'Statistiques & analyses à titre indicatif' },
      { title: 'Aucune garantie', desc: 'Aucun gain financier garanti ni promis' },
      { title: 'Confidentialité', desc: 'Données protégées & compte personnel' },
      { title: 'Jeu responsable', desc: 'Accès strictement réservé aux majeurs' },
    ];
    rules.forEach((r, i) => {
      const rt = easeOutCubic(Math.min(1, Math.max(0, (localSec - 0.3 - i * 0.22) / 0.5)));
      const col = i % 2;
      const row = Math.floor(i / 2);
      const rx = px + 36 + col * 278;
      const ry = py + 194 + row * 98 + (1 - rt) * 16;
      ctx.save();
      ctx.globalAlpha = rt;
      drawRoundedRect(ctx, rx, ry, 264, 80, 14);
      ctx.fillStyle = '#081523';
      ctx.fill();
      ctx.strokeStyle = 'rgba(52,211,153,0.35)';
      ctx.lineWidth = 1.25;
      ctx.stroke();
      ctx.fillStyle = '#34D399';
      ctx.font = '700 16px "Plus Jakarta Sans", system-ui, sans-serif';
      ctx.fillText(`✓ ${r.title}`, rx + 18, ry + 32);
      ctx.fillStyle = '#CBD5E1';
      ctx.font = '500 13px "Plus Jakarta Sans", system-ui, sans-serif';
      ctx.fillText(r.desc, rx + 18, ry + 57);
      ctx.restore();
    });
    ctx.textAlign = 'left';
  }
  ctx.restore();

  // Bottom Subtitle Bar inside Video Frame
  if (showSubtitles) {
    ctx.save();
    drawRoundedRect(ctx, 84, CANVAS_H - 122, CANVAS_W - 168, 76, 16);
    ctx.fillStyle = 'rgba(2, 6, 23, 0.84)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.14)';
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.fillStyle = '#F8FAFC';
    ctx.font = '600 18px "Plus Jakarta Sans", system-ui, sans-serif';
    ctx.textAlign = 'center';
    drawWrappedText(ctx, chapter.narration, CANVAS_W / 2, CANVAS_H - 89, CANVAS_W - 220, 24, 2);
    ctx.textAlign = 'left';
    ctx.restore();
  }

  // Ultra-thin bottom chapter progress bar
  const globalPct = Math.max(0, Math.min(1, globalTime / TOTAL_DURATION));
  ctx.fillStyle = 'rgba(255,255,255,0.12)';
  ctx.fillRect(0, CANVAS_H - 6, CANVAS_W, 6);
  ctx.fillStyle = chapter.accent;
  ctx.fillRect(0, CANVAS_H - 6, CANVAS_W * globalPct, 6);

  // Subtle unused-warning-safe reference
  void progress;
}

interface RadarGuideVideoProps {
  compact?: boolean;
  autoStart?: boolean;
  onClose?: () => void;
}

export function RadarGuideVideo({
  compact = false,
  autoStart = false,
  onClose,
}: RadarGuideVideoProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const timeRef = useRef<number>(0);
  const rafRef = useRef<number | null>(null);
  const lastFrameRef = useRef<number | null>(null);
  const lastSpokenChapterRef = useRef<number>(-1);

  const [isPlaying, setIsPlaying] = useState(autoStart);
  const [currentTime, setCurrentTime] = useState(0);
  const [speed, setSpeed] = useState<1 | 1.25 | 1.5>(1);
  const [voiceEnabled, setVoiceEnabled] = useState(true);
  const [showSubtitles, setShowSubtitles] = useState(true);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [exportPct, setExportPct] = useState(0);
  const [exportMessage, setExportMessage] = useState<string | null>(null);
  const recorderCancelRef = useRef(false);

  const activeChapterInfo = useMemo(() => findChapterAtTime(currentTime), [currentTime]);
  const activeChapter = GUIDE_CHAPTERS[activeChapterInfo.index];

  const stopSpeech = useCallback(() => {
    try {
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        window.speechSynthesis.cancel();
      }
    } catch {
      // ignore synthesis errors
    }
  }, []);

  const speakChapter = useCallback(
    (chapterIdx: number) => {
      if (!voiceEnabled) return;
      try {
        if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
        window.speechSynthesis.cancel();
        const ch = GUIDE_CHAPTERS[chapterIdx];
        if (!ch) return;
        const utter = new SpeechSynthesisUtterance(ch.narration);
        utter.lang = 'fr-FR';
        utter.rate = Math.min(1.5, speed * 1.02);
        const voices = window.speechSynthesis.getVoices();
        const frVoice = voices.find((v) => v.lang.toLowerCase().startsWith('fr'));
        if (frVoice) utter.voice = frVoice;
        window.speechSynthesis.speak(utter);
      } catch {
        // ignore speech errors
      }
    },
    [voiceEnabled, speed]
  );

  // Paint initial or static frame whenever subtitles / time change while paused
  const paintCurrent = useCallback(
    (timeVal: number) => {
      const canvas = canvasRef.current;
      if (!canvas) return;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;
      renderFrame(ctx, timeVal, showSubtitles);
    },
    [showSubtitles]
  );

  useEffect(() => {
    paintCurrent(timeRef.current);
  }, [paintCurrent]);

  // Animation loop when playing
  useEffect(() => {
    if (!isPlaying) {
      if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
      lastFrameRef.current = null;
      stopSpeech();
      lastSpokenChapterRef.current = -1;
      paintCurrent(timeRef.current);
      return;
    }

    const curCh = findChapterAtTime(timeRef.current).index;
    if (lastSpokenChapterRef.current !== curCh) {
      lastSpokenChapterRef.current = curCh;
      speakChapter(curCh);
    }

    const step = (ts: number) => {
      if (lastFrameRef.current === null) {
        lastFrameRef.current = ts;
      }
      const deltaSec = Math.min(0.1, (ts - lastFrameRef.current) / 1000) * speed;
      lastFrameRef.current = ts;
      let nextTime = timeRef.current + deltaSec;
      if (nextTime >= TOTAL_DURATION) {
        nextTime = TOTAL_DURATION;
        timeRef.current = nextTime;
        setCurrentTime(nextTime);
        paintCurrent(nextTime);
        setIsPlaying(false);
        stopSpeech();
        return;
      }
      timeRef.current = nextTime;
      setCurrentTime(nextTime);
      paintCurrent(nextTime);

      const nextCh = findChapterAtTime(nextTime).index;
      if (nextCh !== lastSpokenChapterRef.current) {
        lastSpokenChapterRef.current = nextCh;
        speakChapter(nextCh);
      }

      rafRef.current = requestAnimationFrame(step);
    };

    rafRef.current = requestAnimationFrame(step);
    return () => {
      if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
      stopSpeech();
    };
  }, [isPlaying, speed, paintCurrent, speakChapter, stopSpeech]);

  // Fullscreen state listener
  useEffect(() => {
    const onFsChange = () => {
      setIsFullscreen(Boolean(document.fullscreenElement));
    };
    document.addEventListener('fullscreenchange', onFsChange);
    return () => document.removeEventListener('fullscreenchange', onFsChange);
  }, []);

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      recorderCancelRef.current = true;
      stopSpeech();
    };
  }, [stopSpeech]);

  const seekTo = useCallback(
    (sec: number, autoPlayIfPaused = false) => {
      const clamped = Math.max(0, Math.min(TOTAL_DURATION, sec));
      timeRef.current = clamped;
      setCurrentTime(clamped);
      paintCurrent(clamped);
      const nextCh = findChapterAtTime(clamped).index;
      if (isPlaying || autoPlayIfPaused) {
        lastSpokenChapterRef.current = nextCh;
        if (autoPlayIfPaused && !isPlaying) {
          setIsPlaying(true);
        } else {
          speakChapter(nextCh);
        }
      } else {
        lastSpokenChapterRef.current = -1;
      }
    },
    [paintCurrent, isPlaying, speakChapter]
  );

  const togglePlay = () => {
    if (currentTime >= TOTAL_DURATION - 0.1) {
      timeRef.current = 0;
      setCurrentTime(0);
    }
    setIsPlaying((prev) => !prev);
  };

  const toggleVoice = () => {
    setVoiceEnabled((prev) => {
      const next = !prev;
      if (!next) {
        stopSpeech();
      } else if (isPlaying) {
        lastSpokenChapterRef.current = activeChapterInfo.index;
        setTimeout(() => {
          try {
            if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
              window.speechSynthesis.cancel();
              const utter = new SpeechSynthesisUtterance(GUIDE_CHAPTERS[activeChapterInfo.index].narration);
              utter.lang = 'fr-FR';
              utter.rate = Math.min(1.5, speed * 1.02);
              const frVoice = window.speechSynthesis
                .getVoices()
                .find((v) => v.lang.toLowerCase().startsWith('fr'));
              if (frVoice) utter.voice = frVoice;
              window.speechSynthesis.speak(utter);
            }
          } catch {
            // ignore
          }
        }, 0);
      }
      return next;
    });
  };

  const cycleSpeed = () => {
    setSpeed((prev) => (prev === 1 ? 1.25 : prev === 1.25 ? 1.5 : 1));
  };

  const toggleFullscreen = async () => {
    try {
      if (!document.fullscreenElement && containerRef.current?.requestFullscreen) {
        await containerRef.current.requestFullscreen();
      } else if (document.fullscreenElement && document.exitFullscreen) {
        await document.exitFullscreen();
      }
    } catch {
      // ignore if iframe blocks fullscreen
    }
  };

  const jumpChapter = (delta: number) => {
    const targetIdx = Math.max(
      0,
      Math.min(GUIDE_CHAPTERS.length - 1, activeChapterInfo.index + delta)
    );
    seekTo(CHAPTER_STARTS[targetIdx], isPlaying);
  };

  const handleExportVideo = async () => {
    if (exporting) {
      recorderCancelRef.current = true;
      return;
    }
    setExportMessage(null);
    if (
      typeof window === 'undefined' ||
      typeof MediaRecorder === 'undefined' ||
      !canvasRef.current?.captureStream
    ) {
      setExportMessage('L’export vidéo direct n’est pas pris en charge par ce navigateur.');
      return;
    }

    setIsPlaying(false);
    stopSpeech();
    setExporting(true);
    setExportPct(0);
    recorderCancelRef.current = false;

    try {
      const offCanvas = document.createElement('canvas');
      offCanvas.width = CANVAS_W;
      offCanvas.height = CANVAS_H;
      const offCtx = offCanvas.getContext('2d');
      if (!offCtx) throw new Error('Canvas indisponible.');

      const stream = offCanvas.captureStream(30);
      const mimeType = MediaRecorder.isTypeSupported('video/webm;codecs=vp9')
        ? 'video/webm;codecs=vp9'
        : MediaRecorder.isTypeSupported('video/webm')
          ? 'video/webm'
          : '';
      const recorder = mimeType
        ? new MediaRecorder(stream, { mimeType, videoBitsPerSecond: 2_800_000 })
        : new MediaRecorder(stream);

      const chunks: BlobPart[] = [];
      recorder.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) chunks.push(ev.data);
      };

      const donePromise = new Promise<Blob>((resolve) => {
        recorder.onstop = () => {
          resolve(new Blob(chunks, { type: mimeType || 'video/webm' }));
        };
      });

      recorder.start();

      // Render a crisp accelerated summary capture (~24s total exported video: 4s/chapter)
      const fps = 30;
      const secPerChapter = 4;
      const totalExportFrames = GUIDE_CHAPTERS.length * secPerChapter * fps;
      for (let f = 0; f < totalExportFrames; f++) {
        if (recorderCancelRef.current) break;
        const chIdx = Math.min(
          GUIDE_CHAPTERS.length - 1,
          Math.floor(f / (secPerChapter * fps))
        );
        const frameInCh = f % (secPerChapter * fps);
        const ratio = frameInCh / (secPerChapter * fps);
        const simulatedTime =
          CHAPTER_STARTS[chIdx] + ratio * GUIDE_CHAPTERS[chIdx].durationSec;
        renderFrame(offCtx, simulatedTime, true);
        if (f % 6 === 0) {
          setExportPct(Math.round(((f + 1) / totalExportFrames) * 100));
          await new Promise((r) => setTimeout(r, 16));
        }
      }

      recorder.stop();
      const blob = await donePromise;
      stream.getTracks().forEach((t) => t.stop());

      if (!recorderCancelRef.current && blob.size > 0) {
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = 'guide-radar-match-conditions.webm';
        document.body.appendChild(a);
        a.click();
        a.remove();
        window.setTimeout(() => URL.revokeObjectURL(url), 4000);
        setExportMessage('Vidéo téléchargée : guide-radar-match-conditions.webm');
      }
    } catch {
      setExportMessage('Impossible de générer le fichier vidéo sur ce navigateur.');
    } finally {
      setExporting(false);
      setExportPct(0);
    }
  };

  const pct = Math.max(0, Math.min(100, (currentTime / TOTAL_DURATION) * 100));

  return (
    <section
      aria-label="Guide vidéo Radar Match et Conditions"
      className={
        compact
          ? 'space-y-3'
          : 'bg-white dark:bg-[#0B172E] border border-blue-200 dark:border-blue-500/30 rounded-2xl p-4 sm:p-6 space-y-5 shadow-xs'
      }
    >
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div className="space-y-0.5 min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="font-display text-lg sm:text-xl font-bold text-slate-900 dark:text-white tracking-tight">
              Guide vidéo · Radar &amp; Conditions
            </h2>
            <span className="text-[11px] font-mono tabular-nums font-semibold text-blue-700 dark:text-cyan-400">
              {formatTime(TOTAL_DURATION)} · 6 chapitres
            </span>
          </div>
          <p className="text-xs text-slate-600 dark:text-slate-400">
            Découvrez le fonctionnement du Radar, l’analyse IA multi-sports, VIP Élite et les conditions d’utilisation.
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => void handleExportVideo()}
            className="min-h-[38px] inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-blue-200 dark:border-blue-500/30 bg-[#EFF5FF] dark:bg-[#0F203D] hover:bg-blue-100 dark:hover:bg-blue-500/20 text-xs font-semibold text-blue-700 dark:text-sky-300 transition-colors cursor-pointer whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            <span>{exporting ? `Export ${exportPct}% (Annuler)` : 'Télécharger vidéo'}</span>
          </button>
          {onClose && (
            <button
              type="button"
              onClick={() => {
                setIsPlaying(false);
                stopSpeech();
                onClose();
              }}
              aria-label="Fermer la vidéo guide"
              className="min-h-[38px] min-w-[38px] rounded-xl border border-slate-200 dark:border-white/15 bg-white dark:bg-[#0F203D] text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white flex items-center justify-center cursor-pointer"
            >
              <X className="w-4 h-4" aria-hidden="true" />
            </button>
          )}
        </div>
      </div>

      {exportMessage && (
        <div className="rounded-xl border border-blue-200 dark:border-cyan-500/30 bg-blue-50 dark:bg-cyan-500/10 px-3.5 py-2 text-xs text-blue-800 dark:text-cyan-200 flex items-center gap-2">
          <ShieldCheck className="w-4 h-4 shrink-0" aria-hidden="true" />
          <span>{exportMessage}</span>
        </div>
      )}

      {/* Main Layout: 16:9 Canvas Player + Chapter Playlist */}
      <div
        className={
          compact
            ? 'space-y-3'
            : 'grid grid-cols-1 lg:grid-cols-[1.65fr_1fr] gap-4 items-start'
        }
      >
        {/* Video Frame Container */}
        <div
          ref={containerRef}
          className="rounded-2xl overflow-hidden bg-[#040B1A] border border-slate-800 shadow-lg"
        >
          <div className="relative aspect-video w-full bg-[#040B1A]">
            <canvas
              ref={canvasRef}
              width={CANVAS_W}
              height={CANVAS_H}
              onClick={togglePlay}
              className="w-full h-full block cursor-pointer"
            />

            {/* Center Play Overlay when Paused */}
            {!isPlaying && (
              <button
                type="button"
                onClick={togglePlay}
                aria-label={currentTime >= TOTAL_DURATION - 0.1 ? 'Revoir la vidéo' : 'Lancer la vidéo guide'}
                className="absolute inset-0 flex flex-col items-center justify-center gap-3 bg-slate-950/35 hover:bg-slate-950/25 transition-colors cursor-pointer group"
              >
                <span className="w-16 h-16 sm:w-20 sm:h-20 rounded-full bg-cyan-400 group-hover:bg-cyan-300 text-slate-950 flex items-center justify-center shadow-xl shadow-cyan-950/40 transition-transform group-hover:scale-105">
                  {currentTime >= TOTAL_DURATION - 0.1 ? (
                    <RotateCcw className="w-7 h-7 sm:w-8 sm:h-8" aria-hidden="true" />
                  ) : (
                    <Play className="w-7 h-7 sm:w-8 sm:h-8 ml-0.5 fill-current" aria-hidden="true" />
                  )}
                </span>
                <span className="px-3.5 py-1.5 rounded-full bg-slate-950/80 border border-white/15 text-xs sm:text-sm font-semibold text-white">
                  {currentTime >= TOTAL_DURATION - 0.1
                    ? 'Revoir le guide complet'
                    : `Regarder · ${activeChapter.title}`}
                </span>
              </button>
            )}
          </div>

          {/* Transport Bar */}
          <div className="bg-[#071124] border-t border-white/10 px-3 sm:px-4 py-2.5 space-y-2">
            {/* Scrubber with chapter markers */}
            <div className="relative h-5 flex items-center">
              <div className="w-full h-1.5 rounded-full bg-slate-700/80 overflow-hidden relative">
                <div
                  className="h-full bg-cyan-400 rounded-full"
                  style={{ width: `${pct}%` }}
                />
                {CHAPTER_STARTS.slice(1).map((startSec) => (
                  <span
                    key={startSec}
                    aria-hidden="true"
                    className="absolute top-0 bottom-0 w-0.5 bg-slate-950/90"
                    style={{ left: `${(startSec / TOTAL_DURATION) * 100}%` }}
                  />
                ))}
              </div>
              <input
                type="range"
                min={0}
                max={TOTAL_DURATION}
                step={0.1}
                value={currentTime}
                aria-label="Position dans la vidéo guide"
                onChange={(e) => seekTo(Number(e.target.value), false)}
                className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
              />
            </div>

            {/* Controls Row */}
            <div className="flex flex-wrap items-center justify-between gap-2 text-slate-200">
              <div className="flex items-center gap-1 sm:gap-1.5">
                <button
                  type="button"
                  onClick={() => jumpChapter(-1)}
                  aria-label="Chapitre précédent"
                  className="min-w-[36px] min-h-[36px] rounded-lg hover:bg-white/10 flex items-center justify-center cursor-pointer"
                >
                  <ChevronLeft className="w-4 h-4" aria-hidden="true" />
                </button>
                <button
                  type="button"
                  onClick={togglePlay}
                  aria-label={isPlaying ? 'Mettre en pause' : 'Lire'}
                  className="min-w-[38px] min-h-[36px] rounded-lg bg-cyan-400 hover:bg-cyan-300 text-slate-950 flex items-center justify-center cursor-pointer"
                >
                  {isPlaying ? (
                    <Pause className="w-4 h-4 fill-current" aria-hidden="true" />
                  ) : (
                    <Play className="w-4 h-4 ml-0.5 fill-current" aria-hidden="true" />
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => jumpChapter(1)}
                  aria-label="Chapitre suivant"
                  className="min-w-[36px] min-h-[36px] rounded-lg hover:bg-white/10 flex items-center justify-center cursor-pointer"
                >
                  <ChevronRight className="w-4 h-4" aria-hidden="true" />
                </button>
                <span className="ml-1 text-[11px] sm:text-xs font-mono tabular-nums text-slate-300">
                  {formatTime(currentTime)} / {formatTime(TOTAL_DURATION)}
                </span>
              </div>

              <div className="flex items-center gap-1 sm:gap-1.5">
                <button
                  type="button"
                  onClick={toggleVoice}
                  aria-pressed={voiceEnabled}
                  title={voiceEnabled ? 'Désactiver la voix française' : 'Activer la voix française'}
                  className={`min-h-[36px] px-2.5 rounded-lg text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer transition-colors ${
                    voiceEnabled
                      ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-400/35'
                      : 'hover:bg-white/10 text-slate-400 border border-transparent'
                  }`}
                >
                  {voiceEnabled ? (
                    <Volume2 className="w-3.5 h-3.5" aria-hidden="true" />
                  ) : (
                    <VolumeX className="w-3.5 h-3.5" aria-hidden="true" />
                  )}
                  <span className="hidden sm:inline">Voix FR</span>
                </button>
                <button
                  type="button"
                  onClick={() => setShowSubtitles((prev) => !prev)}
                  aria-pressed={showSubtitles}
                  title="Sous-titres"
                  className={`min-h-[36px] px-2 rounded-lg text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer transition-colors ${
                    showSubtitles
                      ? 'bg-cyan-500/20 text-cyan-300 border border-cyan-400/35'
                      : 'hover:bg-white/10 text-slate-400 border border-transparent'
                  }`}
                >
                  <Captions className="w-3.5 h-3.5" aria-hidden="true" />
                </button>
                <button
                  type="button"
                  onClick={cycleSpeed}
                  title="Vitesse de lecture"
                  className="min-h-[36px] px-2 rounded-lg hover:bg-white/10 text-[11px] font-mono font-bold tabular-nums text-slate-200 cursor-pointer"
                >
                  {speed}x
                </button>
                <button
                  type="button"
                  onClick={() => void toggleFullscreen()}
                  aria-label={isFullscreen ? 'Quitter le plein écran' : 'Plein écran'}
                  className="min-w-[36px] min-h-[36px] rounded-lg hover:bg-white/10 flex items-center justify-center cursor-pointer"
                >
                  {isFullscreen ? (
                    <Minimize2 className="w-4 h-4" aria-hidden="true" />
                  ) : (
                    <Maximize2 className="w-4 h-4" aria-hidden="true" />
                  )}
                </button>
              </div>
            </div>
          </div>
        </div>

        {/* Chapter Playlist */}
        <div
          className={
            compact
              ? 'grid grid-cols-2 sm:grid-cols-3 gap-2'
              : 'space-y-2'
          }
        >
          {!compact && (
            <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 px-1">
              Sommaire de la vidéo
            </p>
          )}
          {GUIDE_CHAPTERS.map((ch, idx) => {
            const active = activeChapterInfo.index === idx;
            return (
              <button
                key={ch.id}
                type="button"
                onClick={() => seekTo(CHAPTER_STARTS[idx], true)}
                className={`w-full text-left rounded-xl border p-3 transition-colors cursor-pointer flex items-start gap-2.5 ${
                  active
                    ? 'bg-blue-600/10 dark:bg-cyan-500/15 border-blue-400/60 dark:border-cyan-400/50'
                    : 'bg-[#F8FAFF] dark:bg-[#071124] border-blue-100 dark:border-white/10 hover:border-blue-300 dark:hover:border-white/25'
                }`}
              >
                <span
                  className={`font-mono text-xs font-bold tabular-nums px-1.5 py-0.5 rounded-md shrink-0 ${
                    active
                      ? 'bg-cyan-400 text-slate-950'
                      : 'bg-slate-200/80 dark:bg-white/10 text-slate-700 dark:text-slate-300'
                  }`}
                >
                  {ch.indexLabel}
                </span>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs sm:text-sm font-bold text-slate-900 dark:text-white truncate">
                      {compact ? ch.shortTitle : ch.title}
                    </span>
                    <span className="text-[11px] font-mono tabular-nums text-slate-500 dark:text-slate-400 shrink-0">
                      {formatTime(CHAPTER_STARTS[idx])}
                    </span>
                  </div>
                  {!compact && (
                    <p className="text-[11px] text-slate-600 dark:text-slate-400 mt-0.5 line-clamp-1">
                      {ch.subtitle}
                    </p>
                  )}
                </div>
              </button>
            );
          })}
        </div>
      </div>
    </section>
  );
}
