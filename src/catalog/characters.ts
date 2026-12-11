import type { CharacterCard, Family, PowerText } from './types';

/**
 * Les dix familles et leurs quarante personnages.
 *
 * Les textes des pouvoirs et talents doivent être recopiés mot pour mot depuis les cartes
 * illustrées. Tant qu'une carte n'est pas fournie, `text` vaut null et `implemented` false :
 * le personnage peut être choisi en mode découverte (sans pouvoirs).
 * Les `notes` reprennent les précisions de timing déjà établies par l'auteur.
 */

const pending = (notes?: string[]): PowerText => ({ text: null, implemented: false, notes });

export const FAMILIES: Family[] = [
  {
    id: 'crepuscule', name: 'Maisons du Crépuscule', kind: 'Vampires', color: '#8e2a45',
    talent: pending([
      'Donne 2 prestige lorsqu’on bâtit une carte dont le coût imprimé est d’au moins 4, même si des réductions ont diminué le prix payé.',
    ]),
  },
  { id: 'ondrins', name: 'Ondrins', kind: 'Créatures du lac', color: '#2a7a8e', talent: pending() },
  {
    id: 'nevarns', name: 'Névarns', kind: 'Créatures des neiges', color: '#7d9cc0',
    talent: pending(['Intervient au Grand Gel, après le versement des cinq éclats de début de saison.']),
  },
  { id: 'lune-rousse', name: 'Meutes de Lune-Rousse', kind: 'Loups-garous', color: '#b0562a', talent: pending() },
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

const NOTES: Record<string, string[]> = {
  Orion: ['Vérifie sa réserve avant le versement des cinq éclats de début de saison.'],
  Tilio: ['Lorsqu’il utilise sa capacité, voit les cartes et actions annoncées par les autres avant de révéler son propre choix.'],
  Nox: ['Peut échanger sa dernière carte de main avant la résolution des menaces.'],
  Vesper: [
    'Le déplacement est résolu avant les autres pouvoirs de fin de saison, dont celui de Mora.',
    'Recalculer la protection de base de la carte déplacée selon son nouveau lieu ; conserver les bonus déjà appliqués.',
  ],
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
    image: `cartes/personnages/${family.id}/${slugify(name)}.png`,
    power: pending(NOTES[name]),
  })),
);

/** Chemin de l'illustration du talent de famille (si vous avez une carte dédiée). */
export const familyTalentImage = (familyId: string) => `cartes/personnages/${familyId}/talent.png`;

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
export function powersModeAvailable(): boolean {
  const families = new Set(
    CHARACTERS.filter((c) => c.power.implemented && getFamily(c.familyId).talent.implemented).map((c) => c.familyId),
  );
  return families.size >= 3;
}
