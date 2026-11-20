/**
 * Extrait des PDF officiels du SRD 5.1 (anglais et français, licence CC-BY-4.0)
 * les textes français que 5e-database ne fournit pas : monstres et objets
 * magiques. Écrit `sources/srd-5.1-fr.json`, versionné, que `convert-srd.ts`
 * utilise ensuite comme traduction de repli.
 *
 * Les blocs français sont rattachés aux entrées anglaises par leurs données
 * chiffrées (monstres : CA, PV, facteur de puissance, caractéristiques ;
 * objets : type, rareté, harmonisation et nombres du texte), jamais par le nom.
 * Un rattachement douteux est ignoré et signalé : l'entrée reste en anglais.
 *
 * Prérequis : `pdftotext` (poppler) et le cache de `srd:fetch`.
 * Usage : pnpm --filter @polymorphe/content srd:extract-fr <SRD anglais.pdf> <SRD français.pdf>
 */
/* eslint-disable @typescript-eslint/no-explicit-any --
   Les fichiers sources de 5e-database sont du JSON externe non typé. */
import { execFileSync } from "node:child_process";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";

type Raw = Record<string, any>;

const [englishPdf, frenchPdf] = process.argv.slice(2);
if (!englishPdf || !frenchPdf) {
  throw new Error("Usage : srd:extract-fr <SRD anglais.pdf> <SRD français.pdf>");
}

const CACHE = new URL("../.cache/5e-database/en/", import.meta.url);
const OUTPUT = new URL("../sources/srd-5.1-fr.json", import.meta.url);

const english = (file: string): Raw[] =>
  JSON.parse(readFileSync(new URL(`${file}.json`, CACHE), "utf8"));

// ─── Lecture des PDF ─────────────────────────────────────────────────────────

/** Lignes de pied de page et de titre courant, à retirer. */
const NOISE = [
  /^Interdit à la revente/,
  /^ce document pour votre strict usage personnel/,
  /^Document de Référence du Système/,
  /^System Reference Document/,
  /^Not for resale/,
  /^\d{1,3}$/,
];

/**
 * Texte d'un PDF dans l'ordre de lecture : chaque page est lue colonne par
 * colonne (deux colonnes sur une page Letter de 612 points).
 */
function readColumns(pdf: string): string[] {
  const info = execFileSync("pdfinfo", [pdf], { encoding: "utf8" });
  const pages = Number(/^Pages:\s+(\d+)/m.exec(info)?.[1] ?? 0);
  const lines: string[] = [];
  for (let page = 1; page <= pages; page++) {
    for (const x of [0, 306]) {
      const text = execFileSync(
        "pdftotext",
        [
          "-f",
          `${page}`,
          "-l",
          `${page}`,
          "-x",
          `${x}`,
          "-y",
          "30",
          "-W",
          "306",
          "-H",
          "720",
          pdf,
          "-",
        ],
        { encoding: "utf8" },
      );
      for (const line of text.split("\n")) {
        const trimmed = line.replaceAll("\f", "").trim();
        if (trimmed && !NOISE.some((pattern) => pattern.test(trimmed))) lines.push(trimmed);
      }
    }
  }
  return lines;
}

// ─── Découpage en paragraphes nommés ─────────────────────────────────────────

/** Paragraphe nommé : un nom et un ou plusieurs paragraphes de texte. */
type Named = { name: string; paras: string[] };

/** Texte d'un paragraphe nommé, paragraphes séparés par une ligne vide. */
const textOf = (item: Named): string => item.paras.join("\n\n");

/** Fin de phrase : un paragraphe peut commencer à la ligne suivante. */
const SENTENCE_END = /[.!?)»:]$/;
/**
 * Début de paragraphe nommé : « Nom. Texte… » ou « Nom (3/jour). Texte… ».
 * Un nom commence par une lettre et ne contient ni virgule ni deux-points hors
 * parenthèses : « Touché : 10 (3d6) dégâts… » est une phrase, pas un nom.
 */
const NAMED_START = /^([A-ZÀ-ÖØ-Þ](?:[^.:,(]|\([^)]*\)){0,80}?)\.\s+(\S.*)$/u;

/** Intertitre : ligne courte, sans ponctuation finale ni deux-points (une ligne de liste de sorts en a). */
const isHeading = (line: string) =>
  line.length <= 40 && !SENTENCE_END.test(line) && !line.includes(":");

