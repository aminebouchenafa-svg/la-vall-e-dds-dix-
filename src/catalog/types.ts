/** Symboles de lieu. Chaque carte Saison porte l'un d'eux. */
export type LieuId = 'gue' | 'berges' | 'foret' | 'ruines' | 'col';

/** 0 = Dégel, 1 = Brumes, 2 = Grand Gel. */
export type SeasonIndex = 0 | 1 | 2;

export type PassDirection = 'gauche' | 'droite';

export interface LieuCard {
  id: LieuId;
  name: string;
  /** Chemin de l'illustration, relatif au dossier public/. */
  image: string;
}

export interface SeasonInfo {
  index: SeasonIndex;
  id: 'degel' | 'brumes' | 'grand-gel';
  name: string;
  numeral: string;
  lieux: [LieuId, LieuId];
  pass: PassDirection;
}

export interface SeasonCardTemplate {
  /** Identifiant stable : ne jamais le modifier, il est utilisé dans les sauvegardes. */
  id: string;
  name: string;
  season: SeasonIndex;
  symbol: LieuId;
  cost: number;
  prestige: number;
  income: number;
  image: string;
}

/** Statut du texte d'un pouvoir, recopié depuis les cartes illustrées. */
export interface PowerText {
  /** Nom imprimé du pouvoir (ex. « Taille du rubis »), ou null s'il n'est pas encore connu. */
  name: string | null;
  /** Texte exact de la carte, ou null tant que la carte n'a pas été fournie. */
  text: string | null;
  /** true seulement quand le texte ET l'implémentation sont vérifiés. */
  implemented: boolean;
  /** Précisions de timing déjà établies par l'auteur. */
  notes?: string[];
}

export interface Family {
  id: string;
  name: string;
  kind: string;
  /** Couleur provisoire de la famille (en attendant les cadres originaux). */
  color: string;
  talent: PowerText;
}

export interface CharacterCard {
  id: string;
  name: string;
  familyId: string;
  image: string;
  power: PowerText;
}
