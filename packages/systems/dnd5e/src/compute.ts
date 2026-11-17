/**
 * Calcul de la fiche D&D 5e.
 *
 * `compute` est une fonction pure : à partir du personnage stocké et du
 * contenu, elle recalcule toute la fiche. Elle ne lève jamais d'erreur sur un
 * contenu incomplet ou mal écrit : le problème est signalé dans `warnings` et
 * le reste de la fiche est calculé normalement.
 *
 * Le calcul suit des étapes dans un ordre fixe. Une formule ne peut lire que
 * les valeurs des étapes déjà passées, ce qui exclut les dépendances
 * circulaires.
 */
import {
  evaluateFormula,
  FormulaError,
  slugOf,
  sumParts,
  type Computed,
  type ContentPack,
  type LocalizedText,
  type Part,
  type Ref,
} from "@polymorphe/core";
import type { Dnd5eCharacter, ItemInstance, LevelEntry } from "./character.ts";
import type { ChoiceOwner } from "./actions.ts";
import {
  parseEntryAnswer,
  type Choice,
  type Dnd5eContentEntry,
  type EntryOf,
  type Feature,
} from "./content.ts";
import type { Effect, Flag } from "./effects.ts";
import {
  ABILITIES,
  abilityModifier,
  bestProficiency,
  PACT_SLOTS,
  proficiencyBonus,
  proficiencyValue,
  SKILL_ABILITIES,
  SKILLS,
  SPELL_SLOTS,
  type Ability,
  type ProficiencyLevel,
  type Skill,
} from "./rules.ts";

/** Problème rencontré pendant le calcul, sans l'interrompre. */
export type Warning = {
  code:
    | "missing-content" // une référence ne correspond à aucune entrée
    | "bad-formula" // une formule n'a pas pu être évaluée
    | "unknown-target" // un effet ou une valeur forcée vise une cible inconnue
    | "multiple-armor"; // plusieurs armures ou boucliers équipés
  detail: string;
};

/** Un choix auquel il manque des réponses. */
export type PendingChoice = {
  /** Capacité qui porte le choix : `class:bard#skills`. */
  source: string;
  choiceId: string;
  expected: number;
  chosen: number;
};

/** Un choix offert au personnage, avec les réponses déjà données. */
export type OfferedChoice = {
  /** Capacité qui porte le choix : `class:bard#expertise`. */
  source: string;
  featureName: LocalizedText;
  /** Où les réponses sont stockées, pour l'action `setChoice`. */
  owner: ChoiceOwner;
  /**
   * Clé des réponses chez ce propriétaire. C'est l'identifiant du choix, sauf
   * pour un choix porté par un don : la clé est alors préfixée par le choix
   * qui a désigné le don, pour que deux dons ne se mélangent pas.
   */
  key: string;
  choice: Choice;
  values: string[];
};

/** Poids porté et contenu de chaque contenant, en livres. */
export type InventoryWeight = {
  /** Ce que le personnage porte : hors montures et contenants laissés ailleurs. */
  carried: number;
  /** Poids du contenu de chaque contenant, par identifiant d'exemplaire. */
  containers: Record<string, { contents: number; capacity?: number }>;
};

/** Une ligne d'attaque pour une arme équipée. */
export type Attack = {
  instanceId: string;
  itemId: string;
  name: LocalizedText;
  ability: Ability;
  proficient: boolean;
  attack: Computed;
  /** Absent pour les armes qui n'infligent pas de dégâts (filet). */
  damage?: { dice: string; bonus: Computed; type: string };
  properties: string[];
};

