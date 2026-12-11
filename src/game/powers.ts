/**
 * Pouvoirs des personnages et talents de famille.
 *
 * Chaque pouvoir et chaque talent est facultatif et utilisable une fois par partie. Leur
 * disponibilité est suivie séparément (`powers.personnageUsed` / `powers.talentUsed`).
 * Les conditions « déjà » sont évaluées sur l'état de la table AVANT les révélations du tour.
 */
import { getCharacter, getFamily } from '../catalog/characters';
import { LIEU_SHORT } from '../catalog/lieux';
import { getSeasonCard } from '../catalog/seasonCards';
import type { LieuId, SeasonCardTemplate, SeasonIndex } from '../catalog/types';
import { baseProtection, buildCost, EXCHANGE_GAIN, type CostBreakdown } from './rules';
import type { ActionType, Building, CardInstance, Choice, GameMode, PowerUsage } from './types';

export type PowerSource = 'personnage' | 'talent';

/** Ce qu'un joueur sait de sa propre situation au moment de choisir (aussi utilisé par les bots). */
export interface ActorCtx {
  mode: GameMode;
  season: SeasonIndex;
  turn: number;
  playerId: string;
  characterId: string | null;
  powers: PowerUsage;
  eclats: number;
  city: Building[];
  hand: CardInstance[];
  /** Renforts posés avant les révélations du tour. */
  lieux: { id: LieuId; reinforcements: { ownerId: string; uid?: string; protection?: number }[] }[];
  /** Action du joueur au tour précédent de cette saison (null au premier tour). */
  previousAction?: ActionType | null;
  /** Seuil de protection (nombre de joueurs + 1), pour le choix automatique de cible de Barka. */
  threshold?: number;
}

export interface ActionEffect {
  source: PowerSource;
  /** Nom imprimé (ex. « Plan secret » ou « Talent de famille »). */
  name: string;
  /** Description courte de l'effet appliqué, pour l'aperçu et la révélation. */
  summary: string;
  priceReduction?: number;
  priceExtra?: number;
  protection?: number;
  /** Éclats gagnés (positif) ou payés (négatif). */
  eclats?: number;
  prestige?: number;
  /** Remplace le gain d'éclats de base de l'échange. */
  exchangeEclats?: number;
  /** La carte engagée prend le symbole du lieu choisi (protection de base 2). */
  matchSymbol?: boolean;
  /** Le prix final payé doit atteindre ce minimum pour que l'effet soit valable (Grum). */
  minPrice?: number;
  /** Protections ajoutées à une carte déjà engagée (Barka). */
  boost?: { uid: string; amount: number };
}

type EffectBody = Omit<ActionEffect, 'source' | 'name'>;

interface ActionPowerDef {
  trigger: ActionType;
  eligible: (ctx: ActorCtx, tpl: SeasonCardTemplate, lieu?: LieuId) => boolean;
  effect: (ctx: ActorCtx, tpl: SeasonCardTemplate, lieu?: LieuId, targetUid?: string) => EffectBody;
}

const sym = (b: { templateId: string }) => getSeasonCard(b.templateId).symbol;
const countCity = (ctx: ActorCtx, symbol: LieuId) => ctx.city.filter((b) => sym(b) === symbol).length;
/** Mes cartes déjà engagées, avec le lieu et le total actuel de ce lieu. */
export function ownReinforcements(ctx: ActorCtx): { uid: string; lieu: LieuId; total: number }[] {
  return ctx.lieux.flatMap((l) => {
    const total = l.reinforcements.reduce((s, r) => s + (r.protection ?? 0), 0);
    return l.reinforcements.filter((r) => r.ownerId === ctx.playerId && r.uid).map((r) => ({ uid: r.uid!, lieu: l.id, total }));
  });
}

/** Cible par défaut de Barka : le lieu que +2 fait atteindre le seuil, sinon le plus proche du seuil. */
export function defaultBoostTarget(ctx: ActorCtx): string | undefined {
  const t = ctx.threshold ?? 4;
  const mine = ownReinforcements(ctx);
  const score = (m: { total: number }) => (m.total < t && m.total + 2 >= t ? 100 : 0) + (m.total < t ? m.total : -m.total);
  return [...mine].sort((a, b) => score(b) - score(a))[0]?.uid;
}

