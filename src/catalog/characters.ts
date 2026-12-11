import type { CharacterCard, Family, PowerText } from './types';

/**
 * Les dix familles et leurs quarante personnages.
 *
 * Les textes des pouvoirs et talents doivent être recopiés mot pour mot depuis les cartes
 * illustrées. Tant qu'une carte n'est pas fournie, `text` vaut null et `implemented` false :
 * le personnage peut être choisi en mode découverte (sans pouvoirs).
 * Les `notes` reprennent les précisions de timing déjà établies par l'auteur.
 */

const pending = (notes?: string[]): PowerText => ({ name: null, text: null, implemented: false, notes });
/** Texte recopié depuis la carte illustrée, implémenté et testé. */
const card = (name: string, text: string, notes?: string[]): PowerText => ({ name, text, implemented: true, notes });

/** Mention imprimée en bas de chaque carte Personnage. */
export const ONCE_PER_GAME = 'Chaque pouvoir s’utilise une fois par partie.';

export const FAMILIES: Family[] = [
  {
    id: 'crepuscule', name: 'Maisons du Crépuscule', kind: 'Vampires', color: '#8e2a45',
    talent: card('Talent de famille', 'Bâtiment de coût imprimé 4 ou plus : gagne 2 prestige.', [
      'Donne 2 prestige lorsqu’on bâtit une carte dont le coût imprimé est d’au moins 4, même si des réductions ont diminué le prix payé.',
    ]),
  },
  { id: 'ondrins', name: 'Ondrins', kind: 'Créatures du lac', color: '#2a7a8e',
    talent: card('Talent de famille', 'Quand tu engages une carte aux Berges, ajoute 1 protection.'),
  },
  {
    id: 'nevarns', name: 'Névarns', kind: 'Créatures des neiges', color: '#7d9cc0',
    talent: card('Talent de famille', 'Au début du Grand Gel, gagne 3 éclats.', [
      'Intervient au Grand Gel, après le versement des cinq éclats de début de saison.',
      'Seul moment possible et toujours favorable : appliqué automatiquement.',
    ]),
  },
  { id: 'lune-rousse', name: 'Meutes de Lune-Rousse', kind: 'Loups-garous', color: '#b0562a',
    talent: card('Talent de famille', 'Quand tu engages ta première carte d’une saison, ajoute 1 protection.'),
  },
  {
    id: 'astromants', name: 'Astromants', kind: 'Mages', color: '#4b3f9e',
    talent: pending(['Permet de traiter le symbole du renfort comme identique au lieu choisi pour cet engagement.']),
  },
  { id: 'gardiens', name: 'Gardiens du Gué', kind: 'Humains', color: '#3f7a3a', talent: pending() },
  { id: 'ronces', name: 'Cercle des Ronces', kind: 'Sorciers', color: '#5e7a24', talent: pending() },
  {
    id: 'veilleurs', name: 'Veilleurs sans Ombre', kind: 'Fantômes', color: '#7a8a96',
    talent: pending([
      'Suit les lieux distincts que le joueur a contribué à sauver ; barème indiqué sur la carte.',
      'Les Berges sauvées deux fois comptent comme un seul lieu distinct.',
    ]),
  },
  { id: 'terre-cendre', name: 'Revenants de Terre-Cendre', kind: 'Morts-vivants', color: '#5a4a3e', talent: pending() },
  { id: 'tailleurs', name: 'Tailleurs de Roc', kind: 'Orcs', color: '#8a6a2e', talent: pending() },
];

const ROSTER: Record<string, string[]> = {
  crepuscule: ['Ysandre', 'Liora', 'Vesper', 'Marza'],
  ondrins: ['Corail', 'Néréis', 'Ondelle', 'Miro'],
  nevarns: ['Solveig', 'Skarn', 'Nivelle', 'Bram'],
  'lune-rousse': ['Rokhan', 'Asha', 'Sylv', 'Tessa'],
  astromants: ['Sélian', 'Véga', 'Orion', 'Éris'],
  gardiens: ['Oren', 'Maëlle', 'Tilio', 'Sabine'],
  ronces: ['Aubépine', 'Mora', 'Pim', 'Iris'],
  veilleurs: ['Éloane', 'Serein', 'Lume', 'Murmure'],
  'terre-cendre': ['Brann', 'Sépia', 'Nox', 'Dalia'],
  tailleurs: ['Grum', 'Marn', 'Torg', 'Barka'],
};

