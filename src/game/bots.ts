/**
 * Décisions des adversaires contrôlés par l'application.
 * Un bot ne reçoit qu'une `BotView` : sa propre main et les informations publiques.
 * Il ne voit ni la main ni le choix secret des autres joueurs.
 */
import { CHARACTERS } from '../catalog/characters';
import { getSeasonCard } from '../catalog/seasonCards';
import type { LieuId, SeasonIndex } from '../catalog/types';
import { baseProtection, buildCost, TURNS_PER_SEASON } from './engine';
import type { Building, CardInstance, Choice } from './types';

export interface BotView {
  playerId: string;
  season: SeasonIndex;
  turn: number;
  playerCount: number;
  threshold: number;
  eclats: number;
  hand: CardInstance[];
  city: Building[];
  /** Renforts déjà posés (publics), avant les révélations du tour. */
  lieux: { id: LieuId; reinforcements: { ownerId: string; protection: number }[] }[];
  opponents: { id: string; eclats: number; city: Building[]; handSize: number }[];
}

interface Scored {
  choice: Choice;
  value: number;
}

/** Valeur estimée d'un éclat en prestige, selon le moment de la partie. */
function eclatValue(view: BotView): number {
  const turnsLeft = TURNS_PER_SEASON - view.turn; // tours restants après celui-ci
  if (view.season < 2) return 0.75;
  // Au Grand Gel, les éclats ne servent plus qu'à bâtir d'ici la fin (et au départage).
  return 0.15 + 0.15 * turnsLeft;
}

function evaluate(view: BotView, card: CardInstance): Scored[] {
  const tpl = getSeasonCard(card.templateId);
  const out: Scored[] = [];
  const ev = eclatValue(view);

  // Bâtir
  const cost = buildCost(view, tpl, view.season);
  if (view.eclats >= cost.price) {
    const ownsSymbol = view.city.some((b) => getSeasonCard(b.templateId).symbol === tpl.symbol);
    const chainFuture = !ownsSymbol && view.season < 2 ? 0.6 * (2 - view.season) : 0;
    const value = tpl.prestige + chainFuture - (cost.price - tpl.income) * ev;
    out.push({ choice: { cardUid: card.uid, action: 'batir' }, value });
  }

  // Protéger
  const turnsAfter = TURNS_PER_SEASON - view.turn;
  for (const lieu of view.lieux) {
    const p = baseProtection(tpl, lieu.id);
    const total = lieu.reinforcements.reduce((s, r) => s + r.protection, 0);
    const mine = lieu.reinforcements.filter((r) => r.ownerId === view.playerId).reduce((s, r) => s + r.protection, 0);
    const others = new Map<string, number>();
    for (const r of lieu.reinforcements) if (r.ownerId !== view.playerId) others.set(r.ownerId, (others.get(r.ownerId) ?? 0) + r.protection);
    const bestOther = Math.max(0, ...others.values());
    // Contributions attendues des autres joueurs ce tour-ci et aux tours suivants.
    const expectedOthers = (view.playerCount - 1) * (turnsAfter + 1) * 0.3;
    const expected = total + p + expectedOthers;
    const gap = expected - view.threshold;
    const pSave = total + p >= view.threshold ? 0.97 : 1 / (1 + Math.exp(-1.6 * (gap + 0.2)));
    const myAfter = mine + p;
    const majority = myAfter > bestOther ? 2 : myAfter === bestOther ? 1.6 : myAfter + 1 >= bestOther ? 0.7 : 0.2;
    // Inutile d'en rajouter massivement sur un lieu déjà sauvé où l'on est déjà majoritaire.
    const redundancy = total >= view.threshold && mine > bestOther ? 0.6 : 0;
    const value = pSave * (2 + majority) - redundancy;
    out.push({ choice: { cardUid: card.uid, action: 'proteger', lieu: lieu.id }, value });
  }

  // Échanger
  const needCash = view.hand.some((c) => {
    const t = getSeasonCard(c.templateId);
    return c.uid !== card.uid && buildCost(view, t, view.season).price > view.eclats;
  });
  out.push({ choice: { cardUid: card.uid, action: 'echanger' }, value: 2 * ev + (needCash ? 0.5 : 0) });
  return out;
}

/** Choisit une carte et une action valides. `random` ajoute un peu de variété. */
export function decideTurn(view: BotView, random: () => number): Choice {
  if (view.hand.length === 0) throw new Error('Main vide.');
  const options = view.hand.flatMap((c) => evaluate(view, c));
  let best = options[0];
  let bestScore = -Infinity;
  for (const o of options) {
    const score = o.value + random() * 0.8;
    if (score > bestScore) {
      best = o;
      bestScore = score;
    }
  }
  return best.choice;
}

/** Choisit un personnage d'une famille encore libre. */
export function decideCharacter(takenFamilies: Set<string>, random: () => number): string {
  const free = CHARACTERS.filter((c) => !takenFamilies.has(c.familyId));
  return free[Math.floor(random() * free.length)].id;
}
