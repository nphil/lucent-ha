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

/** After Home Assistant accepts a change the entity follows within a second or two. Much later means it did not take. */
const ECHO_MS = 12_000;

function explainError(error: unknown): string {
  const shaped = error as { message?: unknown; body?: { message?: unknown } } | null | undefined;
  const message = typeof error === "string" ? error : (shaped?.body?.message ?? shaped?.message);
  return typeof message === "string" && message !== "" ? message : "That didn't work. Try again.";
}

export class Ops {
  private readonly all = new Map<string, Op>();
  private readonly echoes = new Map<string, () => unknown>();
  private readonly timers = new Map<string, ReturnType<typeof setTimeout>>();
  private readonly options: Required<OpsOptions>;

  constructor(options: OpsOptions) {
    this.options = { explain: explainError, echoMs: ECHO_MS, refused: "That didn't take. Try again.", ...options };
  }

  get(key: string): Op | undefined {
    return this.all.get(key);
  }

  /** The call is under way. */
  busy(key: string): boolean {
    return this.all.get(key)?.state === "busy";
  }

  /** Under way, or accepted and not yet seen in the state. */
  pending(key: string): boolean {
    const state = this.all.get(key)?.state;
    return state === "busy" || state === "sent";
  }

  /** Why the last change failed, or "". */
  error(key: string): string {
    return this.all.get(key)?.message ?? "";
  }

  /** The value to show for a setting: what was asked for while that is under way, otherwise what the device reports. */
  shown<T>(key: string, real: T): T {
    const op = this.all.get(key);
    return op && op.state !== "failed" ? (op.value as T) : real;
  }

  /** Runs `work` for the setting `key`. `echo` reads the setting back: once it answers `value` (compared with `===`)
   * the change is settled; without it, success settles it. A later `run` for the same key replaces this one.
   * Resolves with what `work` returned, or `undefined` when it threw. */
  async run<T>(key: string, value: unknown, work: () => Promise<T>, echo?: () => unknown): Promise<T | undefined> {
    const op: Op = { state: "busy", value, message: "" };
    this.set(key, op);
    try {
      const result = await work();
      if (this.all.get(key) !== op) return result;
      if (!echo || echo() === value) this.clear(key);
      else {
        this.set(key, { state: "sent", value, message: "" });
        this.echoes.set(key, echo);
        this.timers.set(key, setTimeout(() => this.fail(key, value, this.options.refused), this.options.echoMs));
      }
      return result;
    } catch (error) {
      if (this.all.get(key) === op) this.fail(key, value, this.options.explain(error));
      return undefined;
    }
  }

  /** Call when the states changed: settles what has arrived. */
  settle(): void {
    for (const [key, echo] of [...this.echoes]) if (echo() === this.all.get(key)?.value) this.clear(key);
  }

  fail(key: string, value: unknown, message: string): void {
    this.set(key, { state: "failed", value, message });
  }

  clear(key: string): void {
    this.stop(key);
    if (this.all.delete(key)) this.options.changed();
  }

  /** Forgets everything and stops the timers; answers that arrive later are ignored. The instance stays usable. */
  dispose(): void {
    for (const key of [...this.timers.keys()]) this.stop(key);
    this.all.clear();
  }

  private set(key: string, op: Op): void {
    this.stop(key);
    this.all.set(key, op);
    this.options.changed();
  }

  private stop(key: string): void {
    clearTimeout(this.timers.get(key));
    this.timers.delete(key);
    this.echoes.delete(key);
  }
}
