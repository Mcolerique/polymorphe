/**
 * Actions : toutes les modifications possibles d'un personnage Cyberpunk RED.
 *
 * Comme pour D&D 5e, l'interface décrit ce que l'utilisateur veut faire et
 * `reduce` renvoie le nouveau personnage sans toucher à l'ancien. Une action
 * impossible (exemplaire inconnu, PAM insuffisants) renvoie le personnage tel
 * quel, ce qui la tient hors de l'historique d'annulation.
 *
 * Deux façons de changer une compétence ou un rôle :
 * - `setSkill`, `setSpecialty`, `setRole` : saisie libre (création, correction),
 *   sans toucher aux PAM ;
 * - `improveSkill`, `improveSpecialty`, `improveRole` : progression en partie,
 *   un niveau à la fois, payée en PAM.
 */
import { produce } from "immer";
import type { ContentPack, Ref } from "@polymorphe/core";
import {
  isHomebrewId,
  type CprCharacter,
  type CyberwareInstance,
  type ItemInstance,
  type Specialty,
} from "./character.ts";
import { compute, withHomebrew } from "./compute.ts";
import { INVENTORY_TYPES, type CprContentEntry } from "./content.ts";
import type { Effect } from "./effects.ts";
import {
  MAX_LEVEL,
  roleIpCost,
  skillIpCost,
  type Role,
  type SIMPLE_SKILLS,
  type Stat,
} from "./rules.ts";

type SimpleSkill = (typeof SIMPLE_SKILLS)[number];

export type CprAction =
  | {
      type: "setIdentity";
      field: "handle" | "name" | "portrait" | "description" | "lifepath" | "notes";
      value: string;
    }
  | { type: "setStat"; stat: Stat; value: number }
  | { type: "setSkill"; skill: SimpleSkill; level: number }
  | { type: "addSpecialty"; specialty: Specialty }
  | {
      type: "updateSpecialty";
      id: string;
      changes: Partial<Pick<Specialty, "name" | "level" | "origin">>;
    }
  | { type: "removeSpecialty"; id: string }
  /** Ajoute un rôle (ou change le rang d'un rôle déjà pris), sans PAM. */
  | { type: "setRole"; role: Role; rank: number }
  | { type: "removeRole"; role: Role }
  /** Passe un rôle en tête : il devient le rôle principal. */
  | { type: "setMainRole"; role: Role }
  // ── Progression en PAM ──
  | { type: "gainIp"; amount: number }
  /** Corrige les PAM à la main (gagnés et dépensés). */
  | { type: "setIp"; earned: number; spent: number }
  | { type: "improveSkill"; skill: SimpleSkill }
  | { type: "improveSpecialty"; id: string }
  /** Monte un rôle d'un rang ; un nouveau rôle commence au rang 1. */
  | { type: "improveRole"; role: Role }
  // ── Inventaire ──
  | { type: "addItem"; instanceId: string; ref: Ref; quantity?: number }
  | { type: "removeItem"; instanceId: string }
  | {
      type: "updateItem";
      instanceId: string;
      changes: Partial<Omit<ItemInstance, "instanceId" | "ref">>;
    }
  /** Une armure touchée perd un point de PA (ablation). */
  | { type: "ablateArmor"; instanceId: string; amount?: number }
  | { type: "repairArmor"; instanceId: string }
  | { type: "setEurobucks"; amount: number }
  | { type: "setInventoryNotes"; value: string }
  // ── Cyberimplants ──
  /** Pose un implant ; `humanityLoss` est la valeur fixe ou le résultat du jet. */
  | {
      type: "installCyberware";
      instanceId: string;
      ref: Ref;
      humanityLoss: number;
      parentId?: string;
    }
  /** Retire un implant, et les options qu'il accueillait. */
  | { type: "removeCyberware"; instanceId: string }
  | {
      type: "updateCyberware";
      instanceId: string;
      changes: Partial<Pick<CyberwareInstance, "humanityLoss" | "parentId" | "notes">>;
    }
  // ── État de partie ──
  /** Perte (négative) ou gain (positif, thérapie) d'Humanité hors implants. */
  | { type: "changeHumanity"; amount: number }
  | { type: "takeDamage"; amount: number }
  /** Soigne sans dépasser le maximum. */
  | { type: "heal"; amount: number }
  | { type: "setHp"; value: number }
  | { type: "spendLuck"; amount: number }
  /** Début de session : la Chance revient au maximum. */
  | { type: "restoreLuck" }
  | { type: "setDeathSavePenalty"; value: number }
  | { type: "addCriticalInjury"; text: string }
  | { type: "removeCriticalInjury"; index: number }
  // ── Objets maison ──
  /**
   * Crée une entrée maison (identifiant `<type>:homebrew-…`) et l'ajoute : à
   * l'inventaire pour une arme, une armure ou de l'équipement ; posée, avec
   * l'Humanité perdue et son implant de base, pour un cyberimplant.
   */
  | {
      type: "addHomebrew";
      entry: CprContentEntry;
      instanceId: string;
      humanityLoss?: number;
      parentId?: string;
    }
  /** Remplace une entrée maison : tous ses exemplaires en profitent. */
  | { type: "updateHomebrew"; entry: CprContentEntry }
  /**
   * L'entrée maison a été publiée dans le workshop : ses exemplaires pointent
   * désormais vers l'entrée publiée, et la copie maison disparaît.
   */
  | { type: "replaceHomebrew"; homebrewId: string; ref: Ref }
  /** Fait passer toutes les références à une entrée vers une autre révision. */
  | { type: "updateContentRef"; id: string; revision: number }
  | { type: "addCustomEffect"; label: string; effect: Effect }
  | { type: "removeCustomEffect"; index: number }
  /** `null` retire la valeur forcée et rend la main au calcul. */
  | { type: "setOverride"; target: string; value: number | null };

