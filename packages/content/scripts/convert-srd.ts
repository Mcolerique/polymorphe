/**
 * Convertit les données de 5e-database (dans `.cache/`) vers le format de
 * contenu de Polymorphe, et écrit le résultat dans `data/dnd5e-srd/`.
 *
 * - Les noms et descriptions sont repris en anglais et, quand la source en a
 *   une, en traduction française.
 * - Les maîtrises, bonus de caractéristique, langues et choix sont convertis
 *   en effets. Les autres effets mécaniques viennent de `srd-effects.ts`.
 * - Chaque entrée produite est validée par le schéma du système : une erreur
 *   arrête la conversion.
 *
 * Usage : pnpm --filter @polymorphe/content srd:convert  (après srd:fetch)
 */
/* eslint-disable @typescript-eslint/no-explicit-any --
   Les fichiers sources sont du JSON externe non typé. Leur forme est contrôlée
   en sortie, par la validation de chaque entrée convertie. */
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import type { z } from "zod";
import type { LocalizedText } from "@polymorphe/core";
import {
  ABILITIES,
  type Ability,
  choiceSchema,
  contentEntrySchema,
  featureSchema,
  type Dnd5eContentInput,
} from "@polymorphe/dnd5e";
import { SRD_EFFECTS } from "./srd-effects.ts";

type Raw = Record<string, any>;
type FeatureInput = z.input<typeof featureSchema>;
type ChoiceInput = z.input<typeof choiceSchema>;

const CACHE = new URL("../.cache/5e-database/", import.meta.url);
const OUTPUT = new URL("../data/dnd5e-srd/", import.meta.url);

/** Toutes les entrées du SRD portent la révision 1. */
const REVISION = 1;

// ─── Lecture des sources ─────────────────────────────────────────────────────

/** Lit un fichier source en anglais. */
function english(file: string): Raw[] {
  return JSON.parse(readFileSync(new URL(`en/${file}.json`, CACHE), "utf8"));
}

/** Lit la traduction française d'un fichier, rangée par identifiant. Vide si elle n'existe pas. */
function french(file: string): Map<string, Raw> {
  try {
    const entries: Raw[] = JSON.parse(readFileSync(new URL(`fr-FR/${file}.json`, CACHE), "utf8"));
    return new Map(entries.map((entry) => [entry.index, entry]));
  } catch {
    return new Map();
  }
}

/** Assemble un texte localisé. Le français n'est gardé que s'il existe et diffère de l'anglais. */
function text(en: string, fr?: string): LocalizedText {
  return fr && fr !== en ? { en, fr } : { en };
}

/** Réunit des paragraphes en un seul texte. */
function paragraphs(value: unknown): string | undefined {
  if (typeof value === "string") return value || undefined;
  if (Array.isArray(value) && value.length > 0) return value.join("\n\n");
  return undefined;
}

/** Noms français que la traduction source a laissés en anglais. */
const FRENCH_NAME_FIXES: Record<string, string> = { Fighter: "Guerrier" };

/** Nom localisé d'une entrée source. */
function nameOf(entry: Raw, translated?: Raw): LocalizedText {
  return text(entry.name, FRENCH_NAME_FIXES[entry.name] ?? translated?.name);
}

/** Texte localisé d'un champ de description, s'il est renseigné. */
function describe(entry: Raw, translated?: Raw, field = "desc"): LocalizedText | undefined {
  const en = paragraphs(entry[field]);
  return en ? text(en, paragraphs(translated?.[field])) : undefined;
}

/** Retire les champs `undefined`, pour ne pas alourdir les fichiers produits. */
function compact<T extends Record<string, unknown>>(value: T): T {
  return Object.fromEntries(Object.entries(value).filter(([, v]) => v !== undefined)) as T;
}

/** Identifiant source en minuscules avec tirets : `Very Rare` donne `very-rare`. */
function kebab(value: string): string {
  return value.toLowerCase().replaceAll(/[^a-z0-9]+/g, "-");
}

// ─── Maîtrises ───────────────────────────────────────────────────────────────

