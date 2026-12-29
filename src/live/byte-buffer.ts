/** The few parts of Node's `Buffer` that `@scrypted/client` uses in a browser: while connecting it registers `Buffer` with its serialiser and wraps each binary message in one. A page that has no `Buffer` gets this one. */

class Bytes extends Uint8Array {
  override toString(encoding = "utf8"): string {
    if (encoding === "base64") return btoa(Array.from(this, (byte) => String.fromCharCode(byte)).join(""));
    return new TextDecoder().decode(this);
  }
}

function from(source: string | ArrayBuffer | ArrayLike<number>, encoding = "utf8"): Bytes {
  if (typeof source !== "string") return new Bytes(source as ArrayBuffer);
  if (encoding === "base64") return new Bytes(Array.from(atob(source), (char) => char.charCodeAt(0)));
  return new Bytes(new TextEncoder().encode(source).buffer as ArrayBuffer);
}

export function provideBuffer(scope: { Buffer?: unknown } = globalThis as { Buffer?: unknown }): void {
  scope.Buffer ??= Object.assign(Bytes, { from, isBuffer: (value: unknown) => value instanceof Bytes });
}
