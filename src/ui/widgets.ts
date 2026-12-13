// The unit's on-screen controls.
//
// Each one is a control the user guide names in "Onscreen user interface":
// buttons that light when on, value boxes that take the pink TOUCH AND TURN
// border when touched, pulldown menus, list rows, dialog boxes, meters and the
// small rotary graphics on the channel strips.

import type { AppContext } from "../app/context";
import { clamp } from "../device/store";
import { levelBarShare } from "../model/dynamics";
import { CLIP_DB } from "../model/levels";
import type { ParamPath } from "../device/path";
import { LOCKED_CLASS, OFF_MARK, aimedAs, drawnScale, el, fromInnerControl, makeTappable, setPressed, writes, writing } from "./dom";
import { activeIn } from "./active";
import { Icons } from "./icons";
import type { NumericSpec } from "./param-spec";
import { KNOB_SIZE, KNOB_START_DEG, KNOB_SWEEP_DEG, formatValue, rangeAttrs, unitOf } from "./param-spec";
import { nameAsSpoken, setSpokenAttr } from "./spoken";

const SVG_NS = "http://www.w3.org/2000/svg";

export function button(label: string, onTap: () => void, extraClass = ""): HTMLElement {
  return el("button", { class: `btn ${extraClass}`.trim(), text: label, onTap });
}

/** The row of menu entries a top-level screen is made of. */
export function menuGrid(children: HTMLElement[], extraClass = ""): HTMLElement {
  return el("div", { class: `menu-grid ${extraClass}`.trim(), children });
}

/** An entry in a menu grid: the caption inside a plain framed button. */
export function menuButton(label: string, onTap: () => void): HTMLElement {
  // A name on one line stands a pixel higher than the middle of two.
  const lines = label.includes("\n") ? "" : " is-one-line";
  const node = el("button", { class: `menu-btn${lines}`, onTap, children: [el("span", { text: label })] });
  nameAsSpoken(node, label);
  return node;
}

/** A latching button: brighter when on, faint when off (user guide, Buttons). */
export function toggle(label: string, on: boolean, onTap: () => void, extraClass = ""): HTMLElement {
  const node = el("button", { class: `btn btn-toggle ${extraClass}`.trim(), text: label, onTap });
  nameAsSpoken(node, label);
  setPressed(node, on);
  return node;
}

/**
 * A button the unit carries that this simulator does not build: it stands where
 * the unit draws it and cannot be used. It is drawn rather than left out so the
 * screen keeps the unit's layout.
 */
export function unbuilt(label: string, extraClass = ""): HTMLElement {
  const node = el("button", { class: `btn btn-toggle ${extraClass} is-disabled`.trim(), text: label });
  node.disabled = true;
  return node;
}

/** How far a pointer travels before it is a drag rather than a tap. */
const DRAG_SLOP_PX = 4;

/**
 * Keep `node` carrying `cls` while the focus is on `key`: now, and whenever the
 * focus moves, for as long as the node stands on the glass.
 */
export function markFocus(ctx: AppContext, node: Element, key: string, cls = "is-focused"): void {
  ctx.focus.follow(node, () => node.classList.toggle(cls, ctx.focus.holds(key)));
}

/**
 * Follow the pointer that pressed in `start` on the window until it is let go or
 * cancelled, calling `move` on each of its moves and `end` at the end with the
 * event that ended it. Other pointers are not heard, and a mouse that moves with
 * no button held has been let go where the page did not hear it. The returned
 * function ends it early, with no event.
 */
function followPointer(start: PointerEvent, move: (m: PointerEvent) => void, end: (last?: PointerEvent) => void): () => void {
  const onMove = (m: PointerEvent): void => {
    if (m.pointerId !== start.pointerId) return;
    if (m.pointerType === "mouse" && m.buttons === 0) stop(m);
    else move(m);
  };
  const onUp = (u: PointerEvent): void => {
    if (u.pointerId === start.pointerId) stop(u);
  };
  const stop = (last?: PointerEvent): void => {
    window.removeEventListener("pointermove", onMove);
    window.removeEventListener("pointerup", onUp);
    window.removeEventListener("pointercancel", onUp);
    end(last);
  };
  window.addEventListener("pointermove", onMove);
  window.addEventListener("pointerup", onUp);
  window.addEventListener("pointercancel", onUp);
  return () => stop();
}

/**
 * Gestures each held by one pointer, from the press that takes it until that
 * pointer is let go or cancelled. A gesture holds the keys it is taken with, and
 * a press by another pointer on any key held meanwhile takes nothing.
 */
export class PointerHolds<K> {
  private readonly held = new Map<K, { pointerId: number; stop: () => void }>();

  /**
   * Whether the pointer that pressed in `ev` may take `keys`: not while another
   * pointer holds one of them. A pointer that presses while it holds one was let
   * go where the page did not hear it, and what it held ends here.
   */
  take(ev: PointerEvent, keys: readonly K[]): boolean {
    const holders = new Set(keys.flatMap((k) => this.held.get(k) ?? []));
    for (const h of holders) if (h.pointerId !== ev.pointerId) return false;
    for (const h of holders) h.stop();
    return true;
  }

  /** Follow `start`'s pointer as `followPointer` does, holding `keys` until it ends. Returns what ends it early. */
  follow(start: PointerEvent, keys: readonly K[], move: (m: PointerEvent) => void, end: (last?: PointerEvent) => void): () => void {
    const held = { pointerId: start.pointerId, stop: (): void => undefined };
    held.stop = followPointer(start, move, (last) => {
      for (const k of keys) if (this.held.get(k) === held) this.held.delete(k);
      end(last);
    });
    for (const k of keys) this.held.set(k, held);
    return held.stop;
  }
}

/** The values held by a drag, by path, for each store that holds them. */
const valueHolds = new WeakMap<AppContext["store"], PointerHolds<string>>();

function valueHoldsOf(ctx: AppContext): PointerHolds<string> {
  let holds = valueHolds.get(ctx.store);
  if (!holds) {
    holds = new PointerHolds();
    valueHolds.set(ctx.store, holds);
  }
  return holds;
}

/**
 * The bar the unit draws beside a list that does not fit: a well with a white
 * thumb covering the share of the list in view, and a pink rim while the list
 * is the thing being turned. `unit` is the pitch one row of the list takes, so
 * the thumb steps with the rows rather than with the pixels. `always` keeps the
 * bar up with a full thumb where the unit draws one whatever the list holds.
 * `gap` is what the bar adds to the list's heights before counting rows in them,
 * and `minThumb` the shortest the thumb draws. A list given `focus.keep` is
 * marked with its `key` and `keep` (`data-scroll-keep`): a redraw puts it where
 * the list of the same mark was scrolled, and a list of another mark starts
 * from its top.
 *
 * The returned node is positioned by the screen that owns it.
 */
