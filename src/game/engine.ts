/**
 * Moteur de La Vallée des Dix.
 * Toutes les fonctions sont pures : elles renvoient un nouvel état sans modifier l'ancien.
 * Deux modes : « découverte » (règles de base) et « pouvoirs » (personnages et talents).
 */
import { CHARACTERS, getCharacter, isPlayableWithPowers } from '../catalog/characters';
import { SEASONS, LIEU_SHORT } from '../catalog/lieux';
import { SEASON_CARDS, getSeasonCard } from '../catalog/seasonCards';
import type { LieuId, SeasonIndex } from '../catalog/types';
import {
  describeEffects,
  postSeasonOptions,
  PRE_THREAT_POWERS,
  previewAction,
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
    pendingPreThreat: [],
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
  // (Pouvoirs « avant le versement » : Orion vérifiera sa réserve ici.)
  for (const p of state.players) p.eclats += SEASON_INCOME;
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
  };
  return next;
}

export const allChoicesLocked = (state: GameState) => state.players.every((p) => state.choices[p.id]);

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
    for (const e of o.effects) {
      if (e.source === 'personnage') player.powers.personnageUsed = true;
      else player.powers.talentUsed = true;
    }
    if (o.prestige) player.prestigeLog.push({ season: next.season, source: 'pouvoir', amount: o.prestige, label: o.effects.filter((e) => e.prestige).map((e) => e.name).join(', ') });
    if (o.effects.length) {
      entry.effects = describeEffects(o.effects);
      if (o.prestige) entry.prestige = o.prestige;
    }
    reveal.push(entry);
    next.log.push(describeReveal(next, entry));
  }
  next.lastReveal = reveal.sort((a, b) => getPlayer(next, a.playerId).seat - getPlayer(next, b.playerId).seat);
  for (const id of Object.keys(next.choices)) next.choices[id] = null;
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
  // Pouvoirs avant la résolution des menaces (Vesper), dans l'ordre de sélection.
  state.pendingPreThreat = resolutionOrder(state).filter((p) => preThreatOptions(state, p.id).length > 0).map((p) => p.id);
  if (state.pendingPreThreat.length) {
    state.phase = 'preThreat';
    return state;
  }
  return resolveThreats(state);
}

export interface VesperMove {
  uid: string;
  templateId: string;
  from: LieuId;
  to: LieuId;
  before: number;
  after: number;
}

/** Déplacements possibles avec Renfort de nuit : une de ses cartes engagées vers l'autre lieu menacé. */
export function preThreatOptions(state: GameState, playerId: string): VesperMove[] {
  const p = getPlayer(state, playerId);
  if (state.mode !== 'pouvoirs' || !p.characterId || p.powers.personnageUsed || !PRE_THREAT_POWERS.has(p.characterId)) return [];
  const out: VesperMove[] = [];
  for (const lieu of state.lieux) {
    const other = state.lieux.find((l) => l.id !== lieu.id);
    if (!other) continue;
    for (const r of lieu.reinforcements.filter((x) => x.ownerId === playerId)) {
      const base = baseProtection(getSeasonCard(r.templateId), other.id);
      out.push({ uid: r.uid, templateId: r.templateId, from: lieu.id, to: other.id, before: r.protection, after: base + r.bonus });
    }
  }
  return out;
}

/** Décision d'un joueur avant la résolution des menaces (`uid` de la carte à déplacer, ou null pour passer). */
export function decidePreThreat(state: GameState, playerId: string, moveUid: string | null): GameState {
  if (state.phase !== 'preThreat' || state.pendingPreThreat[0] !== playerId) throw new Error('Aucune décision attendue de ce joueur.');
  const next = clone(state);
  const player = getPlayer(next, playerId);
  if (moveUid) {
    const move = preThreatOptions(next, playerId).find((m) => m.uid === moveUid);
    if (!move) throw new Error('Déplacement impossible.');
    const from = next.lieux.find((l) => l.id === move.from)!;
    const to = next.lieux.find((l) => l.id === move.to)!;
    const [r] = from.reinforcements.splice(from.reinforcements.findIndex((x) => x.uid === moveUid), 1);
    r.lieu = to.id;
    r.base = baseProtection(getSeasonCard(r.templateId), to.id); // protection de base recalculée
    r.protection = r.base + r.bonus; // bonus déjà appliqués conservés
    to.reinforcements.push(r);
    player.powers.personnageUsed = true;
    const msg = `${player.name} — ${getCharacter(player.characterId!).power.name} : ${getSeasonCard(r.templateId).name} passe de ${LIEU_SHORT[move.from]} à ${LIEU_SHORT[move.to]} (${move.before} → ${r.protection} protection${r.protection > 1 ? 's' : ''}).`;
    next.notices.push(msg);
    next.log.push(msg);
  }
  next.pendingPreThreat.shift();
  return next.pendingPreThreat.length ? next : resolveThreats(next);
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
    lieux: result.lieux.map((l) => ({ lieu: l.lieu, saved: l.saved, myCards: l.contributions.find((c) => c.playerId === playerId)?.cards ?? 0 })),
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
