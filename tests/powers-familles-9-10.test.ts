import { describe, expect, it } from 'vitest';
import {
  continueAfterReveal, continueAfterSeasonEnd, decidePreThreat, getPlayer, preThreatOptions, previewChoice, seasonEndOptions,
  useSeasonEndPower, validateChoice,
} from '../src/game/engine';
import { endSeasonWith, game, hand, powerPrestige, R, turn, uidOf } from './helpers';

describe('Revenants de Terre-Cendre', () => {
  it('Talent : un échange rapporte aussi le revenu imprimé en prestige, au minimum 1', () => {
    let s = game(['brann', 'marza', 'miro']);
    hand(s, 'j1', ['degel-balise-des-eaux-basses', 'degel-pont-des-trois-arches']);
    expect(previewChoice(s, 'j1', { cardUid: uidOf(s, 'j1', 'degel-pont-des-trois-arches'), action: 'echanger', useTalent: true }).prestige).toBe(1);
    const before = getPlayer(s, 'j1').eclats;
    s = turn(s, 'degel-balise-des-eaux-basses', 'echanger', { useTalent: true });
    expect(powerPrestige(s, 'j1')).toBe(2); // revenu imprimé 2
    expect(getPlayer(s, 'j1').eclats).toBe(before + 2);
    expect(getPlayer(s, 'j1').powers.talentUsed).toBe(true);
  });

  it('Brann — Mosaïque rapiécée : +2 éclats en bâtissant aux Ruines après un échange au tour précédent', () => {
    let s = game(['brann', 'marza', 'miro']);
    hand(s, 'j1', ['degel-crypte-aux-lanternes', 'degel-refuge-des-cretes', 'degel-crypte-aux-lanternes']);
    getPlayer(s, 'j1').eclats = 10;
    // Premier tour : pas de tour précédent.
    expect(validateChoice(s, 'j1', { cardUid: uidOf(s, 'j1', 'degel-crypte-aux-lanternes'), action: 'batir', usePower: true })).toMatch(/pouvoir/);
    s = turn(s, 'degel-refuge-des-cretes', 'echanger');
    s = continueAfterReveal(s);
    hand(s, 'j1', ['degel-crypte-aux-lanternes']);
    const before = getPlayer(s, 'j1').eclats;
    s = turn(s, 'degel-crypte-aux-lanternes', 'batir', { usePower: true });
    expect(getPlayer(s, 'j1').eclats).toBe(before - 3 + 2);
  });

  it('Dalia — Jardin de cendre : +2 prestige aux Ruines seulement sans bâtiment des Ruines', () => {
    const s = game(['dalia', 'marza', 'miro']);
    s.season = 1;
    s.lieux = [{ id: 'foret', reinforcements: [] }, { id: 'ruines', reinforcements: [] }];
    hand(s, 'j1', ['brumes-halle-des-passeurs']);
    const c = { cardUid: getPlayer(s, 'j1').hand[0].uid, action: 'proteger' as const, lieu: 'ruines' as const, usePower: true };
    expect(previewChoice(s, 'j1', c).prestige).toBe(2);
    expect(validateChoice(s, 'j1', { ...c, lieu: 'foret' })).toMatch(/pouvoir/);
    getPlayer(s, 'j1').city.push({ uid: 'z', templateId: 'degel-crypte-aux-lanternes', season: 0, pricePaid: 3 });
    expect(validateChoice(s, 'j1', c)).toMatch(/pouvoir/);
  });

  it('Nox — Seconde fouille : échange la dernière carte (coût 4+) avant la résolution des menaces', () => {
    let s = endSeasonWith(['nox', 'marza', 'miro'], 1, (st) => {
      st.players[0].hand = [{ uid: 'last', templateId: 'brumes-beffroi-sans-ombre' }];
    });
    expect(s.phase).toBe('preThreat');
    expect(preThreatOptions(s, 'j1').map((o) => o.id)).toEqual(['nox', 'nox+talent']);
    const before = getPlayer(s, 'j1').eclats;
    s = decidePreThreat(s, 'j1', 'nox+talent');
    expect(getPlayer(s, 'j1').eclats).toBe(before + 2);
    expect(powerPrestige(s, 'j1')).toBe(1); // revenu 0 → minimum 1
    expect(s.discard.find((d) => d.uid === 'last')!.reason).toBe('echange');
    expect(s.phase).toBe('seasonEnd');
    // Carte restante de coût < 4 : pas d'option.
    const t = endSeasonWith(['nox', 'marza', 'miro'], 1, (st) => {
      st.players[0].hand = [{ uid: 'last', templateId: 'brumes-halle-des-passeurs' }];
    });
    expect(t.phase).toBe('seasonEnd');
  });

  it('Sépia — Lanterne des oubliés : lieu sauvé sans la majorité, 1 prestige par carte, jusqu’à 2', () => {
    let s = endSeasonWith(['sepia', 'marza', 'miro'], 0, (st) => {
      st.lieux[0].reinforcements.push(R('a', 'j1', 'gue', 1), R('b', 'j1', 'gue', 1), R('c', 'j1', 'gue', 1), R('d', 'j2', 'gue', 4));
      st.lieux[1].reinforcements.push(R('e', 'j1', 'berges', 4));
    });
    // Gué sauvé, j2 majoritaire : 3 cartes → 2 prestige max. Berges : Sépia majoritaire → rien.
    expect(seasonEndOptions(s, 'j1').map((o) => [o.id, o.prestige])).toEqual([['sepia:gue', 2]]);
    s = useSeasonEndPower(s, 'j1', 'sepia:gue');
    expect(powerPrestige(s, 'j1')).toBe(2);
    expect(seasonEndOptions(s, 'j1')).toEqual([]);
  });
});

