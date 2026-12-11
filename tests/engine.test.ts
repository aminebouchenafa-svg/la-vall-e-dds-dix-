import { describe, expect, it } from 'vitest';
import { SEASON_CARDS, getSeasonCard } from '../src/catalog/seasonCards';
import { CHARACTERS, getCharacter, powersModeAvailable } from '../src/catalog/characters';
import {
  actionOptions,
  buildCost,
  buildDecks,
  chooseCharacter,
  continueAfterReveal,
  continueAfterSeasonEnd,
  createGame,
  currentDrafter,
  deckSize,
  getPlayer,
  legalChoices,
  resolveLieu,
  resolveTurn,
  scoreLines,
  startTurns,
  submitChoice,
  threshold,
  validateChoice,
  type NewPlayer,
} from '../src/game/engine';
import { autoPlay, botView, lockBotChoices, runDraftBots } from '../src/game/controller';
import { clearGame, loadGame, saveGame } from '../src/game/save';
import type { CardInstance, GameState } from '../src/game/types';

const PLAYERS: NewPlayer[] = [
  { name: 'Vous', isHuman: true, color: '#e0a526', emblem: '☀' },
  { name: 'Adversaire 1', isHuman: false, color: '#3a8fd1', emblem: '◆' },
  { name: 'Adversaire 2', isHuman: false, color: '#c4455a', emblem: '▲' },
];

/** Partie à 3 joueurs, personnages choisis, au début du Dégel. */
function startedGame(seed = 42): GameState {
  let s = createGame(PLAYERS, seed);
  const picks = ['maelle', 'vesper', 'orion'];
  for (const pick of picks) s = chooseCharacter(s, currentDrafter(s)!, pick);
  return s;
}

/** Remplace la main d'un joueur par des cartes choisies (pour des scénarios précis). */
function giveHand(s: GameState, playerId: string, templateIds: string[]): void {
  getPlayer(s, playerId).hand = templateIds.map((t, i) => ({ uid: `${t}#test${i}-${playerId}`, templateId: t }));
}

function playTurn(s: GameState, choices: Record<string, { tpl: string; action: 'batir' | 'proteger' | 'echanger'; lieu?: any }>): GameState {
  for (const [pid, c] of Object.entries(choices)) {
    const card = getPlayer(s, pid).hand.find((h) => h.templateId === c.tpl)!;
    s = submitChoice(s, pid, { cardUid: card.uid, action: c.action, lieu: c.lieu });
  }
  return resolveTurn(s);
}

describe('mise en place', () => {
  it('calcule paquets et seuils de façon générique (3 à 5 joueurs)', () => {
    expect([3, 4, 5].map(deckSize)).toEqual([15, 20, 25]);
    expect([3, 4, 5].map(threshold)).toEqual([4, 5, 6]);
    for (const n of [3, 4, 5]) {
      const [decks] = buildDecks(n, 7);
      const all = decks.flat();
      expect(decks.map((d) => d.length)).toEqual([5 * n, 5 * n, 5 * n]);
      expect(new Set(all.map((c) => c.uid)).size).toBe(15 * n);
      for (const tpl of SEASON_CARDS) expect(all.filter((c) => c.templateId === tpl.id)).toHaveLength(n);
      decks.forEach((d, season) => expect(d.every((c) => getSeasonCard(c.templateId).season === season)).toBe(true));
    }
  });

  it('catalogue : 40 personnages, 4 par famille, identifiants et images uniques', () => {
    expect(CHARACTERS).toHaveLength(40);
    expect(new Set(CHARACTERS.map((c) => c.id)).size).toBe(40);
    expect(new Set(CHARACTERS.map((c) => c.image)).size).toBe(40);
    expect(new Set(SEASON_CARDS.map((c) => c.image)).size).toBe(15);
    expect(powersModeAvailable()).toBe(true);
  });

  it('tire l’ordre de choix au sort et interdit une famille déjà prise', () => {
    let s = createGame(PLAYERS, 3);
    expect(s.phase).toBe('draft');
    expect([...s.draftOrder].sort()).toEqual(['j1', 'j2', 'j3']);
    const first = currentDrafter(s)!;
    s = chooseCharacter(s, first, 'vesper');
    const second = currentDrafter(s)!;
    expect(() => chooseCharacter(s, second, 'ysandre')).toThrow(/famille/);
    expect(() => chooseCharacter(s, first, 'orion')).toThrow();
  });

  it('active Gué et Berges, distribue 5 cartes et 5 éclats', () => {
    const s = startedGame();
    expect(s.phase).toBe('seasonStart');
    expect(s.lieux.map((l) => l.id)).toEqual(['gue', 'berges']);
    expect(s.lieux.every((l) => l.reinforcements.length === 0)).toBe(true);
    for (const p of s.players) {
      expect(p.hand).toHaveLength(5);
      expect(p.eclats).toBe(5);
      expect(p.city).toHaveLength(0);
    }
    expect(s.decks[0]).toHaveLength(0);
    expect(s.decks[1]).toHaveLength(15);
  });
});

