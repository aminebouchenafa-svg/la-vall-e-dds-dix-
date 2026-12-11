/**
 * Moteur de La Vallée des Dix.
 * Toutes les fonctions sont pures : elles renvoient un nouvel état sans modifier l'ancien.
 * Deux modes : « découverte » (règles de base) et « pouvoirs » (personnages et talents).
 */
import { CHARACTERS, getCharacter, getFamily, isPlayableWithPowers } from '../catalog/characters';
import { SEASONS, LIEU_SHORT } from '../catalog/lieux';
import { SEASON_CARDS, getSeasonCard } from '../catalog/seasonCards';
import type { LieuId, SeasonIndex } from '../catalog/types';
import {
  describeEffects,
  endGameTalent,
  postSeasonOptions,
  previewAction,
  seasonStartPower,
  seasonStartPrestige,
  seasonStartTalent,
  type ActionOutcome,
  type ActorCtx,
  type PostSeasonOption,
} from './powers';
import { baseProtection, EXCHANGE_GAIN } from './rules';
import { shuffle } from './rng';
import type {
  ActionType,
  CardInstance,
  Choice,
  GameMode,
  GameState,
  LieuResult,
  Player,
  Reinforcement,
  RevealEntry,
  ScoreLine,
} from './types';

export { baseProtection, buildCost, chainDiscount, EXCHANGE_GAIN, type CostBreakdown } from './rules';

export const TURNS_PER_SEASON = 4;
export const HAND_SIZE = 5;
export const SEASON_INCOME = 5;
export const SAVED_CARD_PRESTIGE = 2;
export const MAJORITY_PRESTIGE = 2;

/** Seuil de protection d'un lieu : nombre de joueurs + 1. */
export const threshold = (playerCount: number) => playerCount + 1;

/** Nombre de cartes d'un paquet de saison : 5 modèles × nombre de joueurs. */
export const deckSize = (playerCount: number) => SEASON_CARDS.filter((c) => c.season === 0).length * playerCount;

const clone = <T>(v: T): T => structuredClone(v);

export interface NewPlayer {
  name: string;
  isHuman: boolean;
  color: string;
  emblem: string;
}

export function buildDecks(playerCount: number, rng: number): [GameState['decks'], number] {
  const decks: CardInstance[][] = [];
  let s = rng;
  for (const season of [0, 1, 2] as SeasonIndex[]) {
    const cards: CardInstance[] = [];
    for (const tpl of SEASON_CARDS.filter((c) => c.season === season)) {
      for (let k = 1; k <= playerCount; k++) cards.push({ uid: `${tpl.id}#${k}`, templateId: tpl.id });
    }
    const [shuffled, next] = shuffle(cards, s);
    s = next;
    decks.push(shuffled);
  }
  return [decks as GameState['decks'], s];
}

/** 1. Mise en place : cités vides, 0 éclat, 0 prestige, ordre de choix des personnages tiré au sort. */
export function createGame(players: NewPlayer[], seed: number = Date.now(), mode: GameMode = 'decouverte'): GameState {
  if (players.length < 3 || players.length > 5) throw new Error('La Vallée des Dix se joue de 3 à 5 joueurs.');
  const list: Player[] = players.map((p, seat) => ({
    id: `j${seat + 1}`,
    name: p.name,
    color: p.color,
    emblem: p.emblem,
    isHuman: p.isHuman,
    seat,
    characterId: null,
    eclats: 0,
    hand: [],
    city: [],
    prestigeLog: [],
    savedLieux: [],
    powers: { personnageUsed: false, talentUsed: false },
  }));
  const [draftOrder, rng] = shuffle(list.map((p) => p.id), seed | 0);
  const choices: Record<string, Choice | null> = {};
  for (const p of list) choices[p.id] = null;
  return {
    version: 1,
    id: `partie-${(seed >>> 0).toString(36)}`,
    mode,
    rng,
    phase: 'draft',
    players: list,
    draftOrder,
    draftIndex: 0,
    season: 0,
    turn: 1,
    decks: [[], [], []],
    discard: [],
    lieux: [],
    choices,
    lastReveal: null,
    deferred: [],
    pendingPreThreat: [],
    preThreatDone: [],
    notices: [],
    seasonResults: [],
    log: [],
  };
}