export function scrollbar(
  target: HTMLElement,
  track: number,
  unit = 1,
  always = false,
  gap = unit > 1 ? unit - Math.round(unit * 0.8) : 0,
  minThumb = 0,
  focus?: { ctx: AppContext; key: string; keep?: string },
): HTMLElement {
  const thumb = el("div", { class: "scroll-thumb" });
  const bar = el("div", { class: "scrollbar", children: [thumb] });
  // The bar counts the list in rows, not in pixels. The gap after a row belongs
  // to the row, so a list of n rows is n units tall however it is spaced.
  const rows = (): { total: number; inView: number } => {
    return { total: (target.scrollHeight + gap) / unit, inView: (target.clientHeight + gap) / unit };
  };
  const thumbHeight = (): number => {
    const { total, inView } = rows();
    return Math.min(track, Math.max(minThumb, (track * Math.min(inView, total)) / total));
  };
  const size = (): void => {
    const { total, inView } = rows();
    const height = thumbHeight();
    thumb.style.height = `${height}px`;
    // The thumb travels the rest of the well while the list scrolls through the rows out of view.
    const hidden = total - inView;
    thumb.style.top = `${hidden > 0 ? ((track - height) * (target.scrollTop / unit)) / hidden : 0}px`;
    bar.hidden = !always && total <= inView;
  };
  target.addEventListener("scroll", size);
  // The list can hold the page's focus, so the keys scroll it.
  target.classList.add("scroll-host");
  target.tabIndex = -1;
  // A bar the knob can turn takes the focus when its list or the bar is touched,
  // or the keys bring the focus to the list itself, and wears the pink rim while it holds it.
  if (focus) {
    if (focus.keep !== undefined) target.dataset.scrollKeep = `${focus.key} ${focus.keep}`;
    markFocus(focus.ctx, bar, focus.key);
    for (const n of [target, bar]) n.addEventListener("pointerdown", () => focus.ctx.focus.takeKey(focus.key));
    target.addEventListener("focus", () => focus.ctx.focus.takeKey(focus.key));
  }

  // The unit scrolls a list by dragging it; the thumb can also be taken
  // directly. The gesture is followed on the window so it survives the pointer
  // leaving the list, and a drag that passed the slop swallows the click the
  // list would otherwise end it in, so a row under the finger does not fire.
  // The list and the thumb move as far on the screen as the pointer does, at
  // whatever scale the glass is drawn; the slop is measured on the page.
  // One pointer at a time drags the list, by its rows or by its thumb.
  const holds = new PointerHolds<HTMLElement>();
  const drag = (start: PointerEvent, reach: (moved: number) => number): void => {
    // The main button drags, as a finger and a pen's tip do; the other buttons do not.
    if (start.button !== 0 || !holds.take(start, [target])) return;
    const from = target.scrollTop;
    const glass = target.closest<HTMLElement>(".lcd");
    const scale = glass ? drawnScale(glass) : 1;
    let dragged = false;
    const swallow = (ev: Event): void => {
      ev.stopPropagation();
      ev.preventDefault();
    };
    const move = (m: PointerEvent): void => {
      const moved = m.clientY - start.clientY;
      if (!dragged && Math.abs(moved) < DRAG_SLOP_PX) return;
      dragged = true;
      target.scrollTop = from + reach(moved / scale);
    };
    const up = (): void => {
      if (!dragged) return;
      target.addEventListener("click", swallow, true);
      setTimeout(() => target.removeEventListener("click", swallow, true), 0);
    };
    holds.follow(start, [target], move, up);
  };

  // The browser does not scroll the list itself (`.scroll-host` in lcd.css): the wheel and the keys
  // move it here, a step being a row, or a browser's own arrow step where the list has no rows. They
  // reach it from the list and from whatever inside it holds the focus, and one a control inside it
  // has already taken (a row stepping the focus, a value turning) is that control's.
  const step = unit > 1 ? unit : KEY_STEP_PX;
  const scrollBy = (dy: number): boolean => {
    const before = target.scrollTop;
    target.scrollTop = before + dy;
    return target.scrollTop !== before;
  };
  target.addEventListener(
    "wheel",
    (ev) => {
      if (ev.defaultPrevented || ev.deltaY === 0 || ev.ctrlKey) return;
      const px = ev.deltaMode === WheelEvent.DOM_DELTA_LINE ? ev.deltaY * step : ev.deltaMode === WheelEvent.DOM_DELTA_PAGE ? ev.deltaY * target.clientHeight : ev.deltaY;
      // A list at its end leaves the wheel to the page, as a list the browser scrolls does.
      if (scrollBy(px)) ev.preventDefault();
    },
    { passive: false },
  );
  target.addEventListener("keydown", (ev) => {
    if (ev.defaultPrevented || ev.altKey || ev.ctrlKey || ev.metaKey) return;
    const page = Math.max(step, target.clientHeight - step);
    const by: Record<string, number> = { ArrowDown: step, ArrowUp: -step, PageDown: page, PageUp: -page, Home: -target.scrollHeight, End: target.scrollHeight };
    if (!(ev.key in by)) return;
    ev.preventDefault();
    scrollBy(by[ev.key]!);
  });

  // A finger on the rows or on the thumb scrolls the list and leaves the page where it is.
  target.style.touchAction = "none";
  thumb.style.touchAction = "none";
  target.addEventListener("pointerdown", (ev) => {
    target.focus({ preventScroll: true });
    drag(ev, (moved) => -moved);
  });
  thumb.addEventListener("pointerdown", (ev) => {
    target.focus({ preventScroll: true });
    const travel = track - thumbHeight();
    const range = target.scrollHeight - target.clientHeight;
    drag(ev, (moved) => (travel > 0 ? (moved / travel) * range : 0));
  });
  queueMicrotask(size);
  return bar;
}

/** How far an arrow key scrolls a box with no rows in a browser that scrolls it itself. */
const KEY_STEP_PX = 40;

/** The shortest thumb the bar of a carded list draws. */
export const LIST_THUMB_MIN_PX = 15;

/**
 * A tab down the side rail. The unit draws a glyph above the name, so the tab
 * takes one rather than being text alone. `said`, where given, is the name a
 * screen reader is handed in place of the one printed.
 */
export function sideTab(
  label: string,
  on: boolean,
  onTap: () => void,
  icon?: SVGSVGElement,
  extraClass = "",
  said?: string,
): HTMLElement {
  // The glyph's space is kept whether or not the tab has one, so a tab without
  // sets its name at the same height as the tabs beside it.
  const node = el("button", {
    class: `btn btn-toggle side-tab${label.includes("\n") ? " side-tab-wrapped" : ""} ${extraClass}`.trim(),
    onTap,
    children: [
      el("span", { class: "side-tab-icon", children: icon ? [icon] : [] }),
      el("span", { class: "side-tab-label", text: label }),
    ],
  });
  if (said === undefined) nameAsSpoken(node, label);
  else setSpokenAttr(node, "aria-label", said);
  setPressed(node, on);
  return node;
}

/** How many options the glass shows before a list has to open on a sheet. */
export const OPTIONS_ON_THE_GLASS = 5;

/** How many choices a sheet sets across, where the list does not say otherwise. */
const SHEET_COLUMNS = 4;

