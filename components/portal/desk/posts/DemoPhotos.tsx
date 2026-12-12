'use client';

// Four demo "camera roll" photos per trade, drawn as soft flat illustrations so the demo never leans on stock shots.
// A post's photo is either one of these ("demo:dog") or a real image URL from the owner's phone.
import { useState, type ReactNode } from 'react';
import type { Trade } from '@/lib/portal/types';
import s from './posts.module.css';

export type DemoPhotoKey = keyof typeof SCENES;

export const DEMO_PHOTOS: Record<Trade, { key: DemoPhotoKey; label: string; es: string }[]> = {
  groomer: [
    { key: 'demo:dog', label: 'Olive after her groom', es: 'Olive después de su arreglo' },
    { key: 'demo:van', label: 'The van', es: 'La van' },
    { key: 'demo:split', label: 'Before and after', es: 'Antes y después' },
    { key: 'demo:spa', label: 'Bath time', es: 'Hora del baño' },
  ],
  cleaner: [
    { key: 'demo:kitchen', label: 'Kitchen after a deep clean', es: 'Cocina después de una limpieza a fondo' },
    { key: 'demo:cleaner-van', label: 'The van', es: 'La van' },
    { key: 'demo:counter-split', label: 'Before and after', es: 'Antes y después' },
    { key: 'demo:caddy', label: 'Supplies packed', es: 'Productos empacados' },
  ],
  landscaper: [
    { key: 'demo:lawn', label: 'Fresh mow', es: 'Pasto recién cortado' },
    { key: 'demo:landscaper-van', label: 'The truck', es: 'La camioneta' },
    { key: 'demo:hedge-split', label: 'Before and after', es: 'Antes y después' },
    { key: 'demo:flowers', label: 'New flower bed', es: 'Jardinera nueva' },
  ],
  handyman: [
    { key: 'demo:shelves', label: 'TV and shelves up', es: 'Tele y repisas puestas' },
    { key: 'demo:handyman-van', label: 'The van', es: 'La van' },
    { key: 'demo:wall-split', label: 'Before and after', es: 'Antes y después' },
    { key: 'demo:toolbox', label: 'Ready to roll', es: 'Listo para salir' },
  ],
};

export const isDemoPhoto = (photo?: string): photo is DemoPhotoKey => !!photo && photo in SCENES;

/** A fluffy pup built from overlapping circles. `scruffy` swaps the puffs for tufts for the "before" side. */
function Pup({ x, y, fur, shade, scruffy = false, bandana }: { x: number; y: number; fur: string; shade: string; scruffy?: boolean; bandana?: string }) {
  const puffs: [number, number, number][] = [
    [-14, 10, 11], [0, 14, 12], [14, 10, 11], [-8, 22, 10], [8, 22, 10],
  ];
  const head: [number, number, number][] = [[-7, -10, 9], [7, -10, 9], [0, -16, 9], [0, -6, 10]];
  return (
    <g transform={`translate(${x} ${y})`}>
      <ellipse cx="0" cy="34" rx="26" ry="4" fill="rgba(0,0,0,0.12)" />
      {puffs.map(([cx, cy, r], i) => (
        scruffy
          ? <path key={i} d={`M${cx - r} ${cy} l${r * 0.4} ${-r * 0.9} l${r * 0.3} ${r * 0.5} l${r * 0.4} ${-r * 0.8} l${r * 0.3} ${r * 0.6} l${r * 0.5} ${-r * 0.5} l${r * 0.1} ${r * 1.2} a${r} ${r * 0.8} 0 0 1 ${-r * 2} 0z`} fill={fur} />
          : <circle key={i} cx={cx} cy={cy} r={r} fill={fur} />
      ))}
      <ellipse cx="-20" cy="-8" rx="6" ry="11" fill={shade} transform="rotate(18 -20 -8)" />
      <ellipse cx="20" cy="-8" rx="6" ry="11" fill={shade} transform="rotate(-18 20 -8)" />
      {head.map(([cx, cy, r], i) => <circle key={i} cx={cx} cy={cy} r={scruffy ? r - 1 : r} fill={fur} />)}
      {scruffy && <path d="M-12 -22 l3 -5 l2 4 l3 -6 l2 5 l3 -5 l2 6" stroke={shade} strokeWidth="2" fill="none" strokeLinecap="round" />}
      <circle cx="-5" cy="-9" r="1.8" fill="#2a1d14" />
      <circle cx="5" cy="-9" r="1.8" fill="#2a1d14" />
      <ellipse cx="0" cy="-3" rx="2.6" ry="2" fill="#2a1d14" />
      {!scruffy && <path d="M-1.6 0.5 q1.6 4.5 3.2 0z" fill="#f27b84" />}
      {bandana && <path d="M-11 3 q11 6 22 0 l-11 11z" fill={bandana} />}
    </g>
  );
}