/** Cibles de maîtrise de notre format pour chaque maîtrise de la source. */
const proficiencyTargets = new Map<string, string[]>();
for (const proficiency of english("Proficiencies")) {
  const reference: string = proficiency.reference.index;
  let targets: string[];
  switch (proficiency.type) {
    case "Skills":
      targets = [`skill:${reference}`];
      break;
    case "Saving Throws":
      targets = [`save:${reference}`];
      break;
    case "Weapons":
      // Les catégories perdent leur suffixe : `simple-weapons` devient `weapon:simple`.
      targets = [`weapon:${reference.replace(/-weapons$/, "")}`];
      break;
    case "Armor":
      if (reference === "armor") targets = ["armor:light", "armor:medium", "armor:heavy"];
      else targets = [`armor:${reference.replace(/-armor$/, "")}`];
      break;
    default:
      // Outils d'artisan, instruments, jeux, véhicules.
      targets = [`tool:${reference}`];
  }
  proficiencyTargets.set(proficiency.index, targets);
}

/** Effets de maîtrise pour une liste de maîtrises de la source. */
function proficiencyEffects(references: Raw[]): FeatureInput["effects"] {
  const targets = new Set(references.flatMap((ref) => proficiencyTargets.get(ref.index) ?? []));
  return [...targets].map((target) => ({ type: "proficiency" as const, target }));
}

/** Aplatit les options d'un choix de la source, y compris les choix imbriqués. */
function flattenOptions(optionSet: Raw | undefined): Raw[] {
  const options: Raw[] = optionSet?.from?.options ?? [];
  return options.flatMap((option) =>
    option.option_type === "choice" ? flattenOptions(option.choice) : [option],
  );
}

/** Convertit un choix de maîtrises : chaque réponse accorde la maîtrise choisie. */
function proficiencyChoice(
  optionSet: Raw,
  id: string,
  level: "full" | "expertise" = "full",
): ChoiceInput {
  const options = flattenOptions(optionSet).flatMap(
    (option) => proficiencyTargets.get(option.item?.index) ?? [],
  );
  return {
    id,
    count: optionSet.choose,
    options: [...new Set(options)],
    effects: [{ type: "proficiency", target: "$choice", level }],
  };
}

/** Convertit un choix de langues. Sans liste d'options, la saisie est libre. */
function languageChoice(optionSet: Raw, id: string): ChoiceInput {
  const options = flattenOptions(optionSet).map((option) => option.item?.index);
  return compact({
    id,
    count: optionSet.choose,
    options: options.length > 0 ? options : undefined,
    effects: [{ type: "grant" as const, kind: "language", value: "$choice" }],
  });
}

/** Convertit un choix qui ne fait qu'enregistrer la réponse (style de combat, terrain…). */
function plainChoice(optionSet: Raw, id: string): ChoiceInput {
  const options = flattenOptions(optionSet).map(
    (option) => option.item?.index ?? option.string ?? option.name,
  );
  return compact({
    id,
    count: optionSet.choose,
    options: options.every((option) => typeof option === "string") ? options : undefined,
  });
}

// ─── Options qui apportent leur propre capacité ──────────────────────────────

// Certaines options de choix sont des aptitudes ou des traits à part entière
// dans la source (styles de combat, ascendance draconique). On les retrouve
// par leur identifiant pour en faire des options à effets.
const allFeatures = new Map(english("Features").map((feature) => [feature.index, feature]));
const allTraits = new Map(english("Traits").map((trait) => [trait.index, trait]));
const allFeaturesFr = french("Features");
const allTraitsFr = french("Traits");

/** Type d'une option à effets, tel que le schéma l'attend. */
type OptionFeatureInput = NonNullable<ChoiceInput["features"]>[number];

/**
 * Convertit un choix dont chaque option est une aptitude ou un trait de la
 * source : choisir l'option active ses effets.
 */