/** The sheet a list too long for the glass opens on, named after the setting. */
export function optionSheet(
  ctx: AppContext,
  label: string,
  options: () => readonly string[],
  current: () => string,
  onPick: (value: string) => void,
  columns = SHEET_COLUMNS,
  onClose: (() => void) | undefined,
  pickWrites: (value: string) => readonly ParamPath[],
): HTMLElement {
  return pickerSheet(ctx, {
    title: label,
    label,
    ...(onClose ? { onClose } : {}),
    // The unit can move the choices the sheet offers and the one it holds while it is up.
    follows: () => [options(), current()],
    build: (close) => {
      const offered = options();
      const held = current();
      const rows: (HTMLElement | null)[][] = [];
      for (let i = 0; i < offered.length; i += columns) {
        // What a choice writes can turn on values the unit can move while the sheet is up, as on a list.
        const row = offered.slice(i, i + columns).map((o) =>
          toggle(o, o === held, writing(() => pickWrites(o), () => {
            onPick(o);
            close();
            ctx.repaint();
          }), "source-btn"),
        );
        rows.push([...row, ...Array<null>(columns - row.length).fill(null)]);
      }
      return pickerGrid(rows);
    },
  });
}

/** A value drawn as a mark rather than written, or nothing where it is written. */
export type OptionFace = (value: string) => Element | null;

/** Put the mark `face` draws for `value` in place of the words in `node`, keeping the words as its name. */
export function drawFace(node: HTMLElement, value: string, face: OptionFace | undefined): HTMLElement {
  const mark = face?.(value);
  if (!mark) return node;
  node.replaceChildren(mark);
  setSpokenAttr(node, "aria-label", value);
  return node;
}

/** A box that shows its value and opens the list of values it can take, named by the setting it sets and its value. */
export function pulldown(
  ctx: AppContext,
  /** The value the box holds, read as the box and its list are drawn: an open list lights it again as the unit moves it. */
  value: () => string,
  /** The values it can take, read the same way where the unit can move them. */
  options: readonly string[] | (() => readonly string[]),
  onPick: (v: string) => void,
  look: Pick<OptionListSpec, "render" | "optionClass" | "listClass" | "place"> &
    Partial<Pick<OptionListSpec, "writes">> & {
    /** The setting the box sets, which leads the name a reader hears and names the sheet a long list opens on. */
    label: string;
    /** The value a pick writes (or each of several), which holds the box shut while the embedding page holds any of them shut. */
    path: ParamPath | readonly ParamPath[];
    open?: () => void;
    columns?: number;
    /** What the list marks as held, where the box prints the value by another name. */
    current?: () => string;
    /**
     * Draws a value as a mark, in the box and in the list on the glass. The sheet's
     * tiles carry names alone, so a long list that draws marks gives itself a place.
     */
    face?: OptionFace;
  },
): HTMLElement {
  const shown = value();
  const offered = typeof options === "function" ? options : (): readonly string[] => options;
  const node = el("div", {
    class: "pulldown",
    children: [drawFace(el("span", { class: "pulldown-value", text: shown }), shown, look.face), el("span", { class: "pulldown-mark" })],
  });
  const { label, path, open, columns, current, face, writes: pickWrites, ...list } = look;
  const paths = typeof path === "string" ? [path] : path;
  for (const p of paths) writes(node, p);
  // A choice on the list names what picking it writes: the value the box picks where nothing
  // more is given.
  const optionWrites = pickWrites ?? ((): readonly ParamPath[] => paths);
  const held = current ?? value;
  // A list the glass cannot hold opens on the sheet the unit opens a long list
  // on. A list that draws its own faces stays on the glass, since the sheet's
  // tiles carry names alone, and so does one the caller has given a place.
  const count = offered().length;
  const onSheet = !open && !list.render && !list.listClass && count > OPTIONS_ON_THE_GLASS;
  const render = face ? (o: string): Node => face(o) ?? document.createTextNode(o) : undefined;
  node.setAttribute("aria-haspopup", onSheet ? "dialog" : "listbox");
  // The box stands expanded while the list or the sheet it opens is up.
  const expand = (on: boolean): void => node.setAttribute("aria-expanded", String(on));
  if (!open) expand(false);
  makeTappable(
    node,
    open ??
      (onSheet
        ? () => {
            expand(true);
            optionSheet(ctx, label, offered, held, onPick, columns, () => expand(false), optionWrites);
          }
        : () => {
            expand(true);
            openOptions(ctx, {
              value: held,
              options: offered,
              onPick,
              anchor: node,
              onClose: () => expand(false),
              writes: optionWrites,
              ...(render ? { render } : {}),
              ...list,
            });
          }),
  );
  setSpokenAttr(node, "aria-label", `${label ? `${label}: ` : ""}${shown} (${count} options)`);
  return node;
}

/**
 * What a dialog, a sheet, a pulldown's list or a loading modal is to the shell that lays it over the
 * screen. While one is up the screen behind it takes no keys and no pointer, Tab
 * goes round the controls in it wherever the focus stands, and Escape does its
 * `cancel`.
 */
export interface Modal {
  /** What Escape does while it is the top layer. */
  cancel?: () => void;
  /** Takes it down. The shell sets it when it lays the modal over the screen. */
  close?: () => void;
}

const MODALS = new WeakMap<HTMLElement, Modal>();

/** The modal `node` is, where it is one. */
export function modalOf(node: HTMLElement): Modal | undefined {
  return MODALS.get(node);
}

/**
 * Mark `node` as a modal that nothing but itself takes down: while it is up the glass behind it is
 * inert, and Escape, which cancels a modal, leaves it alone.
 */
export function holdsModal<T extends HTMLElement>(node: T): T {
  MODALS.set(node, {});
  return node;
}

export interface PickerSheetSpec {
  /** The name band across the top of the sheet. */
  title: string;
  /** What the sheet is choosing, for a reader who cannot see the band. */
  label?: string;
  /** The panel's own class, for a sheet with a shape of its own. */
  sheetClass?: string;
  /** Builds what stands under the band. `close` shuts the sheet. */
  build: (close: () => void) => HTMLElement;
  /** Runs once the sheet is down, however it was shut. */
  onClose?: () => void;
  /** The well the bar runs in, for choices that do not all fit. */
  scroll?: { track: number; unit: number };
  /**
   * What the sheet shows that the unit can move while it is up — the value it holds, the choices it offers — read
   * as the store moves. Where it reads otherwise, `build` draws the choices again in place: the focus stays on the
   * choice it stood on, and goes to the one held, or to the first, where that choice has gone.
   */
  follows?: () => unknown;
}

/**
 * The sheet the unit drops over a screen to choose a value on: a panel carrying
 * a name band, the way out in its top right corner, and the choices under them.
 * It covers the lower half of the toolbar, which the main area cannot reach, so
 * it hangs off the glass rather than off the screen it was opened from. A touch
 * on the dark around the panel shuts it, as its way out does; a press that went
 * down on the panel is the panel's wherever it is let go.
 */
