import React, { useMemo } from 'react';
import { X } from 'lucide-react';
import type { Player, Team } from '../types';

export function hashStr(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
  return Math.abs(h);
}

/* ------------------------------------------------------------------ */
/* Takım logosu — 10 özgün geometrik amblem                             */
/* ------------------------------------------------------------------ */
export function TeamLogo({ team, size = 48, glow = false }: { team: Pick<Team, 'colors' | 'logo' | 'short'>; size?: number; glow?: boolean }) {
  const id = useMemo(() => `lg${hashStr(team.short + team.colors.primary + team.logo)}`, [team.short, team.colors.primary, team.logo]);
  const p = team.colors.primary;
  const s = team.colors.secondary;
  const emblem = (() => {
    switch (team.logo % 10) {
      case 0: return <><path d="M32 5 L55 13 V31 C55 45 45 55 32 60 C19 55 9 45 9 31 V13 Z" fill={`url(#${id})`} /><path d="M32 16 L36 27 L48 28 L39 36 L42 48 L32 41 L22 48 L25 36 L16 28 L28 27 Z" fill={s} opacity=".92" /></>;
      case 1: return <><path d="M12 12 C24 4 46 8 54 20 C42 20 34 26 30 34 C38 32 46 36 50 44 C36 52 18 48 10 36 C16 34 20 32 22 28 C18 24 14 18 12 12Z" fill={`url(#${id})`} /><circle cx="22" cy="21" r="3.2" fill={s} /><path d="M30 34 L49 55 M40 34 L25 55" stroke={s} strokeWidth="4" strokeLinecap="round" /></>;
      case 2: return <><path d="M35 4 L14 35 H28 L22 60 L52 26 H37 L45 4 Z" fill={`url(#${id})`} /><path d="M35 4 L14 35 H28" fill={s} opacity=".6" /></>;
      case 3: return <><path d="M32 6 L47 14 L50 25 L57 28 L49 34 L52 44 L42 42 L32 58 L22 42 L12 44 L15 34 L7 28 L14 25 L17 14 Z" fill={`url(#${id})`} /><path d="M23 28 L28 24 L32 29 L36 24 L41 28 L38 39 L32 46 L26 39 Z" fill={s} /><circle cx="27" cy="32" r="2" fill="#0b1020" /><circle cx="37" cy="32" r="2" fill="#0b1020" /></>;
      case 4: return <><circle cx="32" cy="32" r="13" fill={`url(#${id})`} />{[0, 45, 90, 135, 180, 225, 270, 315].map((deg) => <path key={deg} d="M32 9 L36 19 H28 Z" fill={s} transform={`rotate(${deg} 32 32)`} />)}<circle cx="32" cy="32" r="6" fill={s} /></>;
      case 5: return <><path d="M32 6 C43 6 52 15 52 27 V44 C52 52 46 58 38 58 H26 C18 58 12 52 12 44 V27 C12 15 21 6 32 6Z" fill={`url(#${id})`} /><circle cx="24" cy="31" r="4" fill={s} /><circle cx="40" cy="31" r="4" fill={s} /><path d="M24 45 C28 49 36 49 40 45" stroke={s} strokeWidth="3.5" fill="none" strokeLinecap="round" /></>;
      case 6: return <><path d="M32 4 L56 18 V42 L32 60 L8 42 V18 Z" fill={`url(#${id})`} /><path d="M32 4 L56 18 L32 32 L8 18 Z" fill={s} opacity=".55" /><path d="M32 32 V60 L8 42 V18 Z" fill="#000" opacity=".18" /><path d="M32 4 L56 18 V42 L32 60 Z" fill="#fff" opacity=".07" /></>;
      case 7: return <><path d="M32 4 C40 16 52 23 51 39 C50 51 42 59 32 59 C22 59 14 51 13 39 C12 23 24 16 32 4Z" fill={`url(#${id})`} /><path d="M32 23 C37 30 41 34 40 41 C39 47 36 51 32 52 C28 51 25 47 24 41 C23 34 27 30 32 23Z" fill={s} /></>;
      case 8: return <><path d="M20 10 H44 V22 H52 V46 H44 V56 H20 V46 H12 V22 H20 Z" fill={`url(#${id})`} /><rect x="24" y="25" width="16" height="16" rx="2" fill={s} /><path d="M32 25 V41 M24 33 H40" stroke="#0b1020" strokeWidth="2.5" /></>;
      default: return <><path d="M6 36 C12 20 22 18 32 30 C42 42 52 40 58 24 V38 C52 52 42 54 32 42 C22 30 12 32 6 48 Z" fill={`url(#${id})`} /><path d="M8 26 C16 24 24 28 32 36 C40 44 48 46 56 42" stroke={s} strokeWidth="3.5" fill="none" strokeLinecap="round" /></>;
    }
  })();
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" className={glow ? 'logo-glow' : undefined} aria-label={team.short}>
      <defs>
        <linearGradient id={id} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor={p} /><stop offset="100%" stopColor={s} />
        </linearGradient>
      </defs>
      {emblem}
    </svg>
  );
}