describe('Tailleurs de Roc', () => {
  it('Talent : −2 éclats sur un bâtiment de coût imprimé 4+', () => {
    const s = game(['grum', 'marza', 'miro']);
    s.season = 2;
    hand(s, 'j1', ['gel-chateau-des-mille-fenetres', 'gel-digue-de-cristal']);
    expect(previewChoice(s, 'j1', { cardUid: uidOf(s, 'j1', 'gel-chateau-des-mille-fenetres'), action: 'batir', useTalent: true }).cost!.price).toBe(3);
    expect(validateChoice(s, 'j1', { cardUid: uidOf(s, 'j1', 'gel-digue-de-cristal'), action: 'batir', useTalent: true })).toMatch(/talent/);
  });

  it('Grum — Ouvrage monumental : +3 prestige si au moins 4 éclats payés (incompatible avec une réduction sous 4)', () => {
    let s = game(['grum', 'marza', 'miro']);
    s.season = 2;
    getPlayer(s, 'j1').eclats = 10;
    hand(s, 'j1', ['gel-chateau-des-mille-fenetres', 'gel-digue-de-cristal']);
    const uid = uidOf(s, 'j1', 'gel-chateau-des-mille-fenetres');
    expect(validateChoice(s, 'j1', { cardUid: uidOf(s, 'j1', 'gel-digue-de-cristal'), action: 'batir', usePower: true })).toMatch(/pouvoir/);
    expect(validateChoice(s, 'j1', { cardUid: uid, action: 'batir', usePower: true, useTalent: true })).toMatch(/au moins 4/);
    s = turn(s, 'gel-chateau-des-mille-fenetres', 'batir', { usePower: true });
    expect(getPlayer(s, 'j1').eclats).toBe(5);
    expect(powerPrestige(s, 'j1')).toBe(3);
  });

  it('Marn — Pierre de barrage : carte de coût 4+ engagée, +1 protection et +1 prestige', () => {
    let s = game(['marn', 'marza', 'miro']);
    s.season = 2;
    s.lieux = [{ id: 'col', reinforcements: [] }, { id: 'berges', reinforcements: [] }];
    hand(s, 'j1', ['gel-forteresse-des-nevarns', 'gel-digue-de-cristal']);
    expect(validateChoice(s, 'j1', { cardUid: uidOf(s, 'j1', 'gel-digue-de-cristal'), action: 'proteger', lieu: 'berges', usePower: true })).toMatch(/pouvoir/);
    s = turn(s, 'gel-forteresse-des-nevarns', 'proteger', { lieu: 'col', usePower: true });
    expect(s.lieux[0].reinforcements[0]).toMatchObject({ base: 2, bonus: 1, protection: 3 });
    expect(powerPrestige(s, 'j1')).toBe(1);
  });

  it('Torg — Veine des Brumes : au début des Brumes, 1 prestige par bâtiment de coût 3+, jusqu’à 3', () => {
    let s = endSeasonWith(['torg', 'marza', 'miro'], 0, (st) => {
      st.players[0].city.push(
        { uid: 'a', templateId: 'degel-pont-des-trois-arches', season: 0, pricePaid: 3 },
        { uid: 'b', templateId: 'degel-crypte-aux-lanternes', season: 0, pricePaid: 3 },
        { uid: 'c', templateId: 'degel-jardin-des-ronces', season: 0, pricePaid: 2 },
      );
    });
    expect(powerPrestige(s, 'j1')).toBe(0);
    s = continueAfterSeasonEnd(s);
    expect(s.season).toBe(1);
    expect(powerPrestige(s, 'j1')).toBe(2);
    expect(getPlayer(s, 'j1').powers.personnageUsed).toBe(true);
    expect(s.notices.join(' ')).toMatch(/Veine des Brumes/);
  });

  it('Barka — Rivet de renfort : paie 1 éclat de plus pour +2 protections à une carte déjà engagée', () => {
    let s = game(['barka', 'marza', 'miro']);
    hand(s, 'j1', ['degel-refuge-des-cretes', 'degel-jardin-des-ronces']);
    expect(validateChoice(s, 'j1', { cardUid: uidOf(s, 'j1', 'degel-refuge-des-cretes'), action: 'batir', usePower: true })).toMatch(/pouvoir/);
    s.lieux[0].reinforcements.push(R('x', 'j1', 'gue', 1), R('y', 'j2', 'gue', 2));
    s.lieux[1].reinforcements.push(R('w', 'j1', 'berges', 1));
    const before = getPlayer(s, 'j1').eclats;
    s = turn(s, 'degel-refuge-des-cretes', 'batir', { usePower: true, targetUid: 'w' });
    expect(getPlayer(s, 'j1').eclats).toBe(before - 3);
    expect(s.lieux[1].reinforcements[0]).toMatchObject({ uid: 'w', bonus: 2, protection: 3 });
    // Sans cible : le Gué (3 → 5) atteint le seuil de 4.
    const t = game(['barka', 'marza', 'miro']);
    hand(t, 'j1', ['degel-refuge-des-cretes']);
    t.lieux[0].reinforcements.push(R('x', 'j1', 'gue', 1), R('y', 'j2', 'gue', 2));
    t.lieux[1].reinforcements.push(R('w', 'j1', 'berges', 1));
    expect(previewChoice(t, 'j1', { cardUid: getPlayer(t, 'j1').hand[0].uid, action: 'batir', usePower: true }).effects[0].boost!.uid).toBe('x');
  });
});
