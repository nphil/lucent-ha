/** Every change is followed to its answer: shown at once, confirmed by the device or taken back with the reason.
 * Nothing fails silently. One `Ops` per card; keys name the settings. No DOM, no Home Assistant types. */
/** After Home Assistant accepts a change the entity follows within a second or two. Much later means it did not take. */
const ECHO_MS = 12_000;
function explainError(error) {
    const shaped = error;
    const message = typeof error === "string" ? error : (shaped?.body?.message ?? shaped?.message);
    return typeof message === "string" && message !== "" ? message : "That didn't work. Try again.";
}
export class Ops {
    constructor(options) {
        this.all = new Map();
        this.echoes = new Map();
        this.timers = new Map();
        this.options = { explain: explainError, echoMs: ECHO_MS, refused: "That didn't take. Try again.", ...options };
    }
    get(key) {
        return this.all.get(key);
    }
    /** The call is under way. */
    busy(key) {
        return this.all.get(key)?.state === "busy";
    }
    /** Under way, or accepted and not yet seen in the state. */
    pending(key) {
        const state = this.all.get(key)?.state;
        return state === "busy" || state === "sent";
    }
    /** Why the last change failed, or "". */
    error(key) {
        return this.all.get(key)?.message ?? "";
    }
    /** The value to show for a setting: what was asked for while that is under way, otherwise what the device reports. */
    shown(key, real) {
        const op = this.all.get(key);
        return op && op.state !== "failed" ? op.value : real;
    }
    /** Runs `work` for the setting `key`. `echo` reads the setting back: once it answers `value` (compared with `===`)
     * the change is settled; without it, success settles it. A later `run` for the same key replaces this one.
     * Resolves with what `work` returned, or `undefined` when it threw. */
    async run(key, value, work, echo) {
        const op = { state: "busy", value, message: "" };
        this.set(key, op);
        try {
            const result = await work();
            if (this.all.get(key) !== op)
                return result;
            if (!echo || echo() === value)
                this.clear(key);
            else {
                this.set(key, { state: "sent", value, message: "" });
                this.echoes.set(key, echo);
                this.timers.set(key, setTimeout(() => this.fail(key, value, this.options.refused), this.options.echoMs));
            }
            return result;
        }
        catch (error) {
            if (this.all.get(key) === op)
                this.fail(key, value, this.options.explain(error));
            return undefined;
        }
    }
    /** Call when the states changed: settles what has arrived. */
    settle() {
        for (const [key, echo] of [...this.echoes])
            if (echo() === this.all.get(key)?.value)
                this.clear(key);
    }
    fail(key, value, message) {
        this.set(key, { state: "failed", value, message });
    }
    clear(key) {
        this.stop(key);
        if (this.all.delete(key))
            this.options.changed();
    }
    /** Forgets everything and stops the timers; answers that arrive later are ignored. The instance stays usable. */
    dispose() {
        for (const key of [...this.timers.keys()])
            this.stop(key);
        this.all.clear();
    }
    set(key, op) {
        this.stop(key);
        this.all.set(key, op);
        this.options.changed();
    }
    stop(key) {
        clearTimeout(this.timers.get(key));
        this.timers.delete(key);
        this.echoes.delete(key);
    }
}
