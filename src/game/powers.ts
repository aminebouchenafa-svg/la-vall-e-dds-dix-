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
  lieux: { id: LieuId; reinforcements: { ownerId: string }[] }[];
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
}

type EffectBody = Omit<ActionEffect, 'source' | 'name'>;

interface ActionPowerDef {
  trigger: ActionType;
  eligible: (ctx: ActorCtx, tpl: SeasonCardTemplate, lieu?: LieuId) => boolean;
  effect: (ctx: ActorCtx, tpl: SeasonCardTemplate, lieu?: LieuId) => EffectBody;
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
): Partial<Record<PowerSource, ActionEffect>> {
  const out: Partial<Record<PowerSource, ActionEffect>> = {};
  if (ctx.mode !== 'pouvoirs' || !ctx.characterId) return out;
  const character = getCharacter(ctx.characterId);
  const own = CHARACTER_ACTION_POWERS[character.id];
  if (!ctx.powers.personnageUsed && own && own.trigger === action && own.eligible(ctx, tpl, lieu)) {
    out.personnage = { source: 'personnage', name: powerName(character.id), ...own.effect(ctx, tpl, lieu) };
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
  const available = availableActionPowers(ctx, template, choice.action, choice.lieu);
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
      baseProtection: baseProtection(template, lieu),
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
  lieux: { lieu: LieuId; saved: boolean; myCards: number }[];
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
    case 'tessa': {
      const builtForest = f.city.some((b) => b.season === f.season && getSeasonCard(b.templateId).symbol === 'foret');
      const engagedForest = f.lieux.some((l) => l.lieu === 'foret' && l.myCards > 0);
      if (builtForest && engagedForest) out.push({ id: 'tessa', name, summary: 'bâtiment de la Forêt et carte engagée en Forêt : +2 prestige', prestige: 2, eclats: 0 });
      break;
    }
  }
  return out;
}

/** Personnages dont le pouvoir s'applique avant la résolution des menaces. */
export const PRE_THREAT_POWERS = new Set(['vesper']);

/** Talents appliqués automatiquement au début d'une saison (seul moment possible, toujours favorable). */
export function seasonStartTalent(mode: GameMode, characterId: string | null, powers: PowerUsage, season: SeasonIndex): { eclats: number; label: string } | null {
  if (mode !== 'pouvoirs' || !characterId || powers.talentUsed) return null;
  if (getCharacter(characterId).familyId === 'nevarns' && season === 2) return { eclats: 3, label: 'Talent des Névarns : +3 éclats au début du Grand Gel' };
  return null;
}
