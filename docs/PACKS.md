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
  `weapon`, `armor`, `cyberware`, `gear` ; Avatar Legends : `playbook`,
  `technique` ; D&D 5e : `item`, `spell`, `race`, `subrace`, `monster`).
- `name` : un texte, ou `{ "en": "…", "fr": "…" }`.
- `tags` : facultatif.
- `data` : les champs de l'éditeur du workshop. Les champs facultatifs ont une
  valeur par défaut ; le plus simple pour connaître la forme exacte est de
  créer une entrée dans le workshop et de s'en inspirer.

Les exemples de ce document sont inventés.

## Cyberpunk RED : champs de `data`

| Type        | Champs principaux                                                                                                                                                                                                  |
| ----------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `weapon`    | `skill`, `damage` (`2d6`), `rof`, `hands` (1 ou 2), `concealable`, `magazine`, `ammo`, `autofire`, `suppressive`, `quality` (`poor`, `standard`, `excellent`), `attackBonus`, `traits`, `weaponType`, `price`, `description` |
| `armor`     | `location` (`head`, `body`, `shield`), `sp`, `penalty`, `price`, `description`                                                                                                                                      |
| `cyberware` | `category`, `install` (`mall`, `clinic`, `hospital`), `humanityLoss` (`{ "fixed": 7, "dice": "2d6" }`), `foundation`, `slots`, `requiresFoundation`, `slotCost`, `paired`, `effects`, `price`, `description`         |
| `gear`      | `price`, `description`                                                                                                                                                                                             |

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