function Sparkle({ x, y, size = 3, color = '#fff' }: { x: number; y: number; size?: number; color?: string }) {
  return <path d={`M${x} ${y - size} Q${x} ${y} ${x + size} ${y} Q${x} ${y} ${x} ${y + size} Q${x} ${y} ${x - size} ${y} Q${x} ${y} ${x} ${y - size}z`} fill={color} />;
}

function Van({ stripe }: { stripe: string }) {
  return (
    <>
      <rect width="100" height="100" fill="#cfe3f0" />
      <circle cx="78" cy="22" r="9" fill="#ffe2a8" />
      <path d="M0 62 Q20 44 40 56 T80 50 T100 54 V100 H0z" fill="#a9cbb6" />
      <path d="M0 70 Q30 58 60 66 T100 64 V100 H0z" fill="#8db89f" />
      <rect y="78" width="100" height="22" fill="#6f7a86" />
      <rect y="87" width="100" height="1.5" fill="#d9dde2" opacity="0.6" />
      <g transform="translate(18 52)">
        <path d="M2 30 V10 Q2 4 8 4 H44 Q50 4 54 10 L62 20 Q64 22 64 26 V30z" fill="#fffaf3" />
        <path d="M46 8 L54 20 H46z" fill="#9cc4e0" />
        <rect x="10" y="9" width="12" height="9" rx="2" fill="#9cc4e0" />
        <rect x="26" y="9" width="14" height="9" rx="2" fill="#9cc4e0" />
        <rect x="2" y="21" width="62" height="3" fill={stripe} />
        <circle cx="16" cy="31" r="6" fill="#2f3439" /><circle cx="16" cy="31" r="2.4" fill="#c9ced3" />
        <circle cx="50" cy="31" r="6" fill="#2f3439" /><circle cx="50" cy="31" r="2.4" fill="#c9ced3" />
      </g>
      <Sparkle x={30} y={36} size={3} />
    </>
  );
}

/** The divider and BEFORE / AFTER pills over a split photo. */
function BeforeAfter() {
  return (
    <>
      <rect x="49.4" width="1.2" height="100" fill="#fff" />
      <rect x="6" y="8" width="24" height="8" rx="4" fill="rgba(0,0,0,0.35)" />
      <text x="18" y="13.6" textAnchor="middle" fontSize="4.6" fontWeight="700" fill="#fff" fontFamily="system-ui, sans-serif">BEFORE</text>
      <rect x="70" y="8" width="24" height="8" rx="4" fill="rgba(0,0,0,0.35)" />
      <text x="82" y="13.6" textAnchor="middle" fontSize="4.6" fontWeight="700" fill="#fff" fontFamily="system-ui, sans-serif">AFTER</text>
    </>
  );
}

