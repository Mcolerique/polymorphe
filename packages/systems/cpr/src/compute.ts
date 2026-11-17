/**
 * Calcul de la fiche Cyberpunk RED.
 *
 * `compute` est une fonction pure : à partir du personnage stocké et du
 * contenu, elle recalcule toute la fiche. Un contenu manquant ou mal écrit ne
 * l'interrompt jamais : il est signalé dans `warnings`.
 *
 * Ordre du calcul :
 *   1. effets actifs (implants posés, effets ajoutés à la main) ;
 *   2. armures portées : PA et malus ;
 *   3. CARAC hors EMP (bonus, malus d'armure sur RÉF, DEX et MOUV) ;
 *   4. Humanité, puis EMP effective (la dizaine de l'Humanité) ;
 *   5. PS, Chance, initiative ;
 *   6. compétences, puis armes ;
 *   7. contrôles : implants, création, PAM.
 */
import {
  evaluateFormula,
  FormulaError,
  sumParts,
  type Computed,
  type ContentPack,
  type LocalizedText,
  type Part,
  type Ref,
} from "@polymorphe/core";
import type { CprCharacter, Specialty } from "./character.ts";
import type { CprContentEntry, EntryOf } from "./content.ts";
import type { Effect } from "./effects.ts";
import {
  CREATION,
  CYBERWARE_CATEGORY_LIMIT,
  hitPoints,
  humanityMaxPenalty,
  LIMITED_CATEGORIES,
  ROLES,
  SIMPLE_SKILLS,
  skillPointCost,
  skillRule,
  SKILLS,
  STATS,
  type CyberwareCategory,
  type Role,
  type Skill,
  type Stat,
} from "./rules.ts";

/** Problème rencontré pendant le calcul, sans l'interrompre. */
export type Warning = {
  code:
    | "missing-content" // une référence ne correspond à aucune entrée
    | "bad-formula" // une formule n'a pas pu être évaluée
    | "unknown-target" // un effet ou une valeur forcée vise une cible inconnue
    | "cyberware-parent" // option sans implant de base valable
    | "cyberware-slots" // implant de base trop chargé
    | "cyberware-limit"; // trop d'implants dans une catégorie limitée
  detail: string;
};

/** Écart aux règles de création « Formule complète ». Signalé, jamais bloquant. */
export type CreationProblem =
  | { code: "stat-range"; stat: Stat; value: number }
  | { code: "skill-max"; skill: Skill; specialty?: string; level: number }
  | { code: "basic-skill-min"; skill: Skill; level: number }
  | { code: "no-role" };

/** Une ligne de compétence : une compétence simple, ou une précision. */
export type SkillLine = {
  skill: Skill;
  /** Précision, pour une compétence comme Langue ou Guide local. */
  specialty?: { id: string; name: string };
  stat: Stat;
  /** Niveau, puces de compétence comprises. */
  level: Computed;
  /** Score du jet : CARAC + niveau + bonus. */
  total: Computed;
};

/** Une arme de l'inventaire et son jet d'attaque. */
export type WeaponLine = {
  instanceId: string;
  itemId: string;
  name: LocalizedText;
  equipped: boolean;
  skill: Skill;
  attack: Computed;
  damage: string;
  rof: number;
  magazine?: number;
  autofire?: number;
};

/** Protection d'un emplacement : l'armure la plus forte, sans cumul. */
export type ArmorSlot = {
  sp: Computed;
  /** Exemplaire qui donne ce PA, pour lui retirer des points en cas d'ablation. */
  instanceId?: string;
};

/** Un implant posé, tel que la fiche l'affiche. */
export type CyberwareLine = {
  instanceId: string;
  itemId: string;
  name: LocalizedText;
  category: CyberwareCategory | "unknown";
  humanityLoss: number;
  parentId?: string;
  /** Emplacements d'un implant de base. */
  slots?: { used: number; max: number };
};

