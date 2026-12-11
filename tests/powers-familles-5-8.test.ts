import { describe, expect, it } from 'vitest';
import {
  announcedChoices, canDeclareLastRun, continueAfterReveal, continueAfterSeasonEnd, createGame, declareLastRun, decidePreThreat,
  getPlayer, preThreatOptions, previewChoice, resolveTurn, seasonEndOptions, submitChoice, useSeasonEndPower, validateChoice,
  chooseCharacter, currentDrafter,
} from '../src/game/engine';
import { lockBotChoices, resolveIfReady } from '../src/game/controller';
import { atSeason, endSeasonWith, game, hand, PLAYERS, powerPrestige, R, turn, uidOf } from './helpers';

describe('Astromants', () => {
  it('Talent : la carte engagée prend le symbole du lieu (protection de base 2)', () => {
    let s = game(['vega', 'marza', 'miro']);
    hand(s, 'j1', ['degel-jardin-des-ronces', 'degel-pont-des-trois-arches']);
    // Sans effet si le symbole correspond déjà.
    expect(validateChoice(s, 'j1', { cardUid: uidOf(s, 'j1', 'degel-pont-des-trois-arches'), action: 'proteger', lieu: 'gue', useTalent: true })).toMatch(/talent/);
    s = turn(s, 'degel-jardin-des-ronces', 'proteger', { lieu: 'gue', useTalent: true });
    expect(s.lieux[0].reinforcements[0]).toMatchObject({ base: 2, bonus: 0, protection: 2 });
    expect(getPlayer(s, 'j1').powers.talentUsed).toBe(true);
  });

  it('Véga — Orbite solitaire : +1 prestige sur un lieu où seul Véga est déjà engagé', () => {
    let s = game(['vega', 'marza', 'miro']);
    hand(s, 'j1', ['degel-pont-des-trois-arches', 'degel-pont-des-trois-arches']);
    expect(validateChoice(s, 'j1', { cardUid: getPlayer(s, 'j1').hand[0].uid, action: 'proteger', lieu: 'gue', usePower: true })).toMatch(/pouvoir/);
    s.lieux[0].reinforcements.push(R('x', 'j1', 'gue', 2));
    s = turn(s, 'degel-pont-des-trois-arches', 'proteger', { lieu: 'gue', usePower: true });
    expect(powerPrestige(s, 'j1')).toBe(1);
    const t = game(['vega', 'marza', 'miro']);
    t.lieux[0].reinforcements.push(R('x', 'j1', 'gue', 2), R('y', 'j2', 'gue', 2));
    hand(t, 'j1', ['degel-pont-des-trois-arches']);
    expect(validateChoice(t, 'j1', { cardUid: getPlayer(t, 'j1').hand[0].uid, action: 'proteger', lieu: 'gue', usePower: true })).toMatch(/pouvoir/);
  });

  it('Sélian — Atlas des bâtisseurs : la construction qui fait passer la cité à 3 symboles', () => {
    let s = game(['selian', 'marza', 'miro']);
    hand(s, 'j1', ['degel-refuge-des-cretes', 'degel-pont-des-trois-arches']);
    getPlayer(s, 'j1').city.push({ uid: 'a', templateId: 'degel-pont-des-trois-arches', season: 0, pricePaid: 3 });
    expect(validateChoice(s, 'j1', { cardUid: uidOf(s, 'j1', 'degel-refuge-des-cretes'), action: 'batir', usePower: true })).toMatch(/pouvoir/);
    getPlayer(s, 'j1').city.push({ uid: 'b', templateId: 'degel-jardin-des-ronces', season: 0, pricePaid: 2 });
    expect(validateChoice(s, 'j1', { cardUid: uidOf(s, 'j1', 'degel-pont-des-trois-arches'), action: 'batir', usePower: true })).toMatch(/pouvoir/);
    s = turn(s, 'degel-refuge-des-cretes', 'batir', { usePower: true });
    expect(powerPrestige(s, 'j1')).toBe(2);
  });

  it('Orion — Prévision céleste : réserve vérifiée AVANT le versement des 5 éclats', () => {
    let s = createGame(PLAYERS, 3, 'pouvoirs');
    const want: Record<string, string> = { j1: 'orion', j2: 'marza', j3: 'miro' };
    while (s.phase === 'draft') s = chooseCharacter(s, currentDrafter(s)!, want[currentDrafter(s)!]);
    // Réserve à 0 au début du Dégel : 3 + 5 éclats.
    expect(getPlayer(s, 'j1').eclats).toBe(8);
    expect(getPlayer(s, 'j2').eclats).toBe(5);
    expect(getPlayer(s, 'j1').powers.personnageUsed).toBe(true);
    expect(s.notices[0]).toMatch(/Prévision céleste/);
  });

  it('Éris — Alignement parfait : lieu sauvé avec exactement le seuil', () => {
    let s = endSeasonWith(['eris', 'marza', 'miro'], 0, (st) => st.lieux[0].reinforcements.push(R('a', 'j1', 'gue', 2), R('b', 'j2', 'gue', 2)));
    expect(seasonEndOptions(s, 'j1').map((o) => o.id)).toEqual(['eris']);
    s = useSeasonEndPower(s, 'j1', 'eris');
    expect(powerPrestige(s, 'j1')).toBe(2);
    const over = endSeasonWith(['eris', 'marza', 'miro'], 0, (st) => st.lieux[0].reinforcements.push(R('a', 'j1', 'gue', 2), R('b', 'j2', 'gue', 3)));
    expect(seasonEndOptions(over, 'j1')).toEqual([]);
  });
});

