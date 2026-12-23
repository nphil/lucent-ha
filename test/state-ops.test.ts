import assert from "node:assert/strict";
import { afterEach, beforeEach, describe, it, mock } from "node:test";
import { Ops } from "../src/state/ops.ts";

function deferred<T = void>() {
  let resolve!: (value: T) => void;
  let reject!: (error: unknown) => void;
  const promise = new Promise<T>((ok, fail) => {
    resolve = ok;
    reject = fail;
  });
  return { promise, resolve, reject };
}

describe("Ops", () => {
  let changes = 0;
  const make = () => new Ops({ changed: () => changes++ });
  beforeEach(() => {
    changes = 0;
    mock.timers.enable({ apis: ["setTimeout"] });
  });
  afterEach(() => mock.timers.reset());

  it("shows the asked value at once and settles on success without an echo", async () => {
    const ops = make();
    const work = deferred<string>();
    const run = ops.run("lock", true, () => work.promise);
    assert.equal(ops.shown("lock", false), true);
    assert.equal(ops.busy("lock"), true);
    assert.equal(ops.pending("lock"), true);
    work.resolve("done");
    assert.equal(await run, "done");
    assert.equal(ops.pending("lock"), false);
    assert.equal(ops.shown("lock", false), false);
    assert.equal(changes, 2);
  });

  it("waits for the echo and settles when the state says so", async () => {
    const ops = make();
    let state = "off";
    await ops.run("lock", "on", async () => {}, () => state);
    assert.equal(ops.busy("lock"), false);
    assert.equal(ops.pending("lock"), true);
    assert.equal(ops.shown("lock", state), "on");
    ops.settle();
    assert.equal(ops.pending("lock"), true);
    state = "on";
    ops.settle();
    assert.equal(ops.pending("lock"), false);
    mock.timers.tick(60_000);
    assert.equal(ops.error("lock"), "");
  });

  it("settles at once when the echo arrives during the call", async () => {
    const ops = make();
    let state = "off";
    await ops.run("lock", "on", async () => { state = "on"; }, () => state);
    assert.equal(ops.get("lock"), undefined);
  });

  it("takes the value back when the echo does not come in time", async () => {
    const ops = new Ops({ changed: () => {}, echoMs: 100, refused: "Refused." });
    await ops.run("lock", "on", async () => {}, () => "off");
    mock.timers.tick(99);
    assert.equal(ops.shown("lock", "off"), "on");
    mock.timers.tick(1);
    assert.equal(ops.shown("lock", "off"), "off");
    assert.equal(ops.error("lock"), "Refused.");
    assert.equal(ops.pending("lock"), false);
  });

  it("reports why a call was rejected, in every shape Home Assistant uses", async () => {
    const ops = make();
    const cases: [unknown, string][] = [
      [{ code: "home_assistant_error", message: "Not connected" }, "Not connected"],
      [{ error: "Response error: 500", body: { message: "The device is busy" } }, "The device is busy"],
      [new Error("Boom"), "Boom"],
      ["Plain words", "Plain words"],
      [{ code: 3 }, "That didn't work. Try again."],
      [undefined, "That didn't work. Try again."],
    ];
    for (const [thrown, said] of cases) {
      assert.equal(await ops.run("lock", true, async () => { throw thrown; }), undefined);
      assert.equal(ops.error("lock"), said);
      assert.equal(ops.shown("lock", false), false);
    }
    ops.clear("lock");
    assert.equal(ops.error("lock"), "");
  });

  it("ignores the late answer of a replaced change", async () => {
    const ops = make();
    const first = deferred();
    const second = deferred();
    const a = ops.run("mode", "a", () => first.promise);
    const b = ops.run("mode", "b", () => second.promise);
    first.reject(new Error("too late"));
    await a;
    assert.equal(ops.shown("mode", "x"), "b");
    assert.equal(ops.busy("mode"), true);
    assert.equal(ops.error("mode"), "");
    second.resolve();
    await b;
    assert.equal(ops.get("mode"), undefined);
  });

  it("dispose stops the timers and ignores what arrives later", async () => {
    const ops = make();
    await ops.run("lock", "on", async () => {}, () => "off");
    const work = deferred();
    const late = ops.run("mode", "a", () => work.promise);
    ops.dispose();
    const after = changes;
    mock.timers.tick(60_000);
    work.reject(new Error("too late"));
    await late;
    assert.equal(changes, after);
    assert.equal(ops.error("lock"), "");
    assert.equal(ops.error("mode"), "");
  });
});