/** Joint des lignes coupées en fin de colonne, sans couper les mots composés. */
function joinLines(lines: string[]): string {
  return lines
    .reduce((text, line) => {
      if (!text) return line;
      if (text.endsWith("-") && /^[a-zà-ÿ]/.test(line)) return text.slice(0, -1) + line;
      return `${text} ${line}`;
    }, "")
    .replaceAll(/\s+/g, " ")
    .trim();
}

/** Découpe des lignes en paragraphes nommés (capacités, actions). */
function namedParagraphs(lines: string[]): Named[] {
  const items: { name: string; lines: string[] }[] = [];
  let previous = "";
  for (const line of lines) {
    const match = NAMED_START.exec(line);
    const startsNew = match && (items.length === 0 || SENTENCE_END.test(previous));
    if (startsNew && match[1] && match[2]) items.push({ name: match[1], lines: [match[2]] });
    else items.at(-1)?.lines.push(line);
    previous = line;
  }
  return items.map((item) => {
    // Retire en fin de paragraphe les intertitres.
    const kept = [...item.lines];
    while (kept.length > 1 && isHeading(kept.at(-1) ?? "")) kept.pop();
    // Les retours à la ligne du PDF ne marquent pas les paragraphes : un seul bloc.
    return { name: item.name, paras: [joinLines(kept)] };
  });
}

// ─── Monstres ────────────────────────────────────────────────────────────────

type MonsterBlock = {
  name: string;
  key: string;
  traits: Named[];
  actions: Named[];
  reactions: Named[];
  legendaryActions: Named[];
};

/** Clé de rattachement : CA, PV, facteur de puissance et caractéristiques. */
function monsterKey(ac: number, hp: number, challenge: number, abilities: number[]): string {
  return [ac, hp, challenge, ...abilities].join("|");
}

/** Facteur de puissance écrit (`1/4`) en nombre. */
function challengeValue(text: string): number {
  const [numerator = "0", denominator] = text.split("/");
  return denominator ? Number(numerator) / Number(denominator) : Number(numerator);
}

/** Libellés propres à chaque langue. */
type Labels = {
  typeLine: RegExp;
  armorClass: RegExp;
  hitPoints: RegExp;
  challenge: RegExp;
  actions: RegExp;
  reactions: RegExp;
  legendary: RegExp;
};

