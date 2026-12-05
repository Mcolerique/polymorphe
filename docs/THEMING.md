# Thèmes et apparence

Ce guide s'adresse à qui veut changer l'apparence de Polymorphe (couleurs,
polices, formes), par exemple un designer. Tout se règle dans des fichiers CSS
de jetons : aucun composant React n'a besoin d'être modifié.

## Où tout se trouve

```
apps/web/src/theme/
  tokens.css          liste des jetons et branchement sur Tailwind
  fonts.css           polices chargées (servies par l'application)
  themes/
    common.css        thème commun : accueil, workshop, comptes
    dnd5e.css         D&D 5e : « Grimoire »
    cpr.css           Cyberpunk RED : « Néon »
    avatar.css        Avatar Legends : « Quatre éléments »
  theme.ts            choix clair / sombre / système, thème du jeu affiché
  ThemeSwitch.tsx     le sélecteur de thème de la barre de navigation
```

## Comment ça marche

- Le code n'emploie que des **noms sémantiques** : `bg-surface`, `text-muted`,
  `border-line`, `bg-accent`, `font-display`… jamais une couleur précise.
- Chaque nom correspond à une variable CSS `--pm-…` dont la valeur vient d'un
  fichier de `themes/`.
- **Clair ou sombre** : `<html data-theme="light|dark">`. L'utilisateur choisit
  « comme le système », « clair » ou « sombre » ; le choix est mémorisé.
- **Thème d'un jeu** : `data-system="dnd5e"` (ou `cpr`, `avatar`) remplace les
  valeurs communes. Il est posé sur `<html>` sur une fiche ou un assistant de
  création, et sur chaque carte de l'accueil.
- Un jeu ne redéfinit que ce qui change : ce qu'il ne précise pas vient du
  thème commun.

## Les jetons

| Jeton | Classe Tailwind | Rôle |
| --- | --- | --- |
| `--pm-page` | `bg-page` | fond de la page |
| `--pm-surface` | `bg-surface` | cartes, champs |
| `--pm-surface-2` | `bg-surface-2` | zones en retrait, survol |
| `--pm-track` | `bg-track` | jauges vides, pastilles inactives |
| `--pm-ink` | `text-ink` | texte principal |
| `--pm-ink-soft` | `text-ink-soft` | texte secondaire |
| `--pm-muted` | `text-muted` | libellés, aides |
| `--pm-faint` | `text-faint` | texte très discret |
| `--pm-line` | `border-line`, `divide-line` | séparateurs |
| `--pm-line-strong` | `border-line-strong` | bordures de champs et de boutons |
| `--pm-focus` | `border-focus` | champ en cours de saisie |
| `--pm-accent` | `bg-accent`, `text-accent`, `border-accent` | boutons principaux, onglet actif, titres de section |
| `--pm-accent-hover` | `bg-accent-hover` | survol des boutons principaux |
| `--pm-on-accent` | `text-on-accent` | texte posé sur l'accent |
| `--pm-highlight` | `bg-highlight`, `border-highlight` | médaillons, cases cochées (emplacements de sorts…) |
| `--pm-gauge` | `bg-gauge` | jauges de PV, PS, Humanité |
| `--pm-good`, `--pm-good-soft` | `text-good`, `bg-good-soft` | réussite, conformité |
| `--pm-warn`, `--pm-warn-soft` | `text-warn`, `bg-warn-soft` | à compléter, avertissement |
| `--pm-danger`, `--pm-danger-soft` | `text-danger`, `bg-danger-soft` | erreur, blessure |
| `--pm-info`, `--pm-info-soft` | `text-info`, `bg-info-soft` | information |
| `--pm-font-body` | `font-sans` (par défaut) | texte courant |
| `--pm-font-display` | `font-display`, `pm-display` | titres, noms |
| `--pm-font-numeric` | `font-numeric` | grandes valeurs chiffrées |
| `--pm-display-case`, `--pm-display-tracking` | `pm-display` | casse et espacement des titres |
| `--pm-radius-card` | `rounded-card` | arrondi des cartes |
| `--pm-radius-control` | `rounded-control` | arrondi des boutons et sélecteurs à boutons |
| `--pm-radius-field` | `rounded-field` | arrondi des champs de saisie, listes et encadrés (jamais en pilule : le texte serait rogné) |
| `--pm-card-cut` | `pm-card` | découpe des cartes (`clip-path`), coins coupés en Cyberpunk RED |
| `--pm-gauge-glow` | `pm-gauge` | halo des jauges (néon) |

## Recettes

- **Changer une couleur** : modifier la variable dans le fichier du thème,
  pour le clair (premier bloc) et pour le sombre (second bloc).
- **Changer une police** : installer la police depuis @fontsource
  (`pnpm --filter @polymorphe/web add @fontsource/<nom>`), l'importer dans
  `fonts.css`, puis la nommer dans `--pm-font-…` du thème. Les polices sont
  servies par l'application : pas de requête vers Google Fonts.
- **Ajouter un jeton** : le déclarer dans `common.css` (clair et sombre), le
  brancher dans le bloc `@theme inline` de `tokens.css` pour obtenir sa classe
  Tailwind, puis l'employer dans les composants.
- **Ajouter le thème d'un nouveau jeu** : créer `themes/<id>.css` sur le modèle
  des autres (`[data-system="<id>"]` pour le clair, les deux sélecteurs sombres
  pour le sombre), puis l'importer dans `tokens.css`.

## Icône et application installable

L'icône et les couleurs de l'application installée sont à part des jetons :
le système les lit avant que la page ne charge.

- Icône : `apps/web/public/icons/icon.svg` (coins arrondis, pour le bureau et
  l'onglet du navigateur) et `icon-maskable.svg` (fond plein, dessin dans le
  cercle central : Android découpe l'icône à la forme du lanceur, iOS arrondit
  lui-même). Après modification, régénérer les PNG avec
  `pnpm --filter @polymorphe/web icons`.
- Couleurs de l'écran de lancement et de la barre de titre :
  `background_color` et `theme_color` dans
  `apps/web/public/manifest.webmanifest`.
- Barre du système sur téléphone : `theme-color` dans `apps/web/index.html`
  donne la valeur de départ ; ensuite, elle suit `--pm-page` du thème affiché
  (mode et jeu compris).

## Règles à garder

- Pas de couleur en dur dans les composants (`text-neutral-500`, `#fff`…) :
  toujours un jeton. Une couleur qui manque devient un nouveau jeton.
- Contraste : 4,5:1 au moins pour le texte, en clair comme en sombre.
- Un élément qui porte lui-même `data-system` (carte de l'accueil) doit poser
  ses propres `bg-…` et `text-ink` : les valeurs du jeu ne s'appliquent qu'à
  l'intérieur de cet élément.
