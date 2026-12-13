// The 480x272 frame: toolbar band, main area, side menu, multi-function knob
// strip. Everything a screen does not draw itself lives here, because the unit
// keeps these in place across screen changes.

import { clamp, combineWriteRules } from "../device/store";
import type { DeviceStore } from "../device/store";
import type { WriteOrigin } from "../device/transport";
import type { UnitActions } from "../device/unit";
import { emulatedActions } from "../device/unit";
import { allStrips, findStrip, type UnitModel } from "../model/types";
import { UDK_BANKS, UDK_KNOBS, UDK_UNASSIGNED, udkAssignment, udkPath } from "../model/udk";
import { INTERACTIVE, aimed, clear, el, setPressed, tappedControl, writing } from "../ui/dom";
import { FocusController } from "../ui/focus";
import { Icons } from "../ui/icons";
import { activeIn, elementAt, originOf } from "../ui/active";
import { attachFocusRing } from "../ui/focus-ring";
import { Locks, drawLocks } from "../ui/locks";
import type { SimLock } from "../ui/locks";
import type { Press } from "../ui/press";
import { attachPress } from "../ui/press";
import { PointerHolds, attachSpin, dialog, modalOf, setAriaValue, standsStill } from "../ui/widgets";
import type { Modal } from "../ui/widgets";
import { inSubtree, type ParamPath, type ParamValue } from "../device/path";
import { jackParam, micLineConnector } from "../screens/head-amp";
import { factoryState } from "../model/defaults";
import type { NumericSpec } from "../ui/param-spec";
import { BRIGHTNESS_MAX, formatValue } from "../ui/param-spec";
import type { ScreenBody, ScreenRegistry } from "../screens/types";
import { holdsFile, recordMode } from "../screens/recording";
import { releaseSceneFollow } from "../screens/scene-follow";
import { drawAtOneMoment } from "../screens/signal-flow";
import { dateDraftWriteRule } from "../screens/date-time";
import { hiZWriteRule } from "../screens/head-amp";
import { delaySyncWriteRule } from "../model/effects";
import { eqOneKnobWriteRule } from "../screens/channel";
import { evenPairCues, pairWriteRule } from "../screens/stereo-link";
import { panLinkWriteRule } from "../screens/mix-bus";
import { geqLinkWriteRule } from "../screens/geq";
import { screenOnly } from "../screens/screen-only";
import { followUnitSelection } from "../screens/selection-follow";
import { bankSide, bankTotal, currentBank, stepBank } from "../screens/strip-state";
import { INCOMING_COPY, submenuFor } from "../screens/submenu";
import type { SubmenuSpec } from "../screens/submenu";
import type { AppContext, KnobReadout } from "./context";
import { Navigator } from "./navigator";
import type { Route, RouteChange } from "./navigator";
import { nameAsSpoken, setSpokenAttr } from "../ui/spoken";

/** Divisions the multi-function readout bar has. */
const KNOB_CELLS = 4;

/** A control's kind: its tag and its classes, less the ones naming its state. */
const kindOf = (node: Element): string => [node.tagName, ...[...node.classList].filter((c) => !c.startsWith("is-"))].join(" ");

/** A control's name: its label, or else its words. */
const nameOf = (node: Element): string | null => node.getAttribute("aria-label") ?? node.textContent;

/** How much black the glass carries at the bottom of the brightness range. */
const DIMMEST = 0.7;

export interface ShellOptions {
  /** The unit's operations on its memory, card and recorder. The simulated unit's by default. */
  actions?: UnitActions;
  /**
   * Whether a key pressed with nothing focused belongs to the glass: Escape then
   * steps back, as it does on a page that is the simulator alone. A page that
   * carries the glass beside other controls keeps those keys for itself.
   */
  ownsDocument?: boolean;
  /** What the page the glass is embedded in holds shut from the start (src/ui/locks.ts). */
  locks?: readonly SimLock[];
  /** Whether an insert effect's values, as one is chosen, come from the page (AppContext). */
  insertValuesFromPage?: boolean;
}

/** The analog head amp a channel copy takes from, and gives to, the connector a channel reads. */
// HI-Z goes first: written after A.Gain, its rule would hold the gain copied to +40 dB.
const HEAD_AMP_KEYS = ["hiZ", "phantom", "clipSafe", "gain"] as const;
type HeadAmpKey = (typeof HEAD_AMP_KEYS)[number];

export class Shell {
  readonly ctx: AppContext;
  readonly root: HTMLElement;

  private readonly lcd: HTMLElement;
  private readonly toolbarNode: HTMLElement;
  private readonly mainNode: HTMLElement;
  private readonly sideNode: HTMLElement;
  private readonly knobStripNode: HTMLElement;
  private readonly dimNode: HTMLElement;
  private knobs: (NumericSpec | KnobReadout | null)[] = [];
  /** Which four of them the readout bar is showing. */
  private knobPage = 0;
  /** Whether the submenu is out over the screen. Every move between screens puts it away. */
  private submenuOpen = false;
  /** What each kind of submenu [Copy] holds: the values it took, by path under `ch.<channel>.`. */
  private readonly copied = new Map<string, ReadonlyMap<string, ParamValue>>();
  /** The message the unit raises from the foot of the glass, while it is up. */
  private message: HTMLElement | undefined;
  private repaintScheduled = false;
  /** Set by destroy(): a draw asked for before then, or after, draws nothing. */
  private destroyed = false;
  /** The screen the glass last drew. */
  private drawn: string | null = null;
  /** The strip of the screen the glass last drew. */
  private drawnStrip: string | undefined;
  /** How the stack has moved since the glass last drew. */
  private moves: RouteChange[] = [];
  /**
   * For each screen on the stack, by its place, the step that puts the focus on
   * the control that opened the screen over it, once the back arrow or Escape
   * comes back onto it.
   */
  private openers: ((() => void) | undefined)[] = [];
  /** What is layered over the screen, by its closer and bottom first, so nothing is dropped unclosed. */
  private readonly overlays = new Map<() => void, { node: HTMLElement; modal: Modal | undefined }>();
  private readonly onTab: (ev: KeyboardEvent) => void;
  private readonly onEscape: (ev: KeyboardEvent) => void;
  private readonly offStore: () => void;
  private readonly offWriteRule: () => void;
  private readonly offScreenOnly: () => void;
  private readonly offSelectionFollow: () => void;
  private readonly press: Press;
  private readonly offFocusRing: () => void;
  private readonly offSwipe: () => void;
  private readonly ownsDocument: boolean;
  private readonly locks: Locks;
  private readonly offLocked: () => void;
  private readonly offRefusal: () => void;

