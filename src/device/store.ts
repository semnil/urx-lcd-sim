// The store the UI reads.
//
// Rendering has to be synchronous, and a real device is not: so the store keeps
// a local mirror of every value and pushes edits through the transport in the
// background. The mirror is updated optimistically on `set`, and a rejected
// write still on screen goes back to the value the unit holds, so a screen
// never keeps showing a value the unit refused. An edit with the writes it
// carries, and an operation of several edits, go to the transport whole or not
// at all, a value the screens keep for themselves aside: that holds none of it
// back, and where the transport cannot write it, it stays in the mirror unsent.
//
// Every notify that differs from the mirror is adopted, an echo of our own write
// (`echo: true`) and a change made on the device (`echo: false`) alike; the
// latter is the path a scene recall, or somebody turning a knob on the unit
// itself, reaches the screen by. It relies on the transport to send no echo for
// a write that a later write has overtaken. A notify that comes while a write
// to its path has yet to go out to the device is older than that write: it is
// what the device holds should that write and every later one be refused, and
// the screen keeps the write's value.

import type { ParamPath, ParamValue } from "./path";
import { inSubtree } from "./path";
import type { DeviceTransport, Notify, WriteOrigin } from "./transport";

export type ChangeListener = (paths: ReadonlySet<ParamPath>) => void;

/**
 * The other writes an edit carries with it. It runs on edits alone, not on
 * what the device announces or on a restore.
 */
export type WriteRule = (path: ParamPath, value: ParamValue) => Iterable<[ParamPath, ParamValue]>;

/** One rule that carries every write each of `rules` carries. */
export function combineWriteRules(...rules: WriteRule[]): WriteRule {
  return (path, value) => rules.flatMap((rule) => [...rule(path, value)]);
}

/**
 * Raised when a write is refused by the device. `restored` is what the mirror
 * holds after it: where the refused write was still the newest to its path and
 * still on screen, the value the device holds as the store last heard of it —
 * announced in a notify, or reported by the transport for a write the device
 * took with nothing announced after that write was sent and no later write's
 * answer before it — and otherwise the value a later write or the device put
 * there.
 */
export interface WriteFailure {
  path: ParamPath;
  attempted: ParamValue;
  restored: ParamValue | undefined;
  /**
   * Whether this refusal is what put the mirror back, and `restored` is the
   * value it put there: the refused write was the newest to its path and still
   * on screen, or the transport cannot write the path and nothing has changed it
   * on screen since the edit was taken back, on the transport the store is still
   * on. False where a later write, the device or a move onto another transport
   * had put another value there, which `restored` then is.
   */
  putBack: boolean;
  error: unknown;
}

/** A path with writes awaiting the device's answer. */
interface Awaited {
  /** The number of the newest write to the path. */
  newest: number;
  /** The number of the newest write to the path that has gone out to the device. */
  sent: number;
  /** How many of its writes are awaiting an answer. */
  open: number;
  /**
   * The value the device holds for the path as the store last heard of it:
   * announced in a notify, or reported by the transport for a write the device
   * took with nothing announced after that write was sent and no later write's
   * answer before it. Undefined where it held none.
   */
  held: ParamValue | undefined;
  /** Whether `held` is a move the device made of its own that has not reached the screen yet; heard once, when it does. */
  heldOwn: boolean;
  /**
   * The number of the newest write `held` is known to follow: the newest write
   * that had gone out to the device when it last announced a value for the
   * path, or the write whose answer `held` was taken from.
   */
  heard: number;
}

/** A write the mirror has taken, waiting to go to the transport with the rest of its edit. */
interface Queued {
  path: ParamPath;
  value: ParamValue;
  /** What the mirror held for the path before the write. */
  previous: ParamValue | undefined;
  /** Send the write; what its `set` returned settles with it. */
  send: () => void;
  /** Leave the write unsent; what its `set` returned resolves. */
  drop: () => void;
}

