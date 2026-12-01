/**
 * Actions : toutes les modifications possibles d'un personnage D&D 5e.
 *
 * L'interface n'écrit jamais dans la fiche. Elle décrit ce que l'utilisateur
 * veut faire par une action, et `reduce` renvoie le nouveau personnage sans
 * toucher à l'ancien. On y gagne l'annulation et un seul endroit où tenir les
 * données cohérentes.
 *
 * Principe : guider sans interdire. Une action garde les données bien formées
 * (pas de PV négatifs, pas plus d'emplacements dépensés qu'il n'en existe)
 * mais ne juge pas la légalité des choix du joueur. Une action impossible
 * (objet inconnu, emplacement déjà vide) est ignorée et renvoie le personnage
 * tel quel.
 */
import { current, produce } from "immer";
import type { ContentPack, Ref } from "@polymorphe/core";
import type { Dnd5eCharacter, ItemInstance, LevelEntry, SpellEntry } from "./character.ts";
import { compute } from "./compute.ts";
import type { Dnd5eContentEntry, EntryOf } from "./content.ts";

/** Une entrée de contenu de type objet. */
type ItemEntry = EntryOf<"item">;
import type { Effect } from "./effects.ts";
import type { Ability } from "./rules.ts";

/** À qui appartient un choix : la race, la sous-race, l'historique ou un niveau pris. */
export type ChoiceOwner =
  { kind: "race" | "subrace" | "background" } | { kind: "level"; index: number };

export type Dnd5eAction =
  // ── Identité et bases ──
  | {
      type: "setIdentity";
      field: keyof Dnd5eCharacter["identity"];
      value: string;
    }
  | { type: "setAbility"; ability: Ability; score: number }
  /** Changer de race efface la sous-race et les réponses aux anciens choix. */
  | { type: "setRace"; ref: Ref | null }
  | { type: "setSubrace"; ref: Ref | null }
  | { type: "setBackground"; ref: Ref | null }
  | { type: "setChoice"; owner: ChoiceOwner; choiceId: string; values: string[] }
  // ── Niveaux ──
  | { type: "addLevel"; class: Ref; hp: LevelEntry["hp"] }
  /**
   * Montée de niveau complète, en une seule étape d'historique : le niveau,
   * sa sous-classe éventuelle, les réponses à ses choix, les sorts appris et,
   * au premier niveau, l'équipement de départ. Les PV actuels augmentent
   * d'autant que le maximum.
   */
  | {
      type: "levelUp";
      class: Ref;
      hp: LevelEntry["hp"];
      subclass?: Ref;
      choices: Record<string, string[]>;
      spells?: SpellEntry[];
      equipment?: StartingEquipmentPick;
    }
  | { type: "removeLastLevel" }
  | { type: "setLevelHp"; index: number; hp: LevelEntry["hp"] }
  /** Pose la sous-classe sur un niveau, et la retire des autres niveaux de la même classe. */
  | { type: "setSubclass"; levelIndex: number; ref: Ref | null }
  // ── Inventaire ──
  | { type: "addItem"; instanceId: string; ref: Ref; quantity?: number }
  | { type: "setInventoryNotes"; value: string }
  /** Ajoute un équipement de départ choisi : ses objets et son or. */
  | { type: "addStartingEquipment"; equipment: StartingEquipmentPick }
  | { type: "removeItem"; instanceId: string }
  | {
      type: "updateItem";
      instanceId: string;
      changes: Partial<Omit<ItemInstance, "instanceId" | "ref">>;
    }
  /**
   * Crée un objet maison pour ce personnage et l'ajoute à l'inventaire. Son
   * identifiant doit commencer par `item:homebrew-`.
   */
  | { type: "addHomebrewItem"; entry: ItemEntry; instanceId: string; quantity?: number }
  /** Remplace un objet maison : tous les exemplaires en profitent. */
  | { type: "updateHomebrewItem"; entry: ItemEntry }
  /**
   * L'objet maison a été publié dans le workshop : ses exemplaires pointent
   * désormais vers l'entrée publiée, et la copie maison disparaît.
   */
  | { type: "replaceHomebrew"; homebrewId: string; ref: Ref }
  /**
   * Fait passer toutes les références à une entrée de contenu vers une autre
   * révision : nouvelle version d'un objet du workshop, par exemple.
   */
  | { type: "updateContentRef"; id: string; revision: number }
  | { type: "setCurrency"; unit: keyof Dnd5eCharacter["currency"]; amount: number }
  // ── Points de vie ──
  /** Les PV temporaires absorbent les dégâts en premier. */
  | { type: "takeDamage"; amount: number }
  /** Soigne sans dépasser le maximum. */
  | { type: "heal"; amount: number }
  | { type: "setTempHp"; amount: number }
  /**
   * Fixe les PV actuels, au plus le maximum. Ils peuvent descendre sous 0 :
   * certaines tables jouent la mort à un seuil négatif.
   */
  | { type: "setHp"; value: number }
  | { type: "setDeathSaves"; successes: number; failures: number }
  // ── Ressources de partie ──
  | { type: "spendSpellSlot"; level: number }
  | { type: "restoreSpellSlot"; level: number }
  | { type: "spendPactSlot" }
  | { type: "restorePactSlot" }
  | { type: "spendResource"; id: string; amount?: number }
  | { type: "restoreResource"; id: string; amount?: number }
  | { type: "spendHitDie"; die: string }
  | { type: "restoreHitDie"; die: string }
  | { type: "setInspiration"; value: boolean }
  | { type: "setCondition"; condition: string; active: boolean }
  | { type: "shortRest" }
  | { type: "longRest" }
  // ── Sorts ──
  | { type: "addSpell"; spell: SpellEntry }
  | { type: "removeSpell"; index: number }
  | { type: "setSpellPrepared"; index: number; prepared: boolean }
  | { type: "setSpellSource"; index: number; source: SpellEntry["source"] }
  // ── Ajustements manuels ──
  | { type: "addCustomEffect"; label: string; effect: Effect }
  | { type: "removeCustomEffect"; index: number }
  /** `null` retire la valeur forcée et rend la main au calcul. */
  | { type: "setOverride"; target: string; value: number | null };

