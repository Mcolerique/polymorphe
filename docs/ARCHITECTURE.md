# Polymorphe — architecture

Gestionnaire de fiches de personnage de JDR multi-systèmes. Ce document consigne
les décisions prises avant le début du développement.

## Objectifs

- Fiche dont les valeurs dérivées se recalculent automatiquement à chaque action.
- Montée de niveau assistée (import des capacités, emplacements de sorts).
- Gestion de l'inventaire.
- Plusieurs systèmes de jeu, faciles à ajouter : D&D 5e (2014) d'abord, puis
  Cyberpunk RED et Avatar Legends.
- Un workshop pour créer et partager du contenu (objets, sorts, races, classes
  et sous-classes, historiques, dons, monstres).

## Contexte d'utilisation

- Environ 50 utilisateurs au maximum (amis), jamais en simultané sur une même fiche.
- Partage limité aux campagnes : le MJ lit les fiches de sa table, en lecture
  seule. Pas d'édition à plusieurs.
- PC uniquement. Plus tard, éventuellement une app allégée de consultation
  sur mobile.
- Hébergement personnel, en conteneurs Docker.
- Inscription ouverte à tous. Deux rôles : admin et utilisateur.

## Principe central : on stocke les choix, on calcule le reste

- **Stocké** : caractéristiques de base, choix faits à chaque niveau, inventaire,
  état courant (PV actuels, emplacements utilisés…).
