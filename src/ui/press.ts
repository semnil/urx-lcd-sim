// A control drawn with a band under its face sinks while a pointer or the Enter
// or Space key holds it down: the face slides down the depth of the band and
// covers it. A mouse or a pen let go anywhere in the box the control had at
// rest lands on it.

import { activeIn } from "./active";
import { INTERACTIVE, placeOf } from "./dom";

/**
 * The depth of the band a computed `box-shadow` draws along an element's bottom
 * edge: the deepest inset shadow standing straight up from the bottom with no
 * blur. 0 where there is none.
 */
export function bandDepth(boxShadow: string): number {
  let depth = 0;
  for (const shadow of splitShadows(boxShadow)) {
    if (!/\binset\b/.test(shadow)) continue;
    // Colours carry numbers of their own, so they go before the lengths are read.
    const lengths = shadow
      .replace(/rgba?\([^)]*\)|hsla?\([^)]*\)|var\([^)]*\)|#[0-9a-f]{3,8}\b|\binset\b|\b[a-z]+\b/gi, " ")
      .trim()
      .split(/\s+/)
      .filter(Boolean)
      .map((v) => Number.parseFloat(v));
    const [x = Number.NaN, y = Number.NaN, blur = 0] = lengths;
    if (x === 0 && y < 0 && blur === 0) depth = Math.max(depth, -y);
  }
  return depth;
}

/** The shadows of a `box-shadow` list, split at the commas outside parentheses. */
function splitShadows(list: string): string[] {
  const out: string[] = [];
  let depth = 0;
  let start = 0;
  for (let i = 0; i < list.length; i++) {
    const c = list[i];
    if (c === "(") depth++;
    else if (c === ")") depth--;
    else if (c === "," && depth === 0) {
      out.push(list.slice(start, i));
      start = i + 1;
    }
  }
  out.push(list.slice(start));
  return out.map((s) => s.trim()).filter((s) => s && s !== "none");
}

/** The keys that press the control holding the focus. */
const PRESS_KEYS = new Set(["Enter", " "]);

/** The holder of a sunk control that is the key rather than a pointer. */
const KEY = "key";

/** What `attachPress` hands back. */
export interface Press {
  /** Stop listening, and let every control rise. */
  off(): void;
  /**
   * Before the screen is drawn again: the step that, once it is drawn, sinks the
   * control drawn in the place of each one held down, held by the same pointers or
   * key and marked `is-carried`, as it is down already and does not slide down again.
   * The control in the place is the held one only where it and the boxes around it
   * carry the same names; a holder whose control has none keeps nothing down.
   */
  carry(): () => void;
}

/**
 * Sink the banded control each pointer presses inside `root` until that pointer
 * lets go or is cancelled, and the one holding the focus while Enter or Space is
 * down: `is-pressed` on it, the band's depth in `--press`, its four corner radii
 * in `--press-radius`, and its translate moved down by `--press-at`, which the
 * style takes from 0 to the depth. A square control whose band is drawn by the
 * face under it takes the depth and the corners from that face, and carries
 * `is-pressed-layer` as well. A pointer that presses again lets its last
 * control rise first, and a control two of them hold
 * sinks once and rises when the last of them lets go. While the key is
 * down, the control the focus comes back to after the screen is drawn again sinks
 * in the place of the one the key went down on; the focus moving to another
 * control while that one is still on the glass, a dialog the key opened taking it
 * included, lets it rise and sinks nothing. A control out of reach, and one
 * carrying `data-press="none"` because this touch only brings the focus to it,
 * does not sink. The window losing the focus lets every control rise.
 */
