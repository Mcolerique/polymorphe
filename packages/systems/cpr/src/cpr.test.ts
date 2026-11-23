/**
 * Tests du moteur Cyberpunk RED, sur du contenu inventé (`fixtures/street.ts`).
 */
import { describe, expect, it } from "vitest";
import { collectRefs, reduce, type CprAction } from "./actions.ts";
import { characterSchema, createCharacter, type CprCharacter } from "./character.ts";
import { compute } from "./compute.ts";
import { contentEntrySchema, type EntryOf } from "./content.ts";
import { ref, STREET } from "./fixtures/street.ts";
import { hitPoints } from "./rules.ts";

/** Applique une suite d'actions à partir d'un personnage vierge. */
function build(...actions: CprAction[]): CprCharacter {
  return actions.reduce(
    (character, action) => reduce(character, action, STREET),
    createCharacter(),
  );
}

const sheetOf = (character: CprCharacter) => compute(character, STREET);
const skill = (character: CprCharacter, id: string) =>
  sheetOf(character).skills.find((line) => line.skill === id && !line.specialty);

describe("personnage vierge", () => {
  const character = createCharacter();
  const sheet = sheetOf(character);

  it("est valide pour le schéma", () => {
    expect(characterSchema.parse(character)).toEqual(character);
  });

  it("compte les points de création, langue d'origine offerte", () => {
    // 10 CARAC à 6 ; 11 compétences de base à 2, argot 2, guide local 2.
    expect(sheet.creation.statPoints).toBe(60);
    expect(sheet.creation.skillPoints).toBe(26);
    expect(sheet.creation.problems).toEqual([{ code: "no-role" }]);
  });

  it("a ses PS au maximum et toute son Humanité", () => {
    expect(sheet.hp.max.total).toBe(40);
    expect(character.state.hp).toBe(40);
    expect(sheet.hp.seriouslyWounded).toBe(20);
    expect(sheet.humanity.current.total).toBe(60);
    expect(sheet.stats.emp.total).toBe(6);
    expect(sheet.warnings).toEqual([]);
  });
});

describe("portrait et notes d'inventaire", () => {
  it("les garde, et complète un personnage enregistré avant les notes", () => {
    const portrait = "data:image/jpeg;base64,/9j/4AAQ";
    let character = reduce(
      createCharacter(),
      {
        type: "setIdentity",
        field: "portrait",
        value: portrait,
      },
      STREET,
    );
    character = reduce(
      character,
      { type: "setInventoryNotes", value: "Un briquet chromé" },
      STREET,
    );
    expect(character.identity.portrait).toBe(portrait);
    expect(character.inventoryNotes).toBe("Un briquet chromé");
    // Un personnage enregistré avant l'arrivée des notes n'a pas le champ.
    const older: Partial<CprCharacter> = createCharacter();
    delete older.inventoryNotes;
    expect(characterSchema.parse(older).inventoryNotes).toBe("");
  });
});

describe("règles de calcul", () => {
  it("PS = 10 + 5 × (COR + VOL) / 2 arrondi au supérieur", () => {
    expect(hitPoints(6, 6)).toBe(40);
    expect(hitPoints(7, 4)).toBe(40);
    expect(hitPoints(8, 5)).toBe(45);
  });

  it("score de compétence = CARAC + niveau", () => {
    const character = build(
      { type: "setStat", stat: "ref", value: 8 },
      { type: "setSkill", skill: "handgun", level: 5 },
    );
    expect(skill(character, "handgun")?.total.total).toBe(13);
  });

  it("signale les écarts à la création sans bloquer", () => {
    const character = build(
      { type: "setStat", stat: "body", value: 9 },
      { type: "setSkill", skill: "handgun", level: 7 },
      { type: "setSkill", skill: "perception", level: 1 },
      { type: "setRole", role: "solo", rank: 4 },
    );
    expect(sheetOf(character).creation.problems).toEqual([
      { code: "stat-range", stat: "body", value: 9 },
      { code: "basic-skill-min", skill: "perception", level: 1 },
      { code: "skill-max", skill: "handgun", level: 7 },
    ]);
  });

  it("une compétence (x2) coûte double à la création", () => {
    const base = sheetOf(createCharacter()).creation.skillPoints;
    const character = build({ type: "setSkill", skill: "autofire", level: 3 });
    expect(sheetOf(character).creation.skillPoints).toBe(base + 6);
  });
});