export const getPlayer = (state: GameState, id: string): Player => {
  const p = state.players.find((x) => x.id === id);
  if (!p) throw new Error(`Joueur inconnu : ${id}`);
  return p;
};

export const currentDrafter = (state: GameState): string | null =>
  state.phase === 'draft' ? state.draftOrder[state.draftIndex] ?? null : null;

export function takenFamilies(state: GameState): Set<string> {
  return new Set(state.players.filter((p) => p.characterId).map((p) => getCharacter(p.characterId!).familyId));
}

/** Personnages encore disponibles : famille libre et, en mode avec pouvoirs, pouvoirs complets. */
export function availableCharacters(state: GameState) {
  const taken = takenFamilies(state);
  return CHARACTERS.filter((c) => !taken.has(c.familyId) && (state.mode !== 'pouvoirs' || isPlayableWithPowers(c)));
}

/** 2. Choix d'un personnage, dans l'ordre tiré au sort, parmi les familles encore libres. */
export function chooseCharacter(state: GameState, playerId: string, characterId: string): GameState {
  if (currentDrafter(state) !== playerId) throw new Error('Ce n’est pas à ce joueur de choisir.');
  const character = getCharacter(characterId);
  if (takenFamilies(state).has(character.familyId)) throw new Error('Cette famille est déjà prise.');
  if (!availableCharacters(state).some((c) => c.id === characterId)) throw new Error('Ce personnage n’est pas encore jouable avec ses pouvoirs.');
  const next = clone(state);
  getPlayer(next, playerId).characterId = characterId;
  next.log.push(`${getPlayer(next, playerId).name} choisit ${character.name}.`);
  next.draftIndex++;
  if (next.draftIndex >= next.players.length) return setupSeasons(next);
  return next;
}

/** 3. Paquets indépendants par saison, puis début du Dégel. */
function setupSeasons(state: GameState): GameState {
  const [decks, rng] = buildDecks(state.players.length, state.rng);
  state.decks = decks;
  state.rng = rng;
  return beginSeason(state, 0);
}

/** Ordre de résolution des effets simultanés : ordre de sélection des personnages. */
const resolutionOrder = (state: GameState) => state.draftOrder.map((id) => getPlayer(state, id));

/** 4–5. Activation des lieux, distribution de 5 cartes et versement de 5 éclats. */
function beginSeason(state: GameState, season: SeasonIndex): GameState {
  state.season = season;
  state.turn = 1;
  state.lieux = SEASONS[season].lieux.map((id) => ({ id, reinforcements: [] }));
  state.notices = [];
  for (const p of state.players) p.hand = state.decks[season].splice(0, HAND_SIZE);
  // Pouvoirs « avant le versement » : Orion vérifie sa réserve.
  for (const p of resolutionOrder(state)) {
    const power = seasonStartPower(state.mode, p.characterId, p.powers, p.eclats);
    if (power) {
      p.eclats += power.eclats;
      p.powers.personnageUsed = true;
      state.notices.push(`${p.name} — ${power.label}.`);
      state.log.push(`${p.name} — ${power.label}.`);
    }
  }
  for (const p of state.players) p.eclats += SEASON_INCOME;
  // Torg, au début des Brumes : prestige selon les bâtiments déjà construits.
  for (const p of resolutionOrder(state)) {
    const gain = seasonStartPrestige(state.mode, p.characterId, p.powers, season, p.city);
    if (gain) {
      p.prestigeLog.push({ season, source: 'pouvoir', amount: gain.prestige, label: getCharacter(p.characterId!).power.name ?? '' });
      p.powers.personnageUsed = true;
      state.notices.push(`${p.name} — ${gain.label}.`);
      state.log.push(`${p.name} — ${gain.label}.`);
    }
  }
  // Pouvoirs « après le versement » (talent des Névarns au Grand Gel).
  for (const p of resolutionOrder(state)) {
    const talent = seasonStartTalent(state.mode, p.characterId, p.powers, season);
    if (talent) {
      p.eclats += talent.eclats;
      p.powers.talentUsed = true;
      state.notices.push(`${p.name} — ${talent.label}.`);
      state.log.push(`${p.name} — ${talent.label}.`);
    }
  }
  for (const id of Object.keys(state.choices)) state.choices[id] = null;
  state.lastReveal = null;
  state.phase = 'seasonStart';
  state.log.push(`Saison ${SEASONS[season].numeral} · ${SEASONS[season].name} : ${SEASONS[season].lieux.map((l) => LIEU_SHORT[l]).join(' et ')} menacés.`);
  return state;
}

