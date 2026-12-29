/** The few parts of Node's `Buffer` that `@scrypted/client` uses in a browser: while connecting it registers `Buffer` with its serialiser and wraps each binary message in one. A page that has no `Buffer` gets this one. */
export declare function provideBuffer(scope?: {
    Buffer?: unknown;
}): void;