function featureOptionChoice(
  optionSet: Raw,
  id: string,
  source: Map<string, Raw>,
  translations: Map<string, Raw>,
  extraEffects: (option: Raw) => OptionFeatureInput["effects"] = () => [],
): ChoiceInput {
  const options: OptionFeatureInput[] = flattenOptions(optionSet).flatMap((option) => {
    const index: string | undefined = option.item?.index;
    const found = index ? source.get(index) : undefined;
    if (!index || !found) return [];
    const translated = translations.get(index);
    const effects = [...(extraEffects(found) ?? []), ...(SRD_EFFECTS[index] ?? [])];
    return [
      compact({
        id: index,
        name: nameOf(found, translated),
        description: describe(found, translated),
        effects: effects.length > 0 ? effects : undefined,
      }),
    ];
  });
  return {
    id,
    count: optionSet.choose,
    options: options.map((option) => option.id),
    features: options,
  };
}

/** Prérequis de caractéristiques de la source, au format du schéma. */
function prerequisites(
  all: Raw[] | undefined,
  anyOf?: Raw,
): { ability: Ability; minimum: number }[][] {
  const toMinimum = (raw: Raw) => ({
    ability: raw.ability_score.index as Ability,
    minimum: raw.minimum_score as number,
  });
  const result = (all ?? []).map((raw) => [toMinimum(raw)]);
  if (anyOf) result.push(flattenOptions(anyOf).map(toMinimum));
  return result;
}

// ─── Capacités ───────────────────────────────────────────────────────────────

/** Effets de bonus de caractéristique : `[{ ability_score, bonus }]`. */
function abilityBonusEffects(bonuses: Raw[]): FeatureInput["effects"] {
  return bonuses.map((bonus) => ({
    type: "bonus" as const,
    target: `ability:${bonus.ability_score.index}`,
    value: String(bonus.bonus),
  }));
}

/** Capacité « bonus de caractéristique » d'une race ou d'une sous-race. */
function abilityScoreFeature(entry: Raw): FeatureInput | undefined {
  const effects = abilityBonusEffects(entry.ability_bonuses ?? []);
  const choices: ChoiceInput[] = [];
  const options = entry.ability_bonus_options;
  if (options) {
    choices.push({
      id: "abilities",
      count: options.choose,
      options: flattenOptions(options).map((option) => option.ability_score.index),
      effects: [{ type: "bonus", target: "ability:$choice", value: "1" }],
    });
  }
  if (effects?.length === 0 && choices.length === 0) return undefined;
  return {
    id: "ability-scores",
    name: text("Ability Score Increase", "Augmentation de caractéristiques"),
    effects,
    choices,
  };
}

/** Convertit une aptitude de classe ou de sous-classe. */
function classFeature(feature: Raw, translated?: Raw): FeatureInput {
  const choices: ChoiceInput[] = [];
  const specific: Raw = feature.feature_specific ?? {};
  if (specific.expertise_options) {
    choices.push(proficiencyChoice(specific.expertise_options, "expertise", "expertise"));
  }
  if (specific.subfeature_options) {
    choices.push(
      featureOptionChoice(specific.subfeature_options, "option", allFeatures, allFeaturesFr),
    );
  }
  for (const key of ["enemy_type_options", "terrain_type_options"]) {
    if (specific[key]) choices.push(plainChoice(specific[key], "option"));
  }
  // Amélioration de caractéristiques : deux points à répartir, ou un don à la
  // place (règle optionnelle des dons). Les deux choix sont des alternatives.
  if (feature.name === "Ability Score Improvement") {
    choices.push(
      {
        id: "abilities",
        count: 2,
        options: [...ABILITIES],
        repeatable: true,
        group: "improvement",
        effects: [{ type: "bonus", target: "ability:$choice", value: "1" }],
      },
      { id: "feat", count: 1, entryType: "feat", group: "improvement" },
    );
  }
  return compact({
    id: feature.index,
    name: nameOf(feature, translated),
    description: describe(feature, translated),
    level: feature.level,
    effects: SRD_EFFECTS[feature.index],
    choices: choices.length > 0 ? choices : undefined,
  });
}

