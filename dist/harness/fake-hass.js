/** A small, mutable stand-in for Home Assistant's `hass`, for a card's test page and tests. The test scripts it
 * (`set`, `onService`, `onWS`, `onSubscribe`); the card gets an immutable-looking snapshot of it, a new object after
 * every change, the way Home Assistant hands out `hass`. No DOM. */
export class FakeHass {
    constructor() {
        this.states = {};
        this.entities = {};
        this.devices = {};
        this.locale = { language: "en", number_format: "language", time_format: "language" };
        this.language = "en";
        this.themes = { darkMode: false, theme: "default", themes: {} };
        /** Every `callService`, oldest first. */
        this.calls = [];
        /** How long a service call takes (ms). */
        this.serviceDelay = 0;
        /** What a service call does (change states here); may be async, may throw to play a refusal. */
        this.onService = () => undefined;
        /** Answers `callWS` / `connection.sendMessagePromise`. */
        this.onWS = (message) => {
            throw Object.assign(new Error(`FakeHass: no answer for websocket message "${message.type}" (set hass.onWS)`), { code: "unknown_command" });
        };
        /** Called for `connection.subscribeMessage`; push messages with `send`, return a clean-up if needed. */
        this.onSubscribe = () => undefined;
        this.listeners = new Set();
        this.events = new Map();
        this.connection = {
            connected: true,
            addEventListener: (_type, _listener) => { },
            removeEventListener: (_type, _listener) => { },
            sendMessagePromise: (message) => this.callWS(message),
            subscribeMessage: async (callback, message) => {
                let open = true;
                const done = this.onSubscribe(message, (data) => {
                    if (open)
                        callback(data);
                });
                return async () => {
                    open = false;
                    done?.();
                };
            },
            subscribeEvents: async (callback, type = "*") => {
                const listener = callback;
                const set = this.events.get(type) ?? new Set();
                this.events.set(type, set.add(listener));
                return async () => {
                    set.delete(listener);
                };
            },
        };
        this.callService = async (domain, service, data = {}, target) => {
            // `object`, not a record: a card may type its own `hass` either way.
            const call = { domain, service, data: data, target };
            this.calls.push(call);
            if (this.serviceDelay)
                await new Promise((resolve) => setTimeout(resolve, this.serviceDelay));
            return this.onService(call);
        };
        this.callWS = async (message) => (await this.onWS(message));
        this.formatEntityState = (stateObj, state = stateObj.state) => {
            if (state === "unavailable")
                return "Unavailable";
            if (state === "unknown")
                return "Unknown";
            const unit = stateObj.attributes["unit_of_measurement"];
            return typeof unit === "string" ? `${state} ${unit}` : state;
        };
    }
    /** Sets an entity's state. Without `attributes` the old ones stay; `changedAgo` (seconds) sets `last_changed` into the past. */
    set(entityId, state, attributes, options = {}) {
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
    remove(entityId) {
        if (!this.states[entityId])
            return;
        const { [entityId]: _gone, ...rest } = this.states;
        this.states = rest;
        this.changed();
    }
    /** Tells the card something changed (after editing `entities`, `devices` or `themes` by hand; `set` does it itself). */
    changed() {
        if (!this.listeners.size)
            return;
        const view = this.view();
        for (const listener of [...this.listeners])
            listener(view);
    }
    subscribe(listener) {
        this.listeners.add(listener);
        return () => this.listeners.delete(listener);
    }
    /** A new `hass` object with today's content. */
    view() {
        const { states, entities, devices, locale, language, themes, connection, callService, callWS, formatEntityState } = this;
        return { states, entities, devices, locale, language, themes, connection, callService, callWS, formatEntityState };
    }
    /** Delivers a Home Assistant event to `connection.subscribeEvents`. */
    fireEvent(type, data) {
        const event = { event_type: type, data };
        for (const key of [type, "*"])
            for (const listener of this.events.get(key) ?? [])
                listener(event);
    }
}
