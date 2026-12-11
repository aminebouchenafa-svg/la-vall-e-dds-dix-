import { describe, expect, it } from 'vitest';
import { CHARACTERS, isPlayableWithPowers } from '../src/catalog/characters';
import { getSeasonCard } from '../src/catalog/seasonCards';
import type { LieuId, SeasonIndex } from '../src/catalog/types';
import {
  availableCharacters,
  chooseCharacter,
  continueAfterReveal,
  continueAfterSeasonEnd,
  createGame,
  currentDrafter,
  decidePreThreat,
  getPlayer,
  preThreatOptions,
  previewChoice,
  resolveTurn,
  seasonEndOptions,
  startTurns,
  submitChoice,
  useSeasonEndPower,
  validateChoice,
  type NewPlayer,
} from '../src/game/engine';
import { autoPlay } from '../src/game/controller';
import { decideVesper } from '../src/game/bots';
import type { ActionType, Choice, GameState } from '../src/game/types';

const PLAYERS: NewPlayer[] = [
  { name: 'Vous', isHuman: true, color: '#e0a526', emblem: '☀' },
  { name: 'Adversaire 1', isHuman: false, color: '#3a8fd1', emblem: '◆' },
  { name: 'Adversaire 2', isHuman: false, color: '#c4455a', emblem: '▲' },
];

/** Partie avec pouvoirs : j1, j2, j3 jouent les personnages donnés. Début du tour 1 du Dégel. */
function game(chars: [string, string, string], seed = 11): GameState {
  let s = createGame(PLAYERS, seed, 'pouvoirs');
  const want: Record<string, string> = { j1: chars[0], j2: chars[1], j3: chars[2] };
  while (s.phase === 'draft') {
    const id = currentDrafter(s)!;
    s = chooseCharacter(s, id, want[id]);
  }
  return startTurns(s);
}

function hand(s: GameState, pid: string, tpls: string[]) {
  getPlayer(s, pid).hand = tpls.map((t, i) => ({ uid: `${t}#t${i}${pid}`, templateId: t }));
}

const uidOf = (s: GameState, pid: string, tpl: string) => getPlayer(s, pid).hand.find((c) => c.templateId === tpl)!.uid;

/** Joue un tour : j1 fait `choice`, les autres échangent leur première carte. */
function turn(s: GameState, tpl: string, action: ActionType, extra: Partial<Choice> = {}): GameState {
  s = submitChoice(s, 'j1', { cardUid: uidOf(s, 'j1', tpl), action, ...extra });
  for (const id of ['j2', 'j3']) s = submitChoice(s, id, { cardUid: getPlayer(s, id).hand[0].uid, action: 'echanger' });
  return resolveTurn(s);
}

const powerPrestige = (s: GameState, pid: string) =>
  getPlayer(s, pid).prestigeLog.filter((e) => e.source === 'pouvoir').reduce((a, e) => a + e.amount, 0);

/** Place la partie à une saison donnée, sans renforts, avec 10 éclats pour j1. */
function atSeason(s: GameState, season: SeasonIndex, lieux: [LieuId, LieuId]) {
  s.season = season;
  s.lieux = lieux.map((id) => ({ id, reinforcements: [] }));
  getPlayer(s, 'j1').eclats = 10;
}

describe('mode avec pouvoirs : choix des personnages', () => {
  it('ne propose que les personnages dont pouvoir et talent sont complets', () => {
    const playable = CHARACTERS.filter(isPlayableWithPowers);
    // Huit familles reçues ; Revenants de Terre-Cendre et Tailleurs de Roc restent à fournir.
    expect(playable).toHaveLength(32);
    expect(new Set(CHARACTERS.filter((c) => !isPlayableWithPowers(c)).map((c) => c.familyId))).toEqual(new Set(['terre-cendre', 'tailleurs']));
    const s = createGame(PLAYERS, 1, 'pouvoirs');
    expect(availableCharacters(s)).toHaveLength(32);
    expect(() => chooseCharacter(s, currentDrafter(s)!, 'nox')).toThrow(/pas encore jouable/);
  });

  it('en mode découverte, aucun pouvoir ne peut être utilisé', () => {
    let s = createGame(PLAYERS, 1, 'decouverte');
    const want: Record<string, string> = { j1: 'ysandre', j2: 'miro', j3: 'bram' };
    while (s.phase === 'draft') s = chooseCharacter(s, currentDrafter(s)!, want[currentDrafter(s)!]);
    s = startTurns(s);
    hand(s, 'j1', ['degel-crypte-aux-lanternes']);
    expect(validateChoice(s, 'j1', { cardUid: uidOf(s, 'j1', 'degel-crypte-aux-lanternes'), action: 'batir', usePower: true })).toMatch(/pouvoir/);
  });
});

