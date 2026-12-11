/** Générateur mulberry32 : reproductible et sérialisable (un seul entier d'état). */
export function step(seed: number): [value: number, next: number] {
  const next = (seed + 0x6d2b79f5) | 0;
  let t = next;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  const value = ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  return [value, next];
}

/** Générateur autonome (pour les bots : ne consomme pas l'état de la partie). */
export function makeRandom(seed: number): () => number {
  let s = seed | 0;
  return () => {
    const [v, n] = step(s);
    s = n;
    return v;
  };
}

export function hashSeed(...parts: (number | string)[]): number {
  let h = 2166136261;
  for (const p of parts) {
    const s = String(p);
    for (let i = 0; i < s.length; i++) {
      h ^= s.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    h ^= 0x2c;
  }
  return h | 0;
}

/** Mélange de Fisher-Yates ; renvoie le nouvel état du générateur. */
export function shuffle<T>(items: T[], seed: number): [T[], number] {
  const arr = items.slice();
  let s = seed;
  for (let i = arr.length - 1; i > 0; i--) {
    const [v, n] = step(s);
    s = n;
    const j = Math.floor(v * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return [arr, s];
}