/** La fiche calculée. Jamais stockée. */
export type Dnd5eDerived = {
  level: number;
  /** Niveau dans chaque classe, par identifiant de classe. */
  classLevels: Record<string, number>;
  proficiencyBonus: number;
  abilities: Record<Ability, { score: Computed; modifier: number }>;
  saves: Record<Ability, { proficient: boolean; bonus: Computed }>;
  skills: Record<Skill, { ability: Ability; proficiency: ProficiencyLevel; bonus: Computed }>;
  passivePerception: Computed;
  ac: Computed;
  hpMax: Computed;
  /** Vitesse, en pieds. */
  speed: Computed;
  initiative: Computed;
  /** Nombre total de dés de vie, par type de dé : `{ d8: 5, d6: 1 }`. */
  hitDice: Record<string, number>;
  spellcasting: {
    /** Niveau de lanceur cumulé, hors magie de pacte. */
    casterLevel: number;
    /** Nombre d'emplacements par niveau d'emplacement. */
    slots: Record<number, number>;
    /** Emplacements de magie de pacte, comptés à part. */
    pact?: { count: number; slotLevel: number };
    /** DD et bonus d'attaque des sorts, par classe de lanceur. */
    classes: { classId: string; ability: Ability; dc: Computed; attack: Computed }[];
  };
  attacks: Attack[];
  inventory: InventoryWeight;
  resources: {
    id: string;
    name?: LocalizedText;
    max: Computed;
    recharge: string;
    /** Réserve de points dépensés par montants libres, plutôt qu'utilisations à l'unité. */
    pool: boolean;
  }[];
  proficiencies: { weapons: string[]; armor: string[]; tools: string[] };
  /** Octrois non chiffrés : langues, résistances… */
  grants: { kind: string; value: string; source: string }[];
  /** Capacités actives, dans l'ordre d'obtention. */
  features: { id: string; name: LocalizedText; description?: LocalizedText }[];
  /** Tous les choix offerts par les capacités actives, résolus ou non. */
  choices: OfferedChoice[];
  pendingChoices: PendingChoice[];
  warnings: Warning[];
};

/** Un effet en vigueur et ce qui l'apporte. */
type ActiveEffect = {
  effect: Effect;
  /** Identifiant de la source, repris dans le détail des calculs. */
  source: string;
  /** Pour un effet d'objet : l'objet est-il harmonisé ? */
  attuned?: boolean;
};

/** Construit un objet à partir d'une liste de clés. */
function record<Key extends string, Value>(
  keys: readonly Key[],
  build: (key: Key) => Value,
): Record<Key, Value> {
  return Object.fromEntries(keys.map((key) => [key, build(key)])) as Record<Key, Value>;
}

/** Remplace `$choice` par la réponse du joueur dans les champs texte d'un modèle d'effet. */
function instantiate(template: Effect, answer: string): Effect {
  return Object.fromEntries(
    Object.entries(template).map(([key, value]) => [
      key,
      typeof value === "string" ? value.replaceAll("$choice", answer) : value,
    ]),
  ) as Effect;
}

/** Nom de variable d'une classe dans les formules : `class:blood-hunter` donne `blood_hunter`. */
function variableSlug(id: string): string {
  return slugOf(id).replaceAll("-", "_");
}

