// @vitest-environment node
import { describe, test } from "vitest";
import assert from "node:assert";
import * as Y from "yjs";
import { seedStarters, switchLanguage, WEB_STARTERS } from "./starters";
import { byId } from "../../src/lib/compilers";

describe("starters", () => {
  test("a new room gets its starters once, even when seeded twice", () => {
    const doc = new Y.Doc();
    seedStarters(doc);
    seedStarters(doc);
    assert.strictEqual(doc.getText("monaco").toString(), byId("python-3.14").hello);
    assert.strictEqual(doc.getText("web-html").toString(), WEB_STARTERS.html);
  });

  test("code deleted on purpose stays deleted; a room with code is left alone", () => {
    const doc = new Y.Doc();
    seedStarters(doc);
    doc.getText("monaco").delete(0, doc.getText("monaco").length);
    seedStarters(doc);
    assert.strictEqual(doc.getText("monaco").toString(), "");

    const old = new Y.Doc();
    old.getText("monaco").insert(0, "print(1)");
    old.getText("web-css").insert(0, "a{}");
    seedStarters(old);
    assert.strictEqual(old.getText("monaco").toString(), "print(1)");
    assert.strictEqual(old.getText("web-html").toString(), "");
  });

  test("switching replaces a starter, keeps real code, and two quick switches leave one starter", () => {
    const doc = new Y.Doc();
    seedStarters(doc);
    assert.ok(switchLanguage(doc, "openjdk-25", "Ann"));
    assert.ok(switchLanguage(doc, "go-1.26", "Bo"));
    assert.strictEqual(doc.getText("monaco").toString(), byId("go-1.26").hello);
    assert.strictEqual(doc.getMap("roomState").get("compilerBy"), "Bo");

    doc.getText("monaco").insert(0, "// mine\n");
    switchLanguage(doc, "rust-1.93", "Ann");
    assert.ok(doc.getText("monaco").toString().startsWith("// mine\n"));
    assert.strictEqual(doc.getMap("roomState").get("compilerId"), "rust-1.93");

    assert.strictEqual(switchLanguage(doc, "nope", "Ann"), false);
    assert.strictEqual(switchLanguage(doc, { id: 1 }, "Ann"), false);
  });
});
