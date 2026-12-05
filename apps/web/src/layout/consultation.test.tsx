/**
 * Verrou de la consultation : les champs partagés s'affichent en lecture dans
 * une zone verrouillée, et `<Editable>` rend la main pour les valeurs de partie.
 * Rendu côté serveur : pas besoin de navigateur pour lire le HTML produit.
 */
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { Button, CommitInput, CommitNumber, CommitTextArea, Select } from "../ui.tsx";
import { Editable, Lockable } from "./consultation.tsx";

const noop = () => {};

/** Un échantillon des champs partagés, tel qu'une fiche les emploie. */
function Fields() {
  return (
    <>
      <CommitInput aria-label="nom" value="Elarion" onCommit={noop} />
      <CommitNumber aria-label="pv" value={11} onCommit={noop} />
      <CommitTextArea aria-label="notes" value="" onCommit={noop} />
      <Select
        aria-label="livret"
        value="b"
        onChange={noop}
        options={[
          { value: "a", label: "Le Gardien" },
          { value: "b", label: "L'Idole" },
        ]}
      />
      <Button>action</Button>
    </>
  );
}

describe("consultation", () => {
  it("laisse tout modifiable hors d'une zone verrouillée", () => {
    const html = renderToStaticMarkup(
      <Lockable locked={false}>
        <Fields />
      </Lockable>,
    );
    expect(html).not.toContain("readOnly");
    expect(html).not.toContain("readonly");
    expect(html).toContain("<textarea");
    expect(html).toContain("<select");
    expect(html).toContain("action</button>");
  });

  it("affiche les champs en lecture et retire les boutons dans une zone verrouillée", () => {
    const html = renderToStaticMarkup(
      <Lockable locked>
        <Fields />
      </Lockable>,
    );
    // Les champs d'une ligne restent des champs, en lecture seule.
    expect(html.match(/readOnly=""|readonly=""/g)).toHaveLength(2);
    // La zone de texte devient un paragraphe, la liste le libellé choisi.
    expect(html).not.toContain("<textarea");
    expect(html).not.toContain("<select");
    expect(html).toContain("L&#x27;Idole");
    // Les boutons d'action disparaissent.
    expect(html).not.toContain("action</button>");
  });

  it("rend la main dans une zone de partie", () => {
    const html = renderToStaticMarkup(
      <Lockable locked>
        <Editable>
          <Fields />
        </Editable>
      </Lockable>,
    );
    expect(html).not.toMatch(/readonly/i);
    expect(html).toContain("action</button>");
  });
});
