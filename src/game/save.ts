/** Sauvegarde locale de la partie en cours (reprise après rechargement). */
import type { GameState } from './types';

export const SAVE_KEY = 'vallee-des-dix:partie';

type StorageLike = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;

const defaultStorage = (): StorageLike | null => {
  try {
    return typeof localStorage === 'undefined' ? null : localStorage;
  } catch {
    return null;
  }
};

export function saveGame(state: GameState, storage = defaultStorage()): void {
  storage?.setItem(SAVE_KEY, JSON.stringify(state));
}

export function loadGame(storage = defaultStorage()): GameState | null {
  const raw = storage?.getItem(SAVE_KEY);
  if (!raw) return null;
  try {
    const data = JSON.parse(raw) as GameState;
    if (data?.version !== 1 || !Array.isArray(data.players) || !data.phase) return null;
    return data;
  } catch {
    return null;
  }
}

export function clearGame(storage = defaultStorage()): void {
  storage?.removeItem(SAVE_KEY);
}
