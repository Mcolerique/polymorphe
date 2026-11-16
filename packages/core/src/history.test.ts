import { describe, expect, it } from "vitest";
import { canRedo, canUndo, createHistory, record, redo, undo } from "./history.ts";

describe("historique", () => {
  it("annule et rétablit dans l'ordre", () => {
    let history = createHistory("a");
    history = record(history, "b");
    history = record(history, "c");
    expect(history.present).toBe("c");

    history = undo(history);
    expect(history.present).toBe("b");
    history = undo(history);
    expect(history.present).toBe("a");
    expect(canUndo(history)).toBe(false);

    history = redo(history);
    history = redo(history);
    expect(history.present).toBe("c");
    expect(canRedo(history)).toBe(false);
  });

  it("ne fait rien quand il n'y a rien à annuler ou à rétablir", () => {
    const history = createHistory("a");
    expect(undo(history)).toBe(history);
    expect(redo(history)).toBe(history);
  });

  it("oublie les états annulés dès qu'un nouvel état est enregistré", () => {
    let history = record(record(createHistory("a"), "b"), "c");
    history = undo(history);
    history = record(history, "d");
    expect(canRedo(history)).toBe(false);
    expect(undo(history).present).toBe("b");
  });

  it("ignore un état identique au courant", () => {
    const state = { hp: 10 };
    const history = createHistory(state);
    expect(record(history, state)).toBe(history);
  });

  it("oublie les états les plus anciens au-delà de la limite", () => {
    let history = createHistory(0);
    for (let value = 1; value <= 5; value++) history = record(history, value, 3);
    expect(history.past).toEqual([2, 3, 4]);
    expect(history.present).toBe(5);
  });
});
