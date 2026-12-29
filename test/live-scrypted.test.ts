import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { after, describe, it } from "node:test";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";
import { provideBuffer } from "../src/live/byte-buffer.ts";

const root = fileURLToPath(new URL("..", import.meta.url));

describe("lucent-card build with the Scrypted part", () => {
  let dir: string | undefined;
  after(async () => {
    if (dir) await rm(dir, { recursive: true, force: true });
  });

  it("bundles it for a browser without extra flags", async () => {
    await mkdir(join(root, "tmp"), { recursive: true });
    dir = await mkdtemp(join(root, "tmp", "live-"));
    const entry = join(dir, "scrypted.ts");
    const outfile = join(dir, "card-scrypted.js");
    await writeFile(entry, `export { openScrypted } from "../../src/live/scrypted.ts";\n`);
    // The command fails when a Node module cannot be resolved.
    await promisify(execFile)(process.execPath, [join(root, "bin", "lucent-card.mjs"), "build", entry, outfile]);
    const code = await readFile(outfile, "utf8");
    assert.match(code, /openScrypted/);
    assert.doesNotMatch(code, /process\.arch|Dynamic require of/);
  });
});

describe("the Buffer given to a page without one", () => {
  const scope: { Buffer?: unknown } = {};
  provideBuffer(scope);
  const Given = scope.Buffer as { from(source: string | ArrayBuffer | number[], encoding?: string): { toString(encoding?: string): string; constructor: unknown }; isBuffer(value: unknown): boolean };

  it("converts like Node's for the bytes a viewer sends and receives", () => {
    const bytes = [0, 1, 127, 128, 255];
    for (const source of ["héllo", Buffer.from(bytes).toString("base64")]) {
      const encoding = source === "héllo" ? "utf8" : "base64";
      assert.equal(Given.from(source, encoding).toString("base64"), Buffer.from(source, encoding).toString("base64"));
    }
    assert.equal(Given.from(new Uint8Array(bytes).buffer).toString("base64"), Buffer.from(bytes).toString("base64"));
  });

  it("is the constructor of what it makes (the RPC serialiser finds it by that)", () => {
    const made = Given.from("a");
    assert.equal(made.constructor, Given);
    assert.equal(Given.isBuffer(made), true);
    assert.equal(Given.isBuffer(new Uint8Array(1)), false);
  });

  it("leaves a Buffer the page already has", () => {
    const own = function Buffer() {};
    const page = { Buffer: own };
    provideBuffer(page);
    assert.equal(page.Buffer, own);
  });
});