/** Passe de l'écran de mise en place de la saison au premier tour. */
export function startTurns(state: GameState): GameState {
  if (state.phase !== 'seasonStart') throw new Error('La saison a déjà commencé.');
  const next = clone(state);
  next.phase = 'choosing';
  return next;
}

// ---------------------------------------------------------------------------------------------
// Choix d'action
// ---------------------------------------------------------------------------------------------

/** Contexte d'un joueur pour calculer ses actions (état avant les révélations du tour). */
export function actorCtx(state: GameState, playerId: string): ActorCtx {
  const p = getPlayer(state, playerId);
  return {
    mode: state.mode,
    season: state.season,
    turn: state.turn,
    playerId,
    characterId: p.characterId,
    powers: p.powers,
    eclats: p.eclats,
    city: p.city,
    hand: p.hand,
    lieux: state.lieux,
    previousAction: p.lastAction && p.lastAction.season === state.season && p.lastAction.turn === state.turn - 1 ? p.lastAction.action : null,
    threshold: threshold(state.players.length),
  };
}

/** Aperçu exact d'un choix (prix réel, protection, gains, pouvoirs) avant confirmation. */
export const previewChoice = (state: GameState, playerId: string, choice: Choice): ActionOutcome =>
  previewAction(actorCtx(state, playerId), choice);

export function legalChoices(state: GameState, playerId: string): Choice[] {
  const out: Choice[] = [];
  const ctx = actorCtx(state, playerId);
  for (const card of ctx.hand) {
    const bases: Choice[] = [
      { cardUid: card.uid, action: 'batir' },
      ...state.lieux.map((l) => ({ cardUid: card.uid, action: 'proteger' as ActionType, lieu: l.id })),
      { cardUid: card.uid, action: 'echanger' },
    ];
    for (const b of bases) {
      for (const usePower of [false, true]) {
        for (const useTalent of [false, true]) {
          const c: Choice = { ...b, ...(usePower ? { usePower } : {}), ...(useTalent ? { useTalent } : {}) };
          if (previewAction(ctx, c).legal) out.push(c);
        }
      }
    }
  }
  return out;
}

export function validateChoice(state: GameState, playerId: string, choice: Choice): string | null {
  if (state.phase !== 'choosing') return 'Ce n’est pas le moment de choisir une carte.';
  if (state.deferred.includes(playerId) && !othersLocked(state, playerId)) return 'Attendez les choix des autres joueurs (Dernière course).';
  const player = getPlayer(state, playerId);
  if (!player.hand.some((c) => c.uid === choice.cardUid)) return 'Cette carte n’est pas dans votre main.';
  if (!['batir', 'proteger', 'echanger'].includes(choice.action)) return 'Action inconnue.';
  const outcome = previewChoice(state, playerId, choice);
  return outcome.legal ? null : outcome.reason ?? 'Choix impossible.';
}

/** Verrouille le choix secret d'un joueur pour ce tour. */
export function submitChoice(state: GameState, playerId: string, choice: Choice): GameState {
  const err = validateChoice(state, playerId, choice);
  if (err) throw new Error(err);
  const next = clone(state);
  next.choices[playerId] = {
    cardUid: choice.cardUid,
    action: choice.action,
    ...(choice.action === 'proteger' ? { lieu: choice.lieu } : {}),
    ...(choice.usePower ? { usePower: true } : {}),
    ...(choice.useTalent ? { useTalent: true } : {}),
    ...(choice.usePower && choice.targetUid ? { targetUid: choice.targetUid } : {}),
  };
  return next;
}

export const allChoicesLocked = (state: GameState) => state.players.every((p) => state.choices[p.id]);

const othersLocked = (state: GameState, playerId: string) =>
  state.players.every((p) => p.id === playerId || state.deferred.includes(p.id) || state.choices[p.id]);

/** Tilio — Dernière course : au dernier tour, choisir sa carte après les annonces des autres. */
export function canDeclareLastRun(state: GameState, playerId: string): boolean {
  const p = getPlayer(state, playerId);
  return state.mode === 'pouvoirs' && state.phase === 'choosing' && state.turn === TURNS_PER_SEASON && p.characterId === 'tilio'
    && !p.powers.personnageUsed && !state.choices[playerId] && !state.deferred.includes(playerId);
}

