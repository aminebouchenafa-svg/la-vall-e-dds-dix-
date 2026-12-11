/**
 * Moteur de La Vallée des Dix (mode découverte : règles de base, sans pouvoirs).
 * Toutes les fonctions sont pures : elles renvoient un nouvel état sans modifier l'ancien.
 */
import { CHARACTERS, getCharacter } from '../catalog/characters';
import { SEASONS, LIEU_SHORT } from '../catalog/lieux';
import { SEASON_CARDS, getSeasonCard } from '../catalog/seasonCards';
import type { LieuId, SeasonCardTemplate, SeasonIndex } from '../catalog/types';
import { shuffle } from './rng';
import type {
  ActionType,
  CardInstance,
  Choice,
  GameState,
  LieuResult,
  Player,
  RevealEntry,
  ScoreLine,
  SeasonResult,
} from './types';

export const TURNS_PER_SEASON = 4;
export const HAND_SIZE = 5;
export const SEASON_INCOME = 5;
export const EXCHANGE_GAIN = 2;
export const SAVED_CARD_PRESTIGE = 2;
export const MAJORITY_PRESTIGE = 2;

/** Seuil de protection d'un lieu : nombre de joueurs + 1. */
export const threshold = (playerCount: number) => playerCount + 1;

/** Nombre de cartes d'un paquet de saison : 5 modèles × nombre de joueurs. */
export const deckSize = (playerCount: number) =>
  SEASON_CARDS.filter((c) => c.season === 0).length * playerCount;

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
export function createGame(players: NewPlayer[], seed: number = Date.now()): GameState {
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
    mode: 'decouverte',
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
  return new Set(
    state.players.filter((p) => p.characterId).map((p) => getCharacter(p.characterId!).familyId),
  );
}

export function availableCharacters(state: GameState) {
  const taken = takenFamilies(state);
  return CHARACTERS.filter((c) => !taken.has(c.familyId));
}