  /**
   * `start` is what stands over HOME as the shell comes up, and the first screen
   * it draws is the top of it. The simulator opens on HOME; a test that reads one
   * screen opens on that screen, rather than drawing HOME only to leave it.
   */
  constructor(
    private readonly registry: ScreenRegistry,
    store: DeviceStore,
    model: UnitModel,
    start: Route[] = [],
    options: ShellOptions = {},
  ) {
    const nav = new Navigator({ id: "home" }, start);
    const focus = new FocusController();
    this.ownsDocument = options.ownsDocument ?? true;
    const locks = new Locks(options.locks);
    this.locks = locks;
    this.offLocked = store.setLocked((path) => locks.path(path));
    this.offRefusal = nav.setRefusal((route) => locks.screen(route.id));
    this.ctx = {
      store,
      model,
      focus,
      nav,
      actions: options.actions ?? emulatedActions,
      locks,
      insertValuesFromPage: options.insertValuesFromPage ?? false,
      repaint: () => this.scheduleRepaint(),
      setKnobs: (specs) => {
        this.knobs = specs;
      },
      rewindKnobs: () => {
        this.knobPage = 0;
        this.scheduleRepaint();
      },
      overlay: (node, onClose) => {
        // Marked so the Escape handler knows something is layered over the screen.
        node.dataset["overlay"] = "";
        // The control whose touch or key put it up, or else where the focus stood when it went up.
        const tapped = tappedControl();
        const opener = tapped?.isConnected === true ? tapped : activeIn(this.lcd);
        const refocus = this.focusPlace(opener);
        this.lcd.appendChild(node);
        drawLocks(node, locks);
        const close = (): void => {
          if (!this.overlays.delete(close)) return;
          node.remove();
          this.shutBehind();
          focus.sweep(this.lcd);
          onClose?.();
          // A focus it leaves on nothing goes back there, or to the control drawn in that place since.
          if (document.activeElement && document.activeElement !== document.body) return;
          if (opener instanceof HTMLElement && opener !== document.body && opener.isConnected) opener.focus({ preventScroll: true });
          else refocus();
        };
        const modal = modalOf(node);
        if (modal) modal.close = close;
        this.overlays.set(close, { node, modal });
        this.shutBehind();
        return close;
      },
    };

    this.toolbarNode = el("div", { class: "toolbar", attrs: { role: "toolbar" } });
    this.mainNode = el("div", { class: "main" });
    this.sideNode = el("div", { class: "side" });
    this.knobStripNode = el("div", { class: "knob-strip" });
    this.dimNode = el("div", { class: "lcd-dim", attrs: { "aria-hidden": "true" } });
    // A group, not an application: a screen reader's browse mode then reads the words the glass prints (VERSION's
    // rows among them) with the rest of the page, where an application stands as one line it does not go into.
    this.lcd = el("div", {
      class: "lcd",
      attrs: { role: "group", "aria-label": `${model.id} LCD` },
      children: [this.toolbarNode, this.mainNode, this.sideNode, this.knobStripNode, this.dimNode],
    });
    this.root = this.lcd;

    nav.onChange((route, change) => {
      this.moves.push(change);
      this.keepOpener(change);
      focus.release();
      this.knobPage = 0;
      this.submenuOpen = false;
      // USER DEFINED KNOBS mode goes off on every jump to a top-level screen, on a
      // step back onto a screen drawn without its toggle, and on the way into the
      // channel-bank list; every other move keeps it.
      const off =
        change === "openTop" ||
        (change === "back" && this.registry.get(route.id)?.knobToggle === false) ||
        (change === "push" && route.id === "bank-select");
      if (off) void store.set("ui.userDefinedKnobs", false);
      // A list or a dialog belongs to the screen that opened it.
      this.closeOverlays();
      this.scheduleRepaint();
    });
    this.offStore = store.onChange(() => this.scheduleRepaint());
    // A linked pair holds one set of values, so an edit to one of its channels
    // carries onto the other, the DATE / TIME popup keeps its day inside the
    // month it holds, HI-Z brings its connector's A.Gain down to what it
    // reaches, a delay's Sync sets its time from the note and the tempo,
    // 1-knob EQ sets the four bands from its curve and level, and Pan Link
    // puts each send into its bus where the send's source is.
    // They are installed here because every screen and every gesture
    // reaches the store through this one context.
    // Values put back before these rules were installed, such as a browser
    // save, hold a linked pair's CUE the way the rules would.
    evenPairCues({ store, model });
    this.offWriteRule = store.setWriteRule(
      combineWriteRules(
        pairWriteRule(store, model),
        dateDraftWriteRule(store),
        hiZWriteRule(store),
        delaySyncWriteRule(store),
        eqOneKnobWriteRule(store),
        panLinkWriteRule({ store, model }),
        geqLinkWriteRule(store),
      ),
    );
    this.offScreenOnly = store.setScreenOnly(screenOnly);
    this.offSelectionFollow = followUnitSelection(this.ctx);
    this.offSwipe = this.attachSwipe();
    this.attachBackdrop();
    this.press = attachPress(this.lcd);
    this.offFocusRing = attachFocusRing(this.lcd);
    this.onTab = this.buildTabTrap();
    window.addEventListener("keydown", this.onTab);
    this.onEscape = this.buildEscapeHandler();
    window.addEventListener("keydown", this.onEscape);
    this.render();
  }

  /** Give up the window and anything layered over the screen. */
  destroy(): void {
    this.destroyed = true;
    window.removeEventListener("keydown", this.onTab);
    window.removeEventListener("keydown", this.onEscape);
    this.offStore();
    this.offWriteRule();
    this.offScreenOnly();
    this.offSelectionFollow();
    this.offLocked();
    this.offRefusal();
    this.press.off();
    this.offFocusRing();
    this.offSwipe();
    this.closeOverlays();
    releaseSceneFollow(this.ctx.store);
  }

  /** Hold `locks` shut and nothing else, and draw the glass again under them. */
  setLocks(locks: readonly SimLock[]): void {
    this.locks.set(locks);
    this.render();
    for (const { node } of this.overlays.values()) drawLocks(node, this.locks);
  }

