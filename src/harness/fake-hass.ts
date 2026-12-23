/** A small, mutable stand-in for Home Assistant's `hass`, for a card's test page and tests. The test scripts it
 * (`set`, `onService`, `onWS`, `onSubscribe`); the card gets an immutable-looking snapshot of it, a new object after
 * every change, the way Home Assistant hands out `hass`. No DOM. */

export interface FakeState {
  entity_id: string;
  state: string;
  attributes: Record<string, unknown>;
  last_changed: string;
  last_updated: string;
  context: { id: string; user_id: string | null; parent_id: string | null };
}

export interface FakeCall {
  domain: string;
  service: string;
  data: Record<string, unknown>;
  target: unknown;
}

export type FakeMessage = { type: string; [key: string]: unknown };

/** What the card sees as `hass`. */
export type FakeHassView = Pick<FakeHass, "states" | "entities" | "devices" | "locale" | "language" | "themes" | "connection" | "callService" | "callWS" | "formatEntityState">;

export class FakeHass {
  states: Record<string, FakeState> = {};
  entities: Record<string, Record<string, unknown>> = {};
  devices: Record<string, Record<string, unknown>> = {};
  locale: Record<string, unknown> = { language: "en", number_format: "language", time_format: "language" };
  language = "en";
  themes: { darkMode: boolean; theme: string; themes: Record<string, unknown> } = { darkMode: false, theme: "default", themes: {} };
  /** Every `callService`, oldest first. */
  readonly calls: FakeCall[] = [];
  /** How long a service call takes (ms). */
  serviceDelay = 0;
  /** What a service call does (change states here); may be async, may throw to play a refusal. */
  onService: (call: FakeCall) => unknown = () => undefined;
  /** Answers `callWS` / `connection.sendMessagePromise`. */
  onWS: (message: FakeMessage) => unknown = (message) => {
    throw Object.assign(new Error(`FakeHass: no answer for websocket message "${message.type}" (set hass.onWS)`), { code: "unknown_command" });
  };
  /** Called for `connection.subscribeMessage`; push messages with `send`, return a clean-up if needed. */
  onSubscribe: (message: FakeMessage, send: (data: unknown) => void) => void | (() => void) = () => undefined;

  private readonly listeners = new Set<(view: FakeHassView) => void>();
  private readonly events = new Map<string, Set<(event: unknown) => void>>();

  readonly connection = {
    connected: true,
    addEventListener: (_type: string, _listener: unknown): void => {},
    removeEventListener: (_type: string, _listener: unknown): void => {},
    sendMessagePromise: <T>(message: FakeMessage): Promise<T> => this.callWS<T>(message),
    subscribeMessage: async <T>(callback: (message: T) => void, message: FakeMessage): Promise<() => Promise<void>> => {
      let open = true;
      const done = this.onSubscribe(message, (data) => {
        if (open) callback(data as T);
      });
      return async () => {
        open = false;
        done?.();
      };
    },
    subscribeEvents: async <T>(callback: (event: T) => void, type = "*"): Promise<() => Promise<void>> => {
      const listener = callback as (event: unknown) => void;
      const set = this.events.get(type) ?? new Set();
      this.events.set(type, set.add(listener));
      return async () => {
        set.delete(listener);
      };
    },
  };

  /** Sets an entity's state. Without `attributes` the old ones stay; `changedAgo` (seconds) sets `last_changed` into the past. */
  set(entityId: string, state: string, attributes?: Record<string, unknown>, options: { changedAgo?: number } = {}): void {
    const before = this.states[entityId];
    const now = Date.now();
    const updated = new Date(now - (options.changedAgo ?? 0) * 1000).toISOString();
    const changed = options.changedAgo === undefined && before?.state === state ? before.last_changed : updated;
    this.states = {
      ...this.states,
      [entityId]: { entity_id: entityId, state, attributes: attributes ?? before?.attributes ?? {}, last_changed: changed, last_updated: updated, context: { id: "", user_id: null, parent_id: null } },
    };
    this.changed();
  }

  remove(entityId: string): void {
    if (!this.states[entityId]) return;
    const { [entityId]: _gone, ...rest } = this.states;
    this.states = rest;
    this.changed();
  }

  /** Tells the card something changed (after editing `entities`, `devices` or `themes` by hand; `set` does it itself). */
  changed(): void {
    if (!this.listeners.size) return;
    const view = this.view();
    for (const listener of [...this.listeners]) listener(view);
  }

  subscribe(listener: (view: FakeHassView) => void): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  /** A new `hass` object with today's content. */
  view(): FakeHassView {
    const { states, entities, devices, locale, language, themes, connection, callService, callWS, formatEntityState } = this;
    return { states, entities, devices, locale, language, themes, connection, callService, callWS, formatEntityState };
  }

  /** Delivers a Home Assistant event to `connection.subscribeEvents`. */
  fireEvent(type: string, data: unknown): void {
    const event = { event_type: type, data };
    for (const key of [type, "*"]) for (const listener of this.events.get(key) ?? []) listener(event);
  }

  callService = async (domain: string, service: string, data: object = {}, target?: unknown): Promise<unknown> => {
    // `object`, not a record: a card may type its own `hass` either way.
    const call = { domain, service, data: data as Record<string, unknown>, target };
    this.calls.push(call);
    if (this.serviceDelay) await new Promise((resolve) => setTimeout(resolve, this.serviceDelay));
    return this.onService(call);
  };

  callWS = async <T>(message: FakeMessage): Promise<T> => (await this.onWS(message)) as T;

  formatEntityState = (stateObj: { state: string; attributes: Record<string, unknown> }, state = stateObj.state): string => {
    if (state === "unavailable") return "Unavailable";
    if (state === "unknown") return "Unknown";
    const unit = stateObj.attributes["unit_of_measurement"];
    return typeof unit === "string" ? `${state} ${unit}` : state;
  };
}