describe('tours', () => {
  it('passe les mains à gauche au Dégel et à droite aux Brumes', () => {
    let s = startTurns(startedGame());
    const before = s.players.map((p) => p.hand.map((c) => c.uid));
    s = lockBotChoices(s);
    // Le joueur humain joue sa première carte.
    const human = s.players[0];
    const played = human.hand[0].uid;
    s = resolveTurn(submitChoice(s, 'j1', { cardUid: played, action: 'echanger' }));
    const kept = s.players.map((p) => p.hand.map((c) => c.uid));
    expect(kept.map((h, i) => h.every((uid) => before[i].includes(uid)) && h.length === 4)).toEqual([true, true, true]);
    s = continueAfterReveal(s);
    // Gauche = place suivante : j1 → j2 → j3 → j1.
    expect(getPlayer(s, 'j2').hand.map((c) => c.uid)).toEqual(kept[0]);
    expect(getPlayer(s, 'j3').hand.map((c) => c.uid)).toEqual(kept[1]);
    expect(getPlayer(s, 'j1').hand.map((c) => c.uid)).toEqual(kept[2]);

    // Brumes : sens inverse.
    let b = structuredClone(s);
    b.season = 1;
    b.phase = 'reveal';
    const hands = b.players.map((p) => p.hand.map((c) => c.uid));
    b = continueAfterReveal(b);
    expect(getPlayer(b, 'j3').hand.map((c) => c.uid)).toEqual(hands[0]);
    expect(getPlayer(b, 'j1').hand.map((c) => c.uid)).toEqual(hands[1]);
    expect(getPlayer(b, 'j2').hand.map((c) => c.uid)).toEqual(hands[2]);
  });

  it('défausse la dernière carte après le 4e tour sans gain d’éclats', () => {
    let s = startTurns(startedGame());
    for (let t = 1; t <= 4; t++) {
      expect(s.turn).toBe(t);
      for (const p of s.players) expect(p.hand).toHaveLength(6 - t);
      for (const p of s.players) s = submitChoice(s, p.id, { cardUid: p.hand[0].uid, action: 'proteger', lieu: 'gue' });
      s = resolveTurn(s);
      if (t < 4) s = continueAfterReveal(s);
    }
    const eclatsBefore = s.players.map((p) => p.eclats);
    const lastCards = s.players.map((p) => p.hand[0].uid);
    s = continueAfterReveal(s);
    expect(s.phase).toBe('seasonEnd');
    expect(s.players.map((p) => p.eclats)).toEqual(eclatsBefore);
    expect(s.players.every((p) => p.hand.length === 0)).toBe(true);
    for (const uid of lastCards) expect(s.discard.find((d) => d.uid === uid)?.reason).toBe('derniere-carte');
    expect(s.seasonResults[0].lastCards).toHaveLength(3);
  });

  it('paie le coût AVANT de verser le revenu', () => {
    let s = startTurns(startedGame());
    giveHand(s, 'j1', ['brumes-halle-des-passeurs', 'degel-balise-des-eaux-basses']);
    getPlayer(s, 'j1').eclats = 1;
    const halle = getPlayer(s, 'j1').hand[0].uid;
    // 1 éclat : la Halle (coût 2, revenu 2) est impayable, même si son revenu couvrirait le prix.
    expect(actionOptions(s, 'j1', halle).build.available).toBe(false);
    expect(validateChoice(s, 'j1', { cardUid: halle, action: 'batir' })).toMatch(/2 éclats/);
    expect(legalChoices(s, 'j1').some((c) => c.cardUid === halle && c.action === 'batir')).toBe(false);
    // La Balise (coût 1, revenu 2) : 1 − 1 + 2 = 2.
    s = lockBotChoices(s);
    s = playTurn(s, { j1: { tpl: 'degel-balise-des-eaux-basses', action: 'batir' } });
    expect(getPlayer(s, 'j1').eclats).toBe(2);
    expect(s.lastReveal!.find((r) => r.playerId === 'j1')).toMatchObject({ pricePaid: 1, income: 2 });
  });

  it('applique le chaînage uniquement depuis une saison précédente, limité à 1', () => {
    let s = startTurns(startedGame());
    const pont = getSeasonCard('degel-pont-des-trois-arches');
    const halle = getSeasonCard('brumes-halle-des-passeurs');
    const clocher = getSeasonCard('gel-clocher-du-grand-gel');
    giveHand(s, 'j1', ['degel-pont-des-trois-arches', 'degel-pont-des-trois-arches']);
    s = lockBotChoices(s);
    s = playTurn(s, { j1: { tpl: pont.id, action: 'batir' } });
    expect(getPlayer(s, 'j1').eclats).toBe(2);
    // Même saison : pas de réduction.
    expect(buildCost(getPlayer(s, 'j1'), pont, 0).price).toBe(3);
    // Brumes : la Halle des passeurs passe à 1 éclat (exemple des règles).
    expect(buildCost(getPlayer(s, 'j1'), halle, 1)).toMatchObject({ printed: 2, chain: 1, price: 1 });
    // Deux bâtiments Gué antérieurs : la réduction reste de 1.
    const city = [
      { uid: 'a', templateId: pont.id, season: 0 as const, pricePaid: 3 },
      { uid: 'b', templateId: halle.id, season: 1 as const, pricePaid: 1 },
    ];
    expect(buildCost({ city }, clocher, 2)).toMatchObject({ chain: 1, price: 3 });
    // Cumul avec une réduction de pouvoir, minimum zéro, coût imprimé inchangé.
    expect(buildCost({ city }, halle, 2, 5)).toMatchObject({ printed: 2, price: 0 });
    expect(halle.cost).toBe(2);
  });

  it('les bots verrouillent des choix valides sans voir la main ni le choix de l’humain', () => {
    let s = startTurns(startedGame());
    const view = botView(s, 'j2');
    const json = JSON.stringify(view);
    for (const c of getPlayer(s, 'j1').hand) expect(json).not.toContain(c.uid);
    for (const c of getPlayer(s, 'j3').hand) expect(json).not.toContain(c.uid);
    expect(json).not.toContain('choices');
    s = lockBotChoices(s);
    expect(s.choices.j1).toBeNull();
    expect(s.choices.j2).not.toBeNull();
    expect(s.choices.j3).not.toBeNull();
    // Le choix des bots ne dépend pas de la main de l'humain : on la remplace, les choix restent identiques.
    const other = startTurns(startedGame());
    giveHand(other, 'j1', ['degel-crypte-aux-lanternes', 'degel-refuge-des-cretes']);
    expect(lockBotChoices(other).choices.j2).toEqual(s.choices.j2);
    expect(lockBotChoices(other).choices.j3).toEqual(s.choices.j3);
  });
});

