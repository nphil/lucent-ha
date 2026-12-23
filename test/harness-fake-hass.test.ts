import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { FakeHass, type FakeHassView } from "../src/harness/fake-hass.ts";

describe("FakeHass", () => {
  it("hands out a new hass with new states after every change", () => {
    const hass = new FakeHass();
    const views: FakeHassView[] = [];
    hass.subscribe((view) => views.push(view));
    hass.set("sensor.x", "1", { friendly_name: "X" }, { changedAgo: 60 });
    hass.set("sensor.x", "1");
    hass.remove("sensor.x");
    assert.equal(views.length, 3);
    assert.notEqual(views[0], views[1]);
    assert.notEqual(views[0]!.states, views[1]!.states);
    assert.equal(views[1]!.states["sensor.x"]!.attributes["friendly_name"], "X");
    assert.equal(views[1]!.states["sensor.x"]!.last_changed, views[0]!.states["sensor.x"]!.last_changed);
    assert.ok(Date.now() - Date.parse(views[0]!.states["sensor.x"]!.last_changed) >= 60_000);
    assert.equal(views[2]!.states["sensor.x"], undefined);
  });

  it("records service calls from a snapshot and lets the test refuse them", async () => {
    const hass = new FakeHass();
    hass.onService = ({ service }) => {
      if (service === "turn_off") throw new Error("refused");
      hass.set("switch.a", "on");
    };
    const view = hass.view();
    await view.callService("switch", "turn_on", {}, { entity_id: "switch.a" });
    await assert.rejects(view.callService("switch", "turn_off"), /refused/);
    assert.deepEqual(hass.calls.map((call) => call.service), ["turn_on", "turn_off"]);
    assert.equal(hass.states["switch.a"]!.state, "on");
  });

  it("answers callWS, subscriptions and events only while subscribed", async () => {
    const hass = new FakeHass();
    await assert.rejects(hass.callWS({ type: "x/list" }), /x\/list/);
    hass.onWS = () => [1];
    assert.deepEqual(await hass.connection.sendMessagePromise({ type: "x/list" }), [1]);

    let send!: (data: unknown) => void;
    hass.onSubscribe = (_message, push) => { send = push; };
    const got: unknown[] = [];
    const stop = await hass.connection.subscribeMessage((data) => got.push(data), { type: "x/subscribe" });
    const stopEvents = await hass.connection.subscribeEvents((event) => got.push(event), "x_done");
    send("a");
    hass.fireEvent("x_done", { n: 1 });
    await stop();
    await stopEvents();
    send("b");
    hass.fireEvent("x_done", { n: 2 });
    assert.deepEqual(got, ["a", { event_type: "x_done", data: { n: 1 } }]);
  });

  it("formats states with their unit", () => {
    const hass = new FakeHass();
    assert.equal(hass.formatEntityState({ state: "21", attributes: { unit_of_measurement: "°C" } }), "21 °C");
    assert.equal(hass.formatEntityState({ state: "unavailable", attributes: {} }), "Unavailable");
  });
});