export function pickerSheet(ctx: AppContext, spec: PickerSheetSpec): HTMLElement {
  // The shell hands back the way to shut it, and that is the only way it may be
  // shut: removing the node alone would leave the shell holding a closer for a
  // sheet that is no longer there.
  let close = (): void => undefined;
  const content = spec.build(() => close());

  const back = button("", () => close(), "source-back");
  setSpokenAttr(back, "aria-label", `Close the ${spec.label ?? spec.title} list`);
  back.appendChild(Icons.back());

  const panel = el("div", {
    class: `source-popup ${spec.sheetClass ?? "source-sheet"}`.trim(),
    children: [el("div", { class: "source-title", text: spec.title }), back, content],
  });
  if (spec.scroll) {
    const bar = scrollbar(content, spec.scroll.track, spec.scroll.unit, false, undefined, 0, { ctx, key: `sheet.${spec.title}` });
    bar.classList.add("source-scrollbar");
    panel.appendChild(bar);
  }

  const sheet = el("div", {
    class: "source-overlay",
    attrs: { role: "dialog", "aria-modal": "true", "aria-label": spec.label ?? spec.title },
    children: [panel],
  });
  let off = (): void => undefined;
  if (spec.follows) {
    const follows = spec.follows;
    let drawn = JSON.stringify(follows());
    off = ctx.store.onChange(() => {
      const now = JSON.stringify(follows());
      if (now === drawn) return;
      drawn = now;
      const focused = activeIn(content);
      const stood = focused !== null && content.contains(focused) ? focused.textContent : null;
      content.replaceChildren(...spec.build(() => close()).childNodes);
      if (stood === null) return;
      const choices = [...content.querySelectorAll<HTMLElement>("button")];
      (choices.find((c) => c.textContent === stood) ?? choices.find((c) => c.getAttribute("aria-pressed") === "true") ?? choices[0])?.focus();
    });
  }
  let pressOnPanel = false;
  sheet.addEventListener("pointerdown", (ev) => {
    pressOnPanel = panel.contains(ev.target as Node);
  });
  sheet.addEventListener("click", (ev) => {
    const onPanel = pressOnPanel || panel.contains(ev.target as Node);
    pressOnPanel = false;
    if (!onPanel) close();
  });
  MODALS.set(sheet, { cancel: () => close() });
  close = ctx.overlay(sheet, () => {
    off();
    spec.onClose?.();
  });
  queueMicrotask(() => back.focus());
  return sheet;
}

/** The choices of a picker sheet, four to a row; a null leaves a place empty. */
/** The rows a pick column shows at a time, and the pitch and the track of its bar. */
const PICK_ROWS = 5;
const PICK_ROW_PITCH_PX = 38;
const PICK_TRACK_PX = 178;

export interface PickDialogSpec {
  title: string;
  /** A second line under the title. */
  sub?: string;
  onCancel: () => void;
  /** What [OK] does. Named with `aimed` or `writing`, it names [OK] so, and [OK] is held shut with its target. */
  onOk: () => void;
  /** What stands under the title. */
  body: HTMLElement[];
  /** Whether it hides the USER DEFINED KNOBS bar whole, leaving none of it in sight at its edge. */
  coversBar?: boolean;
}

/**
 * A dialog that takes the glass over to set something: a pale sheet with
 * [Cancel] and [OK] as buttons of their own in its top corners, the title
 * between them, and what is being set under it. Nothing is applied before [OK].
 */
export function pickDialog(spec: PickDialogSpec): HTMLElement {
  return el("div", {
    class: spec.coversBar === true ? "pick-dialog covers-bar" : "pick-dialog",
    children: [
      button("Cancel", spec.onCancel, "pick-dialog-btn pick-dialog-cancel"),
      button("OK", spec.onOk, "pick-dialog-btn pick-dialog-ok"),
      (() => {
        const title = el("h1", { class: "pick-dialog-title", text: spec.title });
        nameAsSpoken(title, spec.title);
        return title;
      })(),
      ...(spec.sub ? [el("p", { class: "pick-dialog-sub", text: spec.sub })] : []),
      ...spec.body,
    ],
  });
}

/**
 * One column of a pick dialog: an optional caption, the options five rows at a
 * time on a tray, and the bar beside the tray. A column with fewer than five
 * options still draws five rows.
 */
export function pickColumn(
  caption: string | null,
  options: readonly string[],
  current: string,
  onPick: (value: string) => void,
  extraClass = "",
  focus?: { ctx: AppContext; key: string },
): HTMLElement {
  const rows = el("div", { class: "pick-dialog-rows" });
  for (let i = 0; i < Math.max(PICK_ROWS, options.length); i++) {
    const label = options[i];
    if (label === undefined) {
      rows.appendChild(el("div", { class: "pick-dialog-row is-empty" }));
      continue;
    }
    rows.appendChild(toggle(label, label === current, () => onPick(label), "pick-dialog-row"));
  }
  // A pick further down the list than the rows in view keeps the list scrolled
  // to it when the dialog is drawn again.
  const at = options.indexOf(current);
  if (at >= PICK_ROWS) {
    queueMicrotask(() => {
      rows.scrollTop = (at - Math.floor(PICK_ROWS / 2)) * PICK_ROW_PITCH_PX;
    });
  }
  const bar = scrollbar(rows, PICK_TRACK_PX, PICK_ROW_PITCH_PX, true, undefined, 0, focus);
  bar.classList.add("pick-dialog-bar");
  return el("div", {
    class: `pick-dialog-col${caption === null ? " is-bare" : ""} ${extraClass}`.trim(),
    children: [...(caption === null ? [] : [el("div", { class: "pick-dialog-head", text: caption })]), rows, bar],
  });
}

export function pickerGrid(rows: (HTMLElement | null)[][]): HTMLElement {
  return el("div", {
    class: "source-grid",
    children: rows.map((row) =>
      el("div", {
        class: "source-row",
        children: row.map((cell) => cell ?? el("div", { class: "source-spacer" })),
      }),
    ),
  });
}

/** Set on the page while a value is being dragged. */
const TURNING = "is-turning";

/** The root of an embedded glass inside its shadow tree, which its stylesheet reads as :root. */
export const GLASS_ROOT = "embed-glass";

/** Where the drag marker goes: the embedded glass's root, or the page for the simulator alone. */
function turningRoot(node: Element): Element {
  return node.closest(`.${GLASS_ROOT}`) ?? document.documentElement;
}

/** Pointer travel past the slop that covers a control's whole range, in pixels. */
const DRAG_FULL_RANGE_PX = 192;

/** How much of the range a drag covers while Shift is held. */
const DRAG_FINE = 0.2;

/**
 * Make `node` turn `spec`. A drag along `drag`'s axis (up the screen by default)
 * counts from DRAG_SLOP_PX off the press and runs the whole range in
 * DRAG_FULL_RANGE_PX from there, or a fifth of it with Shift held;
 * the wheel and the arrow keys move one detent, or with Shift the spec's
 * `fastStep` where it has one, and Home and End go to either end; a key
 * held with Alt, Cmd or Ctrl is left to the browser. `onEngage` runs
 * when a pointer or a key starts a turn. The value box, the rotaries and the
 * HOME strip level share this, so a parameter behaves the same wherever it is
 * reachable.
 */