describe("Humanité et cyberimplants", () => {
  const wired = build(
    {
      type: "installCyberware",
      instanceId: "link",
      ref: ref("cyberware:test-link"),
      humanityLoss: 5,
    },
    {
      type: "installCyberware",
      instanceId: "reflex",
      ref: ref("cyberware:test-reflex"),
      humanityLoss: 6,
      parentId: "link",
    },
  );

  it("perd l'Humanité tirée, et 2 points de maximum par implant", () => {
    const sheet = sheetOf(wired);
    expect(sheet.humanity.current.total).toBe(49);
    expect(sheet.humanity.max.total).toBe(56);
  });

  it("l'EMP devient la dizaine de l'Humanité", () => {
    expect(sheetOf(wired).stats.emp.total).toBe(4);
    // La compétence liée à l'EMP baisse avec elle : 4 + 2.
    expect(skill(wired, "conversation")?.total.total).toBe(6);
  });

  it("la thérapie ne rend pas plus que le maximum", () => {
    const sheet = sheetOf(reduce(wired, { type: "changeHumanity", amount: 20 }, STREET));
    expect(sheet.humanity.current.total).toBe(56);
    expect(sheet.stats.emp.total).toBe(5);
  });

  it("applique les bonus des implants", () => {
    expect(sheetOf(wired).initiative.total).toBe(9);
  });

  it("un implant sans perte d'Humanité ne réduit pas le maximum", () => {
    const character = build({
      type: "installCyberware",
      instanceId: "glow",
      ref: ref("cyberware:test-glow"),
      humanityLoss: 0,
    });
    expect(sheetOf(character).humanity.max.total).toBe(60);
  });

  it("un cyborgimplant réduit le maximum de 4", () => {
    const character = build({
      type: "installCyberware",
      instanceId: "frame",
      ref: ref("cyberware:test-frame"),
      humanityLoss: 8,
    });
    const sheet = sheetOf(character);
    expect(sheet.humanity.max.total).toBe(56);
    // Le bonus de PS lit la CARAC COR dans sa formule.
    expect(sheet.hp.max.total).toBe(46);
  });

  it("une puce donne un niveau minimum à la compétence", () => {
    const character = reduce(
      wired,
      {
        type: "installCyberware",
        instanceId: "chip",
        ref: ref("cyberware:test-chip"),
        humanityLoss: 3,
        parentId: "link",
      },
      STREET,
    );
    const line = skill(character, "pick_lock");
    expect(line?.level.total).toBe(4);
    expect(line?.total.total).toBe(10);
  });

  it("deux exemplaires du même implant ne cumulent pas leurs bonus", () => {
    const install = (instanceId: string): CprAction => ({
      type: "installCyberware",
      instanceId,
      ref: ref("cyberware:test-ear"),
      humanityLoss: 4,
    });
    const character = build(install("left"), install("right"));
    expect(skill(character, "perception")?.total.total).toBe(9);
  });

  it("signale une option sans implant de base et un implant trop chargé", () => {
    const orphan = build({
      type: "installCyberware",
      instanceId: "reflex",
      ref: ref("cyberware:test-reflex"),
      humanityLoss: 6,
    });
    expect(sheetOf(orphan).warnings).toEqual([{ code: "cyberware-parent", detail: "reflex" }]);

    const option = (instanceId: string): CprAction => ({
      type: "installCyberware",
      instanceId,
      ref: ref("cyberware:test-chip"),
      humanityLoss: 3,
      parentId: "link",
    });
    const crowded = [option("a"), option("b")].reduce((c, a) => reduce(c, a, STREET), wired);
    const sheet = sheetOf(crowded);
    expect(sheet.warnings).toEqual([{ code: "cyberware-slots", detail: "link" }]);
    expect(sheet.cyberware.find((line) => line.instanceId === "link")?.slots).toEqual({
      used: 3,
      max: 2,
    });
  });

  it("retirer un implant de base retire ses options", () => {
    const character = reduce(wired, { type: "removeCyberware", instanceId: "link" }, STREET);
    expect(character.cyberware).toEqual([]);
  });
});

