import { useRef, type ReactNode } from 'react';
import { CHARACTERS, FAMILIES } from '../catalog/characters';
import { LIEU_SHORT, SEASONS } from '../catalog/lieux';
import { SEASON_CARDS } from '../catalog/seasonCards';
import { EclatIcon, LieuIcon, PrestigeIcon, ShieldIcon } from './icons';

/** Encadré « Exemple » des règles. */
function Example({ title, children }: { title?: string; children: ReactNode }) {
  return (
    <div className="rules-example">
      <div className="rules-example-title">Exemple{title ? ` · ${title}` : ''}</div>
      {children}
    </div>
  );
}

const CHAPTERS = [
  ['but', 'Le but'],
  ['mise-en-place', 'Mise en place'],
  ['saisons', 'Les saisons'],
  ['tour', 'Un tour de jeu'],
  ['batir', 'Bâtir'],
  ['proteger', 'Protéger'],
  ['echanger', 'Échanger'],
  ['passage', 'Passage des mains'],
  ['fin-saison', 'Fin de saison'],
  ['score', 'Score final'],
  ['pouvoirs', 'Pouvoirs'],
  ['personnages', 'Les 40 personnages'],
  ['cartes', 'Les cartes Saison'],
] as const;

export function Rules({ onClose }: { onClose: () => void }) {
  const body = useRef<HTMLDivElement>(null);
  const go = (id: string) => body.current?.querySelector(`#regle-${id}`)?.scrollIntoView({ behavior: 'smooth', block: 'start' });

  return (
    <div className="screen rules-screen">
      <header className="rules-header">
        <h1>Règles</h1>
        <button className="btn" onClick={onClose}>Retour</button>
      </header>
      <div className="rules-layout">
        <nav className="rules-nav" aria-label="Sommaire des règles">
          {CHAPTERS.map(([id, label]) => (
            <button key={id} className="rules-nav-item" onClick={() => go(id)}>{label}</button>
          ))}
        </nav>
        <div className="rules-body" ref={body}>
          <section id="regle-but">
            <h2>Le but</h2>
            <p>
              Dix familles se partagent la vallée. Pendant trois saisons de quatre tours, développez votre cité et protégez les lieux
              menacés. Le joueur qui a le plus de <b>prestige</b> <PrestigeIcon size={14} /> à la fin du Grand Gel gagne. Les{' '}
              <b>éclats</b> <EclatIcon size={14} /> servent de monnaie.
            </p>
          </section>

          <section id="regle-mise-en-place">
            <h2>Mise en place</h2>
            <ol>
              <li>Chaque joueur commence avec une cité vide, 0 éclat et 0 prestige.</li>
              <li>L’ordre de choix est tiré au sort. Chacun choisit à son tour un personnage d’une famille encore libre. Cet ordre sert aussi à départager les pouvoirs qui se déclenchent en même temps.</li>
              <li>Chaque saison a son propre paquet : 5 modèles de cartes, chacun en autant d’exemplaires que de joueurs (15 cartes à trois joueurs).</li>
              <li>Le Gué et les Berges sont menacés au Dégel. Chacun reçoit 5 cartes secrètes et 5 éclats.</li>
            </ol>
            <Example title="trois joueurs">
              Vous êtes tiré au sort en 2ᵉ position. Grenat choisit Éris (Astromants) : la famille des Astromants n’est plus disponible.
              Vous choisissez Ysandre (Maisons du Crépuscule), puis Azur choisit dans les huit familles restantes.
            </Example>
          </section>

          <section id="regle-saisons">
            <h2>Les saisons</h2>
            <table className="rules-table">
              <thead><tr><th>Saison</th><th>Lieux menacés</th><th>Passage des mains</th></tr></thead>
              <tbody>
                {SEASONS.map((s) => (
                  <tr key={s.id}>
                    <td>{s.numeral} · {s.name}</td>
                    <td>{s.lieux.map((l) => <span key={l} className="nowrap"><LieuIcon lieu={l} size={15} /> {LIEU_SHORT[l]} </span>)}</td>
                    <td>À {s.pass}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            <p>Au début de chaque saison, chacun reçoit 5 nouvelles cartes et <b>5 éclats</b>. Votre cité, vos éclats restants et votre prestige sont conservés d’une saison à l’autre.</p>
          </section>

          <section id="regle-tour">
            <h2>Un tour de jeu</h2>
            <p>
              Tous les joueurs choisissent <b>en même temps et en secret</b> une carte de leur main et une action :{' '}
              <b>Bâtir</b>, <b>Protéger</b> (en choisissant l’un des deux lieux menacés) ou <b>Échanger</b>. Quand tout le monde a
              confirmé, les choix sont révélés ensemble et résolus.
            </p>
            <Example title="dans l’application">
              Touchez une carte de votre main : elle s’agrandit et vous montre les trois actions avec le prix réel, la protection
              apportée ou le gain d’éclats. Choisissez une action, puis <b>Confirmer</b>. Tant que vous n’avez pas confirmé,
              <b> Modifier</b> vous permet de changer d’avis. Les adversaires ne voient pas votre main.
            </Example>
          </section>

          <section id="regle-batir">
            <h2>Bâtir</h2>
            <ul>
              <li>Payez le <b>coût réel</b> et posez la carte dans votre cité. Si vous ne pouvez pas payer, Bâtir est impossible.</li>
              <li>Le <b>revenu</b> imprimé est versé <i>juste après</i> le paiement. Il ne peut donc pas payer cette construction, et il n’est versé qu’une fois.</li>
              <li>Le <b>prestige</b> imprimé du bâtiment compte à la fin de la partie. Vous pouvez bâtir plusieurs fois le même bâtiment.</li>
              <li>
                <b>Chaînage :</b> si vous avez déjà bâti une carte du même symbole lors d’une saison <i>précédente</i>, la construction
                coûte 1 éclat de moins. La réduction reste de 1 même avec plusieurs bâtiments compatibles, et le prix ne descend pas sous 0.
              </li>
            </ul>
            <Example title="coût avant revenu">
              La <b>Balise des eaux basses</b> coûte 1 et rapporte 2. Avec 1 éclat, vous payez 1 (il vous reste 0), puis recevez 2 :
              vous finissez avec 2 éclats. Avec 0 éclat, vous ne pouvez pas la bâtir, même si elle rapporte 2.
            </Example>
            <Example title="chaînage">
              Vous bâtissez le <b>Pont des trois arches</b> (Gué, coût 3) au Dégel. Aux Brumes, la <b>Halle des passeurs</b> (Gué, coût 2)
              ne vous coûte que <b>1</b> éclat. Si vous aviez bâti les deux au Dégel, pas de réduction : le Pont a été bâti pendant la
              saison en cours. Au Grand Gel, avec deux bâtiments du Gué, le <b>Clocher du Grand Gel</b> (coût 4) coûte 3 : la réduction
              reste de 1.
            </Example>
          </section>

          <section id="regle-proteger">
            <h2>Protéger</h2>
            <p>
              Posez la carte face visible sous l’un des deux lieux menacés. Elle apporte <b>2 protections</b> <ShieldIcon size={14} /> si
              son symbole correspond au lieu, <b>1</b> sinon. Son coût, son revenu et son prestige imprimés ne comptent pas.
            </p>
            <Example>
              Au Dégel, le <b>Pont des trois arches</b> (symbole Gué) apporte 2 protections au Gué, ou 1 aux Berges.
            </Example>
          </section>

          <section id="regle-echanger">
            <h2>Échanger</h2>
            <p>Défaussez la carte face visible et gagnez <b>2 éclats</b>.</p>
            <Example>
              Vous avez 1 éclat et une main de cartes à 3. Échangez une carte que vous ne voulez pas : vous passez à 3 éclats et pourrez bâtir au tour suivant.
            </Example>
          </section>

          <section id="regle-passage">
            <h2>Passage des mains et dernière carte</h2>
            <p>
              Après chacun des trois premiers tours, tout le monde passe en même temps le reste de sa main dans le sens de la saison.
              Après le quatrième tour, chacun défausse sa dernière carte <b>sans gagner d’éclats</b> (sauf pouvoir).
            </p>
            <Example title="à trois joueurs">
              Au Dégel et au Grand Gel (à gauche), vous donnez votre main à Azur et recevez celle de Grenat. Aux Brumes (à droite),
              c’est l’inverse. Vous jouez 4 cartes sur 5 : la cinquième est défaussée à la fin de la saison.
            </Example>
          </section>

          <section id="regle-fin-saison">
            <h2>Fin de saison : les lieux menacés</h2>
            <p>On additionne les protections de chaque lieu. Le <b>seuil</b> est égal au nombre de joueurs + 1 : 4 à trois joueurs, 5 à quatre, 6 à cinq.</p>
            <ul>
              <li><b>Lieu sauvé</b> (total ≥ seuil) : chaque carte engagée rapporte <b>2 prestige</b> à son propriétaire.</li>
              <li><b>Majorité</b> : sur un lieu sauvé, le joueur qui a fourni le plus de <i>protections</i> (pas de cartes) marque <b>2 prestige</b> de plus. En cas d’égalité en tête, chacun les marque.</li>
              <li><b>Lieu perdu</b> : les renforts et la majorité ne rapportent rien.</li>
            </ul>
            <Example title="majorité partagée">
              Au Gué, Maëlle a une carte qui apporte 2 protections. Vesper a deux cartes qui apportent 1 protection chacune. Le total
              de 4 sauve le Gué. Les deux joueurs ont 2 protections : la majorité est partagée. Maëlle marque 2 + 2 = <b>4</b> prestige,
              Vesper 2 × 2 + 2 = <b>6</b> prestige.
            </Example>
            <Example title="lieu perdu">
              Aux Berges, il n’y a que 3 protections pour un seuil de 4 : le lieu est perdu. Personne ne marque de prestige, même le joueur qui en a fourni le plus.
            </Example>
            <p>Les renforts sont ensuite défaussés, les lieux de la saison suivante deviennent menacés, et chacun reçoit 5 cartes et 5 éclats.</p>
          </section>

          <section id="regle-score">
            <h2>Score final</h2>
            <p>Après le Grand Gel, chaque joueur additionne :</p>
            <ul>
              <li>le prestige des lieux sauvés, majorités comprises ;</li>
              <li>le prestige imprimé de tous les bâtiments de sa cité ;</li>
              <li>le prestige gagné grâce aux pouvoirs.</li>
            </ul>
            <p>Le plus haut total gagne. En cas d’égalité, la plus grande réserve d’éclats l’emporte ; si elle est aussi à égalité, la victoire est partagée.</p>
            <Example title="départage">
              Azur et vous terminez avec 42 prestige. Il vous reste 5 éclats et Azur en a 3 : vous gagnez. Si vous aviez tous deux 5 éclats, vous partageriez la victoire.
            </Example>
          </section>

          <section id="regle-pouvoirs">
            <h2>Pouvoirs (mode avec pouvoirs)</h2>
            <ul>
              <li>Chaque personnage a son <b>pouvoir</b> et le <b>talent</b> de sa famille. Les deux sont facultatifs et s’utilisent <b>une fois par partie</b> chacun. On peut les utiliser ensemble si leurs conditions sont réunies.</li>
              <li>Quand un pouvoir est utilisable, une case à cocher apparaît dans la fenêtre d’action, avec son effet dans l’aperçu.</li>
              <li>Les conditions « déjà » ou « lieu vide » se lisent sur la table <i>avant</i> les révélations du tour.</li>
              <li>Deux pouvoirs au même moment se résolvent dans l’ordre de choix des personnages. Avant les menaces, Vesper se déplace en premier, avant Mora.</li>
              <li>Certains effets toujours favorables sont appliqués automatiquement : Orion, Torg, le talent des Névarns et celui des Veilleurs.</li>
            </ul>
            <Example title="Ysandre">
              Aux Brumes, Ysandre bâtit le <b>Beffroi sans ombre</b> (Ruines, coût 4). Elle a bâti la Crypte aux lanternes (Ruines) au Dégel.
              Le prix est de 4 − 1 (chaînage) − 1 (Plan secret) = <b>2 éclats</b>. Plan secret lui donne aussi +1 prestige (Ruines), et le
              talent des Vampires +2 prestige, car le coût <i>imprimé</i> est d’au moins 4, même si elle a payé moins. Ensuite, son pouvoir
              et son talent sont épuisés pour le reste de la partie.
            </Example>
            <Example title="Tilio">
              Au dernier tour d’une saison, Tilio peut annoncer <b>Dernière course</b> : il voit les cartes et actions des autres avant de choisir la sienne.
            </Example>
          </section>

          <section id="regle-personnages">
            <h2>Les 40 personnages</h2>
            {FAMILIES.map((f) => (
              <div key={f.id} className="rules-family" style={{ '--family': f.color } as React.CSSProperties}>
                <h3>{f.name} <small className="muted">· {f.kind}</small></h3>
                <p className="rules-talent"><b>Talent de famille :</b> {f.talent.text ?? <i>à fournir</i>}</p>
                <dl>
                  {CHARACTERS.filter((c) => c.familyId === f.id).map((c) => (
                    <div key={c.id}>
                      <dt>{c.name} — <i>{c.power.name ?? 'pouvoir'}</i></dt>
                      <dd>{c.power.text ?? <i>à fournir</i>}</dd>
                    </div>
                  ))}
                </dl>
              </div>
            ))}
          </section>

          <section id="regle-cartes">
            <h2>Les cartes Saison</h2>
            <table className="rules-table">
              <thead><tr><th>Saison</th><th>Carte</th><th>Symbole</th><th><EclatIcon size={14} /> Coût</th><th><PrestigeIcon size={14} /> Prestige</th><th>Revenu</th></tr></thead>
              <tbody>
                {SEASON_CARDS.map((c) => (
                  <tr key={c.id}>
                    <td>{SEASONS[c.season].name}</td><td>{c.name}</td>
                    <td><LieuIcon lieu={c.symbol} size={16} /> {LIEU_SHORT[c.symbol]}</td>
                    <td>{c.cost}</td><td>{c.prestige}</td><td>{c.income || '–'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </section>
        </div>
      </div>
    </div>
  );
}