describe('Maisons du Crépuscule', () => {
  it('Ysandre — Plan secret : −1 éclat, +1 prestige sur une carte Ruines, une seule fois', () => {
    let s = game(['ysandre', 'miro', 'bram']);
    hand(s, 'j1', ['degel-crypte-aux-lanternes', 'degel-crypte-aux-lanternes', 'degel-pont-des-trois-arches']);
    const p = previewChoice(s, 'j1', { cardUid: uidOf(s, 'j1', 'degel-crypte-aux-lanternes'), action: 'batir', usePower: true });
    expect(p.cost).toMatchObject({ printed: 3, powers: 1, price: 2 });
    expect(p.prestige).toBe(1);
    s = turn(s, 'degel-crypte-aux-lanternes', 'batir', { usePower: true });
    expect(getPlayer(s, 'j1').eclats).toBe(3);
    expect(powerPrestige(s, 'j1')).toBe(1);
    expect(getPlayer(s, 'j1').powers).toEqual({ personnageUsed: true, talentUsed: false });
    s = continueAfterReveal(s);
    hand(s, 'j1', ['degel-crypte-aux-lanternes', 'degel-pont-des-trois-arches']);
    expect(validateChoice(s, 'j1', { cardUid: uidOf(s, 'j1', 'degel-crypte-aux-lanternes'), action: 'batir', usePower: true })).toMatch(/pouvoir/);
  });

  it('Ysandre sur une carte hors Ruines : −1 éclat sans prestige', () => {
    const s = game(['ysandre', 'miro', 'bram']);
    hand(s, 'j1', ['degel-pont-des-trois-arches']);
    const p = previewChoice(s, 'j1', { cardUid: uidOf(s, 'j1', 'degel-pont-des-trois-arches'), action: 'batir', usePower: true });
    expect(p).toMatchObject({ prestige: 0, cost: { price: 2 } });
  });

  it('Talent vampire : coût IMPRIMÉ 4+, même si le prix payé est réduit ; cumulable avec le pouvoir', () => {
    let s = game(['ysandre', 'miro', 'bram']);
    atSeason(s, 2, ['col', 'berges']);
    getPlayer(s, 'j1').city.push({ uid: 'x', templateId: 'degel-pont-des-trois-arches', season: 0, pricePaid: 3 });
    hand(s, 'j1', ['gel-clocher-du-grand-gel', 'gel-digue-de-cristal']);
    // Clocher : imprimé 4, chaînage Gué −1, Plan secret −1 → 2 éclats payés, +2 prestige du talent.
    const choice = { usePower: true, useTalent: true };
    expect(previewChoice(s, 'j1', { cardUid: uidOf(s, 'j1', 'gel-clocher-du-grand-gel'), action: 'batir', ...choice })).toMatchObject({ cost: { printed: 4, chain: 1, powers: 1, price: 2 }, prestige: 2 });
    expect(validateChoice(s, 'j1', { cardUid: uidOf(s, 'j1', 'gel-digue-de-cristal'), action: 'batir', useTalent: true })).toMatch(/talent/);
    s = turn(s, 'gel-clocher-du-grand-gel', 'batir', choice);
    expect(getPlayer(s, 'j1').eclats).toBe(8);
    expect(powerPrestige(s, 'j1')).toBe(2);
    expect(getPlayer(s, 'j1').powers).toEqual({ personnageUsed: true, talentUsed: true });
    expect(s.lastReveal!.find((r) => r.playerId === 'j1')!.effects).toHaveLength(2);
  });

  it('Liora — Course des clochers : +2 éclats si le symbole diffère du lieu', () => {
    let s = game(['liora', 'miro', 'bram']);
    hand(s, 'j1', ['degel-jardin-des-ronces', 'degel-pont-des-trois-arches']);
    expect(validateChoice(s, 'j1', { cardUid: uidOf(s, 'j1', 'degel-pont-des-trois-arches'), action: 'proteger', lieu: 'gue', usePower: true })).toMatch(/pouvoir/);
    s = turn(s, 'degel-jardin-des-ronces', 'proteger', { lieu: 'gue', usePower: true });
    expect(getPlayer(s, 'j1').eclats).toBe(7);
    expect(s.lieux[0].reinforcements[0].protection).toBe(1);
  });

  it('Marza — Taille du rubis : 3 prestige au lieu des 2 éclats', () => {
    let s = game(['marza', 'miro', 'bram']);
    hand(s, 'j1', ['degel-refuge-des-cretes']);
    s = turn(s, 'degel-refuge-des-cretes', 'echanger', { usePower: true });
    expect(getPlayer(s, 'j1').eclats).toBe(5);
    expect(powerPrestige(s, 'j1')).toBe(3);
  });

  it('Vesper — Renfort de nuit : déplacement avant résolution, base recalculée, bonus conservés', () => {
    let s = game(['vesper', 'miro', 'bram']);
    // Fin du 4e tour simulée : renforts posés, une carte en main chacun.
    s.turn = 4;
    s.phase = 'reveal';
    for (const p of s.players) p.hand = [p.hand[0]];
    const gue = s.lieux.find((l) => l.id === 'gue')!;
    const berges = s.lieux.find((l) => l.id === 'berges')!;
    gue.reinforcements.push({ uid: 'g1', templateId: 'degel-pont-des-trois-arches', ownerId: 'j2', lieu: 'gue', base: 2, bonus: 0, protection: 2, turn: 1 });
    // Carte Gué de Vesper aux Berges : 1 de base + 1 de bonus (déjà appliqué).
    berges.reinforcements.push({ uid: 'v1', templateId: 'degel-pont-des-trois-arches', ownerId: 'j1', lieu: 'berges', base: 1, bonus: 1, protection: 2, turn: 2 });
    s = continueAfterReveal(s);
    expect(s.phase).toBe('preThreat');
    expect(s.pendingPreThreat).toEqual(['j1']);
    expect(preThreatOptions(s, 'j1')).toEqual([expect.objectContaining({ id: 'vesper:v1', uid: 'v1', from: 'berges', to: 'gue', before: 2, after: 3 })]);
    s = decidePreThreat(s, 'j1', 'vesper:v1');
    expect(s.phase).toBe('seasonEnd');
    const gueResult = s.seasonResults[0].lieux.find((l) => l.lieu === 'gue')!;
    // Gué : 2 (j2) + 2 de base recalculée + 1 de bonus = 5 ≥ 4, sauvé ; Vesper majoritaire.
    expect(gueResult).toMatchObject({ total: 5, saved: true, majority: ['j1'] });
    expect(getPlayer(s, 'j1').powers.personnageUsed).toBe(true);
    expect(s.notices[0]).toMatch(/Renfort de nuit/);
  });

  it('Vesper peut passer : rien ne bouge et le pouvoir reste disponible', () => {
    let s = game(['vesper', 'miro', 'bram']);
    s.turn = 4;
    s.phase = 'reveal';
    for (const p of s.players) p.hand = [p.hand[0]];
    s.lieux[0].reinforcements.push({ uid: 'v1', templateId: 'degel-pont-des-trois-arches', ownerId: 'j1', lieu: 'gue', base: 2, bonus: 0, protection: 2, turn: 2 });
    s = decidePreThreat(continueAfterReveal(s), 'j1', null);
    expect(s.seasonResults[0].lieux[0].total).toBe(2);
    expect(getPlayer(s, 'j1').powers.personnageUsed).toBe(false);
  });
});