export function declareLastRun(state: GameState, playerId: string): GameState {
  if (!canDeclareLastRun(state, playerId)) throw new Error('Dernière course n’est pas utilisable maintenant.');
  const next = clone(state);
  const p = getPlayer(next, playerId);
  p.powers.personnageUsed = true;
  next.deferred.push(playerId);
  next.log.push(`${p.name} utilise Dernière course : il choisira après les annonces des autres joueurs.`);
  return next;
}

/** Choix annoncés par les autres, visibles uniquement par un joueur qui a utilisé Dernière course. */
export function announcedChoices(state: GameState, playerId: string): { playerId: string; templateId: string; choice: Choice }[] {
  if (!state.deferred.includes(playerId) || !othersLocked(state, playerId)) return [];
  return state.players
    .filter((p) => p.id !== playerId && state.choices[p.id])
    .map((p) => {
      const c = state.choices[p.id]!;
      return { playerId: p.id, templateId: p.hand.find((h) => h.uid === c.cardUid)!.templateId, choice: c };
    });
}

// ---------------------------------------------------------------------------------------------
// Révélation et résolution d'un tour
// ---------------------------------------------------------------------------------------------

export function resolveTurn(state: GameState): GameState {
  if (state.phase !== 'choosing') throw new Error('Aucun tour à résoudre.');
  if (!allChoicesLocked(state)) throw new Error('Tous les joueurs n’ont pas verrouillé leur choix.');
  // Tous les résultats sont calculés sur l'état AVANT les révélations (conditions « déjà », lieux vides…).
  const outcomes = new Map<string, ActionOutcome>();
  for (const p of state.players) {
    const o = previewChoice(state, p.id, state.choices[p.id]!);
    if (!o.legal) throw new Error(`${p.name} : ${o.reason}`);
    outcomes.set(p.id, o);
  }
  const next = clone(state);
  const reveal: RevealEntry[] = [];
  for (const player of resolutionOrder(next)) {
    const choice = next.choices[player.id]!;
    const o = outcomes.get(player.id)!;
    const [card] = player.hand.splice(player.hand.findIndex((c) => c.uid === choice.cardUid), 1);
    const entry: RevealEntry = { playerId: player.id, templateId: card.templateId, action: choice.action };
    if (choice.action === 'batir') {
      player.eclats -= o.cost!.price; // le coût est payé AVANT le revenu
      player.city.push({ ...card, season: next.season, pricePaid: o.cost!.price });
      player.eclats += o.eclatsDelta + o.cost!.price; // = revenu imprimé + gains de pouvoirs, versés après le paiement
      Object.assign(entry, { pricePaid: o.cost!.price, chainDiscount: o.cost!.chain, income: o.income });
    } else if (choice.action === 'proteger') {
      const lieu = next.lieux.find((l) => l.id === o.lieu)!;
      const r: Reinforcement = {
        ...card, ownerId: player.id, lieu: lieu.id, base: o.baseProtection!, bonus: o.protectionBonus!,
        protection: o.baseProtection! + o.protectionBonus!, turn: next.turn,
      };
      lieu.reinforcements.push(r);
      player.eclats += o.eclatsDelta;
      Object.assign(entry, { lieu: lieu.id, protection: r.protection });
    } else {
      player.eclats += o.eclatsDelta;
      next.discard.push({ ...card, playerId: player.id, reason: 'echange', season: next.season });
      entry.gain = o.eclatsDelta;
    }
    player.lastAction = { season: next.season, turn: next.turn, action: choice.action };
    for (const e of o.effects) {
      if (e.boost) {
        // Barka : +2 protections à une carte engagée avant ce tour (bonus conservé si Vesper la déplace).
        const r = next.lieux.flatMap((l) => l.reinforcements).find((x) => x.uid === e.boost!.uid);
        if (r) {
          r.bonus += e.boost.amount;
          r.protection += e.boost.amount;
        }
      }
      if (e.source === 'personnage') player.powers.personnageUsed = true;
      else player.powers.talentUsed = true;
    }
    if (o.prestige) player.prestigeLog.push({ season: next.season, source: 'pouvoir', amount: o.prestige, label: o.effects.filter((e) => e.prestige).map((e) => e.name).join(', ') });
    if (o.effects.length) {
      entry.effects = describeEffects(o.effects);
      if (o.prestige) entry.prestige = o.prestige;
    }
    if (next.deferred.includes(player.id)) {
      entry.effects = [`${getCharacter(player.characterId!).power.name} : choix fait après les annonces des autres`, ...(entry.effects ?? [])];
    }
    reveal.push(entry);
    next.log.push(describeReveal(next, entry));
  }
  next.lastReveal = reveal.sort((a, b) => getPlayer(next, a.playerId).seat - getPlayer(next, b.playerId).seat);
  for (const id of Object.keys(next.choices)) next.choices[id] = null;
  next.deferred = [];
  next.phase = 'reveal';
  return next;
}