export class DeviceStore {
  private mirror = new Map<ParamPath, ParamValue>();
  private writeRule: WriteRule | null = null;
  private transport: DeviceTransport | null = null;
  private detachTransport: (() => void) | null = null;
  private readonly listeners = new Set<ChangeListener>();
  private readonly failureListeners = new Set<(f: WriteFailure) => void>();
  private readonly moveListeners = new Set<() => void>();
  private readonly deviceListeners = new Set<(path: ParamPath, value: ParamValue) => void>();
  /** How many times each path has changed on screen, so an answer that comes late can tell whether the screen moved since. */
  private readonly pathChanges = new Map<ParamPath, number>();

  /** Each path with writes awaiting the device, and the count each write is numbered from. */
  private readonly awaiting = new Map<ParamPath, Awaited>();
  private writes = 0;

  /** The count each attach is numbered from; the newest one is the one that takes the store. */
  private attaches = 0;

  /** The writes of the edit under way, sent together once it ends; null between edits. */
  private edit: Queued[] | null = null;
  /** Where the values of the edits being made come from, while an operation that names it runs. */
  private origin: WriteOrigin | undefined = undefined;

  /** Whether a path holds a value the screens keep for themselves. */
  private screenOnly: (path: ParamPath) => boolean = () => false;

  /** Whether the page the glass is embedded in holds a path shut, so no edit writes it. */
  private locked: (path: ParamPath) => boolean = () => false;
  /** Whether the edit under way reached a path held shut, which refuses the whole of it. */
  private lockRefused = false;

  /** While `writesOf` counts, the paths written so far and what the mirror held at each before. */
  private counting: { paths: ParamPath[]; held: [ParamPath, ParamValue | undefined][] } | null = null;

  /** Paths changed since the last flush, coalesced into one notification. */
  private pending = new Set<ParamPath>();
  private changes = 0;
  private flushScheduled = false;
  /** How many batches are running; while any is, changes wait for the last to settle. */
  private holding = 0;

  /**
   * Point the store at a transport and load its snapshot. Replaces any previous
   * transport (that is how the simulator is switched onto a real unit and back).
   * A value the screens keep for themselves that the new transport cannot write
   * stays as it was beside the snapshot. Every path the snapshot holds, and every
   * other path it drops, is a change.
   *
   * The store stays on the transport it was on until the snapshot is in, and
   * then moves its transport, its notifies and its mirror over at once. What
   * the new transport announces while its snapshot is read is taken after the
   * snapshot. A snapshot that cannot be read leaves the store where it was and
   * throws; one that comes in after a later attach is dropped. The listeners
   * given to `onBeforeMove` are told just before the move.
   */
  async attach(transport: DeviceTransport): Promise<void> {
    const turn = ++this.attaches;
    let early: Notify[] | null = [];
    const detach = transport.onNotify((n) => {
      if (early) early.push(n);
      else this.adopt(n);
    });
    let snap: Map<ParamPath, ParamValue>;
    try {
      snap = await transport.snapshot();
    } catch (error) {
      detach();
      throw error;
    }
    if (turn !== this.attaches) {
      detach();
      return;
    }
    for (const l of [...this.moveListeners]) l();
    this.detachTransport?.();
    this.transport = transport;
    this.detachTransport = detach;
    this.awaiting.clear();
    const before = this.mirror;
    this.mirror = new Map(snap);
    for (const [p, v] of before) if (!snap.has(p) && this.screenOnly(p) && transport.writable?.(p) === false) this.mirror.set(p, v);
    for (const p of snap.keys()) this.markChanged(p);
    for (const p of before.keys()) if (!this.mirror.has(p)) this.markChanged(p);
    const announced = early;
    early = null;
    for (const n of announced) this.adopt(n);
  }