export function attachSpin(
  ctx: AppContext,
  node: HTMLElement,
  spec: NumericSpec,
  onEngage?: () => void,
  drag: boolean | DragAxis = true,
): void {
  const value = (): number => ctx.store.num(spec.path, spec.fallback);
  // A value the embedding page holds shut takes no turn, by any of the ways in.
  const still = (): boolean => standsStill(ctx, spec) || node.classList.contains(LOCKED_CLASS);
  const put = (v: number): void => putValue(ctx, spec, v);
  writes(node, spec.path);

  const nudge = (steps: number, fast: boolean): void => {
    const travel = spec.travel;
    if (travel) {
      put(travel.step(value(), steps));
      return;
    }
    const size = fast ? (spec.fastStep ?? spec.step) : spec.step;
    if (spec.turn) {
      put(spec.turn(value(), steps * size));
      return;
    }
    put(onStep(spec, value() + steps * size));
  };

  // A control whose touch does something else of its own turns by the wheel and the keys alone.
  if (drag !== false) attachDrag(ctx, node, spec, onEngage, typeof drag === "object" ? drag : { axis: "y" });

  node.addEventListener(
    "wheel",
    (ev) => {
      // A wheel turned sideways turns nothing and scrolls the page.
      if (ev.deltaY === 0) return;
      ev.preventDefault();
      if (still()) return;
      nudge(ev.deltaY < 0 ? 1 : -1, ev.shiftKey);
    },
    { passive: false },
  );

  node.addEventListener("keydown", (ev) => {
    // A control inside this one, such as a block's switch, keeps the keys it takes.
    if (fromInnerControl(ev, node)) return;
    if (ev.altKey || ev.metaKey || ev.ctrlKey || node.classList.contains(LOCKED_CLASS)) return;
    const map: Record<string, number> = { ArrowUp: 1, ArrowRight: 1, ArrowDown: -1, ArrowLeft: -1 };
    const ends: Record<string, number> = { Home: 0, End: 1 };
    const dir = map[ev.key];
    const end = ends[ev.key];
    if (dir === undefined && end === undefined) return;
    ev.preventDefault();
    onEngage?.();
    if (still()) return;
    if (dir !== undefined) nudge(dir, ev.shiftKey);
    else if (end !== undefined) put(spec.travel ? spec.travel.valueAt(end) : end === 0 ? spec.min : spec.max);
  });
}

/**
 * A pinned focus leaves every other value on the screen still, the readout bar's included, and a value the unit is
 * holding itself stands still too. A value turned from off the screen turns whatever the screen pins.
 */
export function standsStill(ctx: AppContext, spec: NumericSpec): boolean {
  return spec.locked === true || (spec.pinFree !== true && !ctx.focus.turns(spec.focusKey ?? spec.path));
}

function putValue(ctx: AppContext, spec: NumericSpec, v: number): void {
  void ctx.store.set(spec.path, spec.wraps ? wrapInto(v, spec) : clamp(v, spec.min, spec.max));
}

/** `v` brought into a wrapping range, whose top step is followed by its bottom. */
function wrapInto(v: number, spec: NumericSpec): number {
  const span = spec.max - spec.min + spec.step;
  return spec.min + ((((v - spec.min) % span) + span) % span);
}

/**
 * `v` on the nearest of `spec`'s steps, the finer of `step` and `fastStep`, where a drag, the wheel and the keys all
 * leave a value.
 */
function onStep(spec: NumericSpec, v: number): number {
  const step = Math.min(spec.step, spec.fastStep ?? spec.step);
  return Number((Math.round(v / step) * step).toFixed(6));
}

/**
 * Make a drag of `node` along one axis turn `spec`, counted from DRAG_SLOP_PX
 * off the press: the whole range in DRAG_FULL_RANGE_PX from there, or a fifth of
 * it with Shift held. A press that moves less turns nothing. A grip that sets two
 * values takes one of these for each axis.
 */
export function attachDrag(ctx: AppContext, node: HTMLElement, spec: NumericSpec, onEngage: (() => void) | undefined, drag: DragAxis): void {
  // Which way the pointer carries the value up: down the screen for a fader, and
  // along it for a grip that stands on the axis its value runs on.
  const axis = drag.axis;
  const sense = (drag.sense ?? 1) * (axis === "x" ? -1 : 1);
  const along = (ev: { clientX: number; clientY: number }): number => (axis === "x" ? ev.clientX : ev.clientY) * sense;
  const put = (v: number): void => putValue(ctx, spec, v);
  writes(node, spec.path);
  // A finger turns the value and leaves the page where it is. A grip drawn in an
  // SVG holds its whole drawing still under the finger.
  node.style.touchAction = "none";
  if (node instanceof SVGElement) node.ownerSVGElement?.style.setProperty("touch-action", "none");
  node.addEventListener("pointerdown", (ev) => {
    // The main button turns the value, as a finger and a pen's tip do; the other buttons do not.
    if (ev.button !== 0 || node.classList.contains(LOCKED_CLASS)) return;
    // One pointer at a time turns a value, and each value a turn of it writes as
    // well, such as a linked pair's other channel, on whatever control turns them.
    const holds = valueHoldsOf(ctx);
    const held = [spec.path, ...ctx.store.carries(spec.path, ctx.store.num(spec.path, spec.fallback))];
    if (!holds.take(ev, held)) return;
    onEngage?.();
    if (standsStill(ctx, spec)) return;
    // A drag sweeps the pointer across whatever is in its way; marking the page
    // is what keeps those from lighting up under it.
    const marked = turningRoot(node);
    marked.classList.add(TURNING);
    let anchorAt = along(ev);
    let anchorValue = ctx.store.num(spec.path, spec.fallback);
    let fine = false;
    let dragged = false;
    const move = (m: PointerEvent): void => {
      // A pointer within DRAG_SLOP_PX of the press along the axis is a tap and
      // turns nothing; a drag counts from the edge of the slop it passed, as
      // fine as Shift makes it there.
      if (!dragged) {
        const moved = along(m) - anchorAt;
        if (Math.abs(moved) < DRAG_SLOP_PX) return;
        dragged = true;
        anchorAt += Math.sign(moved) * DRAG_SLOP_PX;
        fine = m.shiftKey;
      }
      // Taking Shift up or down mid-drag re-anchors, so the value does not jump
      // to where the coarse gesture would have put it.
      if (m.shiftKey !== fine) {
        anchorAt = along(m);
        anchorValue = ctx.store.num(spec.path, spec.fallback);
        fine = m.shiftKey;
      }
      // Position, not value: on a fader the two are not the same, and the mark
      // has to follow the pointer rather than the dB.
      const travel = spec.travel;
      const reach = ((anchorAt - along(m)) / DRAG_FULL_RANGE_PX) * (fine ? DRAG_FINE : 1);
      // At the anchor the value goes back to the one it was anchored at, on its
      // steps or not, and a value that reads that already is left unwritten.
      if (reach === 0) {
        if (ctx.store.num(spec.path, spec.fallback) !== anchorValue) put(anchorValue);
        return;
      }
      if (travel?.stops !== undefined) {
        // Whole stops from where it was pressed, as the keys move it: a value held off the stops, as a scene can
        // hold one, stays as it is until the drag has gone a stop, and then moves on from the stop nearest it,
        // onto either end too, rather than jumping onto that stop against the drag.
        const detents = Math.round(reach * travel.stops);
        if (detents === 0) {
          if (ctx.store.num(spec.path, spec.fallback) !== anchorValue) put(anchorValue);
          return;
        }
        put(travel.step(anchorValue, detents));
        return;
      }
      if (travel) {
        put(travel.valueAt(clamp(travel.position(anchorValue) + reach, 0, 1)));
        return;
      }
      if (spec.turn) {
        const steps = Math.round((reach * (spec.max - spec.min)) / spec.step);
        put(steps === 0 ? anchorValue : spec.turn(anchorValue, steps * spec.step));
        return;
      }
      const raw = anchorValue + reach * (spec.max - spec.min);
      put(onStep(spec, raw));
    };
    const up = (): void => {
      marked.classList.remove(TURNING);
      leave();
    };
    // The first turn repaints the screen and this node is replaced, so the rest
    // of the gesture is followed on the window rather than on the node.
    const stop = holds.follow(ev, held, move, up);
    // The drag ends with the screen it started on.
    const leave = ctx.nav.onChange(stop);
  });
}