/** La fiche calculée. Jamais stockée. */
export type CprDerived = {
  stats: Record<Stat, Computed>;
  hp: { max: Computed; current: number; seriouslyWounded: number };
  /** Sauvegarde contre la mort : COR, à faire sous le score, malus déduit. */
  deathSave: Computed;
  humanity: { max: Computed; current: Computed };
  luck: { max: number; current: number };
  initiative: Computed;
  skills: SkillLine[];
  armor: { head: ArmorSlot; body: ArmorSlot; penalty: number };
  weapons: WeaponLine[];
  cyberware: CyberwareLine[];
  roles: { role: Role; ability: string; rank: number }[];
  ip: { earned: number; spent: number; available: number };
  creation: {
    statPoints: number;
    skillPoints: number;
    problems: CreationProblem[];
  };
  warnings: Warning[];
};

/** Un effet et la source qui l'apporte. */
type Sourced = { source: string; effect: Effect };

/** Cherche une entrée d'un type donné, en signalant celle qui manque. */
function lookup<Type extends CprContentEntry["type"]>(
  content: ContentPack<CprContentEntry>,
  ref: Ref,
  types: readonly Type[],
  warnings: Warning[],
): EntryOf<Type> | undefined {
  const entry = content.get(ref);
  if (!entry || !(types as readonly string[]).includes(entry.type)) {
    warnings.push({ code: "missing-content", detail: `${ref.id}@${ref.revision}` });
    return undefined;
  }
  return entry as EntryOf<Type>;
}

/**
 * Le contenu vu par un personnage : ses entrées maison d'abord, puis le
 * contenu partagé.
 */
export function withHomebrew(
  character: CprCharacter,
  shared: ContentPack<CprContentEntry>,
): ContentPack<CprContentEntry> {
  if (character.homebrew.length === 0) return shared;
  const homebrew = new Map(
    character.homebrew.map((entry) => [`${entry.id}@${entry.revision}`, entry]),
  );
  return { get: (ref) => homebrew.get(`${ref.id}@${ref.revision}`) ?? shared.get(ref) };
}