/** 2. Choix d'un personnage, dans l'ordre tiré au sort, parmi les familles encore libres. */
export function chooseCharacter(state: GameState, playerId: string, characterId: string): GameState {
  if (currentDrafter(state) !== playerId) throw new Error('Ce n’est pas à ce joueur de choisir.');
  const character = getCharacter(characterId);
  if (takenFamilies(state).has(character.familyId)) throw new Error('Cette famille est déjà prise.');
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

/** 4–5. Activation des lieux, distribution de 5 cartes et versement de 5 éclats. */
function beginSeason(state: GameState, season: SeasonIndex): GameState {
  state.season = season;
  state.turn = 1;
  state.lieux = SEASONS[season].lieux.map((id) => ({ id, reinforcements: [] }));
  // Point d'ancrage des pouvoirs « avant le versement » (ex. Orion vérifie sa réserve ici).
  for (const p of state.players) {
    p.hand = state.decks[season].splice(0, HAND_SIZE);
    p.eclats += SEASON_INCOME;
  }
  // Point d'ancrage des pouvoirs « après le versement » (ex. talent des Névarns au Grand Gel).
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
// Coûts, protections, options
// ---------------------------------------------------------------------------------------------

/** Réduction de chaînage : 1 si une carte du même symbole a été bâtie lors d'une saison PRÉCÉDENTE. */
export function chainDiscount(player: Pick<Player, 'city'>, template: SeasonCardTemplate, season: SeasonIndex): number {
  return player.city.some((b) => b.season < season && getSeasonCard(b.templateId).symbol === template.symbol) ? 1 : 0;
}

export interface CostBreakdown {
  printed: number;
  chain: number;
  /** Réductions issues des pouvoirs (0 en mode découverte). */
  powers: number;
  price: number;
}

export function buildCost(
  player: Pick<Player, 'city'>,
  template: SeasonCardTemplate,
  season: SeasonIndex,
  powerReduction = 0,
): CostBreakdown {
  const chain = chainDiscount(player, template, season);
  return {
    printed: template.cost,
    chain,
    powers: powerReduction,
    price: Math.max(0, template.cost - chain - powerReduction),
  };
}

/** Protection de base : 2 si le symbole correspond au lieu choisi, 1 sinon. */
export const baseProtection = (template: SeasonCardTemplate, lieu: LieuId) => (template.symbol === lieu ? 2 : 1);

export interface ActionOptions {
  template: SeasonCardTemplate;
  build: CostBreakdown & { available: boolean; income: number; prestige: number };
  protect: { lieu: LieuId; protection: number }[];
  exchange: { gain: number };
}

export function actionOptions(state: GameState, playerId: string, cardUid: string): ActionOptions {
  const player = getPlayer(state, playerId);
  const card = player.hand.find((c) => c.uid === cardUid);
  if (!card) throw new Error('Cette carte n’est pas dans la main du joueur.');
  const template = getSeasonCard(card.templateId);
  const cost = buildCost(player, template, state.season);
  return {
    template,
    build: { ...cost, available: player.eclats >= cost.price, income: template.income, prestige: template.prestige },
    protect: state.lieux.map((l) => ({ lieu: l.id, protection: baseProtection(template, l.id) })),
    exchange: { gain: EXCHANGE_GAIN },
  };
}

export function legalChoices(state: GameState, playerId: string): Choice[] {
  const out: Choice[] = [];
  for (const card of getPlayer(state, playerId).hand) {
    const o = actionOptions(state, playerId, card.uid);
    if (o.build.available) out.push({ cardUid: card.uid, action: 'batir' });
    for (const p of o.protect) out.push({ cardUid: card.uid, action: 'proteger', lieu: p.lieu });
    out.push({ cardUid: card.uid, action: 'echanger' });
  }
  return out;
}

export function validateChoice(state: GameState, playerId: string, choice: Choice): string | null {
  if (state.phase !== 'choosing') return 'Ce n’est pas le moment de choisir une carte.';
  const player = getPlayer(state, playerId);
  if (!player.hand.some((c) => c.uid === choice.cardUid)) return 'Cette carte n’est pas dans votre main.';
  const o = actionOptions(state, playerId, choice.cardUid);
  switch (choice.action) {
    case 'batir':
      return o.build.available ? null : `Il faut ${o.build.price} éclats pour bâtir cette carte.`;
    case 'proteger':
      return choice.lieu && state.lieux.some((l) => l.id === choice.lieu) ? null : 'Choisissez l’un des deux lieux menacés.';
    case 'echanger':
      return null;
    default:
      return 'Action inconnue.';
  }
}

/** Verrouille le choix secret d'un joueur pour ce tour. */
export function submitChoice(state: GameState, playerId: string, choice: Choice): GameState {
  const err = validateChoice(state, playerId, choice);
  if (err) throw new Error(err);
  const next = clone(state);
  next.choices[playerId] = { cardUid: choice.cardUid, action: choice.action, ...(choice.action === 'proteger' ? { lieu: choice.lieu } : {}) };
  return next;
}

export const allChoicesLocked = (state: GameState) => state.players.every((p) => state.choices[p.id]);

// ---------------------------------------------------------------------------------------------
// Révélation et résolution d'un tour
// ---------------------------------------------------------------------------------------------

/** Ordre de résolution : ordre de sélection des personnages (utile aux pouvoirs simultanés). */
const resolutionOrder = (state: GameState) => state.draftOrder.map((id) => getPlayer(state, id));

export function resolveTurn(state: GameState): GameState {
  if (state.phase !== 'choosing') throw new Error('Aucun tour à résoudre.');
  if (!allChoicesLocked(state)) throw new Error('Tous les joueurs n’ont pas verrouillé leur choix.');
  // Re-valide tout avant d'appliquer (sécurité contre un état corrompu).
  for (const p of state.players) {
    const err = validateChoice(state, p.id, state.choices[p.id]!);
    if (err) throw new Error(`${p.name} : ${err}`);
  }
  const next = clone(state);
  const reveal: RevealEntry[] = [];
  for (const player of resolutionOrder(next)) {
    const choice = next.choices[player.id]!;
    const idx = player.hand.findIndex((c) => c.uid === choice.cardUid);
    const [card] = player.hand.splice(idx, 1);
    const tpl = getSeasonCard(card.templateId);
    const entry: RevealEntry = { playerId: player.id, templateId: tpl.id, action: choice.action };
    if (choice.action === 'batir') {
      const cost = buildCost(player, tpl, next.season);
      player.eclats -= cost.price; // le coût est payé AVANT le revenu
      player.city.push({ ...card, season: next.season, pricePaid: cost.price });
      player.eclats += tpl.income;
      Object.assign(entry, { pricePaid: cost.price, chainDiscount: cost.chain, income: tpl.income });
    } else if (choice.action === 'proteger') {
      const lieu = next.lieux.find((l) => l.id === choice.lieu)!;
      const protection = baseProtection(tpl, lieu.id);
      lieu.reinforcements.push({ ...card, ownerId: player.id, lieu: lieu.id, protection, turn: next.turn });
      Object.assign(entry, { lieu: lieu.id, protection });
    } else {
      player.eclats += EXCHANGE_GAIN;
      next.discard.push({ ...card, playerId: player.id, reason: 'echange', season: next.season });
      entry.gain = EXCHANGE_GAIN;
    }
    reveal.push(entry);
    next.log.push(describeReveal(next, entry));
  }
  // Révélation affichée dans l'ordre des places autour de la table.
  next.lastReveal = reveal.sort((a, b) => getPlayer(next, a.playerId).seat - getPlayer(next, b.playerId).seat);
  for (const id of Object.keys(next.choices)) next.choices[id] = null;
  next.phase = 'reveal';
  return next;
}

export function describeReveal(state: GameState, e: RevealEntry): string {
  const who = getPlayer(state, e.playerId).name;
  const card = getSeasonCard(e.templateId).name;
  if (e.action === 'batir') return `${who} bâtit ${card} (−${e.pricePaid} éclat${e.pricePaid! > 1 ? 's' : ''}${e.income ? `, +${e.income} de revenu` : ''}).`;
  if (e.action === 'proteger') return `${who} protège ${LIEU_SHORT[e.lieu!]} avec ${card} (+${e.protection}).`;
  return `${who} échange ${card} (+${e.gain} éclats).`;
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
  return endSeason(next);
}

/** Passage simultané des mains dans le sens de la saison. Gauche = place suivante. */
export function passHands(state: GameState): void {
  const n = state.players.length;
  const bySeat = [...state.players].sort((a, b) => a.seat - b.seat);
  const hands = bySeat.map((p) => p.hand);
  const shift = SEASONS[state.season].pass === 'gauche' ? 1 : -1;
  bySeat.forEach((p, i) => {
    // Le joueur i reçoit la main du voisin qui la lui passe.
    p.hand = hands[(i - shift + n) % n];
  });
}

// ---------------------------------------------------------------------------------------------
// Fin de saison
// ---------------------------------------------------------------------------------------------

function endSeason(state: GameState): GameState {
  const lastCards: SeasonResult['lastCards'] = [];
  for (const p of state.players) {
    // Dernière carte défaussée face visible, sans gain d'éclats (sauf effet de personnage).
    for (const card of p.hand.splice(0)) {
      state.discard.push({ ...card, playerId: p.id, reason: 'derniere-carte', season: state.season });
      lastCards.push({ playerId: p.id, templateId: card.templateId });
    }
  }
  // Point d'ancrage des pouvoirs « avant la résolution des menaces » (Vesper puis Mora, Nox…).
  const lieux = state.lieux.map((l) => resolveLieu(state, l.id));
  state.seasonResults.push({ season: state.season, lastCards, lieux });
  for (const l of state.lieux) {
    for (const r of l.reinforcements) {
      state.discard.push({ uid: r.uid, templateId: r.templateId, playerId: r.ownerId, reason: 'renfort', season: state.season });
    }
  }
  state.lieux = [];
  state.lastReveal = null;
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

export function continueAfterSeasonEnd(state: GameState): GameState {
  if (state.phase !== 'seasonEnd') throw new Error('La saison n’est pas terminée.');
  const next = clone(state);
  if (next.season < 2) return beginSeason(next, (next.season + 1) as SeasonIndex);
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
