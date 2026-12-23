/** Every change is followed to its answer: shown at once, confirmed by the device or taken back with the reason.
 * Nothing fails silently. One `Ops` per card; keys name the settings. No DOM, no Home Assistant types. */
export interface Op {
    /** `busy`: the call is under way. `sent`: accepted, waiting for the state to say so. `failed`: taken back. */
    state: "busy" | "sent" | "failed";
    /** What was asked for. */
    value: unknown;
    /** Why it failed, in words for the person. Empty unless `failed`. */
    message: string;
}
export interface OpsOptions {
    /** Called after anything changed (usually `() => this.requestUpdate()`). */
    changed: () => void;
    /** Turns a thrown error into words. Default: reads Home Assistant's error shapes. */
    explain?: (error: unknown) => string;
    /** How long an accepted change may take to show up in the state before it counts as refused. */
    echoMs?: number;
    /** What is said then. */
    refused?: string;
}
export declare class Ops {
    private readonly all;
    private readonly echoes;
    private readonly timers;
    private readonly options;
    constructor(options: OpsOptions);
    get(key: string): Op | undefined;
    /** The call is under way. */
    busy(key: string): boolean;
    /** Under way, or accepted and not yet seen in the state. */
    pending(key: string): boolean;
    /** Why the last change failed, or "". */
    error(key: string): string;
    /** The value to show for a setting: what was asked for while that is under way, otherwise what the device reports. */
    shown<T>(key: string, real: T): T;
    /** Runs `work` for the setting `key`. `echo` reads the setting back: once it answers `value` (compared with `===`)
     * the change is settled; without it, success settles it. A later `run` for the same key replaces this one.
     * Resolves with what `work` returned, or `undefined` when it threw. */
    run<T>(key: string, value: unknown, work: () => Promise<T>, echo?: () => unknown): Promise<T | undefined>;
    /** Call when the states changed: settles what has arrived. */
    settle(): void;
    fail(key: string, value: unknown, message: string): void;
    clear(key: string): void;
    /** Forgets everything and stops the timers; answers that arrive later are ignored. The instance stays usable. */
    dispose(): void;
    private set;
    private stop;
}
