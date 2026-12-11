import type { LieuId, SeasonIndex } from '../catalog/types';

export type ActionType = 'batir' | 'proteger' | 'echanger';

/** Un exemplaire physique d'une carte Saison. `uid` est unique dans la partie. */
export interface CardInstance {
  uid: string;
  templateId: string;
}

export interface Building extends CardInstance {
  /** Saison où le bâtiment a été posé (sert au chaînage). */
  season: SeasonIndex;
  pricePaid: number;
}

export interface Reinforcement extends CardInstance {
  ownerId: string;
  lieu: LieuId;
  /** Protection de base : 2 si le symbole correspond au lieu, 1 sinon (recalculée si la carte est déplacée). */
  base: number;
  /** Bonus de pouvoirs déjà appliqués (conservés si la carte est déplacée). */
  bonus: number;
  /** Total = base + bonus. */
  protection: number;
  turn: number;
}

export interface DiscardedCard extends CardInstance {
  playerId: string | null;
  reason: 'echange' | 'derniere-carte' | 'renfort';
  season: SeasonIndex;
}

export type PrestigeSource = 'lieu' | 'majorite' | 'pouvoir';

export interface PrestigeEntry {
  season: SeasonIndex;
  source: PrestigeSource;
  amount: number;
  label: string;
}

export interface PowerUsage {
  /** Pouvoir propre au personnage : une fois par partie. */
  personnageUsed: boolean;
  /** Talent de famille : une fois par partie, suivi séparément. */
  talentUsed: boolean;
}

export interface Player {
  id: string;
  name: string;
  color: string;
  emblem: string;
  isHuman: boolean;
  /** Place autour de la table (0 = humain). « Gauche » = place suivante. */
  seat: number;
  characterId: string | null;
  eclats: number;
  hand: CardInstance[];
  city: Building[];
  /** Prestige gagné en cours de partie (lieux, majorités, pouvoirs). Le prestige des bâtiments est calculé à la fin. */
  prestigeLog: PrestigeEntry[];
  /** Lieux distincts que le joueur a contribué à sauver. */
  savedLieux: LieuId[];
  powers: PowerUsage;
  /** Action du joueur au tour précédent de la saison en cours (Brann). */
  lastAction?: { season: SeasonIndex; turn: number; action: ActionType } | null;
}

export interface Choice {
  cardUid: string;
  action: ActionType;
  /** Obligatoire pour Protéger. */
  lieu?: LieuId;
  /** Utiliser le pouvoir du personnage pour cette action (mode avec pouvoirs). */
  usePower?: boolean;
  /** Utiliser le talent de famille pour cette action (mode avec pouvoirs). */
  useTalent?: boolean;
  /** Barka : carte déjà engagée qui reçoit les 2 protections (choisie automatiquement si absente). */
  targetUid?: string;
}

export interface ActiveLieu {
  id: LieuId;
  reinforcements: Reinforcement[];
}

export interface RevealEntry {
  playerId: string;
  templateId: string;
  action: ActionType;
  lieu?: LieuId;
  pricePaid?: number;
  chainDiscount?: number;
  income?: number;
  protection?: number;
  gain?: number;
  /** Prestige gagné immédiatement grâce aux pouvoirs. */
  prestige?: number;
  /** Pouvoirs et talents utilisés, décrits en clair. */
  effects?: string[];
}

export interface LieuResult {
  lieu: LieuId;
  total: number;
  threshold: number;
  saved: boolean;
  contributions: { playerId: string; protection: number; cards: number }[];
  /** Joueurs en tête des protections (majorité éventuellement partagée). Vide si le lieu est perdu. */
  majority: string[];
  awards: { playerId: string; cardPoints: number; majorityPoints: number }[];
}

export interface SeasonResult {
  season: SeasonIndex;
  lastCards: { playerId: string; templateId: string }[];
  lieux: LieuResult[];
}

export type Phase = 'draft' | 'seasonStart' | 'choosing' | 'reveal' | 'preThreat' | 'seasonEnd' | 'finished';

export type GameMode = 'decouverte' | 'pouvoirs';

export interface GameState {
  version: 1;
  id: string;
  mode: GameMode;
  /** État du générateur pseudo-aléatoire (reproductible, sauvegardable). */
  rng: number;
  phase: Phase;
  players: Player[];
  /** Ordre de choix des personnages, tiré au sort. Sert aussi à départager les pouvoirs simultanés. */
  draftOrder: string[];
  draftIndex: number;
  season: SeasonIndex;
  /** Tour de 1 à 4. */
  turn: number;
  /** Paquet restant de chaque saison. */
  decks: [CardInstance[], CardInstance[], CardInstance[]];
  discard: DiscardedCard[];
  lieux: ActiveLieu[];
  /** Choix secrets verrouillés pour le tour en cours. */
  choices: Record<string, Choice | null>;
  lastReveal: RevealEntry[] | null;
  /** Joueurs ayant utilisé Dernière course ce tour : ils choisissent après les annonces des autres. */
  deferred: string[];
  /** Joueurs qui doivent encore décider d'un pouvoir avant la résolution des menaces (Vesper d'abord). */
  pendingPreThreat: string[];
  /** Joueurs ayant déjà pris leur décision avant la résolution des menaces cette saison. */
  preThreatDone: string[];
  /** Événements à afficher en début de saison ou en fin de saison (pouvoirs automatiques, déplacements…). */
  notices: string[];
  seasonResults: SeasonResult[];
  log: string[];
}

export interface ScoreLine {
  playerId: string;
  lieux: number;
  majorite: number;
  batiments: number;
  pouvoirs: number;
  total: number;
  eclats: number;
  rank: number;
  /** true si le joueur partage la première place (victoire partagée). */
  winner: boolean;
}
