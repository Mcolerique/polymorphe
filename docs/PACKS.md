# Packs de contenu

Un pack est un fichier JSON d'entrées du workshop, importé d'un coup depuis la
page « Importer un pack » du workshop (`/workshop/:systemId/import`). Il sert à
saisir en masse du contenu qu'on ne peut pas livrer avec l'application, comme
les tables d'armes ou de cyberimplants d'un livre.

**Les packs ne vont jamais dans le dépôt.** Le dossier `packs/` à la racine est
ignoré par Git : on peut y ranger ses fichiers, un par table par exemple.

## Format

Une liste d'entrées, ou un objet qui précise le système :

```json
{
  "system": "cpr",
  "entries": [
    {
      "type": "weapon",
      "name": "Pistolet de démonstration",
      "tags": ["démo"],
      "data": { "skill": "handgun", "damage": "2d6", "rof": 2, "magazine": 10 }
    }
  ]
}
```

- `type` : un type que le workshop du système sait créer (Cyberpunk RED :
  `weapon`, `armor`, `cyberware`, `gear`, `npc` ; Avatar Legends : `playbook`,
  `technique`, `npc` ; D&D 5e : `item`, `spell`, `race`, `subrace`, `class`, `subclass`,
  `background`, `feat`, `monster`).
- `name` : un texte, ou `{ "en": "…", "fr": "…" }`.
- `tags` : facultatif.
- `data` : les champs de l'éditeur du workshop. Les champs facultatifs ont une
  valeur par défaut ; le plus simple pour connaître la forme exacte est de
  créer une entrée dans le workshop et de s'en inspirer.

Les exemples de ce document sont inventés.

## D&D 5e : champs de `data`

**Unités** : comme dans le SRD, les poids sont en **livres** et les distances
en **pieds**. L'interface les affiche en kilogrammes et en mètres (1 livre =
0,5 kg ; 5 pieds = 1,5 m). Un objet de 2 kg s'écrit donc `"weight": 4`.

### Objets (`item`)

Le champ `kind` donne la forme de l'objet : `gear`, `weapon`, `armor` ou
`shield`.