export function compute(
  character: Dnd5eCharacter,
  content: ContentPack<Dnd5eContentEntry>,
): Dnd5eDerived {
  const warnings: Warning[] = [];
  const pendingChoices: PendingChoice[] = [];
  const choices: OfferedChoice[] = [];
  const features: Dnd5eDerived["features"] = [];
  const collected: ActiveEffect[] = [];

  // Objets créés pour ce personnage : cherchés en plus du contenu partagé.
  const homebrew = new Map(
    character.homebrew.map((entry) => [`${entry.id}@${entry.revision}`, entry]),
  );

  /** Retrouve une entrée du type attendu, ou signale son absence. */
  const lookup = <Type extends Dnd5eContentEntry["type"]>(
    ref: Ref,
    type: Type,
  ): EntryOf<Type> | undefined => {
    const entry = homebrew.get(`${ref.id}@${ref.revision}`) ?? content.get(ref);
    if (entry?.type === type) return entry as EntryOf<Type>;
    warnings.push({ code: "missing-content", detail: `${ref.id}@${ref.revision}` });
    return undefined;
  };

  /** Active une capacité : ses effets fixes, puis ceux des choix déjà faits. */
  /**
   * Active une capacité : ses effets fixes, puis ce qu'apportent les réponses
   * déjà données à ses choix.
   *
   * @param prefix préfixe des clés de réponse, pour les capacités d'un don
   */
  const addFeature = (
    entryId: string,
    feature: Feature,
    owner: ChoiceOwner,
    answers: Record<string, string[]>,
    prefix = "",
  ) => {
    const source = `${entryId}#${feature.id}`;
    features.push({
      id: source,
      name: feature.name,
      ...(feature.description ? { description: feature.description } : {}),
    });
    for (const effect of feature.effects) collected.push({ effect, source });

    // Un choix est complet quand il a toutes ses réponses ; un groupe
    // d'alternatives l'est dès que l'un de ses choix l'est.
    const complete = new Map<string, boolean>();
    const incomplete: { key: string; choice: Choice; chosen: number }[] = [];

    for (const choice of feature.choices) {
      const key = prefix + choice.id;
      const chosen = (answers[key] ?? []).slice(0, choice.count);
      choices.push({ source, featureName: feature.name, owner, key, choice, values: chosen });
      const done = chosen.length >= choice.count;
      if (choice.group) {
        complete.set(choice.group, (complete.get(choice.group) ?? false) || done);
      }
      if (!done) incomplete.push({ key, choice, chosen: chosen.length });

      for (const answer of chosen) {
        for (const template of choice.effects) {
          collected.push({ effect: instantiate(template, answer), source });
        }
        // Option qui apporte sa propre capacité (style de combat…).
        const option = choice.features?.find((candidate) => candidate.id === answer);
        if (option) {
          const optionSource = `${source}/${option.id}`;
          features.push({
            id: optionSource,
            name: option.name,
            ...(option.description ? { description: option.description } : {}),
          });
          for (const effect of option.effects) collected.push({ effect, source: optionSource });
        }
        // Entrée de contenu désignée (un don) : toutes ses capacités s'ajoutent.
        if (choice.entryType) {
          const ref = parseEntryAnswer(answer);
          const entry = ref && lookup(ref, choice.entryType);
          if (entry) {
            features.push({
              id: entry.id,
              name: entry.name,
              ...(entry.data.description ? { description: entry.data.description } : {}),
            });
            for (const entryFeature of entry.data.features) {
              addFeature(entry.id, entryFeature, owner, answers, `${key}/${entry.id}/`);
            }
          }
        }
      }
    }

    // Un choix d'un groupe déjà résolu par une autre alternative n'est pas en attente.
    for (const { key, choice, chosen } of incomplete) {
      if (choice.group && complete.get(choice.group)) continue;
      // Un groupe non résolu n'est signalé qu'une fois, par son premier choix.
      if (
        choice.group &&
        incomplete.find((other) => other.choice.group === choice.group)?.key !== key
      ) {
        continue;
      }
      pendingChoices.push({ source, choiceId: key, expected: choice.count, chosen });
    }
  };

  // ─── Étape 1 : collecte des sources ────────────────────────────────────────

  const level = character.levels.length;

  // Regroupe les niveaux par classe, en gardant l'ordre de prise.
  // `indexes` garde la position de chaque niveau dans la liste complète.
  const classes = new Map<
    string,
    { ref: Ref; subclass?: Ref; entries: LevelEntry[]; indexes: number[] }
  >();
  for (const [index, entry] of character.levels.entries()) {
    let taken = classes.get(entry.class.id);
    if (!taken) {
      taken = { ref: entry.class, entries: [], indexes: [] };
      classes.set(entry.class.id, taken);
    }
    taken.entries.push(entry);
    taken.indexes.push(index);
    if (entry.subclass) taken.subclass = entry.subclass;
  }
  const firstClassId = character.levels[0]?.class.id;

  // Race et historique : leurs capacités se débloquent selon le niveau total.
  let raceSpeed: Part | undefined;
  const race = character.race && lookup(character.race.ref, "race");
  if (race && character.race) {
    raceSpeed = { source: race.id, value: race.data.speed };
    for (const feature of race.data.features) {
      if (feature.level <= Math.max(level, 1)) {
        addFeature(race.id, feature, { kind: "race" }, character.race.choices);
      }
    }
  }
  const subrace = character.subrace && lookup(character.subrace.ref, "subrace");
  if (subrace && character.subrace) {
    for (const feature of subrace.data.features) {
      if (feature.level <= Math.max(level, 1)) {
        addFeature(subrace.id, feature, { kind: "subrace" }, character.subrace.choices);
      }
    }
  }
  const background = character.background && lookup(character.background.ref, "background");
  if (background && character.background) {
    for (const feature of background.data.features) {
      if (feature.level <= Math.max(level, 1)) {
        addFeature(background.id, feature, { kind: "background" }, character.background.choices);
      }
    }
  }

  // Classes et sous-classes : une aptitude de niveau N prend ses réponses dans
  // le N-ième niveau pris dans cette classe.
  const hitDice: Record<string, number> = {};
  const casters: { classId: string; ability: Ability; progression: string; level: number }[] = [];
  for (const [classId, taken] of classes) {
    const classLevel = taken.entries.length;
    const classEntry = lookup(taken.ref, "class");
    const subclassEntry = taken.subclass && lookup(taken.subclass, "subclass");

    if (classEntry) {
      const die = `d${classEntry.data.hitDie}`;
      hitDice[die] = (hitDice[die] ?? 0) + classLevel;
    }
    const spellcasting = classEntry?.data.spellcasting ?? subclassEntry?.data.spellcasting;
    if (spellcasting) casters.push({ classId, ...spellcasting, level: classLevel });

    for (const entry of [classEntry, subclassEntry]) {
      if (!entry) continue;
      for (const feature of entry.data.features) {
        if (feature.level > classLevel) continue;
        if (feature.only === "starting" && classId !== firstClassId) continue;
        if (feature.only === "multiclass" && classId === firstClassId) continue;
        const index = taken.indexes[feature.level - 1];
        if (index === undefined) continue;
        addFeature(
          entry.id,
          feature,
          { kind: "level", index },
          taken.entries[feature.level - 1]?.choices ?? {},
        );
      }
    }
  }

  // Objets équipés : leurs effets, et ce qu'ils sont (arme, armure, bouclier).
  const weapons: { instance: ItemInstance; item: EntryOf<"item"> }[] = [];
  const armors: EntryOf<"item">[] = [];
  const shields: EntryOf<"item">[] = [];
  for (const instance of character.inventory) {
    if (!instance.equipped) continue;
    const item = lookup(instance.ref, "item");
    if (!item) continue;
    if (item.data.kind === "weapon") weapons.push({ instance, item });
    if (item.data.kind === "armor") armors.push(item);
    if (item.data.kind === "shield") shields.push(item);
    // Un objet à harmoniser ne fait rien tant qu'il ne l'est pas.
    if (item.data.requiresAttunement && !instance.attuned) continue;
    for (const effect of item.data.effects) {
      collected.push({ effect, source: item.id, attuned: instance.attuned });
    }
  }
  if (armors.length > 1) warnings.push({ code: "multiple-armor", detail: "armor" });
  if (shields.length > 1) warnings.push({ code: "multiple-armor", detail: "shield" });
  const armor = armors[0];
  const shield = shields[0];

  // Effets ajoutés à la main.
  for (const { label, effect } of character.customEffects) {
    collected.push({ effect, source: `custom:${label}` });
  }

  // Écarte les effets dont la condition n'est pas remplie, puis les trie par type.
  const bonuses = new Map<string, ActiveEffect[]>();
  const bases = new Map<string, ActiveEffect[]>();
  const proficiencies = new Map<string, ProficiencyLevel>();
  const flags = new Set<string>();
  const resourceEffects = new Map<string, Extract<Effect, { type: "resource" }>>();
  const grants: Dnd5eDerived["grants"] = [];
  for (const active of collected) {
    const { effect, source } = active;
    if (effect.when === "attuned" && !active.attuned) continue;
    if (effect.when === "no_armor" && armor) continue;
    if (effect.when === "no_shield" && shield) continue;
    if (effect.when === "no_armor_or_shield" && (armor || shield)) continue;
    if (effect.when === "armor" && !armor) continue;
    switch (effect.type) {
      case "bonus":
      case "base": {
        const index = effect.type === "bonus" ? bonuses : bases;
        index.set(effect.target, [...(index.get(effect.target) ?? []), active]);
        break;
      }
      case "proficiency":
        proficiencies.set(
          effect.target,
          bestProficiency(proficiencies.get(effect.target) ?? "none", effect.level),
        );
        break;
      case "flag":
        flags.add(effect.id);
        break;
      case "resource":
        // Une déclaration plus tardive remplace la précédente : c'est ainsi
        // qu'une aptitude de haut niveau améliore une ressource existante.
        resourceEffects.set(effect.id, effect);
        break;
      case "grant":
        grants.push({ kind: effect.kind, value: effect.value, source });
        break;
    }
  }
  const hasFlag = (flag: Flag): boolean => flags.has(flag);
  const proficiencyOf = (target: string): ProficiencyLevel => proficiencies.get(target) ?? "none";

  // ─── Outils de calcul ──────────────────────────────────────────────────────

  const prof = proficiencyBonus(level);

  // Variables lisibles par les formules. Elles s'enrichissent au fil des étapes.
  const variables = new Map<string, number>([
    ["level", level],
    ["prof", prof],
  ]);
  for (const [classId, taken] of classes) {
    variables.set(`class.${variableSlug(classId)}.level`, taken.entries.length);
  }
  const scope = (name: string): number | undefined =>
    // Une classe que le personnage n'a pas vaut 0 niveau, pas une erreur.
    variables.get(name) ?? (/^class\.\w+\.level$/.test(name) ? 0 : undefined);

  /** Évalue une formule, arrondie à l'inférieur comme le veut la règle générale. */
  const evaluate = (formula: string, source: string): number | undefined => {
    try {
      return Math.floor(evaluateFormula(formula, scope));
    } catch (error) {
      if (!(error instanceof FormulaError)) throw error;
      warnings.push({ code: "bad-formula", detail: `${source} : ${error.message}` });
      return undefined;
    }
  };

  const overrides = new Map(character.overrides.map(({ target, value }) => [target, value]));
  /** Cibles que le calcul a effectivement lues, pour repérer les effets sans effet. */
  const usedTargets = new Set<string>();

  /** Termine une valeur : ajoute les bonus visant la cible, puis la valeur forcée s'il y en a une. */
  const finalize = (target: string, parts: Part[]): Computed => {
    usedTargets.add(target);
    for (const { effect, source } of bonuses.get(target) ?? []) {
      if (effect.type !== "bonus") continue;
      const value = evaluate(effect.value, source);
      if (value !== undefined) parts.push({ source, value });
    }
    const result = sumParts(parts);
    const forced = overrides.get(target);
    return forced === undefined ? result : { ...result, total: forced, overridden: true };
  };

  /** Ajoute aux candidats les valeurs de base proposées par les effets, et garde la meilleure. */
  const bestBase = (target: string, candidates: Part[][]): Part[] => {
    for (const { effect, source } of bases.get(target) ?? []) {
      if (effect.type !== "base") continue;
      const value = evaluate(effect.value, source);
      if (value !== undefined) candidates.push([{ source, value }]);
    }
    const total = (parts: Part[]) => parts.reduce((sum, part) => sum + part.value, 0);
    return candidates.reduce((best, parts) => (total(parts) > total(best) ? parts : best), []);
  };

  // ─── Étape 2 : caractéristiques ────────────────────────────────────────────

  const abilities = record(ABILITIES, (ability) => {
    const score = finalize(`ability:${ability}`, [
      { source: "base", value: character.abilities[ability] },
    ]);
    return { score, modifier: abilityModifier(score.total) };
  });
  for (const ability of ABILITIES) {
    variables.set(`score.${ability}`, abilities[ability].score.total);
    variables.set(`mod.${ability}`, abilities[ability].modifier);
  }
  const abilityPart = (ability: Ability): Part => ({
    source: `ability:${ability}`,
    value: abilities[ability].modifier,
  });
  const proficiencyPart = (proficiency: ProficiencyLevel): Part => ({
    source: `proficiency:${proficiency}`,
    value: proficiencyValue(proficiency, prof),
  });

  // ─── Étape 3 : maîtrises ───────────────────────────────────────────────────

  const saves = record(ABILITIES, (ability) => {
    const proficiency = proficiencyOf(`save:${ability}`);
    return {
      proficient: proficiency !== "none",
      bonus: finalize(`save:${ability}`, [abilityPart(ability), proficiencyPart(proficiency)]),
    };
  });

  // Touche-à-tout : demi-maîtrise aux tests de caractéristique sans maîtrise.
  const checkFloor: ProficiencyLevel = hasFlag("jack-of-all-trades") ? "half" : "none";

  const skills = record(SKILLS, (skill) => {
    const ability = SKILL_ABILITIES[skill];
    const proficiency = bestProficiency(proficiencyOf(`skill:${skill}`), checkFloor);
    return {
      ability,
      proficiency,
      bonus: finalize(`skill:${skill}`, [abilityPart(ability), proficiencyPart(proficiency)]),
    };
  });

  const passivePerception = finalize("passive:perception", [
    { source: "base", value: 10 },
    { source: "skill:perception", value: skills.perception.bonus.total },
  ]);

  // ─── Étape 4 : défense et vitalité ─────────────────────────────────────────

  // Classe d'armure : l'armure portée, ou 10 + Dextérité, ou une formule
  // apportée par un effet (défense sans armure). La meilleure est retenue.
  const dex = abilities.dex.modifier;
  const acCandidates: Part[][] = [];
  if (armor?.data.kind === "armor") {
    const cap = armor.data.dexCap;
    acCandidates.push([
      { source: armor.id, value: armor.data.ac },
      { source: "ability:dex", value: cap === undefined ? dex : Math.min(dex, cap) },
    ]);
  } else {
    acCandidates.push([{ source: "base", value: 10 }, abilityPart("dex")]);
  }
  const acParts = [...bestBase("ac", acCandidates)];
  if (shield?.data.kind === "shield") acParts.push({ source: shield.id, value: shield.data.ac });
  const ac = finalize("ac", acParts);

  // Points de vie : ce qui a été gagné à chaque niveau, plus la Constitution.
  const hpMax = finalize("hp", [
    { source: "hit-dice", value: character.levels.reduce((sum, entry) => sum + entry.hp.value, 0) },
    { source: "ability:con", value: abilities.con.modifier * level },
  ]);

  const speed = finalize("speed", [...bestBase("speed", raceSpeed ? [[raceSpeed]] : [])]);

  // L'initiative est un test de Dextérité : Touche-à-tout s'y applique.
  const initiative = finalize("initiative", [abilityPart("dex"), proficiencyPart(checkFloor)]);

  // ─── Étape 5 : magie ───────────────────────────────────────────────────────

  // Niveau de lanceur. Avec une seule classe de lanceur, les demi-lanceurs et
  // tiers de lanceur arrondissent au supérieur (table de leur classe) ; en
  // multiclassage, à l'inférieur.
  const standardCasters = casters.filter((caster) => caster.progression !== "pact");
  const single = standardCasters.length === 1;
  const casterLevel = standardCasters.reduce((sum, caster) => {
    const divisor = caster.progression === "full" ? 1 : caster.progression === "half" ? 2 : 3;
    if (!single) return sum + Math.floor(caster.level / divisor);
    return sum + (caster.level < divisor ? 0 : Math.ceil(caster.level / divisor));
  }, 0);
  const slots: Record<number, number> = {};
  (SPELL_SLOTS[Math.min(casterLevel, 20) - 1] ?? []).forEach((count, index) => {
    slots[index + 1] = count;
  });

  // Magie de pacte : emplacements à part, selon le niveau dans la classe.
  const pactLevel = casters
    .filter((caster) => caster.progression === "pact")
    .reduce((sum, caster) => sum + caster.level, 0);
  const pactRow = PACT_SLOTS[Math.min(pactLevel, 20) - 1];

  const spellcasting: Dnd5eDerived["spellcasting"] = {
    casterLevel,
    slots,
    ...(pactRow ? { pact: { count: pactRow[0], slotLevel: pactRow[1] } } : {}),
    classes: casters.map(({ classId, ability }) => ({
      classId,
      ability,
      dc: finalize("spell-dc", [
        { source: "base", value: 8 },
        proficiencyPart("full"),
        abilityPart(ability),
      ]),
      attack: finalize("spell-attack", [proficiencyPart("full"), abilityPart(ability)]),
    })),
  };
  // Sans lanceur de sorts, ces cibles restent valides même si rien ne les lit.
  usedTargets.add("spell-dc").add("spell-attack");

  // ─── Étape 6 : attaques ────────────────────────────────────────────────────

  const attacks: Attack[] = [];
  for (const { instance, item } of weapons) {
    if (item.data.kind !== "weapon") continue;
    const weapon = item.data;
    // Force au corps à corps, Dextérité à distance ; une arme de finesse prend la meilleure.
    let ability: Ability = weapon.ranged ? "dex" : "str";
    if (weapon.properties.includes("finesse")) {
      ability = abilities.dex.modifier > abilities.str.modifier ? "dex" : "str";
    }
    const proficient =
      proficiencyOf(`weapon:${slugOf(item.id)}`) !== "none" ||
      proficiencyOf(`weapon:${weapon.category}`) !== "none";
    const magic: Part = { source: item.id, value: weapon.magicBonus };
    attacks.push({
      instanceId: instance.instanceId,
      itemId: item.id,
      name: item.name,
      ability,
      proficient,
      attack: finalize("attack", [
        abilityPart(ability),
        proficiencyPart(proficient ? "full" : "none"),
        magic,
      ]),
      ...(weapon.damage
        ? {
            damage: {
              dice: weapon.damage.dice,
              bonus: finalize("damage", [abilityPart(ability), magic]),
              type: weapon.damage.type,
            },
          }
        : {}),
      properties: weapon.properties,
    });
  }
  usedTargets.add("attack").add("damage");

  // ─── Étape 7 : ressources ──────────────────────────────────────────────────

  const resources = [...resourceEffects.values()].map((effect) => ({
    id: effect.id,
    ...(effect.name ? { name: effect.name } : {}),
    max: finalize(`resource:${effect.id}`, [
      { source: "base", value: evaluate(effect.max, `resource:${effect.id}`) ?? 0 },
    ]),
    recharge: effect.recharge,
    pool: effect.pool,
  }));

  // ─── Étape 8 : contrôles ───────────────────────────────────────────────────

  // Un bonus, une base ou une valeur forcée qui vise une cible jamais lue ne
  // fait rien : on le signale plutôt que de l'ignorer en silence.
  for (const target of [...bonuses.keys(), ...bases.keys(), ...overrides.keys()]) {
    if (!usedTargets.has(target)) {
      warnings.push({ code: "unknown-target", detail: target });
      usedTargets.add(target);
    }
  }

  /** Liste triée des maîtrises d'une famille : `weapon:simple` donne `simple`. */
  const proficiencyList = (prefix: string): string[] =>
    [...proficiencies.keys()]
      .filter((target) => target.startsWith(`${prefix}:`))
      .map(slugOf)
      .sort();

  // ─── Inventaire : poids porté ──────────────────────────────────────────────

  const inventory = computeInventoryWeight(character, (ref) => {
    const entry = homebrew.get(`${ref.id}@${ref.revision}`) ?? content.get(ref);
    return entry?.type === "item" ? entry : undefined;
  });

  return {
    level,
    inventory,
    classLevels: Object.fromEntries(
      [...classes].map(([classId, taken]) => [classId, taken.entries.length]),
    ),
    proficiencyBonus: prof,
    abilities,
    saves,
    skills,
    passivePerception,
    ac,
    hpMax,
    speed,
    initiative,
    hitDice,
    spellcasting,
    attacks,
    resources,
    proficiencies: {
      weapons: proficiencyList("weapon"),
      armor: proficiencyList("armor"),
      tools: proficiencyList("tool"),
    },
    grants,
    features,
    choices,
    pendingChoices,
    warnings,
  };
}