describe('résolution des lieux', () => {
  function seasonWithReinforcements(rs: { owner: string; tpl: string; lieu: 'gue' | 'berges' }[]): GameState {
    const s = startTurns(startedGame());
    for (const [i, r] of rs.entries()) {
      const tpl = getSeasonCard(r.tpl);
      s.lieux.find((l) => l.id === r.lieu)!.reinforcements.push({
        uid: `r${i}`, templateId: tpl.id, ownerId: r.owner, lieu: r.lieu, base: tpl.symbol === r.lieu ? 2 : 1, bonus: 0, protection: tpl.symbol === r.lieu ? 2 : 1, turn: 1,
      });
    }
    return s;
  }

  it('exemple des règles : majorité partagée Maëlle (2) / Vesper (1+1) sur le Gué', () => {
    const s = seasonWithReinforcements([
      { owner: 'j1', tpl: 'degel-pont-des-trois-arches', lieu: 'gue' },
      { owner: 'j2', tpl: 'degel-jardin-des-ronces', lieu: 'gue' },
      { owner: 'j2', tpl: 'degel-crypte-aux-lanternes', lieu: 'gue' },
    ]);
    const r = resolveLieu(s, 'gue');
    expect(r).toMatchObject({ total: 4, threshold: 4, saved: true });
    expect(r.majority.sort()).toEqual(['j1', 'j2']);
    const pts = (id: string) => getPlayer(s, id).prestigeLog.reduce((a, e) => a + e.amount, 0);
    expect(pts('j1')).toBe(4);
    expect(pts('j2')).toBe(6);
    expect(getPlayer(s, 'j1').savedLieux).toEqual(['gue']);
  });

  it('majorité calculée sur les protections, pas sur le nombre de cartes', () => {
    const s = seasonWithReinforcements([
      { owner: 'j1', tpl: 'degel-pont-des-trois-arches', lieu: 'gue' }, // 2
      { owner: 'j1', tpl: 'degel-pont-des-trois-arches', lieu: 'gue' }, // 2
      { owner: 'j2', tpl: 'degel-jardin-des-ronces', lieu: 'gue' }, // 1
    ]);
    const r = resolveLieu(s, 'gue');
    expect(r.majority).toEqual(['j1']);
    expect(r.awards.find((a) => a.playerId === 'j2')).toMatchObject({ cardPoints: 2, majorityPoints: 0 });
  });

  it('lieu perdu : aucun prestige de base ni majorité', () => {
    const s = seasonWithReinforcements([
      { owner: 'j1', tpl: 'degel-pont-des-trois-arches', lieu: 'gue' },
      { owner: 'j2', tpl: 'degel-jardin-des-ronces', lieu: 'gue' },
    ]);
    const r = resolveLieu(s, 'gue');
    expect(r).toMatchObject({ total: 3, saved: false, majority: [] });
    expect(s.players.every((p) => p.prestigeLog.length === 0 && p.savedLieux.length === 0)).toBe(true);
  });

  it('les Berges sauvées deux fois comptent comme un seul lieu distinct', () => {
    const s = seasonWithReinforcements([
      { owner: 'j1', tpl: 'degel-balise-des-eaux-basses', lieu: 'berges' },
      { owner: 'j1', tpl: 'degel-balise-des-eaux-basses', lieu: 'berges' },
    ]);
    resolveLieu(s, 'berges');
    s.season = 2;
    resolveLieu(s, 'berges');
    expect(getPlayer(s, 'j1').savedLieux).toEqual(['berges']);
  });
});

