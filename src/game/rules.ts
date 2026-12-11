/** Calculs de base partagés par le moteur, les pouvoirs, les bots et l'interface. */
import { getSeasonCard } from '../catalog/seasonCards';
import type { LieuId, SeasonCardTemplate, SeasonIndex } from '../catalog/types';
import type { Building } from './types';

/** Réduction de chaînage : 1 si une carte du même symbole a été bâtie lors d'une saison PRÉCÉDENTE. */
export function chainDiscount(player: { city: Building[] }, template: SeasonCardTemplate, season: SeasonIndex): number {
  return player.city.some((b) => b.season < season && getSeasonCard(b.templateId).symbol === template.symbol) ? 1 : 0;
}

export interface CostBreakdown {
  printed: number;
  chain: number;
  /** Réductions issues des pouvoirs. */
  powers: number;
  /** Supplément volontaire issu d'un pouvoir (ex. Glace sculptée). */
  extra: number;
  price: number;
}

/**
 * Prix réel d'une construction : coût imprimé − chaînage − réductions de pouvoirs (minimum 0),
 * puis éventuel supplément volontaire. Le coût imprimé ne change jamais.
 */
export function buildCost(
  player: { city: Building[] },
  template: SeasonCardTemplate,
  season: SeasonIndex,
  powerReduction = 0,
  extra = 0,
): CostBreakdown {
  const chain = chainDiscount(player, template, season);
  return {
    printed: template.cost,
    chain,
    powers: powerReduction,
    extra,
    price: Math.max(0, template.cost - chain - powerReduction) + extra,
  };
}

/** Protection de base : 2 si le symbole correspond au lieu choisi, 1 sinon. */
export const baseProtection = (template: SeasonCardTemplate, lieu: LieuId) => (template.symbol === lieu ? 2 : 1);

export const EXCHANGE_GAIN = 2;