export function describeReveal(state: GameState, e: RevealEntry): string {
  const who = getPlayer(state, e.playerId).name;
  const card = getSeasonCard(e.templateId).name;
  const extra = e.effects?.length ? ` [${e.effects.join(' ; ')}]` : '';
  if (e.action === 'batir') return `${who} bâtit ${card} (−${e.pricePaid} éclat${e.pricePaid! > 1 ? 's' : ''}${e.income ? `, +${e.income} de revenu` : ''}).${extra}`;
  if (e.action === 'proteger') return `${who} protège ${LIEU_SHORT[e.lieu!]} avec ${card} (+${e.protection}).${extra}`;
  return `${who} échange ${card} (+${e.gain} éclats).${extra}`;
}

/** Après la révélation : passage des mains (tours 1–3) ou fin de saison (tour 4). */
export function continueAfterReveal(state: GameState): GameState {
  if (state.phase !== 'reveal') throw new Error('Rien à poursuivre.');
  const next = clone(state);
  if (next.turn < TURNS_PER_SEASON) {
    passHands(next);
    next.turn++;
    next.lastReveal = null;
    next.phase = 'choosing';
    return next;
  }
  return discardLastCards(next);
}

/** Passage simultané des mains dans le sens de la saison. Gauche = place suivante. */
export function passHands(state: GameState): void {
  const n = state.players.length;
  const bySeat = [...state.players].sort((a, b) => a.seat - b.seat);
  const hands = bySeat.map((p) => p.hand);
  const shift = SEASONS[state.season].pass === 'gauche' ? 1 : -1;
  bySeat.forEach((p, i) => {
    p.hand = hands[(i - shift + n) % n];
  });
}

// ---------------------------------------------------------------------------------------------
// Fin de saison
// ---------------------------------------------------------------------------------------------

function discardLastCards(state: GameState): GameState {
  state.notices = [];
  state.lastReveal = null;
  state.seasonResults.push({ season: state.season, lastCards: [], lieux: [] });
  const result = state.seasonResults[state.seasonResults.length - 1];
  for (const p of state.players) {
    // Dernière carte défaussée face visible, sans gain d'éclats (sauf effet de personnage).
    for (const card of p.hand.splice(0)) {
      state.discard.push({ ...card, playerId: p.id, reason: 'derniere-carte', season: state.season });
      result.lastCards.push({ playerId: p.id, templateId: card.templateId });
    }
  }
  // Pouvoirs avant la résolution des menaces : Vesper d'abord, puis les autres dans l'ordre de sélection.
  state.preThreatDone = [];
  return nextPreThreat(state);
}

export interface PreThreatOption {
  id: string;
  kind: 'vesper' | 'mora' | 'murmure' | 'nox';
  name: string;
  summary: string;
  /** Vesper : carte déplacée. */
  uid?: string;
  templateId?: string;
  from?: LieuId;
  to?: LieuId;
  before?: number;
  after?: number;
  /** Mora : cartes renforcées. Murmure : éclats gagnés. */
  uids?: string[];
  eclats?: number;
  /** Nox : prestige du talent de Terre-Cendre utilisé avec l'échange. */
  prestige?: number;
  useTalent?: boolean;
}