const SCENES = {
  'demo:dog': (
    <>
      <rect width="100" height="100" fill="#f6d9c2" />
      <circle cx="50" cy="44" r="34" fill="#f9e6d6" />
      <rect y="78" width="100" height="22" fill="#e9bfa0" />
      <Pup x={50} y={52} fur="#fff8ef" shade="#e8cdb2" bandana="#ff9a3c" />
      <Sparkle x={22} y={26} size={4} />
      <Sparkle x={78} y={22} size={3} />
      <Sparkle x={82} y={56} size={2.5} />
    </>
  ),
  'demo:van': <Van stripe="#ff9a3c" />,
  'demo:split': (
    <>
      <rect width="50" height="100" fill="#d9d2c8" />
      <rect x="50" width="50" height="100" fill="#f6d9c2" />
      <rect y="80" width="50" height="20" fill="#c2b8aa" />
      <rect x="50" y="80" width="50" height="20" fill="#e9bfa0" />
      <svg x="0" y="0" width="50" height="100" viewBox="0 0 50 100" overflow="hidden">
        <Pup x={50} y={54} fur="#a89b8a" shade="#867a6b" scruffy />
      </svg>
      <svg x="50" y="0" width="50" height="100" viewBox="50 0 50 100" overflow="hidden">
        <Pup x={50} y={54} fur="#fff8ef" shade="#e8cdb2" bandana="#4ad991" />
      </svg>
      <BeforeAfter />
      <Sparkle x={86} y={30} size={3} />
    </>
  ),
  'demo:spa': (
    <>
      <rect width="100" height="100" fill="#d7ecea" />
      {[12.5, 25, 37.5, 50].map((y) => <rect key={`h${y}`} y={y} width="100" height="0.6" fill="#bfdcd9" />)}
      {[12.5, 25, 37.5, 50, 62.5, 75, 87.5].map((x) => <rect key={`v${x}`} x={x} width="0.6" height="62" fill="#bfdcd9" />)}
      <Pup x={50} y={50} fur="#f3c99a" shade="#d9a271" />
      <path d="M34 34 q16 -14 32 0 q-4 -8 -16 -9 q-12 1 -16 9z" fill="#fff" />
      <path d="M14 60 H86 Q86 86 64 88 H36 Q14 86 14 60z" fill="#ffffff" />
      <rect x="10" y="57" width="80" height="5" rx="2.5" fill="#e7f1f0" />
      {[[22, 58, 6], [32, 55, 7], [44, 57, 6], [58, 55, 7], [70, 57, 6], [80, 58, 5], [26, 50, 4], [74, 49, 4], [52, 50, 3.5]].map(([cx, cy, r], i) => (
        <circle key={i} cx={cx} cy={cy} r={r} fill="#fff" stroke="#cfe6e4" strokeWidth="0.6" />
      ))}
      <rect x="28" y="88" width="4" height="6" rx="1" fill="#c9d6d5" />
      <rect x="68" y="88" width="4" height="6" rx="1" fill="#c9d6d5" />
      <Sparkle x={84} y={24} size={3.5} />
      <Sparkle x={16} y={30} size={2.5} />
    </>
  ),
  'demo:kitchen': (
    <>
      <rect width="100" height="100" fill="#e6f0f2" />
      {[14, 28, 42].map((y) => <rect key={`h${y}`} y={y} width="100" height="0.6" fill="#cfe0e4" />)}
      {[20, 40, 60, 80].map((x) => <rect key={`v${x}`} x={x} width="0.6" height="56" fill="#cfe0e4" />)}
      <rect x="8" y="10" width="34" height="26" rx="2" fill="#bfe0f0" />
      <rect x="24.5" y="10" width="1" height="26" fill="#fff" />
      <rect y="56" width="100" height="5" fill="#fbfbf8" />
      <rect y="61" width="100" height="39" fill="#8fb1c2" />
      <rect x="33" y="61" width="0.8" height="39" fill="#7a9cad" />
      <rect x="66" y="61" width="0.8" height="39" fill="#7a9cad" />
      {[29, 37, 62, 70].map((x) => <circle key={x} cx={x} cy="70" r="1.2" fill="#e8eef1" />)}
      <path d="M71 40 V36 H78 L82 38 V40z" fill="#f4f6f7" />
      <rect x="70" y="40" width="9" height="16" rx="2" fill="#4ad991" />
      <path d="M44 56 q8 8 16 0z" fill="#fff" />
      <circle cx="48" cy="53" r="3.2" fill="#ffd65c" />
      <circle cx="53.5" cy="52" r="3.2" fill="#ffd65c" />
      <circle cx="57" cy="54" r="2.8" fill="#ffc93c" />
      <Sparkle x={20} y={48} size={4} />
      <Sparkle x={88} y={22} size={3} />
      <Sparkle x={62} y={46} size={2.5} />
    </>
  ),
  'demo:cleaner-van': <Van stripe="#4ad991" />,
  'demo:counter-split': (
    <>
      <rect width="50" height="100" fill="#cfc8bc" />
      <rect x="50" width="50" height="100" fill="#e6f0f2" />
      <rect y="56" width="50" height="5" fill="#d8d2c6" />
      <rect x="50" y="56" width="50" height="5" fill="#fbfbf8" />
      <rect y="61" width="50" height="39" fill="#9a9488" />
      <rect x="50" y="61" width="50" height="39" fill="#8fb1c2" />
      <ellipse cx="16" cy="58" rx="7" ry="1.6" fill="#8a7a62" opacity="0.6" />
      <ellipse cx="34" cy="57.6" rx="4" ry="1.2" fill="#8a7a62" opacity="0.5" />
      {[[10, 54], [14, 55], [26, 54.5], [40, 55]].map(([cx, cy]) => <circle key={cx} cx={cx} cy={cy} r="0.9" fill="#7a6a52" />)}
      <path d="M20 46 q3 -6 6 0" stroke="#a49a88" strokeWidth="1.4" fill="none" />
      <rect x="18" y="46" width="10" height="9" rx="1.5" fill="#b8b0a2" />
      <rect x="68" y="46" width="10" height="9" rx="1.5" fill="#fff" />
      <path d="M70 46 q3 -6 6 0" stroke="#cfe0e4" strokeWidth="1.4" fill="none" />
      <rect x="54" y="57" width="18" height="0.8" fill="#fff" opacity="0.9" />
      <BeforeAfter />
      <Sparkle x={86} y={36} size={3} />
      <Sparkle x={60} y={48} size={2.5} />
    </>
  ),
  'demo:caddy': (
    <>
      <rect width="100" height="100" fill="#efe4ec" />
      <rect y="74" width="100" height="26" fill="#dccbd7" />
      <ellipse cx="50" cy="81" rx="30" ry="3" fill="rgba(0,0,0,0.1)" />
      <path d="M30 56 V46 Q50 38 70 46 V56" stroke="#e07f22" strokeWidth="3" fill="none" />
      <path d="M31 36 V30 H40 L45 33 V36z" fill="#f4f6f7" />
      <rect x="30" y="36" width="12" height="26" rx="3" fill="#5aa2ff" />
      <rect x="48" y="34" width="7" height="6" rx="1" fill="#f4f6f7" />
      <rect x="46" y="40" width="11" height="22" rx="3" fill="#4ad991" />
      <rect x="60" y="48" width="14" height="10" rx="2" fill="#ffd65c" />
      <rect x="60" y="48" width="14" height="4" rx="2" fill="#4ad991" />
      <path d="M22 56 H78 L74 80 H26z" fill="#ff9a3c" />
      <Sparkle x={18} y={30} size={3.5} />
      <Sparkle x={84} y={24} size={3} />
    </>
  ),
  'demo:lawn': (
    <>
      <rect width="100" height="100" fill="#d3e9f6" />
      <circle cx="82" cy="16" r="8" fill="#ffe2a8" />
      <rect x="26" y="34" width="48" height="32" fill="#fff6ea" />
      <path d="M20 36 L50 16 L80 36z" fill="#d97a5a" />
      <rect x="44" y="48" width="12" height="18" fill="#8a5a3c" />
      <rect x="30" y="42" width="10" height="9" fill="#9cc4e0" />
      <rect x="60" y="42" width="10" height="9" fill="#9cc4e0" />
      {[0, 1, 2, 3, 4, 5].map((i) => <rect key={i} y={66 + i * 6} width="100" height="6" fill={i % 2 ? '#7dbf69' : '#93d27e'} />)}
      <circle cx="20" cy="64" r="6" fill="#5fa856" />
      <circle cx="80" cy="64" r="6" fill="#5fa856" />
      <Sparkle x={12} y={28} size={3} />
      <Sparkle x={88} y={78} size={2.5} color="#eaffd8" />
    </>
  ),
  'demo:landscaper-van': <Van stripe="#5fa856" />,
  'demo:hedge-split': (
    <>
      <rect width="50" height="100" fill="#cfd9cf" />
      <rect x="50" width="50" height="100" fill="#d3e9f6" />
      <rect y="70" width="50" height="30" fill="#86a86b" />
      <rect x="50" y="70" width="50" height="30" fill="#93d27e" />
      <rect x="50" y="80" width="50" height="6" fill="#7dbf69" />
      {[[10, 52, 10], [22, 44, 12], [36, 50, 11], [46, 56, 9], [16, 62, 9], [32, 62, 10]].map(([cx, cy, r]) => (
        <circle key={`${cx}-${cy}`} cx={cx} cy={cy} r={r} fill="#5e8a4a" />
      ))}
      {[4, 12, 20, 28, 36, 44].map((x) => <path key={x} d={`M${x} 74 l2 -10 l2 10z`} fill="#6f9455" />)}
      <rect x="56" y="48" width="38" height="22" rx="8" fill="#5fa856" />
      <rect x="60" y="51" width="30" height="3" rx="1.5" fill="#79c06c" />
      <BeforeAfter />
      <Sparkle x={88} y={36} size={3} />
    </>
  ),
  'demo:flowers': (
    <>
      <rect width="100" height="100" fill="#e2f0f7" />
      <rect y="42" width="100" height="3" fill="#f1e8da" />
      <rect y="58" width="100" height="3" fill="#f1e8da" />
      {[8, 22, 36, 50, 64, 78, 92].map((x) => <rect key={x} x={x - 3} y="34" width="6" height="34" rx="1" fill="#fffaf3" />)}
      <rect y="66" width="100" height="34" fill="#93d27e" />
      <ellipse cx="50" cy="80" rx="44" ry="12" fill="#7a4e33" />
      {([[20, '#ff78a0'], [34, '#ffd65c'], [50, '#ff9a3c'], [66, '#ff78a0'], [80, '#ffd65c']] as const).map(([x, color]) => (
        <g key={x}>
          <rect x={x - 0.6} y="66" width="1.2" height="12" fill="#4f8f45" />
          <ellipse cx={x + 3} cy="73" rx="3" ry="1.3" fill="#5fa856" />
          {[[0, -4], [4, 0], [0, 4], [-4, 0]].map(([dx, dy]) => <circle key={`${dx}${dy}`} cx={x + dx} cy={64 + dy} r="3" fill={color} />)}
          <circle cx={x} cy="64" r="2" fill="#fff6ea" />
        </g>
      ))}
      <Sparkle x={14} y={20} size={3} />
      <Sparkle x={86} y={24} size={3.5} />
    </>
  ),
  'demo:shelves': (
    <>
      <rect width="100" height="100" fill="#efe6da" />
      <rect y="82" width="100" height="18" fill="#c9a983" />
      <rect x="14" y="26" width="44" height="27" rx="2" fill="#2f3439" />
      <rect x="16" y="28" width="40" height="23" rx="1" fill="#5aa2ff" opacity="0.6" />
      <path d="M18 30 H30 L22 49 H18z" fill="#fff" opacity="0.15" />
      <rect x="12" y="66" width="48" height="16" rx="2" fill="#a8825c" />
      <rect x="35.4" y="66" width="1.2" height="16" fill="#8f6c49" />
      <rect x="66" y="34" width="26" height="2.5" fill="#a8825c" />
      <rect x="69" y="24" width="4" height="10" fill="#ff9a3c" />
      <rect x="74" y="22" width="4" height="12" fill="#5aa2ff" />
      <rect x="79" y="26" width="3.5" height="8" fill="#4ad991" />
      <rect x="66" y="56" width="26" height="2.5" fill="#a8825c" />
      <path d="M74 56 h10 l-1.5 -8 h-7z" fill="#fffaf3" />
      <ellipse cx="76" cy="44" rx="2.6" ry="5" fill="#5fa856" transform="rotate(-20 76 44)" />
      <ellipse cx="82" cy="44" rx="2.6" ry="5" fill="#5fa856" transform="rotate(20 82 44)" />
      <Sparkle x={62} y={20} size={3} />
      <Sparkle x={90} y={70} size={2.5} />
    </>
  ),
  'demo:handyman-van': <Van stripe="#5aa2ff" />,
  'demo:wall-split': (
    <>
      <rect width="50" height="100" fill="#d8d0c4" />
      <rect x="50" width="50" height="100" fill="#f3ece2" />
      <rect y="84" width="100" height="16" fill="#fffaf3" />
      <rect y="84" width="50" height="16" fill="#e6ddd0" />
      <path d="M18 40 L26 36 L32 42 L30 52 L22 56 L15 49z" fill="#5e544a" />
      <path d="M32 42 l7 -5 M30 52 l6 6 M15 49 l-6 3 M18 40 l-4 -7" stroke="#a49a88" strokeWidth="0.8" fill="none" />
      <rect x="62" y="30" width="26" height="22" rx="1" fill="#a8825c" />
      <rect x="65" y="33" width="20" height="16" fill="#cfe3f0" />
      <path d="M65 49 L72 40 L77 45 L80 42 L85 49z" fill="#8db89f" />
      <BeforeAfter />
      <Sparkle x={58} y={64} size={3} />
      <Sparkle x={92} y={26} size={2.5} />
    </>
  ),
  'demo:toolbox': (
    <>
      <rect width="100" height="100" fill="#dde7f0" />
      <rect y="70" width="100" height="30" fill="#b58b62" />
      <rect y="68" width="100" height="4" fill="#c99e74" />
      <path d="M38 42 V36 H62 V42" stroke="#2f3439" strokeWidth="3" fill="none" />
      <rect x="24" y="42" width="52" height="28" rx="3" fill="#ff5a4e" />
      <rect x="24" y="50" width="52" height="2" fill="#d9443a" />
      <rect x="46" y="48" width="8" height="5" rx="1" fill="#e8eef1" />
      <g transform="rotate(20 84 52)">
        <rect x="82.5" y="40" width="3" height="28" rx="1" fill="#a8825c" />
        <rect x="78" y="36" width="12" height="6" rx="1" fill="#6f7a86" />
      </g>
      <g transform="rotate(-25 14 56)">
        <rect x="12.5" y="44" width="3" height="24" rx="1.5" fill="#9aa4ae" />
        <circle cx="14" cy="43" r="4.5" fill="#9aa4ae" />
        <circle cx="14" cy="41" r="2" fill="#dde7f0" />
      </g>
      <Sparkle x={20} y={24} size={3.5} />
      <Sparkle x={78} y={22} size={3} />
    </>
  ),
} satisfies Record<string, ReactNode>;

/** A post's picture: a drawn demo scene, or the owner's own photo with a calm fallback if the file is gone. */
export function PostPhoto({ photo, className = '', alt = '' }: { photo?: string; className?: string; alt?: string }) {
  const [broken, setBroken] = useState(false);
  if (isDemoPhoto(photo)) {
    return (
      <svg className={`${s.photo} ${className}`} viewBox="0 0 100 100" preserveAspectRatio="xMidYMid slice" role={alt ? 'img' : undefined} aria-label={alt || undefined} aria-hidden={alt ? undefined : true}>
        {SCENES[photo]}
      </svg>
    );
  }
  if (!photo || broken) return <span className={`${s.photo} ${s.photoMissing} ${className}`} aria-hidden="true" />;
  // eslint-disable-next-line @next/next/no-img-element -- a local data/object URL from the owner's phone; next/image adds nothing here
  return <img className={`${s.photo} ${className}`} src={photo} alt={alt} onError={() => setBroken(true)} />;
}