  private closeOverlays(): void {
    for (const close of [...this.overlays.keys()]) close();
  }

  /** The layer over the screen that is on top, if anything is. */
  private topLayer(): { node: HTMLElement; modal: Modal | undefined } | undefined {
    return [...this.overlays.values()].at(-1);
  }

  /** The screen behind a modal takes no keys and no pointer while one is up. */
  private shutBehind(): void {
    const shut = [...this.overlays.values()].some((layer) => layer.modal !== undefined);
    for (const node of [this.toolbarNode, this.mainNode, this.sideNode, this.knobStripNode]) node.toggleAttribute("inert", shut);
  }

  private scheduleRepaint(): void {
    if (this.repaintScheduled) return;
    this.repaintScheduled = true;
    queueMicrotask(() => {
      this.repaintScheduled = false;
      this.render();
    });
  }

  render(): void {
    if (this.destroyed) return;
    const route = this.ctx.nav.current;
    const def = this.registry.get(route.id);
    if (def?.needsCard === true && !this.ctx.store.bool("sd.mounted", true)) {
      this.ctx.nav.openTop({ id: "microsd" }, true);
      return;
    }
    const refocus = this.focusPlace();
    // The back arrow or Escape coming back onto a screen puts the focus on the control that opened the screen left.
    const back = this.moves.at(-1) === "back";
    // The same screen of the same strip drawn again keeps down what is held down.
    const repress = this.drawn === route.id && this.drawnStrip === route.strip ? this.press.carry() : () => undefined;
    const rescroll = this.scrollPlace();
    this.dim();
    this.drawn = route.id;
    // Which screen is up, for a test driving the page from outside.
    this.lcd.dataset["screen"] = route.id;
    this.moves = [];
    this.drawnStrip = route.strip;
    this.knobs = [];
    clear(this.mainNode);
    clear(this.sideNode);
    clear(this.toolbarNode);
    clear(this.knobStripNode);
    // A list waiting to be shown is gone with the screen; SCENE LIST drawn again waits anew.
    releaseSceneFollow(this.ctx.store);
    this.ctx.focus.sweep(this.lcd);

    if (!def) {
      this.mainNode.appendChild(el("p", { class: "screen-missing", text: `No screen registered for "${route.id}"` }));
      return;
    }

    const body = drawAtOneMoment(() => def.build(this.ctx, route));
    this.mainNode.appendChild(body.main);
    // USER DEFINED KNOBS mode replaces the readout strip with the bank
    // assignments, so it shows even where the screen suppresses the normal one.
    const udkMode = this.ctx.store.bool("ui.userDefinedKnobs", false);
    const ownStrip = body.knobStrip ?? def.knobStrip ?? this.knobs.some(Boolean);
    const showStrip = udkMode || ownStrip;
    this.lcd.classList.toggle("has-knobs", showStrip);
    this.lcd.classList.toggle("has-readout", ownStrip);
    this.lcd.classList.toggle("is-udk", udkMode);
    this.lcd.classList.toggle("is-dimmed", def.dimsBehind === true);
    this.lcd.classList.toggle("side-at-top", def.sideAtTop === true);
    const exits = def.shellExits !== false;
    // The main area gives up the side rail only to a screen that fills it: the
    // captures show a channel view running the whole width of the glass.
    const side = body.side ?? [];
    this.lcd.classList.toggle("has-side", side.length > 0);
    for (const s of side) this.sideNode.appendChild(s);
    if (def.knobToggle !== false) this.sideNode.appendChild(this.buildKnobToggle(udkMode));
    // Names the screen on the bar, for the rules a single screen's title takes.
    this.toolbarNode.dataset.screen = route.id;
    const dims = def.dimsBehind === true;
    this.buildToolbar(def.toolbar, def.title?.(this.ctx, route), body, def.bankButton === true, exits || dims);
    if (showStrip) this.buildKnobStrip(udkMode);
    if (dims && !exits) {
      for (const node of [this.toolbarNode, this.sideNode]) {
        for (const control of node.querySelectorAll(INTERACTIVE)) {
          if (!control.classList.contains("is-lit")) control.toggleAttribute("inert", true);
        }
      }
    }
    // A sheet over the screen, one that darkens it or one that takes the whole
    // glass, holds the knob bar under it out of reach: its knobs turn nothing
    // until the sheet goes.
    if (dims || body.main.classList.contains("pick-dialog")) {
      for (const control of this.knobStripNode.querySelectorAll(INTERACTIVE)) control.toggleAttribute("inert", true);
    }
    for (const old of this.lcd.querySelectorAll(":scope > .submenu-layer")) old.remove();
    const submenu = submenuFor(this.ctx, route, new Set(this.copied.keys()));
    if (submenu) this.lcd.appendChild(this.buildSubmenu(submenu));
    drawLocks(this.lcd, this.locks);
    repress();
    rescroll();
    refocus();
    if (back) this.openers[this.ctx.nav.depth - 1]?.();
  }

  /**
   * Keep, as the stack moves, the control that opened each screen: the one whose
   * touch or key opened it, or else the one holding the focus. A jump to a
   * top-level screen keeps HOME's; every other move lets go of what stood for the
   * screens it takes away.
   */
  private keepOpener(change: RouteChange): void {
    const depth = this.ctx.nav.depth;
    if (change === "push" || (change === "openTop" && depth === 2)) {
      this.openers.length = depth - 2;
      const tapped = tappedControl();
      const opener = tapped?.isConnected === true && this.lcd.contains(tapped) ? tapped : activeIn(this.lcd);
      this.openers[depth - 2] = opener && opener !== this.lcd && this.lcd.contains(opener) ? this.markControl(opener) : undefined;
    } else this.openers.length = Math.min(this.openers.length, change === "back" ? depth : depth - 1);
  }