describe('Gardiens du Gué', () => {
  it('Talent : +2 éclats APRÈS avoir payé une construction au Gué', () => {
    let s = game(['oren', 'marza', 'miro']);
    getPlayer(s, 'j1').eclats = 3;
    hand(s, 'j1', ['degel-pont-des-trois-arches', 'degel-jardin-des-ronces']);
    s = turn(s, 'degel-pont-des-trois-arches', 'batir', { useTalent: true });
    expect(getPlayer(s, 'j1').eclats).toBe(2);
    const t = game(['oren', 'marza', 'miro']);
    getPlayer(t, 'j1').eclats = 2;
    hand(t, 'j1', ['degel-pont-des-trois-arches']);
    // Les 2 éclats du talent ne financent pas la construction.
    expect(validateChoice(t, 'j1', { cardUid: getPlayer(t, 'j1').hand[0].uid, action: 'batir', useTalent: true })).toMatch(/3 éclats/);
  });

  it('Oren — Plan réutilisé : −2 éclats pour un bâtiment déjà possédé', () => {
    const s = game(['oren', 'marza', 'miro']);
    hand(s, 'j1', ['degel-crypte-aux-lanternes']);
    expect(validateChoice(s, 'j1', { cardUid: getPlayer(s, 'j1').hand[0].uid, action: 'batir', usePower: true })).toMatch(/pouvoir/);
    getPlayer(s, 'j1').city.push({ uid: 'a', templateId: 'degel-crypte-aux-lanternes', season: 0, pricePaid: 3 });
    expect(previewChoice(s, 'j1', { cardUid: getPlayer(s, 'j1').hand[0].uid, action: 'batir', usePower: true }).cost).toMatchObject({ printed: 3, powers: 2, price: 1 });
  });

  it('Maëlle — Garde du Gué : carte du Gué engagée au Gué', () => {
    let s = game(['maelle', 'marza', 'miro']);
    hand(s, 'j1', ['degel-pont-des-trois-arches', 'degel-jardin-des-ronces']);
    expect(validateChoice(s, 'j1', { cardUid: uidOf(s, 'j1', 'degel-jardin-des-ronces'), action: 'proteger', lieu: 'gue', usePower: true })).toMatch(/pouvoir/);
    expect(validateChoice(s, 'j1', { cardUid: uidOf(s, 'j1', 'degel-pont-des-trois-arches'), action: 'proteger', lieu: 'berges', usePower: true })).toMatch(/pouvoir/);
    s = turn(s, 'degel-pont-des-trois-arches', 'proteger', { lieu: 'gue', usePower: true });
    expect(getPlayer(s, 'j1').eclats).toBe(6);
    expect(powerPrestige(s, 'j1')).toBe(1);
  });

  it('Sabine — Bonne affaire : bâtiment au revenu de 2 éclats', () => {
    let s = game(['sabine', 'marza', 'miro']);
    hand(s, 'j1', ['degel-balise-des-eaux-basses', 'degel-jardin-des-ronces']);
    expect(validateChoice(s, 'j1', { cardUid: uidOf(s, 'j1', 'degel-jardin-des-ronces'), action: 'batir', usePower: true })).toMatch(/pouvoir/);
    s = turn(s, 'degel-balise-des-eaux-basses', 'batir', { usePower: true });
    expect(powerPrestige(s, 'j1')).toBe(2);
  });

  it('Tilio — Dernière course : choisit après les annonces des autres, au dernier tour seulement', () => {
    let s = game(['tilio', 'marza', 'miro']);
    expect(canDeclareLastRun(s, 'j1')).toBe(false); // tour 1
    s.turn = 4;
    for (const p of s.players) p.hand = p.hand.slice(0, 2);
    s = declareLastRun(s, 'j1');
    expect(getPlayer(s, 'j1').powers.personnageUsed).toBe(true);
    const mine = getPlayer(s, 'j1').hand[0].uid;
    expect(validateChoice(s, 'j1', { cardUid: mine, action: 'echanger' })).toMatch(/Attendez/);
    expect(announcedChoices(s, 'j1')).toEqual([]);
    s = lockBotChoices(s);
    const seen = announcedChoices(s, 'j1');
    expect(seen.map((a) => a.playerId).sort()).toEqual(['j2', 'j3']);
    expect(resolveIfReady(s).phase).toBe('choosing'); // Tilio n'a pas encore choisi
    s = resolveTurn(submitChoice(s, 'j1', { cardUid: mine, action: 'echanger' }));
    expect(s.lastReveal!.find((r) => r.playerId === 'j1')!.effects![0]).toMatch(/Dernière course/);
    expect(s.deferred).toEqual([]);
  });

  it('un bot Tilio attend le choix de l’humain avant de choisir', () => {
    let s = game(['marza', 'tilio', 'miro']);
    s.season = 1;
    s.lieux = [{ id: 'foret', reinforcements: [] }, { id: 'ruines', reinforcements: [] }];
    s.turn = 4;
    for (const p of s.players) p.hand = p.hand.slice(0, 2);
    s = lockBotChoices(s);
    expect(s.deferred).toEqual(['j2']);
    expect(s.choices.j2).toBeNull();
    expect(s.choices.j3).not.toBeNull();
    s = submitChoice(s, 'j1', { cardUid: getPlayer(s, 'j1').hand[0].uid, action: 'echanger' });
    s = resolveIfReady(s);
    expect(s.phase).toBe('reveal');
  });
});

