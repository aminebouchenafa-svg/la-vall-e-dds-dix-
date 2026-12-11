import { assetUrl } from './cards';

/**
 * Fond de l'application : votre propre illustration si elle est déposée dans public/fond/
 * (fond.webp, fond.jpg ou fond.png), sinon l'illustration de la vallée fournie (vallee.svg).
 */
const CUSTOM = ['fond/fond.webp', 'fond/fond.jpg', 'fond/fond.png'];
const DEFAULT = 'fond/vallee.svg';

export function installBackground(): void {
  const root = document.documentElement;
  // URL absolue : une URL relative serait résolue depuis le dossier de la feuille de styles.
  const set = (path: string) => root.style.setProperty('--fond', `url("${new URL(assetUrl(path), document.baseURI).href}")`);
  set(DEFAULT);
  const tryNext = (i: number) => {
    if (i >= CUSTOM.length) return;
    const img = new Image();
    img.onload = () => set(CUSTOM[i]);
    img.onerror = () => tryNext(i + 1);
    img.src = assetUrl(CUSTOM[i]);
  };
  tryNext(0);
}