describe("armures et armes", () => {
  const armored = build(
    { type: "addItem", instanceId: "jacket", ref: ref("armor:test-jacket") },
    { type: "addItem", instanceId: "plate", ref: ref("armor:test-plate") },
    { type: "addItem", instanceId: "helmet", ref: ref("armor:test-helmet") },
    { type: "updateItem", instanceId: "jacket", changes: { equipped: true } },
    { type: "updateItem", instanceId: "plate", changes: { equipped: true } },
    { type: "updateItem", instanceId: "helmet", changes: { equipped: true } },
  );

  it("garde la meilleure armure de chaque emplacement, sans cumul", () => {
    const { armor } = sheetOf(armored);
    expect(armor.body.sp.total).toBe(14);
    expect(armor.body.instanceId).toBe("plate");
    expect(armor.head.sp.total).toBe(9);
  });

  it("applique le malus d'armure à RÉF, DEX et MOUV", () => {
    const { stats } = sheetOf(armored);
    expect([stats.ref.total, stats.dex.total, stats.move.total]).toEqual([3, 3, 3]);
    expect(stats.int.total).toBe(6);
  });

  it("l'ablation réduit le PA, la réparation le rend", () => {
    const damaged = reduce(
      reduce(armored, { type: "ablateArmor", instanceId: "plate" }, STREET),
      { type: "ablateArmor", instanceId: "plate", amount: 6 },
      STREET,
    );
    // 14 − 7 = 7 : la veste (9) protège mieux, elle prend le relais.
    expect(sheetOf(damaged).armor.body).toMatchObject({ sp: { total: 9 }, instanceId: "jacket" });
    const repaired = reduce(damaged, { type: "repairArmor", instanceId: "plate" }, STREET);
    expect(sheetOf(repaired).armor.body.sp.total).toBe(14);
  });

  it("jet d'attaque = score de la compétence + bonus de l'arme", () => {
    const character = build(
      { type: "addItem", instanceId: "gun", ref: ref("weapon:test-pistol") },
      { type: "addItem", instanceId: "blade", ref: ref("weapon:test-blade") },
      { type: "setSkill", skill: "handgun", level: 4 },
    );
    const [gun, blade] = sheetOf(character).weapons;
    expect(gun?.attack.total).toBe(11);
    // Aucun art martial appris : la DEX seule.
    expect(blade?.attack.total).toBe(6);
  });
});

describe("progression en PAM", () => {
  const rich = build({ type: "gainIp", amount: 100 });

  it("un niveau coûte 20 × le niveau visé", () => {
    const once = reduce(rich, { type: "improveSkill", skill: "handgun" }, STREET);
    const twice = reduce(once, { type: "improveSkill", skill: "handgun" }, STREET);
    expect(twice.skills.handgun).toBe(2);
    expect(twice.ip.spent).toBe(60);
    // Le niveau 3 coûte 60 : il ne reste que 40.
    expect(reduce(twice, { type: "improveSkill", skill: "handgun" }, STREET)).toBe(twice);
  });

  it("une compétence (x2) coûte double", () => {
    const character = reduce(rich, { type: "improveSkill", skill: "autofire" }, STREET);
    expect(character.ip.spent).toBe(40);
  });

  it("une précision progresse comme sa compétence", () => {
    const character = reduce(rich, { type: "improveSpecialty", id: "home" }, STREET);
    expect(character.specialties.find((s) => s.id === "home")?.level).toBe(3);
    expect(character.ip.spent).toBe(60);
  });

  it("un nouveau rôle commence au rang 1 pour 60 PAM", () => {
    const character = reduce(rich, { type: "improveRole", role: "solo" }, STREET);
    expect(character.roles).toEqual([{ role: "solo", rank: 1 }]);
    expect(sheetOf(character).ip.available).toBe(40);
  });
});

