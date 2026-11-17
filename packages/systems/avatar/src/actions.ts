/**
 * Actions : toutes les modifications possibles d'un personnage Avatar Legends.
 *
 * L'interface décrit ce que l'utilisateur veut faire, et `reduce` renvoie le
 * nouveau personnage sans toucher à l'ancien. Une action impossible
 * (manœuvre déjà prise, technique inconnue) renvoie le personnage tel quel,
 * ce qui la tient hors de l'historique d'annulation.
 */
import { produce } from "immer";
import type { Ref } from "@polymorphe/core";
import type { AvatarCharacter, FeatureBox } from "./character.ts";
import {
  ADVANCEMENT_LIMITS,
  BALANCE_LIMIT,
  FATIGUE_MAX,
  GROWTH_PER_ADVANCEMENT,
  type Advancement,
  type Background,
  type Condition,
  type Mastery,
  type Stat,
  type Status,
  type Training,
} from "./rules.ts";

export type AvatarAction =
  | {
      type: "setIdentity";
      field: keyof AvatarCharacter["identity"];
      value: string;
    }
  | { type: "toggleBackground"; background: Background; active: boolean }
  | { type: "toggleTraining"; training: Training; active: boolean }
  /** Changer de livret retire les manœuvres de l'ancien et remet l'équilibre au centre. */
  | { type: "setPlaybook"; ref: Ref | null }
  | { type: "setStatBoost"; stat: Stat | null }
  // ── Équilibre ──
  /**
   * Décale l'équilibre : positif vers le premier principe. Dépasser une
   * extrémité de la jauge fait perdre l'équilibre ; l'indicateur reste au bout.
   */
  | { type: "shiftBalance"; amount: number }
  /** Centrer : un cran vers le centre. */
  | { type: "centerBalance" }
  /**
   * Décentrer : un cran en s'éloignant du centre. Au centre, `toward` dit
   * vers quel principe (1 : le premier, −1 : le second).
   */
  | { type: "decenterBalance"; toward?: 1 | -1 }
  | { type: "setBalance"; value: number }
  | { type: "setCenter"; value: number }
  /** Le personnage reprend le contrôle après avoir perdu l'équilibre. */
  | { type: "regainBalance" }
  /** Utilise le moment d'équilibre débloqué (l'équilibre doit être au centre). */
  | { type: "useMoment" }
  // ── Fatigue, états, statuts ──
  | { type: "setFatigue"; value: number }
  | { type: "setCondition"; condition: Condition; active: boolean }
  | { type: "setStatus"; status: Status; active: boolean }
  /** Fin de la passe d'armes ou de la scène : tous les statuts tombent. */
  | { type: "clearStatuses" }
  // ── Manœuvres et techniques ──
  | { type: "addMove"; playbook: Ref; moveId: string }
  | { type: "removeMove"; playbookId: string; moveId: string }
  | { type: "addTechnique"; ref: Ref; mastery?: Mastery }
  | { type: "setMastery"; index: number; mastery: Mastery }
  | { type: "removeTechnique"; index: number }
  // ── Progression ──
  | { type: "setGrowth"; value: number }
  /**
   * Prend une évolution : il faut avoir coché toutes les cases de
   * progression, qui se vident, et qu'il reste des cases pour cette
   * évolution. Pour `stat`, la caractéristique augmentée.
   */
  | { type: "takeAdvancement"; kind: Advancement; stat?: Stat; note?: string }
  /** Ajoute une évolution sans condition (correction, personnage existant). */
  | { type: "addAdvancement"; kind: Advancement; stat?: Stat; note?: string }
  | { type: "removeAdvancement"; index: number }
  // ── Particularité du livret ──
  | { type: "setFeatureNotes"; value: string }
  | { type: "addFeatureBox"; box: FeatureBox }
  | { type: "updateFeatureBox"; id: string; changes: Partial<Omit<FeatureBox, "id">> }
  | { type: "removeFeatureBox"; id: string }
  /** Fait passer toutes les références à une entrée vers une autre révision. */
  | { type: "updateContentRef"; id: string; revision: number }
  /** `null` retire la valeur forcée et rend la main au calcul. */
  | { type: "setOverride"; target: string; value: number | null };

/** Borne un entier entre un minimum et un maximum. */
function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, Math.round(value)));
}

/** Toutes les références à du contenu que le personnage utilise. */
export function collectRefs(character: AvatarCharacter): Ref[] {
  return [
    ...(character.playbook ? [character.playbook] : []),
    ...character.moves.map((move) => move.playbook),
    ...character.techniques.map((technique) => technique.ref),
  ];
}

/**
 * Applique une action. Aucune action n'a besoin du contenu pour l'instant :
 * le troisième paramètre du contrat `SystemModule` est omis.
 */