/** Which way a drag carries a value: down the screen, or along it. */
export interface DragAxis {
  axis: "x" | "y";
  /** -1 where the control stands at the value's mirror, as a boundary under a threshold does. */
  sense?: 1 | -1;
}

/** Give `node` the range and the reading of `spec` at `value` that `rangeAttrs` names. */
export function setAriaValue(node: Element, spec: NumericSpec, value: number): void {
  for (const [name, text] of Object.entries(rangeAttrs(spec, value))) node.setAttribute(name, text);
}

/**
 * A numeric value box. Touching it draws the pink focus border; dragging it
 * vertically, the wheel and the arrow keys turn the value.
 */
export function valueBox(ctx: AppContext, spec: NumericSpec, extraClass = "", framed = true, locked = false): HTMLElement {
  const value = ctx.store.num(spec.path, spec.fallback);
  const node = el("div", {
    class: `value-box ${extraClass}`.trim(),
    text: spec.format(value) + unitOf(spec.boxUnit, value),
    attrs: {
      role: "spinbutton",
      "aria-label": spec.label,
      // A box the unit reads out but does not let the operator turn keeps its
      // reading and its name, and takes no key and no drag. A box held still
      // by a focus pinned to another value, as 1-knob pins its level, or by
      // the unit holding its value itself reads as out of reach as well.
      ...(locked || standsStill(ctx, spec) ? { "aria-disabled": "true" } : {}),
    },
  });
  setAriaValue(node, spec, value);
  if (locked) return node;
  node.tabIndex = 0;
  if (framed) markFocus(ctx, node, spec.focusKey ?? spec.path);

  attachSpin(ctx, node, spec, () => ctx.focus.take(spec));

  return node;
}

/** A parameter as the screens print it: its caption over the box that turns it. */
export function paramCell(ctx: AppContext, spec: NumericSpec): HTMLElement {
  // The unit draws the knob that turns the value under the box, the same way a
  // channel screen does.
  // A card's knob at the bottom of its range keeps a lit dot at the start of the
  // track; a level that is off lights nothing.
  const value = ctx.store.num(spec.path, spec.fallback);
  const knob = knobGraphic(fractionOf(spec, value), undefined, undefined, undefined, formatValue(spec, value) !== OFF_MARK);
  attachSpin(ctx, knob, spec, () => ctx.focus.take(spec));
  knob.classList.add("is-control");
  return el("div", {
    class: "param-cell",
    children: [el("span", { class: "param-caption", text: spec.label }), valueBox(ctx, spec), knob],
  });
}

/**
 * The small rotary graphic on a channel strip: a dial with a mark, and a track
 * around it that lights from the start of the travel up to the current value.
 * It is a picture of the value, not a control.
 *
 * `size` is the whole graphic including the track; the dial fills the middle.
 */
export function knobGraphic(fraction: number, size = KNOB_SIZE, origin = 0, sweep = KNOB_SWEEP_DEG, restDot = false): HTMLElement {
  const f = clamp(fraction, 0, 1);
  const start = sweep === KNOB_SWEEP_DEG ? KNOB_START_DEG : 180 + (360 - sweep) / 2;
  const angle = start + f * sweep;

  // The track is one circle drawn twice: the dash pattern shortens the second
  // copy to the lit part. The circle starts at 3 o'clock, so it is turned back
  // to where the lit part begins. A control placed from its centre (a pan) lights
  // from there rather than from the bottom of the travel.
  const mid = size / 2;
  const R = mid - 1.75;
  const circumference = 2 * Math.PI * R;
  const arc = document.createElementNS(SVG_NS, "svg");
  arc.setAttribute("viewBox", `0 0 ${size} ${size}`);
  arc.setAttribute("class", "knob-arc");
  for (const [cls, from, span] of [
    ["knob-arc-track", 0, sweep],
    ["knob-arc-fill", Math.min(origin, f) * sweep, Math.abs(f - origin) * sweep],
  ] as const) {
    // A zero-length dash paints a dot under a round cap: at the bottom of the
    // travel the lit arc is that dot where `restDot` asks for it, and is left out
    // otherwise.
    if (span <= 0 && !(restDot && cls === "knob-arc-fill")) continue;
    const c = document.createElementNS(SVG_NS, "circle");
    c.setAttribute("class", cls);
    c.setAttribute("cx", String(mid));
    c.setAttribute("cy", String(mid));
    c.setAttribute("r", String(R));
    c.setAttribute("transform", `rotate(${start + from - 90} ${mid} ${mid})`);
    c.setAttribute("stroke-dasharray", `${(span / 360) * circumference} ${circumference}`);
    arc.appendChild(c);
  }

  const face = el("div", {
    class: "knob-face",
    children: [el("div", { class: "knob-pointer", style: { transform: `rotate(${angle}deg)` } })],
  });
  // A control placed from the centre marks the top of its travel.
  const mark = origin === 0.5 ? [el("span", { class: "knob-centre-mark" })] : [];
  const node = el("div", {
    class: "knob-graphic",
    style: { width: `${size}px`, height: `${size}px` },
    children: [arc as unknown as HTMLElement, face, ...mark],
  });
  node.setAttribute("aria-hidden", "true");
  return node;
}

/** The rotary `spec` draws at `value`, for a screen that only shows it. */
export function knobPicture(spec: NumericSpec, value: number, size?: number): HTMLElement {
  // A pan or a balance is placed from the centre, so its arc lights from there.
  return knobGraphic(fractionOf(spec, value), size, spec.centred ? 0.5 : 0, spec.sweep);
}

/**
 * The rotary that pictures `spec`, turned by a drag or the wheel. The value box
 * beside it carries the keyboard and the announcement, so this stays out of the
 * tab order rather than offering the same parameter twice.
 */
export function knobControl(ctx: AppContext, spec: NumericSpec, size?: number): HTMLElement {
  const node = knobPicture(spec, ctx.store.num(spec.path, spec.fallback), size);
  node.classList.add("is-control");
  attachSpin(ctx, node, spec, () => ctx.focus.take(spec));
  return node;
}

/** Position of `value` on the control's travel, for a knob graphic or a slider. */
export function fractionOf(spec: NumericSpec, value: number): number {
  if (spec.travel) return spec.travel.position(value);
  if (spec.markAt) return spec.markAt(value);
  if (spec.max === spec.min) return 0;
  return (value - spec.min) / (spec.max - spec.min);
}

export interface MeterOptions {
  /** Segment levels in dB; one bar per entry, so two entries is a stereo meter. */
  levels: number[];
  height?: number;
  /**
   * Strip this meter belongs to. The meter ticker refreshes how much of each
   * bar is lit in place, so a moving signal never forces a full repaint of the
   * screen.
   */
  source?: string;
  /** One channel of a two-channel source, which the single bar shows. */
  lane?: number;
}