const engagedThisSeason = (ctx: ActorCtx) => ctx.lieux.some((l) => l.reinforcements.some((r) => r.ownerId === ctx.playerId));

/** Pouvoirs déclenchés par une action, indexés par identifiant de personnage. */
const CHARACTER_ACTION_POWERS: Record<string, ActionPowerDef> = {
  ysandre: {
    trigger: 'batir',
    eligible: () => true,
    effect: (_c, tpl) => ({
      priceReduction: 1,
      prestige: tpl.symbol === 'ruines' ? 1 : 0,
      summary: tpl.symbol === 'ruines' ? '−1 éclat et +1 prestige (Ruines)' : '−1 éclat',
    }),
  },
  liora: {
    trigger: 'proteger',
    eligible: (_c, tpl, lieu) => !!lieu && tpl.symbol !== lieu,
    effect: () => ({ eclats: 2, summary: '+2 éclats' }),
  },
  marza: {
    trigger: 'echanger',
    eligible: () => true,
    effect: () => ({ exchangeEclats: 0, prestige: 3, summary: '3 prestige au lieu des 2 éclats' }),
  },
  corail: {
    trigger: 'batir',
    eligible: (c, tpl) => tpl.symbol === 'berges' && c.city.some((b) => getSeasonCard(b.templateId).symbol !== 'berges'),
    effect: () => ({ eclats: 2, summary: '+2 éclats' }),
  },
  nereis: {
    trigger: 'proteger',
    eligible: (c, _t, lieu) => !!lieu && lieu !== 'berges' && c.eclats >= 1,
    effect: () => ({ eclats: -1, protection: 2, summary: 'paie 1 éclat, +2 protections' }),
  },
  ondelle: {
    trigger: 'echanger',
    eligible: (_c, tpl) => tpl.symbol === 'berges',
    effect: () => ({ exchangeEclats: 4, summary: '4 éclats au lieu de 2' }),
  },
  solveig: {
    trigger: 'batir',
    eligible: (_c, tpl) => tpl.symbol === 'col',
    effect: () => ({ priceExtra: 1, prestige: 3, summary: '+1 éclat payé, +3 prestige' }),
  },
  rokhan: {
    trigger: 'batir',
    eligible: (c) => engagedThisSeason(c),
    effect: () => ({ prestige: 2, summary: '+2 prestige' }),
  },
  asha: {
    trigger: 'proteger',
    eligible: (c) => c.turn === 1,
    effect: () => ({ protection: 1, eclats: 1, summary: '+1 protection et +1 éclat' }),
  },
  // Astromants
  selian: {
    trigger: 'batir',
    // « Quand ta cité atteint 3 symboles différents » : cette construction fait passer de 2 à 3 symboles.
    eligible: (c, tpl) => {
      const symbols = new Set(c.city.map(sym));
      return symbols.size === 2 && !symbols.has(tpl.symbol);
    },
    effect: () => ({ prestige: 2, summary: '3 symboles différents dans la cité : +2 prestige' }),
  },
  vega: {
    trigger: 'proteger',
    eligible: (c, _t, lieu) => {
      const rs = c.lieux.find((l) => l.id === lieu)?.reinforcements ?? [];
      return rs.length > 0 && rs.every((r) => r.ownerId === c.playerId);
    },
    effect: () => ({ prestige: 1, summary: '+1 prestige (lieu où vous seul êtes engagé)' }),
  },
  // Gardiens du Gué
  oren: {
    trigger: 'batir',
    eligible: (c, tpl) => c.city.some((b) => b.templateId === tpl.id),
    effect: () => ({ priceReduction: 2, summary: '−2 éclats (bâtiment déjà possédé)' }),
  },
  maelle: {
    trigger: 'proteger',
    eligible: (_c, tpl, lieu) => tpl.symbol === 'gue' && lieu === 'gue',
    effect: () => ({ eclats: 1, prestige: 1, summary: '+1 éclat et +1 prestige' }),
  },
  sabine: {
    trigger: 'batir',
    eligible: (_c, tpl) => tpl.income === 2,
    effect: () => ({ prestige: 2, summary: '+2 prestige (bâtiment qui rapporte 2 éclats)' }),
  },
  // Cercle des Ronces
  iris: {
    trigger: 'echanger',
    eligible: (c, tpl) => c.city.length > 0 && sym(c.city[c.city.length - 1]) === tpl.symbol,
    effect: () => ({ prestige: 2, summary: '+2 prestige (même symbole que votre dernier bâtiment)' }),
  },
  pim: {
    trigger: 'proteger',
    eligible: (c, _t, lieu) => (c.lieux.find((l) => l.id === lieu)?.reinforcements.length ?? 1) === 0,
    effect: () => ({ eclats: 1, prestige: 1, summary: '+1 éclat et +1 prestige (lieu encore vide)' }),
  },
  aubepine: {
    trigger: 'proteger',
    eligible: (c, tpl) => tpl.symbol === 'foret' && c.city.length >= 2,
    effect: () => ({ eclats: 2, summary: '+2 éclats' }),
  },
  // Veilleurs sans Ombre
  eloane: {
    trigger: 'batir',
    eligible: (c, tpl) => tpl.symbol === 'ruines' && countCity(c, 'berges') > 0,
    effect: (c) => {
      const n = Math.min(3, countCity(c, 'berges'));
      return { prestige: n, summary: `+${n} prestige (bâtiments des Berges)` };
    },
  },
  lume: {
    trigger: 'echanger',
    eligible: (c, tpl) => countCity(c, tpl.symbol) > 0,
    effect: (c, tpl) => {
      const n = Math.min(3, countCity(c, tpl.symbol));
      return { eclats: n, summary: `+${n} éclat${n > 1 ? 's' : ''} (bâtiments du même symbole)` };
    },
  },
  // Revenants de Terre-Cendre
  brann: {
    trigger: 'batir',
    eligible: (c, tpl) => tpl.symbol === 'ruines' && c.previousAction === 'echanger',
    effect: () => ({ eclats: 2, summary: '+2 éclats (échange au tour précédent)' }),
  },
  dalia: {
    trigger: 'proteger',
    eligible: (c, _t, lieu) => lieu === 'ruines' && countCity(c, 'ruines') === 0,
    effect: () => ({ prestige: 2, summary: '+2 prestige (aucun bâtiment des Ruines)' }),
  },
  // Tailleurs de Roc
  grum: {
    trigger: 'batir',
    eligible: (c, tpl) => buildCost(c, tpl, c.season).price >= 4,
    effect: () => ({ prestige: 3, minPrice: 4, summary: '+3 prestige (au moins 4 éclats payés)' }),
  },
  marn: {
    trigger: 'proteger',
    eligible: (_c, tpl) => tpl.cost >= 4,
    effect: () => ({ protection: 1, prestige: 1, summary: '+1 protection et +1 prestige (coût imprimé 4+)' }),
  },
  barka: {
    trigger: 'batir',
    eligible: (c) => ownReinforcements(c).length > 0,
    effect: (c, _t, _l, targetUid) => {
      const uid = targetUid && ownReinforcements(c).some((r) => r.uid === targetUid) ? targetUid : defaultBoostTarget(c)!;
      const lieu = ownReinforcements(c).find((r) => r.uid === uid)!.lieu;
      return { priceExtra: 1, boost: { uid, amount: 2 }, summary: `paie 1 éclat, +2 protections à votre carte engagée (${LIEU_SHORT[lieu]})` };
    },
  },
  sylv: {
    trigger: 'echanger',
    eligible: (_c, tpl) => tpl.symbol === 'foret',
    effect: () => ({ eclats: 1, prestige: 1, summary: '+1 éclat et +1 prestige' }),
  },
};

