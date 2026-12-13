import type { ParamPath } from "../device/path";
import type { UnitOp } from "../device/unit";
import type { LockTarget } from "./locks";
import { setSpokenAttr } from "./spoken";
// Element construction. Small on purpose: the screens are laid out in CSS, and
// this only removes the createElement / append boilerplate around that.

export interface ElOptions {
  class?: string;
  text?: string;
  title?: string;
  /** Inline styles. A name that starts with `--` sets a custom property. */
  style?: Partial<CSSStyleDeclaration> & Record<string, string>;
  attrs?: Record<string, string>;
  /** Makes the element a button-like control: role, tabindex and Enter/Space. */
  onTap?: (ev: Event) => void;
  children?: (Node | null | undefined | false)[];
}

export function el<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  options: ElOptions = {},
): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  if (options.class) node.className = options.class;
  if (options.text !== undefined) node.textContent = options.text;
  if (options.title) node.title = options.title;
  if (options.style) {
    // A custom property has to go through setProperty; assigning it as a plain
    // key sets nothing and reports no error.
    for (const [name, value] of Object.entries(options.style)) {
      if (typeof value !== "string") continue;
      if (name.startsWith("--")) node.style.setProperty(name, value);
      else Object.assign(node.style, { [name]: value });
    }
  }
  if (options.attrs) for (const [k, v] of Object.entries(options.attrs)) setSpokenAttr(node, k, v);
  if (options.onTap) makeTappable(node, options.onTap);
  if (options.children) {
    for (const c of options.children) if (c) node.appendChild(c);
  }
  return node;
}

/** Anything that answers a pointer for itself. */
export const INTERACTIVE = "button, [role='button'], [role='slider'], [role='spinbutton']";

let tapping: HTMLElement | null = null;

/**
 * The control whose touch or key is being answered, while its handler runs,
 * wherever the touch left the page's focus.
 */
export function tappedControl(): HTMLElement | null {
  return tapping;
}

/** Whether `ev` comes from a control inside `node`, which answers it for itself. */
export function fromInnerControl(ev: Event, node: Element): boolean {
  const inner = (ev.target as HTMLElement).closest(INTERACTIVE);
  return inner !== null && inner !== node;
}

/**
 * The step that finds, once `root` is drawn again, the control drawn in the place of `node`, which stands inside
 * `root` now: the control of the same kind at the same place, or else the one control of that kind with the same
 * words. A control's kind is its tag and its classes, less the ones naming its state.
 */
export function placeOf(root: Element, node: Element): () => Element | undefined {
  const kind = (n: Element): string => [n.tagName, ...[...n.classList].filter((c) => !c.startsWith("is-"))].join(" ");
  const was = kind(node);
  const path: number[] = [];
  for (let n: Element = node; n !== root && n.parentElement; n = n.parentElement) {
    path.unshift([...n.parentElement.children].indexOf(n));
  }
  return () => {
    let found: Element | undefined = root;
    for (const i of path) found = found?.children[i];
    if (!found || found === root || kind(found) !== was) {
      const alike = [...root.querySelectorAll(node.tagName)].filter((n) => kind(n) === was && n.textContent === node.textContent);
      found = alike.length === 1 ? alike[0] : undefined;
    }
    return found;
  };
}

/** How many page pixels each of the glass's own pixels is drawn across. */
export function drawnScale(glass: HTMLElement): number {
  return glass.getBoundingClientRect().width / glass.offsetWidth || 1;
}

/**
 * Turn any element into an activatable control. The unit's screen is a touch
 * panel with no keyboard, but the simulator runs in a browser, so every touch
 * target is also reachable by Tab and activated by Enter or Space.
 */
