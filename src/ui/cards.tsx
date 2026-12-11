import { useState, type ReactNode } from 'react';
import { getFamily } from '../catalog/characters';
import { LIEUX, LIEU_SHORT, SEASONS } from '../catalog/lieux';
import type { CharacterCard, LieuId, SeasonCardTemplate } from '../catalog/types';
import { EclatIcon, LieuIcon, PrestigeIcon } from './icons';

export const assetUrl = (path: string) => `${import.meta.env.BASE_URL}${path}`;

/**
 * Affiche l'illustration originale si le fichier existe, sinon la carte provisoire (`fallback`).
 * Une image = une carte : le moteur n'a jamais besoin de savoir si l'image est présente.
 */
/** Extensions essayées dans l'ordre : le fichier optimisé (.webp), puis un PNG ou JPG déposé tel quel. */
const candidates = (src: string) => {
  const base = src.replace(/\.(webp|png|jpe?g)$/i, '');
  return [src, `${base}.png`, `${base}.jpg`].filter((v, i, a) => a.indexOf(v) === i);
};

export function Illustrated({ src, alt, fallback, className }: { src: string; alt: string; fallback: ReactNode; className?: string }) {
  const [status, setStatus] = useState<'loading' | 'ok' | 'missing'>('loading');
  const [attempt, setAttempt] = useState(0);
  const urls = candidates(src);
  return (
    <div className={`illustrated ${className ?? ''}`} data-image={status}>
      {status !== 'ok' && fallback}
      {status !== 'missing' && (
        <img
          key={urls[attempt]}
          src={assetUrl(urls[attempt])}
          alt={alt}
          draggable={false}
          onLoad={() => setStatus('ok')}
          onError={() => (attempt + 1 < urls.length ? setAttempt(attempt + 1) : setStatus('missing'))}
          style={status === 'ok' ? undefined : { position: 'absolute', opacity: 0, pointerEvents: 'none' }}
        />
      )}
    </div>
  );
}

const SEASON_CLASS = ['s-degel', 's-brumes', 's-gel'];

export type CardSize = 'mini' | 'hand' | 'large';

export function SeasonCardView({
  template,
  size = 'hand',
  onClick,
  selected,
  owner,
  badge,
  dim,
}: {
  template: SeasonCardTemplate;
  size?: CardSize;
  onClick?: () => void;
  selected?: boolean;
  owner?: { color: string; emblem: string };
  badge?: ReactNode;
  dim?: boolean;
}) {
  const placeholder = (
    <div className={`card-face ${SEASON_CLASS[template.season]} sym-${template.symbol}`}>
      <div className="cf-top">
        <span className="cf-symbol" title={LIEU_SHORT[template.symbol]}>
          <LieuIcon lieu={template.symbol} size={size === 'mini' ? 14 : size === 'large' ? 34 : 20} />
        </span>
        <span className="cf-cost" title="Coût">
          {template.cost}
          <EclatIcon size={size === 'mini' ? 11 : size === 'large' ? 26 : 15} />
        </span>
      </div>
      <div className="cf-art">
        <LieuIcon lieu={template.symbol} size={size === 'mini' ? 26 : size === 'large' ? 120 : 52} className="cf-art-icon" />
      </div>
      <div className="cf-name">{template.name}</div>
      <div className="cf-bottom">
        <span className="cf-prestige" title="Prestige imprimé">
          <PrestigeIcon size={size === 'mini' ? 11 : size === 'large' ? 26 : 15} />
          {template.prestige}
        </span>
        {template.income > 0 && (
          <span className="cf-income" title="Revenu de construction">
            +{template.income}
            <EclatIcon size={size === 'mini' ? 10 : size === 'large' ? 22 : 13} />
          </span>
        )}
      </div>
      {size !== 'mini' && <div className="cf-season">{SEASONS[template.season].numeral} · {SEASONS[template.season].name}</div>}
    </div>
  );
  const Tag = onClick ? 'button' : 'div';
  return (
    <Tag
      className={`card card-${size} ${selected ? 'selected' : ''} ${dim ? 'dim' : ''}`}
      onClick={onClick}
      style={owner ? ({ '--owner': owner.color } as React.CSSProperties) : undefined}
      aria-label={template.name}
      data-template={template.id}
    >
      <Illustrated src={template.image} alt={template.name} fallback={placeholder} />
      {owner && <span className="owner-badge">{owner.emblem}</span>}
      {badge}
    </Tag>
  );
}

export function CharacterCardView({ character, size = 'hand', onClick, selected, disabled }: {
  character: CharacterCard;
  size?: CardSize;
  onClick?: () => void;
  selected?: boolean;
  disabled?: boolean;
}) {
  const family = getFamily(character.familyId);
  const placeholder = (
    <div className="card-face char-face" style={{ '--family': family.color } as React.CSSProperties}>
      <div className="char-initial">{character.name[0]}</div>
      <div className="cf-name">{character.name}</div>
      {size !== 'mini' && <div className="char-family">{family.name}<br /><small>{family.kind}</small></div>}
    </div>
  );
  const Tag = onClick ? 'button' : 'div';
  return (
    <Tag className={`card card-${size} char ${selected ? 'selected' : ''} ${disabled ? 'disabled' : ''}`} onClick={onClick} aria-label={character.name} aria-disabled={disabled || undefined}>
      <Illustrated src={character.image} alt={character.name} fallback={placeholder} />
    </Tag>
  );
}

export function LieuCardView({ lieu, onClick, size }: { lieu: LieuId; onClick?: () => void; size?: 'large' }) {
  const card = LIEUX[lieu];
  const Tag = onClick ? 'button' : 'div';
  return (
    <Tag className={`card lieu-card ${size === 'large' ? 'card-large' : ''}`} onClick={onClick} aria-label={card.name}>
      <Illustrated
        src={card.image}
        alt={card.name}
        fallback={
          <div className={`card-face lieu-face lieu-${lieu}`}>
            <LieuIcon lieu={lieu} size={44} />
            <div className="cf-name">{card.name}</div>
          </div>
        }
      />
    </Tag>
  );
}