/**
 * Équipement de départ une fois les choix faits : des objets précis, chacun
 * avec l'identifiant de son exemplaire, et de l'or.
 */
export type StartingEquipmentPick = {
  items: { instanceId: string; ref: Ref; quantity: number }[];
  gold: number;
};

/** Range un équipement de départ choisi dans l'inventaire et la bourse. */
function addEquipment(draft: Dnd5eCharacter, equipment: StartingEquipmentPick): void {
  for (const item of equipment.items) {
    if (draft.inventory.some((owned) => owned.instanceId === item.instanceId)) continue;
    draft.inventory.push({
      instanceId: item.instanceId,
      ref: item.ref,
      quantity: clamp(item.quantity, 1, Number.MAX_SAFE_INTEGER),
      equipped: false,
      attuned: false,
    });
  }
  draft.currency.gp += clamp(equipment.gold, 0, Number.MAX_SAFE_INTEGER);
}

/** Borne un entier entre un minimum et un maximum. */
function clamp(value: number, min: number, max: number): number {
  return Math.min(Math.max(Math.trunc(value), min), max);
}

/**
 * Change un compteur de dépenses sans sortir de `[0, max]`. Un compteur à zéro
 * est retiré : « rien de dépensé » s'écrit toujours de la même façon, par
 * l'absence de la clé.
 */
function adjustUsed(used: Record<string, number>, key: string, delta: number, max: number): void {
  const current = used[key] ?? 0;
  const next = clamp(current + delta, 0, Math.max(max, 0));
  if (next === current) return;
  if (next === 0) delete used[key];
  else used[key] = next;
}