export function makeTappable(node: HTMLElement, handler: (ev: Event) => void): void {
  if (!node.hasAttribute("role") && node.tagName !== "BUTTON") node.setAttribute("role", "button");
  if (!node.hasAttribute("tabindex")) node.tabIndex = 0;
  nameAims(node, handler);
  const fire = (ev: Event): void => {
    // A control the embedding page holds shut answers no touch and no key.
    if (node.classList.contains(LOCKED_CLASS)) return;
    const outer = tapping;
    tapping = node;
    try {
      handler(ev);
    } finally {
      tapping = outer;
    }
  };
  node.addEventListener("click", (ev) => {
    // A control inside a tappable area owns its own clicks and keys: without this,
    // a button or a value box would also fire whatever the area does.
    if (fromInnerControl(ev, node)) return;
    fire(ev);
  });
  // A key acts where a finger would: the control answers when the key is let go,
  // not when it goes down, and only where the same control took the key.
  let taken = false;
  node.addEventListener("keydown", (ev) => {
    if ((ev.key !== "Enter" && ev.key !== " ") || fromInnerControl(ev, node)) return;
    ev.preventDefault();
    taken = true;
  });
  node.addEventListener("keyup", (ev) => {
    if ((ev.key !== "Enter" && ev.key !== " ") || !taken) return;
    ev.preventDefault();
    taken = false;
    fire(ev);
  });
  node.addEventListener("blur", () => {
    taken = false;
  });
}

/** The class a control the embedding page holds shut carries (src/ui/locks.ts). */
export const LOCKED_CLASS = "is-held-shut";

/** The data attribute, by dataset key, that names each kind of target a control carries, as a JSON list of names. */
export const LOCK_KEYS = { path: "lockPath", screen: "lockScreen", op: "lockOp" } as const;

/** The data attribute, by dataset key, that marks a control whose targets are worked out each time the glass is drawn. */
export const LIVE_LOCK_KEY = "lockLive";

const targetName = (target: LockTarget): string =>
  target.kind === "path" ? target.path : target.kind === "screen" ? target.id : target.op;

/** The targets each control named afresh at every drawing does, as they stand now. */
const LIVE_NAMES = new WeakMap<Element, () => readonly LockTarget[]>();

/** Every target `node` does: the ones named as it was built, then the ones it names afresh, as they stand now. */
export function lockTargets(node: HTMLElement | SVGElement): LockTarget[] {
  const fixed = (Object.keys(LOCK_KEYS) as LockTarget["kind"][]).flatMap((kind) => {
    const raw = node.dataset[LOCK_KEYS[kind]];
    return raw === undefined ? [] : (JSON.parse(raw) as string[]).map((name) => targetOf(kind, name));
  });
  return [...fixed, ...(LIVE_NAMES.get(node)?.() ?? [])];
}

const targetOf = (kind: LockTarget["kind"], name: string): LockTarget =>
  kind === "path" ? { kind, path: name } : kind === "screen" ? { kind, id: name } : { kind, op: name as UnitOp["kind"] };

/** The names of the targets of `kind` that `node` carries, the ones it names afresh included, as they stand now. */
export function lockNames(node: HTMLElement | SVGElement, kind: LockTarget["kind"]): string[] {
  return [...new Set(lockTargets(node).flatMap((t) => (t.kind === kind ? [targetName(t)] : [])))];
}

/** Name `target` as one thing `node` does, so the page holding `target` shut holds `node` shut. A control names
 *  each of the targets it does, and the page holding any one of them holds it. */
export function lockable<T extends HTMLElement | SVGElement>(node: T, target: LockTarget): T {
  const name = targetName(target);
  const raw = node.dataset[LOCK_KEYS[target.kind]];
  const names = raw === undefined ? [] : (JSON.parse(raw) as string[]);
  if (!names.includes(name)) node.dataset[LOCK_KEYS[target.kind]] = JSON.stringify([...names, name]);
  return node;
}

/** Name `path` as a value `node` writes. */
export function writes<T extends HTMLElement | SVGElement>(node: T, path: ParamPath): T {
  return lockable(node, { kind: "path", path });
}

const AIMS = new WeakMap<object, readonly LockTarget[]>();
const LIVE_AIMS = new WeakMap<object, () => readonly LockTarget[]>();

/**
 * `handler`, named as doing `target` (or each of several): a control made tappable with it is named so as well.
 * Given as a function, the targets are worked out each time the glass is drawn, for a control that outlives the
 * values its targets depend on: a dialog's [OK] or a list's option stays up while the unit moves a value under it.
 */
export function aimed<F extends (...args: never[]) => unknown>(
  handler: F,
  target: LockTarget | readonly LockTarget[] | (() => readonly LockTarget[]),
): F {
  if (typeof target === "function") LIVE_AIMS.set(handler, target);
  else AIMS.set(handler, "kind" in target ? [target] : target);
  return handler;
}