/** Talents de famille déclenchés par une action, indexés par famille. */
const FAMILY_ACTION_TALENTS: Record<string, ActionPowerDef> = {
  crepuscule: {
    trigger: 'batir',
    eligible: (_c, tpl) => tpl.cost >= 4, // coût IMPRIMÉ, même si le prix payé est réduit
    effect: () => ({ prestige: 2, summary: '+2 prestige (coût imprimé 4+)' }),
  },
  ondrins: {
    trigger: 'proteger',
    eligible: (_c, _t, lieu) => lieu === 'berges',
    effect: () => ({ protection: 1, summary: '+1 protection aux Berges' }),
  },
  astromants: {
    trigger: 'proteger',
    eligible: (_c, tpl, lieu) => !!lieu && tpl.symbol !== lieu, // sans effet si le symbole correspond déjà
    effect: (_c, _t, lieu) => ({ matchSymbol: true, summary: `la carte prend le symbole ${LIEU_SHORT[lieu!]} (protection de base 2)` }),
  },
  gardiens: {
    trigger: 'batir',
    eligible: (_c, tpl) => tpl.symbol === 'gue',
    effect: () => ({ eclats: 2, summary: '+2 éclats après avoir payé' }),
  },
  ronces: {
    trigger: 'batir',
    eligible: (_c, tpl) => tpl.symbol === 'foret',
    effect: () => ({ prestige: 2, summary: '+2 prestige (bâtiment de la Forêt)' }),
  },
  'terre-cendre': {
    trigger: 'echanger',
    eligible: () => true,
    effect: (_c, tpl) => {
      const n = Math.max(1, tpl.income);
      return { prestige: n, summary: `+${n} prestige (revenu imprimé, minimum 1)` };
    },
  },
  tailleurs: {
    trigger: 'batir',
    eligible: (_c, tpl) => tpl.cost >= 4,
    effect: () => ({ priceReduction: 2, summary: '−2 éclats (coût imprimé 4+)' }),
  },
  'lune-rousse': {
    trigger: 'proteger',
    eligible: (c) => !engagedThisSeason(c),
    effect: () => ({ protection: 1, summary: '+1 protection (première carte engagée de la saison)' }),
  },
};