export function reduce(
  character: Dnd5eCharacter,
  action: Dnd5eAction,
  content: ContentPack<Dnd5eContentEntry>,
): Dnd5eCharacter {
  // Les maximums (PV, emplacements, ressources) viennent de la fiche calculée
  // avant l'action. Elle n'est calculée que si l'action en a besoin.
  let computed: ReturnType<typeof compute> | undefined;
  const sheet = () => (computed ??= compute(character, content));

  // Immer applique les modifications sur un brouillon et renvoie un nouvel
  // objet ; si rien n'a changé, il renvoie le personnage d'origine.
  return produce(character, (draft) => {
    const { state } = draft;
    switch (action.type) {
      case "setIdentity":
        draft.identity[action.field] = action.value;
        break;

      case "setAbility":
        draft.abilities[action.ability] = clamp(action.score, 1, 30);
        break;

      case "setRace":
        draft.race = action.ref && { ref: action.ref, choices: {} };
        draft.subrace = null;
        break;

      case "setSubrace":
        draft.subrace = action.ref && { ref: action.ref, choices: {} };
        break;

      case "setBackground":
        draft.background = action.ref && { ref: action.ref, choices: {} };
        break;

      case "setChoice": {
        const { owner } = action;
        const target = owner.kind === "level" ? draft.levels[owner.index] : draft[owner.kind];
        if (target) target.choices[action.choiceId] = action.values;
        break;
      }

      case "addLevel":
        if (draft.levels.length < 20) {
          draft.levels.push({ class: action.class, hp: action.hp, choices: {} });
        }
        break;

      case "levelUp": {
        if (draft.levels.length >= 20) break;
        draft.levels.push({
          class: action.class,
          hp: action.hp,
          choices: action.choices,
          ...(action.subclass ? { subclass: action.subclass } : {}),
        });
        // Un sort déjà connu n'est pas ajouté une seconde fois.
        for (const spell of action.spells ?? []) {
          if (!draft.spells.some((known) => known.spellRef.id === spell.spellRef.id)) {
            draft.spells.push(spell);
          }
        }
        if (action.equipment) addEquipment(draft, action.equipment);
        // Le calcul se fait sur l'état final, hors du brouillon d'Immer.
        const after = compute(current(draft), content);
        const gained = after.hpMax.total - sheet().hpMax.total;
        state.hp.current = Math.max(state.hp.current + gained, 0);
        break;
      }

      case "removeLastLevel":
        draft.levels.pop();
        break;

      case "setLevelHp": {
        const level = draft.levels[action.index];
        if (level) level.hp = action.hp;
        break;
      }

      case "setSubclass": {
        const level = draft.levels[action.levelIndex];
        if (!level) break;
        for (const other of draft.levels) {
          if (other.class.id === level.class.id) delete other.subclass;
        }
        if (action.ref) level.subclass = action.ref;
        break;
      }

      case "setInventoryNotes":
        draft.inventoryNotes = action.value;
        break;

      case "addStartingEquipment":
        addEquipment(draft, action.equipment);
        break;

      case "addItem":
        if (draft.inventory.some((item) => item.instanceId === action.instanceId)) break;
        draft.inventory.push({
          instanceId: action.instanceId,
          ref: action.ref,
          quantity: clamp(action.quantity ?? 1, 0, Number.MAX_SAFE_INTEGER),
          equipped: false,
          attuned: false,
        });
        break;

      case "removeItem": {
        const index = draft.inventory.findIndex((item) => item.instanceId === action.instanceId);
        if (index === -1) break;
        const [removed] = draft.inventory.splice(index, 1);
        // Ce que l'objet contenait revient là où il était lui-même rangé.
        for (const item of draft.inventory) {
          if (item.containerId !== action.instanceId) continue;
          if (removed?.containerId) item.containerId = removed.containerId;
          else delete item.containerId;
        }
        // Un objet maison dont il ne reste aucun exemplaire disparaît aussi.
        draft.homebrew = draft.homebrew.filter((entry) =>
          draft.inventory.some((item) => item.ref.id === entry.id),
        );
        break;
      }

      case "addHomebrewItem": {
        const { entry } = action;
        if (!entry.id.startsWith("item:homebrew-")) break;
        if (draft.inventory.some((item) => item.instanceId === action.instanceId)) break;
        if (!draft.homebrew.some((existing) => existing.id === entry.id))
          draft.homebrew.push(entry);
        draft.inventory.push({
          instanceId: action.instanceId,
          ref: { id: entry.id, revision: entry.revision },
          quantity: clamp(action.quantity ?? 1, 0, Number.MAX_SAFE_INTEGER),
          equipped: false,
          attuned: false,
        });
        break;
      }

      case "replaceHomebrew": {
        if (!draft.homebrew.some((entry) => entry.id === action.homebrewId)) break;
        for (const item of draft.inventory) {
          if (item.ref.id === action.homebrewId) item.ref = action.ref;
        }
        draft.homebrew = draft.homebrew.filter((entry) => entry.id !== action.homebrewId);
        break;
      }

      case "updateHomebrewItem": {
        const index = draft.homebrew.findIndex((entry) => entry.id === action.entry.id);
        if (index === -1) break;
        // La révision ne change pas : l'objet n'appartient qu'à ce personnage.
        draft.homebrew[index] = { ...action.entry, revision: draft.homebrew[index]!.revision };
        break;
      }

      case "updateItem": {
        const item = draft.inventory.find(
          (candidate) => candidate.instanceId === action.instanceId,
        );
        if (!item) break;
        const { containerId } = action.changes;
        if (containerId !== undefined) {
          // Refuse de ranger un objet dans lui-même ou dans ce qu'il contient.
          let cursor: string | undefined = containerId;
          const seen = new Set<string>();
          while (cursor && !seen.has(cursor)) {
            if (cursor === item.instanceId) return;
            seen.add(cursor);
            cursor = draft.inventory.find((other) => other.instanceId === cursor)?.containerId;
          }
        }
        Object.assign(item, action.changes);
        // Une chaîne vide sort l'objet de son contenant.
        if (item.containerId === "") delete item.containerId;
        // Un objet rangé n'est plus porté sur soi.
        if (item.containerId) item.equipped = false;
        item.quantity = clamp(item.quantity, 0, Number.MAX_SAFE_INTEGER);
        break;
      }

      case "updateContentRef":
        rewriteRefs(draft, action.id, action.revision);
        break;

      case "setCurrency":
        draft.currency[action.unit] = clamp(action.amount, 0, Number.MAX_SAFE_INTEGER);
        break;

      case "takeDamage": {
        const damage = Math.max(Math.trunc(action.amount), 0);
        const absorbed = Math.min(state.hp.temp, damage);
        state.hp.temp -= absorbed;
        state.hp.current = Math.max(state.hp.current - (damage - absorbed), 0);
        break;
      }

      case "heal": {
        const amount = Math.max(Math.trunc(action.amount), 0);
        if (amount === 0) break;
        // Revenir au-dessus de 0 PV met fin aux jets de sauvegarde contre la mort.
        if (state.hp.current === 0) state.deathSaves = { successes: 0, failures: 0 };
        state.hp.current = Math.min(state.hp.current + amount, sheet().hpMax.total);
        break;
      }

      case "setTempHp":
        state.hp.temp = clamp(action.amount, 0, Number.MAX_SAFE_INTEGER);
        break;

      case "setHp": {
        const value = Math.min(Math.trunc(action.value), Math.max(sheet().hpMax.total, 0));
        // Revenir au-dessus de 0 PV met fin aux jets de sauvegarde contre la mort.
        if (state.hp.current <= 0 && value > 0) state.deathSaves = { successes: 0, failures: 0 };
        state.hp.current = value;
        break;
      }

      case "setDeathSaves":
        state.deathSaves = {
          successes: clamp(action.successes, 0, 3),
          failures: clamp(action.failures, 0, 3),
        };
        break;

      case "spendSpellSlot":
      case "restoreSpellSlot": {
        const max = sheet().spellcasting.slots[action.level] ?? 0;
        const delta = action.type === "spendSpellSlot" ? 1 : -1;
        adjustUsed(state.spellSlotsUsed, String(action.level), delta, max);
        break;
      }

      case "spendPactSlot":
      case "restorePactSlot": {
        const max = sheet().spellcasting.pact?.count ?? 0;
        const delta = action.type === "spendPactSlot" ? 1 : -1;
        state.pactSlotsUsed = clamp(state.pactSlotsUsed + delta, 0, max);
        break;
      }

      case "spendResource":
      case "restoreResource": {
        const resource = sheet().resources.find((candidate) => candidate.id === action.id);
        if (!resource) break;
        const amount = Math.max(Math.trunc(action.amount ?? 1), 0);
        const delta = action.type === "spendResource" ? amount : -amount;
        adjustUsed(state.resourcesUsed, action.id, delta, resource.max.total);
        break;
      }

      case "spendHitDie":
      case "restoreHitDie": {
        const max = sheet().hitDice[action.die];
        if (max === undefined) break;
        adjustUsed(state.hitDiceUsed, action.die, action.type === "spendHitDie" ? 1 : -1, max);
        break;
      }

      case "setInspiration":
        state.inspiration = action.value;
        break;

      case "setCondition": {
        const index = state.conditions.indexOf(action.condition);
        if (action.active && index === -1) state.conditions.push(action.condition);
        if (!action.active && index !== -1) state.conditions.splice(index, 1);
        break;
      }

      case "shortRest":
        // Repos court : ressources qui s'y rechargent et magie de pacte. Les dés
        // de vie se dépensent un par un, avec `spendHitDie` puis `heal`.
        for (const resource of sheet().resources) {
          if (resource.recharge === "short_rest") delete state.resourcesUsed[resource.id];
        }
        state.pactSlotsUsed = 0;
        break;

      case "longRest": {
        state.hp.current = sheet().hpMax.total;
        state.hp.temp = 0;
        state.deathSaves = { successes: 0, failures: 0 };
        state.spellSlotsUsed = {};
        state.pactSlotsUsed = 0;
        for (const resource of sheet().resources) {
          if (resource.recharge === "short_rest" || resource.recharge === "long_rest") {
            delete state.resourcesUsed[resource.id];
          }
        }
        // On récupère la moitié de ses dés de vie (au moins un), les plus gros d'abord.
        let toRecover = Math.max(Math.floor(sheet().level / 2), 1);
        const dice = Object.keys(state.hitDiceUsed).sort(
          (a, b) => Number(b.slice(1)) - Number(a.slice(1)),
        );
        for (const die of dice) {
          const recovered = Math.min(state.hitDiceUsed[die] ?? 0, toRecover);
          toRecover -= recovered;
          adjustUsed(state.hitDiceUsed, die, -recovered, Number.MAX_SAFE_INTEGER);
        }
        break;
      }

      case "addSpell":
        draft.spells.push(action.spell);
        break;

      case "removeSpell":
        if (draft.spells[action.index]) draft.spells.splice(action.index, 1);
        break;

      case "setSpellPrepared": {
        const spell = draft.spells[action.index];
        if (spell) spell.prepared = action.prepared;
        break;
      }

      case "setSpellSource": {
        const spell = draft.spells[action.index];
        if (spell) spell.source = action.source;
        break;
      }

      case "addCustomEffect":
        draft.customEffects.push({ label: action.label, effect: action.effect });
        break;

      case "removeCustomEffect":
        if (draft.customEffects[action.index]) draft.customEffects.splice(action.index, 1);
        break;

      case "setOverride": {
        const index = draft.overrides.findIndex((override) => override.target === action.target);
        if (action.value === null) {
          if (index !== -1) draft.overrides.splice(index, 1);
        } else if (index === -1) {
          draft.overrides.push({ target: action.target, value: action.value });
        } else {
          draft.overrides[index] = { target: action.target, value: action.value };
        }
        break;
      }
    }
  });
}