  /**
   * The step that, on a screen drawn anew, puts the focus on the control standing
   * for `node`: the one control of its kind with its name, or else the control of
   * its kind at its place, or else the one control of its tag that opens the same
   * screen (`data-lock-screen`), for a control the unit has marked since.
   */
  private markControl(node: Element): () => void {
    const was = kindOf(node);
    const said = nameOf(node);
    const opens = node.getAttribute("data-lock-screen");
    const path: number[] = [];
    for (let n: Element = node; n !== this.root && n.parentElement; n = n.parentElement) path.unshift([...n.parentElement.children].indexOf(n));
    return () => {
      const alike = [...this.root.querySelectorAll(node.tagName)].filter((n) => kindOf(n) === was && nameOf(n) === said);
      let next: Element | undefined = alike.length === 1 ? alike[0] : undefined;
      if (!next) {
        let there: Element | undefined = this.root;
        for (const i of path) there = there?.children[i];
        if (there && there !== this.root && kindOf(there) === was) next = there;
      }
      if (!next && opens !== null) {
        const same = [...this.root.querySelectorAll(node.tagName)].filter((n) => n.getAttribute("data-lock-screen") === opens);
        if (same.length === 1) next = same[0];
      }
      if (next instanceof HTMLElement && next.matches(INTERACTIVE) && !next.closest("[inert]")) next.focus({ preventScroll: true });
    };
  }

  /**
   * The step that puts each list carrying `data-scroll-keep` back where the list
   * of the same mark was scrolled before the redraw, marking it
   * `data-scroll-carried`. A list whose mark no list carried before the redraw
   * starts from its top.
   */
  private scrollPlace(): () => void {
    const lists = (): HTMLElement[] => [...this.mainNode.querySelectorAll<HTMLElement>("[data-scroll-keep]")];
    const was = new Map(lists().map((node) => [node.dataset.scrollKeep, node.scrollTop]));
    return () => {
      for (const node of lists()) {
        const top = was.get(node.dataset.scrollKeep);
        if (top === undefined) continue;
        node.scrollTop = top;
        node.toggleAttribute("data-scroll-carried", true);
      }
    };
  }

  /**
   * The step that puts the page's focus back on the control it stood on once the
   * same screen is drawn again: the control of the same kind at the same place, or
   * else the one control of that kind with the same words, or else, for a page step,
   * the one step the other way, or else the control that now stands at that place.
   * A screen put in place of this one takes the focus onto its one control of the
   * same kind and name, or else, for a page step, its one step the other way. A
   * screen come back onto takes it onto the control that opened the screen left
   * (`keepOpener`); any other screen leaves the focus where the rebuild left it.
   * The control it starts from is `active`, the one holding the focus unless
   * another is named.
   */
  private focusPlace(active: Element | null = activeIn(this.root)): () => void {
    if (!active || active === this.root || !this.root.contains(active)) return () => undefined;
    const was = kindOf(active);
    // A page step carries its way in its classes, as `-prev` or `-next`.
    const turned = was.replace(/-(prev|next)\b/g, (_step, way: string) => (way === "prev" ? "-next" : "-prev"));
    const otherWay = (): Element | undefined => {
      if (turned === was) return undefined;
      const steps = [...this.root.querySelectorAll(active.tagName)].filter((n) => kindOf(n) === turned);
      return steps.length === 1 ? steps[0] : undefined;
    };
    if (this.drawn !== this.ctx.nav.current.id) {
      if (this.moves.length === 0 || this.moves.some((move) => move !== "replace")) return () => undefined;
      const said = nameOf(active);
      return () => {
        const alike = [...this.root.querySelectorAll(active.tagName)].filter((n) => kindOf(n) === was && nameOf(n) === said);
        const node = alike.length === 1 ? alike[0] : otherWay();
        if (node) (node as HTMLElement).focus({ preventScroll: true });
      };
    }
    const path: number[] = [];
    for (let node: Element = active; node !== this.root && node.parentElement; node = node.parentElement) {
      path.unshift([...node.parentElement.children].indexOf(node));
    }
    return () => {
      let node: Element | undefined = this.root;
      for (const i of path) node = node?.children[i];
      const there = node !== this.root ? node : undefined;
      if (!node || node === this.root || kindOf(node) !== was) {
        const alike = [...this.root.querySelectorAll(active.tagName)].filter((n) => kindOf(n) === was && n.textContent === active.textContent);
        node = alike.length === 1 ? alike[0] : (otherWay() ?? (there?.matches(INTERACTIVE) ? there : undefined));
      }
      if (node && "focus" in node) (node as HTMLElement).focus({ preventScroll: true });
    };
  }

  /**
   * The backlight. Below the top of its range the unit darkens the whole glass,
   * so the screen is drawn as it is and a black veil is laid over it.
   */
  private dim(): void {
    const level = clamp(this.ctx.store.num("setup.brightness", BRIGHTNESS_MAX), 0, BRIGHTNESS_MAX);
    const veil = ((BRIGHTNESS_MAX - level) / BRIGHTNESS_MAX) * DIMMEST;
    this.dimNode.style.opacity = veil.toFixed(3);
    this.dimNode.hidden = veil === 0;
  }

  private buildToolbar(
    kind: "home" | "sub",
    title: string | undefined,
    body: ScreenBody,
    bankButton: boolean,
    exits: boolean,
  ): void {
    const left = el("div", { class: "toolbar-left" });
    if (body.headerLeft) left.appendChild(body.headerLeft);
    if (bankButton) left.appendChild(this.bankButton());

    const center = el("div", { class: "toolbar-center" });
    if (body.headerCenter) center.appendChild(body.headerCenter);
    else if (title) {
      const heading = el("h1", { class: "toolbar-title", text: title });
      nameAsSpoken(heading, title);
      center.appendChild(heading);
    }

    if (!exits) {
      this.toolbarNode.append(left, center);
      // A screen that draws its own way off still gets the right of the bar.
      if (body.headerRight) this.toolbarNode.appendChild(body.headerRight);
      return;
    }
    if (body.headerRight) this.toolbarNode.appendChild(body.headerRight);

    const icons = el("div", { class: "toolbar-icons" });
    const iconBtn = (label: string, icon: SVGSVGElement, onTap: () => void): HTMLElement =>
      el("button", { class: "icon-btn", onTap, attrs: { "aria-label": label }, children: [icon] });

    if (kind === "home") {
      icons.classList.add("is-home");
      icons.appendChild(iconBtn("SETUP", Icons.setup(), aimed(() => this.ctx.nav.openTop({ id: "setup" }), { kind: "screen", id: "setup" })));
      if (this.ctx.model.hasSD) {
        const sd = iconBtn("microSD", Icons.storage(), aimed(() => this.ctx.nav.openTop({ id: "microsd" }), { kind: "screen", id: "microsd" }));
        // Recording mode marks the icon with the record dot at its lower right,
        // and a file playback holds, playing or paused, with the play triangle
        // where the dot stands.
        if (recordMode(this.ctx.store)) {
          sd.classList.add("has-rec-dot");
          sd.appendChild(el("span", { class: "rec-dot", attrs: { "aria-hidden": "true" } }));
          sd.setAttribute("aria-label", "microSD, recording");
        } else if (holdsFile(this.ctx.store)) {
          sd.classList.add("has-play-mark");
          sd.appendChild(el("span", { class: "play-mark", attrs: { "aria-hidden": "true" } }));
          sd.setAttribute("aria-label", this.ctx.store.bool("sd.playing", false) ? "microSD, playing" : "microSD, paused");
        }
        icons.appendChild(sd);
      }
      icons.appendChild(iconBtn("MONITOR", Icons.monitor(), aimed(() => this.ctx.nav.openTop({ id: "monitor" }), { kind: "screen", id: "monitor" })));
      icons.appendChild(el("span", { class: "toolbar-sep" }));
    } else if (this.ctx.nav.depth > 2) {
      // The arrow steps to the screen underneath. A screen the toolbar icons
      // open has only HOME under it, and the unit draws no arrow there.
      icons.appendChild(iconBtn("Back", Icons.back(), () => this.ctx.nav.back()));
      icons.appendChild(el("span", { class: "toolbar-sep" }));
    } else {
      icons.classList.add("is-home-only");
    }
    icons.appendChild(iconBtn("HOME", Icons.home(), () => this.ctx.nav.home()));

    this.toolbarNode.append(icons);
    this.toolbarNode.prepend(left, center);
  }