const powerName = (characterId: string) => getCharacter(characterId).power.name ?? getCharacter(characterId).name;

/** Pouvoir et talent utilisables pour cette action (non encore utilisés, conditions remplies). */
export function availableActionPowers(
  ctx: ActorCtx,
  tpl: SeasonCardTemplate,
  action: ActionType,
  lieu?: LieuId,
  targetUid?: string,
): Partial<Record<PowerSource, ActionEffect>> {
  const out: Partial<Record<PowerSource, ActionEffect>> = {};
  if (ctx.mode !== 'pouvoirs' || !ctx.characterId) return out;
  const character = getCharacter(ctx.characterId);
  const own = CHARACTER_ACTION_POWERS[character.id];
  if (!ctx.powers.personnageUsed && own && own.trigger === action && own.eligible(ctx, tpl, lieu)) {
    out.personnage = { source: 'personnage', name: powerName(character.id), ...own.effect(ctx, tpl, lieu, targetUid) };
  }
  const talent = FAMILY_ACTION_TALENTS[character.familyId];
  if (!ctx.powers.talentUsed && talent && talent.trigger === action && talent.eligible(ctx, tpl, lieu)) {
    out.talent = { source: 'talent', name: getFamily(character.familyId).talent.name ?? 'Talent de famille', ...talent.effect(ctx, tpl, lieu) };
  }
  return out;
}

export interface ActionOutcome {
  legal: boolean;
  reason?: string;
  template: SeasonCardTemplate;
  action: ActionType;
  lieu?: LieuId;
  cost?: CostBreakdown;
  income?: number;
  baseProtection?: number;
  protectionBonus?: number;
  /** Variation nette d'éclats pour le joueur (paiement, revenu, gains). */
  eclatsDelta: number;
  /** Prestige gagné immédiatement grâce aux pouvoirs. */
  prestige: number;
  effects: ActionEffect[];
}

/**
 * Calcule le résultat exact d'un choix, sans rien modifier. Utilisé pour l'aperçu avant
 * confirmation, la validation, la résolution par le moteur et l'évaluation des bots.
 */