describe('Ondrins', () => {
  it('Talent : +1 protection aux Berges ; Néréis — Signal d’urgence hors des Berges (paie 1 éclat, +2)', () => {
    let s = game(['nereis', 'marza', 'bram']);
    hand(s, 'j1', ['degel-balise-des-eaux-basses', 'degel-jardin-des-ronces']);
    expect(validateChoice(s, 'j1', { cardUid: uidOf(s, 'j1', 'degel-balise-des-eaux-basses'), action: 'proteger', lieu: 'berges', usePower: true })).toMatch(/pouvoir/);
    expect(validateChoice(s, 'j1', { cardUid: uidOf(s, 'j1', 'degel-jardin-des-ronces'), action: 'proteger', lieu: 'gue', useTalent: true })).toMatch(/talent/);
    s = turn(s, 'degel-balise-des-eaux-basses', 'proteger', { lieu: 'berges', useTalent: true });
    expect(s.lieux.find((l) => l.id === 'berges')!.reinforcements[0]).toMatchObject({ base: 2, bonus: 1, protection: 3 });
    s = continueAfterReveal(s);
    hand(s, 'j1', ['degel-jardin-des-ronces', 'degel-jardin-des-ronces']);
    s = turn(s, 'degel-jardin-des-ronces', 'proteger', { lieu: 'gue', usePower: true });
    expect(s.lieux.find((l) => l.id === 'gue')!.reinforcements[0]).toMatchObject({ base: 1, bonus: 2, protection: 3 });
    expect(getPlayer(s, 'j1').eclats).toBe(4);
    expect(getPlayer(s, 'j1').powers).toEqual({ personnageUsed: true, talentUsed: true });
  });

  it('Néréis ne peut pas payer sans éclat', () => {
    const s = game(['nereis', 'marza', 'bram']);
    getPlayer(s, 'j1').eclats = 0;
    hand(s, 'j1', ['degel-jardin-des-ronces']);
    expect(validateChoice(s, 'j1', { cardUid: uidOf(s, 'j1', 'degel-jardin-des-ronces'), action: 'proteger', lieu: 'gue', usePower: true })).toMatch(/pouvoir/);
  });

  it('Ondelle — Pêche aux éclats : 4 éclats en échangeant une carte des Berges', () => {
    let s = game(['ondelle', 'marza', 'bram']);
    hand(s, 'j1', ['degel-balise-des-eaux-basses', 'degel-jardin-des-ronces']);
    expect(validateChoice(s, 'j1', { cardUid: uidOf(s, 'j1', 'degel-jardin-des-ronces'), action: 'echanger', usePower: true })).toMatch(/pouvoir/);
    s = turn(s, 'degel-balise-des-eaux-basses', 'echanger', { usePower: true });
    expect(getPlayer(s, 'j1').eclats).toBe(9);
  });

  it('Corail — Calcaire vivant : +2 éclats en bâtissant aux Berges avec déjà un bâtiment d’un autre lieu', () => {
    let s = game(['corail', 'marza', 'bram']);
    hand(s, 'j1', ['degel-balise-des-eaux-basses', 'degel-jardin-des-ronces']);
    expect(validateChoice(s, 'j1', { cardUid: uidOf(s, 'j1', 'degel-balise-des-eaux-basses'), action: 'batir', usePower: true })).toMatch(/pouvoir/);
    getPlayer(s, 'j1').city.push({ uid: 'x', templateId: 'degel-jardin-des-ronces', season: 0, pricePaid: 2 });
    s = turn(s, 'degel-balise-des-eaux-basses', 'batir', { usePower: true });
    // 5 − 1 (coût) + 2 (revenu) + 2 (pouvoir).
    expect(getPlayer(s, 'j1').eclats).toBe(8);
  });

  it('Miro — Traversée des deux rives : +2 prestige avec une carte sur chaque lieu', () => {
    let s = game(['miro', 'marza', 'bram']);
    s.turn = 4;
    s.phase = 'reveal';
    for (const p of s.players) p.hand = [p.hand[0]];
    s.lieux[0].reinforcements.push({ uid: 'a', templateId: 'degel-pont-des-trois-arches', ownerId: 'j1', lieu: 'gue', base: 2, bonus: 0, protection: 2, turn: 1 });
    s = continueAfterReveal(s);
    expect(seasonEndOptions(s, 'j1')).toEqual([]);
    s = continueAfterSeasonEnd(s);
    s = startTurns(s);
    s.turn = 4;
    s.phase = 'reveal';
    for (const p of s.players) p.hand = [p.hand[0]];
    s.lieux[0].reinforcements.push({ uid: 'b', templateId: 'brumes-halle-des-passeurs', ownerId: 'j1', lieu: 'foret', base: 1, bonus: 0, protection: 1, turn: 1 });
    s.lieux[1].reinforcements.push({ uid: 'c', templateId: 'brumes-halle-des-passeurs', ownerId: 'j1', lieu: 'ruines', base: 1, bonus: 0, protection: 1, turn: 2 });
    s = continueAfterReveal(s);
    expect(seasonEndOptions(s, 'j1').map((o) => o.id)).toEqual(['miro']);
    s = useSeasonEndPower(s, 'j1', 'miro');
    expect(powerPrestige(s, 'j1')).toBe(2);
    expect(seasonEndOptions(s, 'j1')).toEqual([]);
    expect(() => useSeasonEndPower(s, 'j1', 'miro')).toThrow();
  });
});

