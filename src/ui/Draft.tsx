import { useEffect, useState } from 'react';
import { CHARACTERS, FAMILIES, getCharacter, getFamily } from '../catalog/characters';
import { currentDrafter, getPlayer, takenFamilies } from '../game/engine';
import type { GameState } from '../game/types';
import { CharacterCardView } from './cards';
import { Modal } from './Modal';

export function Draft({ state, onPick, onBotPick }: { state: GameState; onPick: (characterId: string) => void; onBotPick: () => void }) {
  const drafter = currentDrafter(state);
  const humanTurn = drafter ? getPlayer(state, drafter).isHuman : false;
  const taken = takenFamilies(state);
  const [zoom, setZoom] = useState<string | null>(null);

  // Les bots choisissent l'un après l'autre, avec une courte pause pour qu'on voie leurs choix.
  useEffect(() => {
    if (!drafter || humanTurn) return;
    const t = setTimeout(onBotPick, 900);
    return () => clearTimeout(t);
  }, [drafter, humanTurn, onBotPick]);

  const zoomed = zoom ? getCharacter(zoom) : null;

  return (
    <div className="screen draft-screen">
      <header className="draft-header">
        <div>
          <h1>Choix des personnages</h1>
          <p className="muted">L’ordre de choix a été tiré au sort. Une seule famille par joueur.</p>
        </div>
        <ol className="draft-order">
          {state.draftOrder.map((id, i) => {
            const p = getPlayer(state, id);
            const c = p.characterId ? getCharacter(p.characterId) : null;
            return (
              <li key={id} className={i === state.draftIndex ? 'current' : ''} style={{ '--owner': p.color } as React.CSSProperties}>
                <span className="order-num">{i + 1}</span>
                <span className="emblem">{p.emblem}</span>
                <span>
                  <b>{p.name}</b>
                  <small>{c ? `${c.name} · ${getFamily(c.familyId).kind}` : i === state.draftIndex ? (p.isHuman ? 'À vous de choisir' : 'Choisit…') : 'En attente'}</small>
                </span>
              </li>
            );
          })}
        </ol>
      </header>
      <div className="family-grid">
        {FAMILIES.map((f) => {
          const isTaken = taken.has(f.id);
          return (
            <section key={f.id} className={`family ${isTaken ? 'taken' : ''}`} style={{ '--family': f.color } as React.CSSProperties}>
              <h3>{f.name}<small>{f.kind}{isTaken ? ' · prise' : ''}</small></h3>
              <div className="family-chars">
                {CHARACTERS.filter((c) => c.familyId === f.id).map((c) => (
                  <CharacterCardView key={c.id} character={c} size="mini" disabled={isTaken} onClick={() => setZoom(c.id)} />
                ))}
              </div>
            </section>
          );
        })}
      </div>
      {zoomed && (
        <Modal onClose={() => setZoom(null)}>
          <div className="zoom-layout">
            <CharacterCardView character={zoomed} size="large" />
            <div className="zoom-info">
              <h2>{zoomed.name}</h2>
              <p className="muted">{getFamily(zoomed.familyId).name} · {getFamily(zoomed.familyId).kind}</p>
              <h4>Pouvoir</h4>
              <p>{zoomed.power.text ?? <i>Texte à recopier depuis la carte illustrée. Il n’est pas actif en mode découverte.</i>}</p>
              <h4>Talent de famille</h4>
              <p>{getFamily(zoomed.familyId).talent.text ?? <i>Texte à recopier depuis la carte illustrée. Il n’est pas actif en mode découverte.</i>}</p>
              <div className="zoom-actions">
                <button className="btn" onClick={() => setZoom(null)}>Retour</button>
                <button
                  className="btn primary"
                  disabled={!humanTurn || taken.has(zoomed.familyId)}
                  onClick={() => {
                    onPick(zoomed.id);
                    setZoom(null);
                  }}
                >
                  {humanTurn ? `Choisir ${zoomed.name}` : 'Patientez, ce n’est pas votre tour'}
                </button>
              </div>
            </div>
          </div>
        </Modal>
      )}
    </div>
  );
}
