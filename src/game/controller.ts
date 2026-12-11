/** Orchestration : relie le moteur et les décisions des bots. */
import type { BotView } from './bots';
import { decideCharacter, decideSeasonEnd, decideTurn, decideVesper } from './bots';
import {
  actorCtx,
  allChoicesLocked,
  availableCharacters,
  chooseCharacter,
  continueAfterReveal,
  continueAfterSeasonEnd,
  currentDrafter,
  decidePreThreat,
  getPlayer,
  preThreatOptions,
  resolveTurn,
  seasonEndOptions,
  startTurns,
  submitChoice,
  threshold,
  useSeasonEndPower,
} from './engine';
import { hashSeed, makeRandom } from './rng';
import type { GameState } from './types';

/** Vue filtrée donnée à un bot : sa main et les informations publiques uniquement. */
export function botView(state: GameState, playerId: string): BotView {
  return structuredClone({
    ...actorCtx(state, playerId),
    playerCount: state.players.length,
    threshold: threshold(state.players.length),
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

/** Un bot choisit son personnage. */
export function botDraftStep(state: GameState): GameState {
  const id = currentDrafter(state);
  if (!id) return state;
  return chooseCharacter(state, id, decideCharacter(availableCharacters(state), botRandom(state, id)));
}

/** Fait choisir leur personnage aux bots jusqu'au tour de l'humain (ou la fin du choix). */
export function runDraftBots(state: GameState): GameState {
  let s = state;
  for (let id = currentDrafter(s); id && !getPlayer(s, id).isHuman; id = currentDrafter(s)) s = botDraftStep(s);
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

/** Décision d'un joueur (bot) avant la résolution des menaces. */
export function botPreThreat(state: GameState, playerId: string): GameState {
  const view = {
    playerId,
    season: state.season,
    threshold: threshold(state.players.length),
    lieux: state.lieux.map((l) => ({ id: l.id, reinforcements: l.reinforcements.map((r) => ({ uid: r.uid, ownerId: r.ownerId, protection: r.protection })) })),
  };
  return decidePreThreat(state, playerId, decideVesper(view, preThreatOptions(state, playerId)));
}

/** Les bots décident tant que ce n'est pas au tour d'un humain. */
export function runPreThreatBots(state: GameState): GameState {
  let s = state;
  while (s.phase === 'preThreat' && !getPlayer(s, s.pendingPreThreat[0]).isHuman) s = botPreThreat(s, s.pendingPreThreat[0]);
  return s;
}

/** Les bots utilisent (ou gardent) leurs pouvoirs de fin de saison. */
export function runSeasonEndBots(state: GameState, includeHumans = false): GameState {
  if (state.phase !== 'seasonEnd') return state;
  let s = state;
  for (const id of s.draftOrder) {
    if (getPlayer(s, id).isHuman && !includeHumans) continue;
    const pick = decideSeasonEnd(s.season, seasonEndOptions(s, id));
    if (pick) s = useSeasonEndPower(s, id, pick);
  }
  return s;
}

/** Laisse les bots jouer tout ce qui les concerne dans l'état courant. */
export function settleBots(state: GameState): GameState {
  return runSeasonEndBots(runPreThreatBots(lockBotChoices(state)));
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
  return settleBots(s);
}

/** Joue une partie entière où tous les joueurs (humain compris) sont pilotés par l'IA. Utile aux tests. */
export function autoPlay(state: GameState, onStep?: (s: GameState) => void): GameState {
  let s = state;
  let guard = 0;
  while (s.phase !== 'finished') {
    if (++guard > 1000) throw new Error('Partie bloquée.');
    if (s.phase === 'draft') s = botDraftStep(s);
    else if (s.phase === 'choosing') {
      for (const p of s.players) {
        if (!s.choices[p.id]) s = submitChoice(s, p.id, decideTurn(botView(s, p.id), botRandom(s, p.id)));
      }
      s = resolveTurn(s);
    } else if (s.phase === 'preThreat') s = botPreThreat(s, s.pendingPreThreat[0]);
    else if (s.phase === 'seasonEnd') {
      s = runSeasonEndBots(s, true);
      s = continueAfterSeasonEnd(s);
    } else s = advance(s);
    onStep?.(s);
  }
  return s;
}