/** `handler`, named as doing what `from` was named as doing, the targets worked out afresh included. */
export function aimedAs<F extends (...args: never[]) => unknown>(handler: F, from: object): F {
  const fixed = AIMS.get(from);
  if (fixed) AIMS.set(handler, fixed);
  const live = LIVE_AIMS.get(from);
  if (live) LIVE_AIMS.set(handler, live);
  return handler;
}

/** What `handler` was named as doing, as it stands now, where it was named; nothing where it was not. */
export function aimOf(handler: object): readonly LockTarget[] {
  return [...(AIMS.get(handler) ?? []), ...(LIVE_AIMS.get(handler)?.() ?? [])];
}

/** Name on `node` what `handler` was named as doing: the fixed targets now, the others each time the glass is drawn. */
export function nameAims(node: HTMLElement | SVGElement, handler: object): void {
  for (const aim of AIMS.get(handler) ?? []) lockable(node, aim);
  const live = LIVE_AIMS.get(handler);
  if (!live) return;
  LIVE_NAMES.set(node, live);
  node.dataset[LIVE_LOCK_KEY] = "";
}

/** `handler`, named as writing `path` (or each of several, or the ones a function gives each time the glass is drawn). */
export function writing<F extends (...args: never[]) => unknown>(
  path: ParamPath | readonly ParamPath[] | (() => readonly ParamPath[]),
  handler: F,
): F {
  const targets = (paths: readonly ParamPath[]): LockTarget[] => paths.map((p) => ({ kind: "path", path: p }) as const);
  return aimed(handler, typeof path === "function" ? () => targets(path()) : targets(typeof path === "string" ? [path] : path));
}

export function clear(node: HTMLElement): void {
  while (node.firstChild) node.removeChild(node.firstChild);
}

export function setPressed(node: HTMLElement, on: boolean): void {
  node.classList.toggle("is-on", on);
  node.setAttribute("aria-pressed", on ? "true" : "false");
}

/** A control that cannot be used is greyed and marked out of reach, so it neither sinks under a press nor reads as usable. */
export function markShut(node: HTMLElement, shut: boolean): HTMLElement {
  if (shut) {
    node.classList.add("is-disabled");
    node.setAttribute("aria-disabled", "true");
  }
  return node;
}

/** What the unit prints where a level is off rather than at a number of dB. */
export const OFF_MARK = "-\u221e";

/**
 * Format a level in dB the way the unit's value boxes do. Only the fader's off
 * notch reads -∞; -96.0 is the lowest level it can actually hold and prints as
 * a number.
 */
export function formatDb(value: number, digits = 2): string {
  if (value < -96) return OFF_MARK;
  return value.toFixed(digits);
}

/** Format a level on a whole-decibel grid the way the unit does: whole dB, any fraction cut toward zero. */
export function formatWholeDb(value: number): string {
  return formatDb(Math.trunc(value) || 0, 0);
}

/** The level below which a fader prints one decimal instead of two. */
const LEVEL_COARSE_DB = -10;

/** Format a fader level the way the unit does: two decimals, one from -10 dB down. */
export function formatLevel(value: number): string {
  return formatDb(value, value <= LEVEL_COARSE_DB ? 1 : 2);
}

/** Format a head-amp gain the way the unit does: whole dB, with a sign over zero. */
export function formatGain(value: number): string {
  const v = Math.round(value);
  return v > 0 ? `+${v}` : String(v);
}

/** Format a pan/balance position the way the unit labels it: L63 … C … R63. */
export function formatPan(value: number): string {
  const v = Math.round(value);
  if (v === 0) return "C";
  return v < 0 ? `L${-v}` : `R${v}`;
}

/** The unit a frequency is printed in: Hz up to a kilohertz, kHz above it. */
export function hzUnit(hz: number): string {
  return hz >= HZ_IN_KHZ ? "kHz" : "Hz";
}

/** A frequency to three significant figures, in kHz from a kilohertz up. */
export function formatHz(hz: number): string {
  const v = hz >= HZ_IN_KHZ ? hz / HZ_IN_KHZ : hz;
  const decimals = (x: number): number => (x >= 100 ? 0 : x >= 10 ? 1 : 2);
  // A value that rounds up to 10 or 100 takes one decimal fewer.
  return v.toFixed(decimals(Number(v.toFixed(decimals(v)))));
}

const HZ_IN_KHZ = 1000;