export function compute(
  character: CprCharacter,
  sharedContent: ContentPack<CprContentEntry>,
): CprDerived {
  const warnings: Warning[] = [];
  const content = withHomebrew(character, sharedContent);
  const overrides = new Map(character.overrides.map(({ target, value }) => [target, value]));
  const usedOverrides = new Set<string>();

  /** Remplace une valeur calculée par la valeur forcée, s'il y en a une. */
  const applyOverride = (target: string, value: Computed): Computed => {
    const forced = overrides.get(target);
    if (forced === undefined) return value;
    usedOverrides.add(target);
    return { total: forced, parts: value.parts, overridden: true };
  };

  // ── 1. Effets actifs ──
  const cyberEntries = character.cyberware.map((instance) => ({
    instance,
    entry: lookup(content, instance.ref, ["cyberware"], warnings),
  }));
  const effects: Sourced[] = [];
  // Deux exemplaires du même implant n'apportent leurs bonus qu'une fois.
  const seen = new Set<string>();
  for (const { entry } of cyberEntries) {
    if (!entry || seen.has(entry.id)) continue;
    seen.add(entry.id);
    for (const effect of entry.data.effects) effects.push({ source: entry.id, effect });
  }
  for (const { label, effect } of character.customEffects) {
    effects.push({ source: `custom:${label}`, effect });
  }

  /** Évalue une formule ; une formule fautive compte pour 0 et est signalée. */
  const evaluate = (
    formula: string,
    source: string,
    scope: (name: string) => number | undefined,
  ) => {
    try {
      return evaluateFormula(formula, scope);
    } catch (error) {
      if (!(error instanceof FormulaError)) throw error;
      warnings.push({ code: "bad-formula", detail: `${source} : ${formula}` });
      return 0;
    }
  };

  // Cibles reconnues, pour signaler les effets qui visent dans le vide.
  const knownTargets = new Set<string>([
    ...STATS.map((stat) => `stat:${stat}`),
    ...SKILLS.map((skill) => `skill:${skill}`),
    "initiative",
    "hp",
    "humanity",
    "armor:head",
    "armor:body",
  ]);
  for (const { source, effect } of effects) {
    if ((effect.type === "bonus" || effect.type === "base") && !knownTargets.has(effect.target)) {
      warnings.push({ code: "unknown-target", detail: `${source} → ${effect.target}` });
    }
  }

  /** Les contributions des effets `bonus` à une cible. */
  let scope: (name: string) => number | undefined = () => undefined;
  const bonuses = (target: string): Part[] =>
    effects.flatMap(({ source, effect }) =>
      effect.type === "bonus" && effect.target === target
        ? [{ source, value: evaluate(effect.value, source, scope) }]
        : [],
    );

  // ── 2. Armures portées ──
  const items = character.inventory.map((instance) => ({
    instance,
    entry: lookup(content, instance.ref, ["weapon", "armor", "gear"], warnings),
  }));
  const worn = items.flatMap(({ instance, entry }) =>
    entry?.type === "armor" && instance.equipped
      ? [{ instance, data: entry.data, id: entry.id }]
      : [],
  );
  const penalty = Math.max(0, ...worn.map(({ data }) => data.penalty));
  const armorSlot = (location: "head" | "body"): ArmorSlot => {
    // Le PA ne se cumule pas : seule la meilleure armure de l'emplacement compte.
    let best: (typeof worn)[number] | undefined;
    let bestSp = 0;
    for (const piece of worn) {
      if (piece.data.location !== location) continue;
      const sp = Math.max(0, piece.data.sp - piece.instance.ablation);
      if (!best || sp > bestSp) {
        best = piece;
        bestSp = sp;
      }
    }
    return {
      sp: applyOverride(
        `armor:${location}`,
        sumParts([
          ...(best ? [{ source: best.id, value: bestSp }] : []),
          ...bonuses(`armor:${location}`),
        ]),
      ),
      ...(best && { instanceId: best.instance.instanceId }),
    };
  };

  // ── 3. CARAC hors EMP ──
  const stats = {} as Record<Stat, Computed>;
  for (const stat of STATS) {
    if (stat === "emp") continue;
    const parts: Part[] = [
      { source: "base", value: character.stats[stat] },
      ...bonuses(`stat:${stat}`),
    ];
    if ((stat === "ref" || stat === "dex" || stat === "move") && penalty > 0) {
      parts.push({ source: "armor-penalty", value: -penalty });
    }
    stats[stat] = applyOverride(`stat:${stat}`, sumParts(parts));
  }

  // ── 4. Humanité, puis EMP ──
  const baseHumanity = character.stats.emp * 10;
  const maxParts: Part[] = [{ source: "stat:emp", value: baseHumanity }];
  const currentParts: Part[] = [{ source: "stat:emp", value: baseHumanity }];
  for (const { instance, entry } of cyberEntries) {
    // Un implant qui n'a coûté aucune Humanité ne réduit pas le maximum.
    if (instance.humanityLoss === 0) continue;
    const source = entry?.id ?? instance.ref.id;
    currentParts.push({ source, value: -instance.humanityLoss });
    if (entry) maxParts.push({ source, value: -humanityMaxPenalty(entry.data.category) });
  }
  currentParts.push({ source: "humanity-change", value: character.state.humanityChange });
  const humanityMax = applyOverride("humanity", sumParts([...maxParts, ...bonuses("humanity")]));
  let humanityCurrent = sumParts(currentParts);
  if (humanityCurrent.total > humanityMax.total) {
    // La thérapie ne rend pas plus que le maximum.
    humanityCurrent = sumParts([
      ...humanityCurrent.parts,
      { source: "humanity-cap", value: humanityMax.total - humanityCurrent.total },
    ]);
  }
  // L'EMP devient la dizaine de l'Humanité : 44 donne 4.
  const empFromHumanity = Math.floor(Math.max(0, humanityCurrent.total) / 10);
  stats.emp = applyOverride(
    "stat:emp",
    sumParts([
      { source: "base", value: character.stats.emp },
      { source: "humanity", value: Math.min(0, empFromHumanity - character.stats.emp) },
    ]),
  );
  scope = (name) => {
    const [kind, id] = name.split(".");
    return kind === "stat" && (STATS as readonly string[]).includes(id ?? "")
      ? stats[id as Stat].total
      : undefined;
  };

  // ── 5. PS, Chance, initiative ──
  const hpMax = applyOverride(
    "hp",
    sumParts([
      { source: "base", value: hitPoints(stats.body.total, stats.will.total) },
      ...bonuses("hp"),
    ]),
  );
  const deathSave = applyOverride(
    "death-save",
    sumParts([
      { source: "stat:body", value: stats.body.total },
      { source: "death-save-penalty", value: -character.state.deathSavePenalty },
    ]),
  );
  const initiative = applyOverride(
    "initiative",
    sumParts([{ source: "stat:ref", value: stats.ref.total }, ...bonuses("initiative")]),
  );

  // ── 6. Compétences ──
  /** Niveau minimum donné par les effets `base` (puces de compétence). */
  const floorOf = (skill: Skill): Part | undefined => {
    let best: Part | undefined;
    for (const { source, effect } of effects) {
      if (effect.type !== "base" || effect.target !== `skill:${skill}`) continue;
      const value = evaluate(effect.value, source, scope);
      if (!best || value > best.value) best = { source, value };
    }
    return best;
  };
  const skillLine = (skill: Skill, stored: number, specialty?: Specialty): SkillLine => {
    const { stat } = skillRule(skill);
    const floor = floorOf(skill);
    const levelParts: Part[] = [{ source: "level", value: stored }];
    if (floor && floor.value > stored)
      levelParts.push({ source: floor.source, value: floor.value - stored });
    const level = sumParts(levelParts);
    const key = specialty ? `skill:${skill}:${specialty.id}` : `skill:${skill}`;
    return {
      skill,
      ...(specialty && { specialty: { id: specialty.id, name: specialty.name } }),
      stat,
      level,
      total: applyOverride(
        key,
        sumParts([
          { source: `stat:${stat}`, value: stats[stat].total },
          { source: "level", value: level.total },
          ...bonuses(`skill:${skill}`),
        ]),
      ),
    };
  };
  const skills: SkillLine[] = [];
  for (const skill of SKILLS) {
    if (skillRule(skill).specialized) {
      for (const specialty of character.specialties) {
        if (specialty.skill === skill) skills.push(skillLine(skill, specialty.level, specialty));
      }
    } else {
      skills.push(skillLine(skill, character.skills[skill as (typeof SIMPLE_SKILLS)[number]] ?? 0));
    }
  }
  /** Meilleur score d'une compétence, toutes précisions confondues. */
  const bestSkill = (skill: Skill): Computed | undefined => {
    let best: Computed | undefined;
    for (const line of skills) {
      if (line.skill === skill && (!best || line.total.total > best.total)) best = line.total;
    }
    return best;
  };

  // ── Armes ──
  const weapons: WeaponLine[] = items.flatMap(({ instance, entry }) => {
    if (entry?.type !== "weapon") return [];
    const { data } = entry;
    // Sans aucune précision (art martial jamais appris), on retombe sur la CARAC seule.
    const skillTotal = bestSkill(data.skill) ?? stats[skillRule(data.skill).stat];
    return [
      {
        instanceId: instance.instanceId,
        itemId: entry.id,
        name: instance.customName ? { en: instance.customName } : entry.name,
        equipped: instance.equipped,
        skill: data.skill,
        attack: sumParts([
          { source: `skill:${data.skill}`, value: skillTotal.total },
          { source: entry.id, value: data.attackBonus },
        ]),
        damage: data.damage,
        rof: data.rof,
        ...(data.magazine !== undefined && { magazine: data.magazine }),
        ...(data.autofire !== undefined && { autofire: data.autofire }),
      },
    ];
  });

  // ── 7. Contrôles ──
  const cyberware = checkCyberware(cyberEntries, warnings);
  const creation = checkCreation(character);

  const luckMax = stats.luck.total;
  const result: CprDerived = {
    stats,
    hp: {
      max: hpMax,
      current: character.state.hp,
      seriouslyWounded: Math.ceil(hpMax.total / 2),
    },
    deathSave,
    humanity: { max: humanityMax, current: humanityCurrent },
    luck: { max: luckMax, current: Math.max(0, luckMax - character.state.luckSpent) },
    initiative,
    skills,
    armor: { head: armorSlot("head"), body: armorSlot("body"), penalty },
    weapons,
    cyberware,
    roles: character.roles.map(({ role, rank }) => ({ role, ability: ROLES[role], rank })),
    ip: {
      earned: character.ip.earned,
      spent: character.ip.spent,
      available: character.ip.earned - character.ip.spent,
    },
    creation,
    warnings,
  };
  for (const target of overrides.keys()) {
    if (!usedOverrides.has(target)) warnings.push({ code: "unknown-target", detail: target });
  }
  return result;
}