describe('Cercle des Ronces', () => {
  it('Talent : +2 prestige en construisant un bâtiment de la Forêt', () => {
    let s = game(['pim', 'marza', 'miro']);
    hand(s, 'j1', ['degel-jardin-des-ronces', 'degel-pont-des-trois-arches']);
    s = turn(s, 'degel-jardin-des-ronces', 'batir', { useTalent: true });
    expect(powerPrestige(s, 'j1')).toBe(2);
  });

  it('Pim — Lueurs de secours : lieu où aucune carte n’a encore été engagée (avant les révélations)', () => {
    let s = game(['pim', 'marza', 'miro']);
    hand(s, 'j1', ['degel-pont-des-trois-arches', 'degel-pont-des-trois-arches']);
    // Les autres engagent au même tour : le lieu était vide avant les révélations, le pouvoir s'applique.
    s = submitChoice(s, 'j1', { cardUid: getPlayer(s, 'j1').hand[0].uid, action: 'proteger', lieu: 'gue', usePower: true });
    for (const id of ['j2', 'j3']) s = submitChoice(s, id, { cardUid: getPlayer(s, id).hand[0].uid, action: 'proteger', lieu: 'gue' });
    s = resolveTurn(s);
    expect(getPlayer(s, 'j1').eclats).toBe(6);
    expect(powerPrestige(s, 'j1')).toBe(1);
  });

  it('Aubépine — Infusion de racines : carte Forêt engagée avec deux bâtiments dans la cité', () => {
    let s = game(['aubepine', 'marza', 'miro']);
    hand(s, 'j1', ['degel-jardin-des-ronces', 'degel-jardin-des-ronces']);
    getPlayer(s, 'j1').city.push({ uid: 'a', templateId: 'degel-pont-des-trois-arches', season: 0, pricePaid: 3 });
    expect(validateChoice(s, 'j1', { cardUid: getPlayer(s, 'j1').hand[0].uid, action: 'proteger', lieu: 'gue', usePower: true })).toMatch(/pouvoir/);
    getPlayer(s, 'j1').city.push({ uid: 'b', templateId: 'degel-pont-des-trois-arches', season: 0, pricePaid: 3 });
    s = turn(s, 'degel-jardin-des-ronces', 'proteger', { lieu: 'gue', usePower: true });
    expect(getPlayer(s, 'j1').eclats).toBe(7);
  });

  it('Iris — Miroir de rosée : échanger une carte du symbole du dernier bâtiment construit', () => {
    let s = game(['iris', 'marza', 'miro']);
    hand(s, 'j1', ['degel-pont-des-trois-arches', 'degel-jardin-des-ronces']);
    getPlayer(s, 'j1').city.push(
      { uid: 'a', templateId: 'degel-jardin-des-ronces', season: 0, pricePaid: 2 },
      { uid: 'b', templateId: 'degel-pont-des-trois-arches', season: 0, pricePaid: 3 },
    );
    expect(validateChoice(s, 'j1', { cardUid: uidOf(s, 'j1', 'degel-jardin-des-ronces'), action: 'echanger', usePower: true })).toMatch(/pouvoir/);
    s = turn(s, 'degel-pont-des-trois-arches', 'echanger', { usePower: true });
    expect(powerPrestige(s, 'j1')).toBe(2);
    expect(getPlayer(s, 'j1').eclats).toBe(7);
  });

  it('Mora — Haie enchantée : +1 à deux cartes en Forêt au maximum, APRÈS le déplacement de Vesper', () => {
    // Vesper (j2) est choisie après Mora (j1) dans l'ordre de sélection, mais se résout en premier.
    let s = endSeasonWith(['mora', 'vesper', 'miro'], 1, (st) => {
      st.lieux[0].reinforcements.push(R('m1', 'j1', 'foret', 1), R('m2', 'j1', 'foret', 1), R('m3', 'j1', 'foret', 1));
      st.lieux[1].reinforcements.push(R('v1', 'j2', 'ruines', 1, 'brumes-serre-des-feux-follets'));
      st.draftOrder = ['j1', 'j2', 'j3'];
    });
    expect(s.pendingPreThreat).toEqual(['j2', 'j1']);
    s = decidePreThreat(s, 'j2', 'vesper:v1');
    expect(preThreatOptions(s, 'j1')).toEqual([expect.objectContaining({ id: 'mora', uids: ['m1', 'm2'] })]);
    s = decidePreThreat(s, 'j1', 'mora');
    const foret = s.seasonResults[0].lieux.find((l) => l.lieu === 'foret')!;
    // 3 cartes de Mora (1+1+1) + 2 bonus + Serre de Vesper déplacée (symbole Forêt : 2) = 7.
    expect(foret.total).toBe(7);
  });
});

