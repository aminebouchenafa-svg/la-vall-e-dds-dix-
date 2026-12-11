import { useEffect, useMemo, useState } from 'react';
import { getCharacter, getFamily, ONCE_PER_GAME } from '../catalog/characters';
import { LIEU_SHORT, LIEUX, SEASONS } from '../catalog/lieux';
import { getSeasonCard } from '../catalog/seasonCards';
import type { LieuId } from '../catalog/types';
import { lockDeferredBots, resolveIfReady, settleBots, advance } from '../game/controller';
import {
  ACTION_LABEL,
  actorCtx,
  announcedChoices,
  canDeclareLastRun,
  declareLastRun,
  decidePreThreat,
  getPlayer,
  preThreatOptions,
  prestigeSoFar,
  previewChoice,
  scoreLines,
  seasonEndOptions,
  submitChoice,
  threshold,
  TURNS_PER_SEASON,
  useSeasonEndPower,
} from '../game/engine';
import { availableActionPowers, ownReinforcements, type ActionOutcome } from '../game/powers';
import type { ActionType, Choice, GameState, Player, RevealEntry } from '../game/types';
import { CharacterCardView, LieuCardView, SeasonCardView } from './cards';
import { EclatIcon, LieuIcon, PassArrow, PrestigeIcon, ShieldIcon } from './icons';
import { Modal } from './Modal';

interface Props {
  state: GameState;
  onChange: (s: GameState) => void;
  onHome: () => void;
  onRules: () => void;
  onNewGame: () => void;
}

const plural = (n: number, word: string) => `${n} ${word}${Math.abs(n) > 1 ? 's' : ''}`;