export function reduce(character: AvatarCharacter, action: AvatarAction): AvatarCharacter {
  return produce(character, (draft) => {
    const { state, balance } = draft;
    /** Ajoute ou retire une valeur d'une liste sans doublon. */
    const toggle = <Value>(list: Value[], value: Value, active: boolean): Value[] =>
      active
        ? list.includes(value)
          ? list
          : [...list, value]
        : list.filter((item) => item !== value);

    switch (action.type) {
      case "setIdentity":
        draft.identity[action.field] = action.value;
        break;

      case "toggleBackground":
        draft.backgrounds = toggle(draft.backgrounds, action.background, action.active);
        break;

      case "toggleTraining":
        draft.trainings = toggle(draft.trainings, action.training, action.active);
        break;

      case "setPlaybook": {
        const previous = draft.playbook?.id;
        if (previous === action.ref?.id && draft.playbook?.revision === action.ref?.revision) break;
        draft.playbook = action.ref;
        // Les manœuvres de l'ancien livret partent avec lui ; celles prises
        // dans d'autres livrets restent.
        if (previous && previous !== action.ref?.id) {
          draft.moves = draft.moves.filter((move) => move.playbook.id !== previous);
          balance.value = 0;
          balance.center = 0;
        }
        break;
      }

      case "setStatBoost":
        draft.statBoost = action.stat;
        break;

      case "shiftBalance": {
        const target = balance.value + Math.round(action.amount);
        if (Math.abs(target) > BALANCE_LIMIT) state.balanceLost = true;
        balance.value = clamp(target, -BALANCE_LIMIT, BALANCE_LIMIT);
        break;
      }

      case "centerBalance":
        balance.value += Math.sign(balance.center - balance.value);
        break;

      case "decenterBalance": {
        const away = Math.sign(balance.value - balance.center) || action.toward || 0;
        if (!away) break;
        const target = balance.value + away;
        if (Math.abs(target) > BALANCE_LIMIT) state.balanceLost = true;
        else balance.value = target;
        break;
      }

      case "setBalance":
        balance.value = clamp(action.value, -BALANCE_LIMIT, BALANCE_LIMIT);
        break;

      case "setCenter":
        balance.center = clamp(action.value, -BALANCE_LIMIT, BALANCE_LIMIT);
        break;

      case "regainBalance":
        state.balanceLost = false;
        break;

      case "useMoment": {
        const unlocked = draft.advancements.filter((a) => a.kind === "moment").length;
        if (state.momentsUsed < unlocked && balance.value === balance.center)
          state.momentsUsed += 1;
        break;
      }

      case "setFatigue":
        state.fatigue = clamp(action.value, 0, FATIGUE_MAX);
        break;

      case "setCondition":
        state.conditions = toggle(state.conditions, action.condition, action.active);
        break;

      case "setStatus":
        state.statuses = toggle(state.statuses, action.status, action.active);
        break;

      case "clearStatuses":
        state.statuses = [];
        break;

      case "addMove":
        if (
          draft.moves.some(
            (move) => move.playbook.id === action.playbook.id && move.moveId === action.moveId,
          )
        ) {
          break;
        }
        draft.moves.push({ playbook: action.playbook, moveId: action.moveId });
        break;

      case "removeMove":
        draft.moves = draft.moves.filter(
          (move) => !(move.playbook.id === action.playbookId && move.moveId === action.moveId),
        );
        break;

      case "addTechnique":
        if (draft.techniques.some((technique) => technique.ref.id === action.ref.id)) break;
        draft.techniques.push({ ref: action.ref, mastery: action.mastery ?? "learned" });
        break;

      case "setMastery": {
        const technique = draft.techniques[action.index];
        if (technique) technique.mastery = action.mastery;
        break;
      }

      case "removeTechnique":
        draft.techniques.splice(action.index, 1);
        break;

      case "setGrowth":
        state.growth = clamp(action.value, 0, GROWTH_PER_ADVANCEMENT);
        break;

      case "takeAdvancement": {
        if (state.growth < GROWTH_PER_ADVANCEMENT) break;
        const limit = ADVANCEMENT_LIMITS[action.kind];
        const taken = draft.advancements.filter((a) => a.kind === action.kind).length;
        if (limit !== undefined && taken >= limit) break;
        state.growth = 0;
        draft.advancements.push(advancementOf(action));
        break;
      }

      case "addAdvancement":
        draft.advancements.push(advancementOf(action));
        break;

      case "removeAdvancement":
        draft.advancements.splice(action.index, 1);
        break;

      case "setFeatureNotes":
        draft.feature.notes = action.value;
        break;

      case "addFeatureBox":
        if (draft.feature.boxes.some((box) => box.id === action.box.id)) break;
        draft.feature.boxes.push(normalizeBox(action.box));
        break;

      case "updateFeatureBox": {
        const index = draft.feature.boxes.findIndex((box) => box.id === action.id);
        if (index === -1) break;
        draft.feature.boxes[index] = normalizeBox({
          ...draft.feature.boxes[index]!,
          ...action.changes,
        });
        break;
      }

      case "removeFeatureBox":
        draft.feature.boxes = draft.feature.boxes.filter((box) => box.id !== action.id);
        break;

      case "updateContentRef":
        for (const ref of [
          draft.playbook,
          ...draft.moves.map((move) => move.playbook),
          ...draft.techniques.map((technique) => technique.ref),
        ]) {
          if (ref?.id === action.id) ref.revision = action.revision;
        }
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

/** Une évolution telle qu'elle est rangée : la caractéristique seulement si elle sert. */
function advancementOf(action: { kind: Advancement; stat?: Stat; note?: string }) {
  return {
    kind: action.kind,
    ...(action.kind === "stat" && action.stat && { stat: action.stat }),
    ...(action.note && { note: action.note }),
  };
}

/** Une case de particularité aux bornes cohérentes : la valeur ne dépasse pas le maximum. */
function normalizeBox(box: FeatureBox): FeatureBox {
  const max = clamp(box.max, 1, 20);
  return { ...box, max, value: clamp(box.value, 0, max) };
}