/**
 * Calcule le poids porté et le contenu de chaque contenant.
 *
 * Un objet rangé pèse dans son contenant, qui pèse à son tour dans le sien,
 * jusqu'au personnage. Le contenu d'un sac sans fond ne pèse rien ; un
 * contenant « externe » (monture, chariot) ne compte pas du tout dans la
 * charge du personnage. Un rangement circulaire, que les actions empêchent
 * mais que des données anciennes pourraient contenir, est coupé.
 */
function computeInventoryWeight(
  character: Dnd5eCharacter,
  findItem: (ref: Ref) => EntryOf<"item"> | undefined,
): InventoryWeight {
  const byId = new Map(character.inventory.map((instance) => [instance.instanceId, instance]));
  const children = new Map<string, ItemInstance[]>();
  for (const instance of character.inventory) {
    // Un objet rangé dans un contenant disparu revient au personnage.
    const parent =
      instance.containerId && byId.has(instance.containerId) ? instance.containerId : "";
    children.set(parent, [...(children.get(parent) ?? []), instance]);
  }

  const containers: InventoryWeight["containers"] = {};

  /** Poids d'un exemplaire, contenu compris s'il compte. */
  const weightOf = (instance: ItemInstance, visiting: Set<string>): number => {
    if (visiting.has(instance.instanceId)) return 0;
    visiting.add(instance.instanceId);
    const data = findItem(instance.ref)?.data;
    const own = (data?.weight ?? 0) * instance.quantity;
    const container = data?.container;
    if (!container) return own;
    const contents = (children.get(instance.instanceId) ?? []).reduce(
      (sum, child) => sum + weightOf(child, visiting),
      0,
    );
    containers[instance.instanceId] = {
      contents: round(contents),
      ...(container.capacity !== undefined ? { capacity: container.capacity } : {}),
    };
    return own + (container.weightlessContents ? 0 : contents);
  };

  const carried = (children.get("") ?? []).reduce((sum, instance) => {
    const weight = weightOf(instance, new Set());
    const external = findItem(instance.ref)?.data.container?.external ?? false;
    return external ? sum : sum + weight;
  }, 0);

  return { carried: round(carried), containers };
}

/** Arrondit au centième, pour éviter les poids comme 6.000000000001. */
function round(value: number): number {
  return Math.round(value * 100) / 100;
}
