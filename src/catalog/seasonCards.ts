import type { SeasonCardTemplate } from './types';

/**
 * Les 15 modèles de cartes Saison (section 7 des règles).
 * Coût et revenu en éclats. Le revenu est versé une fois, après la construction.
 * Pour remplacer une carte provisoire par l'illustration, déposez le fichier au chemin `image`.
 */
export const SEASON_CARDS: SeasonCardTemplate[] = [
  // I · Dégel
  { id: 'degel-balise-des-eaux-basses', name: 'Balise des eaux basses', season: 0, symbol: 'berges', cost: 1, prestige: 1, income: 2, image: 'cartes/saisons/degel-balise-des-eaux-basses.webp' },
  { id: 'degel-pont-des-trois-arches', name: 'Pont des trois arches', season: 0, symbol: 'gue', cost: 3, prestige: 3, income: 0, image: 'cartes/saisons/degel-pont-des-trois-arches.webp' },
  { id: 'degel-jardin-des-ronces', name: 'Jardin des ronces', season: 0, symbol: 'foret', cost: 2, prestige: 2, income: 1, image: 'cartes/saisons/degel-jardin-des-ronces.webp' },
  { id: 'degel-crypte-aux-lanternes', name: 'Crypte aux lanternes', season: 0, symbol: 'ruines', cost: 3, prestige: 4, income: 0, image: 'cartes/saisons/degel-crypte-aux-lanternes.webp' },
  { id: 'degel-refuge-des-cretes', name: 'Refuge des crêtes', season: 0, symbol: 'col', cost: 2, prestige: 2, income: 0, image: 'cartes/saisons/degel-refuge-des-cretes.webp' },
  // II · Brumes
  { id: 'brumes-halle-des-passeurs', name: 'Halle des passeurs', season: 1, symbol: 'gue', cost: 2, prestige: 2, income: 2, image: 'cartes/saisons/brumes-halle-des-passeurs.webp' },
  { id: 'brumes-serre-des-feux-follets', name: 'Serre des feux follets', season: 1, symbol: 'foret', cost: 2, prestige: 3, income: 1, image: 'cartes/saisons/brumes-serre-des-feux-follets.webp' },
  { id: 'brumes-beffroi-sans-ombre', name: 'Beffroi sans ombre', season: 1, symbol: 'ruines', cost: 4, prestige: 5, income: 0, image: 'cartes/saisons/brumes-beffroi-sans-ombre.webp' },
  { id: 'brumes-observatoire-des-brumes', name: 'Observatoire des brumes', season: 1, symbol: 'col', cost: 3, prestige: 4, income: 0, image: 'cartes/saisons/brumes-observatoire-des-brumes.webp' },
  { id: 'brumes-chantier-des-ondrins', name: 'Chantier des Ondrins', season: 1, symbol: 'berges', cost: 3, prestige: 3, income: 2, image: 'cartes/saisons/brumes-chantier-des-ondrins.webp' },
  // III · Grand Gel
  { id: 'gel-clocher-du-grand-gel', name: 'Clocher du Grand Gel', season: 2, symbol: 'gue', cost: 4, prestige: 6, income: 0, image: 'cartes/saisons/gel-clocher-du-grand-gel.webp' },
  { id: 'gel-halle-des-arbres-anciens', name: 'Halle des arbres anciens', season: 2, symbol: 'foret', cost: 3, prestige: 4, income: 1, image: 'cartes/saisons/gel-halle-des-arbres-anciens.webp' },
  { id: 'gel-chateau-des-mille-fenetres', name: 'Château des mille fenêtres', season: 2, symbol: 'ruines', cost: 5, prestige: 7, income: 0, image: 'cartes/saisons/gel-chateau-des-mille-fenetres.webp' },
  { id: 'gel-forteresse-des-nevarns', name: 'Forteresse des Névarns', season: 2, symbol: 'col', cost: 4, prestige: 6, income: 0, image: 'cartes/saisons/gel-forteresse-des-nevarns.webp' },
  { id: 'gel-digue-de-cristal', name: 'Digue de cristal', season: 2, symbol: 'berges', cost: 3, prestige: 4, income: 0, image: 'cartes/saisons/gel-digue-de-cristal.webp' },
];

const BY_ID = new Map(SEASON_CARDS.map((c) => [c.id, c]));

export function getSeasonCard(id: string): SeasonCardTemplate {
  const card = BY_ID.get(id);
  if (!card) throw new Error(`Carte Saison inconnue : ${id}`);
  return card;
}