export function meter(options: MeterOptions): HTMLElement {
  // The colour bands belong to the bar, so they are laid over it whole and cut
  // off at the level (`--unlit`, the share of the bar above it); nothing is
  // painted over them to hide the unlit part. Filling upward with a gradient
  // instead would end every level in the top band's colour.
  // Each lane is a clip dot over a bar, lit on `levelBarShare`: the dot lights
  // while the level is over full scale.
  const bars = options.levels.map((db) => {
    const share = levelBarShare(db);
    const bar = el("div", { class: "meter-bar", style: { "--unlit": `${(1 - share) * 100}%` } });
    const clip = el("div", { class: `meter-clip${db > CLIP_DB ? " is-on" : ""}` });
    return el("div", { class: "meter-lane", children: [clip, bar] });
  });
  const node = el("div", {
    class: "meter",
    style: options.height ? { height: `${options.height}px` } : {},
    attrs: { "aria-hidden": "true" },
    children: bars,
  });
  if (options.source) {
    node.dataset["meterSource"] = options.source;
    if (options.lane !== undefined) node.dataset["meterLane"] = String(options.lane);
  }
  return node;
}

/** A horizontal PAN / BALANCE slider, as drawn under the ON/CUE buttons. */
export function panSlider(value: number, min = -63, max = 63): HTMLElement {
  const f = clamp((value - min) / (max - min), 0, 1);
  return el("div", {
    class: "pan-slider",
    attrs: { "aria-hidden": "true" },
    children: [el("div", { class: "pan-thumb", style: { left: `${f * 100}%` } })],
  });
}

export interface ListRow {
  key: string;
  cells: (string | HTMLElement)[];
  selected?: boolean;
  onTap?: () => void;
  /** What the row's marks say, for a reader who cannot see them. */
  description?: string | undefined;
}

/**
 * A list of rows under a head, named `name`. The arrow keys, Home and End move
 * the focus along the rows and leave the selection where it is; Enter or Space
 * takes the row, as a touch does.
 */
export function listView(name: string, columns: string[], rows: ListRow[], extraClass = ""): HTMLElement {
  const head = el("div", {
    class: "list-head",
    children: columns.map((c) => el("div", { class: "list-cell", text: c })),
  });
  const body = el("div", { class: "list-body", attrs: { role: "listbox", "aria-label": name } });
  body.addEventListener("keydown", (ev) => {
    const all = [...body.children] as HTMLElement[];
    const at = all.indexOf(ev.target as HTMLElement);
    const to: Record<string, number> = { ArrowUp: at - 1, ArrowDown: at + 1, Home: 0, End: all.length - 1 };
    const next = to[ev.key];
    if (at < 0 || next === undefined) return;
    ev.preventDefault();
    all[next]?.focus();
  });
  for (const r of rows) {
    const row = el("div", {
      class: `list-row${r.selected ? " is-selected" : ""}`,
      attrs: { role: "option", "aria-selected": r.selected ? "true" : "false", ...(r.description ? { "aria-description": r.description } : {}) },
      children: r.cells.map((c) =>
        typeof c === "string" ? el("div", { class: "list-cell", text: c }) : el("div", { class: "list-cell", children: [c] }),
      ),
    });
    if (r.onTap) makeTappable(row, r.onTap);
    body.appendChild(row);
  }
  return el("div", { class: `list-view ${extraClass}`.trim(), children: [head, body] });
}

export interface DialogOptions {
  message: string;
  okLabel?: string;
  cancelLabel?: string;
  /** Whether [OK] is the only answer, with no [Cancel] beside it. */
  okOnly?: boolean;
  /** Whether the dialog warns: its frame and mark take the warning colour, and the mark is the triangle. */
  caution?: boolean;
  /**
   * What [OK] does. Named with `aimed` or `writing`, it names [OK] so, and [OK] is held shut with its target. A
   * dialog given none carries no [OK]: it is answered by its `choices` and [Cancel].
   */
  onOk?: () => void;
  onCancel?: () => void;
  /** Answers that stand in a row of their own across the dialog, each closing it and doing what it names. */
  choices?: readonly { label: string; onPick: () => void }[];
}

export interface DropdownSpec {
  /** What the box says. */
  label: string;
  /** The value held, read as the box and its list are drawn: the list lights it again as the unit moves it. */
  value: () => string;
  options: readonly string[];
  onPick: (value: string) => void;
  /** Carries where the list opens and how its columns run. */
  listClass?: string;
  /** Options the list draws on a face that cannot be used, and that take nothing, read as the list is drawn. */
  disabled?: () => readonly string[];
  /** The value a pick writes, which the box and each choice on its list are named as writing. */
  path: ParamPath;
}

/** Where `node` sits inside `root`, in the frame's own pixels. */
function offsetWithin(node: HTMLElement, root: HTMLElement): { left: number; top: number; bottom: number } {
  let left = 0;
  let top = 0;
  let n: HTMLElement | null = node;
  while (n && n !== root) {
    left += n.offsetLeft;
    top += n.offsetTop;
    n = n.offsetParent as HTMLElement | null;
  }
  return { left, top, bottom: top + node.offsetHeight };
}

interface OptionListSpec {
  /** The value held, which the list lights, read as it is drawn. */
  value: () => string;
  /** The values it offers, read as it is drawn. */
  options: () => readonly string[];
  onPick: (value: string) => void;
  /** Places the list. Without one it opens against `anchor`. */
  listClass?: string;
  anchor?: HTMLElement;
  /** Draws an option's face in place of its name, which stays its accessible label. */
  render?: (option: string) => Node;
  /** A class of the options' own, for options that take a shape of their own. */
  optionClass?: string;
  /**
   * Options the list draws on a face that cannot be used, and that take nothing, read as the list is drawn: the
   * unit can move what they turn on while the list is up, and the options are drawn again as it does.
   */
  disabled?: () => readonly string[];
  /** Where an option stands in the list's own grid, for a list the unit lays out. */
  place?: (option: string, index: number) => { row: number; column: number };
  /** Runs once the list is down, however it was shut. */
  onClose?: () => void;
  /** The values picking an option writes, which the option is named as writing. */
  writes: (option: string) => readonly ParamPath[];
}

/** A choice on a list: lit while it is the value held, which a reader hears as the option selected. */
function listOption(label: string, held: boolean, onTap: () => void, extraClass: string): HTMLElement {
  return el("button", {
    class: `btn btn-toggle ${extraClass}${held ? " is-on" : ""}`.trim(),
    text: label,
    attrs: { role: "option", "aria-selected": String(held) },
    onTap,
  });
}

/**
 * The list of values a box can take, over the screen. It closes on a pick, on a
 * tap outside it, or on Escape. It opens with the focus on the value the box
 * holds, or on its first option where it holds none of them.
 */
