import { useCallback, useEffect, useState } from 'react';
import { powersModeAvailable } from './catalog/characters';
import { botDraftStep, settleBots } from './game/controller';
import { chooseCharacter, createGame, type NewPlayer } from './game/engine';
import { clearGame, loadGame, saveGame } from './game/save';
import type { GameMode, GameState } from './game/types';
import { Draft } from './ui/Draft';
import { Game } from './ui/Game';
import { Modal } from './ui/Modal';
import { Rules } from './ui/Rules';

const PLAYERS: NewPlayer[] = [
  { name: 'Vous', isHuman: true, color: '#e8b23a', emblem: '☀' },
  { name: 'Azur', isHuman: false, color: '#4fa3e3', emblem: '◆' },
  { name: 'Grenat', isHuman: false, color: '#d8566e', emblem: '▲' },
];

type Screen = 'home' | 'game' | 'rules';

export default function App() {
  const [state, setState] = useState<GameState | null>(() => {
    const saved = loadGame();
    return saved ? settleBots(saved) : null;
  });
  const [screen, setScreen] = useState<Screen>('home');
  const [rulesFrom, setRulesFrom] = useState<Screen>('home');
  const [askMode, setAskMode] = useState(false);

  // Sauvegarde locale après chaque changement d'état.
  useEffect(() => {
    if (state) saveGame(state);
  }, [state]);

  const start = (mode: GameMode) => {
    clearGame();
    setState(createGame(PLAYERS, (Math.random() * 2 ** 31) | 0, mode));
    setAskMode(false);
    setScreen('game');
  };

  const onBotPick = useCallback(() => setState((s) => (s && s.phase === 'draft' ? botDraftStep(s) : s)), []);
  const openRules = (from: Screen) => {
    setRulesFrom(from);
    setScreen('rules');
  };

  if (screen === 'rules') return <Rules onClose={() => setScreen(rulesFrom)} />;

  if (screen === 'game' && state) {
    if (state.phase === 'draft') {
      return (
        <Draft
          state={state}
          onBotPick={onBotPick}
          onRules={() => openRules('game')}
          onPick={(id) => setState(settleBots(chooseCharacter(state, state.draftOrder[state.draftIndex], id)))}
        />
      );
    }
    return (
      <Game
        state={state}
        onChange={setState}
        onHome={() => setScreen('home')}
        onRules={() => openRules('game')}
        onNewGame={() => setAskMode(true)}
      />
    );
  }

  const canResume = state && state.phase !== 'finished';
  return (
    <div className="screen home-screen">
      <div className="home-title">
        <h1>La Vallée des Dix</h1>
        <p>Trois saisons pour bâtir votre cité et sauver la vallée.</p>
      </div>
      <div className="home-actions">
        {canResume && <button className="btn primary big" onClick={() => setScreen('game')}>Reprendre</button>}
        <button className={`btn big ${canResume ? '' : 'primary'}`} onClick={() => setAskMode(true)}>Nouvelle partie</button>
        <button className="btn big ghost" onClick={() => openRules('home')}>Règles</button>
      </div>
      <p className="muted small home-foot">Partie à trois joueurs : vous contre deux adversaires contrôlés par l’application.</p>
      {askMode && (
        <Modal onClose={() => setAskMode(false)} className="mode-modal">
          <h2>Nouvelle partie</h2>
          {canResume && <p className="warn-text">La partie en cours sera remplacée.</p>}
          <div className="mode-list">
            <button className="mode-card" onClick={() => start('decouverte')}>
              <b>Mode découverte</b>
              <span>Les règles de base, sans pouvoirs. Idéal pour une première partie.</span>
            </button>
            <button className="mode-card" disabled={!powersModeAvailable()} onClick={() => start('pouvoirs')}>
              <b>Mode avec pouvoirs</b>
              <span>Chaque personnage a un pouvoir et un talent de famille, utilisables une fois par partie.</span>
            </button>
          </div>
        </Modal>
      )}
    </div>
  );
}