/** Vérifie les implants : options rattachées, emplacements, limites par catégorie. */
function checkCyberware(
  entries: { instance: CprCharacter["cyberware"][number]; entry?: EntryOf<"cyberware"> }[],
  warnings: Warning[],
): CyberwareLine[] {
  const byInstance = new Map(entries.map((item) => [item.instance.instanceId, item]));
  const used = new Map<string, number>();
  const counts = new Map<CyberwareCategory, number>();

  for (const { instance, entry } of entries) {
    if (!entry) continue;
    const { data } = entry;
    if (data.requiresFoundation) {
      const parent = instance.parentId ? byInstance.get(instance.parentId) : undefined;
      if (
        !parent?.entry ||
        !parent.entry.data.foundation ||
        parent.entry.data.category !== data.category
      ) {
        warnings.push({ code: "cyberware-parent", detail: instance.instanceId });
      } else {
        used.set(
          parent.instance.instanceId,
          (used.get(parent.instance.instanceId) ?? 0) + data.slotCost,
        );
      }
    } else if (!data.foundation) {
      counts.set(data.category, (counts.get(data.category) ?? 0) + 1);
    }
  }
  for (const category of LIMITED_CATEGORIES) {
    if ((counts.get(category) ?? 0) > CYBERWARE_CATEGORY_LIMIT) {
      warnings.push({ code: "cyberware-limit", detail: category });
    }
  }

  return entries.map(({ instance, entry }) => {
    const line: CyberwareLine = {
      instanceId: instance.instanceId,
      itemId: entry?.id ?? instance.ref.id,
      name: entry?.name ?? { en: instance.ref.id },
      category: entry?.data.category ?? "unknown",
      humanityLoss: instance.humanityLoss,
      ...(instance.parentId && { parentId: instance.parentId }),
    };
    if (entry?.data.foundation) {
      const slots = { used: used.get(instance.instanceId) ?? 0, max: entry.data.slots };
      if (slots.used > slots.max) {
        warnings.push({ code: "cyberware-slots", detail: instance.instanceId });
      }
      line.slots = slots;
    }
    return line;
  });
}