/** Pouvoirs utilisables par ce joueur avant la résolution des menaces. */
export function preThreatOptions(state: GameState, playerId: string): PreThreatOption[] {
  const p = getPlayer(state, playerId);
  if (state.mode !== 'pouvoirs' || !p.characterId || p.powers.personnageUsed) return [];
  const name = getCharacter(p.characterId).power.name ?? '';
  const out: PreThreatOption[] = [];
  if (p.characterId === 'vesper') {
    for (const lieu of state.lieux) {
      const other = state.lieux.find((l) => l.id !== lieu.id);
      if (!other) continue;
      for (const r of lieu.reinforcements.filter((x) => x.ownerId === playerId)) {
        const after = baseProtection(getSeasonCard(r.templateId), other.id) + r.bonus;
        out.push({
          id: `vesper:${r.uid}`, kind: 'vesper', name, uid: r.uid, templateId: r.templateId, from: lieu.id, to: other.id, before: r.protection, after,
          summary: `${getSeasonCard(r.templateId).name} : ${LIEU_SHORT[lieu.id]} → ${LIEU_SHORT[other.id]} (${r.protection} → ${after})`,
        });
      }
    }
  }
  if (p.characterId === 'mora') {
    const mine = state.lieux.find((l) => l.id === 'foret')?.reinforcements.filter((r) => r.ownerId === playerId) ?? [];
    if (mine.length) {
      const uids = mine.slice(0, 2).map((r) => r.uid);
      out.push({ id: 'mora', kind: 'mora', name, uids, summary: `+1 protection à ${uids.length} carte${uids.length > 1 ? 's' : ''} en Forêt` });
    }
  }
  if (p.characterId === 'nox') {
    const last = state.seasonResults[state.seasonResults.length - 1]?.lastCards.find((c) => c.playerId === playerId);
    const tpl = last && getSeasonCard(last.templateId);
    if (tpl && tpl.cost >= 4) {
      out.push({ id: 'nox', kind: 'nox', name, templateId: tpl.id, eclats: EXCHANGE_GAIN, summary: `échange ${tpl.name} au lieu de l’écarter : +${EXCHANGE_GAIN} éclats` });
      if (!p.powers.talentUsed) {
        const n = Math.max(1, tpl.income);
        out.push({
          id: 'nox+talent', kind: 'nox', name, templateId: tpl.id, eclats: EXCHANGE_GAIN, prestige: n, useTalent: true,
          summary: `échange ${tpl.name} : +${EXCHANGE_GAIN} éclats, et talent de famille : +${n} prestige`,
        });
      }
    }
  }
  if (p.characterId === 'murmure') {
    const rivals = state.lieux.find((l) => l.id === 'ruines')?.reinforcements.filter((r) => r.ownerId !== playerId).length ?? 0;
    if (rivals) {
      const n = Math.min(3, rivals);
      out.push({ id: 'murmure', kind: 'murmure', name, eclats: n, summary: `+${n} éclat${n > 1 ? 's' : ''} (cartes rivales aux Ruines)` });
    }
  }
  return out;
}

/** Calcule le prochain joueur qui doit décider ; résout les menaces quand plus personne n'a de décision. */
function nextPreThreat(state: GameState): GameState {
  const order = [...resolutionOrder(state)].sort((a, b) => Number(b.characterId === 'vesper') - Number(a.characterId === 'vesper'));
  state.pendingPreThreat = order
    .filter((p) => !state.preThreatDone.includes(p.id) && preThreatOptions(state, p.id).length > 0)
    .map((p) => p.id);
  if (state.pendingPreThreat.length) {
    state.phase = 'preThreat';
    return state;
  }
  return resolveThreats(state);
}

