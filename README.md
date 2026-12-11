# La Vallée des Dix

Application web (React + TypeScript + Vite) du jeu de société *La Vallée des Dix*, pensée pour l’iPad en paysage.
Partie complète à trois joueurs : vous contre deux adversaires contrôlés par l’application, du choix des
personnages au classement final, en **mode découverte** (sans pouvoirs) ou **avec pouvoirs** (les 40 personnages).

## Lancer l’application

```bash
npm install
npm run dev        # http://localhost:5173 — ouvert aussi sur le réseau local
```

Pour jouer sur l’iPad : l’ordinateur et l’iPad sur le même Wi‑Fi, ouvrez dans Safari l’adresse « Network » affichée
par `npm run dev` (par exemple `http://192.168.1.20:5173`), puis *Partager › Sur l’écran d’accueil* pour l’avoir en plein écran.

Autres commandes : `npm test` (tests), `npm run build` (version de production dans `dist/`), `npm run preview`.

## Jouer en ligne (GitHub Pages)

Le dossier `docs/` contient la version publiable du jeu. Pour l’activer (une seule fois) : sur GitHub, *Settings ›
Pages › Build and deployment › Source : Deploy from a branch*, branche `claude/nifty-curie-zbewcd`, dossier `/docs`,
puis *Save*. Après une à deux minutes, le jeu est disponible à l’adresse
**https://aminebouchenafa-svg.github.io/la-vall-e-dds-dix-/**.

Après une modification du jeu, régénérez ce dossier avec `npm run build:pages`, puis commitez `docs/`.

## Organisation du code

| Dossier | Rôle |
|---|---|
| `src/catalog/` | Catalogue des cartes : identifiants stables, données de jeu, textes exacts des pouvoirs, chemins d’images |
| `src/game/engine.ts` | Moteur de règles, pur et sans interface (mise en place, tours, passages, menaces, score) |
| `src/game/powers.ts` | Pouvoirs des personnages et talents de famille |
| `src/game/bots.ts`, `controller.ts` | Décisions des adversaires ; ils ne reçoivent que leur main et les informations publiques |
| `src/game/save.ts` | Sauvegarde locale (reprise après rechargement) |
| `src/ui/` | Interface (accueil, règles, choix des personnages, table de jeu, classement) |
| `tests/` | Tests automatisés |

## Où déposer les images

Les images vont dans `public/cartes/`. La liste complète des noms attendus est dans
[`public/cartes/LISTE-DES-IMAGES.md`](public/cartes/LISTE-DES-IMAGES.md) (régénérée par `node scripts/list-images.mjs`).

- `public/cartes/personnages/<famille>/<prénom>.webp` — **40 / 40 fournies**
- `public/cartes/saisons/<identifiant>.webp` — 15 cartes Saison, **15 / 15 fournies**
- `public/cartes/lieux/<lieu>.webp` — 5 cartes Lieu, **5 / 5 fournies**

**Fond de l’application :** par défaut, une illustration originale de la vallée (`public/fond/vallee.svg`, générée par
`scripts/fond-vallee.py` : lune, cols enneigés, ruines, forteresse, forêt, rivière et pont à trois arches, dix lumières pour
les dix familles). Pour mettre votre propre image, déposez `public/fond/fond.webp` (ou `.jpg` / `.png`, idéalement au format
paysage, 2048 × 1536 px ou plus) : elle remplace automatiquement l’illustration par défaut.

Formats acceptés : `.webp`, `.png` ou `.jpg` (essayés dans cet ordre). Tant qu’une image manque, une carte provisoire
affiche les vraies données de jeu. Aucune modification du moteur n’est nécessaire pour ajouter les images.

## Interprétations à confirmer

- **Brann** (« au tour précédent ») : le tour juste avant, dans la même saison ; impossible au 1er tour d’une saison.
- **Barka** : l’éclat payé s’ajoute au prix de la construction ; la carte renforcée se choisit dans la fenêtre d’action.
- **Grum** : le prix réellement payé (après chaînage et réductions) doit être d’au moins 4.
- **Tessa** : « engagé une carte en Forêt » = une carte engagée sur le lieu Forêt.
- **Sélian** : la construction qui fait passer la cité de 2 à 3 symboles différents.
- **Nox** : l’échange de la dernière carte rapporte 2 éclats ; le talent de famille peut s’y ajouter.
- Appliqués automatiquement, car toujours favorables et sans autre moment possible : Orion, Torg, talent des Névarns,
  talent des Veilleurs.

## Vérifications réellement exécutées

- `npx tsc -b` : aucune erreur de type. `npm run build` : réussi.
- `npm test` (Vitest) : **76 tests réussis**, dont :
  - mise en place (paquets de 5 modèles × nombre de joueurs, identifiants uniques, 5 cartes et 5 éclats, lieux du Dégel) ;
  - passage des mains à gauche (Dégel, Grand Gel) et à droite (Brumes) ; dernière carte défaussée sans gain ;
  - coût payé avant le revenu (le revenu ne finance pas la construction) ; chaînage entre saisons, pas dans la même saison,
    plafonné à −1, prix minimum 0 ;
  - lieux sauvés et perdus, seuil = joueurs + 1 (calcul générique 3 à 5 joueurs), majorité partagée calculée sur les protections,
    exemple Maëlle / Vesper du livret ;
  - départage final par les éclats puis victoire partagée ;
  - les bots ne voient ni la main ni le choix secret de l’humain ;
  - sauvegarde et reprise d’une partie ;
  - chaque pouvoir et chaque talent des 10 familles : déclenchement, conditions refusées, timing (Orion avant le versement,
    Névarns après, Vesper avant Mora, Tilio après les annonces, Nox avant la résolution) ;
  - 200 parties complètes en mode découverte et 200 avec pouvoirs, jouées de bout en bout par les bots : actions toujours
    valides, chaque pouvoir et chaque talent utilisé au plus une fois par partie.
- Navigateur (Chromium, 1180 × 820, iPad paysage) : partie complète jouée en touchant l’interface, de l’accueil au
  classement final (choix du personnage, 12 tours alternant Bâtir / Protéger / Échanger, révélations, fins de saison),
  aucune erreur dans la console ; rechargement de la page au 7e tour puis « Reprendre » ; cartes Saison et Lieu
  affichées en version provisoire avant l’arrivée de leurs images (repli vérifié), puis avec les 60 illustrations : aucune image manquante.
- Navigateur : agrandissement d’une carte Lieu et d’un renfort en les touchant.
- Navigateur : page Règles ouverte depuis l’accueil et depuis le choix des personnages (retour au choix), navigation par le sommaire, aucune erreur.