export function previewAction(ctx: ActorCtx, choice: Choice): ActionOutcome {
  const card = ctx.hand.find((c) => c.uid === choice.cardUid);
  if (!card) throw new Error('Cette carte n’est pas dans la main du joueur.');
  const template = getSeasonCard(card.templateId);
  const available = availableActionPowers(ctx, template, choice.action, choice.lieu, choice.targetUid);
  const effects: ActionEffect[] = [];
  let reason: string | undefined;
  for (const [flag, source] of [[choice.usePower, 'personnage'], [choice.useTalent, 'talent']] as const) {
    if (!flag) continue;
    if (available[source]) effects.push(available[source]!);
    else reason = source === 'personnage' ? 'Le pouvoir du personnage n’est pas utilisable ici.' : 'Le talent de famille n’est pas utilisable ici.';
  }
  const sum = (k: 'priceReduction' | 'priceExtra' | 'protection' | 'eclats' | 'prestige') => effects.reduce((s, e) => s + (e[k] ?? 0), 0);
  const prestige = sum('prestige');
  const base: ActionOutcome = { legal: true, template, action: choice.action, eclatsDelta: 0, prestige, effects };

  if (choice.action === 'batir') {
    const cost = buildCost(ctx, template, ctx.season, sum('priceReduction'), sum('priceExtra'));
    const ok = ctx.eclats >= cost.price;
    const min = Math.max(0, ...effects.map((e) => e.minPrice ?? 0));
    if (!reason && cost.price < min) reason = `Ce pouvoir exige de payer au moins ${min} éclats (prix réel : ${cost.price}).`;
    return {
      ...base,
      legal: ok && !reason,
      reason: reason ?? (ok ? undefined : `Il faut ${cost.price} éclat${cost.price > 1 ? 's' : ''} pour bâtir cette carte.`),
      cost,
      income: template.income,
      eclatsDelta: -cost.price + template.income + sum('eclats'),
    };
  }
  if (choice.action === 'proteger') {
    const lieu = choice.lieu;
    if (!lieu || !ctx.lieux.some((l) => l.id === lieu)) {
      return { ...base, legal: false, reason: 'Choisissez l’un des deux lieux menacés.' };
    }
    const paid = effects.reduce((s, e) => s + Math.min(0, e.eclats ?? 0), 0);
    const ok = ctx.eclats + paid >= 0;
    return {
      ...base,
      legal: ok && !reason,
      reason: reason ?? (ok ? undefined : 'Pas assez d’éclats pour ce pouvoir.'),
      lieu,
      baseProtection: effects.some((e) => e.matchSymbol) ? 2 : baseProtection(template, lieu),
      protectionBonus: sum('protection'),
      eclatsDelta: sum('eclats'),
    };
  }
  const replaced = effects.find((e) => e.exchangeEclats !== undefined)?.exchangeEclats;
  return { ...base, legal: !reason, reason, eclatsDelta: (replaced ?? EXCHANGE_GAIN) + sum('eclats') };
}

export function describeEffects(effects: ActionEffect[]): string[] {
  return effects.map((e) => `${e.name} : ${e.summary}`);
}

// ---------------------------------------------------------------------------------------------
// Pouvoirs de fin de saison
// ---------------------------------------------------------------------------------------------

/** Données de fin de saison connues après la résolution des menaces. */
export interface SeasonEndFacts {
  season: SeasonIndex;
  playerId: string;
  /** Résultat de chaque lieu menacé : sauvé ou non, et nombre de cartes du joueur. */
  lieux: { lieu: LieuId; saved: boolean; myCards: number; exactThreshold: boolean; sharedMajority: boolean; hasMajority?: boolean }[];
  lastCardTemplateId: string | null;
  city: Building[];
}

export interface PostSeasonOption {
  id: string;
  name: string;
  summary: string;
  prestige: number;
  eclats: number;
}