/** Convertit un trait racial. */
function raceTrait(trait: Raw, translated?: Raw): FeatureInput {
  const choices: ChoiceInput[] = [];
  if (trait.proficiency_choices) {
    choices.push(proficiencyChoice(trait.proficiency_choices, "proficiencies"));
  }
  if (trait.language_options) choices.push(languageChoice(trait.language_options, "languages"));
  const specific: Raw = trait.trait_specific ?? {};
  if (specific.subtrait_options) {
    // Ascendance draconique : chaque couleur donne la résistance au type de
    // dégâts correspondant.
    choices.push(
      featureOptionChoice(specific.subtrait_options, "option", allTraits, allTraitsFr, (option) => {
        const damage: string | undefined = option.trait_specific?.damage_type?.index;
        return damage ? [{ type: "grant" as const, kind: "resistance", value: damage }] : [];
      }),
    );
  }
  if (specific.spell_options) {
    const spells = plainChoice(specific.spell_options, "spell");
    choices.push({ ...spells, options: spells.options?.map((spell) => `spell:${spell}`) });
  }
  const effects = [
    ...(proficiencyEffects(trait.proficiencies ?? []) ?? []),
    ...(SRD_EFFECTS[trait.index] ?? []),
  ];
  return compact({
    id: trait.index,
    name: nameOf(trait, translated),
    description: describe(trait, translated),
    effects: effects.length > 0 ? effects : undefined,
    choices: choices.length > 0 ? choices : undefined,
  });
}

// ─── Conversion par type ─────────────────────────────────────────────────────

const entries: Dnd5eContentInput[] = [];

// Les traits et aptitudes « enfants » sont les options d'un choix de leur
// parent (ascendance draconique, styles de combat) : ils ne sont pas repris
// comme capacités à part entière.
const traits = new Map(
  english("Traits")
    .filter((trait) => !trait.parent)
    .map((trait) => [trait.index, trait]),
);
const traitsFr = french("Traits");
const traitFeatures = (references: Raw[]): FeatureInput[] =>
  references.flatMap((ref) => {
    const trait = traits.get(ref.index);
    return trait ? [raceTrait(trait, traitsFr.get(ref.index))] : [];
  });

// Races
const racesFr = french("Races");
for (const race of english("Races")) {
  const translated = racesFr.get(race.index);
  const languages: FeatureInput = {
    id: "languages",
    name: text("Languages", "Langues"),
    description: describe(race, translated, "language_desc"),
    effects: (race.languages ?? []).map((language: Raw) => ({
      type: "grant" as const,
      kind: "language",
      value: language.index,
    })),
    choices: race.language_options ? [languageChoice(race.language_options, "languages")] : [],
  };
  const abilityScores = abilityScoreFeature(race);
  entries.push({
    type: "race",
    id: `race:${race.index}`,
    revision: REVISION,
    name: nameOf(race, translated),
    data: {
      speed: race.speed,
      size: kebab(race.size),
      features: [
        ...(abilityScores ? [abilityScores] : []),
        compact(languages),
        ...traitFeatures(race.traits ?? []),
      ],
    },
  });
}

// Sous-races
const subracesFr = french("Subraces");
for (const subrace of english("Subraces")) {
  const translated = subracesFr.get(subrace.index);
  const abilityScores = abilityScoreFeature(subrace);
  entries.push({
    type: "subrace",
    id: `subrace:${subrace.index}`,
    revision: REVISION,
    name: nameOf(subrace, translated),
    data: compact({
      raceId: `race:${subrace.race.index}`,
      description: describe(subrace, translated),
      features: [
        ...(abilityScores ? [abilityScores] : []),
        ...traitFeatures(subrace.racial_traits ?? []),
      ],
    }),
  });
}

