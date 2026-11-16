/**
 * Langage de formules.
 *
 * Les effets du contenu (SRD ou workshop) expriment leurs valeurs sous forme de
 * texte : `10 + mod.dex + mod.con`, `max(1, mod.cha)`. Ce module les analyse et
 * les évalue sans jamais exécuter de code : pas d'`eval`, uniquement une
 * grammaire fermée.
 *
 *   expression := terme (("+" | "-") terme)*
 *   terme      := facteur (("*" | "/") facteur)*
 *   facteur    := nombre | variable | fonction "(" arguments ")"
 *               | "(" expression ")" | "-" facteur
 *
 * Fonctions : `min`, `max`, `floor`, `ceil`, `abs` et `step(x, seuil…)`, qui
 * compte les seuils atteints par `x`.
 *
 * Une variable est un nom à points (`mod.cha`, `class.bard.level`). Sa valeur
 * est fournie par le système de jeu au moment de l'évaluation.
 */

/** Fournit la valeur d'une variable, ou `undefined` si elle n'existe pas. */
export type FormulaScope = (name: string) => number | undefined;

/** Erreur d'analyse ou d'évaluation d'une formule. */
export class FormulaError extends Error {
  override name = "FormulaError";
}

/** Longueur maximale d'une formule : garde-fou contre le contenu abusif. */
const MAX_LENGTH = 200;

/** Fonctions utilisables dans une formule. */
const FUNCTIONS: Record<string, (...args: number[]) => number> = {
  min: (...args) => Math.min(...args),
  max: (...args) => Math.max(...args),
  floor: (x = 0) => Math.floor(x),
  ceil: (x = 0) => Math.ceil(x),
  abs: (x = 0) => Math.abs(x),
  // Nombre de seuils atteints : `step(niveau, 3, 6, 12)` vaut 2 au niveau 7.
  // Sert aux progressions par paliers (nombre de rages, dé d'inspiration…).
  step: (x = 0, ...thresholds) => thresholds.filter((threshold) => x >= threshold).length,
};

/** Arbre syntaxique d'une formule. */
type Node =
  | { kind: "number"; value: number }
  | { kind: "variable"; name: string }
  | { kind: "negate"; operand: Node }
  | { kind: "binary"; operator: "+" | "-" | "*" | "/"; left: Node; right: Node }
  | { kind: "call"; name: string; args: Node[] };

type Token =
  | { kind: "number"; value: number }
  | { kind: "name"; value: string }
  | { kind: "symbol"; value: string };

/** Un lexème : nombre, nom à points, ou symbole. Les espaces sont ignorés. */
const TOKEN = /\s*(?:(\d+(?:\.\d+)?)|([A-Za-z_][A-Za-z0-9_]*(?:\.[A-Za-z0-9_]+)*)|([-+*/(),]))/y;

/** Découpe le texte en lexèmes. */
function tokenize(source: string): Token[] {
  const tokens: Token[] = [];
  TOKEN.lastIndex = 0;
  let position = 0;
  while (position < source.length) {
    // Les espaces en fin de formule ne sont suivis d'aucun lexème.
    if (source.slice(position).trim() === "") break;
    TOKEN.lastIndex = position;
    const match = TOKEN.exec(source);
    if (!match) {
      throw new FormulaError(`Caractère inattendu à la position ${position} dans « ${source} »`);
    }
    const [, number, name, symbol] = match;
    if (number !== undefined) tokens.push({ kind: "number", value: Number(number) });
    else if (name !== undefined) tokens.push({ kind: "name", value: name });
    else if (symbol !== undefined) tokens.push({ kind: "symbol", value: symbol });
    position = TOKEN.lastIndex;
  }
  return tokens;
}