  /** The INPUT / OUTPUT channel-bank button, with one cell per bank. */
  private bankButton(): HTMLElement {
    const side = bankSide(this.ctx);
    const total = bankTotal(this.ctx, side);
    const active = currentBank(this.ctx);
    const cells = el("div", { class: "bank-cells" });
    for (let i = 0; i < total; i++) {
      cells.appendChild(el("span", { class: `bank-cell${i === active ? " is-active" : ""}` }));
    }
    return el("button", {
      class: `bank-btn bank-${side}${this.ctx.nav.current.id === "bank-select" ? " is-lit" : ""}`,
      attrs: {
        "aria-label": `${side === "input" ? "INPUT" : "OUTPUT"} channel bank ${active + 1} of ${total}`,
        "aria-expanded": String(this.ctx.nav.current.id === "bank-select"),
      },
      onTap: aimed(
        () => {
          if (this.ctx.nav.current.id === "bank-select") this.ctx.nav.back();
          else this.ctx.nav.push({ id: "bank-select" });
        },
        { kind: "screen", id: "bank-select" },
      ),
      children: [
        el("span", {
          class: "bank-label",
          children: [el("span", { text: side === "input" ? "INPUT" : "OUTPUT" }), el("span", { class: "bank-mark", attrs: { "aria-hidden": "true" } })],
        }),
        cells,
      ],
    });
  }