// Historiques
const backgroundsFr = french("Backgrounds");
for (const background of english("Backgrounds")) {
  const translated = backgroundsFr.get(background.index);
  const features: FeatureInput[] = [
    {
      id: "proficiencies",
      name: text("Proficiencies", "Maîtrises"),
      effects: proficiencyEffects(background.starting_proficiencies ?? []),
      choices: background.language_options
        ? [languageChoice(background.language_options, "languages")]
        : [],
    },
  ];
  if (background.feature) {
    features.push(
      compact({
        id: "feature",
        name: text(background.feature.name, translated?.feature?.name),
        description: describe(background.feature, translated?.feature),
      }),
    );
  }
  entries.push({
    type: "background",
    id: `background:${background.index}`,
    revision: REVISION,
    name: nameOf(background, translated),
    data: { features },
  });
}

// Classes et sous-classes
const features = english("Features").filter((feature) => !feature.parent);
const featuresFr = french("Features");
const byLevel = (a: Raw, b: Raw): number => a.level - b.level;

/** Progression de lanceur de sorts de chaque classe du SRD. */
const PROGRESSIONS: Record<string, "full" | "half" | "pact"> = {
  bard: "full",
  cleric: "full",
  druid: "full",
  sorcerer: "full",
  wizard: "full",
  paladin: "half",
  ranger: "half",
  warlock: "pact",
};

const classesFr = french("Classes");
for (const cls of english("Classes")) {
  const translated = classesFr.get(cls.index);
  const multiclass: Raw = cls.multi_classing ?? {};
  const progression = PROGRESSIONS[cls.index];

  // Maîtrises de départ : accordées seulement si c'est la première classe.
  const starting: FeatureInput = {
    id: "starting-proficiencies",
    name: text("Proficiencies", "Maîtrises"),
    only: "starting",
    effects: proficiencyEffects([...(cls.proficiencies ?? []), ...(cls.saving_throws ?? [])]),
    choices: (cls.proficiency_choices ?? []).map((choice: Raw, index: number) =>
      proficiencyChoice(choice, `proficiencies-${index + 1}`),
    ),
  };
  // Maîtrises réduites quand la classe est prise en multiclassage.
  const multiclassing: FeatureInput = {
    id: "multiclass-proficiencies",
    name: text("Multiclass Proficiencies", "Maîtrises de multiclassage"),
    only: "multiclass",
    effects: proficiencyEffects(multiclass.proficiencies ?? []),
    choices: (multiclass.proficiency_choices ?? []).map((choice: Raw, index: number) =>
      proficiencyChoice(choice, `proficiencies-${index + 1}`),
    ),
  };
  const hasMulticlassing =
    (multiclassing.effects?.length ?? 0) > 0 || (multiclassing.choices?.length ?? 0) > 0;

  entries.push({
    type: "class",
    id: `class:${cls.index}`,
    revision: REVISION,
    name: nameOf(cls, translated),
    data: compact({
      hitDie: cls.hit_die,
      // La sous-classe se choisit au niveau de sa première aptitude.
      subclassLevel:
        Math.min(
          ...features
            .filter((feature) => feature.class.index === cls.index && feature.subclass)
            .map((feature) => feature.level),
        ) || undefined,
      multiclassPrerequisites: prerequisites(
        multiclass.prerequisites,
        multiclass.prerequisite_options,
      ),
      spellcasting:
        progression && cls.spellcasting
          ? { ability: cls.spellcasting.spellcasting_ability.index, progression }
          : undefined,
      features: [
        starting,
        ...(hasMulticlassing ? [multiclassing] : []),
        ...features
          .filter((feature) => feature.class.index === cls.index && !feature.subclass)
          .sort(byLevel)
          .map((feature) => classFeature(feature, featuresFr.get(feature.index))),
      ],
    }),
  });
}

const subclassesFr = french("Subclasses");
for (const subclass of english("Subclasses")) {
  const translated = subclassesFr.get(subclass.index);
  entries.push({
    type: "subclass",
    id: `subclass:${subclass.index}`,
    revision: REVISION,
    name: nameOf(subclass, translated),
    data: compact({
      classId: `class:${subclass.class.index}`,
      description: describe(subclass, translated),
      features: features
        .filter((feature) => feature.subclass?.index === subclass.index)
        .sort(byLevel)
        .map((feature) => classFeature(feature, featuresFr.get(feature.index))),
    }),
  });
}

