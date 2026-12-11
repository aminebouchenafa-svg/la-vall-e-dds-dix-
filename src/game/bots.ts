/**
 * Décisions des adversaires contrôlés par l'application.
 * Un bot ne reçoit qu'une `BotView` : sa propre main et les informations publiques.
 * Il ne voit ni la main ni le choix secret des autres joueurs.
 */
import { getSeasonCard } from '../catalog/seasonCards';
import type { CharacterCard, LieuId } from '../catalog/types';
import { previewAction, type ActionOutcome, type ActorCtx, type PostSeasonOption } from './powers';
import { buildCost } from './rules';
import type { Building, Choice } from './types';

const TURNS_PER_SEASON = 4;

export interface BotView extends ActorCtx {
  playerCount: number;
  threshold: number;
  /** Renforts déjà posés (publics), avant les révélations du tour. */
  lieux: { id: LieuId; reinforcements: { uid?: string; ownerId: string; protection: number }[] }[];
  opponents: { id: string; eclats: number; city: Building[]; handSize: number }[];
  /** Renforts annoncés par les autres ce tour (visibles seulement avec Dernière course). */
  announced?: { lieu: LieuId; ownerId: string; protection: number }[];
}

/** Valeur estimée d'un éclat en prestige, selon le moment de la partie. */
function eclatValue(view: BotView): number {
  if (view.season < 2) return 0.75;
  // Au Grand Gel, les éclats ne servent plus qu'à bâtir d'ici la fin (et au départage).
  return 0.15 + 0.15 * (TURNS_PER_SEASON - view.turn);
}

/** Ce que l'on renonce à garder en utilisant maintenant un pouvoir unique. */
const holdValue = (view: BotView) => [1.0, 0.6, 0.15][view.season];

function protectValue(view: BotView, lieuId: LieuId, p: number): number {
  const lieu = view.lieux.find((l) => l.id === lieuId)!;
  const known = [...lieu.reinforcements, ...(view.announced ?? []).filter((a) => a.lieu === lieuId)];
  const total = known.reduce((s, r) => s + r.protection, 0);
  const mine = known.filter((r) => r.ownerId === view.playerId).reduce((s, r) => s + r.protection, 0);
  const others = new Map<string, number>();
  for (const r of known) if (r.ownerId !== view.playerId) others.set(r.ownerId, (others.get(r.ownerId) ?? 0) + r.protection);
  const bestOther = Math.max(0, ...others.values());
  const turnsAfter = TURNS_PER_SEASON - view.turn;
  // Contributions attendues des autres joueurs aux tours suivants (et ce tour-ci si leurs choix sont inconnus).
  const expectedOthers = (view.playerCount - 1) * (turnsAfter + (view.announced ? 0 : 1)) * 0.3;
  const gap = total + p + expectedOthers - view.threshold;
  const pSave = total + p >= view.threshold ? 0.97 : 1 / (1 + Math.exp(-1.6 * (gap + 0.2)));
  const myAfter = mine + p;
  const majority = myAfter > bestOther ? 2 : myAfter === bestOther ? 1.6 : myAfter + 1 >= bestOther ? 0.7 : 0.2;
  // Inutile d'en rajouter massivement sur un lieu déjà sauvé où l'on est déjà majoritaire.
  const redundancy = total >= view.threshold && mine > bestOther ? 0.6 : 0;
  return pSave * (2 + majority) - redundancy;
}

/**
 * Bonus de planification pour les pouvoirs de fin de saison (Miro, Skarn, Tessa), encore inutilisés :
 * le bot prépare les conditions de son pouvoir.
 */
function planningBonus(view: BotView, o: ActionOutcome): number {
  if (view.mode !== 'pouvoirs' || view.powers.personnageUsed) return 0;
  const mine = (id: LieuId) => view.lieux.find((l) => l.id === id)?.reinforcements.some((r) => r.ownerId === view.playerId) ?? false;
  switch (view.characterId) {
    case 'miro': {
      if (o.action !== 'proteger') return 0;
      const other = view.lieux.find((l) => l.id !== o.lieu)!.id;
      return !mine(o.lieu!) && mine(other) ? 1.6 : !mine(o.lieu!) && view.turn <= 2 ? 0.5 : 0;
    }
    case 'skarn':
      return o.action === 'proteger' && o.lieu === 'col' && !mine('col') ? 1.2 : 0;
    case 'tessa': {
      const forestActive = view.lieux.some((l) => l.id === 'foret');
      if (!forestActive) return 0;
      const builtForest = view.city.some((b) => b.season === view.season && getSeasonCard(b.templateId).symbol === 'foret');
      if (o.action === 'proteger' && o.lieu === 'foret' && !mine('foret')) return builtForest ? 1.6 : 0.6;
      if (o.action === 'batir' && o.template.symbol === 'foret' && !builtForest) return mine('foret') ? 1.6 : 0.6;
      return 0;
    }
    default:
      return 0;
  }
}