/** Analyse les lexèmes par descente récursive et construit l'arbre. */
function parse(source: string): Node {
  if (source.length > MAX_LENGTH) {
    throw new FormulaError(`Formule trop longue (${source.length} caractères)`);
  }
  const tokens = tokenize(source);
  let index = 0;

  const peekSymbol = (): string | undefined => {
    const token = tokens[index];
    return token?.kind === "symbol" ? token.value : undefined;
  };
  const expectSymbol = (symbol: string): void => {
    if (peekSymbol() !== symbol) {
      throw new FormulaError(`« ${symbol} » attendu dans « ${source} »`);
    }
    index++;
  };

  function expression(): Node {
    let left = term();
    for (let op = peekSymbol(); op === "+" || op === "-"; op = peekSymbol()) {
      index++;
      left = { kind: "binary", operator: op, left, right: term() };
    }
    return left;
  }

  function term(): Node {
    let left = factor();
    for (let op = peekSymbol(); op === "*" || op === "/"; op = peekSymbol()) {
      index++;
      left = { kind: "binary", operator: op, left, right: factor() };
    }
    return left;
  }

  function factor(): Node {
    const token = tokens[index];
    if (!token) throw new FormulaError(`Formule incomplète : « ${source} »`);
    index++;

    if (token.kind === "number") return { kind: "number", value: token.value };

    if (token.kind === "name") {
      // Un nom suivi d'une parenthèse est un appel de fonction.
      if (peekSymbol() !== "(") return { kind: "variable", name: token.value };
      if (!(token.value in FUNCTIONS)) {
        throw new FormulaError(`Fonction inconnue « ${token.value} » dans « ${source} »`);
      }
      index++;
      const args: Node[] = [];
      if (peekSymbol() !== ")") {
        args.push(expression());
        while (peekSymbol() === ",") {
          index++;
          args.push(expression());
        }
      }
      expectSymbol(")");
      if (args.length === 0) {
        throw new FormulaError(`« ${token.value} » demande au moins un argument`);
      }
      return { kind: "call", name: token.value, args };
    }

    if (token.value === "-") return { kind: "negate", operand: factor() };
    if (token.value === "(") {
      const inner = expression();
      expectSymbol(")");
      return inner;
    }
    throw new FormulaError(`« ${token.value} » inattendu dans « ${source} »`);
  }

  const tree = expression();
  if (index < tokens.length) {
    throw new FormulaError(`Fin de formule attendue dans « ${source} »`);
  }
  return tree;
}

/** Évalue un arbre avec les variables fournies. */
function evaluateNode(node: Node, scope: FormulaScope): number {
  switch (node.kind) {
    case "number":
      return node.value;
    case "variable": {
      const value = scope(node.name);
      if (value === undefined) throw new FormulaError(`Variable inconnue « ${node.name} »`);
      return value;
    }
    case "negate":
      return -evaluateNode(node.operand, scope);
    case "binary": {
      const left = evaluateNode(node.left, scope);
      const right = evaluateNode(node.right, scope);
      switch (node.operator) {
        case "+":
          return left + right;
        case "-":
          return left - right;
        case "*":
          return left * right;
        case "/":
          if (right === 0) throw new FormulaError("Division par zéro");
          return left / right;
      }
      // Inatteignable : tous les opérateurs sont traités ci-dessus.
      throw new FormulaError("Opérateur inconnu");
    }
    case "call": {
      const fn = FUNCTIONS[node.name];
      if (!fn) throw new FormulaError(`Fonction inconnue « ${node.name} »`);
      return fn(...node.args.map((arg) => evaluateNode(arg, scope)));
    }
  }
}

/** Arbres déjà analysés : une même formule est évaluée à chaque recalcul. */
const cache = new Map<string, Node>();

/**
 * Évalue une formule.
 * @throws FormulaError si la formule est invalide ou lit une variable inconnue.
 */
export function evaluateFormula(source: string, scope: FormulaScope): number {
  let tree = cache.get(source);
  if (!tree) {
    tree = parse(source);
    cache.set(source, tree);
  }
  return evaluateNode(tree, scope);
}

/** Indique si un texte est une formule syntaxiquement valide. */
export function isValidFormula(source: string): boolean {
  try {
    parse(source);
    return true;
  } catch {
    return false;
  }
}