// Dons
const featsFr = french("Feats");
for (const feat of english("Feats")) {
  const translated = featsFr.get(feat.index);
  entries.push({
    type: "feat",
    id: `feat:${feat.index}`,
    revision: REVISION,
    name: nameOf(feat, translated),
    data: compact({
      description: describe(feat, translated),
      prerequisites: prerequisites(feat.prerequisites),
    }),
  });
}

// Sorts
const spellsFr = french("Spells");
for (const spell of english("Spells")) {
  const translated = spellsFr.get(spell.index);
  entries.push({
    type: "spell",
    id: `spell:${spell.index}`,
    revision: REVISION,
    name: nameOf(spell, translated),
    data: compact({
      level: spell.level,
      school: spell.school.index,
      castingTime: text(spell.casting_time, translated?.casting_time),
      range: text(spell.range, translated?.range),
      duration: text(spell.duration, translated?.duration),
      components: spell.components,
      material: describe(spell, translated, "material"),
      concentration: spell.concentration || undefined,
      ritual: spell.ritual || undefined,
      description: describe(spell, translated) ?? text(""),
      higherLevels: describe(spell, translated, "higher_level"),
      classes: (spell.classes ?? []).map((cls: Raw) => `class:${cls.index}`),
    }),
  });
}

/**
 * Contenants du SRD. La source ne les décrit pas : capacités reprises de la
 * table des contenants des règles (en livres). Les poids donnés ici complètent
 * ceux que la source n'indique pas pour les objets magiques.
 */
const CONTAINERS: Record<
  string,
  { capacity?: number; weightlessContents?: boolean; external?: boolean; weight?: number }
> = {
  backpack: { capacity: 30 },
  basket: { capacity: 40 },
  chest: { capacity: 300 },
  pouch: { capacity: 6 },
  "component-pouch": {},
  sack: { capacity: 30 },
  saddlebags: { capacity: 30 },
  quiver: {},
  "case-crossbow-bolt": {},
  "case-map-or-scroll": {},
  "bag-of-holding": { capacity: 500, weightlessContents: true, weight: 15 },
  "handy-haversack": { capacity: 120, weightlessContents: true, weight: 5 },
  "portable-hole": { weightlessContents: true },
  // Véhicules : ce qu'on y charge ne pèse pas sur le personnage.
  cart: { external: true },
  wagon: { external: true },
  carriage: { external: true },
  chariot: { external: true },
  sled: { external: true },
};

/** Capacité de charge d'une monture : `"1,320 lb."` donne 1320. */
function parsePounds(text: unknown): number | undefined {
  if (typeof text !== "string") return undefined;
  const value = Number(text.replaceAll(/[^0-9.]/g, ""));
  return Number.isFinite(value) && value > 0 ? value : undefined;
}

/** Données de contenant d'un objet de la source, s'il en est un. */
function containerOf(item: Raw) {
  const known = CONTAINERS[item.index];
  if (known) {
    // Le poids éventuel sert à l'objet, pas à son rôle de contenant.
    return compact({
      capacity: known.capacity,
      weightlessContents: known.weightlessContents,
      external: known.external,
    });
  }
  // Montures et bateaux : ils portent leur charge, pas le personnage.
  if (
    item.vehicle_category === "Mounts and Other Animals" ||
    item.vehicle_category === "Waterborne Vehicles"
  ) {
    return compact({ capacity: parsePounds(item.capacity), external: true });
  }
  return undefined;
}