/* ------------------------------------------------------------------ */
/* Prosedürel 2D oyuncu portresi                                       */
/* ------------------------------------------------------------------ */
const SKIN = ['#f6d5bd', '#eec3a4', '#dca57e', '#c78d64', '#a86c48', '#8a5639', '#f1c9a8', '#e3b18f'];
const HAIR = ['#15131a', '#2b1c14', '#4a2c1d', '#0e0e12', '#6b4423', '#d8b26e', '#b9bec9', '#7a3b2e', '#1f2937', '#3b1f2b'];
const BG_PAIRS = [['#2563eb', '#7c3aed'], ['#0ea5e9', '#1e1b4b'], ['#7c3aed', '#db2777'], ['#0d9488', '#1e3a8a'], ['#ea580c', '#7c2d12'], ['#4f46e5', '#0f172a']];

export function Portrait({ player, team, size = 72, ring = true }: { player: Pick<Player, 'id' | 'name' | 'nickname'>; team?: Pick<Team, 'colors'> | null; size?: number; ring?: boolean }) {
  const h = hashStr(player.id + player.name);
  const skin = SKIN[h % SKIN.length];
  const hair = HAIR[(h >> 3) % HAIR.length];
  const style = (h >> 7) % 6;
  const faceW = 27 + ((h >> 5) % 5);
  const eyes = (h >> 11) % 3;
  const jersey = team?.colors.primary ?? '#38bdf8';
  const accent = team?.colors.secondary ?? '#8b5cf6';
  const bg = BG_PAIRS[(h >> 13) % BG_PAIRS.length];
  const id = `pg${h % 100000}`;
  const hairEl = (() => {
    switch (style) {
      case 0: return <path d={`M${50 - faceW / 2 - 2} 40 C${50 - faceW / 2 - 3} 20 50 15 ${50 + faceW / 2 + 2} 20 C${50 + faceW / 2 + 3} 24 ${50 + faceW / 2 + 1} 30 ${50 + faceW / 2 - 2} 32 C${50 + faceW / 2 - 8} 25 42 23 36 27 C32 30 30 36 ${50 - faceW / 2 - 2} 40Z`} fill={hair} />;
      case 1: return <><path d={`M${50 - faceW / 2 - 1} 38 C${50 - faceW / 2 - 2} 18 52 14 ${50 + faceW / 2 + 2} 20 L${50 + faceW / 2 + 3} 34 C60 26 52 26 46 27 C38 28 30 32 ${50 - faceW / 2 - 1} 38Z`} fill={hair} /><path d="M34 27 C42 20 52 19 62 24" stroke="#fff" strokeOpacity=".16" strokeWidth="2" fill="none" /></>;
      case 2: return <><circle cx="50" cy="17" r="9" fill={hair} /><path d={`M${50 - faceW / 2 - 1} 36 C${50 - faceW / 2} 22 50 21 ${50 + faceW / 2 + 1} 26 L${50 + faceW / 2} 35 C58 29 42 27 34 32Z`} fill={hair} /></>;
      case 3: return <g fill={hair}>{[[35, 27, 8], [43, 21, 9], [53, 20, 10], [61, 25, 8], [65, 34, 7], [30, 35, 7], [39, 29, 8], [49, 25, 9], [58, 29, 8], [45, 33, 7], [55, 34, 7]].map(([cx, cy, r], i) => <circle key={i} cx={cx} cy={cy} r={r} />)}</g>;
      case 4: return <><path d={`M${50 - faceW / 2 - 2} 35 C${50 - faceW / 2 - 2} 22 50 21 ${50 + faceW / 2 + 2} 25 L${50 + faceW / 2 + 1} 33 C58 27 42 26 35 31Z`} fill={hair} /><path d={`M${50 + faceW / 2 + 1} 27 C${50 + faceW / 2 + 7} 34 ${50 + faceW / 2 + 4} 46 ${50 + faceW / 2 - 2} 46Z`} fill={hair} /></>;
      default: return <path d={`M${50 - faceW / 2 - 2} 37 C${50 - faceW / 2 - 4} 15 54 12 63 20 C68 25 66 33 65 37 C63 25 56 23 48 25 C40 27 34 31 32 37Z`} fill={hair} />;
    }
  })();
  return (
    <div className={`portrait ${ring ? 'portrait-ring' : ''}`} style={{ width: size, height: size }}>
      <svg viewBox="0 0 100 100" width={size} height={size} aria-label={player.nickname}>
        <defs>
          <linearGradient id={id} x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stopColor={bg[0]} /><stop offset="100%" stopColor={bg[1]} /></linearGradient>
          <linearGradient id={id + 'j'} x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stopColor={jersey} /><stop offset="100%" stopColor={accent} /></linearGradient>
          <clipPath id={id + 'c'}><rect width="100" height="100" rx="18" /></clipPath>
        </defs>
        <g clipPath={`url(#${id}c)`}>
          <rect width="100" height="100" fill={`url(#${id})`} />
          <circle cx="78" cy="20" r="34" fill="#fff" opacity=".06" />
          <circle cx="16" cy="86" r="32" fill="#000" opacity=".16" />
          <path d="M86 0 H100 V100 H70 C84 80 90 42 86 0Z" fill="#fff" opacity=".035" />
          {/* omuzlar / forma */}
          <path d="M10 104 C12 81 28 73 50 73 C72 73 88 81 90 104 Z" fill={`url(#${id}j)`} />
          <path d="M38 74 L50 88 L62 74" fill="none" stroke={accent} strokeWidth="4" opacity=".9" />
          <path d="M22 84 C27 80 32 78 38 77 M78 84 C73 80 68 78 62 77" stroke="#fff" strokeOpacity=".28" strokeWidth="2.5" fill="none" />
          {/* boyun */}
          <path d="M41 64 H59 V76 C55 82 45 82 41 76 Z" fill={skin} />
          <path d="M41 69 C45 74 55 74 59 69 V76 C55 81 45 81 41 76 Z" fill="#000" opacity=".13" />
          {/* kulaklar */}
          <ellipse cx={50 - faceW / 2 - 3} cy="49" rx="4.2" ry="6.5" fill={skin} />
          <ellipse cx={50 + faceW / 2 + 3} cy="49" rx="4.2" ry="6.5" fill={skin} />
          {/* yüz */}
          <path d={`M${50 - faceW / 2} 42 C${50 - faceW / 2} 26 50 23 ${50 + faceW / 2} 26 C${50 + faceW / 2 + 2} 41 ${50 + faceW / 2} 55 50 66 C${50 - faceW / 2} 60 ${50 - faceW / 2 - 1} 52 ${50 - faceW / 2} 42Z`} fill={skin} />
          {/* yüz gölgesi */}
          <path d={`M${50 + faceW / 2 - 3} 30 C${50 + faceW / 2 + 2} 42 ${50 + faceW / 2 - 3} 58 50 66 C${50 + faceW / 2 - 3} 58 ${50 + faceW / 2 - 6} 42 ${50 + faceW / 2 - 3} 30Z`} fill="#000" opacity=".08" />
          {hairEl}
          {/* kaşlar */}
          <path d={`M${50 - faceW / 2 + 6} 44 L${50 - 5} 43`} stroke={hair} strokeWidth="2.4" strokeLinecap="round" />
          <path d={`M${50 + 5} 43 L${50 + faceW / 2 - 6} 44`} stroke={hair} strokeWidth="2.4" strokeLinecap="round" />
          {/* gözler */}
          {eyes === 0 ? <><ellipse cx={50 - 8} cy="49" rx="2.6" ry="2.9" fill="#1a1a22" /><ellipse cx={50 + 8} cy="49" rx="2.6" ry="2.9" fill="#1a1a22" /><circle cx={50 - 9} cy="48" r=".9" fill="#fff" /><circle cx={50 + 7} cy="48" r=".9" fill="#fff" /></>
            : eyes === 1 ? <><path d={`M${50 - 12} 49 Q${50 - 8} 46 ${50 - 4} 49`} stroke="#1a1a22" strokeWidth="2.2" fill="none" strokeLinecap="round" /><path d={`M${50 + 4} 49 Q${50 + 8} 46 ${50 + 12} 49`} stroke="#1a1a22" strokeWidth="2.2" fill="none" strokeLinecap="round" /></>
              : <><rect x={50 - 12} y="46.5" width="8.5" height="5.5" rx="2" fill="#111827" /><rect x={50 + 3.5} y="46.5" width="8.5" height="5.5" rx="2" fill="#111827" /><path d={`M${50 - 12} 48 H${50 - 4} M${50 + 3.5} 48 H${50 + 12}`} stroke="#111827" strokeWidth="1.6" /></>}
          {/* burun ve ağız */}
          <path d="M50 51 L48.5 57 L51.5 57.5" stroke="#000" strokeOpacity=".28" strokeWidth="1.6" fill="none" strokeLinecap="round" strokeLinejoin="round" />
          <path d={h % 3 === 0 ? 'M44 61 Q50 65 56 61' : h % 3 === 1 ? 'M44 62 Q50 63.5 56 62' : 'M45 61.5 Q50 63 55 60.5'} stroke="#6b2f2f" strokeWidth="2" fill="none" strokeLinecap="round" />
          {/* kulaklık */}
          <path d={`M${50 - faceW / 2 - 6} 48 C${50 - faceW / 2 - 6} 20 50 12 ${50 + faceW / 2 + 6} 24`} stroke="#111827" strokeWidth="4" fill="none" strokeLinecap="round" />
          <rect x={50 - faceW / 2 - 10} y="42" width="9" height="16" rx="4" fill="#111827" stroke="#38bdf8" strokeWidth="1.4" />
          <rect x={50 + faceW / 2 + 1} y="42" width="9" height="16" rx="4" fill="#111827" stroke="#38bdf8" strokeWidth="1.4" />
          <path d={`M${50 - faceW / 2 - 8} 57 C${50 - faceW / 2 + 2} 68 48 70 44 68`} stroke="#111827" strokeWidth="2.2" fill="none" strokeLinecap="round" />
          <circle cx="44" cy="68" r="2" fill="#38bdf8" />
          {/* alt karartma */}
          <rect y="88" width="100" height="12" fill="#000" opacity=".22" />
        </g>
      </svg>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Forma önizlemesi                                                    */
/* ------------------------------------------------------------------ */
export function KitPreview({ colors, kit = 0, size = 100 }: { colors: { primary: string; secondary: string }; kit?: number; size?: number }) {
  const id = useMemo(() => `kt${hashStr(colors.primary + colors.secondary + kit)}`, [colors.primary, colors.secondary, kit]);
  return (
    <svg width={size} height={size} viewBox="0 0 100 100" aria-label="Forma">
      <defs>
        <linearGradient id={id} x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stopColor={colors.primary} /><stop offset="100%" stopColor={colors.secondary} /></linearGradient>
        <clipPath id={id + 'c'}><path d="M32 14 L42 10 C44 18 56 18 58 10 L68 14 L88 30 L78 44 L70 37 V90 H30 V37 L22 44 L12 30 Z" /></clipPath>
      </defs>
      <path d="M32 14 L42 10 C44 18 56 18 58 10 L68 14 L88 30 L78 44 L70 37 V90 H30 V37 L22 44 L12 30 Z" fill={`url(#${id})`} />
      <g clipPath={`url(#${id}c)`}>
        {kit === 0 && <>{[33, 44, 55, 66].map((x) => <rect key={x} x={x} y="8" width="7" height="90" fill={colors.secondary} opacity=".65" />)}</>}
        {kit === 1 && <><path d="M8 66 C24 46 38 82 54 60 C68 42 80 66 94 52 V96 H8Z" fill={colors.secondary} opacity=".75" /><path d="M8 50 C24 32 38 66 54 44 C68 28 80 50 94 38" stroke="#fff" strokeOpacity=".35" strokeWidth="3" fill="none" /></>}
        {kit === 2 && <><path d="M30 54 L50 30 L70 54 L58 54 L58 94 H42 V54Z" fill={colors.secondary} opacity=".72" /><path d="M30 94 L50 70 L70 94Z" fill="#fff" opacity=".14" /></>}
        {kit === 3 && <><rect x="30" y="10" width="40" height="82" fill={colors.secondary} opacity=".75" /><rect x="42" y="10" width="6" height="82" fill="#fff" opacity=".28" /></>}
        <path d="M30 37 H70" stroke="#000" strokeOpacity=".2" strokeWidth="2" />
      </g>
      <path d="M42 10 C44 18 56 18 58 10" fill="none" stroke="#fff" strokeOpacity=".5" strokeWidth="2" />
      <text x="50" y="70" textAnchor="middle" fontSize="14" fontWeight="800" fill="#fff" opacity=".85" fontFamily="Inter, sans-serif">RD</text>
    </svg>
  );
}

/* ------------------------------------------------------------------ */
/* Küçük görsel parçalar                                               */
/* ------------------------------------------------------------------ */
export function OvrBadge({ value, size = 'md' }: { value: number; size?: 'sm' | 'md' | 'lg' }) {
  const v = Math.round(value);
  const tone = v >= 80 ? 'elite' : v >= 68 ? 'good' : v >= 56 ? 'mid' : 'low';
  return <span className={`ovr ovr-${tone} ovr-${size}`}>{v}</span>;
}
export function Bar({ value, max = 100, color, height = 6 }: { value: number; max?: number; color?: string; height?: number }) {
  const pct = Math.max(0, Math.min(100, (value / max) * 100));
  return <div className="bar" style={{ height }}><div className="bar-fill" style={{ width: `${pct}%`, background: color }} /></div>;
}
export function attrcColor(v: number): string {
  if (v >= 82) return '#34d399'; if (v >= 70) return '#38bdf8'; if (v >= 58) return '#a78bfa'; if (v >= 46) return '#fbbf24'; return '#fb7185';
}
export function moodColor(v: number): string {
  if (v >= 72) return '#34d399'; if (v >= 55) return '#38bdf8'; if (v >= 40) return '#fbbf24'; return '#fb7185';
}
export function formColor(v: number): string {
  if (v >= 72) return '#34d399'; if (v >= 56) return '#38bdf8'; if (v >= 42) return '#fbbf24'; return '#fb7185';
}
export interface ScoutView { text: string; pct: number; hidden: boolean; exact: boolean }
export function scoutAttr(player: Player, key: keyof Player['attrs']): ScoutView {
  const actual = player.attrs[key];
  const k = player.knowledge;
  if (k >= 80) return { text: String(Math.round(actual)), pct: actual, hidden: false, exact: true };
  if (k >= 55) return { text: `~${Math.round(actual)}`, pct: actual, hidden: false, exact: false };
  if (k >= 32) {
    const lo = Math.max(20, Math.floor((actual - 7) / 2) * 2), hi = Math.min(99, Math.ceil((actual + 7) / 2) * 2);
    return { text: `${lo}-${hi}`, pct: (lo + hi) / 2, hidden: false, exact: false };
  }
  return { text: '?', pct: 50, hidden: true, exact: false };
}
export function knowledgeLabel(k: number): string {
  if (k >= 85) return 'Tam gözlem'; if (k >= 60) return 'İyi gözlem'; if (k >= 35) return 'Kısmi gözlem'; return 'Yüzeysel izlenim';
}

export function Modal({ children, onClose, title, subtitle, size = 'md', locked = false, className = '' }: {
  children: React.ReactNode; onClose?: () => void; title?: React.ReactNode; subtitle?: React.ReactNode;
  size?: 'sm' | 'md' | 'lg' | 'xl' | 'full'; locked?: boolean; className?: string;
}) {
  return (
    <div className={`modal-backdrop ${locked ? 'locked' : ''}`} onMouseDown={(e) => { if (!locked && e.target === e.currentTarget) onClose?.(); }}>
      <div className={`modal modal-${size} ${className}`} role="dialog" aria-modal="true">
        {(title || !locked) && (
          <div className="modal-head">
            <div>{title && <h2 className="modal-title">{title}</h2>}{subtitle && <div className="modal-sub">{subtitle}</div>}</div>
            {!locked && onClose && <button className="icon-btn" onClick={onClose} aria-label="Kapat"><X size={18} /></button>}
          </div>
        )}
        <div className="modal-body">{children}</div>
      </div>
    </div>
  );
}

export function Segmented<T extends string>({ options, value, onChange }: { options: { value: T; label: string }[]; value: T; onChange: (v: T) => void }) {
  return (
    <div className="segmented">
      {options.map((o) => <button key={o.value} className={value === o.value ? 'active' : ''} onClick={() => onChange(o.value)}>{o.label}</button>)}
    </div>
  );
}

export function Sparkline({ points, color = '#38bdf8', height = 48, width = 240, fill = true }: { points: number[]; color?: string; height?: number; width?: number; fill?: boolean }) {
  if (points.length < 2) return <div className="spark-empty" style={{ height }}>Yeterli veri yok</div>;
  const min = Math.min(...points), max = Math.max(...points);
  const range = max - min || 1;
  const coords = points.map((v, i) => [(i / (points.length - 1)) * width, height - 4 - ((v - min) / range) * (height - 10)] as const);
  const line = coords.map(([x, y], i) => `${i === 0 ? 'M' : 'L'}${x.toFixed(1)} ${y.toFixed(1)}`).join(' ');
  const area = `${line} L${width} ${height} L0 ${height} Z`;
  const id = `sp${hashStr(color + points.length + points[0])}`;
  return (
    <svg width="100%" height={height} viewBox={`0 0 ${width} ${height}`} preserveAspectRatio="none">
      <defs><linearGradient id={id} x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor={color} stopOpacity=".35" /><stop offset="100%" stopColor={color} stopOpacity="0" /></linearGradient></defs>
      {fill && <path d={area} fill={`url(#${id})`} />}
      <path d={line} fill="none" stroke={color} strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
      <circle cx={coords[coords.length - 1][0]} cy={coords[coords.length - 1][1]} r="3" fill={color} />
    </svg>
  );
}

export function ProgressRing({ value, size = 56, stroke = 6, color = '#38bdf8', label }: { value: number; size?: number; stroke?: number; color?: string; label?: string }) {
  const r = (size - stroke) / 2; const c = 2 * Math.PI * r; const pct = Math.max(0, Math.min(100, value));
  return (
    <div className="ring" style={{ width: size, height: size }}>
      <svg width={size} height={size}><circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="rgba(255,255,255,.08)" strokeWidth={stroke} /><circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke={color} strokeWidth={stroke} strokeDasharray={c} strokeDashoffset={c * (1 - pct / 100)} strokeLinecap="round" transform={`rotate(-90 ${size / 2} ${size / 2})`} /></svg>
      <span style={{ color }}>{label ?? Math.round(value)}</span>
    </div>
  );
}

export function EmptyState({ icon, title, text }: { icon?: React.ReactNode; title: string; text?: string }) {
  return <div className="empty"><div className="empty-icon">{icon}</div><div className="empty-title">{title}</div>{text && <div className="empty-text">{text}</div>}</div>;
}

export function Tag({ children, tone = 'neutral' }: { children: React.ReactNode; tone?: 'neutral' | 'good' | 'bad' | 'info' | 'purple' | 'gold' }) {
  return <span className={`tag tag-${tone}`}>{children}</span>;
}