/** Décision d'un joueur avant la résolution des menaces (`optionId`, ou null pour garder son pouvoir). */
export function decidePreThreat(state: GameState, playerId: string, optionId: string | null): GameState {
  if (state.phase !== 'preThreat' || state.pendingPreThreat[0] !== playerId) throw new Error('Aucune décision attendue de ce joueur.');
  const next = clone(state);
  const player = getPlayer(next, playerId);
  if (optionId) {
    const opt = preThreatOptions(next, playerId).find((o) => o.id === optionId);
    if (!opt) throw new Error('Pouvoir impossible à utiliser.');
    if (opt.kind === 'vesper') {
      const from = next.lieux.find((l) => l.id === opt.from)!;
      const to = next.lieux.find((l) => l.id === opt.to)!;
      const [r] = from.reinforcements.splice(from.reinforcements.findIndex((x) => x.uid === opt.uid), 1);
      r.lieu = to.id;
      r.base = baseProtection(getSeasonCard(r.templateId), to.id); // protection de base recalculée
      r.protection = r.base + r.bonus; // bonus déjà appliqués conservés
      to.reinforcements.push(r);
    } else if (opt.kind === 'mora') {
      for (const r of next.lieux.find((l) => l.id === 'foret')!.reinforcements) {
        if (opt.uids!.includes(r.uid)) {
          r.bonus += 1;
          r.protection += 1;
        }
      }
    } else if (opt.kind === 'nox') {
      player.eclats += opt.eclats!;
      const d = [...next.discard].reverse().find((c) => c.playerId === playerId && c.reason === 'derniere-carte' && c.season === next.season);
      if (d) d.reason = 'echange';
      if (opt.useTalent) {
        player.powers.talentUsed = true;
        player.prestigeLog.push({ season: next.season, source: 'pouvoir', amount: opt.prestige!, label: getFamily(getCharacter(player.characterId!).familyId).talent.name ?? 'Talent de famille' });
      }
    } else {
      player.eclats += opt.eclats!;
    }
    player.powers.personnageUsed = true;
    const msg = `${player.name} — ${opt.name} : ${opt.summary}.`;
    next.notices.push(msg);
    next.log.push(msg);
  }
  next.preThreatDone.push(playerId);
  return nextPreThreat(next);
}

function resolveThreats(state: GameState): GameState {
  const result = state.seasonResults[state.seasonResults.length - 1];
  result.lieux = state.lieux.map((l) => resolveLieu(state, l.id));
  for (const l of state.lieux) {
    for (const r of l.reinforcements) {
      state.discard.push({ uid: r.uid, templateId: r.templateId, playerId: r.ownerId, reason: 'renfort', season: state.season });
    }
  }
  state.lieux = [];
  state.pendingPreThreat = [];
  state.preThreatDone = [];
  state.phase = 'seasonEnd';
  return state;
}

/** Résout un lieu menacé et inscrit le prestige gagné. Mute `state`. */
export function resolveLieu(state: GameState, lieuId: LieuId): LieuResult {
  const lieu = state.lieux.find((l) => l.id === lieuId)!;
  const limit = threshold(state.players.length);
  const total = lieu.reinforcements.reduce((s, r) => s + r.protection, 0);
  const saved = total >= limit;
  const contributions = state.players
    .map((p) => {
      const mine = lieu.reinforcements.filter((r) => r.ownerId === p.id);
      return { playerId: p.id, protection: mine.reduce((s, r) => s + r.protection, 0), cards: mine.length };
    })
    .filter((c) => c.cards > 0);
  const best = Math.max(0, ...contributions.map((c) => c.protection));
  const majority = saved ? contributions.filter((c) => c.protection === best && best > 0).map((c) => c.playerId) : [];
  const awards = contributions.map((c) => ({
    playerId: c.playerId,
    cardPoints: saved ? c.cards * SAVED_CARD_PRESTIGE : 0,
    majorityPoints: majority.includes(c.playerId) ? MAJORITY_PRESTIGE : 0,
  }));
  const name = LIEU_SHORT[lieuId];
  for (const a of awards) {
    const p = getPlayer(state, a.playerId);
    if (a.cardPoints) p.prestigeLog.push({ season: state.season, source: 'lieu', amount: a.cardPoints, label: `${name} sauvé` });
    if (a.majorityPoints) p.prestigeLog.push({ season: state.season, source: 'majorite', amount: a.majorityPoints, label: `Majorité ${name}` });
    if (saved && !p.savedLieux.includes(lieuId)) p.savedLieux.push(lieuId);
  }
  state.log.push(saved ? `${name} est sauvé (${total}/${limit}).` : `${name} est perdu (${total}/${limit}).`);
  return { lieu: lieuId, total, threshold: limit, saved, contributions, majority, awards };
}