// Équipement
const equipmentFr = french("Equipment");
for (const item of english("Equipment")) {
  const translated = equipmentFr.get(item.index);
  const common = {
    description: describe(item, translated),
    weight: item.weight,
    cost: item.cost ? { quantity: item.cost.quantity, unit: item.cost.unit } : undefined,
  };
  let data: Extract<Dnd5eContentInput, { type: "item" }>["data"];
  if (item.equipment_category.index === "weapon") {
    data = {
      kind: "weapon",
      category: item.weapon_category.toLowerCase(),
      ranged: item.weapon_range === "Ranged" || undefined,
      damage: item.damage
        ? { dice: item.damage.damage_dice, type: item.damage.damage_type.index }
        : undefined,
      versatileDice: item.two_handed_damage?.damage_dice,
      range: item.range ? compact({ normal: item.range.normal, long: item.range.long }) : undefined,
      properties: (item.properties ?? []).map((property: Raw) => property.index),
      ...common,
    };
  } else if (item.armor_category === "Shield") {
    data = { kind: "shield", ac: item.armor_class.base, ...common };
  } else if (item.equipment_category.index === "armor") {
    const armorClass: Raw = item.armor_class;
    data = {
      kind: "armor",
      category: item.armor_category.toLowerCase(),
      ac: armorClass.base,
      // Pas de Dextérité : plafond à 0. Sinon le plafond de la source, s'il existe.
      dexCap: armorClass.dex_bonus ? armorClass.max_bonus : 0,
      strMinimum: item.str_minimum || undefined,
      stealthDisadvantage: item.stealth_disadvantage || undefined,
      ...common,
    };
  } else {
    // Matériel, outils, montures : la sous-famille précise la famille quand elle existe.
    const family: string =
      item.gear_category?.index ??
      (item.tool_category ? kebab(item.tool_category) : undefined) ??
      (item.vehicle_category ? kebab(item.vehicle_category) : undefined) ??
      item.equipment_category.index;
    data = compact({
      kind: "gear" as const,
      category: family,
      ...common,
      container: containerOf(item),
    });
  }
  entries.push({
    type: "item",
    id: `item:${item.index}`,
    revision: REVISION,
    name: nameOf(item, translated),
    data: compact(data),
  });
}

// Objets magiques : texte seul, sans effets calculés pour l'instant.
for (const item of english("Magic-Items")) {
  // La première ligne résume le type, la rareté et l'harmonisation.
  const summary: string = item.desc?.[0] ?? "";
  entries.push({
    type: "item",
    id: `item:${item.index}`,
    revision: REVISION,
    name: nameOf(item),
    data: compact({
      kind: "gear" as const,
      category: `magic-${item.equipment_category.index}`,
      description: describe(item),
      rarity: kebab(item.rarity.name),
      requiresAttunement: /requires attunement/i.test(summary) || undefined,
      weight: CONTAINERS[item.index]?.weight,
      container: containerOf(item),
    }),
  });
}

// Monstres : le bloc de statistiques, textes en anglais (pas de traduction source).

/** Distance de la source (`"60 ft."`) en pieds, ou `undefined`. */
function feet(text: unknown): number | undefined {
  if (typeof text !== "string") return undefined;
  const value = Number.parseInt(text, 10);
  return Number.isFinite(value) ? value : undefined;
}

/** Facteur de puissance de la source (`0.25`) au format du schéma (`1/4`). */
function challengeOf(value: number): string {
  if (value === 0.125) return "1/8";
  if (value === 0.25) return "1/4";
  if (value === 0.5) return "1/2";
  return String(value);
}

/** Action ou capacité de monstre : texte, et attaque si la source en décrit une. */
function monsterAction(action: Raw) {
  const damage = (action.damage ?? []).flatMap((part: Raw) =>
    part.damage_dice && part.damage_type
      ? [{ dice: part.damage_dice, type: part.damage_type.index }]
      : [],
  );
  return compact({
    name: text(action.name),
    description: text(paragraphs(action.desc) ?? ""),
    attack:
      typeof action.attack_bonus === "number" ? { bonus: action.attack_bonus, damage } : undefined,
  });
}