/** Pouvoirs « en fin de saison » ou « quand un lieu est sauvé / n'est pas sauvé ». */
export function postSeasonOptions(mode: GameMode, characterId: string | null, powers: PowerUsage, f: SeasonEndFacts): PostSeasonOption[] {
  if (mode !== 'pouvoirs' || !characterId || powers.personnageUsed) return [];
  const name = powerName(characterId);
  const out: PostSeasonOption[] = [];
  switch (characterId) {
    case 'miro':
      if (f.lieux.length === 2 && f.lieux.every((l) => l.myCards > 0)) out.push({ id: 'miro', name, summary: 'une carte engagée sur chaque lieu menacé : +2 prestige', prestige: 2, eclats: 0 });
      break;
    case 'skarn': {
      const col = f.lieux.find((l) => l.lieu === 'col');
      if (col && !col.saved && col.myCards > 0) out.push({ id: 'skarn', name, summary: 'le Col n’est pas sauvé : +2 prestige', prestige: 2, eclats: 0 });
      break;
    }
    case 'nivelle':
      if (f.lastCardTemplateId && getSeasonCard(f.lastCardTemplateId).symbol === 'col') {
        out.push({ id: 'nivelle', name, summary: 'dernière carte écartée au symbole Col : +1 éclat et +1 prestige', prestige: 1, eclats: 1 });
      }
      break;
    case 'bram':
      for (const l of f.lieux) {
        if (l.saved && l.myCards > 0) {
          const n = Math.min(3, l.myCards);
          out.push({ id: `bram:${l.lieu}`, name, summary: `${LIEU_SHORT[l.lieu]} sauvé : +${n} éclat${n > 1 ? 's' : ''}`, prestige: 0, eclats: n });
        }
      }
      break;
    case 'sepia':
      for (const l of f.lieux) {
        if (l.saved && l.myCards > 0 && !l.hasMajority) {
          const n = Math.min(2, l.myCards);
          out.push({ id: `sepia:${l.lieu}`, name, summary: `${LIEU_SHORT[l.lieu]} sauvé sans la majorité : +${n} prestige`, prestige: n, eclats: 0 });
        }
      }
      break;
    case 'eris':
      if (f.lieux.some((l) => l.saved && l.exactThreshold && l.myCards > 0)) {
        out.push({ id: 'eris', name, summary: 'lieu sauvé avec exactement le seuil requis : +2 prestige', prestige: 2, eclats: 0 });
      }
      break;
    case 'serein':
      if (f.lieux.some((l) => l.saved && l.sharedMajority)) out.push({ id: 'serein', name, summary: 'majorité partagée sur un lieu sauvé : +2 prestige', prestige: 2, eclats: 0 });
      break;
    case 'tessa': {
      const builtForest = f.city.some((b) => b.season === f.season && getSeasonCard(b.templateId).symbol === 'foret');
      const engagedForest = f.lieux.some((l) => l.lieu === 'foret' && l.myCards > 0);
      if (builtForest && engagedForest) out.push({ id: 'tessa', name, summary: 'bâtiment de la Forêt et carte engagée en Forêt : +2 prestige', prestige: 2, eclats: 0 });
      break;
    }
  }
  return out;
}

/**
 * Pouvoirs automatiques AVANT le versement des éclats de saison (toujours favorables).
 * Orion : si sa réserve est à 0, +3 éclats.
 */
/** Torg, au début des Brumes : 1 prestige par bâtiment de coût imprimé 3+, jusqu'à 3 (automatique). */
export function seasonStartPrestige(mode: GameMode, characterId: string | null, powers: PowerUsage, season: SeasonIndex, city: Building[]): { prestige: number; label: string } | null {
  if (mode !== 'pouvoirs' || characterId !== 'torg' || powers.personnageUsed || season !== 1) return null;
  const n = Math.min(3, city.filter((b) => getSeasonCard(b.templateId).cost >= 3).length);
  return n ? { prestige: n, label: `Veine des Brumes : +${n} prestige (bâtiments de coût 3+)` } : null;
}

export function seasonStartPower(mode: GameMode, characterId: string | null, powers: PowerUsage, eclats: number): { eclats: number; label: string } | null {
  if (mode !== 'pouvoirs' || characterId !== 'orion' || powers.personnageUsed || eclats !== 0) return null;
  return { eclats: 3, label: 'Prévision céleste : réserve vide, +3 éclats avant le versement' };
}

/** Talent des Veilleurs sans Ombre, appliqué en fin de partie : 1 prestige par lieu distinct sauvé, jusqu'à 3. */
export function endGameTalent(mode: GameMode, characterId: string | null, powers: PowerUsage, savedLieux: LieuId[]): { prestige: number; label: string } | null {
  if (mode !== 'pouvoirs' || !characterId || powers.talentUsed || getCharacter(characterId).familyId !== 'veilleurs') return null;
  const n = Math.min(3, new Set(savedLieux).size);
  return n ? { prestige: n, label: `Talent des Veilleurs : ${n} lieu${n > 1 ? 'x' : ''} distinct${n > 1 ? 's' : ''} sauvé${n > 1 ? 's' : ''}` } : null;
}

/** Talents appliqués automatiquement au début d'une saison (seul moment possible, toujours favorable). */
export function seasonStartTalent(mode: GameMode, characterId: string | null, powers: PowerUsage, season: SeasonIndex): { eclats: number; label: string } | null {
  if (mode !== 'pouvoirs' || !characterId || powers.talentUsed) return null;
  if (getCharacter(characterId).familyId === 'nevarns' && season === 2) return { eclats: 3, label: 'Talent des Névarns : +3 éclats au début du Grand Gel' };
  return null;
}