const FRENCH: Labels = {
  typeLine: /^.+ de taille (TP|P|M|G|TG|Gig)\b.*,/,
  armorClass: /^Classe d[’']armure (\d+)/,
  hitPoints: /^Points de vie (\d+)/,
  challenge: /^Facteur de puissance (\d+(?:\/\d+)?)/,
  actions: /^Actions$/,
  reactions: /^Réactions?$/,
  legendary: /^Actions légendaires$/,
};

/** Repère les blocs de statistiques d'un texte en ordre de lecture. */
function parseMonsters(lines: string[], labels: Labels): MonsterBlock[] {
  // Une ligne de type n'ouvre un bloc que si la CA la suit : « … de taille M ou
  // inférieure, … » peut apparaître dans le texte d'une action.
  // La ligne de type peut se poursuivre sur la ligne suivante (« chaotique / mauvais »).
  const starts = lines.flatMap((line, index) =>
    labels.typeLine.test(line) &&
    [1, 2].some((offset) => labels.armorClass.test(lines[index + offset] ?? ""))
      ? [index - 1]
      : [],
  );
  return starts.flatMap((start, n) => {
    const end = starts[n + 1] ?? lines.length;
    const block = lines.slice(start, end);
    const find = (pattern: RegExp) => block.map((line) => pattern.exec(line)).find(Boolean);
    const ac = find(labels.armorClass);
    const hp = find(labels.hitPoints);
    const cr = find(labels.challenge);
    if (!ac || !hp || !cr) return [];
    // Les six caractéristiques : « 21 (+5) » dans l'ordre FOR, DEX, CON, INT, SAG, CHA.
    const scores = [...block.join(" ").matchAll(/(\d{1,2}) \([+−–-]\d{1,2}\)/g)]
      .slice(0, 6)
      .map((match) => Number(match[1]));
    if (scores.length < 6) return [];
    const crIndex = block.findIndex((line) => labels.challenge.test(line));
    const body = block.slice(crIndex + 1);
    const at = (pattern: RegExp) => body.findIndex((line) => pattern.test(line));
    const actionsAt = at(labels.actions);
    const reactionsAt = at(labels.reactions);
    const legendaryAt = at(labels.legendary);
    const bounds = [actionsAt, reactionsAt, legendaryAt, body.length].filter((i) => i >= 0);
    const section = (from: number) =>
      from < 0 ? [] : body.slice(from + 1, Math.min(...bounds.filter((i) => i > from)));
    // Les actions légendaires commencent par un paragraphe d'introduction sans nom.
    const legendary = section(legendaryAt);
    const firstNamed = legendary.findIndex((line) => NAMED_START.test(line));
    return [
      {
        name: block[0] ?? "",
        key: monsterKey(Number(ac[1]), Number(hp[1]), challengeValue(cr[1] ?? "0"), scores),
        traits: namedParagraphs(body.slice(0, Math.min(...bounds))),
        actions: namedParagraphs(section(actionsAt)),
        reactions: namedParagraphs(section(reactionsAt)),
        legendaryActions: namedParagraphs(firstNamed < 0 ? [] : legendary.slice(firstNamed)),
      },
    ];
  });
}

// ─── Objets magiques ─────────────────────────────────────────────────────────

type ItemBlock = { name: string; header: string; desc: string; signature: string };

/**
 * Nombres d'un texte (bonus, dés, DD, charges) : ils ne dépendent pas de la
 * langue. Les distances et les poids, convertis d'une langue à l'autre, sont
 * écartés.
 */
function numbers(text: string): string[] {
  const units = /^\s*(feet|foot|ft|mètres?|m\b|km|miles?|kilomètres?|pounds|lb|kg|kilos?|livres?)/i;
  return [...text.matchAll(/[+−-]?\d+(?:d\d+)?/g)]
    .filter((match) => !units.test(text.slice((match.index ?? 0) + match[0].length)))
    .map((match) => match[0].replace("−", "-"));
}

/** Ressemblance de deux listes de nombres, de 0 à 1. */
function similarity(a: string[], b: string[]): number {
  if (a.length === 0 && b.length === 0) return 0.5;
  const rest = [...b];
  let shared = 0;
  for (const value of a) {
    const index = rest.indexOf(value);
    if (index >= 0) {
      shared++;
      rest.splice(index, 1);
    }
  }
  return shared / Math.max(a.length, b.length);
}

/**
 * Rattache des paragraphes français à des paragraphes anglais. L'ordre peut
 * différer d'une langue à l'autre (« Griffe » avant « Morsure ») : chaque
 * paragraphe anglais reçoit le paragraphe français dont les nombres concordent
 * le mieux. Le français peut en avoir davantage (sous-options d'un souffle) :
 * ceux qui restent rejoignent le paragraphe français qui les précède.
 * Renvoie `undefined` si le français en a moins.
 */
function align(englishItems: Named[], frenchItems: Named[]): Named[] | undefined {
  const k = englishItems.length;
  const n = frenchItems.length;
  if (n < k) return undefined;
  const enNumbers = englishItems.map((item) => numbers(`${item.name} ${textOf(item)}`));
  const frNumbers = frenchItems.map((item) => numbers(`${item.name} ${textOf(item)}`));
  const pairs: { i: number; j: number; score: number }[] = [];
  for (let i = 0; i < k; i++) {
    for (let j = 0; j < n; j++) {
      // À ressemblance égale, l'ordre d'origine départage.
      const order = 1 - Math.abs(i / Math.max(k, 1) - j / Math.max(n, 1));
      pairs.push({
        i,
        j,
        score: similarity(enNumbers[i] ?? [], frNumbers[j] ?? []) + 0.05 * order,
      });
    }
  }
  pairs.sort((a, b) => b.score - a.score);
  const frenchFor = new Map<number, number>();
  const taken = new Set<number>();
  for (const pair of pairs) {
    if (frenchFor.has(pair.i) || taken.has(pair.j)) continue;
    frenchFor.set(pair.i, pair.j);
    taken.add(pair.j);
  }
  // Paragraphes français restants : rattachés au paragraphe retenu qui les précède.
  const extras = new Map<number, Named[]>();
  let owner = -1;
  for (let j = 0; j < n; j++) {
    if (taken.has(j)) owner = j;
    else if (owner >= 0) extras.set(owner, [...(extras.get(owner) ?? []), frenchItems[j] as Named]);
  }
  return englishItems.map((_, i) => {
    const j = frenchFor.get(i) ?? 0;
    const base = frenchItems[j] as Named;
    return {
      name: base.name,
      paras: [
        ...base.paras,
        ...(extras.get(j) ?? []).flatMap((item) => [
          `${item.name}. ${item.paras[0] ?? ""}`,
          ...item.paras.slice(1),
        ]),
      ],
    };
  });
}

/** Rareté normalisée d'une ligne d'en-tête, dans l'une ou l'autre langue. */
const RARITIES: [RegExp, string][] = [
  [/very rare|très rare/i, "very-rare"],
  [/uncommon|peu commun/i, "uncommon"],
  [/legendary|légendaire/i, "legendary"],
  [/artifact|artefact/i, "artifact"],
  [/rarity varies|rareté variable/i, "varies"],
  [/rare/i, "rare"],
  [/common|commun/i, "common"],
];

/** Catégorie d'objet de la ligne d'en-tête, dans l'une ou l'autre langue. */
const KINDS: [RegExp, string][] = [
  [/^(Armor|Armure)/, "armor"],
  [/^(Weapon|Arme)/, "weapon"],
  [/^(Wondrous|Objet merveilleux)/, "wondrous"],
  [/^Potion/, "potion"],
  [/^(Ring|Anneau)/, "ring"],
  [/^(Rod|Sceptre)/, "rod"],
  [/^(Scroll|Parchemin)/, "scroll"],
  [/^(Staff|Bâton)/, "staff"],
  [/^(Wand|Baguette)/, "wand"],
];

/** Groupe d'un objet : catégorie, rareté et harmonisation, identiques d'une langue à l'autre. */
function itemSignature(header: string): string {
  const kind = KINDS.find(([pattern]) => pattern.test(header))?.[1] ?? "?";
  const rarity = RARITIES.find(([pattern]) => pattern.test(header))?.[1] ?? "?";
  const attunement = /attunement|harmonisation/i.test(header) ? "A" : "-";
  return `${kind}|${rarity}|${attunement}`;
}

/**
 * Repères communs aux deux langues : caractéristiques, types de dégâts,
 * familles de créatures. Ils départagent des textes aux nombres identiques
 * (les manuels et traités, les anneaux de résistance…).
 */
const CONCEPTS: [string, RegExp][] = [
  ["str", /\b(Strength|Force)\b/],
  ["dex", /\b(Dexterity|Dextérité)\b/],
  ["con", /\bConstitution\b/],
  ["int", /\bIntelligence\b/],
  ["wis", /\b(Wisdom|Sagesse)\b/],
  ["cha", /\b(Charisma|Charisme)\b/],
  ["acid", /\b(acid|acide)\b/i],
  ["cold", /\b(cold|froid)\b/i],
  ["fire", /\b(fire|feu)\b/i],
  ["lightning", /\b(lightning|foudre)\b/i],
  ["necrotic", /\b(necrotic|nécrotiques?)\b/i],
  ["poison", /\bpoison\b/i],
  ["psychic", /\b(psychic|psychiques?)\b/i],
  ["radiant", /\b(radiant|radiants?)\b/i],
  ["thunder", /\b(thunder|tonnerre)\b/i],
  ["dragon", /\bdragons?\b/i],
  ["giant", /\b(giants?|géants?)\b/i],
  ["undead", /\b(undead|morts-vivants?)\b/i],
  ["fiend", /\b(fiends?|fiélons?)\b/i],
  ["elemental", /\b(elementals?|élémentaires?)\b/i],
  ["invisible", /\binvisib/i],
  ["fly", /\b(flying|fly|vol|voler)\b/i],
  ["water", /\b(water|eau)\b/i],
];

/** Nombres et repères d'un texte, comparables d'une langue à l'autre. */
function markers(text: string): string[] {
  return [
    ...numbers(text),
    ...CONCEPTS.filter(([, pattern]) => pattern.test(text)).map(([key]) => key),
  ];
}

/** Repère les objets magiques : un nom, puis une ligne « type, rareté ». */
function parseItems(lines: string[], header: RegExp, from: number): ItemBlock[] {
  const starts: number[] = [];
  for (let index = from + 1; index < lines.length; index++) {
    if (header.test(lines[index] ?? "")) starts.push(index - 1);
  }
  return starts.map((start, n) => {
    const end = (starts[n + 1] ?? lines.length) - 0;
    const head = lines[start + 1] ?? "";
    const body = lines.slice(start + 2, end);
    // Retire les intertitres de fin (titre de section suivante).
    while (body.length > 1 && !SENTENCE_END.test(body.at(-1) ?? "")) body.pop();
    const desc = joinLines(body);
    // Un nom long peut commencer sur la ligne précédente (« Encensoir de contrôle… / de l’air »).
    const before = lines[start - 1] ?? "";
    const own = lines[start] ?? "";
    const name =
      /^[a-zà-ÿ]/.test(own) && before.length < 50 && !SENTENCE_END.test(before)
        ? `${before} ${own}`
        : own;
    return { name, header: head, desc, signature: itemSignature(head) };
  });
}

// ─── Rattachement ────────────────────────────────────────────────────────────

/**
 * Contrôle un paragraphe français rattaché à un paragraphe anglais. Le texte
 * qui suit un bloc dans le PDF (présentation de la créature, intertitre) se
 * colle à la fin du dernier paragraphe : tant que le français reste bien plus
 * long que l'anglais, on retire des phrases à la fin. Une traduction dont les
 * nombres ne concordent pas est écartée (`null`).
 */
function checked(
  english: Named,
  french: Named,
  monster: string,
): { name: string; desc: string } | null {
  const enText = textOf(english);
  const enNumbers = numbers(enText);
  // Phrases : un point suivi d'une majuscule.
  const sentences = textOf(french).split(/(?<=[.!?»])\s+(?=[A-ZÀ-Ý])/);
  const tooLong = () => sentences.join(" ").length > 1.5 * enText.length + 60;
  while (sentences.length > 1 && tooLong()) sentences.pop();
  const desc = sentences.join(" ");
  if (enNumbers.length >= 2 && similarity(enNumbers, numbers(desc)) < 0.5) {
    report.push(
      `monstre ${monster} : « ${english.name} » écarté (nombres différents) ${enNumbers.join(",")} / ${numbers(desc).join(",")} / ${french.name}`,
    );
    return null;
  }
  if (tooLong()) {
    report.push(`monstre ${monster} : « ${english.name} » écarté (texte en trop)`);
    return null;
  }
  return { name: french.name, desc };
}

const report: string[] = [];
const enLines = readColumns(englishPdf);
const frLines = readColumns(frenchPdf);

// Monstres : bloc français ↔ bloc anglais du PDF ↔ entrée de 5e-database, par la clé.
const frMonsters = new Map<string, MonsterBlock[]>();
for (const block of parseMonsters(frLines, FRENCH)) {
  frMonsters.set(block.key, [...(frMonsters.get(block.key) ?? []), block]);
}

// Diagnostic : SRD_DEBUG=<début de nom français> affiche les clés des blocs trouvés.
const debug = process.env.SRD_DEBUG;
if (debug) {
  for (const blocks of frMonsters.values()) {
    for (const block of blocks.filter((b) => b.name.startsWith(debug) || b.key.startsWith(debug))) {
      console.log(`${block.name} → ${block.key}`);
    }
  }
}

const monsters: Record<string, Raw> = {};
for (const monster of english("Monsters")) {
  const key = monsterKey(
    monster.armor_class?.[0]?.value ?? 10,
    monster.hit_points,
    monster.challenge_rating,
    [
      monster.strength,
      monster.dexterity,
      monster.constitution,
      monster.intelligence,
      monster.wisdom,
      monster.charisma,
    ],
  );
  // Replis : 5e-database diffère parfois du PDF sur la CA ou les PV (basilic,
  // fanatique de secte) ; on compare alors le reste des données.
  const without = (k: string, fields: number[]) =>
    k
      .split("|")
      .filter((_, index) => !fields.includes(index))
      .join("|");
  const all = [...frMonsters.values()].flat();
  let candidates = frMonsters.get(key) ?? [];
  for (const ignored of [[0], [0, 1]]) {
    if (candidates.length > 0) break;
    candidates = all.filter((block) => without(block.key, ignored) === without(key, ignored));
  }
  // Un même bloc peut figurer deux fois dans le PDF (cervidé géant) : un seul suffit.
  candidates = candidates.filter(
    (block, index) => candidates.findIndex((other) => other.name === block.name) === index,
  );
  if (candidates.length !== 1) {
    report.push(`monstre ${monster.index} : ${candidates.length} bloc(s) français`);
    continue;
  }
  const block = candidates[0] as MonsterBlock;
  const entry: Raw = { name: block.name };
  // Une section n'est reprise que si elle a autant de paragraphes qu'en anglais.
  for (const [field, source] of [
    ["traits", "special_abilities"],
    ["actions", "actions"],
    ["reactions", "reactions"],
    ["legendaryActions", "legendary_actions"],
  ] as const) {
    const expected: Named[] = (monster[source] ?? []).map((item: Raw) => ({
      name: item.name,
      paras: String(Array.isArray(item.desc) ? item.desc.join("\n") : (item.desc ?? "")).split(
        "\n",
      ),
    }));
    if (expected.length === 0) continue;
    const aligned = align(expected, block[field]);
    if (aligned) {
      entry[field] = aligned.map((french, index) =>
        checked(expected[index] as Named, french, monster.index),
      );
    } else {
      report.push(
        `monstre ${monster.index} : ${field} ${block[field].length} au lieu de ${expected.length}`,
      );
    }
  }
  monsters[monster.index] = entry;
}

// Objets magiques : objets du PDF anglais ↔ 5e-database par le nom, puis
// objets français ↔ anglais par la signature.
const enStart = enLines.findIndex((line) => line === "Magic Items A-Z");
const frStart = frLines.lastIndexOf("Objets magiques");
const enItems = parseItems(
  enLines,
  /^(Armor|Weapon|Wondrous item|Potion|Ring|Rod|Scroll|Staff|Wand) ?[(,]/,
  Math.max(enStart, 0),
);
const frItems = parseItems(
  frLines,
  /^(Armure|Arme|Objet merveilleux|Potion|Anneau|Sceptre|Parchemin|Bâton|Baguette) ?[(,]/,
  Math.max(frStart, 0),
);
const normalize = (name: string) =>
  name
    .toLowerCase()
    .replaceAll(/[^a-z0-9]+/g, " ")
    .trim();
const enByName = new Map(enItems.map((item) => [normalize(item.name), item]));

/**
 * Appariement anglais ↔ français dans un même groupe (rareté, harmonisation) :
 * les paires dont les nombres concordent le mieux d'abord, chaque objet
 * français ne servant qu'une fois. Une paire trop peu ressemblante est écartée.
 */
const pairs: { en: ItemBlock; fr: ItemBlock; score: number }[] = [];
for (const en of enItems) {
  const enMarkers = markers(en.desc);
  for (const fr of frItems) {
    if (fr.signature !== en.signature) continue;
    // La longueur relative (le français est un peu plus long) départage le reste.
    const ratio = fr.desc.length / Math.max(en.desc.length, 1);
    const length = Math.max(0, 1 - Math.abs(ratio - 1.15));
    pairs.push({ en, fr, score: similarity(enMarkers, markers(fr.desc)) + 0.3 * length });
  }
}

/**
 * Une paire n'est retenue que si chacun est le meilleur choix de l'autre, avec
 * une avance nette sur le suivant : mieux vaut laisser un objet en anglais que
 * lui donner le texte d'un autre.
 */
const bestFor = (list: typeof pairs) => {
  const sorted = [...list].sort((a, b) => b.score - a.score);
  const [first, second] = sorted;
  return first && (!second || first.score - second.score >= 0.08) ? first : undefined;
};
const frenchOf = new Map<ItemBlock, ItemBlock>();
for (const en of enItems) {
  const best = bestFor(pairs.filter((pair) => pair.en === en));
  if (!best || best.score < 0.6) continue;
  const reverse = bestFor(pairs.filter((pair) => pair.fr === best.fr));
  if (reverse?.en === en) frenchOf.set(en, best.fr);
}

/**
 * Objets que l'appariement automatique ne tranche pas sans risque : nom
 * français exact de l'objet dans le PDF.
 */
const FRENCH_ITEM_NAMES: Record<string, string> = {
  "adamantine-armor": "Armure d’adamantium",
  ammunition: "Munitions +1, +2 ou +3",
  "amulet-of-proof-against-detection-and-location": "Amulette d’antidétection",
  armor: "Armure +1, +2 ou +3",
  "armor-of-invulnerability": "Armure d’invulnérabilité",
  "armor-of-vulnerability": "Armure de vulnérabilité",
  "bag-of-holding": "Sac sans fond",
  "bag-of-tricks": "Sac à malices",
  "boots-of-elvenkind": "Bottes elfiques",
  "boots-of-levitation": "Bottes de lévitation",
  "boots-of-striding-and-springing": "Bottes de sept lieues",
  "boots-of-the-winterlands": "Bottes des terres gelées",
  "bowl-of-commanding-water-elementals": "Jatte de contrôle des élémentaires de l’eau",
  "bracers-of-archery": "Bracelets d’archer",
  "brooch-of-shielding": "Broche de défense",
  "broom-of-flying": "Balai volant",
  "chime-of-opening": "Carillon d’ouverture",
  "circlet-of-blasting": "Diadème de destruction",
  "cloak-of-elvenkind": "Cape elfique",
  "cloak-of-protection": "Cape de protection",
  "cloak-of-the-manta-ray": "Cape de la raie manta",
  "decanter-of-endless-water": "Carafe intarissable",
  "deck-of-illusions": "Tarot fantasmagorique",
  defender: "Gardienne",
  "dust-of-disappearance": "Poussière de disparition",
  "dust-of-dryness": "Poudre dessiccative",
  "dust-of-sneezing-and-choking": "Poudre à éternuer",
  "dwarven-thrower": "Marteau de lancer nain",
  "efficient-quiver": "Carquois efficace",
  "elemental-gem": "Gemme élémentaire",
  "eversmoking-bottle": "Urne fumigène",
  "eyes-of-charming": "Regard charmeur",
  "eyes-of-minute-seeing": "Lentilles de netteté",
  "eyes-of-the-eagle": "Yeux de lynx",
  "figurine-of-wondrous-power": "Figurine merveilleuse",
  "folding-boat": "Bateau pliable",
  "gauntlets-of-ogre-power": "Gantelets de puissance d’ogre",
  "gem-of-brightness": "Gemme d’illumination",
  "glamoured-studded-leather-armor": "Armure de cuir clouté enchantée",
  "gloves-of-missile-snaring": "Gants piégeurs de projectiles",
  "gloves-of-swimming-and-climbing": "Gants de nage et d’escalade",
  "goggles-of-night": "Lunettes du nyctalope",
  "hat-of-disguise": "Chapeau de déguisement",
  "headband-of-intellect": "Bandeau d’intelligence",
  "helm-of-comprehending-languages": "Heaume de compréhension des langues",
  "helm-of-telepathy": "Heaume de télépathie",
  "immovable-rod": "Sceptre inamovible",
  "javelin-of-lightning": "Javeline de foudre",
  "lantern-of-revealing": "Lanterne de révélation",
  "luck-blade": "Lame porte-bonheur",
  "mantle-of-spell-resistance": "Manteau de résistance aux sorts",
  "manual-of-quickness-of-action": "Manuel de vivacité",
  "medallion-of-thoughts": "Médaillon des pensées",
  "mithral-armor": "Armure de mithral",
  "necklace-of-adaptation": "Collier d’adaptation",
  "oil-of-slipperiness": "Huile d’insaisissabilité",
  "pearl-of-power": "Perle de thaumaturgie",
  "periapt-of-health": "Amulette de bonne santé",
  "periapt-of-wound-closure": "Amulette de cicatrisation",
  "philter-of-love": "Philtre d’amour",
  "pipes-of-haunting": "Flûte terrifiante",
  "pipes-of-the-sewers": "Flûte des égouts",
  "plate-armor-of-etherealness": "Harnois éthéré",
  "potion-of-animal-friendship": "Potion d’amitié avec les animaux",
  "potion-of-climbing": "Potion d’escalade",
  "potion-of-growth": "Potion d’agrandissement",
  "potion-of-heroism": "Potion d’héroïsme",
  "potion-of-poison": "Potion toxique",
  "potion-of-resistance": "Potion de résistance",
  "potion-of-water-breathing": "Potion de respiration aquatique",
  "restorative-ointment": "Baume revigorant",
  "ring-of-free-action": "Anneau d’action libre",
  "ring-of-jumping": "Anneau de saut",
  "ring-of-mind-shielding": "Anneau de barrière mentale",
  "ring-of-resistance": "Anneau de résistance",
  "ring-of-swimming": "Anneau de nage",
  "ring-of-warmth": "Anneau de chaleur constante",
  "ring-of-water-walking": "Anneau de marche sur l’eau",
  "robe-of-useful-items": "Robe de camelot",
  "rope-of-climbing": "Corde d’ascension",
  "shield-of-missile-attraction": "Bouclier d’attraction des projectiles",
  "slippers-of-spider-climbing": "Chaussons de l’araignée",
  "staff-of-the-python": "Bâton du python",
  "stone-of-good-luck-luckstone": "Pierre porte-bonheur",
  "trident-of-fish-command": "Trident de domination aquatique",
  "universal-solvent": "Solvant universel",
  "wand-of-fireballs": "Baguette de boules de feu",
  "wand-of-lightning-bolts": "Baguette d’éclairs",
  "wand-of-magic-detection": "Baguette de détection de la magie",
  "wand-of-magic-missiles": "Baguette de projectiles magiques",
  "wand-of-secrets": "Baguette des secrets",
  "wand-of-the-war-mage": "Baguette du mage de guerre +1, +2 ou +3",
  "wand-of-web": "Baguette des toiles",
  weapon: "Arme +1, +2 ou +3",
  "wind-fan": "Éventail enchanté",
  "winged-boots": "Bottes ailées",
  "wings-of-flying": "Cape de vol",
  "orb-of-dragonkind": "L’orbe des dragons",
};
/** Objets dont le nom français tient sur deux lignes : fin du nom seulement. */
const FRENCH_ITEM_ENDINGS: Record<string, string> = {
  "censer-of-controlling-air-elementals": "élémentaires de l’air",
  "stone-of-controlling-earth-elementals": "élémentaires de la terre",
};

const magicItems: Record<string, Raw> = {};
const sources = english("Magic-Items");
for (const item of sources.filter((source) => !source.variant)) {
  const pdfItem = enByName.get(normalize(item.name));
  const named = FRENCH_ITEM_NAMES[item.index];
  const ending = FRENCH_ITEM_ENDINGS[item.index];
  const french = named
    ? frItems.find((fr) => fr.name === named)
    : ending
      ? frItems.find((fr) => fr.name.endsWith(ending))
      : pdfItem
        ? frenchOf.get(pdfItem)
        : undefined;
  if (!french) {
    report.push(
      `objet ${item.index} : ${pdfItem ? "aucun rattachement sûr" : "absent du PDF anglais"}`,
    );
    continue;
  }
  magicItems[item.index] = { name: french.name, header: french.header, desc: french.desc };
}

/**
 * Aptitudes de classe que la traduction de 5e-database n'a pas : identifiant
 * source et titre français. Le texte est le paragraphe qui suit le titre,
 * jusqu'au titre suivant (ligne courte sans ponctuation finale).
 */
const MISSING_FEATURES: Record<string, string> = { "peerless-skill": "Compétence hors pair" };

const features: Record<string, Raw> = {};
for (const [index, title] of Object.entries(MISSING_FEATURES)) {
  const start = frLines.indexOf(title);
  if (start < 0) {
    report.push(`aptitude ${index} : titre introuvable`);
    continue;
  }
  const body: string[] = [];
  for (const line of frLines.slice(start + 1)) {
    const isHeading = line.length <= 40 && !SENTENCE_END.test(line) && /^[A-ZÀ-Ý]/.test(line);
    if (isHeading && SENTENCE_END.test(body.at(-1) ?? "")) break;
    body.push(line);
  }
  features[index] = { name: title, desc: joinLines(body) };
}

mkdirSync(new URL("./", OUTPUT), { recursive: true });
writeFileSync(OUTPUT, `${JSON.stringify({ monsters, magicItems, features }, null, 1)}\n`);
console.log(
  `${Object.keys(monsters).length} monstres, ${Object.keys(magicItems).length} objets magiques`,
);
console.log(`${report.length} rattachements ignorés :\n${report.join("\n")}`);

// Diagnostic : SRD_LIST=1 affiche les objets restés sans rattachement.
if (process.env.SRD_LIST) {
  const usedFr = new Set(Object.values(magicItems).map((item) => item.name));
  console.log(
    "EN:",
    sources
      .filter((s) => !s.variant && !magicItems[s.index])
      .map((s) => s.index)
      .join(" | "),
  );
  console.log(
    "FR:",
    frItems
      .filter((item) => !usedFr.has(item.name))
      .map((item) => item.name)
      .join(" | "),
  );
}