  /**
   * Take a notify as what the device holds, and mirror it where it differs,
   * unless a write to its path has yet to go out to the device.
   */
  private adopt(n: Notify): void {
    const awaited = this.awaiting.get(n.path);
    // A move the device made of its own: a value that is no echo and differs from what it was last heard to hold.
    const own = !n.echo && n.value !== (awaited ? awaited.held : this.mirror.get(n.path));
    if (awaited) {
      awaited.held = n.value;
      if (own) awaited.heldOwn = true;
      else if (n.echo) awaited.heldOwn = false;
      awaited.heard = awaited.sent;
      if (awaited.sent < awaited.newest) return;
    }
    const current = this.mirror.get(n.path);
    if (current === n.value) {
      // The device moved onto the value a write still awaiting it shows: nothing changes on
      // screen, but its listeners hear of the move, after a redraw is asked for. With no write
      // awaiting, a value the mirror holds is what the device was heard to hold, and no move.
      if (own) {
        this.markChanged(n.path);
        this.tellDevice(n.path, n.value);
        awaited!.heldOwn = false;
      }
      return;
    }
    this.mirror.set(n.path, n.value);
    this.markChanged(n.path);
    if (own) {
      this.tellDevice(n.path, n.value);
      // The move is on screen: a refusal that later puts the same value back moves nothing.
      if (awaited) awaited.heldOwn = false;
    }
  }

  /** A count that moves on every change to the mirror, for whatever keeps what it worked out from the values. */
  get revision(): number {
    return this.changes;
  }

  get kind(): string {
    return this.transport?.kind ?? "detached";
  }

  /** Synchronous read of the mirror. `fallback` covers a path never written. */
  get<T extends ParamValue>(path: ParamPath, fallback: T): T {
    const v = this.mirror.get(path);
    return (v === undefined ? fallback : v) as T;
  }

  num(path: ParamPath, fallback = 0): number {
    const v = this.mirror.get(path);
    return typeof v === "number" ? v : fallback;
  }

  bool(path: ParamPath, fallback = false): boolean {
    const v = this.mirror.get(path);
    return typeof v === "boolean" ? v : fallback;
  }

  str(path: ParamPath, fallback = ""): string {
    const v = this.mirror.get(path);
    return typeof v === "string" ? v : fallback;
  }

  has(path: ParamPath): boolean {
    return this.mirror.has(path);
  }

  /** Every mirrored path, for whatever takes the whole state in. */
  paths(): ParamPath[] {
    return [...this.mirror.keys()];
  }

  /** Every mirrored path under `prefix`, for screens that enumerate a subtree. */
  pathsUnder(prefix: ParamPath): ParamPath[] {
    return this.paths().filter((p) => inSubtree(p, prefix));
  }

  /**
   * The writes that go with an edit. The store holds one rule and knows
   * nothing of what it decides; the caller supplies the meaning. The function
   * returned lets the rule go: the rule it replaced is held again, unless
   * another rule has since taken its place.
   */
  setWriteRule(rule: WriteRule | null): () => void {
    const previous = this.writeRule;
    this.writeRule = rule;
    return () => {
      if (this.writeRule === rule) this.writeRule = previous;
    };
  }

  /** The paths an edit of `path` to `value` carries a write onto. */
  carries(path: ParamPath, value: ParamValue): ParamPath[] {
    return this.writeRule ? [...this.writeRule(path, value)].map(([p]) => p) : [];
  }

  /**
   * The paths whose values the screens keep for themselves. The store knows
   * nothing of which they are; the caller supplies the meaning. The function
   * returned lets it go: the one it replaced is held again, unless another has
   * since taken its place.
   */
  setScreenOnly(screenOnly: ((path: ParamPath) => boolean) | null): () => void {
    const previous = this.screenOnly;
    const held = screenOnly ?? (() => false);
    this.screenOnly = held;
    return () => {
      if (this.screenOnly === held) this.screenOnly = previous;
    };
  }

  /**
   * The paths no edit may write. The store knows nothing of why; the caller
   * supplies the meaning. An edit that would write one of them, or one that
   * carries a write onto one, is refused whole, as though it had not been made,
   * and reported to no one: the mirror keeps what it held and nothing goes to
   * the transport. An edit of the value one holds already, with no write to it
   * awaiting the device, writes nothing and is not refused; nor is a write an
   * edit carries of that value. A
   * value put back by `restore` is not an edit and is not refused. The function
   * returned lets it go: the one it replaced is held again, unless another has
   * since taken its place.
   */
  setLocked(locked: ((path: ParamPath) => boolean) | null): () => void {
    const previous = this.locked;
    const held = locked ?? (() => false);
    this.locked = held;
    return () => {
      if (this.locked === held) this.locked = previous;
    };
  }

