/** Orchestration : relie le moteur et les décisions des bots. */
import type { BotView } from './bots';
import { decideCharacter, decideTurn } from './bots';
import {
  allChoicesLocked,
  chooseCharacter,
  continueAfterReveal,
  continueAfterSeasonEnd,
  currentDrafter,
  getPlayer,
  resolveTurn,
  startTurns,
  submitChoice,
  takenFamilies,
  threshold,
} from './engine';
import { hashSeed, makeRandom } from './rng';
import type { GameState } from './types';

/** Vue filtrée donnée à un bot : sa main et les informations publiques uniquement. */
export function botView(state: GameState, playerId: string): BotView {
  const me = getPlayer(state, playerId);
  return structuredClone({
    playerId,
    season: state.season,
    turn: state.turn,
    playerCount: state.players.length,
    threshold: threshold(state.players.length),
    eclats: me.eclats,
    hand: me.hand,
    city: me.city,
    lieux: state.lieux.map((l) => ({
      id: l.id,
      reinforcements: l.reinforcements.map((r) => ({ ownerId: r.ownerId, protection: r.protection })),
    })),
    opponents: state.players
      .filter((p) => p.id !== playerId)
      .map((p) => ({ id: p.id, eclats: p.eclats, city: p.city, handSize: p.hand.length })),
  });
}

const botRandom = (state: GameState, playerId: string) =>
  makeRandom(hashSeed(state.id, playerId, state.season, state.turn, state.draftIndex));

/** Fait choisir leur personnage aux bots jusqu'au tour de l'humain (ou la fin du choix). */
export function runDraftBots(state: GameState): GameState {
  let s = state;
  for (let id = currentDrafter(s); id && !getPlayer(s, id).isHuman; id = currentDrafter(s)) {
    s = chooseCharacter(s, id, decideCharacter(takenFamilies(s), botRandom(s, id)));
  }
  return s;
}

/** Les bots verrouillent leurs choix secrets pour le tour en cours. */
export function lockBotChoices(state: GameState): GameState {
  if (state.phase !== 'choosing') return state;
  let s = state;
  for (const p of s.players) {
    if (p.isHuman || s.choices[p.id]) continue;
    s = submitChoice(s, p.id, decideTurn(botView(s, p.id), botRandom(s, p.id)));
  }
  return s;
}

/** Résout le tour si tous les choix sont verrouillés. */
export function resolveIfReady(state: GameState): GameState {
  return state.phase === 'choosing' && allChoicesLocked(state) ? resolveTurn(state) : state;
}

/**
 * Fait avancer la partie d'une étape « continuer » (écrans de mise en place, révélation, fin de saison),
 * puis laisse les bots jouer ce qui les concerne.
 */
export function advance(state: GameState): GameState {
  let s = state;
  if (s.phase === 'seasonStart') s = startTurns(s);
  else if (s.phase === 'reveal') s = continueAfterReveal(s);
  else if (s.phase === 'seasonEnd') s = continueAfterSeasonEnd(s);
  return lockBotChoices(s);
}

/** Joue une partie entière où tous les joueurs (humain compris) sont pilotés par l'IA. Utile aux tests. */
export function autoPlay(state: GameState, onStep?: (s: GameState) => void): GameState {
  let s = runDraftBots(state);
  let guard = 0;
  while (s.phase !== 'finished') {
    if (++guard > 500) throw new Error('Partie bloquée.');
    if (s.phase === 'draft') {
      const id = currentDrafter(s)!;
      s = chooseCharacter(s, id, decideCharacter(takenFamilies(s), botRandom(s, id)));
      s = runDraftBots(s);
    } else if (s.phase === 'choosing') {
      for (const p of s.players) {
        if (!s.choices[p.id]) s = submitChoice(s, p.id, decideTurn(botView(s, p.id), botRandom(s, p.id)));
      }
      s = resolveTurn(s);
    } else {
      s = advance(s);
    }
    onStep?.(s);
  }
  return s;
}
