/**
 * Effets mécaniques des aptitudes et traits du SRD, écrits à la main.
 *
 * La source ne décrit les aptitudes qu'en texte. Ce fichier ajoute, pour
 * celles qui changent une valeur de la fiche, les effets que le moteur sait
 * calculer. Les clés sont les identifiants d'aptitude ou de trait de la source.
 *
 * Ce qui n'est pas exprimable aujourd'hui reste du texte seul, notamment :
 * - les options à effets propres (styles de combat, ascendance draconique) ;
 * - les bonus conditionnels (Déplacement rapide du barbare, sans armure lourde) ;
 * - les rages illimitées du barbare au niveau 20.
 */
import type { z } from "zod";
import type { effectSchema } from "@polymorphe/dnd5e";

type EffectInput = z.input<typeof effectSchema>;

/** Raccourci : une ressource à utilisations limitées. */
const resource = (id: string, max: string, recharge: string): EffectInput => ({
  type: "resource",
  id,
  max,
  recharge,
});

/** Raccourci : une réserve de points, dépensés par montants libres. */
const pool = (id: string, max: string, recharge: string): EffectInput => ({
  type: "resource",
  id,
  max,
  recharge,
  pool: true,
});

export const SRD_EFFECTS: Record<string, EffectInput[]> = {
  // ── Barbare ──
  rage: [resource("rage", "2 + step(class.barbarian.level, 3, 6, 12, 17)", "long_rest")],
  "barbarian-unarmored-defense": [
    { type: "base", target: "ac", value: "10 + mod.dex + mod.con", when: "no_armor" },
  ],
  "primal-champion": [
    { type: "bonus", target: "ability:str", value: "4" },
    { type: "bonus", target: "ability:con", value: "4" },
  ],

  // ── Barde ──
  "bardic-inspiration-d6": [resource("bardic-inspiration", "max(1, mod.cha)", "long_rest")],
  "font-of-inspiration": [resource("bardic-inspiration", "max(1, mod.cha)", "short_rest")],
  "jack-of-all-trades": [{ type: "flag", id: "jack-of-all-trades" }],

  // ── Clerc ──
  "channel-divinity-1-rest": [resource("channel-divinity", "1", "short_rest")],
  "channel-divinity-2-rest": [resource("channel-divinity", "2", "short_rest")],
  "channel-divinity-3-rest": [resource("channel-divinity", "3", "short_rest")],

  // ── Druide ──
  "wild-shape-cr-1-4-or-below-no-flying-or-swim-speed": [resource("wild-shape", "2", "short_rest")],

  // ── Guerrier ──
  "second-wind": [resource("second-wind", "1", "short_rest")],
  "action-surge-1-use": [resource("action-surge", "1", "short_rest")],
  "action-surge-2-uses": [resource("action-surge", "2", "short_rest")],
  "indomitable-1-use": [resource("indomitable", "1", "long_rest")],
  "indomitable-2-uses": [resource("indomitable", "2", "long_rest")],
  "indomitable-3-uses": [resource("indomitable", "3", "long_rest")],

  // ── Styles de combat (Défense : +1 à la CA en armure) ──
  // Les autres styles dépendent de l'arme tenue ou de la situation : texte seul.
  "fighter-fighting-style-defense": [{ type: "bonus", target: "ac", value: "1", when: "armor" }],
  "fighting-style-defense": [{ type: "bonus", target: "ac", value: "1", when: "armor" }],
  "ranger-fighting-style-defense": [{ type: "bonus", target: "ac", value: "1", when: "armor" }],

  // ── Moine ──
  "monk-unarmored-defense": [
    { type: "base", target: "ac", value: "10 + mod.dex + mod.wis", when: "no_armor_or_shield" },
  ],
  ki: [resource("ki", "class.monk.level", "short_rest")],
  "unarmored-movement-1": [
    {
      type: "bonus",
      target: "speed",
      value: "10 + 5 * step(class.monk.level, 6, 10, 14, 18)",
      when: "no_armor_or_shield",
    },
  ],

  // ── Paladin ──
  "divine-sense": [resource("divine-sense", "1 + mod.cha", "long_rest")],
  "lay-on-hands": [pool("lay-on-hands", "5 * class.paladin.level", "long_rest")],
  "channel-divinity": [resource("channel-divinity", "1", "short_rest")],

  // ── Ensorceleur ──
  "font-of-magic": [resource("sorcery-points", "class.sorcerer.level", "long_rest")],
  "draconic-resilience": [
    { type: "base", target: "ac", value: "13 + mod.dex", when: "no_armor" },
    { type: "bonus", target: "hp", value: "class.sorcerer.level" },
  ],

  // ── Magicien ──
  "arcane-recovery": [resource("arcane-recovery", "1", "long_rest")],

  // ── Traits raciaux ──
  darkvision: [{ type: "grant", kind: "sense", value: "darkvision-60" }],
  "dwarven-resilience": [{ type: "grant", kind: "resistance", value: "poison" }],
  "dwarven-toughness": [{ type: "bonus", target: "hp", value: "level" }],
  "hellish-resistance": [{ type: "grant", kind: "resistance", value: "fire" }],
  "breath-weapon": [resource("breath-weapon", "1", "short_rest")],
  "relentless-endurance": [resource("relentless-endurance", "1", "long_rest")],
};