  /**
   * Edit a value: mirror it now, send it to the device, revert on rejection.
   * The edit and the writes its rule carries go to the transport together, or
   * none of them does, as with `operation`. Returns the write promise so
   * callers that must sequence can await it; UI handlers ignore it.
   */
  set(path: ParamPath, value: ParamValue): Promise<void> {
    if (this.counting) {
      this.count(path, value, true, true);
      return Promise.resolve();
    }
    if (this.locked(path)) {
      if (this.edit && this.wouldSend(path, value, false)) this.lockRefused = true;
      return Promise.resolve();
    }
    return this.together(() => this.write(path, value, true));
  }

  /**
   * Put back a value stored together with every value it depends on (a scene,
   * a settings file), writing many in order. It carries none of the writes an
   * edit carries.
   */
  restore(path: ParamPath, value: ParamValue): Promise<void> {
    if (this.counting) {
      this.count(path, value, false, false);
      return Promise.resolve();
    }
    return this.together(() => this.write(path, value, false));
  }

  /**
   * The paths the edits `op` makes would write, each write their rule carries
   * included, with nothing written: each of them is refused while it is held
   * shut. A value the mirror holds already writes nothing and does not count,
   * unless an edit's own write to the path awaits the device, which sends it
   * again. `op` runs against the mirror, which is put back as it was once it
   * returns; nothing goes to the transport and no listener hears of it. `op` is
   * synchronous: a promise it returns is refused, since what it would do after
   * its first await would be written.
   */
  writesOf(op: () => void): ParamPath[] {
    if (this.counting) {
      op();
      return [];
    }
    const counting: NonNullable<DeviceStore["counting"]> = { paths: [], held: [] };
    this.counting = counting;
    let result: unknown;
    try {
      result = op();
    } finally {
      this.counting = null;
      for (const [path, held] of counting.held.reverse()) {
        if (held === undefined) this.mirror.delete(path);
        else this.mirror.set(path, held);
      }
    }
    if (result instanceof Promise) throw new Error("writesOf counts a synchronous op");
    return [...new Set(counting.paths)];
  }

  /** Take `value` at `path` into the mirror while counting, and what the rule carries from it where `carry`;
   *  `counted` names the path among those written where the write would go out (`carried`: one the rule carries). */
  private count(path: ParamPath, value: ParamValue, carry: boolean, counted: boolean, carried = false): void {
    const counting = this.counting;
    if (!counting) return;
    if (counted && this.wouldSend(path, value, carried)) counting.paths.push(path);
    const previous = this.mirror.get(path);
    if (previous === value) return;
    counting.held.push([path, previous]);
    this.mirror.set(path, value);
    if (carry && this.writeRule) for (const [p, v] of this.writeRule(path, value)) this.count(p, v, true, true, true);
  }

  /** Whether a write of `value` to `path` would go out: a value the mirror holds already goes out again
   *  only as an edit's own write while an earlier write to the path awaits the device. */
  private wouldSend(path: ParamPath, value: ParamValue, carried: boolean): boolean {
    return this.mirror.get(path) !== value || (!carried && this.awaiting.has(path));
  }

  /**
   * Make the edits `op` makes as one operation, as a screen does when one
   * setting takes others with it. Each edit takes the mirror at once; their
   * writes, and the writes their rule carries, go to the transport in the order
   * they were made once `op` returns. Where the transport cannot write one of
   * their paths, none of them goes: the mirror goes back to what it held before
   * the operation, and the transport's refusal of each such path is reported
   * through `onWriteFailure`. A path `setScreenOnly` names holds nothing back:
   * its write goes with the others, and where the transport cannot write it, its
   * value stays in the mirror and is not sent, as with an edit to it. An
   * operation run inside another is part of it. `origin` says where the values
   * of the edits `op` makes come from (`WriteOrigin`): each of their writes goes
   * to the transport with it, and a write their rule carries goes without.
   */
  operation(op: () => void, origin?: WriteOrigin): void {
    const outer = this.origin;
    if (origin !== undefined) this.origin = origin;
    try {
      void this.together(() => {
        op();
        return Promise.resolve();
      });
    } finally {
      this.origin = outer;
    }
  }