/**
 * Points dépensés selon les règles de création « Formule complète », et
 * écarts à ces règles. La langue d'origine a ses premiers niveaux offerts.
 */
function checkCreation(character: CprCharacter): CprDerived["creation"] {
  const problems: CreationProblem[] = [];
  let statPoints = 0;
  for (const stat of STATS) {
    const value = character.stats[stat];
    statPoints += value;
    if (value < CREATION.statMin || value > CREATION.statMax) {
      problems.push({ code: "stat-range", stat, value });
    }
  }

  let skillPoints = 0;
  for (const skill of SIMPLE_SKILLS) {
    const level = character.skills[skill] ?? 0;
    skillPoints += level * skillPointCost(skill);
    if (level > CREATION.skillMax) problems.push({ code: "skill-max", skill, level });
    if (skillRule(skill).basic && level < CREATION.basicSkillMin) {
      problems.push({ code: "basic-skill-min", skill, level });
    }
  }
  for (const specialty of character.specialties) {
    const free = specialty.origin ? Math.min(specialty.level, CREATION.originLanguage) : 0;
    skillPoints += (specialty.level - free) * skillPointCost(specialty.skill);
    if (specialty.level > CREATION.skillMax) {
      problems.push({
        code: "skill-max",
        skill: specialty.skill,
        specialty: specialty.name,
        level: specialty.level,
      });
    }
  }
  // Une compétence de base à précision doit avoir au moins une ligne au minimum.
  for (const skill of SKILLS) {
    if (!skillRule(skill).basic || !skillRule(skill).specialized) continue;
    const best = Math.max(
      0,
      ...character.specialties
        .filter((specialty) => specialty.skill === skill && !specialty.origin)
        .map((specialty) => specialty.level),
    );
    if (best < CREATION.basicSkillMin)
      problems.push({ code: "basic-skill-min", skill, level: best });
  }

  if (character.roles.length === 0) problems.push({ code: "no-role" });
  return { statPoints, skillPoints, problems };
}