export function attachPress(root: HTMLElement): Press {
  // The control each pointer, by its id, and the key keep down.
  const held = new Map<number | typeof KEY, HTMLElement>();
  // The control the key went down on, band or none.
  let keyed: Element | null = null;
  const release = (holder: number | typeof KEY): void => {
    const node = held.get(holder);
    held.delete(holder);
    if (!node || [...held.values()].includes(node)) return;
    node.classList.remove("is-pressed", "is-pressed-layer", "is-carried");
    for (const prop of ["--press", "--press-radius", "translate"]) node.style.removeProperty(prop);
  };
  const sink = (holder: number | typeof KEY, target: EventTarget | null, carried = false): void => {
    release(holder);
    const node = target instanceof Element ? target.closest<HTMLElement>(INTERACTIVE) : null;
    if (!node || !root.contains(node) || node.matches(":disabled, [aria-disabled='true'], [data-press='none']")) return;
    // A control another holder keeps down is down already.
    if (![...held.values()].includes(node)) {
      const style = getComputedStyle(node);
      // A control a screen reader reaches keeps square corners and draws its face,
      // band and all, on the layer under what it holds (lcd.css, "Square controls").
      const face = getComputedStyle(node, "::before");
      const layered = bandDepth(style.boxShadow) <= 0 && bandDepth(face.boxShadow) > 0;
      const drawn = layered ? face : style;
      const depth = bandDepth(drawn.boxShadow);
      if (depth <= 0) return;
      const [x = "0px", y = "0px"] = !style.translate || style.translate === "none" ? [] : style.translate.split(/\s+/);
      node.style.setProperty("--press", `${depth}px`);
      const corners = [drawn.borderTopLeftRadius, drawn.borderTopRightRadius, drawn.borderBottomRightRadius, drawn.borderBottomLeftRadius];
      node.style.setProperty("--press-radius", corners.map((r) => r || "0px").join(" "));
      node.style.setProperty("translate", `${x} calc(${y} + var(--press-at))`);
      node.classList.add("is-pressed");
      node.classList.toggle("is-pressed-layer", layered);
      if (carried) node.classList.add("is-carried");
    }
    held.set(holder, node);
  };
  // The box at rest of the sunk control each mouse or pen pointer was given to. The face slides down
  // out of that box, so a mouse or a pen let go on the strip the face left at its top would land on what
  // lies behind. The sunk control takes the pointer while it stands in that box, so a release anywhere
  // in the box lands on the control. A touch is taken by the element it went down on already.
  const taken = new Map<number, { node: HTMLElement; rest: DOMRect }>();
  const inside = (ev: PointerEvent, rest: DOMRect): boolean =>
    ev.clientX >= rest.left && ev.clientX < rest.right && ev.clientY >= rest.top && ev.clientY < rest.bottom;
  const capture = (ev: PointerEvent, from: Element | null, rest: DOMRect | undefined): void => {
    const node = held.get(ev.pointerId);
    if (!node || !rest || ev.pointerType === "touch" || !node.classList.contains("is-pressed")) return;
    // A control that takes the pointer itself keeps it.
    for (let n = from; n; n = n.parentElement) if (n.hasPointerCapture?.(ev.pointerId)) return;
    try {
      node.setPointerCapture(ev.pointerId);
    } catch {
      return;
    }
    taken.set(ev.pointerId, { node, rest });
  };
  const onPointer = (ev: PointerEvent): void => {
    const from = ev.target instanceof Element ? ev.target : null;
    const rest = from?.closest<HTMLElement>(INTERACTIVE)?.getBoundingClientRect();
    sink(ev.pointerId, ev.target);
    capture(ev, from, rest);
  };
  // Out of the box the control lets the pointer go, and back in it takes it again.
  const onPointerMove = (ev: PointerEvent): void => {
    const take = taken.get(ev.pointerId);
    if (!take || held.get(ev.pointerId) !== take.node) return;
    const has = take.node.hasPointerCapture?.(ev.pointerId) === true;
    if (inside(ev, take.rest) === has) return;
    try {
      if (has) take.node.releasePointerCapture(ev.pointerId);
      else if (take.node.isConnected) take.node.setPointerCapture(ev.pointerId);
    } catch {
      // A pointer the browser no longer counts as down takes no capture.
    }
  };
  // A control a pointer was given to and then let go outside it answers no click: some engines (WebKit)
  // still send the click to it.
  let refused: HTMLElement | null = null;
  const onClick = (ev: MouseEvent): void => {
    // The glass may stand in a shadow tree, whose nodes the window hears the click from its host.
    const target = ev.composedPath()[0];
    if (!refused || !(target instanceof Node) || !refused.contains(target)) return;
    ev.stopImmediatePropagation();
    ev.preventDefault();
  };
  const onPointerEnd = (ev: PointerEvent): void => {
    const take = taken.get(ev.pointerId);
    taken.delete(ev.pointerId);
    if (take && !inside(ev, take.rest)) {
      const node = (refused = take.node);
      // The click a release brings is sent before any timer runs.
      setTimeout(() => {
        if (refused === node) refused = null;
      }, 0);
    }
    release(ev.pointerId);
  };
  // The keyed control sinks while it holds the focus. Once a redraw has replaced
  // it, the element the focus lands on takes its place.
  const follow = (focused: Element | null): void => {
    if (keyed && !keyed.isConnected && focused) keyed = focused;
    if (keyed && keyed === focused) sink(KEY, focused);
    else release(KEY);
  };
  const onKeyDown = (ev: KeyboardEvent): void => {
    if (!PRESS_KEYS.has(ev.key) || ev.isComposing || keyed?.isConnected) return;
    keyed = ev.target instanceof Element ? ev.target : null;
    follow(activeIn(root));
  };
  const onFocus = (ev: Event): void => {
    if (keyed) follow(ev.target instanceof Element ? ev.target : null);
  };
  const onKeyUp = (ev: KeyboardEvent): void => {
    if (!PRESS_KEYS.has(ev.key)) return;
    keyed = null;
    release(KEY);
  };
  const onBlur = (): void => {
    keyed = null;
    for (const holder of [...held.keys()]) release(holder);
  };
  root.addEventListener("pointerdown", onPointer);
  root.addEventListener("keydown", onKeyDown);
  root.addEventListener("focusin", onFocus);
  window.addEventListener("keyup", onKeyUp);
  window.addEventListener("pointermove", onPointerMove);
  window.addEventListener("click", onClick, true);
  window.addEventListener("pointerup", onPointerEnd);
  window.addEventListener("pointercancel", onPointerEnd);
  window.addEventListener("blur", onBlur);
  // The names a control and the boxes around it inside `root` carry, which tell a
  // strip's [ON] from another channel's [ON] drawn in the same place.
  const namesOf = (node: Element): string => {
    const names: string[] = [];
    for (let n: Element | null = node; n && n !== root; n = n.parentElement) {
      const name = n.getAttribute("aria-label");
      if (name !== null) names.push(name);
    }
    return names.join("\n");
  };
  const carry = (): (() => void) => {
    const places = [...held]
      .filter(([, node]) => root.contains(node))
      .map(([holder, node]) => ({ holder, node, find: placeOf(root, node), names: namesOf(node) }));
    return () => {
      for (const { holder, node, find, names } of places) {
        if (held.get(holder) !== node || node.isConnected) continue;
        const next = find();
        if (next && namesOf(next) === names) sink(holder, next, true);
      }
    };
  };
  const off = (): void => {
    onBlur();
    root.removeEventListener("pointerdown", onPointer);
    root.removeEventListener("keydown", onKeyDown);
    root.removeEventListener("focusin", onFocus);
    window.removeEventListener("keyup", onKeyUp);
    window.removeEventListener("pointermove", onPointerMove);
    window.removeEventListener("click", onClick, true);
    window.removeEventListener("pointerup", onPointerEnd);
    window.removeEventListener("pointercancel", onPointerEnd);
    window.removeEventListener("blur", onBlur);
  };
  return { off, carry };
}