function openOptions(ctx: AppContext, spec: OptionListSpec): void {
  const list = el("div", { class: `dropdown-list ${spec.listClass ?? ""}`.trim(), attrs: { role: "listbox" } });
  const sheet = el("div", { class: "dropdown-sheet", children: [list] });
  // The choices are on the list before it goes up, so the page's locks are drawn on them as it does.
  let close = (): void => undefined;
  MODALS.set(sheet, { cancel: () => close() });
  const draw = (options: readonly string[], out: readonly string[], value: string): { nodes: HTMLElement[]; held: HTMLElement | null } => {
    let held: HTMLElement | null = null;
    const nodes = options.map((option, index) => {
      const shut = out.includes(option);
      // What a choice writes can turn on the values the list stands over, which the unit can move while it is up.
      const node = listOption(option, option === value, writing(() => spec.writes(option), () => {
        if (shut) return;
        close();
        spec.onPick(option);
      }), `dropdown-option ${spec.optionClass ?? ""}${shut ? " is-disabled" : ""}`.trim());
      if (shut) node.setAttribute("aria-disabled", "true");
      if (option === value) held = node;
      const at = spec.place?.(option, index);
      if (at) {
        node.style.gridRow = String(at.row);
        node.style.gridColumn = String(at.column);
      }
      if (spec.render) {
        node.textContent = "";
        node.appendChild(spec.render(option));
        setSpokenAttr(node, "aria-label", option);
      }
      return node;
    });
    return { nodes, held };
  };
  // The options offered, those out of reach and the value held, as the list was last drawn: the unit can move
  // any of them while it is up, and the options are drawn again as it does, the focus kept on the option it
  // stood on, or put on the one held where that option has gone.
  const face = (): { options: readonly string[]; out: readonly string[]; value: string; key: string } => {
    const options = spec.options();
    const out = spec.disabled?.() ?? [];
    const value = spec.value();
    return { options, out, value, key: JSON.stringify([options, out, value]) };
  };
  let drawn = face();
  const first = draw(drawn.options, drawn.out, drawn.value);
  list.append(...first.nodes);
  const off = ctx.store.onChange(() => {
    const now = face();
    if (now.key === drawn.key) return;
    const stood = drawn.options[[...list.children].indexOf(activeIn(list) as Element)];
    drawn = now;
    const { nodes, held } = draw(now.options, now.out, now.value);
    list.replaceChildren(...nodes);
    if (stood !== undefined) (nodes[now.options.indexOf(stood)] ?? held ?? nodes[0])?.focus();
  });
  sheet.addEventListener("click", (ev) => {
    if ((ev.target as HTMLElement).closest(".dropdown-list")) return;
    close();
  });
  close = ctx.overlay(sheet, () => {
    off();
    spec.onClose?.();
  });

  // A list with no place of its own opens under the box it belongs to, pulled
  // back onto the screen when it would run off an edge. Pulled up from the foot,
  // it stands on the foot of the glass: COMP's Knee hangs from its box down to
  // the foot (confirmed on a URX44V).
  const root = sheet.parentElement;
  if (!spec.listClass && spec.anchor && root) {
    const at = offsetWithin(spec.anchor, root);
    const room = { width: root.offsetWidth, height: root.offsetHeight };
    const below = at.bottom + 2;
    const above = at.top - 2 - list.offsetHeight;
    const lowest = room.height - list.offsetHeight;
    list.style.left = `${Math.max(2, Math.min(at.left, room.width - 2 - list.offsetWidth))}px`;
    list.style.top = `${Math.max(2, below > lowest ? (above >= 2 ? above : lowest) : below)}px`;
  }
  (first.held ?? (list.firstElementChild as HTMLElement | null))?.focus();
}

/** A box that names a setting and opens the list of values it can take, standing expanded while the list is up. */
export function dropdown(ctx: AppContext, spec: DropdownSpec): HTMLElement {
  const { path, options, ...list } = spec;
  const node = el("button", {
    class: "dropdown-box",
    attrs: { "aria-haspopup": "listbox", "aria-expanded": "false", "aria-label": `${spec.label}: ${spec.value()}` },
    children: [el("span", { text: spec.label }), el("span", { class: "dropdown-mark", text: "▼" })],
    onTap: () => {
      node.setAttribute("aria-expanded", "true");
      openOptions(ctx, {
        ...list,
        options: () => options,
        writes: () => [path],
        onClose: () => node.setAttribute("aria-expanded", "false"),
      });
    },
  });
  writes(node, path);
  return node;
}

/** How long the short progress modals stand, the same each time: a RECORDER tab loading, a scene being stored. */
export const SHORT_PROGRESS_MS = 2000;

/**
 * The modal the unit holds up while a screen loads: the dialog's frame with a
 * turning ring where the question mark goes, and no way to answer it. It is not
 * a focus trap and Escape does not cancel it — nothing in it can be operated,
 * and it takes itself down. The screen behind it takes nothing until it does.
 */
export function loadingDialog(message = "Loading..."): HTMLElement {
  const node = el("div", {
    class: "dialog-overlay",
    attrs: { role: "status", "aria-live": "polite" },
    children: [
      el("div", {
        class: "dialog",
        children: [
          el("div", {
            class: "dialog-ask",
            children: [
              el("span", { class: "dialog-mark dialog-spinner", children: [Icons.spinner()] }),
              el("p", { class: "dialog-text", text: message }),
            ],
          }),
        ],
      }),
    ],
  });
  MODALS.set(node, {});
  return node;
}

/**
 * The confirmation box the guide describes under "Dialog box": a pale sheet
 * inside a blue frame, asking beside an information mark. Mount it with
 * ctx.overlay so it lands inside the screen frame.
 */
export function dialog(options: DialogOptions): HTMLElement {
  const modal: Modal = {};
  const close = (): void => modal.close?.();
  const overlay = el("div", {
    class: "dialog-overlay",
    attrs: { role: "dialog", "aria-modal": "true", "aria-label": options.message },
  });
  const onOk = options.onOk;
  const ok =
    onOk === undefined
      ? null
      : button(
          options.okLabel ?? "OK",
          aimedAs(() => {
            close();
            onOk();
          }, onOk),
        );
  modal.cancel = () => {
    close();
    options.onCancel?.();
  };
  const cancel = button(options.cancelLabel ?? "Cancel", modal.cancel);
  const choices = (options.choices ?? []).map((c) => {
    const pick = (): void => {
      close();
      c.onPick();
    };
    return button(c.label, aimedAs(pick, c.onPick));
  });
  const focusable = ok === null ? [cancel] : options.okOnly === true ? [ok] : [cancel, ok];
  overlay.appendChild(
    el("div", {
      class: `dialog${options.caution === true ? " is-caution" : ""}${choices.length ? " has-choices" : ""}`,
      children: [
        el("div", {
          class: "dialog-ask",
          children: [
            el("span", { class: "dialog-mark", children: [options.caution === true ? Icons.caution() : Icons.info()] }),
            el("p", { class: "dialog-text", text: options.message }),
          ],
        }),
        ...(choices.length ? [el("div", { class: "dialog-choices", children: choices })] : []),
        el("div", { class: "dialog-actions", children: focusable }),
      ],
    }),
  );
  // The guide's dialog blocks the screen behind it, and Escape is the same as Cancel.
  MODALS.set(overlay, modal);
  // The focus opens on [Cancel], or on [OK] where it is the only answer.
  queueMicrotask(() => (focusable[0] as HTMLElement).focus());
  return overlay;
}

