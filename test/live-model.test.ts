import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { freshUrl, pickWay, placePicture, Retries, retryDelay, SCRYPTED_TRIES, type LiveArea, type LiveRect, type LiveSize } from "../src/live/live-model.ts";

const ALL = { scrypted: true, stream: true };
const scryptedCamera = { supported_features: 2, device_id: "12" };

describe("pickWay", () => {
  it("takes Scrypted for a camera of the Scrypted integration with a device id", () => {
    assert.equal(pickWay("scrypted", scryptedCamera, ALL), "scrypted");
  });
  it("needs the Scrypted part to be usable, the platform and the device id", () => {
    assert.equal(pickWay("scrypted", scryptedCamera, { scrypted: false, stream: true }), "stream");
    assert.equal(pickWay("generic", scryptedCamera, ALL), "stream");
    assert.equal(pickWay(undefined, scryptedCamera, ALL), "stream");
    assert.equal(pickWay("scrypted", { supported_features: 2 }, ALL), "stream");
  });
  it("takes Home Assistant's stream only when the camera says it streams, else pictures", () => {
    assert.equal(pickWay("generic", { supported_features: 3 }, ALL), "stream");
    assert.equal(pickWay("generic", { supported_features: 1 }, ALL), "pictures");
    assert.equal(pickWay("generic", {}, ALL), "pictures");
    assert.equal(pickWay("generic", { supported_features: 2 }, { scrypted: true, stream: false }), "pictures");
    assert.equal(pickWay("scrypted", { device_id: "12" }, { scrypted: false, stream: true }), "pictures");
  });
});

describe("reconnecting", () => {
  it("waits 1, 2, 4 ... and never more than 30 seconds", () => {
    assert.deepEqual([1, 2, 3, 4, 5, 6, 7, 30].map(retryDelay), [1000, 2000, 4000, 8000, 16000, 30000, 30000, 30000]);
  });

  it("gives up after three attempts in a row that never showed a picture", () => {
    const retries = new Retries();
    const waits = Array.from({ length: SCRYPTED_TRIES - 1 }, () => retries.failed(false));
    assert.deepEqual(waits, [1000, 2000]);
    assert.equal(retries.gaveUp, false);
    retries.failed(false);
    assert.equal(retries.gaveUp, true);
  });

  it("does not count a lost connection that had been showing, and starts afresh after a picture", () => {
    const retries = new Retries();
    retries.failed(false);
    retries.failed(false);
    retries.connected();
    assert.equal(retries.failed(true), 1000);
    assert.equal(retries.failed(false), 2000);
    retries.failed(false);
    assert.equal(retries.gaveUp, false);
    retries.failed(false);
    assert.equal(retries.gaveUp, true);
  });
});

/** The area of the picture, as placed: its box pixels. */
function areaIn(rect: LiveRect, area: LiveArea) {
  return { left: rect.x + (rect.width * area.left) / 100, top: rect.y + (rect.height * area.top) / 100, right: rect.x + (rect.width * (area.left + area.width)) / 100, bottom: rect.y + (rect.height * (area.top + area.height)) / 100 };
}

function close(actual: number, expected: number, what: string): void {
  assert.ok(Math.abs(actual - expected) < 1e-6, `${what}: ${actual} is not ${expected}`);
}

/** The area is wholly inside the box, and the picture shows nothing past its own edges while it is large enough to cover. */
function fits(box: LiveSize, picture: LiveSize, area: LiveArea): LiveRect {
  const rect = placePicture(box, picture, area);
  const seen = areaIn(rect, area);
  assert.ok(seen.left >= -1e-6 && seen.top >= -1e-6 && seen.right <= box.width + 1e-6 && seen.bottom <= box.height + 1e-6, `area outside the box: ${JSON.stringify(seen)}`);
  close(rect.width / rect.height, picture.width / picture.height, "aspect");
  if (rect.width > box.width) assert.ok(rect.x <= 1e-6 && rect.x + rect.width >= box.width - 1e-6, "gap at a side");
  if (rect.height > box.height) assert.ok(rect.y <= 1e-6 && rect.y + rect.height >= box.height - 1e-6, "gap at the top or bottom");
  return rect;
}

const PICTURE = { width: 1600, height: 900 };

describe("placePicture", () => {
  it("contains the whole picture when there is no area", () => {
    assert.deepEqual(placePicture({ width: 400, height: 400 }, PICTURE, null), { x: 0, y: 87.5, width: 400, height: 225 });
    assert.deepEqual(placePicture({ width: 800, height: 225 }, PICTURE, undefined), { x: 200, y: 0, width: 400, height: 225 });
  });

  it("fills a box of the area's shape exactly with the area", () => {
    const area = { left: 25, top: 25, width: 50, height: 50 };
    const rect = fits({ width: 320, height: 180 }, PICTURE, area);
    close(rect.width, 640, "width");
    close(rect.x, -160, "x");
    close(rect.y, -90, "y");
  });

  it("shows more around the area in a wide box, centred on it", () => {
    const area = { left: 40, top: 40, width: 20, height: 20 };
    const rect = fits({ width: 640, height: 180 }, PICTURE, area);
    close(rect.height, 900, "height");
    close(areaIn(rect, area).left, 640 / 2 - (rect.width * 0.2) / 2, "area centred across");
    close(areaIn(rect, area).top, 0, "area as tall as the box");
  });

  it("shows more around the area in a tall box", () => {
    const area = { left: 40, top: 40, width: 20, height: 20 };
    const rect = fits({ width: 160, height: 360 }, PICTURE, area);
    close(rect.width, 800, "width");
    close(areaIn(rect, area).left, 0, "area as wide as the box");
    close(areaIn(rect, area).top + (rect.height * 0.2) / 2, 180, "area centred down");
  });

  it("stops at the picture's edge for an area there", () => {
    const corner = { left: 80, top: 0, width: 20, height: 20 };
    const rect = fits({ width: 320, height: 320 }, PICTURE, corner);
    close(rect.x + rect.width, 320, "right edge of the picture at the right edge of the box");
    close(rect.y, 0, "top edge of the picture at the top of the box");
  });

  it("centres a side the picture cannot cover", () => {
    // The whole width of the picture in a tall box: nothing to show above or below.
    const rect = placePicture({ width: 320, height: 640 }, PICTURE, { left: 0, top: 30, width: 100, height: 20 });
    assert.deepEqual(rect, { x: 0, y: 230, width: 320, height: 180 });
  });

  it("treats an empty or oversized area as inside the picture", () => {
    const box = { width: 400, height: 400 };
    assert.deepEqual(placePicture(box, PICTURE, { left: 10, top: 10, width: 0, height: 50 }), placePicture(box, PICTURE, null));
    assert.deepEqual(placePicture(box, PICTURE, { left: 50, top: 50, width: 200, height: 200 }), placePicture(box, PICTURE, { left: 50, top: 50, width: 50, height: 50 }));
  });
});

describe("freshUrl", () => {
  it("changes the address without breaking a token query or a data address", () => {
    assert.equal(freshUrl("/api/camera_proxy/camera.a?token=1", 2), "/api/camera_proxy/camera.a?token=1&_=2");
    assert.equal(freshUrl("/local/cat.jpg", 3), "/local/cat.jpg?_=3");
    assert.equal(freshUrl("data:image/svg+xml;utf8,%3Csvg%3E", 4), "data:image/svg+xml;utf8,%3Csvg%3E#4");
    assert.equal(freshUrl("blob:abc", 5), "blob:abc#5");
  });
});
