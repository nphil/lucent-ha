/** The few parts of Node's `Buffer` that `@scrypted/client` uses in a browser: while connecting it registers `Buffer` with its serialiser and wraps each binary message in one. A page that has no `Buffer` gets this one. */
class Bytes extends Uint8Array {
    toString(encoding = "utf8") {
        if (encoding === "base64")
            return btoa(Array.from(this, (byte) => String.fromCharCode(byte)).join(""));
        return new TextDecoder().decode(this);
    }
}
function from(source, encoding = "utf8") {
    if (typeof source !== "string")
        return new Bytes(source);
    if (encoding === "base64")
        return new Bytes(Array.from(atob(source), (char) => char.charCodeAt(0)));
    return new Bytes(new TextEncoder().encode(source).buffer);
}
export function provideBuffer(scope = globalThis) {
    scope.Buffer ??= Object.assign(Bytes, { from, isBuffer: (value) => value instanceof Bytes });
}