describe('Névarns', () => {
  it('Talent : +3 éclats au début du Grand Gel, après les 5 éclats, une seule fois', () => {
    let s = game(['solveig', 'marza', 'miro']);
    for (let season = 0; season < 2; season++) {
      s.turn = 4;
      s.phase = 'reveal';
      for (const p of s.players) p.hand = [p.hand[0]];
      s = continueAfterReveal(s);
      const before = getPlayer(s, 'j1').eclats;
      s = continueAfterSeasonEnd(s);
      expect(getPlayer(s, 'j1').eclats).toBe(before + (season === 1 ? 8 : 5));
      expect(getPlayer(s, 'j2').eclats).toBeGreaterThan(0);
      if (season === 0) s = startTurns(s);
    }
    expect(getPlayer(s, 'j1').powers.talentUsed).toBe(true);
    expect(s.notices[0]).toMatch(/Névarns/);
  });

  it('Solveig — Glace sculptée : payer 1 de plus au Col pour 3 prestige', () => {
    let s = game(['solveig', 'marza', 'miro']);
    hand(s, 'j1', ['degel-refuge-des-cretes', 'degel-pont-des-trois-arches']);
    getPlayer(s, 'j1').eclats = 2;
    expect(validateChoice(s, 'j1', { cardUid: uidOf(s, 'j1', 'degel-refuge-des-cretes'), action: 'batir', usePower: true })).toMatch(/3 éclats/);
    getPlayer(s, 'j1').eclats = 3;
    s = turn(s, 'degel-refuge-des-cretes', 'batir', { usePower: true });
    expect(getPlayer(s, 'j1').eclats).toBe(0);
    expect(powerPrestige(s, 'j1')).toBe(3);
  });

  function endSeasonWith(chars: [string, string, string], season: SeasonIndex, setup: (s: GameState) => void) {
    let s = game(chars);
    const lieux: [LieuId, LieuId][] = [['gue', 'berges'], ['foret', 'ruines'], ['col', 'berges']];
    atSeason(s, season, lieux[season]);
    s.turn = 4;
    s.phase = 'reveal';
    for (const p of s.players) p.hand = [p.hand[0]];
    setup(s);
    return continueAfterReveal(s);
  }
  const R = (uid: string, owner: string, lieu: LieuId, protection: number, tpl = 'degel-pont-des-trois-arches') =>
    ({ uid, templateId: tpl, ownerId: owner, lieu, base: protection, bonus: 0, protection, turn: 1 });

  it('Skarn — Dernier refuge : +2 prestige si le Col n’est pas sauvé et qu’il y a engagé une carte', () => {
    let s = endSeasonWith(['skarn', 'marza', 'miro'], 2, (st) => st.lieux[0].reinforcements.push(R('a', 'j1', 'col', 1)));
    expect(seasonEndOptions(s, 'j1').map((o) => o.id)).toEqual(['skarn']);
    s = useSeasonEndPower(s, 'j1', 'skarn');
    expect(powerPrestige(s, 'j1')).toBe(2);
    const saved = endSeasonWith(['skarn', 'marza', 'miro'], 2, (st) => st.lieux[0].reinforcements.push(R('a', 'j1', 'col', 2), R('b', 'j2', 'col', 2)));
    expect(seasonEndOptions(saved, 'j1')).toEqual([]);
  });

  it('Nivelle — Piste oubliée : dernière carte écartée au symbole Col', () => {
    let s = endSeasonWith(['nivelle', 'marza', 'miro'], 0, (st) => hand(st, 'j1', ['degel-refuge-des-cretes']));
    expect(seasonEndOptions(s, 'j1').map((o) => o.id)).toEqual(['nivelle']);
    const before = getPlayer(s, 'j1').eclats;
    s = useSeasonEndPower(s, 'j1', 'nivelle');
    expect(getPlayer(s, 'j1').eclats).toBe(before + 1);
    expect(powerPrestige(s, 'j1')).toBe(1);
    const other = endSeasonWith(['nivelle', 'marza', 'miro'], 0, (st) => hand(st, 'j1', ['degel-pont-des-trois-arches']));
    expect(seasonEndOptions(other, 'j1')).toEqual([]);
  });

  it('Bram — Feu de veille : 1 éclat par carte engagée sur un lieu sauvé, 3 au maximum', () => {
    let s = endSeasonWith(['bram', 'marza', 'miro'], 0, (st) => {
      st.lieux[0].reinforcements.push(R('a', 'j1', 'gue', 1), R('b', 'j1', 'gue', 1), R('c', 'j1', 'gue', 1), R('d', 'j1', 'gue', 1));
      st.lieux[1].reinforcements.push(R('e', 'j1', 'berges', 1));
    });
    expect(seasonEndOptions(s, 'j1')).toEqual([expect.objectContaining({ id: 'bram:gue', eclats: 3 })]);
    const before = getPlayer(s, 'j1').eclats;
    s = useSeasonEndPower(s, 'j1', 'bram:gue');
    expect(getPlayer(s, 'j1').eclats).toBe(before + 3);
    expect(seasonEndOptions(s, 'j1')).toEqual([]);
  });
});