for (const monster of english("Monsters")) {
  const proficiencies: Raw[] = monster.proficiencies ?? [];
  // CA : la première valeur de la source, et ce qui la donne.
  const armorClass: Raw = monster.armor_class?.[0] ?? { value: 10 };
  const armorNote = [
    armorClass.type === "natural" ? "natural armor" : undefined,
    ...(armorClass.armor ?? []).map((armor: Raw) => armor.name.toLowerCase()),
    armorClass.spell?.name ? `with ${armorClass.spell.name}` : undefined,
  ]
    .filter(Boolean)
    .join(", ");
  const speed: Raw = monster.speed ?? {};
  const senses: Raw = monster.senses ?? {};
  const listOf = (value: unknown): string[] =>
    (Array.isArray(value) ? value : []).map((item: Raw) =>
      typeof item === "string" ? item : item.index,
    );

  entries.push({
    type: "monster",
    id: `monster:${monster.index}`,
    revision: REVISION,
    name: nameOf(monster),
    data: compact({
      size: monster.size.toLowerCase(),
      creatureType: monster.type,
      subtype: monster.subtype || undefined,
      alignment: monster.alignment ?? "",
      armorClass: compact({ value: armorClass.value, note: armorNote || undefined }),
      hitPoints: compact({
        average: monster.hit_points,
        dice: monster.hit_points_roll || monster.hit_dice,
      }),
      speed: compact({
        walk: feet(speed.walk) ?? 0,
        fly: feet(speed.fly),
        swim: feet(speed.swim),
        climb: feet(speed.climb),
        burrow: feet(speed.burrow),
        hover: speed.hover === true || undefined,
      }),
      abilities: {
        str: monster.strength,
        dex: monster.dexterity,
        con: monster.constitution,
        int: monster.intelligence,
        wis: monster.wisdom,
        cha: monster.charisma,
      },
      // Les maîtrises de la source donnent directement les bonus.
      saves: Object.fromEntries(
        proficiencies
          .filter((item) => item.proficiency.index.startsWith("saving-throw-"))
          .map((item) => [item.proficiency.index.replace("saving-throw-", ""), item.value]),
      ),
      skills: Object.fromEntries(
        proficiencies
          .filter((item) => item.proficiency.index.startsWith("skill-"))
          .map((item) => [item.proficiency.index.replace("skill-", ""), item.value]),
      ),
      damageVulnerabilities: listOf(monster.damage_vulnerabilities),
      damageResistances: listOf(monster.damage_resistances),
      damageImmunities: listOf(monster.damage_immunities),
      conditionImmunities: listOf(monster.condition_immunities),
      senses: compact({
        darkvision: feet(senses.darkvision),
        blindsight: feet(senses.blindsight),
        tremorsense: feet(senses.tremorsense),
        truesight: feet(senses.truesight),
        passivePerception: senses.passive_perception ?? 10,
      }),
      languages: monster.languages ?? "",
      challenge: challengeOf(monster.challenge_rating),
      xp: monster.xp ?? 0,
      description: describe(monster),
      traits: (monster.special_abilities ?? []).map(monsterAction),
      actions: (monster.actions ?? []).map(monsterAction),
      reactions: (monster.reactions ?? []).map(monsterAction),
      legendaryActions: (monster.legendary_actions ?? []).map(monsterAction),
    }),
  });
}

// ─── Validation et écriture ──────────────────────────────────────────────────

const seen = new Set<string>();
const byType = new Map<string, Dnd5eContentInput[]>();
for (const entry of entries) {
  if (seen.has(entry.id)) throw new Error(`Identifiant en double : ${entry.id}`);
  seen.add(entry.id);
  const result = contentEntrySchema.safeParse(entry);
  if (!result.success) {
    throw new Error(`Entrée invalide ${entry.id} : ${result.error.message}`);
  }
  byType.set(entry.type, [...(byType.get(entry.type) ?? []), entry]);
}

mkdirSync(OUTPUT, { recursive: true });
for (const [type, list] of byType) {
  // Une entrée par ligne : fichiers compacts, et différences lisibles dans Git.
  const lines = list.map((entry) => JSON.stringify(entry)).join(",\n");
  writeFileSync(new URL(`${type}.json`, OUTPUT), `[\n${lines}\n]\n`);
  console.log(`${type}.json : ${list.length} entrées`);
}