  private together(op: () => Promise<void>): Promise<void> {
    if (this.edit) return op();
    const edit: Queued[] = [];
    this.edit = edit;
    this.lockRefused = false;
    let result: Promise<void>;
    try {
      result = op();
    } catch (error) {
      this.edit = null;
      this.lockRefused = false;
      this.undo(edit);
      throw error;
    }
    this.edit = null;
    if (this.lockRefused) {
      this.lockRefused = false;
      this.undo(edit);
      return result;
    }
    const t = this.transport;
    const unwritable = t ? edit.filter((q) => t.writable?.(q.path) === false) : [];
    const refused = unwritable.filter((q) => !this.screenOnly(q.path));
    if (!t || refused.length === 0) {
      // What is left that the transport cannot write is the screens' own, and
      // stays in the mirror unsent.
      for (const q of edit) {
        if (unwritable.includes(q)) q.drop();
        else q.send();
      }
      return result;
    }
    this.undo(edit);
    for (const q of refused) {
      const undone = this.pathChanges.get(q.path);
      t.write(q.path, q.value).then(undefined, (error: unknown) => {
        // The value taken back is what the refusal reports, while nothing has changed it since
        // and the store is still on the transport that refused it.
        const putBack = this.transport === t && this.pathChanges.get(q.path) === undone;
        const restored = this.mirror.get(q.path);
        for (const l of [...this.failureListeners]) l({ path: q.path, attempted: q.value, restored, putBack, error });
      });
    }
    return result;
  }

  /** Put the mirror back to what it held before `edit`, last write first, and send none of it. */
  private undo(edit: Queued[]): void {
    for (const q of [...edit].reverse()) {
      // A write that sent again the value the mirror held has nothing to put back.
      if (this.mirror.get(q.path) === q.previous) continue;
      if (q.previous === undefined) this.mirror.delete(q.path);
      else this.mirror.set(q.path, q.previous);
      this.markChanged(q.path);
    }
    for (const q of edit) q.drop();
  }

  private write(path: ParamPath, value: ParamValue, carry: boolean, carried = false): Promise<void> {
    if (carried && this.locked(path)) {
      if (this.wouldSend(path, value, true)) this.lockRefused = true;
      return Promise.resolve();
    }
    const previous = this.mirror.get(path);
    const origin = carried ? undefined : this.origin;
    // A value the mirror already holds is sent again only while an earlier
    // write to the path awaits the device, and never as a write a rule carries.
    // A copy's value goes out with its origin even where a write this edit
    // carried has put it on the path already, so the transport hears it as the copy's.
    const carriedHere = origin !== undefined && this.edit?.some((q) => q.path === path) === true;
    if (previous === value && !carriedHere && (carried || !this.awaiting.has(path))) return Promise.resolve();
    this.mirror.set(path, value);
    // A value sent again changes nothing on screen, and its listeners hear of no change: a screen
    // that writes what it shows as it draws would otherwise be drawn again on its own write, for as
    // long as the write awaits the device.
    if (previous !== value) this.markChanged(path);
    // Each write the rule adds takes the mirror now and goes with this edit. A
    // rule that points back at the path it was given stops on the guard above,
    // which has already taken the new value.
    if (carry && this.writeRule) for (const [p, v] of this.writeRule(path, value)) void this.write(p, v, true, true);

    const t = this.transport;
    if (!t) return Promise.resolve();
    return new Promise<void>((resolve) => {
      const queued: Queued = { path, value, previous, send: () => resolve(this.send(t, path, value, previous, origin)), drop: () => resolve() };
      if (this.edit) this.edit.push(queued);
      else queued.send();
    });
  }