describe('score final et partie complète', () => {
  it('départage par la réserve d’éclats, puis victoire partagée', () => {
    const s = startedGame();
    s.phase = 'finished';
    const [a, b, c] = s.players;
    a.prestigeLog.push({ season: 0, source: 'lieu', amount: 10, label: '' });
    b.prestigeLog.push({ season: 0, source: 'lieu', amount: 10, label: '' });
    c.prestigeLog.push({ season: 0, source: 'lieu', amount: 10, label: '' });
    a.eclats = 3; b.eclats = 5; c.eclats = 5;
    const lines = scoreLines(s);
    expect(lines.map((l) => [l.playerId, l.rank, l.winner])).toEqual([['j2', 1, true], ['j3', 1, true], ['j1', 3, false]]);
    b.eclats = 6;
    expect(scoreLines(s)[0]).toMatchObject({ playerId: 'j2', winner: true });
    expect(scoreLines(s)[1]).toMatchObject({ playerId: 'j3', rank: 2, winner: false });
  });

  it('additionne lieux, majorités et prestige imprimé des bâtiments', () => {
    const s = startedGame();
    const p = s.players[0];
    p.city = [{ uid: 'x', templateId: 'gel-chateau-des-mille-fenetres', season: 2, pricePaid: 5 }, { uid: 'y', templateId: 'gel-chateau-des-mille-fenetres', season: 2, pricePaid: 5 }];
    p.prestigeLog.push({ season: 0, source: 'lieu', amount: 4, label: '' }, { season: 0, source: 'majorite', amount: 2, label: '' });
    expect(scoreLines(s).find((l) => l.playerId === 'j1')).toMatchObject({ batiments: 14, lieux: 4, majorite: 2, total: 20 });
  });

  it('joue 200 parties complètes de bout en bout avec des actions toujours valides', () => {
    const actions = { batir: 0, proteger: 0, echanger: 0 };
    let saved = 0;
    let lost = 0;
    for (let seed = 1; seed <= 200; seed++) {
      const final = autoPlay(createGame(PLAYERS, seed), (st) => {
        if (st.phase === 'reveal') for (const r of st.lastReveal!) actions[r.action]++;
        for (const p of st.players) expect(p.eclats).toBeGreaterThanOrEqual(0);
      });
      expect(final.phase).toBe('finished');
      expect(final.seasonResults).toHaveLength(3);
      // Toutes les 45 cartes sont soit dans une cité, soit défaussées.
      const cards: CardInstance[] = [...final.discard, ...final.players.flatMap((p) => p.city)];
      expect(cards).toHaveLength(45);
      expect(new Set(cards.map((c) => c.uid)).size).toBe(45);
      expect(final.players.every((p) => getCharacter(p.characterId!))).toBe(true);
      const lines = scoreLines(final);
      expect(lines.some((l) => l.winner)).toBe(true);
      for (const r of final.seasonResults.flatMap((x) => x.lieux)) r.saved ? saved++ : lost++;
    }
    // Les bots utilisent les trois actions, et les lieux sont tantôt sauvés, tantôt perdus.
    expect(actions.batir).toBeGreaterThan(0);
    expect(actions.proteger).toBeGreaterThan(0);
    expect(actions.echanger).toBeGreaterThan(0);
    expect(saved).toBeGreaterThan(0);
    expect(lost).toBeGreaterThan(0);
  });
});