/** Pouvoirs recopiés depuis les cartes illustrées reçues. */
const POWERS: Record<string, PowerText> = {
  // Maisons du Crépuscule
  Ysandre: card('Plan secret', 'Paie 1 éclat de moins pour bâtir. Si la carte porte le symbole Ruines, gagne 1 prestige.'),
  Liora: card('Course des clochers', 'Quand tu engages une carte dont le symbole diffère du lieu, gagne 2 éclats.'),
  Vesper: card('Renfort de nuit', 'Avant de résoudre les menaces, déplace une de tes cartes engagées vers l’autre lieu menacé. Recalcule sa protection.', [
    'Le déplacement est résolu avant les autres pouvoirs de fin de saison, dont celui de Mora.',
    'Recalculer la protection de base de la carte déplacée selon son nouveau lieu ; conserver les bonus déjà appliqués.',
  ]),
  Marza: card('Taille du rubis', 'Quand tu échanges une carte, tu peux prendre 3 prestige à la place des 2 éclats.'),
  // Ondrins
  Corail: card('Calcaire vivant', 'Quand tu bâtis aux Berges, gagne 2 éclats si tu possèdes déjà un bâtiment d’un autre lieu.'),
  Néréis: card('Signal d’urgence', 'Quand tu engages une carte hors des Berges, tu peux payer 1 éclat pour ajouter 2 protections.'),
  Ondelle: card('Pêche aux éclats', 'Quand tu échanges une carte des Berges, gagne 4 éclats au lieu de 2.'),
  Miro: card('Traversée des deux rives', 'En fin de saison, gagne 2 prestige si tu as une carte engagée sur chacun des deux lieux menacés.'),
  // Névarns
  Solveig: card('Glace sculptée', 'Quand tu bâtis au Col, tu peux payer 1 éclat de plus pour gagner 3 prestige.'),
  Skarn: card('Dernier refuge', 'Si le Col n’est pas sauvé et que tu y as engagé une carte, gagne 2 prestige.'),
  Nivelle: card('Piste oubliée', 'En fin de saison, si ta dernière carte écartée porte le symbole Col, gagne 1 éclat et 1 prestige.'),
  Bram: card('Feu de veille', 'Quand un lieu est sauvé, gagne 1 éclat par carte que tu y as engagée, jusqu’à 3 éclats.'),
  // Meutes de Lune-Rousse
  Rokhan: card('Poutre de secours', 'Quand tu construis un bâtiment, gagne 2 prestige si tu as déjà engagé une carte cette saison.'),
  Asha: card('Garde du premier tour', 'Si tu engages une carte au premier tour d’une saison, ajoute 1 protection et gagne 1 éclat.'),
  Sylv: card('Piste du lendemain', 'Quand tu échanges une carte de la Forêt, récupère 1 éclat supplémentaire et gagne 1 prestige.'),
  Tessa: card('Feu de meute', 'En fin de saison, gagne 2 prestige si tu as construit un bâtiment de la Forêt et engagé une carte en Forêt cette saison.'),
};

const NOTES: Record<string, string[]> = {
  Orion: ['Vérifie sa réserve avant le versement des cinq éclats de début de saison.'],
  Tilio: ['Lorsqu’il utilise sa capacité, voit les cartes et actions annoncées par les autres avant de révéler son propre choix.'],
  Nox: ['Peut échanger sa dernière carte de main avant la résolution des menaces.'],
  Mora: ['Résolu après le déplacement de Vesper.'],
};

/** Supprime accents et espaces pour obtenir un identifiant de fichier stable. */
export function slugify(s: string): string {
  return s
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
}

export const CHARACTERS: CharacterCard[] = FAMILIES.flatMap((family) =>
  ROSTER[family.id].map((name) => ({
    id: slugify(name),
    name,
    familyId: family.id,
    image: `cartes/personnages/${family.id}/${slugify(name)}.webp`,
    power: POWERS[name] ?? pending(NOTES[name]),
  })),
);

/** Chemin de l'illustration du talent de famille (si vous avez une carte dédiée). */
export const familyTalentImage = (familyId: string) => `cartes/personnages/${familyId}/talent.webp`;

const CHAR_BY_ID = new Map(CHARACTERS.map((c) => [c.id, c]));
const FAMILY_BY_ID = new Map(FAMILIES.map((f) => [f.id, f]));

export function getCharacter(id: string): CharacterCard {
  const c = CHAR_BY_ID.get(id);
  if (!c) throw new Error(`Personnage inconnu : ${id}`);
  return c;
}

export function getFamily(id: string): Family {
  const f = FAMILY_BY_ID.get(id);
  if (!f) throw new Error(`Famille inconnue : ${id}`);
  return f;
}

/**
 * Le mode avec pouvoirs s'ouvre lorsque trois personnages de familles différentes ont un pouvoir
 * et un talent complets, implémentés et vérifiés.
 */
export const isPlayableWithPowers = (c: CharacterCard) => c.power.implemented && getFamily(c.familyId).talent.implemented;

export function powersModeAvailable(): boolean {
  return new Set(CHARACTERS.filter(isPlayableWithPowers).map((c) => c.familyId)).size >= 3;
}