/** Borne un entier entre un minimum et un maximum. */
function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, Math.round(value)));
}

/**
 * Toutes les références à du contenu partagé que le personnage utilise. Les
 * entrées maison, rangées dans le personnage, n'en font pas partie.
 */
export function collectRefs(character: CprCharacter): Ref[] {
  return [
    ...character.inventory.map((item) => item.ref),
    ...character.cyberware.map((implant) => implant.ref),
  ].filter((ref) => !isHomebrewId(ref.id));
}

/** Retire les entrées maison dont il ne reste aucun exemplaire. */
function dropUnusedHomebrew(draft: CprCharacter): void {
  const used = new Set([...draft.inventory, ...draft.cyberware].map((holder) => holder.ref.id));
  draft.homebrew = draft.homebrew.filter((entry) => used.has(entry.id));
}

export function reduce(
  character: CprCharacter,
  action: CprAction,
  content: ContentPack<CprContentEntry>,
): CprCharacter {
  // La fiche calculée avant l'action, seulement si l'action en a besoin.
  let computed: ReturnType<typeof compute> | undefined;
  const sheet = () => (computed ??= compute(character, content));

  return produce(character, (draft) => {
    const { state } = draft;
    /** Dépense des PAM s'il en reste assez ; renvoie faux sinon. */
    const pay = (cost: number): boolean => {
      if (draft.ip.earned - draft.ip.spent < cost) return false;
      draft.ip.spent += cost;
      return true;
    };

    switch (action.type) {
      case "setIdentity":
        draft.identity[action.field] = action.value;
        break;

      case "setStat":
        draft.stats[action.stat] = clamp(action.value, 1, 10);
        break;

      case "setSkill":
        draft.skills[action.skill] = clamp(action.level, 0, MAX_LEVEL);
        break;

      case "addSpecialty":
        if (draft.specialties.some((specialty) => specialty.id === action.specialty.id)) break;
        draft.specialties.push({
          ...action.specialty,
          level: clamp(action.specialty.level, 0, MAX_LEVEL),
        });
        break;

      case "updateSpecialty": {
        const specialty = draft.specialties.find((candidate) => candidate.id === action.id);
        if (!specialty) break;
        const { level, ...rest } = action.changes;
        Object.assign(specialty, rest);
        if (level !== undefined) specialty.level = clamp(level, 0, MAX_LEVEL);
        break;
      }

      case "removeSpecialty":
        draft.specialties = draft.specialties.filter((specialty) => specialty.id !== action.id);
        break;

      case "setRole": {
        const rank = clamp(action.rank, 1, MAX_LEVEL);
        const existing = draft.roles.find((candidate) => candidate.role === action.role);
        if (existing) existing.rank = rank;
        else draft.roles.push({ role: action.role, rank });
        break;
      }

      case "removeRole":
        draft.roles = draft.roles.filter((candidate) => candidate.role !== action.role);
        break;

      case "setMainRole": {
        const index = draft.roles.findIndex((candidate) => candidate.role === action.role);
        if (index > 0) draft.roles.unshift(...draft.roles.splice(index, 1));
        break;
      }

      case "gainIp":
        draft.ip.earned = Math.max(0, draft.ip.earned + Math.round(action.amount));
        break;

      case "setIp":
        draft.ip.earned = Math.max(0, Math.round(action.earned));
        draft.ip.spent = Math.max(0, Math.round(action.spent));
        break;

      case "improveSkill": {
        const next = (draft.skills[action.skill] ?? 0) + 1;
        if (next <= MAX_LEVEL && pay(skillIpCost(action.skill, next))) {
          draft.skills[action.skill] = next;
        }
        break;
      }

      case "improveSpecialty": {
        const specialty = draft.specialties.find((candidate) => candidate.id === action.id);
        if (!specialty) break;
        const next = specialty.level + 1;
        if (next <= MAX_LEVEL && pay(skillIpCost(specialty.skill, next))) specialty.level = next;
        break;
      }

      case "improveRole": {
        const existing = draft.roles.find((candidate) => candidate.role === action.role);
        const next = (existing?.rank ?? 0) + 1;
        if (next > MAX_LEVEL || !pay(roleIpCost(next))) break;
        if (existing) existing.rank = next;
        else draft.roles.push({ role: action.role, rank: next });
        break;
      }

      case "addItem":
        if (draft.inventory.some((item) => item.instanceId === action.instanceId)) break;
        draft.inventory.push({
          instanceId: action.instanceId,
          ref: action.ref,
          quantity: Math.max(1, action.quantity ?? 1),
          equipped: false,
          ablation: 0,
        });
        break;

      case "removeItem":
        draft.inventory = draft.inventory.filter((item) => item.instanceId !== action.instanceId);
        dropUnusedHomebrew(draft);
        break;

      case "updateItem": {
        const item = draft.inventory.find(
          (candidate) => candidate.instanceId === action.instanceId,
        );
        if (!item) break;
        const { quantity, ablation, ...rest } = action.changes;
        Object.assign(item, rest);
        if (quantity !== undefined) item.quantity = Math.max(0, Math.round(quantity));
        if (ablation !== undefined) item.ablation = Math.max(0, Math.round(ablation));
        break;
      }

      case "ablateArmor": {
        const item = draft.inventory.find(
          (candidate) => candidate.instanceId === action.instanceId,
        );
        const entry = item && withHomebrew(character, content).get(item.ref);
        if (!item || entry?.type !== "armor") break;
        // Le PA ne descend pas sous 0.
        item.ablation = Math.min(entry.data.sp, item.ablation + Math.max(1, action.amount ?? 1));
        break;
      }

      case "repairArmor": {
        const item = draft.inventory.find(
          (candidate) => candidate.instanceId === action.instanceId,
        );
        if (item) item.ablation = 0;
        break;
      }

      case "setEurobucks":
        draft.eurobucks = Math.max(0, Math.round(action.amount));
        break;

      case "setInventoryNotes":
        draft.inventoryNotes = action.value;
        break;

      case "installCyberware":
        if (draft.cyberware.some((implant) => implant.instanceId === action.instanceId)) break;
        draft.cyberware.push({
          instanceId: action.instanceId,
          ref: action.ref,
          humanityLoss: Math.max(0, Math.round(action.humanityLoss)),
          ...(action.parentId && { parentId: action.parentId }),
        });
        break;

      case "removeCyberware":
        // Les options posées dans l'implant partent avec lui.
        draft.cyberware = draft.cyberware.filter(
          (implant) =>
            implant.instanceId !== action.instanceId && implant.parentId !== action.instanceId,
        );
        dropUnusedHomebrew(draft);
        break;

      case "addHomebrew": {
        const { entry } = action;
        if (!entry.id.startsWith(`${entry.type}:homebrew-`)) break;
        const taken = [...draft.inventory, ...draft.cyberware].some(
          (holder) => holder.instanceId === action.instanceId,
        );
        if (taken) break;
        if (!draft.homebrew.some((existing) => existing.id === entry.id)) {
          draft.homebrew.push(entry);
        }
        const ref = { id: entry.id, revision: entry.revision };
        if (entry.type === "cyberware") {
          draft.cyberware.push({
            instanceId: action.instanceId,
            ref,
            humanityLoss: Math.max(
              0,
              Math.round(action.humanityLoss ?? entry.data.humanityLoss.fixed),
            ),
            ...(action.parentId && { parentId: action.parentId }),
          });
        } else if ((INVENTORY_TYPES as readonly string[]).includes(entry.type)) {
          draft.inventory.push({
            instanceId: action.instanceId,
            ref,
            quantity: 1,
            equipped: false,
            ablation: 0,
          });
        }
        break;
      }

      case "updateHomebrew": {
        const index = draft.homebrew.findIndex((entry) => entry.id === action.entry.id);
        // Le type ne change pas : les exemplaires sont rangés selon lui.
        if (index === -1 || draft.homebrew[index]!.type !== action.entry.type) break;
        // La révision ne change pas : l'entrée n'appartient qu'à ce personnage.
        draft.homebrew[index] = { ...action.entry, revision: draft.homebrew[index]!.revision };
        break;
      }

      case "replaceHomebrew": {
        if (!draft.homebrew.some((entry) => entry.id === action.homebrewId)) break;
        for (const holder of [...draft.inventory, ...draft.cyberware]) {
          if (holder.ref.id === action.homebrewId) holder.ref = action.ref;
        }
        draft.homebrew = draft.homebrew.filter((entry) => entry.id !== action.homebrewId);
        break;
      }

      case "updateCyberware": {
        const implant = draft.cyberware.find(
          (candidate) => candidate.instanceId === action.instanceId,
        );
        if (!implant) break;
        const { humanityLoss, parentId, notes } = action.changes;
        if (humanityLoss !== undefined)
          implant.humanityLoss = Math.max(0, Math.round(humanityLoss));
        if ("parentId" in action.changes) {
          if (parentId) implant.parentId = parentId;
          else delete implant.parentId;
        }
        if (notes !== undefined) implant.notes = notes;
        break;
      }

      case "changeHumanity":
        state.humanityChange += Math.round(action.amount);
        break;

      case "takeDamage":
        state.hp -= Math.max(0, Math.round(action.amount));
        break;

      case "heal":
        state.hp = Math.min(
          sheet().hp.max.total,
          state.hp + Math.max(0, Math.round(action.amount)),
        );
        break;

      case "setHp":
        state.hp = Math.round(action.value);
        break;

      case "spendLuck":
        state.luckSpent = clamp(state.luckSpent + Math.max(0, action.amount), 0, sheet().luck.max);
        break;

      case "restoreLuck":
        state.luckSpent = 0;
        break;

      case "setDeathSavePenalty":
        state.deathSavePenalty = Math.max(0, Math.round(action.value));
        break;

      case "addCriticalInjury":
        if (action.text.trim()) state.criticalInjuries.push(action.text.trim());
        break;

      case "removeCriticalInjury":
        state.criticalInjuries.splice(action.index, 1);
        break;

      case "updateContentRef":
        for (const holder of [...draft.inventory, ...draft.cyberware]) {
          if (holder.ref.id === action.id) holder.ref.revision = action.revision;
        }
        break;

      case "addCustomEffect":
        draft.customEffects.push({ label: action.label, effect: action.effect });
        break;

      case "removeCustomEffect":
        draft.customEffects.splice(action.index, 1);
        break;

      case "setOverride":
        draft.overrides = draft.overrides.filter((override) => override.target !== action.target);
        if (action.value !== null) {
          draft.overrides.push({ target: action.target, value: action.value });
        }
        break;
    }
  });
}