function valueOf(view: BotView, o: ActionOutcome, cardUid: string): number {
  const ev = eclatValue(view);
  const tpl = o.template;
  let v = o.prestige - o.effects.length * holdValue(view) + planningBonus(view, o);
  for (const e of o.effects) {
    if (!e.boost) continue;
    // Barka : gain de lieu dû aux 2 protections ajoutées à une carte déjà engagée.
    const lieu = view.lieux.find((l) => l.reinforcements.some((r) => r.uid === e.boost!.uid))!;
    v += protectValue(view, lieu.id, e.boost.amount) - protectValue(view, lieu.id, 0);
  }
  if (o.action === 'batir') {
    const ownsSymbol = view.city.some((b) => getSeasonCard(b.templateId).symbol === tpl.symbol);
    const chainFuture = !ownsSymbol && view.season < 2 ? 0.6 * (2 - view.season) : 0;
    v += tpl.prestige + chainFuture + o.eclatsDelta * ev;
  } else if (o.action === 'proteger') {
    v += protectValue(view, o.lieu!, o.baseProtection! + o.protectionBonus!) + o.eclatsDelta * ev;
  } else {
    const needCash = view.hand.some((c) => {
      const t = getSeasonCard(c.templateId);
      return c.uid !== cardUid && buildCost(view, t, view.season).price > view.eclats;
    });
    v += o.eclatsDelta * ev + (needCash ? 0.5 : 0);
  }
  return v;
}

/** Toutes les options légales (avec ou sans pouvoir/talent) et leur valeur estimée. */
export function evaluateOptions(view: BotView): { choice: Choice; value: number }[] {
  const out: { choice: Choice; value: number }[] = [];
  for (const card of view.hand) {
    const bases: Choice[] = [
      { cardUid: card.uid, action: 'batir' },
      ...view.lieux.map((l) => ({ cardUid: card.uid, action: 'proteger' as const, lieu: l.id })),
      { cardUid: card.uid, action: 'echanger' },
    ];
    for (const base of bases) {
      for (const usePower of [false, true]) {
        for (const useTalent of [false, true]) {
          if ((usePower || useTalent) && view.mode !== 'pouvoirs') continue;
          const choice: Choice = { ...base, ...(usePower ? { usePower } : {}), ...(useTalent ? { useTalent } : {}) };
          const o = previewAction(view, choice);
          if (o.legal) out.push({ choice, value: valueOf(view, o, card.uid) });
        }
      }
    }
  }
  return out;
}

/** Choisit une carte et une action valides. `random` ajoute un peu de variété. */
export function decideTurn(view: BotView, random: () => number): Choice {
  const options = evaluateOptions(view);
  if (!options.length) throw new Error('Aucune action possible.');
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

/** Choisit un personnage parmi ceux encore disponibles. */
export function decideCharacter(available: CharacterCard[], random: () => number): string {
  return available[Math.floor(random() * available.length)].id;
}

/** Points que le joueur marquerait sur les lieux avec cette répartition des renforts. */
function myLieuPoints(playerId: string, threshold: number, lieux: { reinforcements: { ownerId: string; protection: number }[] }[]): number {
  let pts = 0;
  for (const l of lieux) {
    const total = l.reinforcements.reduce((s, r) => s + r.protection, 0);
    if (total < threshold) continue;
    const by = new Map<string, number>();
    for (const r of l.reinforcements) by.set(r.ownerId, (by.get(r.ownerId) ?? 0) + r.protection);
    const mine = l.reinforcements.filter((r) => r.ownerId === playerId).length;
    pts += mine * 2;
    if (mine && by.get(playerId)! >= Math.max(...by.values())) pts += 2;
  }
  return pts;
}

/** Renfort de nuit : déplace une carte si cela rapporte assez de prestige. Renvoie l'uid ou null. */
export function decideVesper(
  view: { playerId: string; season: number; threshold: number; lieux: { id: LieuId; reinforcements: { uid: string; ownerId: string; protection: number }[] }[] },
  moves: { uid: string; from: LieuId; to: LieuId; after: number }[],
): string | null {
  const now = myLieuPoints(view.playerId, view.threshold, view.lieux);
  let best: { uid: string; gain: number } | null = null;
  for (const m of moves) {
    const lieux = view.lieux.map((l) => ({
      reinforcements: [
        ...l.reinforcements.filter((r) => r.uid !== m.uid),
        ...(l.id === m.to ? [{ uid: m.uid, ownerId: view.playerId, protection: m.after }] : []),
      ],
    }));
    const gain = myLieuPoints(view.playerId, view.threshold, lieux) - now;
    if (!best || gain > best.gain) best = { uid: m.uid, gain };
  }
  const needed = view.season === 2 ? 1 : 2; // occasions rares : un gain modeste suffit
  return best && best.gain >= needed ? best.uid : null;
}

/** Mora et Murmure n'ont qu'une occasion par partie (Forêt et Ruines ne sont menacées qu'aux Brumes) : ils l'utilisent. */
export function decidePreThreatPower(
  view: Parameters<typeof decideVesper>[0],
  options: { id: string; kind: string; uid?: string; from?: LieuId; to?: LieuId; after?: number }[],
): string | null {
  const simple = options.find((o) => o.id === 'nox+talent') ?? options.find((o) => o.kind === 'mora' || o.kind === 'murmure' || o.kind === 'nox');
  if (simple) return simple.id;
  const moves = options.filter((o) => o.kind === 'vesper').map((o) => ({ uid: o.uid!, from: o.from!, to: o.to!, after: o.after! }));
  const uid = decideVesper(view, moves);
  return uid ? `vesper:${uid}` : null;
}

/** Tilio utilise Dernière course au dernier tour des Brumes ou du Grand Gel. */
export const decideLastRun = (season: number) => season >= 1;

/** Pouvoirs de fin de saison : utilise le meilleur s'il vaut assez, sinon le garde. */
export function decideSeasonEnd(season: number, options: PostSeasonOption[]): string | null {
  const scored = options.map((o) => ({ id: o.id, v: o.prestige + o.eclats * (season < 2 ? 0.75 : 0.2) }));
  scored.sort((a, b) => b.v - a.v);
  const best = scored[0];
  if (!best) return null;
  return season === 2 || best.v >= 1.5 ? best.id : null;
}
