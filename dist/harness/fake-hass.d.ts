/** A small, mutable stand-in for Home Assistant's `hass`, for a card's test page and tests. The test scripts it
 * (`set`, `onService`, `onWS`, `onSubscribe`); the card gets an immutable-looking snapshot of it, a new object after
 * every change, the way Home Assistant hands out `hass`. No DOM. */
export interface FakeState {
    entity_id: string;
    state: string;
    attributes: Record<string, unknown>;
    last_changed: string;
    last_updated: string;
    context: {
        id: string;
        user_id: string | null;
        parent_id: string | null;
    };
}
export interface FakeCall {
    domain: string;
    service: string;
    data: Record<string, unknown>;
    target: unknown;
}
export type FakeMessage = {
    type: string;
    [key: string]: unknown;
};
/** What the card sees as `hass`. */
export type FakeHassView = Pick<FakeHass, "states" | "entities" | "devices" | "locale" | "language" | "themes" | "connection" | "callService" | "callWS" | "formatEntityState">;
export declare class FakeHass {
    states: Record<string, FakeState>;
    entities: Record<string, Record<string, unknown>>;
    devices: Record<string, Record<string, unknown>>;
    locale: Record<string, unknown>;
    language: string;
    themes: {
        darkMode: boolean;
        theme: string;
        themes: Record<string, unknown>;
    };
    /** Every `callService`, oldest first. */
    readonly calls: FakeCall[];
    /** How long a service call takes (ms). */
    serviceDelay: number;
    /** What a service call does (change states here); may be async, may throw to play a refusal. */
    onService: (call: FakeCall) => unknown;
    /** Answers `callWS` / `connection.sendMessagePromise`. */
    onWS: (message: FakeMessage) => unknown;
    /** Called for `connection.subscribeMessage`; push messages with `send`, return a clean-up if needed. */
    onSubscribe: (message: FakeMessage, send: (data: unknown) => void) => void | (() => void);
    private readonly listeners;
    private readonly events;
    readonly connection: {
        connected: boolean;
        addEventListener: (_type: string, _listener: unknown) => void;
        removeEventListener: (_type: string, _listener: unknown) => void;
        sendMessagePromise: <T>(message: FakeMessage) => Promise<T>;
        subscribeMessage: <T>(callback: (message: T) => void, message: FakeMessage) => Promise<() => Promise<void>>;
        subscribeEvents: <T>(callback: (event: T) => void, type?: string) => Promise<() => Promise<void>>;
    };
    /** Sets an entity's state. Without `attributes` the old ones stay; `changedAgo` (seconds) sets `last_changed` into the past. */
    set(entityId: string, state: string, attributes?: Record<string, unknown>, options?: {
        changedAgo?: number;
    }): void;
    remove(entityId: string): void;
    /** Tells the card something changed (after editing `entities`, `devices` or `themes` by hand; `set` does it itself). */
    changed(): void;
    subscribe(listener: (view: FakeHassView) => void): () => void;
    /** A new `hass` object with today's content. */
    view(): FakeHassView;
    /** Delivers a Home Assistant event to `connection.subscribeEvents`. */
    fireEvent(type: string, data: unknown): void;
    callService: (domain: string, service: string, data?: object, target?: unknown) => Promise<unknown>;
    callWS: <T>(message: FakeMessage) => Promise<T>;
    formatEntityState: (stateObj: {
        state: string;
        attributes: Record<string, unknown>;
    }, state?: string) => string;
}