describe('Veilleurs sans Ombre', () => {
  it('Talent : en fin de partie, 1 prestige par lieu distinct sauvé, 3 au maximum (Berges une seule fois)', () => {
    let s = game(['lume', 'marza', 'miro']);
    s.season = 2;
    s.phase = 'seasonEnd';
    getPlayer(s, 'j1').savedLieux = ['gue', 'berges', 'foret', 'ruines'];
    getPlayer(s, 'j2').savedLieux = ['berges'];
    s = continueAfterSeasonEnd(s);
    expect(s.phase).toBe('finished');
    expect(powerPrestige(s, 'j1')).toBe(3);
    expect(powerPrestige(s, 'j2')).toBe(0); // pas Veilleur
    expect(getPlayer(s, 'j1').powers.talentUsed).toBe(true);
  });

  it('Éloane — Vitraux du lac : bâtir aux Ruines, +1 par bâtiment des Berges (max 3)', () => {
    let s = game(['eloane', 'marza', 'miro']);
    hand(s, 'j1', ['degel-crypte-aux-lanternes', 'degel-pont-des-trois-arches']);
    expect(validateChoice(s, 'j1', { cardUid: uidOf(s, 'j1', 'degel-crypte-aux-lanternes'), action: 'batir', usePower: true })).toMatch(/pouvoir/);
    for (let i = 0; i < 4; i++) getPlayer(s, 'j1').city.push({ uid: `b${i}`, templateId: 'degel-balise-des-eaux-basses', season: 0, pricePaid: 1 });
    s = turn(s, 'degel-crypte-aux-lanternes', 'batir', { usePower: true });
    expect(powerPrestige(s, 'j1')).toBe(3);
  });

  it('Lume — Inventaire des ombres : +1 éclat par bâtiment du même symbole (max 3)', () => {
    let s = game(['lume', 'marza', 'miro']);
    hand(s, 'j1', ['degel-pont-des-trois-arches']);
    getPlayer(s, 'j1').city.push({ uid: 'a', templateId: 'degel-pont-des-trois-arches', season: 0, pricePaid: 3 }, { uid: 'b', templateId: 'brumes-halle-des-passeurs', season: 1, pricePaid: 2 });
    s = turn(s, 'degel-pont-des-trois-arches', 'echanger', { usePower: true });
    expect(getPlayer(s, 'j1').eclats).toBe(9);
  });

  it('Serein — Vigile partagée : majorité partagée sur un lieu sauvé', () => {
    let s = endSeasonWith(['serein', 'marza', 'miro'], 0, (st) => st.lieux[0].reinforcements.push(R('a', 'j1', 'gue', 2), R('b', 'j2', 'gue', 2)));
    expect(seasonEndOptions(s, 'j1').map((o) => o.id)).toEqual(['serein']);
    s = useSeasonEndPower(s, 'j1', 'serein');
    expect(powerPrestige(s, 'j1')).toBe(2);
    const alone = endSeasonWith(['serein', 'marza', 'miro'], 0, (st) => st.lieux[0].reinforcements.push(R('a', 'j1', 'gue', 3), R('b', 'j2', 'gue', 2)));
    expect(seasonEndOptions(alone, 'j1')).toEqual([]);
  });

  it('Murmure — Écho des Ruines : +1 éclat par carte rivale aux Ruines (max 3), avant la résolution', () => {
    let s = endSeasonWith(['murmure', 'marza', 'miro'], 1, (st) =>
      st.lieux[1].reinforcements.push(R('a', 'j2', 'ruines', 1), R('b', 'j3', 'ruines', 1), R('c', 'j2', 'ruines', 1), R('d', 'j3', 'ruines', 1), R('e', 'j1', 'ruines', 1)));
    expect(s.phase).toBe('preThreat');
    const before = getPlayer(s, 'j1').eclats;
    s = decidePreThreat(s, 'j1', 'murmure');
    expect(getPlayer(s, 'j1').eclats).toBe(before + 3);
    expect(s.phase).toBe('seasonEnd');
  });
});

it('limite d’une utilisation : après usage, plus aucune option ne réapparaît', () => {
  let s = game(['sabine', 'marza', 'miro']);
  atSeason(s, 1);
  hand(s, 'j1', ['brumes-halle-des-passeurs', 'brumes-chantier-des-ondrins']);
  s = turn(s, 'brumes-halle-des-passeurs', 'batir', { usePower: true });
  s = continueAfterReveal(s);
  hand(s, 'j1', ['brumes-chantier-des-ondrins', 'brumes-halle-des-passeurs']);
  expect(validateChoice(s, 'j1', { cardUid: uidOf(s, 'j1', 'brumes-chantier-des-ondrins'), action: 'batir', usePower: true })).toMatch(/pouvoir/);
});
