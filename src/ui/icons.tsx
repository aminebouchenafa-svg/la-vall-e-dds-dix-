import type { LieuId } from '../catalog/types';

type P = { size?: number; className?: string };

/** Pictogrammes provisoires des symboles de lieu (remplaçables par ceux des cartes originales). */
export function LieuIcon({ lieu, size = 20, className }: P & { lieu: LieuId }) {
  const common = { width: size, height: size, viewBox: '0 0 24 24', className, 'aria-hidden': true, fill: 'none', stroke: 'currentColor', strokeWidth: 1.8, strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const };
  switch (lieu) {
    case 'gue':
      return (
        <svg {...common}>
          <path d="M2 17c2.5 0 2.5-1.5 5-1.5s2.5 1.5 5 1.5 2.5-1.5 5-1.5 2.5 1.5 5 1.5" />
          <ellipse cx="6" cy="11" rx="2.6" ry="1.6" fill="currentColor" stroke="none" />
          <ellipse cx="12" cy="9" rx="2.6" ry="1.6" fill="currentColor" stroke="none" />
          <ellipse cx="18" cy="11" rx="2.6" ry="1.6" fill="currentColor" stroke="none" />
        </svg>
      );
    case 'berges':
      return (
        <svg {...common}>
          <path d="M3 9c3-3 6 0 9-3" />
          <path d="M2 14c2.5 0 2.5-1.5 5-1.5s2.5 1.5 5 1.5 2.5-1.5 5-1.5 2.5 1.5 5 1.5" />
          <path d="M2 19c2.5 0 2.5-1.5 5-1.5s2.5 1.5 5 1.5 2.5-1.5 5-1.5 2.5 1.5 5 1.5" />
        </svg>
      );
    case 'foret':
      return (
        <svg {...common}>
          <path d="M8 3 3.5 12h3L3 18h10l-3.5-6h3z" fill="currentColor" stroke="none" />
          <path d="M16.5 6 13 13h2.5L13 18h8l-2.5-5H21z" fill="currentColor" stroke="none" opacity=".7" />
          <path d="M8 18v3M17 18v3" />
        </svg>
      );
    case 'ruines':
      return (
        <svg {...common}>
          <path d="M3 21h18" />
          <path d="M5 21V8h3v13M10 21v-9l1.5-1.5L13 12v9M16 21V6h3v15" />
          <path d="M4 8h5M15 6h5" />
        </svg>
      );
    case 'col':
      return (
        <svg {...common}>
          <path d="M2 20 9 7l4 6 2.5-3.5L22 20z" fill="currentColor" stroke="none" opacity=".85" />
          <path d="M7.4 10 9 7l1.7 2.6-1.2-.4z" fill="#fff" stroke="none" />
        </svg>
      );
  }
}

export function EclatIcon({ size = 18, className }: P) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" className={className} aria-hidden>
      <path d="M12 2 19 9 12 22 5 9z" fill="#7fd6f0" stroke="#2b6f8a" strokeWidth="1.4" strokeLinejoin="round" />
      <path d="M5 9h14M12 2 9.5 9 12 22l2.5-13z" fill="none" stroke="#2b6f8a" strokeWidth="1" strokeLinejoin="round" />
    </svg>
  );
}

export function PrestigeIcon({ size = 18, className }: P) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" className={className} aria-hidden>
      <path d="m12 2.5 2.9 6 6.6.9-4.8 4.6 1.2 6.5L12 17.4l-5.9 3.1 1.2-6.5L2.5 9.4l6.6-.9z" fill="#f2c94c" stroke="#8a6414" strokeWidth="1.3" strokeLinejoin="round" />
    </svg>
  );
}

export function ShieldIcon({ size = 18, className }: P) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" className={className} aria-hidden>
      <path d="M12 2.5 20 5.5v6c0 5-3.5 8.5-8 10-4.5-1.5-8-5-8-10v-6z" fill="#cfd8e3" stroke="#46566b" strokeWidth="1.5" strokeLinejoin="round" />
    </svg>
  );
}

export function PassArrow({ dir, size = 20 }: { dir: 'gauche' | 'droite'; size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden style={{ transform: dir === 'droite' ? 'scaleX(-1)' : undefined }}>
      <path d="M20 12H5m6-6-6 6 6 6" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}