  /** The round button that switches USER DEFINED KNOBS mode on and off. */
  /**
   * The submenu's [<] tab at the right edge, or the submenu out over the right
   * half of the glass. The tab answers a swipe to the left and not a tap; the
   * submenu goes on a tap outside it or on its own [>] tab. Opened from the keys,
   * it takes the focus onto its first button; put away while the focus stands in
   * it, it hands the focus back to [<].
   */
  private buildSubmenu(spec: SubmenuSpec): HTMLElement {
    const layer = el("div", { class: "submenu-layer" });
    const shut = (): void => this.shutSubmenu();
    if (!this.submenuOpen) {
      const tab = el("div", { class: "submenu-tab", attrs: { role: "button", tabindex: "0", "aria-label": "Submenu" }, children: [Icons.chevronLeft()] });
      tab.addEventListener("pointerdown", (down) => {
        if (down.button !== 0) return;
        const move = (m: PointerEvent): void => {
          if (down.clientX - m.clientX < 12) return;
          stop();
          this.submenuOpen = true;
          this.render();
        };
        const stop = (): void => {
          window.removeEventListener("pointermove", move);
          window.removeEventListener("pointerup", stop);
          window.removeEventListener("pointercancel", stop);
        };
        window.addEventListener("pointermove", move);
        window.addEventListener("pointerup", stop);
        window.addEventListener("pointercancel", stop);
      });
      // The keys have no swipe: Enter or Space stands in for it, acting when it is let go, so a key held
      // down does not go on to press the button the submenu opens onto.
      let taken = false;
      tab.addEventListener("keydown", (ev) => {
        if (ev.key !== "Enter" && ev.key !== " ") return;
        ev.preventDefault();
        taken = true;
      });
      tab.addEventListener("blur", () => {
        taken = false;
      });
      tab.addEventListener("keyup", (ev) => {
        if ((ev.key !== "Enter" && ev.key !== " ") || !taken) return;
        ev.preventDefault();
        taken = false;
        this.submenuOpen = true;
        this.render();
        this.lcd.querySelector<HTMLElement>(":scope > .submenu-layer > .submenu .submenu-btn")?.focus({ preventScroll: true });
      });
      layer.appendChild(tab);
      return layer;
    }
    const copy = spec.copy;
    const strip = copy?.strip;
    const stripUp = strip === undefined ? undefined : findStrip(this.ctx.model, strip);
    // The analog head amp the channel up reads, held as `#<key>`: it belongs to the connector, not the channel.
    const connector = copy?.headAmp && stripUp ? micLineConnector(this.ctx, stripUp) : undefined;
    const headAmpPath = (key: HeadAmpKey): ParamPath | undefined => (connector ? jackParam(connector.channels[0] ?? 0, key) : undefined);
    // What the screen's blocks hold on the channel up, by path under `ch.<channel>`.
    const take = (): Map<string, ParamValue> => {
      const taken = new Map<string, ParamValue>();
      if (strip === undefined || !copy?.blocks) return taken;
      const head = `ch.${strip}.`;
      for (const block of copy.blocks) {
        for (const path of this.ctx.store.pathsUnder(head + block)) taken.set(path.slice(head.length), this.ctx.store.get<ParamValue>(path, 0));
      }
      for (const key of HEAD_AMP_KEYS) {
        const path = headAmpPath(key);
        if (path !== undefined && this.ctx.store.has(path)) taken.set(`#${key}`, this.ctx.store.get<ParamValue>(path, 0));
      }
      return taken;
    };
    // A send into the bus copied from, held as `@<source>.<key>`: the same source's send into this one.
    const sendInto = (held: string): string | undefined => {
      const from = allStrips(this.ctx.model).find((s) => held.startsWith(`${s.id}.`));
      return from ? `ch.${from.id}.send.${strip}.${held.slice(from.id.length + 1)}` : undefined;
    };
    // A Paste's and a Compare's values go to the transport as a copy's (`origin`); what their rules carry, as any write.
    const put = (values: ReadonlyMap<string, ParamValue>, origin?: WriteOrigin): void =>
      this.ctx.store.operation(() => {
        // Only what the channel up holds: a copy from another kind of channel carries paths it has not.
        for (const [rest, value] of values) {
          const path = rest.startsWith("@") ? sendInto(rest.slice(1)) : rest.startsWith("#") ? headAmpPath(rest.slice(1) as HeadAmpKey) : `ch.${strip}.${rest}`;
          if (path !== undefined && this.ctx.store.has(path)) void this.ctx.store.set(path, value);
        }
      }, origin);
    // What Default puts back: an effect's own values, which keep the effect chosen, or the factory's.
    const defaults = (): Map<string, ParamValue> => {
      const values = new Map<string, ParamValue>();
      if (!copy || strip === undefined) return values;
      if (copy.effectDefaults) {
        for (const [rest, value] of copy.effectDefaults) values.set(rest, value);
        return values;
      }
      const head = `ch.${strip}`;
      const factory = factoryState(this.ctx.model);
      for (const [path, value] of factory) {
        if (copy.blocks?.some((block) => inSubtree(path, `${head}.${block}`))) values.set(path.slice(head.length + 1), value);
      }
      for (const key of HEAD_AMP_KEYS) {
        const path = headAmpPath(key);
        const value = path === undefined ? undefined : factory.get(path);
        if (value !== undefined) values.set(`#${key}`, value);
      }
      return values;
    };
    // What a press writes at once, where it writes anything: SEND FROM's four, a Paste and a Compare. A
    // button that asks first writes from its question's [OK], which names what it writes.
    const edit = (b: NonNullable<SubmenuSpec["left"][number]>): (() => void) | undefined => {
      const bus = spec.sendBus;
      const act = b.act;
      if (bus !== undefined && (act === "allPre" || act === "allPost" || act === "allNominal" || act === "dupStereo")) {
        return () =>
          this.ctx.store.operation(() => {
            for (const from of allStrips(this.ctx.model)) {
              const at = (key: string): string => `ch.${from.id}.send.${bus}.${key}`;
              if (act === "allPre" || act === "allPost") {
                if (this.ctx.store.has(at("pre"))) void this.ctx.store.set(at("pre"), act === "allPre");
              } else if (this.ctx.store.has(at("level"))) {
                void this.ctx.store.set(at("level"), act === "allNominal" ? 0 : this.ctx.store.num(`ch.${from.id}.level`, 0));
              }
            }
          });
      }
      const held = copy && this.copied.get(copy.kind);
      if ((act === "paste" || act === "compare") && strip !== undefined && held) return () => put(held, "copy");
      return undefined;
    };
    const press = (b: NonNullable<SubmenuSpec["left"][number]>): void => {
      if (spec.sendBus !== undefined && (b.act === "allPre" || b.act === "allPost" || b.act === "allNominal" || b.act === "dupStereo")) {
        edit(b)?.();
        this.showMessage(`"${b.label}" Completed.`);
        return;
      }
      if (b.act === "flat" && spec.flat) {
        const { question, gains, strip: flatStrip } = spec.flat;
        const head = `ch.${flatStrip}.`;
        const flatten = (): void =>
          this.ctx.store.operation(() => {
            for (const path of this.ctx.store.pathsUnder(head.slice(0, -1))) {
              if (gains.test(path.slice(head.length))) void this.ctx.store.set(path, 0);
            }
          });
        this.shutSubmenu();
        this.ctx.overlay(dialog({ message: question, caution: true, onOk: writing(() => this.ctx.store.writesOf(flatten), flatten) }));
        return;
      }
      if (!copy) return;
      const held = this.copied.get(copy.kind);
      if (b.act === "copy" || b.act === "copyIncoming") {
        const taken = take();
        if (b.act === "copyIncoming" && strip !== undefined) {
          for (const from of allStrips(this.ctx.model)) {
            const head = `ch.${from.id}.send.${strip}`;
            for (const path of this.ctx.store.pathsUnder(head)) taken.set(`@${from.id}.${path.slice(head.length + 1)}`, this.ctx.store.get<ParamValue>(path, 0));
          }
          if (copy.kind === "channel") this.copied.set(INCOMING_COPY, new Map());
        } else if (copy.kind === "channel") this.copied.delete(INCOMING_COPY);
        this.copied.set(copy.kind, taken);
        this.showMessage(`${copy.name} Parameters Copied.`);
        this.render();
      } else if (b.act === "paste" && strip !== undefined && held) {
        edit(b)?.();
        this.showMessage(copy.pasted ?? `${copy.name} Parameters Pasted.`);
      } else if (b.act === "compare" && strip !== undefined && held) {
        const now = take();
        edit(b)?.();
        this.copied.set(copy.kind, now);
        this.showMessage(`${copy.name} Parameters Swapped with Copy Buffer.`);
      } else if (b.act === "default" && strip !== undefined && copy.blocks) {
        const values = defaults();
        const reset = (): void => {
          put(values);
          this.showMessage(`${copy.name} Parameters Initialized.`);
        };
        // The submenu goes as the question comes up, and a [Cancel] leaves it gone.
        this.shutSubmenu();
        this.ctx.overlay(
          dialog({
            message: `Return to default ${copy.name} Setting?`,
            caution: true,
            onOk: writing(() => this.ctx.store.writesOf(() => put(values)), reset),
          }),
        );
      }
    };
    // A button names every value its press writes at once, so the page holding one draws it shut.
    const cell = (b: SubmenuSpec["left"][number], row: number): HTMLElement => {
      if (!b) return el("span", { class: `submenu-empty${row === spec.wideGapBefore ? " is-wide-gap" : ""}` });
      const write = b.enabled && b.act ? edit(b) : undefined;
      return el("button", {
        ...(b.enabled && b.act ? { onTap: writing(write ? this.ctx.store.writesOf(write) : [], () => press(b)) } : {}),
        class: `submenu-btn${b.enabled ? "" : " is-disabled"}${row === spec.wideGapBefore ? " is-wide-gap" : ""}`,
        attrs: b.enabled ? {} : { "aria-disabled": "true" },
        children: [
          el("span", { class: "submenu-glyph", children: [Icons.submenu(b.glyph)] }),
          el("span", { class: "submenu-label", text: b.label }),
          ...(b.sub === undefined ? [] : [el("span", { class: "submenu-sub", text: b.sub })]),
        ],
      });
    };
    const column = (items: SubmenuSpec["left"]): HTMLElement => el("div", { class: "submenu-col", children: items.map(cell) });
    const close = el("button", { class: "submenu-close", attrs: { "aria-label": "Close the submenu" }, children: [Icons.chevronRight()] });
    close.addEventListener("click", shut);
    const catcher = el("div", { class: "submenu-catch", attrs: { "aria-hidden": "true" } });
    catcher.addEventListener("click", shut);
    layer.append(catcher, el("div", { class: "submenu", attrs: { role: "menu", "aria-label": "Submenu" }, children: [close, column(spec.left), column(spec.right)] }));
    return layer;
  }

