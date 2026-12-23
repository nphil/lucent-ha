import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { LuChoice } from "../src/components/choice.ts";
import { LuSwitch } from "../src/components/switch.ts";
import type { LuElementClass } from "../src/core/element.ts";
import { defineElements } from "../src/define.ts";

defineElements("test", [LuSwitch, LuChoice] as unknown as LuElementClass[]);

function watch(element: EventTarget): unknown[] {
  const values: unknown[] = [];
  element.addEventListener("lu-change", (event) => values.push((event as CustomEvent<{ value: unknown }>).detail.value));
  return values;
}

/** What a click or a pick does, without a DOM: the handlers the templates call. */
const flip = (element: LuSwitch) => (element as unknown as { toggle(event: Event): void }).toggle(new Event("click"));
const pick = (element: LuChoice, value: string) => (element as unknown as { choose(value: string): void }).choose(value);

describe("switch", () => {
  it("flips at once and reports, but not while busy or disabled", () => {
    const element = new (customElements.get("test-lu-switch") as typeof LuSwitch)();
    const values = watch(element);
    flip(element);
    assert.equal(element.checked, true);
    element.busy = true;
    flip(element);
    element.busy = false;
    element.disabled = true;
    flip(element);
    assert.equal(element.checked, true);
    element.disabled = false;
    flip(element);
    assert.deepEqual(values, [true, false]);
  });
});

describe("choice", () => {
  it("follows the pick at once, once per change, and not while busy or disabled", () => {
    const element = new (customElements.get("test-lu-choice") as typeof LuChoice)();
    const values = watch(element);
    pick(element, "a");
    pick(element, "a");
    element.busy = true;
    pick(element, "b");
    element.busy = false;
    element.disabled = true;
    pick(element, "b");
    assert.equal(element.value, "a");
    assert.deepEqual(values, ["a"]);
  });
});