export function Game({ state, onChange, onHome, onRules, onNewGame }: Props) {
  const human = state.players.find((p) => p.isHuman)!;
  const [pending, setPending] = useState<Choice | null>(null);
  const [modalCard, setModalCard] = useState<string | null>(null);
  const [zoomLieu, setZoomLieu] = useState<LieuId | null>(null);
  const [zoomTemplate, setZoomTemplate] = useState<string | null>(null);
  const [viewPlayer, setViewPlayer] = useState<string | null>(null);
  const [showLog, setShowLog] = useState(false);

  // Le choix en cours de préparation est oublié à chaque nouveau tour.
  const turnKey = `${state.season}-${state.turn}-${state.phase}`;
  useEffect(() => {
    setPending(null);
    setModalCard(null);
  }, [turnKey]);

  if (state.phase === 'finished') return <FinalScreen state={state} onHome={onHome} onNewGame={onNewGame} />;

  const season = SEASONS[state.season];
  const opponents = state.players.filter((p) => !p.isHuman).sort((a, b) => a.seat - b.seat);
  const left = opponents.slice(0, Math.ceil(opponents.length / 2));
  const right = opponents.slice(Math.ceil(opponents.length / 2));
  const humanLocked = !!state.choices[human.id];
  const deferred = state.deferred.includes(human.id);
  const announced = announcedChoices(state, human.id);

  const confirm = () => {
    if (!pending) return;
    let s = submitChoice(state, human.id, pending);
    s = resolveIfReady(lockDeferredBots(s));
    setPending(null);
    onChange(s);
  };

  return (
    <div className="screen game-screen">
      <header className="topbar">
        <div className="tb-season">
          <span className="tb-numeral">{season.numeral}</span>
          <span>{season.name}</span>
        </div>
        <div className="tb-item">Tour <b>{Math.min(state.turn, TURNS_PER_SEASON)}</b> / {TURNS_PER_SEASON}</div>
        <div className="tb-item tb-pass">
          Passage <PassArrow dir={season.pass} /> à {season.pass}
        </div>
        <div className="tb-item">Seuil des lieux : <b>{threshold(state.players.length)}</b> <ShieldIcon size={16} /></div>
        {state.mode === 'pouvoirs' ? <div className="tb-chip">Avec pouvoirs</div> : <div className="tb-chip muted">Découverte</div>}
        <div className="tb-spacer" />
        <button className="btn small ghost" onClick={() => setShowLog(true)}>Journal</button>
        <button className="btn small ghost" onClick={onRules}>Règles</button>
        <button className="btn small ghost" onClick={onHome}>Accueil</button>
      </header>

      <main className="board">
        <aside className="opponents">{left.map((p) => <OpponentPanel key={p.id} state={state} player={p} onOpen={() => setViewPlayer(p.id)} />)}</aside>
        <section className="lieux">
          {state.lieux.map((l) => <LieuZone key={l.id} state={state} lieuId={l.id} onZoom={() => setZoomLieu(l.id)} onCard={setZoomTemplate} />)}
        </section>
        <aside className="opponents">{right.map((p) => <OpponentPanel key={p.id} state={state} player={p} onOpen={() => setViewPlayer(p.id)} />)}</aside>
      </main>

      <section className="me-row" style={{ '--owner': human.color } as React.CSSProperties}>
        <MyPanel state={state} player={human} onOpen={() => setViewPlayer(human.id)} />
        <div className="city">
          <div className="section-label">Ma cité · {plural(human.city.length, 'bâtiment')}</div>
          <div className="city-cards">
            {human.city.length === 0 && <span className="muted small">Aucun bâtiment pour l’instant.</span>}
            {human.city.map((b) => <SeasonCardView key={b.uid} template={getSeasonCard(b.templateId)} size="mini" onClick={() => setModalCard(`city:${b.uid}`)} />)}
          </div>
        </div>
      </section>

      <section className="hand-row">
        {state.phase === 'choosing' && (
          <div className="hand-status">
            {humanLocked ? (
              <span className="status-ok">Choix verrouillé. En attente des autres joueurs…</span>
            ) : pending ? (
              <PendingBar state={state} playerId={human.id} choice={pending} onEdit={() => setModalCard(pending.cardUid)} onCancel={() => setPending(null)} onConfirm={confirm} />
            ) : deferred && announced.length === 0 ? (
              <span>Dernière course : attendez que les autres joueurs aient choisi.</span>
            ) : (
              <span>
                Touchez une carte de votre main pour choisir une action.
                {canDeclareLastRun(state, human.id) && (
                  <button className="btn small power" onClick={() => onChange(settleBots(declareLastRun(state, human.id)))}>
                    Dernière course : choisir après les annonces
                  </button>
                )}
              </span>
            )}
          </div>
        )}
        {deferred && announced.length > 0 && !humanLocked && (
          <div className="announced">
            <span className="section-label">Annonces (Dernière course)</span>
            {announced.map((a) => {
              const p = getPlayer(state, a.playerId);
              return (
                <span key={a.playerId} className="announce" style={{ '--owner': p.color } as React.CSSProperties}>
                  <b>{p.emblem} {p.name}</b> : {ACTION_LABEL[a.choice.action]} {getSeasonCard(a.templateId).name}
                  {a.choice.lieu ? ` (${LIEU_SHORT[a.choice.lieu]})` : ''}
                </span>
              );
            })}
          </div>
        )}
        <div className="hand">
          {human.hand.map((c) => (
            <SeasonCardView
              key={c.uid}
              template={getSeasonCard(c.templateId)}
              size="hand"
              selected={pending?.cardUid === c.uid}
              dim={humanLocked || (state.phase === 'choosing' && deferred && announced.length === 0)}
              onClick={() => setModalCard(c.uid)}
            />
          ))}
        </div>
      </section>

      {modalCard && modalCard.startsWith('city:') && (
        <CardInfoModal templateId={human.city.find((b) => `city:${b.uid}` === modalCard)!.templateId} onClose={() => setModalCard(null)} />
      )}
      {modalCard && !modalCard.startsWith('city:') && human.hand.some((c) => c.uid === modalCard) && (
        <ActionModal
          state={state}
          playerId={human.id}
          cardUid={modalCard}
          initial={pending?.cardUid === modalCard ? pending : null}
          canAct={state.phase === 'choosing' && !humanLocked && !(deferred && announced.length === 0)}
          onClose={() => setModalCard(null)}
          onChoose={(c) => {
            setPending(c);
            setModalCard(null);
          }}
        />
      )}
      {zoomLieu && (
        <Modal onClose={() => setZoomLieu(null)}>
          <div className="zoom-layout">
            <LieuCardView lieu={zoomLieu} size="large" />
            <div className="zoom-info">
              <h2>{LIEUX[zoomLieu].name}</h2>
              <p>Protections : <b>{state.lieux.find((l) => l.id === zoomLieu)?.reinforcements.reduce((s, r) => s + r.protection, 0) ?? 0}</b> / {threshold(state.players.length)}</p>
              <p className="muted">Une carte engagée apporte 2 protections si son symbole est {LIEU_SHORT[zoomLieu]}, 1 sinon.</p>
              <div className="city-cards wrap">
                {state.lieux.find((l) => l.id === zoomLieu)?.reinforcements.map((r) => (
                  <SeasonCardView key={r.uid} template={getSeasonCard(r.templateId)} size="mini" owner={getPlayer(state, r.ownerId)} badge={<span className="prot-badge">+{r.protection}</span>} />
                ))}
              </div>
            </div>
          </div>
        </Modal>
      )}
      {zoomTemplate && <CardInfoModal templateId={zoomTemplate} onClose={() => setZoomTemplate(null)} />}
      {viewPlayer && <PlayerModal state={state} player={getPlayer(state, viewPlayer)} onClose={() => setViewPlayer(null)} />}
      {showLog && (
        <Modal onClose={() => setShowLog(false)} className="log-modal">
          <h2>Journal de la partie</h2>
          <ol className="log">{[...state.log].reverse().map((l, i) => <li key={i}>{l}</li>)}</ol>
        </Modal>
      )}

      {state.phase === 'seasonStart' && <SeasonStartOverlay state={state} onContinue={() => onChange(advance(state))} />}
      {state.phase === 'reveal' && <RevealOverlay state={state} onContinue={() => onChange(advance(state))} />}
      {state.phase === 'preThreat' && getPlayer(state, state.pendingPreThreat[0]).isHuman && (
        <PreThreatOverlay state={state} playerId={human.id} onDecide={(id) => onChange(settleBots(decidePreThreat(state, human.id, id)))} />
      )}
      {state.phase === 'seasonEnd' && (
        <SeasonEndOverlay
          state={state}
          playerId={human.id}
          onUsePower={(id) => onChange(useSeasonEndPower(state, human.id, id))}
          onContinue={() => onChange(advance(state))}
        />
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------------------------

function PowerChips({ state, player }: { state: GameState; player: Player }) {
  if (state.mode !== 'pouvoirs' || !player.characterId) return null;
  const c = getCharacter(player.characterId);
  return (
    <div className="power-chips">
      <span className={`chip ${player.powers.personnageUsed ? 'used' : ''}`} title={c.power.text ?? ''}>
        {c.power.name} · {player.powers.personnageUsed ? 'utilisé' : 'disponible'}
      </span>
      <span className={`chip ${player.powers.talentUsed ? 'used' : ''}`} title={getFamily(c.familyId).talent.text ?? ''}>
        Talent · {player.powers.talentUsed ? 'utilisé' : 'disponible'}
      </span>
    </div>
  );
}

function OpponentPanel({ state, player, onOpen }: { state: GameState; player: Player; onOpen: () => void }) {
  const c = player.characterId ? getCharacter(player.characterId) : null;
  const status =
    state.phase !== 'choosing' ? null : state.choices[player.id] ? 'A choisi' : state.deferred.includes(player.id) ? 'Dernière course…' : 'Réfléchit…';
  return (
    <button className="opponent" onClick={onOpen} style={{ '--owner': player.color } as React.CSSProperties}>
      <div className="op-head">
        <span className="emblem">{player.emblem}</span>
        <div>
          <b>{player.name}</b>
          <small>{c ? `${c.name} · ${getFamily(c.familyId).kind}` : ''}</small>
        </div>
      </div>
      <div className="op-body">
        {c && <CharacterCardView character={c} size="mini" />}
        <div className="op-stats">
          <span><EclatIcon size={16} /> {player.eclats}</span>
          <span><PrestigeIcon size={16} /> {prestigeSoFar(player)}</span>
          <span>Main : {player.hand.length}</span>
          <span>Cité : {player.city.length}</span>
        </div>
      </div>
      <PowerChips state={state} player={player} />
      {status && <div className={`op-status ${status === 'A choisi' ? 'ok' : ''}`}>{status}</div>}
      <span className="op-link">Voir la cité ›</span>
    </button>
  );
}

function MyPanel({ state, player, onOpen }: { state: GameState; player: Player; onOpen: () => void }) {
  const c = player.characterId ? getCharacter(player.characterId) : null;
  return (
    <div className="my-panel">
      {c && <CharacterCardView character={c} size="mini" onClick={onOpen} />}
      <div className="my-stats">
        <b>{player.emblem} {player.name}{c ? ` · ${c.name}` : ''}</b>
        <div className="stat-line">
          <span className="big-stat"><EclatIcon size={22} /> {player.eclats}</span>
          <span className="big-stat"><PrestigeIcon size={22} /> {prestigeSoFar(player)}</span>
          <small className="muted">prestige gagné (hors bâtiments)</small>
        </div>
        <PowerChips state={state} player={player} />
      </div>
    </div>
  );
}

function LieuZone({ state, lieuId, onZoom, onCard }: { state: GameState; lieuId: LieuId; onZoom: () => void; onCard: (templateId: string) => void }) {
  const lieu = state.lieux.find((l) => l.id === lieuId)!;
  const limit = threshold(state.players.length);
  const total = lieu.reinforcements.reduce((s, r) => s + r.protection, 0);
  const byPlayer = state.players
    .map((p) => ({ p, prot: lieu.reinforcements.filter((r) => r.ownerId === p.id).reduce((s, r) => s + r.protection, 0) }))
    .filter((x) => x.prot > 0);
  const best = Math.max(0, ...byPlayer.map((x) => x.prot));
  return (
    <div className={`lieu-zone ${total >= limit ? 'safe' : ''}`} data-lieu={lieuId}>
      <div className="lz-head">
        <LieuCardView lieu={lieuId} onClick={onZoom} />
        <div className="lz-info">
          <h3><LieuIcon lieu={lieuId} size={22} /> {LIEUX[lieuId].name}</h3>
          <div className="pips" aria-label={`${total} protections sur ${limit}`}>
            {Array.from({ length: Math.max(limit, total) }, (_, i) => <span key={i} className={`pip ${i < total ? 'on' : ''} ${i >= limit ? 'extra' : ''}`} />)}
          </div>
          <div className="lz-total">
            <b>{total}</b> / {limit} protections {total >= limit ? <span className="tag ok">sauvé si rien ne change</span> : <span className="tag warn">menacé</span>}
          </div>
          <div className="lz-owners">
            {byPlayer.map(({ p, prot }) => (
              <span key={p.id} className={`owner-chip ${prot === best ? 'lead' : ''}`} style={{ '--owner': p.color } as React.CSSProperties}>
                {p.emblem} {prot}
              </span>
            ))}
          </div>
        </div>
      </div>
      <div className="lz-cards">
        {lieu.reinforcements.length === 0 && <span className="muted small">Aucun renfort.</span>}
        {lieu.reinforcements.map((r) => {
          const owner = getPlayer(state, r.ownerId);
          return (
            <SeasonCardView
              key={r.uid}
              template={getSeasonCard(r.templateId)}
              size="mini"
              owner={owner}
              onClick={() => onCard(r.templateId)}
              badge={<span className="prot-badge">+{r.protection}</span>}
            />
          );
        })}
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------------------------
// Choix d'action
// ---------------------------------------------------------------------------------------------

function describeOutcome(o: ActionOutcome, eclatsBefore: number): string[] {
  const lines: string[] = [];
  if (o.action === 'batir') {
    const c = o.cost!;
    const parts = [`imprimé ${c.printed}`];
    if (c.chain) parts.push(`chaînage −${c.chain}`);
    if (c.powers) parts.push(`pouvoirs −${c.powers}`);
    if (c.extra) parts.push(`supplément +${c.extra}`);
    lines.push(`Prix réel : ${plural(c.price, 'éclat')} (${parts.join(', ')})`);
    lines.push(o.income ? `Revenu versé après le paiement : +${o.income}` : 'Aucun revenu de construction');
    lines.push(`Prestige du bâtiment en fin de partie : ${o.template.prestige}`);
  } else if (o.action === 'proteger') {
    const bonus = o.protectionBonus ? ` + ${o.protectionBonus} de bonus` : '';
    lines.push(`Protection apportée à ${LIEU_SHORT[o.lieu!]} : ${o.baseProtection}${bonus} = ${o.baseProtection! + o.protectionBonus!}`);
    lines.push(o.template.symbol === o.lieu || o.effects.some((e) => e.matchSymbol) ? 'Symbole identique au lieu : 2 de base' : 'Symbole différent du lieu : 1 de base');
  } else {
    lines.push('La carte est défaussée face visible.');
  }
  for (const e of o.effects) lines.push(`${e.name} : ${e.summary}`);
  if (o.prestige) lines.push(`Prestige gagné tout de suite : +${o.prestige}`);
  lines.push(`Éclats après l’action : ${eclatsBefore + o.eclatsDelta}`);
  return lines;
}

function ActionModal({ state, playerId, cardUid, initial, canAct, onChoose, onClose }: {
  state: GameState;
  playerId: string;
  cardUid: string;
  initial: Choice | null;
  canAct: boolean;
  onChoose: (c: Choice) => void;
  onClose: () => void;
}) {
  const player = getPlayer(state, playerId);
  const tpl = getSeasonCard(player.hand.find((c) => c.uid === cardUid)!.templateId);
  const [action, setAction] = useState<ActionType | null>(initial?.action ?? null);
  const [lieu, setLieu] = useState<LieuId | undefined>(initial?.lieu);
  const [usePower, setUsePower] = useState(!!initial?.usePower);
  const [useTalent, setUseTalent] = useState(!!initial?.useTalent);
  const [targetUid, setTargetUid] = useState<string | undefined>(initial?.targetUid);
  const ctx = actorCtx(state, playerId);

  const pick = (a: ActionType, l?: LieuId) => {
    setAction(a);
    setLieu(l);
    setUsePower(false);
    setUseTalent(false);
  };

  // Disponibilité de chaque action, en tenant compte des pouvoirs qui pourraient la rendre possible.
  const legalAny = (c: Choice) =>
    [{}, { usePower: true }, { useTalent: true }, { usePower: true, useTalent: true }].some((f) => previewChoice(state, playerId, { ...c, ...f }).legal);
  const basic = (c: Choice) => previewChoice(state, playerId, c);
  const build = basic({ cardUid, action: 'batir' });
  const canBuild = legalAny({ cardUid, action: 'batir' });

  const choice: Choice | null = action && (action !== 'proteger' || lieu) ? { cardUid, action, lieu, usePower, useTalent, targetUid } : null;
  const outcome = choice ? previewChoice(state, playerId, choice) : null;
  const powers = action ? availableActionPowers(ctx, tpl, action, lieu, targetUid) : {};
  const boostTargets = powers.personnage?.boost ? ownReinforcements(ctx) : [];
  const boostUid = powers.personnage?.boost?.uid;

  return (
    <Modal onClose={onClose} className="action-modal">
      <div className="zoom-layout">
        <SeasonCardView template={tpl} size="large" />
        <div className="zoom-info">
          <h2>{tpl.name}</h2>
          <p className="muted">
            {SEASONS[tpl.season].name} · symbole <LieuIcon lieu={tpl.symbol} size={16} /> {LIEU_SHORT[tpl.symbol]} · coût {tpl.cost} · prestige {tpl.prestige}
            {tpl.income ? ` · revenu +${tpl.income}` : ''}
          </p>
          {!canAct ? (
            <p className="muted">Vous ne pouvez pas jouer de carte pour le moment.</p>
          ) : (
            <>
              <div className="action-list">
                <button className={`action-btn ${action === 'batir' ? 'on' : ''}`} disabled={!canBuild} onClick={() => pick('batir')}>
                  <b>Bâtir</b>
                  <span>
                    {canBuild || build.legal ? `${plural(build.cost!.price, 'éclat')}${build.cost!.chain ? ' (chaînage −1)' : ''}` : build.reason}
                    {tpl.income ? ` · +${tpl.income} après paiement` : ''}
                  </span>
                </button>
                {state.lieux.map((l) => {
                  const o = basic({ cardUid, action: 'proteger', lieu: l.id });
                  return (
                    <button key={l.id} className={`action-btn ${action === 'proteger' && lieu === l.id ? 'on' : ''}`} onClick={() => pick('proteger', l.id)}>
                      <b>Protéger {LIEU_SHORT[l.id]}</b>
                      <span><ShieldIcon size={14} /> +{o.baseProtection}</span>
                    </button>
                  );
                })}
                <button className={`action-btn ${action === 'echanger' ? 'on' : ''}`} onClick={() => pick('echanger')}>
                  <b>Échanger</b>
                  <span><EclatIcon size={14} /> +2</span>
                </button>
              </div>
              {action && (powers.personnage || powers.talent || usePower || useTalent) && (
                <div className="power-toggles">
                  {powers.personnage && (
                    <label className={`toggle ${usePower ? 'on' : ''}`}>
                      <input type="checkbox" checked={usePower} onChange={(e) => setUsePower(e.target.checked)} />
                      Utiliser <b>{powers.personnage.name}</b> : {powers.personnage.summary}
                    </label>
                  )}
                  {usePower && boostTargets.length > 1 && (
                    <div className="target-pick">
                      <span>Carte renforcée :</span>
                      {boostTargets.map((t) => (
                        <button key={t.uid} className={`btn small ${t.uid === boostUid ? 'primary' : ''}`} onClick={() => setTargetUid(t.uid)}>
                          {getSeasonCard(state.lieux.flatMap((l) => l.reinforcements).find((r) => r.uid === t.uid)!.templateId).name} ({LIEU_SHORT[t.lieu]}, {t.total}/{ctx.threshold})
                        </button>
                      ))}
                    </div>
                  )}
                  {powers.talent && (
                    <label className={`toggle ${useTalent ? 'on' : ''}`}>
                      <input type="checkbox" checked={useTalent} onChange={(e) => setUseTalent(e.target.checked)} />
                      Utiliser le <b>talent de famille</b> : {powers.talent.summary}
                    </label>
                  )}
                  <small className="muted">{ONCE_PER_GAME}</small>
                </div>
              )}
              {outcome && (
                <div className={`preview ${outcome.legal ? '' : 'bad'}`}>
                  {outcome.legal ? describeOutcome(outcome, player.eclats).map((l, i) => <div key={i}>{l}</div>) : <div>{outcome.reason}</div>}
                </div>
              )}
              <div className="zoom-actions">
                <button className="btn" onClick={onClose}>Retour</button>
                <button className="btn primary" disabled={!outcome?.legal} onClick={() => choice && onChoose(choice)}>
                  Choisir cette action
                </button>
              </div>
            </>
          )}
        </div>
      </div>
    </Modal>
  );
}

function PendingBar({ state, playerId, choice, onEdit, onCancel, onConfirm }: {
  state: GameState;
  playerId: string;
  choice: Choice;
  onEdit: () => void;
  onCancel: () => void;
  onConfirm: () => void;
}) {
  const o = previewChoice(state, playerId, choice);
  const what =
    choice.action === 'batir'
      ? `Bâtir ${o.template.name} pour ${plural(o.cost!.price, 'éclat')}`
      : choice.action === 'proteger'
        ? `Protéger ${LIEU_SHORT[choice.lieu!]} avec ${o.template.name} (+${o.baseProtection! + o.protectionBonus!})`
        : `Échanger ${o.template.name} (+${o.eclatsDelta} éclats)`;
  const extras = o.effects.map((e) => e.name).join(', ');
  return (
    <div className="pending-bar">
      <span>Votre choix : <b>{what}</b>{extras ? ` · ${extras}` : ''}</span>
      <button className="btn small" onClick={onEdit}>Modifier</button>
      <button className="btn small ghost" onClick={onCancel}>Annuler</button>
      <button className="btn small primary" onClick={onConfirm}>Confirmer</button>
    </div>
  );
}

function CardInfoModal({ templateId, onClose }: { templateId: string; onClose: () => void }) {
  const tpl = getSeasonCard(templateId);
  return (
    <Modal onClose={onClose}>
      <div className="zoom-layout">
        <SeasonCardView template={tpl} size="large" />
        <div className="zoom-info">
          <h2>{tpl.name}</h2>
          <p>{SEASONS[tpl.season].name} · symbole {LIEU_SHORT[tpl.symbol]}</p>
          <p>Coût {tpl.cost} · Prestige {tpl.prestige} · Revenu {tpl.income || '–'}</p>
        </div>
      </div>
    </Modal>
  );
}

function PlayerModal({ state, player, onClose }: { state: GameState; player: Player; onClose: () => void }) {
  const c = player.characterId ? getCharacter(player.characterId) : null;
  const fam = c ? getFamily(c.familyId) : null;
  return (
    <Modal onClose={onClose} className="player-modal">
      <div className="zoom-layout">
        {c && <CharacterCardView character={c} size="large" />}
        <div className="zoom-info">
          <h2 style={{ color: player.color }}>{player.emblem} {player.name}</h2>
          {c && fam && (
            <>
              <p className="muted">{c.name} · {fam.name} ({fam.kind})</p>
              <h4>{c.power.name ?? 'Pouvoir'} {state.mode === 'pouvoirs' && <small>({player.powers.personnageUsed ? 'utilisé' : 'disponible'})</small>}</h4>
              <p>{c.power.text ?? <i>Texte à fournir.</i>}</p>
              <h4>Talent de famille {state.mode === 'pouvoirs' && <small>({player.powers.talentUsed ? 'utilisé' : 'disponible'})</small>}</h4>
              <p>{fam.talent.text ?? <i>Texte à fournir.</i>}</p>
              {state.mode !== 'pouvoirs' && <p className="muted small">Mode découverte : pouvoirs inactifs.</p>}
            </>
          )}
          <p><EclatIcon size={16} /> {player.eclats} éclats · <PrestigeIcon size={16} /> {prestigeSoFar(player)} prestige gagné · main : {player.hand.length} carte(s) (secrète)</p>
          <h4>Cité ({player.city.length})</h4>
          <div className="city-cards wrap">
            {player.city.length === 0 && <span className="muted small">Aucun bâtiment.</span>}
            {player.city.map((b) => <SeasonCardView key={b.uid} template={getSeasonCard(b.templateId)} size="mini" />)}
          </div>
        </div>
      </div>
    </Modal>
  );
}

// ---------------------------------------------------------------------------------------------
// Écrans de transition
// ---------------------------------------------------------------------------------------------

function Overlay({ title, subtitle, children, action, onAction }: { title: string; subtitle?: string; children: React.ReactNode; action: string; onAction: () => void }) {
  return (
    <div className="overlay">
      <div className="overlay-panel">
        <h2>{title}</h2>
        {subtitle && <p className="muted">{subtitle}</p>}
        <div className="overlay-body">{children}</div>
        <div className="overlay-actions">
          <button className="btn primary big" onClick={onAction}>{action}</button>
        </div>
      </div>
    </div>
  );
}

function SeasonStartOverlay({ state, onContinue }: { state: GameState; onContinue: () => void }) {
  const season = SEASONS[state.season];
  return (
    <Overlay
      title={`Saison ${season.numeral} · ${season.name}`}
      subtitle={state.season === 0 ? 'Mise en place de la partie' : 'Nouvelle saison'}
      action={state.season === 0 ? 'Commencer le Dégel' : `Commencer ${season.name === 'Brumes' ? 'les Brumes' : 'le Grand Gel'}`}
      onAction={onContinue}
    >
      <div className="season-lieux">
        {season.lieux.map((l) => (
          <div key={l} className="season-lieu"><LieuCardView lieu={l} /><span>{LIEUX[l].name} menacé</span></div>
        ))}
      </div>
      <ul className="facts">
        <li>Chaque joueur reçoit 5 cartes de la saison et <b>5 éclats</b>.</li>
        <li>Les mains passent <b>à {season.pass}</b> <PassArrow dir={season.pass} /> après chacun des trois premiers tours.</li>
        <li>Un lieu est sauvé avec au moins <b>{threshold(state.players.length)} protections</b>.</li>
      </ul>
      {state.notices.length > 0 && <ul className="notices">{state.notices.map((n, i) => <li key={i}>{n}</li>)}</ul>}
      <table className="score-table">
        <thead><tr><th>Ordre de choix</th><th>Joueur</th><th>Personnage</th><th>Éclats</th><th>Prestige</th></tr></thead>
        <tbody>
          {state.draftOrder.map((id, i) => {
            const p = getPlayer(state, id);
            const c = getCharacter(p.characterId!);
            return (
              <tr key={id} style={{ '--owner': p.color } as React.CSSProperties}>
                <td>{i + 1}</td><td className="owner-cell">{p.emblem} {p.name}</td><td>{c.name} · {getFamily(c.familyId).kind}</td><td>{p.eclats}</td><td>{prestigeSoFar(p)}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </Overlay>
  );
}

function revealText(e: RevealEntry): string {
  if (e.action === 'batir') return `bâtit · −${e.pricePaid} éclat${e.pricePaid! > 1 ? 's' : ''}${e.chainDiscount ? ' (chaînage)' : ''}${e.income ? ` · revenu +${e.income}` : ''}`;
  if (e.action === 'proteger') return `protège ${LIEU_SHORT[e.lieu!]} · +${e.protection} protection${e.protection! > 1 ? 's' : ''}`;
  return `échange · +${e.gain} éclat${e.gain! > 1 ? 's' : ''}`;
}

function RevealOverlay({ state, onContinue }: { state: GameState; onContinue: () => void }) {
  const last = state.turn >= TURNS_PER_SEASON;
  const season = SEASONS[state.season];
  return (
    <Overlay
      title={`Révélation · tour ${state.turn}`}
      subtitle="Tous les choix sont révélés en même temps."
      action={last ? 'Défausser les dernières cartes et résoudre les lieux' : `Passer les mains à ${season.pass}`}
      onAction={onContinue}
    >
      <div className="reveal-list">
        {state.lastReveal!.map((e) => {
          const p = getPlayer(state, e.playerId);
          return (
            <div key={e.playerId} className="reveal-row" style={{ '--owner': p.color } as React.CSSProperties}>
              <span className="emblem">{p.emblem}</span>
              <b className="reveal-name">{p.name}</b>
              <SeasonCardView template={getSeasonCard(e.templateId)} size="mini" />
              <div>
                <div><b>{ACTION_LABEL[e.action]}</b> {getSeasonCard(e.templateId).name}</div>
                <div className="muted">{revealText(e)}</div>
                {e.effects?.map((x, i) => <div key={i} className="effect">✦ {x}</div>)}
              </div>
            </div>
          );
        })}
      </div>
    </Overlay>
  );
}

function PreThreatOverlay({ state, playerId, onDecide }: { state: GameState; playerId: string; onDecide: (id: string | null) => void }) {
  const options = preThreatOptions(state, playerId);
  const c = getCharacter(getPlayer(state, playerId).characterId!);
  const limit = threshold(state.players.length);
  return (
    <div className="overlay">
      <div className="overlay-panel">
        <h2>Avant la résolution des menaces</h2>
        <p><b>{c.power.name}</b> : {c.power.text}</p>
        <p className="muted small">{ONCE_PER_GAME}</p>
        <div className="season-lieux">
          {state.lieux.map((l) => {
            const total = l.reinforcements.reduce((s, r) => s + r.protection, 0);
            return <div key={l.id} className="season-lieu"><LieuIcon lieu={l.id} size={22} /> {LIEU_SHORT[l.id]} : <b>{total}</b> / {limit}</div>;
          })}
        </div>
        <div className="option-list">
          {options.map((o) => (
            <button key={o.id} className="btn power" onClick={() => onDecide(o.id)}>{o.summary}</button>
          ))}
        </div>
        <div className="overlay-actions">
          <button className="btn" onClick={() => onDecide(null)}>Garder mon pouvoir</button>
        </div>
      </div>
    </div>
  );
}

function SeasonEndOverlay({ state, playerId, onUsePower, onContinue }: { state: GameState; playerId: string; onUsePower: (id: string) => void; onContinue: () => void }) {
  const result = state.seasonResults[state.seasonResults.length - 1];
  const options = seasonEndOptions(state, playerId);
  const season = SEASONS[state.season];
  return (
    <Overlay
      title={`Fin de saison · ${season.name}`}
      action={state.season < 2 ? `Saison suivante : ${SEASONS[state.season + 1].name}` : 'Voir le classement final'}
      onAction={onContinue}
    >
      <div className="last-cards">
        <span className="section-label">Dernières cartes défaussées (sans gain)</span>
        {result.lastCards.map((lc) => {
          const p = getPlayer(state, lc.playerId);
          return <span key={lc.playerId} className="announce" style={{ '--owner': p.color } as React.CSSProperties}>{p.emblem} {getSeasonCard(lc.templateId).name}</span>;
        })}
      </div>
      {state.notices.length > 0 && <ul className="notices">{state.notices.map((n, i) => <li key={i}>{n}</li>)}</ul>}
      <div className="results">
        {result.lieux.map((l) => (
          <div key={l.lieu} className={`result ${l.saved ? 'saved' : 'lost'}`}>
            <h3><LieuIcon lieu={l.lieu} size={22} /> {LIEUX[l.lieu].name} {l.saved ? 'sauvé' : 'perdu'}</h3>
            <p>{l.total} / {l.threshold} protections</p>
            {l.contributions.length === 0 && <p className="muted">Aucun renfort.</p>}
            <table className="score-table">
              <tbody>
                {l.awards.map((a) => {
                  const p = getPlayer(state, a.playerId);
                  const contrib = l.contributions.find((c) => c.playerId === a.playerId)!;
                  return (
                    <tr key={a.playerId} style={{ '--owner': p.color } as React.CSSProperties}>
                      <td className="owner-cell">{p.emblem} {p.name}</td>
                      <td>{plural(contrib.cards, 'carte')} · {contrib.protection} prot.</td>
                      <td>{l.saved ? `+${a.cardPoints}` : '0'}{a.majorityPoints ? ` +${a.majorityPoints} majorité` : ''}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        ))}
      </div>
      {options.length > 0 && (
        <div className="option-list">
          <span className="section-label">Vos pouvoirs de fin de saison</span>
          {options.map((o) => <button key={o.id} className="btn power" onClick={() => onUsePower(o.id)}>Utiliser {o.name} : {o.summary}</button>)}
          <small className="muted">Si vous continuez sans l’utiliser, vous le gardez pour plus tard. {ONCE_PER_GAME}</small>
        </div>
      )}
      <table className="score-table">
        <thead><tr><th>Joueur</th><th>Éclats</th><th>Prestige gagné</th><th>Bâtiments</th></tr></thead>
        <tbody>
          {[...state.players].sort((a, b) => a.seat - b.seat).map((p) => (
            <tr key={p.id} style={{ '--owner': p.color } as React.CSSProperties}>
              <td className="owner-cell">{p.emblem} {p.name}</td><td>{p.eclats}</td><td>{prestigeSoFar(p)}</td>
              <td>{p.city.length} ({p.city.reduce((s, b) => s + getSeasonCard(b.templateId).prestige, 0)} prestige)</td>
            </tr>
          ))}
        </tbody>
      </table>
    </Overlay>
  );
}

function FinalScreen({ state, onHome, onNewGame }: { state: GameState; onHome: () => void; onNewGame: () => void }) {
  const lines = useMemo(() => scoreLines(state), [state]);
  const winners = lines.filter((l) => l.winner);
  const shared = winners.length > 1;
  const tieOnPrestige = lines.length > 1 && lines[0].total === lines[1].total;
  return (
    <div className="screen final-screen">
      <h1>Fin du Grand Gel</h1>
      <p className="winner-line">
        {shared
          ? `Victoire partagée : ${winners.map((w) => getPlayer(state, w.playerId).name).join(' et ')}`
          : `${getPlayer(state, winners[0].playerId).name} ${getPlayer(state, winners[0].playerId).isHuman ? 'remportez' : 'remporte'} la Vallée des Dix !`}
      </p>
      {tieOnPrestige && !shared && <p className="muted">Égalité de prestige départagée par la réserve d’éclats.</p>}
      <table className="score-table final">
        <thead>
          <tr><th>Rang</th><th>Joueur</th><th>Lieux sauvés</th><th>Majorités</th><th>Bâtiments</th><th>Pouvoirs</th><th>Total</th><th>Éclats</th></tr>
        </thead>
        <tbody>
          {lines.map((l) => {
            const p = getPlayer(state, l.playerId);
            const c = p.characterId ? getCharacter(p.characterId) : null;
            return (
              <tr key={l.playerId} className={l.winner ? 'winner' : ''} style={{ '--owner': p.color } as React.CSSProperties}>
                <td>{l.rank}</td>
                <td className="owner-cell">{p.emblem} {p.name}{c ? ` · ${c.name}` : ''}</td>
                <td>{l.lieux}</td><td>{l.majorite}</td><td>{l.batiments}</td><td>{l.pouvoirs}</td>
                <td><b>{l.total}</b></td><td>{l.eclats}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
      <div className="final-cities">
        {lines.map((l) => {
          const p = getPlayer(state, l.playerId);
          return (
            <div key={l.playerId} className="final-city" style={{ '--owner': p.color } as React.CSSProperties}>
              <b>{p.emblem} {p.name}</b>
              <div className="city-cards wrap">{p.city.map((b) => <SeasonCardView key={b.uid} template={getSeasonCard(b.templateId)} size="mini" />)}</div>
              <ul className="small">{p.prestigeLog.filter((e) => e.source === 'pouvoir').map((e, i) => <li key={i}>{e.label} : +{e.amount}</li>)}</ul>
            </div>
          );
        })}
      </div>
      <div className="zoom-actions">
        <button className="btn" onClick={onHome}>Accueil</button>
        <button className="btn primary" onClick={onNewGame}>Nouvelle partie</button>
      </div>
    </div>
  );
}