- **Jamais stocké** : les valeurs dérivées (modificateurs, compétences, CA,
  nombre d'emplacements…). Une fonction pure `compute(personnage, contenu)` les
  recalcule entièrement à chaque changement.
- Chaque valeur calculée sort sous la forme `{ total, parts: [{ source, value }] }`
  pour afficher le détail du calcul.
- Toute valeur peut être surchargée à la main : une valeur forcée (`overrides`)
  ou un effet ajouté hors contenu (`customEffects`), par exemple une maîtrise
  accordée par le MJ.
- Dans le détail d'un calcul, `source` est un identifiant stable
  (`class:bard#expertise`, `ability:dex`) que l'interface traduit à l'affichage.
- Le calcul ne plante jamais sur un contenu incomplet : il renvoie des
  avertissements (`warnings`) et la liste des choix sans réponse
  (`pendingChoices`).

### Limites assumées

- Les bonus situationnels (« avantage contre le charme ») ne sont pas calculés :
  ils s'affichent comme rappels à côté de la valeur concernée.
- Pas de contrôle strict de légalité : l'app propose les choix valides mais
  n'interdit rien.

## Organisation du code

Monorepo TypeScript (pnpm workspaces) :

```
packages/
  core/            contrat SystemModule, moteur d'effets, formules (TS pur, sans React)
  ui-kit/          composants de fiche réutilisables
  systems/
    dnd5e/         règles, composants de fiche, assistant de niveau, schéma Zod
    cpr/
    avatar/
  content/         contenu livré avec l'application (SRD 5.1) et scripts d'import
apps/
  web/             React + React Router
  api/             serveur
```

Chaque système implémente un contrat commun :

```ts
interface SystemModule<Data, Derived> {
  id: string;
  schema: ZodSchema<Data>;                 // validation + migrations par version
  create(): Data;
  compute(data: Data, content: ContentPack): Derived;
  reduce(data: Data, action: Action, content: ContentPack): Data;   // toutes les modifications
  advancement: AdvancementFlow<Data>;      // assistant de progression
  Sheet: React.ComponentType<SheetProps<Data, Derived>>;
}
```

Les règles sont du code propre à chaque système ; le contenu (sorts, classes,
objets) est de la donnée. On ne cherche pas un moteur générique piloté
uniquement par du JSON : les trois systèmes sont trop différents (niveaux et
classes en 5e, points d'amélioration en Cyberpunk RED, croissance narrative en
Avatar Legends).

## Technologies

| Zone | Choix |
|---|---|
| Front | Vite, React, React Router (mode data), Tailwind. État de la fiche dans un hook React ; Zustand, TanStack Query ou shadcn/ui seront ajoutés si le besoin apparaît |
| API | Hono, Zod partagé avec le front ; le front appelle l'API par un petit client `fetch` typé à la main |
| Base | PostgreSQL en production, PGlite (PostgreSQL embarqué) en développement et en test, Drizzle |
| Authentification | Maison : scrypt (Node), sessions par cookie, inscription ouverte |
| Tests | Vitest, en priorité sur les moteurs de règles ; Playwright pour les parcours de bout en bout (`e2e/`) |
| Déploiement | docker-compose : app (API + front compilé), Postgres, Caddy (HTTPS) ; export `pg_dump` emporté par la sauvegarde restic du serveur |

## Contenu et workshop

Le contenu vit en base. Le SRD 5.1 (CC-BY-4.0) est un pack de contenu comme un
autre, dont le propriétaire est « système ».

- **Visibilité** : système (SRD), publié (workshop), privé.
- **Publication immédiate** ; l'admin peut archiver ou supprimer.
- **Révisions immuables** : un personnage référence une entrée et sa révision.
  Une modification par l'auteur ne change pas les fiches existantes, qui
  affichent « mise à jour disponible ». Une suppression est un archivage.
- **Contre les doublons** : recherche avant création, tags, « dupliquer et adapter ».
- **Identifiants stables** (`spell:fireball`) : règles et personnages référencent
  l'identifiant, jamais le nom affiché.
- **Textes localisables** : `name: { en, fr? }`, repli sur l'anglais. On part du
  SRD anglais, la traduction française viendra ensuite.
- Le contenu de Cyberpunk RED et d'Avatar Legends est sous copyright : saisie
  pour usage privé, jamais publié avec le code.

### Import du SRD

Le paquet `packages/content` contient le SRD 5.1 converti, dans
`data/dnd5e-srd/` (un fichier par type d'entrée, une entrée par ligne).

- `srd:fetch` télécharge les données de 5e-database à une révision figée, en
  anglais et en français, dans un dossier `.cache/` non versionné.
- `srd:convert` les convertit et valide chaque entrée avec les schémas du
  système. Le résultat est versionné : ni l'installation ni la pipeline n'ont
  besoin du réseau.
- La source ne décrit les aptitudes qu'en texte. Les effets calculables
  (défense sans armure, ressources, Touche-à-tout…) sont écrits à la main dans
  `scripts/srd-effects.ts`.
- Le chargement en base se fera depuis ces fichiers quand l'API aura sa base.

Limites connues : les objets magiques n'ont pas d'effets calculés ni de
traduction, et les options à effets propres (styles de combat, ascendance
draconique) sont enregistrées comme simples choix.

### Workshop

- Création guidée par formulaires : objets (divers, armes, armures, boucliers,
  contenants, avec leurs effets), sorts, races, sous-races, classes,
  sous-classes, historiques, dons et monstres. Une classe a son dé de vie, sa magie, le niveau du
  choix de sous-classe, ses prérequis de multiclassage et ses aptitudes par
  niveau de classe ; les maîtrises de départ et celles du multiclassage sont
  des aptitudes de niveau 1 réservées (`only`) à la première classe ou au
  multiclassage, comme dans le SRD. Dans l'éditeur de sous-classe, les
  aptitudes partent du niveau où la classe parente donne sa sous-classe, et la
  magie de la classe parente est reprise (le champ ne sert qu'aux sous-classes
  qui apportent leurs propres sorts, comme le chevalier occulte).
- Monstres : un bloc de statistiques complet (CA, PV, vitesses, caractéristiques,
  sauvegardes, compétences, résistances, sens, langues, facteur de puissance,
  capacités, actions, réactions, actions légendaires). Le moteur ne les calcule
  pas ; les modificateurs et le bonus de maîtrise se déduisent à l'affichage.
  Les 334 monstres du SRD sont importés (en anglais) pour être consultés ou
  dupliqués. Ils servent de modèles de PNJ au MJ, PNJ de l'annexe compris
  (garde, bandit, mage…) : l'interface nomme ce type « PNJ/monstre ».
- Modèles de PNJ de Cyberpunk RED et d'Avatar Legends (type `npc`), saisis
  tels quels, sans règle de création :
  - Cyberpunk RED : rôle, CARAC, PS (et seuil de blessure grave à
    l'affichage), PA de la tête et du corps, base des compétences utiles
    (CARAC + niveau, comme dans le livre), armes résumées (nom, dégâts, CdT,
    particularités), cyberimplants et équipement en texte libre, notes ;
  - Avatar Legends : rang (mineur, majeur, maître, qui propose une fatigue de
    3, 5 ou 10), principe, motivation, cases de fatigue, équilibre de départ,
    états (les cinq du jeu, par leur identifiant, ou inventés par le MJ, en
    texte), techniques (nom, approche, effet).
  Armes, techniques, cyberimplants et équipement se créent pour le PNJ ou se
  reprennent du workshop (recherche `sheet/EntryPicker.tsx`, la même que sur
  les fiches) ; une armure reprise donne son PA à son emplacement. Ce qui est
  repris est copié : le modèle de PNJ ne dépend d'aucune autre entrée.
  Aucun PNJ des livres n'est livré : ils passent par les packs.
- Monstres et PNJ ont une image facultative (`image`, même format que les
  portraits). Le module du workshop liste ces types (`imageTypes`) : les pages
  communes en gèrent le choix et l'affichage. Monstres et PNJ ne sont pas
  envoyés aux fiches (`exclude=monster,npc`).
- Les capacités (traits raciaux) se décrivent avec leurs effets et leurs choix.
  Les choix suivent des modèles : bonus de caractéristique, compétences,
  langues, outils, options avec leurs propres effets, ou choix sans effet. Un
  choix d'une autre forme, venu d'un contenu dupliqué, est conservé tel quel.
- « Reprendre une capacité existante » copie un trait ou une aptitude du
  contenu (SRD ou workshop), avec sa description, ses effets et ses choix. Les
  capacités identiques présentes dans plusieurs entrées n'apparaissent qu'une
  fois.
- La condition « si harmonisé » n'est proposée que pour les effets d'objets.
- Une entrée est privée à sa création (sauf « publier tout de suite »), puis
  publiée ou repassée en privé par son auteur. Archiver (auteur ou admin) la
  retire des listes sans casser les fiches qui l'utilisent.
- Chaque modification crée une révision. Une fiche garde la révision qu'elle
  utilise ; elle annonce « nouvelle version disponible » et passe à la
  suivante sur demande (action `updateContentRef`).
- Une fiche charge le contenu courant, plus les révisions précises qu'elle
  utilise et qui n'en font plus partie (`POST /systems/:id/content/resolve`).
- Contre les doublons : pendant la saisie du nom, les contenus aux noms
  proches (officiels compris) sont proposés, avec « dupliquer et adapter ».
  Les mots-clés servent aussi à la recherche.
- Un objet maison d'une fiche peut être publié depuis l'inventaire : il
  devient une entrée du workshop et la fiche y fait référence.

| Route | Rôle |
|---|---|
| `GET /workshop/:systemId/entries` | Liste et recherche (`type`, `q`, `scope`, `archived`) |
| `GET /workshop/:systemId/entries/:id` | Détail, à la révision courante ou demandée |
| `POST /workshop/:systemId/entries` | Création |
| `PUT /workshop/:systemId/entries/:id` | Nouvelle révision (auteur) |
| `POST …/:id/visibility`, `POST …/:id/archive` | Publier, archiver |
| `POST /workshop/:systemId/import` | Import d'un pack, avec simulation (`dryRun`) |

### Schéma de base

```
users, sessions, password_resets
characters         (owner, system_id, schema_version, data JSONB, revision)
character_history  (dernières versions, pour restaurer)
content_entries    (system_id, type, slug, owner, visibilité)
content_revisions  (entry_id, n° de révision, data JSONB)
campaigns          (owner = MJ, name, system_id, join_code)
campaign_characters (campaign_id, character_id)
campaign_npcs      (campaign_id, name, source_id + source_revision, data JSONB, state JSONB, notes, defeated)
```

Le champ `revision` d'un personnage évite qu'un onglet périmé écrase une
version plus récente.

## API

L'API stocke les personnages et sert le contenu. Elle ne calcule pas les
fiches : le calcul se fait dans le navigateur, avec le même code que les tests.

| Route | Rôle |
|---|---|
| `GET /systems/:systemId/content` | Contenu visible (officiel, publié, privé de l'utilisateur), filtrable par `type` |
| `GET /characters` | Liste des personnages, sans les documents |
| `POST /characters` | Crée un personnage pour un système : vierge, ou avec les données de l'assistant |
| `GET /characters/:id` | Lit un personnage |
| `PUT /characters/:id` | Sauvegarde ; le corps cite la révision lue |
| `DELETE /characters/:id` | Supprime |
| `GET /characters/:id/history` | Dernières sauvegardes |
| `POST /characters/:id/history/:revision/restore` | Restaure une sauvegarde comme nouvelle version |

- Une sauvegarde est validée par le schéma du système, puis écrite seulement si
  la révision citée est la dernière. Sinon l'API répond 409 avec l'état actuel.
- Les 20 dernières sauvegardes de chaque personnage sont conservées.
- Le contenu officiel est resynchronisé depuis `packages/content` au
  démarrage, seulement si son empreinte a changé : un démarrage ordinaire
  n'écrit rien.
- La base embarquée (PGlite) est fermée proprement à l'arrêt de l'API, et un
  fichier de verrou empêche deux processus d'ouvrir le même dossier : chacun
  travaillerait sur sa copie en mémoire et le dernier fermé écraserait l'autre.
- Toutes les routes de contenu, de personnages et de campagnes demandent une
  session ; chacun ne voit que ses propres personnages (le MJ d'une campagne
  lit en plus ceux de sa table, voir « Campagnes »).
- Les migrations SQL (`apps/api/drizzle/`) sont générées par drizzle-kit et
  appliquées au démarrage.

## Interface

- Trois pages : la liste des personnages, l'assistant de création
  (`/characters/new/:systemId`, `apps/web/src/creation/`) et la fiche
  (`apps/web/src/sheet/`).
- Création : chaque système fournit un assistant (`creation` dans le
  registre). Il remplit un brouillon en mémoire avec `useDraftEditor` (même
  interface que l'éditeur de la fiche, sans sauvegarde), ce qui permet de
  réutiliser les composants des fiches ; le personnage n'est envoyé qu'à la
  fin (`POST /characters` avec ses données, validées par le schéma du
  système), puis sa fiche s'ouvre. Les étapes se suivent mais restent
  accessibles dans n'importe quel ordre ; ce qui manque est signalé sous
  chaque étape sans bloquer, et tout reste modifiable sur la fiche.
  - D&D 5e : race (et sous-race, avec leurs choix hors maîtrises), classe,
    historique, niveau de départ et caractéristiques (achat de points,
    répartition standard, saisie libre ou 4d6), capacités de classe
    (sous-classe, choix de niveau, dons), maîtrises (tous les choix de
    compétences, outils et langues), sorts connus, équipement (de départ, puis
    n'importe quel objet) et personnage (nom, alignement, traits, idéaux,
    liens, défauts, description, histoire). Les niveaux sont reconstruits
    quand la classe ou le niveau change : maximum du dé au niveau 1, puis la
    moyenne ; le personnage commence avec tous ses PV.
  - Cyberpunk RED : rôle (rang 4), CARAC et compétences en mode création avec
    les points restants, inventaire et cyberimplants, personnage.
  - Avatar Legends : livret (+1 de création, manœuvres, particularité),
    entraînement et techniques, personnage.
- Multi-système : les pages communes ne connaissent aucun système. Le registre
  `apps/web/src/systems/` associe à chaque identifiant sa fiche (chargement et
  composant) et son workshop (types créables, éditeurs, contrôles, affichage
  des entrées). La création d'un personnage demande le jeu dès qu'il y en a
  plusieurs ; le workshop est rangé par système (`/workshop/:systemId/…`), les
  anciennes adresses renvoyant vers D&D 5e. Un système peut exister sans
  workshop : il n'apparaît alors pas dans le workshop.
- Commun à toutes les fiches : `useCharacterEditor` reçoit le module du
  système (calcul et actions) ; `sheet/common.tsx` regroupe l'état de la
  sauvegarde, les messages de conflit, les raccourcis d'annulation et
  l'annonce des nouvelles versions ; `ComputedValue` affiche le détail d'un
  calcul.
- Valeurs de partie : les PV (et l'Humanité en Cyberpunk RED) se saisissent
  directement dans leur champ, au-dessus de leur jauge. En D&D, les PV peuvent
  descendre sous 0 pour les tables qui jouent la mort à un seuil négatif. Une Humanité modifiée
  enregistre l'écart comme une perte ou un gain hors implants.
- Une capacité à options et l'option choisie (ascendance draconique, style de
  combat) s'affichent sur une seule ligne, au nom de l'option.
- Apparence : jetons de design dans `apps/web/src/theme/` (un thème commun et
  un par jeu, chacun en clair et en sombre). Les composants n'emploient que des
  classes sémantiques (`bg-surface`, `text-muted`…) ; le détail et les recettes
  pour un designer sont dans [THEMING.md](THEMING.md). Le mode (système, clair,
  sombre) se choisit en haut à droite et se mémorise.
- Application installable (PWA) : manifeste et icônes dans
  `apps/web/public/`, service worker `public/sw.js`, enregistré en production
  seulement (`src/pwa.ts`).
  - L'API ne passe jamais par le cache : les fiches viennent toujours du
    serveur. Les pages se chargent depuis le réseau, la page d'entrée gardée
    ne sert que hors ligne (un message dit alors que le serveur ne répond
    pas). Les fichiers compilés, à empreinte, se servent depuis le cache.
  - Chaque compilation donne une version au service worker (empreinte des
    fichiers produits, `vite.config.ts`) : un déploiement installe le nouveau,
    qui vide les caches de l'ancien. Le serveur sert `sw.js` et le manifeste
    sans cache durable.
  - « Mon compte » propose « Installer l'application » quand le navigateur le
    permet (Chrome, Edge, Android) ; sur iPhone, c'est « Partager → Sur l'écran
    d'accueil ».
- Téléphone (`apps/web/src/layout/`) : sous 768 pixels de large, les fiches
  passent en consultation (`useScreenMode`). Tout se lit, et seules les
  valeurs de partie se modifient : PV, PV temporaires, jauges et compteurs,
  emplacements de sorts et ressources, combat, inventaire et notes. Un bouton
  force le mode complet, mémorisé dans le navigateur.
  - Le verrou passe par un contexte : les champs partagés (`ui.tsx`,
    portrait, recherches de contenu) le lisent et s'affichent en lecture,
    les boutons d'action disparaissent. Une zone de partie s'enveloppe dans
    `<Editable>`.
  - `SheetLayout`, commun aux trois fiches : sur téléphone, les
    caractéristiques deviennent le premier onglet et la barre d'onglets se
    fixe en bas de l'écran. Les onglets de construction (Construction,
    Progression) sont masqués en consultation.
  - Le workshop est remplacé par un message en consultation
    (`WideScreenOnly`), et son lien disparaît de la barre.
  - Barre allégée sur téléphone : le nom du site et « Mon compte ». La
    déconnexion passe sur l'accueil et « Mon compte » ; le thème, la langue
    et l'administration sur « Mon compte ».
- Fichier de personnage (`characterFile.ts`) : chaque carte de l'accueil
  exporte le personnage enregistré en JSON (`<nom>.<jeu>.json`), et
  « Importer » en crée une copie, dont la fiche s'ouvre. Le fichier porte une
  enveloppe versionnée (`format: "polymorphe.character"`, `version`,
  `systemId`, `exportedAt`) autour du document du personnage.
  - Deux versions : celle de l'enveloppe (`VERSION` dans `characterFile.ts`),
    et celle du document, propre à chaque jeu (`SCHEMA_VERSION` dans
    `packages/systems/*/src/character.ts`, inscrite dans le document).
  - L'import passe par `POST /characters` : un document plus récent que ce
    que le serveur sait lire est refusé avec un message clair, puis le schéma
    du jeu valide le reste.
  - Le contenu de jeu n'est cité que par référence : importé sur une autre
    instance, un contenu du workshop absent y est signalé par la fiche.
- Fiche à imprimer (`/characters/:id/print`, lien « Imprimer » du bandeau de
  chaque fiche) : le personnage mis en page pour une feuille A4, à imprimer
  ou à enregistrer en PDF depuis la boîte d'impression du navigateur. Pas de
  génération de PDF côté serveur.
  - Chaque jeu fournit sa mise en page (`Print` dans `WebSystem`, à côté de
    `Sheet`, avec les mêmes données) : `sheet/Dnd5ePrint.tsx`,
    `cpr/CprPrint.tsx`, `avatar/AvatarPrint.tsx`. Elles sont en lecture
    seule et calculent la fiche elles-mêmes, sans éditeur.
  - Chaque mise en page reprend l'organisation de la feuille officielle du
    jeu (où se trouve quoi, quelles pages) : trois colonnes et page des sorts
    par niveau pour D&D, feuilles à l'italienne pour Cyberpunk RED, livret
    de deux pages pour Avatar. Rien n'est copié des feuilles elles-mêmes
    (dessins, logos, cadres, polices) : l'apparence vient des jetons du
    thème de chaque jeu. Les champs que Polymorphe ne connaît pas (âge,
    points d'expérience, logement…) restent des lignes à remplir.
  - Briques communes dans `print/parts.tsx` (feuilles, encadrés, grandes
    valeurs, cases, lignes d'écriture) : ce qui se dépense en partie s'imprime en
    cases cochées selon l'état actuel, un texte vide laisse des lignes à
    remplir au crayon.
  - La page passe en mode clair et prend le nom du personnage comme titre,
    repris comme nom du PDF. À l'impression (`print:` de Tailwind, `@page`
    dans `index.css`), les barres disparaissent et le fond de page n'est pas
    imprimé ; les cases cochées gardent le leur.
- Portrait (`sheet/Portrait.tsx`), commun aux trois fiches : dans le bandeau,
  et en grand dans l'onglet des notes ou du personnage (changer, retirer,
  déposer une image). L'image est réduite dans le navigateur (512 pixels de
  côté au plus, JPEG) et rangée dans la fiche sous forme de « data URL » :
  pas de fichier à héberger, et la sauvegarde, l'annulation et l'historique
  la traitent comme le reste. `portraitSchema` (`core`) n'accepte qu'une
  image JPEG, PNG ou WebP intégrée, d'environ 375 Ko au plus.
- Inventaire D&D et Cyberpunk RED : une zone « Autres possessions » en texte
  libre (`inventoryNotes`) pour ce qui ne change aucune valeur et ne mérite
  pas d'entrée de contenu.
- Inventaire D&D et Cyberpunk RED : cliquer le nom d'un objet déplie son
  détail (le même résumé que dans le workshop : statistiques, prix,
  description) et les notes propres à cet exemplaire (`notes`). Les
  cyberimplants posés se déplient de la même façon, et le formulaire de pose
  affiche la description de l'implant choisi.
- Fiche Cyberpunk RED (`apps/web/src/cpr/`) : valeurs vitales (PS et blessure
  grave, Humanité avec pertes et thérapies, Chance, sauvegarde contre la mort,
  initiative, PA), CARAC et compétences à gauche, onglets Combat,
  Cyberimplants, Inventaire, Progression et Notes. Deux modes : Partie
  (progression payée en PAM), dans lequel la fiche s'ouvre, et Édition libre
  (saisie directe des CARAC, compétences et rôles, pour corriger la fiche). La
  création elle-même passe par l'assistant, où le MJ peut changer les points à
  répartir (62 et 86 par défaut, « Formule complète »).
- Fiche Avatar Legends (`apps/web/src/avatar/`) : en haut ce qui bouge en
  séance (jauge d'équilibre cliquable avec son centre, centrer et décentrer,
  alerte de perte d'équilibre ; fatigue ; états avec leurs malus ; statuts),
  puis livret, caractéristiques, manœuvres de base et approches à gauche, et
  les onglets Manœuvres, Techniques, Particularité (notes et compteurs
  libres), Progression (cases, évolutions, moment d'équilibre, bilan de la
  création) et Personnage. Le workshop crée livrets (avec leurs manœuvres) et
  techniques ; un module de workshop peut mettre en forme les données avant
  l'envoi (`normalize`).
- La fiche charge le personnage et le contenu de son système, puis calcule tout
  dans le navigateur avec `compute`. L'API n'est appelée que pour sauvegarder.
- `useCharacterEditor` porte l'état : historique d'annulation, fiche calculée,
  sauvegarde automatique après 0,8 s sans modification, nouvel essai en cas
  d'échec, et arrêt avec proposition de recharger en cas de conflit.
- Disposition : bandeau (nom, annuler, repos), ligne des valeurs vitales,
  caractéristiques regroupant sauvegarde et compétences, et onglets Combat,
  Sorts, Inventaire, Capacités, Construction, Notes.
- Cliquer une valeur calculée ouvre le détail de son calcul et permet de la
  forcer.
- Montée de niveau : un assistant (classe et points de vie, choix du niveau,
  sorts, équipement, récapitulatif) travaille sur un brouillon et applique une
  seule action `levelUp`. Les prérequis de multiclassage et de dons sont
  signalés sans bloquer.
  - Sorts : pour une classe de lanceur, le nombre de sorts mineurs et de sorts
    à apprendre vient des tables de la classe (`cantripsKnown`, `spellsKnown`)
    moins les sorts déjà rattachés à la classe ; seuls les sorts de sa liste,
    d'un niveau accessible à ce niveau de classe, sont proposés. Une classe qui
    prépare ses sorts dans toute sa liste (clerc) n'apprend que ses sorts
    mineurs. Dépasser le nombre prévu est signalé, pas interdit.
  - Équipement : au premier niveau du personnage, les lots de la classe et de
    l'historique (`startingEquipment`), avec les objets à choisir dans une
    catégorie (« une arme de guerre »). L'onglet Inventaire permet de l'ajouter
    plus tard (historique choisi après coup).
- Chaque sort connu a une provenance : une classe, un objet de l'inventaire, ou
  un texte libre ; elle se change depuis l'onglet Sorts.
- L'interface existe en français et en anglais ; un sélecteur FR | EN, en haut
  à droite (barre de navigation et pages de connexion), choisit la langue.
  - Les textes sont écrits en français dans le code et servent de clé :
    `t("Créer un personnage")`, `t("Niveau {0}", [level])`
    (`apps/web/src/translate.ts`). La traduction anglaise est dans
    `locales/en.ts` ; un texte sans traduction reste en français. Un mot qui
    change de sens selon le jeu passe par `tc("avatar", "Concentration")`.
  - La langue est fixée au chargement (choix enregistré dans le navigateur,
    sinon langue du navigateur) ; en changer recharge la page, ce qui garde
    les libellés calculés une fois pour toutes cohérents et laisse le
    navigateur prévenir d'une modification non enregistrée.
  - Le contenu (SRD, workshop) suit la langue : `localize` prend l'anglais ou
    le français de chaque texte. Les messages d'erreur de l'API, en français,
    sont traduits à l'affichage (`SERVER_MESSAGES`).
  - `translate.test.ts` vérifie que chaque texte du code a sa traduction,
    qu'aucune traduction n'est orpheline et que les repères `{0}` concordent.
  - Les identifiants du moteur et du contenu (compétences, langues,
    ressources…) deviennent du texte dans `apps/web/src/i18n.ts`.
  - D&D 5e compte en mètres et en kilogrammes en français (5 pieds = 1,5 m,
    1 livre = 0,5 kg, comme les livres français), en pieds et en livres en
    anglais. Le contenu et les personnages restent en pieds et en livres ;
    seuls l'affichage et la saisie convertissent (`apps/web/src/units.ts`).
    Les libellés qui citent l'unité passent par `t()`, leur traduction porte
    l'unité anglaise. Cyberpunk RED compte en mètres dans les deux langues,
    comme son livre.

## Comptes

Authentification écrite à la main plutôt qu'avec better-auth : pour une
cinquantaine d'amis, quelques fonctions de Node suffisent, et le schéma reste
celui de l'application (identifiants `uuid`, tables en français dans le code).

- Mots de passe hachés avec scrypt (sel aléatoire, paramètres stockés avec
  l'empreinte), vérifiés en temps constant. Au moins 10 caractères.
- Session : jeton aléatoire de 256 bits dans un cookie `HttpOnly`,
  `SameSite=Lax`, `Secure` derrière HTTPS (`COOKIE_SECURE=true` ou en-tête
  `X-Forwarded-Proto`). La base n'en garde que l'empreinte. 30 jours,
  prolongés à chaque visite.
- Toute requête de modification dont l'en-tête `Origin` ne correspond pas à
  l'hôte est refusée.
- Un compte se connecte avec son identifiant (`users.username`, unique, en
  minuscules : la casse ne compte pas) ou, s'il en a un, son e-mail. Le nom
  affiché garde la casse saisie à l'inscription. L'e-mail est facultatif ; il
  servira à la réinitialisation par mail.
- Connexion limitée à 5 échecs par identifiant et par adresse IP sur
  15 minutes (en mémoire). Le message d'erreur ne dit pas si le compte existe.
- Premier lancement : le compte d'origine, qui porte les personnages créés
  avant les comptes, reçoit un identifiant et un mot de passe et devient admin.
- Inscription ouverte à tous : identifiant (3 à 30 caractères, lettres sans
  accent, chiffres, `. _ -`), mot de passe, e-mail facultatif. Au plus
  5 comptes créés par adresse IP sur 15 minutes. Les comptes d'avant
  l'inscription ouverte ont reçu un identifiant tiré de leur e-mail (la partie
  avant « @ ») ; ils peuvent aussi se connecter avec leur e-mail.
- Changer de mot de passe ferme les autres sessions.
- Mot de passe oublié : un admin crée un lien de réinitialisation pour le
  compte (table `password_resets`), à usage unique, valable 3 jours, affiché
  une fois, que l'admin transmet lui-même. Un nouveau lien remplace celui en
  cours. L'utiliser change le mot de passe, ferme toutes les sessions du
  compte et connecte.
- Un admin peut bannir un compte (`users.disabled_at`), sauf le sien : ses
  sessions sont fermées, son lien de réinitialisation révoqué, et la
  connexion refusée (le message ne le dit qu'après un mot de passe juste).
  Rien n'est supprimé ; lever le bannissement rend l'accès.

| Route | Rôle |
|---|---|
| `GET /auth/status` | Utilisateur connecté, et si le premier lancement reste à faire |
| `POST /auth/setup` | Premier lancement : `{ username, password, email? }` |
| `POST /auth/login`, `POST /auth/logout` | Connexion (`{ login, password }`, identifiant ou e-mail), déconnexion |
| `POST /auth/register` | Inscription : `{ username, password, email? }` |
| `POST /auth/password` | Changement de mot de passe |
| `GET /auth/resets/:token` | Vérifie un lien de réinitialisation (renvoie le nom du compte) |
| `POST /auth/reset` | Nouveau mot de passe avec un lien de réinitialisation |
| `GET /admin/users` | Comptes, avec leur état et le lien en cours (admin) |
| `POST`, `DELETE /admin/users/:id/reset` | Crée ou révoque un lien de réinitialisation (admin) |
| `PATCH /admin/users/:id` | Bannit un compte ou lève le bannissement : `{ disabled }` (admin) |

## Campagnes

Une campagne est la table d'un MJ, pour un système de jeu.

- Le MJ la crée depuis la page Campagnes. Elle porte un lien
  `/join/:code` (code aléatoire de 12 caractères, gardé en clair : le MJ peut
  le recopier, il ne donne accès à aucun compte). Changer le lien rend
  l'ancien inutilisable ; les personnages déjà inscrits restent.
- Un joueur qui ouvre le lien (après connexion ou inscription, qui le
  ramènent au lien) choisit lesquels de ses personnages du même système il
  inscrit. Un personnage peut jouer à plusieurs tables.
- Depuis le lien, le joueur peut aussi créer un personnage : l'assistant
  s'ouvre avec `?join=code`, et le personnage créé est inscrit à la table dès
  sa création (la page de la campagne s'ouvre ensuite).
- Le MJ lit les fiches de sa table en lecture seule, sur
  `/campaigns/:id/characters/:characterId` : c'est la fiche à imprimer du
  système, sans action possible, rechargée toutes les 30 secondes tant que
  l'onglet est visible. Aucune route de campagne ne modifie un personnage, et
  les routes `/characters` restent réservées au propriétaire.
- Le contenu privé d'un joueur (son homebrew du workshop) est résolu avec les
  droits du joueur, par la route de la campagne : la fiche s'affiche entière
  chez le MJ, sans que ce contenu devienne visible ailleurs.
- Les joueurs voient la table (personnages et joueurs), pas les fiches des
  autres ni le lien. Un joueur retire ses personnages ; le MJ retire
  n'importe lequel. Un joueur sans personnage à la table ne la voit plus.
- Supprimer une campagne, ou retirer un personnage, ne touche pas aux
  personnages. Supprimer un personnage le retire de ses tables.

| Route | Rôle |
|---|---|
| `GET /campaigns` | Campagnes menées et jouées |
| `POST /campaigns` | Crée une campagne : `{ name, systemId }` |
| `GET /campaigns/:id` | La campagne et sa table ; le lien pour le MJ seulement |
| `PATCH /campaigns/:id`, `DELETE /campaigns/:id` | Renomme, supprime (MJ) |
| `POST /campaigns/:id/code` | Nouveau lien (MJ) |
| `GET /campaigns/join/:code` | Ce que le lien permet de rejoindre |
| `POST /campaigns/join/:code` | Inscrit des personnages : `{ characterIds }` |
| `GET /campaigns/:id/characters/:characterId` | Fiche d'un personnage de la table (MJ) |
| `POST /campaigns/:id/characters/:characterId/content/resolve` | Contenu de cette fiche, avec les droits du joueur (MJ) |
| `DELETE /campaigns/:id/characters/:characterId` | Retire un personnage (son joueur ou le MJ) |

### PNJ de campagne

Le MJ fait vivre des PNJ (monstres compris) à sa table. Ils ne sont visibles
que de lui : toutes leurs routes répondent « campagne introuvable » à un
joueur, et la page de la campagne ne les charge que pour le MJ.

- Un PNJ appartient à une seule campagne (`campaign_npcs`). Il se crée depuis
  un modèle du workshop (type `monster` en D&D, `npc` ailleurs : `NPC_TYPE`
  dans `npc.ts` de chaque système), ou se saisit pour la campagne, avec le
  formulaire des modèles (`/campaigns/:id/npcs/new`).
- Le bloc du modèle est **copié** dans le PNJ (`data`, image comprise), et le
  modèle cité à sa révision (`source_id`, `source_revision`) : modifier ou
  archiver le modèle ne change pas les PNJ en jeu. Le MJ peut modifier le
  bloc d'un PNJ (`/campaigns/:id/npcs/:npcId/edit`) : seul ce PNJ change.
- Plusieurs exemplaires d'un modèle sont numérotés par l'API : un seul garde
  le nom du modèle ; sinon « Gobelin 1 », « Gobelin 2 »…, la numérotation
  reprenant après le plus grand numéro en jeu (`numberedNames`).
- L'état en partie (`state`) est propre à chaque système, validé par
  `npcStateSchema` et créé par `initialNpcState` : PV, PV temporaires et
  états en D&D ; PS et PA restant (usure de l'armure) en Cyberpunk RED ;
  fatigue cochée, états subis et équilibre en Avatar. S'y ajoutent des notes
  libres et la marque « vaincu ».
- Copier un PNJ dans une autre campagne du même MJ et du même jeu donne un
  PNJ indépendant, avec une copie de son état.
- Côté front, chaque système fournit un `NpcModule` (`campaigns/npcModules.tsx`) :
  bloc de statistiques, éditeur de l'état, résumé d'une ligne. Sur la page de
  la campagne, chaque PNJ est une ligne (image, nom, résumé) qui se déplie ;
  les changements s'enregistrent aussitôt. Les vaincus passent en fin de liste.

| Route | Rôle |
|---|---|
| `GET /campaigns/:id/npcs` | PNJ de la campagne (MJ) |
| `POST /campaigns/:id/npcs` | Ajoute `count` exemplaires : `{ from: { id, revision? } }` ou `{ name, data }` |
| `PATCH /campaigns/:id/npcs/:npcId` | Modifie `name`, `data`, `state`, `notes`, `defeated` |
| `POST /campaigns/:id/npcs/:npcId/copy` | Copie dans une autre campagne : `{ campaignId }` |
| `DELETE /campaigns/:id/npcs/:npcId` | Retire le PNJ de la campagne |

## Personnage D&D 5e

```ts
type Ref = { id: string; revision: number };

type Dnd5eCharacter = {
  identity:   { name; portrait?; description; backstory; notes;  // portrait : image intégrée
                alignment; traits; ideals; bonds; flaws };
  abilities:  { str; dex; con; int; wis; cha };    // scores de base, avant bonus
  race:       { ref: Ref; choices: Choices };
  background: { ref: Ref; choices: Choices };
  levels:     LevelEntry[];                        // un par niveau, dans l'ordre de prise
  spells:     SpellEntry[];
  inventory:  ItemInstance[];
  inventoryNotes: string;                          // possessions en texte libre
  currency:   { pp; po; pe; pa; pc };
  state: {
    hp: { current; temp };
    hitDiceUsed:    Record<string, number>;        // par type de dé
    spellSlotsUsed: Record<number, number>;
    resourcesUsed:  Record<string, number>;
    deathSaves; conditions; inspiration;
  };
  customEffects: { label: string; effect: Effect }[];   // ajouts manuels
  overrides: { target: string; value: number }[];       // valeurs forcées
};

type LevelEntry = {
  class: Ref;
  subclass?: Ref;
  hp: { mode: "average" | "rolled"; value: number };   // au choix à chaque niveau
  choices: Choices;
};

type SpellEntry = {
  spellRef: Ref;
  source: { kind: "class"; classId: string } | { kind: "item" | "feat" | "race"; ref: Ref };
  prepared: boolean;
};

type ItemInstance = {
  ref: Ref; quantity: number;
  equipped: boolean; attuned: boolean;
  containerId?: string;
  customName?: string; notes?: string;
};
```

- Les choix sont définis par le contenu ; le personnage ne stocke que les réponses.
- `levels` est une liste ordonnée : elle donne les dés de vie, les PV, les
  emplacements multiclasse et les maîtrises de départ.
- `state` regroupe ce qui bouge en partie ; un repos en remet une partie à zéro.
- Les sorts de classe sont rattachés à leur classe (caractéristique
  d'incantation) ; ceux venant d'un objet, d'un don ou d'une race sont une
  source à part.

## Effets

Toute source (race, trait de classe, don, objet équipé) porte une liste
d'effets déclaratifs, validés par Zod.

```jsonc
{ "type": "bonus", "target": "ac", "value": "1", "when": "attuned" }
{ "type": "base", "target": "ac", "value": "10 + mod.dex + mod.con", "when": "no_armor" }
{ "type": "proficiency", "target": "skill:persuasion", "level": "expertise" }
{ "type": "resource", "id": "bardic-inspiration", "max": "max(1, mod.cha)", "recharge": "long_rest" }
{ "type": "flag", "id": "jack-of-all-trades" }
```

- `bonus` s'additionne ; pour `base`, le moteur garde la meilleure formule.
- `proficiency` : demi-maîtrise, maîtrise ou expertise.
- `flag` active une mécanique codée dans le module du système.
- S'y ajoutent les octrois simples : langue, sort, vitesse, résistance.
- Les formules utilisent un mini-langage sûr (opérations, `min`, `max`,
  `floor`, variables comme `mod.cha`, `prof`, `class.bard.level`). Jamais d'`eval`.

## Ordre de calcul (5e)

1. Collecte des sources : race, historique, traits des niveaux, objets équipés
2. Caractéristiques : scores finaux, modificateurs
3. Maîtrises : bonus de maîtrise, compétences, sauvegardes, outils
4. Défense et vitalité : CA, PV max, vitesse, initiative
5. Magie : emplacements (table multiclasse), DD, bonus d'attaque
6. Attaques : une ligne par arme équipée
7. Ressources : maximums et recharges
8. Contrôles : effets et valeurs forcées visant une cible inconnue

Une valeur forcée s'applique au moment où sa cible est calculée, et non à la
fin : forcer une caractéristique se répercute ainsi sur tout ce qui en dépend.

Une formule ne lit que les valeurs des étapes précédentes, ce qui exclut les
dépendances circulaires.

## Inventaire

- Un objet peut être un contenant (`container`) : capacité en livres, contenu
  sans poids (sac sans fond), ou contenant non porté (monture, chariot) dont ni
  lui ni le contenu ne comptent dans la charge.
- Chaque exemplaire indique où il est rangé (`containerId`). Le calcul en
  déduit le poids porté et le contenu de chaque contenant ; les actions
  refusent un rangement circulaire et retirent l'équipement d'un objet rangé.
- Objets maison : créés pour un seul personnage, stockés dans le personnage
  (`homebrew`) sous forme d'entrées de contenu ordinaires, avec un identifiant
  `item:homebrew-…`. Le calcul et la fiche les retrouvent comme le reste du
  contenu ; ils pourront être publiés dans le workshop.
- L'interface affiche les poids en kilogrammes en français (une livre vaut un
  demi-kilo, comme dans les livres français), en livres en anglais ; le
  contenu reste en livres.

## Choix

Un choix (`choiceSchema`) laisse le joueur répondre ; le personnage ne stocke
que les réponses.

- Chaque réponse produit les effets du modèle `effects`, où `$choice` est
  remplacé par la réponse.
- `features` : chaque option est une petite capacité avec ses propres effets
  (styles de combat, ascendance draconique).
- `entryType` : chaque option est une entrée de contenu, aujourd'hui un don,
  dont toutes les capacités s'ajoutent. La réponse s'écrit `identifiant@révision`.
- `group` : des choix d'un même groupe sont des alternatives (améliorer ses
  caractéristiques ou prendre un don) ; en répondre à un seul suffit.
- Les classes déclarent leur niveau de sous-classe et leurs prérequis de
  multiclassage ; les dons, leurs prérequis.

## Modifications par actions

L'interface n'écrit jamais dans la fiche : elle envoie des actions
(`setAbility`, `addLevel`, `updateItem`, `spendSpellSlot`, `longRest`…) que le
module du système applique avec `reduce(personnage, action, contenu)`.

- `reduce` renvoie un nouveau personnage sans toucher à l'ancien (Immer). Une
  action sans effet renvoie le même objet.
- Guider sans interdire : une action garde les données bien formées (pas de PV
  négatifs, pas plus d'emplacements dépensés qu'il n'en existe) mais ne juge
  pas la légalité des choix.
- L'annulation est un historique générique d'états successifs, dans `core`.
  Les états voisins partagent leur mémoire, donc pas besoin de patches.

## Personnage Cyberpunk RED

Moteur dans `packages/systems/cpr`. Aucun contenu du livre n'est versionné :
armes, armures, cyberimplants et équipement sont saisis dans le workshop (ou
importés depuis un pack local hors du dépôt). Les tests utilisent du contenu
inventé (`src/fixtures/street.ts`).

- Stocké : les 10 CARAC de base, le niveau des compétences (les compétences à
  précision — langue, guide local, science, art martial, instrument — ont une
  ligne par précision), les rôles et leur rang (le premier est le rôle
  principal), l'inventaire, les implants posés avec l'Humanité réellement
  perdue et leur implant de base, les PAM gagnés et dépensés, l'état de partie
  (PS, variation d'Humanité hors implants, Chance dépensée, malus de
  sauvegarde contre la mort, blessures critiques).
- Calculé, dans cet ordre : effets des implants (deux exemplaires du même
  implant ne cumulent pas), armures portées (meilleur PA par emplacement, sans
  cumul ; malus le plus fort sur RÉF, DEX et MOUV ; ablation), CARAC,
  Humanité (EMP × 10 moins les pertes ; maximum réduit de 2 par implant, 4
  par cyborgimplant, rien pour un implant sans perte), EMP effective (la
  dizaine de l'Humanité), PS (10 + 5 × ⌈(COR + VOL) / 2⌉, blessure grave à la
  moitié), Chance, initiative, compétences (CARAC + niveau, puces en niveau
  minimum), jets d'attaque des armes.
- Création « Formule complète » guidée sans blocage : la fiche compte les
  points de CARAC (62) et de compétences (86, compétences (x2) à double coût,
  langue d'origine offerte jusqu'au niveau 4) et signale les écarts (CARAC
  hors 2–8, compétence au-delà de 6, compétence de base sous 2, aucun rôle).
- Deux façons de changer une compétence ou un rôle : la saisie libre
  (`setSkill`, `setRole`), sans PAM, et la progression (`improveSkill`,
  `improveRole`), un niveau à la fois, payée en PAM : 20 × niveau visé, double
  pour une compétence (x2), 60 × rang pour un rôle.
- Entrées maison : une arme, une armure, de l'équipement ou un cyberimplant
  absents du contenu se créent depuis la fiche (mêmes éditeurs que le
  workshop). Rangées dans le personnage (`homebrew`, identifiants
  `<type>:homebrew-…`), elles passent avant le contenu partagé et peuvent être
  publiées dans le workshop ; la fiche pointe alors vers l'entrée publiée.
- Contrôles des implants, en avertissement : option sans implant de base de
  sa catégorie, implant de base trop chargé, plus de 7 implants en
  cyberfashion, internes ou externes.

### Packs de contenu

Import en masse d'entrées du workshop depuis des fichiers JSON gardés hors du
dépôt (dossier `packs/`, ignoré par Git) : `POST /workshop/:systemId/import`,
avec simulation (`dryRun`), mise à jour des entrées de même type et de même nom
de l'importateur, et refus de tout le pack à la première erreur. Format et
marche à suivre dans [PACKS.md](PACKS.md).

## Personnage Avatar Legends

Moteur dans `packages/systems/avatar`. Comme pour Cyberpunk RED, aucun contenu
des livres n'est versionné : livrets (avec leurs manœuvres) et techniques de
combat sont saisis dans le workshop ou importés depuis un pack local. Les tests
utilisent du contenu inventé (`src/fixtures/academy.ts`).

- Stocké : livret, origines, entraînements, +1 de création, équilibre
  (position et centre, de −3 à +3, positif vers le premier principe),
  manœuvres prises (du livret ou d'un autre), techniques et leur maîtrise
  (Appris, Pratiqué, Maîtrisé), évolutions, particularité du livret (notes et
  cases libres), état de partie (fatigue sur 5, états, statuts, cases de
  progression).
- Calculé : caractéristiques (livret, +1 de création, évolutions, effets des
  manœuvres), valeur des deux principes d'après l'équilibre, bonus des
  manœuvres de base avec le −2 des états cochés, approches de combat (test de
  posture : défendre et prendre à revers avec Concentration, avancer et
  attaquer avec Enthousiasme, esquiver et analyser avec Créativité ou
  Harmonie au choix).
- Équilibre : centrer et décentrer déplacent d'un cran par rapport au
  centre ; dépasser une extrémité de la jauge fait perdre l'équilibre (signalé
  sur la fiche jusqu'à ce que le personnage reprenne le contrôle).
- Avertissements sans blocage : caractéristique au-delà de +2 par les
  évolutions ou de +3 en tout, manœuvres de création différentes de 2,
  livret ou +1 de création manquants.
- Progression : 4 cases cochées ouvrent une évolution (nouvelle manœuvre de
  son livret ou d'un autre, deux fois chacune ; +1 à une caractéristique ;
  décaler son centre ; moment d'équilibre, débloqué de nouveau après usage et
  utilisable seulement au centre). Une évolution peut aussi s'ajouter
  librement pour un personnage existant.
- Règles vérifiées dans le livre de base français (progression, équilibre,
  fatigue, états, approches, évolutions).

## Ordre de construction

1. `core` et moteur 5e sans interface, testés sur une fiche réelle
   (Barde 5 / Ensorceleur 1)
2. Import du SRD dans le format de contenu
3. Fiche 5e : édition, sauvegarde, annulation, en trois morceaux :
   actions et annulation, puis base (PGlite en développement, PostgreSQL en
   production) et API des personnages, puis la fiche dans le navigateur.
   L'authentification vient après la fiche.
4. Montée de niveau, puis inventaire
5. Workshop, en plusieurs morceaux : comptes et invitations, puis l'éditeur
   (objets et sorts), les races, enfin les monstres
6. Cyberpunk RED (premier vrai test du contrat `SystemModule`), en plusieurs
   morceaux : application multi-système, moteur, fiche, puis éditeurs du
   workshop et import d'un pack local
7. Avatar Legends, en morceaux : moteur, puis fiche et éditeurs du workshop
8. Classes et sous-classes, puis historiques et dons dans le workshop
9. Assistants de création des trois systèmes, puis interface en anglais

La suite est rangée par version de production dans
[ROADMAP.md](ROADMAP.md).