/**
 * Remplace, partout dans le personnage, les références à une entrée par une
 * autre révision : les objets `{ id, revision }` et les réponses de choix
 * `identifiant@révision`. Les objets maison, qui ne sont pas des références,
 * ne sont pas concernés.
 */
function rewriteRefs(node: unknown, id: string, revision: number): void {
  if (Array.isArray(node)) {
    node.forEach((child, index) => {
      if (typeof child === "string" && child.startsWith(`${id}@`))
        node[index] = `${id}@${revision}`;
      else rewriteRefs(child, id, revision);
    });
    return;
  }
  if (!node || typeof node !== "object") return;
  const record = node as Record<string, unknown>;
  if (record.id === id && typeof record.revision === "number" && Object.keys(record).length === 2) {
    record.revision = revision;
    return;
  }
  for (const [key, child] of Object.entries(record)) {
    // Les entrées maison portent un `id` et une `revision`, mais ne sont pas des références.
    if (key === "homebrew") continue;
    rewriteRefs(child, id, revision);
  }
}

/**
 * Toutes les références à du contenu dans un personnage : objets
 * `{ id, revision }` et réponses de choix `identifiant@révision`.
 */
export function collectRefs(character: Dnd5eCharacter): { id: string; revision: number }[] {
  const found = new Map<string, { id: string; revision: number }>();
  const visit = (node: unknown, key?: string): void => {
    if (key === "homebrew") return;
    if (typeof node === "string") {
      const match = /^([a-z]+:[^@]+)@(\d+)$/.exec(node);
      if (match?.[1] && match[2]) found.set(node, { id: match[1], revision: Number(match[2]) });
      return;
    }
    if (Array.isArray(node)) return node.forEach((child) => visit(child));
    if (!node || typeof node !== "object") return;
    const record = node as Record<string, unknown>;
    if (
      typeof record.id === "string" &&
      typeof record.revision === "number" &&
      Object.keys(record).length === 2
    ) {
      found.set(`${record.id}@${record.revision}`, { id: record.id, revision: record.revision });
      return;
    }
    for (const [childKey, child] of Object.entries(record)) visit(child, childKey);
  };
  visit(character);
  return [...found.values()];
}