| Champ                | Tous les objets                                                                                          |
| -------------------- | -------------------------------------------------------------------------------------------------------- |
| `kind`               | `gear`, `weapon`, `armor` ou `shield`                                                                    |
| `weight`             | poids unitaire en livres (0 par défaut)                                                                  |
| `cost`               | `{ "quantity": 50, "unit": "gp" }` ; monnaies `pp`, `gp`, `ep`, `sp`, `cp`                               |
| `rarity`             | `common`, `uncommon`, `rare`, `very-rare`, `legendary`, `artifact`                                       |
| `requiresAttunement` | `true` si l'objet demande une harmonisation                                                              |
| `effects`            | effets actifs quand l'objet est équipé (et harmonisé s'il le demande), voir [Effets](#effets-dd-5e)      |
| `container`          | pour un contenant : `capacity` (livres), `weightlessContents` (sac sans fond), `external` (monture, chariot) |
| `category`           | famille d'objet libre (`adventuring-gear`, `tools`…) ; pour une arme ou une armure, voir ci-dessous      |
| `description`        | texte                                                                                                    |

| `kind`   | Champs propres                                                                                                                                                                  |
| -------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `weapon` | `category` (`simple`, `martial`), `ranged`, `damage` (`{ "dice": "1d8", "type": "slashing" }`), `versatileDice`, `range` (`{ "normal": 80, "long": 320 }` en pieds), `properties` (`finesse`, `light`, `heavy`, `reach`, `thrown`, `two-handed`, `versatile`, `ammunition`, `loading`), `magicBonus` |
| `armor`  | `category` (`light`, `medium`, `heavy`), `ac`, `dexCap` (plafond du bonus de Dextérité ; absent : pas de plafond), `strMinimum`, `stealthDisadvantage`                         |
| `shield` | `ac` (bonus à la CA, 2 par défaut)                                                                                                                                              |

Types de dégâts : `acid`, `bludgeoning`, `cold`, `fire`, `force`, `lightning`,
`necrotic`, `piercing`, `poison`, `psychic`, `radiant`, `slashing`, `thunder`.

### Sorts (`spell`)

| Champ          | Rôle                                                                                                     |
| -------------- | -------------------------------------------------------------------------------------------------------- |
| `level`        | 0 (sort mineur) à 9                                                                                       |
| `school`       | `abjuration`, `conjuration`, `divination`, `enchantment`, `evocation`, `illusion`, `necromancy`, `transmutation` |
| `castingTime`, `range`, `duration` | textes (« 1 action », « 18 m », « 1 minute »)                                        |
| `components`   | liste parmi `V`, `S`, `M`                                                                                 |
| `material`     | texte des composantes matérielles                                                                         |
| `concentration`, `ritual` | `true` ou `false`                                                                              |
| `description`  | texte du sort (obligatoire)                                                                               |
| `higherLevels` | effet aux niveaux supérieurs                                                                              |
| `classes`      | classes qui ont le sort : `["class:wizard", "class:sorcerer"]`                                            |

### Races (`race`) et sous-races (`subrace`)

| Champ         | Rôle                                                                     |
| ------------- | ------------------------------------------------------------------------ |
| `speed`       | race seulement : vitesse en pieds (30 par défaut)                        |
| `size`        | race seulement : `tiny`, `small`, `medium`, `large`                      |
| `raceId`      | sous-race seulement : identifiant de la race parente (`race:dwarf`)     |
| `description` | texte                                                                    |
| `features`    | les traits, voir ci-dessous                                              |

Un **trait** (`features`) :

| Champ         | Rôle                                                                                   |
| ------------- | -------------------------------------------------------------------------------------- |
| `id`          | identifiant unique dans la race : `darkvision`                                         |
| `name`        | nom                                                                                    |
| `description` | texte affiché sur la fiche                                                             |
| `level`       | niveau du personnage à partir duquel le trait s'applique (1 par défaut)                |
| `effects`     | effets fixes                                                                           |
| `choices`     | choix laissés au joueur                                                                |

Un **choix** (`choices`) : `id`, `name`, `count` (nombre de réponses),
`options` (réponses proposées ; absent : saisie libre), `repeatable`, et
`effects`, où `$choice` est remplacé par chaque réponse. Par exemple, +1 à deux
caractéristiques au choix :

```json
{
  "id": "abilities",
  "name": "Augmentation de caractéristiques",
  "count": 2,
  "options": ["str", "dex", "con", "int", "wis", "cha"],
  "effects": [{ "type": "bonus", "target": "ability:$choice", "value": "1" }]
}
```

### Classes (`class`) et sous-classes (`subclass`)

| Champ                     | Rôle                                                                                                                       |
| ------------------------- | -------------------------------------------------------------------------------------------------------------------------- |
| `hitDie`                  | classe : faces du dé de vie (6, 8, 10 ou 12)                                                                               |
| `spellcasting`            | magie : `{ "ability": "wis", "progression": "full" }` ; progression `full`, `half`, `third` ou `pact` ; voir ci-dessous    |
| `subclassLevel`           | classe : niveau de classe auquel la sous-classe se choisit                                                                  |
| `startingEquipment`       | classe : équipement de départ, voir ci-dessous                                                                              |
| `multiclassPrerequisites` | classe : liste de conditions, chacune remplie par l'une de ses options : `[[{ "ability": "str", "minimum": 13 }, { "ability": "dex", "minimum": 13 }]]` (Force 13 ou Dextérité 13) |
| `classId`                 | sous-classe : identifiant de la classe parente (`class:fighter`)                                                            |
| `description`             | sous-classe : texte                                                                                                         |
| `features`                | aptitudes, au format des traits de race ; `level` est un **niveau de classe**                                               |

Une aptitude de niveau 1 peut porter `"only": "starting"` (seulement si c'est
la première classe du personnage : maîtrises de départ) ou `"only":
"multiclass"` (seulement si la classe est prise en multiclassage). Les sorts de
la classe se rattachent depuis les sorts eux-mêmes, par leur champ `classes`.
Les aptitudes d'une sous-classe ne s'obtiennent pas avant le `subclassLevel` de
sa classe, et une sous-classe ne porte `spellcasting` que si sa classe ne lance
pas de sorts.

`spellcasting` peut aussi porter les tables qui servent au choix des sorts à la
montée de niveau, chacune de 20 nombres (un par niveau de classe) :

- `cantripsKnown` : sorts mineurs connus ;
- `spellsKnown` : sorts de niveau 1 ou plus appris (sorts connus du barde, ou
  sorts inscrits au grimoire du magicien) ; absent pour une classe qui prépare
  ses sorts dans toute sa liste (clerc, druide, paladin) ;
- `preparesSpells` : `true` si la classe choisit chaque jour ses sorts préparés.

### Équipement de départ (`startingEquipment`)

Pour une classe (reçu quand c'est la première classe du personnage) ou un
historique :

```json
{
  "items": [{ "item": "item:spellbook", "quantity": 1 }, { "category": "holy-symbol" }],
  "choices": [
    {
      "options": [
        [{ "item": "item:chain-mail" }],
        [{ "item": "item:leather-armor" }, { "item": "item:longbow" }, { "item": "item:arrow", "quantity": 20 }]
      ]
    }
  ],
  "gold": 15
}
```

- `items` : objets donnés ; `choices` : alternatives, chacune entre au moins
  deux lots ; `gold` : pièces d'or.
- Un élément est un objet (`item`, identifiant d'un objet du contenu) ou un
  objet à choisir dans une catégorie (`category`) ; `quantity` vaut 1 par
  défaut, et pour une catégorie c'est le nombre d'objets à choisir.
- Catégories : `simple-weapon`, `martial-weapon`, `simple-melee-weapon`,
  `martial-melee-weapon`, `arcane-focus`, `druidic-focus`, `holy-symbol`,
  `musical-instrument`.

### Historiques (`background`) et dons (`feat`)

| Champ           | Rôle                                                                                   |
| --------------- | -------------------------------------------------------------------------------------- |
| `description`   | texte                                                                                  |
| `prerequisites` | don : conditions de caractéristiques, au format de `multiclassPrerequisites`           |
| `startingEquipment` | historique : équipement de départ, au format de celui des classes                  |
| `features`      | capacités, au format des traits de race ; `level` est le niveau total du personnage    |

Les maîtrises d'un historique sont des effets (compétences imposées) ou des
choix (langues au choix). Un don peut n'avoir aucune capacité : sa description
s'affiche alors sur la fiche. Ses capacités s'ajoutent quand le personnage le
prend, par un choix de don (amélioration de caractéristiques, humain variante).

### Monstres (`monster`)

Le bloc de statistiques, affiché tel quel : `size` (`tiny` à `gargantuan`),
`creatureType`, `subtype`, `alignment`, `armorClass` (`{ "value": 13, "note":
"armure naturelle" }`), `hitPoints` (`{ "average": 22, "dice": "4d8 + 4" }`),
`speed` (`walk`, `fly`, `swim`, `climb`, `burrow` en pieds, `hover`),
`abilities` (les six scores), `saves` et `skills` (bonus maîtrisés : `{
"stealth": 4 }`), `damageVulnerabilities`, `damageResistances`,
`damageImmunities`, `conditionImmunities`, `senses` (`darkvision`,
`blindsight`, `tremorsense`, `truesight` en pieds, `passivePerception`),
`languages`, `challenge` (`"1/4"`, `"3"`…), `xp`, `description`, et les listes
`traits`, `actions`, `bonusActions`, `reactions`, `legendaryActions`. Chaque
élément de ces listes a un `name`, une `description` et, pour une attaque,
`attack` : `{ "bonus": 4, "damage": [{ "dice": "1d6 + 2", "type": "piercing" }] }`.

Monstres et PNJ (`npc`) acceptent une `image` facultative : une image JPEG,
PNG ou WebP intégrée (`data:image/jpeg;base64,…`), d'environ 375 Ko au plus.
Une adresse web n'est pas acceptée.

### Effets (D&D 5e)

| Effet                                                              | Rôle                                                                                                                                                                     |
| ------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `{ "type": "bonus", "target": "ac", "value": "1" }`                 | ajoute une valeur. Cibles : `ability:<carac>`, `save:<carac>`, `skill:<compétence>`, `passive:perception`, `ac`, `hp`, `speed`, `initiative`, `attack`, `damage`, `spell-dc`, `spell-attack` |
| `{ "type": "base", "target": "ac", "value": "13 + mod.dex" }`       | propose une valeur de base (la meilleure l'emporte). Cibles : `ac`, `speed`                                                                                              |
| `{ "type": "proficiency", "target": "skill:stealth" }`              | accorde une maîtrise (`level` : `half`, `full`, `expertise`). Cibles : `save:<carac>`, `skill:<compétence>`, `weapon:<arme ou catégorie>`, `armor:<catégorie>`, `tool:<outil>` |
| `{ "type": "grant", "kind": "language", "value": "elvish" }`        | accorde une langue (`language`), une résistance (`resistance`, valeur = type de dégâts) ou un sens (`sense`, par exemple `darkvision-60`)                                 |
| `{ "type": "resource", "id": "…", "max": "1", "recharge": "long_rest" }` | ressource à utilisations limitées (`recharge` : `short_rest`, `long_rest`, `dawn`, `never` ; `pool: true` pour une réserve de points)                             |

Les valeurs sont des formules : nombres, `+ - * /`, `min`, `max`, `floor`,
`ceil`, et les variables `level`, `prof`, `mod.<carac>`, `score.<carac>`,
`class.<classe>.level`. Un effet peut porter une condition `when` :
`attuned`, `no_armor`, `no_shield`, `no_armor_or_shield`, `armor`.

Caractéristiques : `str`, `dex`, `con`, `int`, `wis`, `cha`. Compétences :
identifiants anglais du SRD, avec des tirets (`acrobatics`, `animal-handling`,
`sleight-of-hand`, `stealth`…).

### Exemple

Un pack D&D inventé, avec un objet, un sort et une race :

```json
{
  "system": "dnd5e",
  "entries": [
    {
      "type": "item",
      "name": "Anneau de la marée",
      "tags": ["maison"],
      "data": {
        "kind": "gear",
        "weight": 0,
        "rarity": "uncommon",
        "requiresAttunement": true,
        "effects": [{ "type": "bonus", "target": "ac", "value": "1", "when": "attuned" }]
      }
    },
    {
      "type": "spell",
      "name": "Éclat d'écume",
      "data": {
        "level": 1,
        "school": "evocation",
        "castingTime": { "en": "1 action", "fr": "1 action" },
        "range": { "en": "30 feet", "fr": "9 m" },
        "duration": { "en": "Instantaneous", "fr": "Instantanée" },
        "components": ["V", "S"],
        "description": { "en": "A burst of sea foam.", "fr": "Une gerbe d'écume." },
        "classes": ["class:wizard"]
      }
    },
    {
      "type": "race",
      "name": "Peuple des récifs",
      "data": {
        "speed": 30,
        "size": "medium",
        "features": [
          {
            "id": "ability-scores",
            "name": { "en": "Ability Score Increase", "fr": "Augmentation de caractéristiques" },
            "effects": [{ "type": "bonus", "target": "ability:wis", "value": "2" }]
          },
          {
            "id": "swimmer",
            "name": { "en": "Swimmer", "fr": "Nageur" },
            "effects": [{ "type": "grant", "kind": "language", "value": "aquan" }]
          }
        ]
      }
    }
  ]
}
```

## Cyberpunk RED : champs de `data`

| Type        | Champs principaux                                                                                                                                                                                                  |
| ----------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `weapon`    | `skill`, `damage` (`2d6`), `rof`, `hands` (1 ou 2), `concealable`, `magazine`, `ammo`, `autofire`, `suppressive`, `quality` (`poor`, `standard`, `excellent`), `attackBonus`, `traits`, `weaponType`, `price`, `description` |
| `armor`     | `location` (`head`, `body`, `shield`), `sp`, `penalty`, `price`, `description`                                                                                                                                      |
| `cyberware` | `category`, `install` (`mall`, `clinic`, `hospital`), `humanityLoss` (`{ "fixed": 7, "dice": "2d6" }`), `foundation`, `slots`, `requiresFoundation`, `slotCost`, `paired`, `effects`, `price`, `description`         |
| `gear`      | `price`, `description`                                                                                                                                                                                             |
| `npc`       | `role`, `stats` (les dix CARAC), `hitPoints`, `skills` (base CARAC + niveau : `{ "handgun": 12 }`), `armor` (`{ "head": 4, "body": 7 }`), `weapons` (`name`, `damage`, `rof`, `notes`), `cyberware` et `gear` (listes de textes), `description`, `image` |

Effets d'un cyberimplant : `{ "type": "bonus", "target": "skill:perception", "value": "2" }`
pour un bonus, `{ "type": "base", "target": "skill:pick_lock", "value": "3" }`
pour une puce de compétence. Cibles : `stat:<carac>`, `skill:<compétence>`,
`initiative`, `hp`, `humanity`, `armor:head`, `armor:body` (identifiants dans
`packages/systems/cpr/src/rules.ts`).

## Avatar Legends : champs de `data`

| Type        | Champs principaux |
| ----------- | ----------------- |
| `playbook`  | `stats` (`creativity`, `focus`, `harmony`, `passion`), `principles` (deux textes, le premier côté positif de l'équilibre), `feature` (`name`, `description`), `moves` (`id`, `name`, `description`, `effects`), `demeanors`, `historyQuestions`, `connections`, `momentOfBalance`, `growthQuestion`, `description` |
| `technique` | `approach` (`defend_maneuver`, `advance_attack`, `evade_observe`), `training` (`water`, `earth`, `fire`, `air`, `weapons`, `technology`, `universal`, `group`), `rare`, `description` |
| `npc`       | `rank` (`minor`, `major`, `master`), `principle`, `drive`, `fatigue` (nombre de cases), `balance` (de −3 à +3), `conditions` (identifiants des cinq états du jeu, `troubled`, `guilty`, `angry`, `insecure`, `afraid`, ou textes libres), `techniques` (`name`, `approach`, `description`), `description`, `image` |

Une manœuvre qui augmente une caractéristique porte l'effet
`{ "type": "bonus", "target": "stat:passion", "value": "1" }`.

## Import

1. Choisir un ou plusieurs fichiers : ils sont lus dans le navigateur.
2. Une simulation indique pour chaque entrée : à créer, à mettre à jour,
   inchangée, ou en erreur (avec le champ en cause).
3. « Importer » écrit tout d'un coup. Une seule erreur bloque l'import entier.

Les entrées importées appartiennent à celui qui importe, publiées ou privées
selon son choix. Une entrée du pack qui porte le même type et le même nom
qu'une entrée de l'importateur la met à jour (nouvelle révision si elle a
changé) : corriger son pack puis le réimporter ne crée pas de doublons. 500
entrées au plus par import.