/** Pouvoirs de fin de saison encore utilisables par ce joueur (phase seasonEnd). */
export function seasonEndOptions(state: GameState, playerId: string): PostSeasonOption[] {
  if (state.phase !== 'seasonEnd') return [];
  const p = getPlayer(state, playerId);
  const result = state.seasonResults[state.seasonResults.length - 1];
  return postSeasonOptions(state.mode, p.characterId, p.powers, {
    season: state.season,
    playerId,
    lieux: result.lieux.map((l) => ({
      lieu: l.lieu,
      saved: l.saved,
      myCards: l.contributions.find((c) => c.playerId === playerId)?.cards ?? 0,
      exactThreshold: l.saved && l.total === l.threshold,
      sharedMajority: l.majority.length > 1 && l.majority.includes(playerId),
      hasMajority: l.majority.includes(playerId),
    })),
    lastCardTemplateId: result.lastCards.find((c) => c.playerId === playerId)?.templateId ?? null,
    city: p.city,
  });
}

export function useSeasonEndPower(state: GameState, playerId: string, optionId: string): GameState {
  const option = seasonEndOptions(state, playerId).find((o) => o.id === optionId);
  if (!option) throw new Error('Ce pouvoir n’est pas utilisable maintenant.');
  const next = clone(state);
  const p = getPlayer(next, playerId);
  p.powers.personnageUsed = true;
  p.eclats += option.eclats;
  if (option.prestige) p.prestigeLog.push({ season: next.season, source: 'pouvoir', amount: option.prestige, label: option.name });
  const msg = `${p.name} — ${option.name} : ${option.summary}.`;
  next.notices.push(msg);
  next.log.push(msg);
  return next;
}

export function continueAfterSeasonEnd(state: GameState): GameState {
  if (state.phase !== 'seasonEnd') throw new Error('La saison n’est pas terminée.');
  const next = clone(state);
  if (next.season < 2) return beginSeason(next, (next.season + 1) as SeasonIndex);
  // Talents de fin de partie (Veilleurs sans Ombre), dans l'ordre de sélection.
  for (const p of resolutionOrder(next)) {
    const t = endGameTalent(next.mode, p.characterId, p.powers, p.savedLieux);
    if (t) {
      p.powers.talentUsed = true;
      p.prestigeLog.push({ season: 2, source: 'pouvoir', amount: t.prestige, label: t.label });
      next.log.push(`${p.name} — ${t.label} : +${t.prestige} prestige.`);
    }
  }
  next.phase = 'finished';
  next.log.push('Fin du Grand Gel : la partie est terminée.');
  return next;
}

// ---------------------------------------------------------------------------------------------
// Score
// ---------------------------------------------------------------------------------------------

export function protectionTotal(state: GameState, lieuId: LieuId): number {
  return state.lieux.find((l) => l.id === lieuId)?.reinforcements.reduce((s, r) => s + r.protection, 0) ?? 0;
}

export const prestigeSoFar = (p: Player) => p.prestigeLog.reduce((s, e) => s + e.amount, 0);

export function scoreLines(state: GameState): ScoreLine[] {
  const lines = state.players.map((p) => {
    const sum = (src: string) => p.prestigeLog.filter((e) => e.source === src).reduce((s, e) => s + e.amount, 0);
    const batiments = p.city.reduce((s, b) => s + getSeasonCard(b.templateId).prestige, 0);
    const lieux = sum('lieu');
    const majorite = sum('majorite');
    const pouvoirs = sum('pouvoir');
    return { playerId: p.id, lieux, majorite, batiments, pouvoirs, total: lieux + majorite + batiments + pouvoirs, eclats: p.eclats, rank: 0, winner: false };
  });
  lines.sort((a, b) => b.total - a.total || b.eclats - a.eclats);
  lines.forEach((l, i) => {
    const prev = lines[i - 1];
    l.rank = prev && prev.total === l.total && prev.eclats === l.eclats ? prev.rank : i + 1;
    l.winner = l.rank === 1;
  });
  return lines;
}

export const ACTION_LABEL: Record<ActionType, string> = { batir: 'Bâtir', proteger: 'Protéger', echanger: 'Échanger' };

/** Compatibilité : options d'une carte de la main sans pouvoir. */
export function actionOptions(state: GameState, playerId: string, cardUid: string) {
  const build = previewChoice(state, playerId, { cardUid, action: 'batir' });
  return {
    template: build.template,
    build: { ...build.cost!, available: build.legal, income: build.template.income, prestige: build.template.prestige },
    protect: state.lieux.map((l) => ({ lieu: l.id, protection: baseProtection(build.template, l.id) })),
    exchange: { gain: EXCHANGE_GAIN },
  };
}