describe('Meutes de Lune-Rousse', () => {
  it('Asha au premier tour + talent sur la première carte engagée : +2 protections et +1 éclat', () => {
    let s = game(['asha', 'marza', 'miro']);
    hand(s, 'j1', ['degel-pont-des-trois-arches', 'degel-pont-des-trois-arches']);
    s = turn(s, 'degel-pont-des-trois-arches', 'proteger', { lieu: 'gue', usePower: true, useTalent: true });
    expect(s.lieux[0].reinforcements[0]).toMatchObject({ base: 2, bonus: 2, protection: 4 });
    expect(getPlayer(s, 'j1').eclats).toBe(6);
    s = continueAfterReveal(s);
    expect(s.turn).toBe(2);
    hand(s, 'j1', ['degel-pont-des-trois-arches', 'degel-pont-des-trois-arches']);
    // Déjà utilisés : ni pouvoir ni talent.
    expect(validateChoice(s, 'j1', { cardUid: getPlayer(s, 'j1').hand[0].uid, action: 'proteger', lieu: 'gue', usePower: true })).toMatch(/pouvoir/);
  });

  it('Talent Lune-Rousse : seulement pour la première carte engagée de la saison', () => {
    let s = game(['sylv', 'marza', 'miro']);
    hand(s, 'j1', ['degel-pont-des-trois-arches', 'degel-pont-des-trois-arches']);
    s = turn(s, 'degel-pont-des-trois-arches', 'proteger', { lieu: 'gue' });
    s = continueAfterReveal(s);
    hand(s, 'j1', ['degel-pont-des-trois-arches', 'degel-pont-des-trois-arches']);
    expect(validateChoice(s, 'j1', { cardUid: getPlayer(s, 'j1').hand[0].uid, action: 'proteger', lieu: 'gue', useTalent: true })).toMatch(/talent/);
  });

  it('Rokhan — Poutre de secours : +2 prestige en bâtissant après avoir déjà engagé cette saison', () => {
    let s = game(['rokhan', 'marza', 'miro']);
    hand(s, 'j1', ['degel-refuge-des-cretes', 'degel-pont-des-trois-arches']);
    expect(validateChoice(s, 'j1', { cardUid: uidOf(s, 'j1', 'degel-refuge-des-cretes'), action: 'batir', usePower: true })).toMatch(/pouvoir/);
    s = turn(s, 'degel-pont-des-trois-arches', 'proteger', { lieu: 'gue' });
    s = continueAfterReveal(s);
    hand(s, 'j1', ['degel-refuge-des-cretes', 'degel-jardin-des-ronces']);
    s = turn(s, 'degel-refuge-des-cretes', 'batir', { usePower: true });
    expect(powerPrestige(s, 'j1')).toBe(2);
  });

  it('Sylv — Piste du lendemain : échanger une carte Forêt donne 3 éclats et 1 prestige', () => {
    let s = game(['sylv', 'marza', 'miro']);
    hand(s, 'j1', ['degel-jardin-des-ronces']);
    s = turn(s, 'degel-jardin-des-ronces', 'echanger', { usePower: true });
    expect(getPlayer(s, 'j1').eclats).toBe(8);
    expect(powerPrestige(s, 'j1')).toBe(1);
  });

  it('Tessa — Feu de meute : bâtiment Forêt ET carte engagée en Forêt cette saison', () => {
    let s = game(['tessa', 'marza', 'miro']);
    atSeason(s, 1, ['foret', 'ruines']);
    s.turn = 4;
    s.phase = 'reveal';
    for (const p of s.players) p.hand = [p.hand[0]];
    getPlayer(s, 'j1').city.push({ uid: 'x', templateId: 'brumes-serre-des-feux-follets', season: 1, pricePaid: 2 });
    s.lieux[0].reinforcements.push({ uid: 'f', templateId: 'brumes-halle-des-passeurs', ownerId: 'j1', lieu: 'foret', base: 1, bonus: 0, protection: 1, turn: 1 });
    s = continueAfterReveal(s);
    expect(seasonEndOptions(s, 'j1').map((o) => o.id)).toEqual(['tessa']);
    // Un bâtiment Forêt d'une saison précédente ne compte pas.
    getPlayer(s, 'j1').city[0].season = 0;
    expect(seasonEndOptions(s, 'j1')).toEqual([]);
  });
});

