import type { LieuCard, LieuId, SeasonInfo } from './types';

export const LIEUX: Record<LieuId, LieuCard> = {
  gue: { id: 'gue', name: 'Le Gué', image: 'cartes/lieux/gue.webp' },
  berges: { id: 'berges', name: 'Les Berges', image: 'cartes/lieux/berges.webp' },
  foret: { id: 'foret', name: 'La Forêt', image: 'cartes/lieux/foret.webp' },
  ruines: { id: 'ruines', name: 'Les Ruines', image: 'cartes/lieux/ruines.webp' },
  col: { id: 'col', name: 'Le Col', image: 'cartes/lieux/col.webp' },
};

/** Nom court utilisé sur les boutons (« Protéger le Gué »). */
export const LIEU_SHORT: Record<LieuId, string> = {
  gue: 'Gué',
  berges: 'Berges',
  foret: 'Forêt',
  ruines: 'Ruines',
  col: 'Col',
};

export const SEASONS: [SeasonInfo, SeasonInfo, SeasonInfo] = [
  { index: 0, id: 'degel', name: 'Dégel', numeral: 'I', lieux: ['gue', 'berges'], pass: 'gauche' },
  { index: 1, id: 'brumes', name: 'Brumes', numeral: 'II', lieux: ['foret', 'ruines'], pass: 'droite' },
  { index: 2, id: 'grand-gel', name: 'Grand Gel', numeral: 'III', lieux: ['col', 'berges'], pass: 'gauche' },
];