describe("état de partie", () => {
  it("les soins ne dépassent pas le maximum", () => {
    const hurt = build({ type: "takeDamage", amount: 25 });
    expect(hurt.state.hp).toBe(15);
    expect(reduce(hurt, { type: "heal", amount: 100 }, STREET).state.hp).toBe(40);
  });

  it("la Chance se dépense jusqu'à 0 et revient en début de session", () => {
    const lucky = build({ type: "spendLuck", amount: 10 });
    expect(sheetOf(lucky).luck.current).toBe(0);
    expect(sheetOf(reduce(lucky, { type: "restoreLuck" }, STREET)).luck.current).toBe(6);
  });

  it("une valeur forcée remplace le calcul", () => {
    const character = build({ type: "setOverride", target: "hp", value: 50 });
    expect(sheetOf(character).hp.max).toMatchObject({ total: 50, overridden: true });
  });

  it("le contenu manquant est signalé sans interrompre le calcul", () => {
    const character = build({ type: "addItem", instanceId: "x", ref: ref("weapon:nope") });
    expect(sheetOf(character).warnings).toEqual([
      { code: "missing-content", detail: "weapon:nope@1" },
    ]);
  });
});

describe("objets maison", () => {
  const blade = contentEntrySchema.parse({
    type: "weapon",
    id: "weapon:homebrew-lame",
    revision: 1,
    name: { en: "Lame maison" },
    data: { skill: "melee_weapon", damage: "3d6", rof: 2, attackBonus: 2 },
  }) as EntryOf<"weapon">;
  const eye = contentEntrySchema.parse({
    type: "cyberware",
    id: "cyberware:homebrew-oeil",
    revision: 1,
    name: { en: "Œil maison" },
    data: {
      category: "external",
      humanityLoss: { fixed: 4 },
      effects: [{ type: "bonus", target: "skill:perception", value: "2" }],
    },
  }) as EntryOf<"cyberware">;

  it("une arme maison va dans l'inventaire et compte dans les attaques", () => {
    const character = build({ type: "addHomebrew", entry: blade, instanceId: "b" });
    expect(character.inventory).toMatchObject([{ instanceId: "b", ref: { id: blade.id } }]);
    expect(sheetOf(character).weapons[0]?.attack.total).toBe(8);
    // Absente du contenu partagé : elle n'est pas à charger.
    expect(collectRefs(character)).toEqual([]);
  });

  it("un implant maison se pose, avec sa perte d'Humanité et ses effets", () => {
    const character = build({ type: "addHomebrew", entry: eye, instanceId: "e", humanityLoss: 3 });
    const sheet = sheetOf(character);
    expect(sheet.humanity.current.total).toBe(57);
    expect(skill(character, "perception")?.total.total).toBe(10);
    expect(sheet.warnings).toEqual([]);
  });

  it("la modification touche tous les exemplaires, sans changer de type", () => {
    const character = build({ type: "addHomebrew", entry: blade, instanceId: "b" });
    const sharper = { ...blade, data: { ...blade.data, attackBonus: 4 } };
    expect(
      sheetOf(reduce(character, { type: "updateHomebrew", entry: sharper }, STREET)).weapons[0]
        ?.attack.total,
    ).toBe(10);
    const asGear = { ...blade, type: "gear" as const, data: { price: 0 } };
    expect(reduce(character, { type: "updateHomebrew", entry: asGear }, STREET)).toBe(character);
  });

  it("publiée, elle est remplacée par l'entrée du workshop", () => {
    const character = build(
      { type: "addHomebrew", entry: eye, instanceId: "e" },
      { type: "replaceHomebrew", homebrewId: eye.id, ref: ref("cyberware:test-ear") },
    );
    expect(character.homebrew).toEqual([]);
    expect(character.cyberware[0]?.ref).toEqual(ref("cyberware:test-ear"));
  });

  it("disparaît quand son dernier exemplaire est retiré", () => {
    const character = build(
      { type: "addHomebrew", entry: blade, instanceId: "b" },
      { type: "removeItem", instanceId: "b" },
    );
    expect(character.homebrew).toEqual([]);
  });

  it("refuse un identifiant qui n'est pas celui d'une entrée maison", () => {
    const wrong = { ...blade, id: "weapon:lame" };
    expect(build({ type: "addHomebrew", entry: wrong, instanceId: "b" })).toEqual(
      createCharacter(),
    );
  });
});
