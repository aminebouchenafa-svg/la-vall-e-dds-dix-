import { SEASON_CARDS } from '../catalog/seasonCards';
import { LIEU_SHORT, SEASONS } from '../catalog/lieux';
import { EclatIcon, LieuIcon, PrestigeIcon } from './icons';

export function Rules({ onClose }: { onClose: () => void }) {
  return (
    <div className="screen rules-screen">
      <header className="rules-header">
        <h1>Règles</h1>
        <button className="btn" onClick={onClose}>Retour</button>
      </header>
      <div className="rules-body">
        <section>
          <h2>Le but</h2>
          <p>Dix familles se partagent la vallée. Pendant trois saisons de quatre tours, développez votre cité et protégez les lieux menacés. Le joueur qui a le plus de <b>prestige</b> à la fin du Grand Gel gagne. En cas d’égalité, la plus grande réserve d’<b>éclats</b> l’emporte. Si la réserve est elle aussi à égalité, les joueurs partagent la victoire.</p>
        </section>
        <section>
          <h2>Les saisons</h2>
          <table className="rules-table">
            <thead><tr><th>Saison</th><th>Lieux menacés</th><th>Passage des mains</th></tr></thead>
            <tbody>
              {SEASONS.map((s) => (
                <tr key={s.id}><td>{s.numeral} · {s.name}</td><td>{s.lieux.map((l) => LIEU_SHORT[l]).join(' et ')}</td><td>À {s.pass}</td></tr>
              ))}
            </tbody>
          </table>
          <p>Au début de chaque saison, chaque joueur reçoit 5 cartes et 5 éclats.</p>
        </section>
        <section>
          <h2>Un tour</h2>
          <p>Tous les joueurs choisissent en secret une carte de leur main et une action, puis tout le monde révèle en même temps.</p>
          <ul>
            <li><b>Bâtir :</b> payez le coût réel et posez la carte dans votre cité. Le revenu imprimé est versé <i>après</i> le paiement. Il ne peut donc pas financer cette construction. Le prestige imprimé compte en fin de partie. <b>Chaînage :</b> si vous avez bâti une carte du même symbole lors d’une saison <i>précédente</i>, la construction coûte 1 éclat de moins (réduction de 1 au maximum).</li>
            <li><b>Protéger :</b> posez la carte sous l’un des deux lieux menacés. Elle apporte 2 protections si son symbole correspond au lieu, 1 sinon.</li>
            <li><b>Échanger :</b> défaussez la carte et gagnez 2 éclats.</li>
          </ul>
          <p>Après les trois premiers tours, chacun passe le reste de sa main dans le sens de la saison. Après le quatrième tour, la dernière carte est défaussée sans gain.</p>
        </section>
        <section>
          <h2>Fin de saison</h2>
          <p>Un lieu est <b>sauvé</b> si ses protections atteignent le seuil (nombre de joueurs + 1, soit 4 à trois joueurs). Chaque carte engagée rapporte alors 2 prestige à son propriétaire. Le joueur qui a fourni le plus de protections marque 2 prestige de plus, et chaque joueur à égalité en tête les marque aussi. Sur un lieu <b>perdu</b>, les renforts ne rapportent rien.</p>
        </section>
        <section>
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
        <section>
          <h2>Mode découverte</h2>
          <p>Cette version se joue sans les pouvoirs des personnages ni les talents de famille. Les pouvoirs seront ajoutés dès que leurs textes auront été recopiés depuis les cartes et vérifiés.</p>
        </section>
      </div>
    </div>
  );
}