describe('parties complètes avec pouvoirs', () => {
  it('200 parties de bout en bout : actions valides, pouvoir et talent utilisés au plus une fois chacun', () => {
    const used = new Map<string, number>();
    for (let seed = 1; seed <= 200; seed++) {
      const perPlayer = new Map<string, { power: number; talent: number }>();
      const final = autoPlay(createGame(PLAYERS, seed, 'pouvoirs'), (st) => {
        if (st.phase !== 'reveal') return;
        for (const r of st.lastReveal!) {
          for (const e of r.effects ?? []) {
            const k = perPlayer.get(r.playerId) ?? { power: 0, talent: 0 };
            if (e.startsWith('Talent de famille')) k.talent++;
            else k.power++;
            perPlayer.set(r.playerId, k);
          }
        }
      });
      expect(final.phase).toBe('finished');
      for (const k of perPlayer.values()) {
        expect(k.power).toBeLessThanOrEqual(1);
        expect(k.talent).toBeLessThanOrEqual(1);
      }
      for (const p of final.players) {
        if (p.powers.personnageUsed) used.set(p.characterId!, (used.get(p.characterId!) ?? 0) + 1);
        expect(getSeasonCard(final.discard[0].templateId)).toBeTruthy();
      }
    }
    // Les bots utilisent les pouvoirs de presque tous les personnages (Vesper n'a que de rares occasions utiles).
    expect(used.size).toBeGreaterThanOrEqual(14);
  });

  it('le bot Vesper déplace une carte qui sauve un lieu, et garde son pouvoir sinon', () => {
    const view = {
      playerId: 'j1', season: 0, threshold: 4,
      lieux: [
        { id: 'gue' as LieuId, reinforcements: [{ uid: 'a', ownerId: 'j2', protection: 2 }, { uid: 'b', ownerId: 'j1', protection: 1 }] },
        { id: 'berges' as LieuId, reinforcements: [{ uid: 'c', ownerId: 'j1', protection: 2 }, { uid: 'd', ownerId: 'j3', protection: 1 }] },
      ],
    };
    // Aucun lieu n'est sauvé (3 et 3). Déplacer « c » sauve le Gué (+4 pour j1) ;
    // déplacer « b » sauve les Berges avec 2 cartes et la majorité (+6) : le bot choisit le meilleur.
    expect(decideVesper(view, [{ uid: 'c', from: 'berges', to: 'gue', after: 2 }])).toBe('c');
    expect(decideVesper(view, [{ uid: 'b', from: 'gue', to: 'berges', after: 1 }, { uid: 'c', from: 'berges', to: 'gue', after: 2 }])).toBe('b');
    // Sans la carte « c », déplacer « b » ne sauve aucun lieu : le pouvoir est gardé.
    const weak = { ...view, lieux: [view.lieux[0], { id: 'berges' as LieuId, reinforcements: [{ uid: 'd', ownerId: 'j3', protection: 1 }] }] };
    expect(decideVesper(weak, [{ uid: 'b', from: 'gue', to: 'berges', after: 1 }])).toBeNull();
  });
});