  /** Put the submenu away; where the focus stood in it, or `toTab` says so, [<] takes it. */
  private shutSubmenu(toTab = false): void {
    const focused = activeIn(this.lcd);
    const inside = focused !== null && this.lcd.querySelector(":scope > .submenu-layer")?.contains(focused) === true;
    this.submenuOpen = false;
    this.render();
    if (inside || toTab) this.lcd.querySelector<HTMLElement>(":scope > .submenu-layer > .submenu-tab")?.focus({ preventScroll: true });
  }

  /**
   * The message the unit raises from the foot of the glass after an operation, as
   * after a submenu [Copy] ("GATE Parameters Copied."): it rises, stands about 1.8 s
   * and drops away, over everything on the glass (confirmed on a URX44V). No figure
   * shows it; it takes the dialog's sheet, frame and mark.
   */
  private showMessage(text: string): void {
    this.message?.remove();
    const node = el("div", {
      class: "lcd-message",
      attrs: { role: "status" },
      children: [el("span", { class: "lcd-message-mark", children: [Icons.info()] }), el("span", { text })],
    });
    node.addEventListener("animationend", () => {
      node.remove();
      if (this.message === node) this.message = undefined;
    });
    this.message = node;
    this.lcd.appendChild(node);
  }

  private buildKnobToggle(on: boolean): HTMLElement {
    const node = el("button", {
      class: "udk-toggle",
      attrs: { "aria-label": "USER DEFINED KNOBS mode" },
      onTap: aimed(() => void this.ctx.store.set("ui.userDefinedKnobs", !on), { kind: "path", path: "ui.userDefinedKnobs" }),
      children: [Icons.knob()],
    });
    setPressed(node, on);
    return node;
  }

  /** One division of the readout bar: the value it carries over what it names. */
  private knobCell(value: string, label: string, extraClass = ""): HTMLElement {
    return el("div", {
      class: `knob-cell ${extraClass}`.trim(),
      children: [
        el("div", { class: "knob-cell-value", text: value }),
        el("div", { class: "knob-cell-label", text: label }),
      ],
    });
  }

  /** Make a division the knob that turns `spec`: dragging it, the wheel over it and the arrow keys. */
  private turnCell(cell: HTMLElement, spec: NumericSpec, name: string, onEngage?: () => void): void {
    const v = this.ctx.store.num(spec.path, spec.fallback);
    cell.tabIndex = 0;
    cell.setAttribute("role", "slider");
    setSpokenAttr(cell, "aria-label", name);
    setAriaValue(cell, spec, v);
    if (standsStill(this.ctx, spec)) cell.setAttribute("aria-disabled", "true");
    attachSpin(this.ctx, cell, spec, onEngage);
  }

  private buildKnobStrip(udk: boolean): void {
    if (udk) {
      const bank = this.ctx.store.num("setup.udk.bank", 1);
      for (const knob of UDK_KNOBS) {
        const assign = udkAssignment(this.ctx.store.str(udkPath(bank, knob), UDK_UNASSIGNED));
        // A knob with nothing on it carries a dash where a value would be, over
        // an empty name band.
        const spec = assign.spec;
        const value = spec ? formatValue(spec, this.ctx.store.num(spec.path, spec.fallback)) : "---";
        const cell = this.knobCell(value, spec ? assign.short : "", "is-udk");
        // A knob with something on it turns that, as a division does in the ordinary bar,
        // and goes on turning it while a screen's 1-knob pins the focus.
        if (spec) this.turnCell(cell, { ...spec, pinFree: true }, assign.value);
        this.knobStripNode.appendChild(cell);
      }
      // The page number sits astride the bar's top edge, and each end of the bar
      // is the step to the page beside it.
      this.knobStripNode.appendChild(el("div", { class: "knob-bank", text: String(bank) }));
      for (const [delta, mark] of [
        [-1, "\u2039"],
        [1, "\u203a"],
      ] as const) {
        const to = bank + delta;
        if (!UDK_BANKS.includes(to as (typeof UDK_BANKS)[number])) continue;
        this.knobStripNode.appendChild(
          el("button", {
            class: `knob-bank-step knob-bank-${delta < 0 ? "prev" : "next"}`,
            attrs: { "aria-label": `User defined knobs page ${to}` },
            onTap: writing("setup.udk.bank", () => void this.ctx.store.set("setup.udk.bank", to)),
            text: mark,
          }),
        );
      }
      return;
    }
    const pages = Math.max(1, Math.ceil(this.knobs.length / KNOB_CELLS));
    const page = Math.min(this.knobPage, pages - 1);
    const shown = this.knobs.slice(page * KNOB_CELLS, (page + 1) * KNOB_CELLS);
    while (shown.length < KNOB_CELLS) shown.push(null);
    for (const spec of shown) {
      if (!spec) {
        // An empty division still carries the label band: the bar's is unbroken.
        this.knobStripNode.appendChild(
          el("div", { class: "knob-cell is-empty", children: [el("div", { class: "knob-cell-label" })] }),
        );
        continue;
      }
      if (!("path" in spec)) {
        this.knobStripNode.appendChild(this.knobCell(spec.text, spec.label));
        continue;
      }
      // On the unit this is a readout and the knob under it does the turning.
      // Nothing here draws those knobs, so the division is the knob: dragging
      // it, the wheel over it and the arrow keys move the value it names.
      // A division the unit is holding itself reads out and does not turn.
      const cell = this.knobCell(
        formatValue(spec, this.ctx.store.num(spec.path, spec.fallback)),
        spec.label,
        spec.locked === true ? "is-driven" : "",
      );
      this.turnCell(cell, spec, spec.said ?? spec.label, spec.locked === true ? undefined : () => this.ctx.focus.take(spec));
      this.knobStripNode.appendChild(cell);
    }
    // More parameters than divisions: a step sits in the label band at each end
    // of the bar that has a page beyond it.
    for (const delta of [-1, 1] as const) {
      const to = page + delta;
      if (to < 0 || to >= pages) continue;
      this.knobStripNode.appendChild(
        el("button", {
          class: `knob-page-step knob-page-${delta < 0 ? "prev" : "next"}`,
          attrs: { "aria-label": `Knob page ${to + 1} of ${pages}` },
          onTap: () => {
            this.knobPage = to;
            this.scheduleRepaint();
          },
          children: [delta < 0 ? Icons.pageBack() : Icons.pageOn()],
        }),
      );
    }
  }

