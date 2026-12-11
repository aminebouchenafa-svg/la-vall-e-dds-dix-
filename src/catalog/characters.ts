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
    talent: card('Talent de famille', 'Quand tu engages une carte, tu peux lui donner le symbole du lieu choisi.', [
      'Permet de traiter le symbole du renfort comme identique au lieu choisi pour cet engagement.',
    ]),
  },
  { id: 'gardiens', name: 'Gardiens du Gué', kind: 'Humains', color: '#3f7a3a',
    talent: card('Talent de famille', 'Quand tu bâtis au Gué, gagne 2 éclats après avoir payé.'),
  },
  { id: 'ronces', name: 'Cercle des Ronces', kind: 'Sorciers', color: '#5e7a24',
    talent: card('Talent de famille', 'Quand tu construis un bâtiment de la Forêt, gagne 2 prestige.'),
  },
  {
    id: 'veilleurs', name: 'Veilleurs sans Ombre', kind: 'Fantômes', color: '#7a8a96',
    talent: card('Talent de famille', 'En fin de partie, gagne 1 prestige par lieu différent que tu as contribué à sauver, jusqu’à 3.', [
      'Les Berges sauvées deux fois comptent comme un seul lieu distinct.',
      'Seul moment possible et toujours favorable : appliqué automatiquement.',
    ]),
  },
  { id: 'terre-cendre', name: 'Revenants de Terre-Cendre', kind: 'Morts-vivants', color: '#5a4a3e',
    talent: card('Talent de famille', 'Quand tu échanges une carte, gagne aussi autant de prestige que son revenu imprimé, au minimum 1.'),
  },
  { id: 'tailleurs', name: 'Tailleurs de Roc', kind: 'Orcs', color: '#8a6a2e',
    talent: card('Talent de famille', 'Quand tu bâtis un bâtiment de coût imprimé 4 ou plus, paie 2 éclats de moins.'),
  },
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
  // Astromants
  Sélian: card('Atlas des bâtisseurs', 'Quand ta cité atteint 3 symboles de bâtiment différents, gagne 2 prestige.'),
  Éris: card('Alignement parfait', 'Si un lieu où tu as engagé une carte est sauvé avec exactement le seuil requis, gagne 2 prestige.'),
  Orion: card('Prévision céleste', 'Avant de recevoir tes éclats de saison, si tu en as 0, gagne 3 éclats.', [
    'Orion vérifie sa réserve avant le versement des cinq éclats de début de saison.',
    'Toujours favorable : appliqué automatiquement dès que la condition est remplie.',
  ]),
  Véga: card('Orbite solitaire', 'Si tu engages une carte sur un lieu où toi seul as déjà engagé une carte, gagne 1 prestige.'),
  // Gardiens du Gué
  Oren: card('Plan réutilisé', 'Quand tu bâtis un bâtiment dont tu possèdes déjà un exemplaire, paie 2 éclats de moins.'),
  Maëlle: card('Garde du Gué', 'Quand tu engages une carte du Gué au Gué, gagne 1 éclat et 1 prestige.'),
  Tilio: card('Dernière course', 'Au dernier tour d’une saison, tu peux choisir ta carte après les révélations des autres joueurs.', [
    'Lorsqu’il utilise sa capacité, Tilio voit les cartes et actions annoncées par les autres avant de révéler son propre choix.',
  ]),
  Sabine: card('Bonne affaire', 'Quand tu bâtis un bâtiment qui rapporte 2 éclats à sa construction, gagne aussi 2 prestige.'),
  // Cercle des Ronces
  Aubépine: card('Infusion de racines', 'Quand tu engages une carte portant le symbole Forêt, gagne 2 éclats si ta cité compte déjà deux bâtiments.'),
  Mora: card('Haie enchantée', 'Avant de résoudre la menace en Forêt, ajoute 1 protection à chacune de tes cartes qui y sont engagées, au maximum à deux cartes.', [
    'Résolu après le déplacement de Vesper.',
  ]),
  Pim: card('Lueurs de secours', 'Si tu engages une carte dans un lieu où aucune carte n’a encore été engagée, gagne 1 éclat et 1 prestige.'),
  Iris: card('Miroir de rosée', 'Quand tu échanges une carte, gagne 2 prestige si son symbole correspond au dernier bâtiment que tu as construit.'),
  // Veilleurs sans Ombre
  Éloane: card('Vitraux du lac', 'Quand tu bâtis dans les Ruines, gagne 1 prestige par bâtiment des Berges dans ta cité, jusqu’à 3.'),
  Serein: card('Vigile partagée', 'Si tu partages la majorité sur un lieu sauvé, gagne 2 prestige.'),
  Lume: card('Inventaire des ombres', 'Quand tu échanges une carte, gagne 1 éclat par bâtiment du même symbole dans ta cité, jusqu’à 3.'),
  Murmure: card('Écho des Ruines', 'Avant de résoudre la menace aux Ruines, gagne 1 éclat par carte que tes rivaux y ont engagée, jusqu’à 3.'),
  // Revenants de Terre-Cendre
  Brann: card('Mosaïque rapiécée', 'Quand tu bâtis dans les Ruines, gagne 2 éclats si tu as échangé une carte au tour précédent.', [
    'Interprétation : « tour précédent » = tour juste avant, dans la même saison (impossible au premier tour d’une saison). À confirmer.',
  ]),
  Dalia: card('Jardin de cendre', 'Quand tu engages une carte aux Ruines, gagne 2 prestige si tu n’as encore bâti aucun bâtiment des Ruines.'),
  Sépia: card('Lanterne des oubliés', 'Sur un lieu sauvé où tu n’as pas la majorité, gagne 1 prestige par carte que tu y as engagée, jusqu’à 2.'),
  Nox: card('Seconde fouille', 'Après ton dernier tour d’une saison, si ta carte restante coûte 4 ou plus, tu peux l’échanger au lieu de l’écarter.', [
    'L’échange a lieu avant la résolution des menaces (+2 éclats ; le talent de famille peut s’y ajouter).',
  ]),
  // Tailleurs de Roc
  Grum: card('Ouvrage monumental', 'Si tu paies au moins 4 éclats pour bâtir un bâtiment, gagne 3 prestige.', [
    'Le prix réellement payé (après chaînage et réductions) doit être d’au moins 4.',
  ]),
  Marn: card('Pierre de barrage', 'Quand tu engages une carte de coût imprimé 4 ou plus, ajoute 1 protection et gagne 1 prestige.'),
  Torg: card('Veine des Brumes', 'Au début des Brumes, gagne 1 prestige par bâtiment de coût imprimé 3 ou plus dans ta cité, jusqu’à 3.', [
    'Seul moment possible et toujours favorable : appliqué automatiquement.',
  ]),
  Barka: card('Rivet de renfort', 'Quand tu bâtis un bâtiment, tu peux payer 1 éclat pour ajouter 2 protections à une de tes cartes déjà engagées.', [
    'L’éclat payé s’ajoute au prix de la construction.',
  ]),
  Tessa: card('Feu de meute', 'En fin de saison, gagne 2 prestige si tu as construit un bâtiment de la Forêt et engagé une carte en Forêt cette saison.'),
};

const NOTES: Record<string, string[]> = {};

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
