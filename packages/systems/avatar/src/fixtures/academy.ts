/**
 * Contenu inventé pour les tests : aucun texte ne vient des livres. Les noms et
 * les valeurs servent seulement à exercer les règles du moteur.
 */
import { createContentPack } from "@polymorphe/core";
import {
  contentEntrySchema,
  type AvatarContentEntry,
  type AvatarContentInput,
} from "../content.ts";

const RAW: AvatarContentInput[] = [
  {
    type: "playbook",
    id: "playbook:test-guardian",
    revision: 1,
    name: { en: "Test guardian", fr: "Gardien d'essai" },
    data: {
      stats: { creativity: 0, focus: 1, harmony: -1, passion: 1 },
      principles: [
        { en: "Duty", fr: "Devoir" },
        { en: "Freedom", fr: "Liberté" },
      ],
      feature: { name: { en: "Oath", fr: "Serment" } },
      moves: [
        { id: "steady", name: { en: "Steady" } },
        {
          id: "fervent",
          name: { en: "Fervent" },
          effects: [{ type: "bonus", target: "stat:passion", value: "1" }],
        },
        { id: "watchful", name: { en: "Watchful" } },
      ],
    },
  },
  {
    type: "playbook",
    id: "playbook:test-wanderer",
    revision: 1,
    name: { en: "Test wanderer", fr: "Vagabond d'essai" },
    data: {
      stats: { creativity: 1, focus: 0, harmony: 1, passion: -1 },
      principles: [{ en: "Roots" }, { en: "Road" }],
      feature: { name: { en: "Map" } },
      moves: [{ id: "far-sight", name: { en: "Far sight" } }],
    },
  },
  {
    type: "technique",
    id: "technique:test-stance",
    revision: 1,
    name: { en: "Test stance", fr: "Posture d'essai" },
    data: { approach: "defend_maneuver", training: "universal" },
  },
];

export const ACADEMY_ENTRIES: AvatarContentEntry[] = RAW.map((entry) =>
  contentEntrySchema.parse(entry),
);
export const ACADEMY = createContentPack(ACADEMY_ENTRIES);

/** Référence à la première révision d'une entrée de test. */
export function ref(id: string) {
  return { id, revision: 1 };
}
