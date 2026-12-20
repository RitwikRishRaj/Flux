// Starter code, written by the room itself. The room handles one message at a time, so two people opening a new room
// or switching language at the same moment can't both insert a starter (browsers doing it merged into duplicates).
import type * as Y from "yjs";
import { byId, COMPILERS, isEmptyOrStarter } from "../../src/lib/compilers";

export const WEB_STARTERS = {
  html: '<main>\n  <h1>Hello from Flux</h1>\n  <button id="b">Click</button>\n</main>',
  css: "body {\n  font-family: system-ui, sans-serif;\n  padding: 2rem;\n}",
  js: 'document.getElementById("b").onclick = () => alert("Hi");',
};

// Before the first sync of a connection: fill a room that never had its starters. Once per room (meta flags), so code
// someone deleted on purpose isn't brought back. Rooms seeded by browsers before this already have "seeded".
export function seedStarters(doc: Y.Doc) {
  const meta = doc.getMap<unknown>("meta");
  const code = doc.getText("monaco");
  const web = (Object.keys(WEB_STARTERS) as (keyof typeof WEB_STARTERS)[]).map(k => [doc.getText(`web-${k}`), WEB_STARTERS[k]] as const);
  if (meta.get("seeded") && meta.get("webSeeded")) return;
  doc.transact(() => {
    if (!meta.get("seeded")) {
      if (code.length === 0) code.insert(0, byId(String(doc.getMap("roomState").get("compilerId") ?? "python-3.14")).hello);
      meta.set("seeded", true);
    }
    if (!meta.get("webSeeded")) {
      if (web.every(([text]) => text.length === 0)) for (const [text, seed] of web) text.insert(0, seed);
      meta.set("webSeeded", true);
    }
  });
}

// A language switch from someone in the room: the language, who switched, and the new starter when the code is still
// empty or a starter, in one transaction. false for an id the picker doesn't offer.
export function switchLanguage(doc: Y.Doc, id: unknown, by: string): boolean {
  if (typeof id !== "string" || !COMPILERS.some(c => c.id === id)) return false;
  const code = doc.getText("monaco");
  doc.transact(() => {
    const roomState = doc.getMap<unknown>("roomState");
    roomState.set("compilerId", id);
    roomState.set("compilerBy", by);
    if (isEmptyOrStarter(code.toString())) {
      code.delete(0, code.length);
      code.insert(0, byId(id).hello);
    }
  });
  return true;
}