  /** Send one write the mirror has taken, and go back to what the device holds if it is refused. */
  private send(t: DeviceTransport, path: ParamPath, value: ParamValue, previous: ParamValue | undefined, origin?: WriteOrigin): Promise<void> {
    const awaited = this.awaiting.get(path) ?? { newest: 0, sent: 0, open: 0, held: previous, heldOwn: false, heard: 0 };
    const n = ++this.writes;
    awaited.newest = n;
    awaited.open++;
    this.awaiting.set(path, awaited);
    const settle = (): void => {
      if (--awaited.open === 0 && this.awaiting.get(path) === awaited) this.awaiting.delete(path);
    };
    const sent = (): void => {
      awaited.sent = n;
    };
    const written = origin === undefined ? t.write(path, value, sent) : t.write(path, value, sent, origin);
    return written.then(
      (held) => {
        // What the transport reports the device holding after the write is
        // taken as what it holds, unless the device announced a value after the
        // write was sent or a later write's answer came first.
        if (awaited.heard < n) {
          awaited.held = held;
          awaited.heldOwn = false;
          awaited.heard = n;
        }
        settle();
      },
      (error: unknown) => {
        const onThisTransport = this.awaiting.get(path) === awaited;
        settle();
        // A refused write goes back to what the device holds only while it is
        // the newest write to the path on the transport the store is on and is
        // still on screen; a later write, a value the device announced since, or
        // a snapshot the store has moved onto, stays.
        const putBack = onThisTransport && awaited.newest === n && this.mirror.get(path) === value;
        if (putBack) {
          if (awaited.held === undefined) this.mirror.delete(path);
          else this.mirror.set(path, awaited.held);
          // The device may hold the value the screen shows already, which is no change, unless a move
          // of its own reaches the screen with it: a redraw is asked for then, as for one a notify brings.
          if (awaited.held !== value || awaited.heldOwn) this.markChanged(path);
          // A move of the device's own, held back while the write was to go out, reaches the screen now.
          if (awaited.heldOwn && awaited.held !== undefined) {
            awaited.heldOwn = false;
            this.tellDevice(path, awaited.held);
          }
        }
        const restored = this.mirror.get(path);
        for (const l of [...this.failureListeners]) {
          l({ path, attempted: value, restored, putBack, error });
        }
      },
    );
  }

  onChange(listener: ChangeListener): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  onWriteFailure(listener: (f: WriteFailure) => void): () => void {
    this.failureListeners.add(listener);
    return () => this.failureListeners.delete(listener);
  }

  /**
   * Tell `listener` of each move the device makes of its own once it is on
   * screen: a value announced in a notify that is not an echo of a write and
   * differs from what the device was last heard to hold, when the mirror takes
   * it, or when the device moves onto the value a write still awaiting it shows
   * (a redraw is asked for then). A move announced while a write to the path has
   * yet to go out is heard only if a refusal later puts it on screen. A value
   * announced again is no move.
   */
  onDeviceValue(listener: (path: ParamPath, value: ParamValue) => void): () => void {
    this.deviceListeners.add(listener);
    return () => this.deviceListeners.delete(listener);
  }

  private tellDevice(path: ParamPath, value: ParamValue): void {
    for (const l of [...this.deviceListeners]) l(path, value);
  }

  /**
   * Tell `listener` just before an attach moves the store onto its new
   * transport, while `kind` and the mirror are still the old transport's.
   */
  onBeforeMove(listener: () => void): () => void {
    this.moveListeners.add(listener);
    return () => this.moveListeners.delete(listener);
  }

  /**
   * Run `work` with the change notification held back, and deliver everything
   * it changed as one notification once it settles, whether it succeeds or
   * throws. The writes it makes reach the mirror and the transport as they
   * would without it.
   */
  async batch(work: () => Promise<void>): Promise<void> {
    this.holding++;
    try {
      await work();
    } finally {
      this.holding--;
      if (this.holding === 0) this.flush();
    }
  }

  /** Deliver any coalesced changes immediately (tests, and forced repaints). */
  flush(): void {
    if (this.pending.size === 0) return;
    const batch = this.pending;
    this.pending = new Set();
    this.flushScheduled = false;
    for (const l of [...this.listeners]) l(batch);
  }

  private markChanged(path: ParamPath): void {
    this.changes++;
    this.pathChanges.set(path, (this.pathChanges.get(path) ?? 0) + 1);
    this.pending.add(path);
    if (this.flushScheduled) return;
    this.flushScheduled = true;
    queueMicrotask(() => {
      this.flushScheduled = false;
      if (this.holding === 0) this.flush();
    });
  }
}

export function clamp(v: number, min: number, max: number): number {
  return v < min ? min : v > max ? max : v;
}