describe('sauvegarde', () => {
  it('reprend une partie en cours à l’identique après rechargement', () => {
    const mem = new Map<string, string>();
    const storage = { getItem: (k: string) => mem.get(k) ?? null, setItem: (k: string, v: string) => void mem.set(k, v), removeItem: (k: string) => void mem.delete(k) };
    let s = runDraftBots(createGame(PLAYERS, 9));
    s = runDraftBots(chooseCharacter(s, 'j1', 'sabine'));
    s = lockBotChoices(startTurns(s));
    saveGame(s, storage);
    const restored = loadGame(storage)!;
    expect(restored).toEqual(s);
    // La suite de la partie est identique depuis l'original et depuis la sauvegarde.
    const a = autoPlay(s);
    const b = autoPlay(restored);
    expect(scoreLines(b)).toEqual(scoreLines(a));
    clearGame(storage);
    expect(loadGame(storage)).toBeNull();
    storage.setItem('vallee-des-dix:partie', '{corrompu');
    expect(loadGame(storage)).toBeNull();
  });

  it('enchaîne les trois saisons avec les bons lieux et le revenu de saison', () => {
    let s = runDraftBots(createGame(PLAYERS, 5));
    s = chooseCharacter(s, 'j1', 'tilio');
    s = runDraftBots(s);
    const expected = [['gue', 'berges'], ['foret', 'ruines'], ['col', 'berges']];
    for (let season = 0; season < 3; season++) {
      expect(s.phase).toBe('seasonStart');
      expect(s.lieux.map((l) => l.id)).toEqual(expected[season]);
      s = startTurns(s);
      for (let t = 0; t < 4; t++) {
        for (const p of s.players) s = submitChoice(s, p.id, { cardUid: p.hand[0].uid, action: 'echanger' });
        s = continueAfterReveal(resolveTurn(s));
      }
      expect(s.phase).toBe('seasonEnd');
      const before = s.players.map((p) => p.eclats);
      s = continueAfterSeasonEnd(s);
      if (season < 2) expect(s.players.map((p) => p.eclats)).toEqual(before.map((e) => e + 5));
    }
    expect(s.phase).toBe('finished');
    // 5 éclats × 3 saisons + 4 échanges × 2 × 3 saisons.
    expect(s.players.every((p) => p.eclats === 15 + 24)).toBe(true);
  });
});
