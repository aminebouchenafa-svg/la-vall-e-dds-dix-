import type { LieuId, SeasonIndex } from '../src/catalog/types';
import { chooseCharacter, createGame, currentDrafter, getPlayer, resolveTurn, startTurns, submitChoice, continueAfterReveal, type NewPlayer } from '../src/game/engine';
import type { ActionType, Choice, GameState, Reinforcement } from '../src/game/types';

export const PLAYERS: NewPlayer[] = [
  { name: 'Vous', isHuman: true, color: '#e0a526', emblem: '☀' },
  { name: 'Adversaire 1', isHuman: false, color: '#3a8fd1', emblem: '◆' },
  { name: 'Adversaire 2', isHuman: false, color: '#c4455a', emblem: '▲' },
];

/** Partie avec pouvoirs : j1, j2, j3 jouent les personnages donnés. Début du tour 1 du Dégel. */
export function game(chars: [string, string, string], seed = 11): GameState {
  let s = createGame(PLAYERS, seed, 'pouvoirs');
  const want: Record<string, string> = { j1: chars[0], j2: chars[1], j3: chars[2] };
  while (s.phase === 'draft') s = chooseCharacter(s, currentDrafter(s)!, want[currentDrafter(s)!]);
  return startTurns(s);
}

export function hand(s: GameState, pid: string, tpls: string[]) {
  getPlayer(s, pid).hand = tpls.map((t, i) => ({ uid: `${t}#t${i}${pid}`, templateId: t }));
}

export const uidOf = (s: GameState, pid: string, tpl: string) => getPlayer(s, pid).hand.find((c) => c.templateId === tpl)!.uid;

/** j1 joue `choice`, les autres échangent leur première carte. */
export function turn(s: GameState, tpl: string, action: ActionType, extra: Partial<Choice> = {}): GameState {
  s = submitChoice(s, 'j1', { cardUid: uidOf(s, 'j1', tpl), action, ...extra });
  for (const id of ['j2', 'j3']) s = submitChoice(s, id, { cardUid: getPlayer(s, id).hand[0].uid, action: 'echanger' });
  return resolveTurn(s);
}

export const powerPrestige = (s: GameState, pid: string) =>
  getPlayer(s, pid).prestigeLog.filter((e) => e.source === 'pouvoir').reduce((a, e) => a + e.amount, 0);

export const LIEUX_BY_SEASON: [LieuId, LieuId][] = [['gue', 'berges'], ['foret', 'ruines'], ['col', 'berges']];

/** Place la partie à une saison donnée, sans renforts, avec 10 éclats pour j1. */
export function atSeason(s: GameState, season: SeasonIndex) {
  s.season = season;
  s.lieux = LIEUX_BY_SEASON[season].map((id) => ({ id, reinforcements: [] }));
  getPlayer(s, 'j1').eclats = 10;
}

export const R = (uid: string, owner: string, lieu: LieuId, protection: number, tpl = 'degel-pont-des-trois-arches'): Reinforcement =>
  ({ uid, templateId: tpl, ownerId: owner, lieu, base: protection, bonus: 0, protection, turn: 1 });

/** Amène la partie à la fin du 4e tour d'une saison, avec les renforts posés par `setup`. */
export function endSeasonWith(chars: [string, string, string], season: SeasonIndex, setup: (s: GameState) => void): GameState {
  const s = game(chars);
  atSeason(s, season);
  s.turn = 4;
  s.phase = 'reveal';
  for (const p of s.players) p.hand = [p.hand[0]];
  setup(s);
  return continueAfterReveal(s);
}