  /**
   * A tap on the bare screen leaves a screen the shell draws no exits for, unless
   * the screen is left through its own controls alone. The
   * screen's own area, every control and whatever is laid over the screen keep
   * their taps. The knob bar is bare screen around its controls, and the whole
   * of it is under a sheet that holds its controls out of reach. A press that
   * went down on one of them is no tap on the bare screen wherever it is let go.
   */
  private attachBackdrop(): void {
    const keeps = (target: EventTarget | null): boolean =>
      (target as HTMLElement).closest(`${INTERACTIVE}, .main, [data-overlay]`) !== null;
    let pressKept = false;
    this.lcd.addEventListener(
      "pointerdown",
      (ev) => {
        pressKept = keeps(ev.target);
      },
      true,
    );
    this.lcd.addEventListener("click", (ev) => {
      const fromKept = pressKept;
      pressKept = false;
      const def = this.registry.get(this.ctx.nav.current.id);
      if (def?.shellExits !== false || def.leavesOnTouchAround === false) return;
      if (fromKept || keeps(ev.target)) return;
      this.ctx.nav.back();
    });
  }

  /**
   * Tab and Shift+Tab go round the controls of the modal on top, wherever the
   * focus stands, so the keys cannot leave it. A modal with none in it leaves
   * Tab to the page.
   */
  private buildTabTrap(): (ev: KeyboardEvent) => void {
    return (ev) => {
      if (ev.key !== "Tab") return;
      const focused = activeIn(this.lcd);
      if (!this.ownsDocument && !this.lcd.contains(focused)) return;
      const top = this.topLayer();
      if (!top?.modal) return;
      const stops = [...top.node.querySelectorAll<HTMLElement>("*")].filter((n) => n.tabIndex >= 0);
      if (stops.length === 0) return;
      ev.preventDefault();
      const at = stops.indexOf(focused as HTMLElement);
      const step = ev.shiftKey ? -1 : 1;
      const next = at < 0 ? (ev.shiftKey ? stops.length - 1 : 0) : (at + step + stops.length) % stops.length;
      stops[next]?.focus();
    };
  }

  /**
   * Escape does what the toolbar's back arrow does, on every screen. Anything
   * layered over the screen owns the key while it is up: it cancels the dialog,
   * the sheet or the list on top wherever on the glass the focus stands, or with
   * nothing focused. The submenu out is put away, and the screen stays. A field
   * being typed into keeps it for the edit in hand — an IME composition included.
   * A control of the page around the glass keeps it whole.
   */
  private buildEscapeHandler(): (ev: KeyboardEvent) => void {
    // On the window: a screen that draws no exits leaves focus on the document.
    return (ev) => {
      if (ev.key !== "Escape" || ev.isComposing) return;
      const origin = originOf(ev);
      const target = origin instanceof HTMLElement ? origin : null;
      const unfocused = !target || target === document.body || target === document.documentElement;
      if (unfocused ? !this.ownsDocument : !this.lcd.contains(target)) return;
      if (this.lcd.querySelector("[data-overlay]")) {
        const cancel = this.topLayer()?.modal?.cancel;
        if (!cancel) return;
        ev.preventDefault();
        cancel();
        return;
      }
      if (target?.closest("input, textarea, [contenteditable], [role='textbox']")) return;
      ev.preventDefault();
      // The submenu out puts it away, and nothing more.
      if (this.submenuOpen) {
        if (!ev.repeat) this.shutSubmenu(true);
        return;
      }
      // A key held down goes back once, as the back arrow held down does.
      if (ev.repeat) return;
      this.ctx.nav.back();
    };
  }

  /** Swiping the main area left or right steps the channel bank. Returns the step that lets the window go. */
  private attachSwipe(): () => void {
    // On HOME a sideways finger steps the bank, and one up or down still scrolls the page.
    const swipes = (): boolean => this.ctx.nav.current.id === "home";
    const takeTouch = (): void => {
      this.mainNode.style.touchAction = swipes() ? "pan-y" : "";
    };
    takeTouch();
    this.ctx.nav.onChange(takeTouch);
    // A swipe is a press on the main area, off any control, let go over the main
    // area; a press let go anywhere else, or cancelled, steps nothing. Where it is
    // let go is where the pointer stands, not where its release is sent: a finger's
    // release is sent to the element it pressed on. A second finger neither takes
    // the swipe nor ends it.
    const holds = new PointerHolds<HTMLElement>();
    let stop = (): void => undefined;
    this.mainNode.addEventListener("pointerdown", (ev) => {
      if (!holds.take(ev, [this.mainNode]) || (ev.target as HTMLElement).closest(INTERACTIVE)) return;
      const startX = ev.clientX;
      stop = holds.follow(ev, [this.mainNode], () => undefined, (last) => {
        if (last?.type !== "pointerup" || !swipes()) return;
        const dx = last.clientX - startX;
        const over = elementAt(this.mainNode, last.clientX, last.clientY);
        if (Math.abs(dx) < 40 || over === null || !this.mainNode.contains(over)) return;
        stepBank(this.ctx, dx < 0 ? 1 : -1);
      });
    });
    return () => stop();
  }
}
