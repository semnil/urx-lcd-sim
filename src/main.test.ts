import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { type FakeIndexedDb, fakeIndexedDb } from "./app/fake-indexeddb";
import { type Keeper, type Kept, openKeeper, openKept, readUnit, startSaving } from "./app/persist";
import { DeviceStore } from "./device/store";
import { SimTransport } from "./device/sim-transport";
import { factoryState } from "./model/defaults";
import { unitById } from "./model/units";
import { SHORT_PROGRESS_MS } from "./ui/widgets";

// The page around the screen: the simulator's own chrome, as the page opens it.

const flush = (): Promise<void> => new Promise((resolve) => setTimeout(resolve, 0));

/** Where the browser keeps the unit. */
const KEY = "urx-lcd-sim.state";

/** A unit left with CH 1's level moved off where it ships. */
const SAVED = JSON.stringify({ version: 1, model: "URX44V", values: { "ch.ch1.level": -9 } });

/** What the page does when it is left, for the page a test opened. */
let unload: ((ev: Event) => void) | null = null;

/** The page a test opened, let go as the browser lets a page go. */
function letGo(): void {
  if (!unload) return;
  unload(new PageTransitionEvent("pagehide", { persisted: false }));
  window.removeEventListener("pagehide", unload);
  unload = null;
}

/** The browser's IndexedDB, fresh for each test, which every page a test opens reads as its own. */
let idb: FakeIndexedDb;
let keeper: Keeper;

beforeEach(() => {
  idb = fakeIndexedDb();
  keeper = openKeeper(idb.factory) as Keeper;
  Object.defineProperty(window, "indexedDB", { value: idb.factory, configurable: true, writable: true });
});

afterEach(() => {
  letGo();
  document.getElementById("app")?.remove();
  window.localStorage.clear();
});

/** The values the browser holds for `model`: the record, or what a version before IndexedDB kept. */
async function readSaved(model: string): Promise<Record<string, unknown> | null> {
  const kept = (await keeper.read()) ?? { token: null, model: null, unit: window.localStorage.getItem(KEY) };
  return readUnit(kept, model);
}

/** The page as it opens with `saved` in the browser's storage, once the unit is up. */
async function open(saved: string): Promise<HTMLElement> {
  window.localStorage.setItem(KEY, saved);
  const app = document.createElement("div");
  app.id = "app";
  document.body.appendChild(app);
  const listen = vi.spyOn(window, "addEventListener");
  vi.resetModules();
  await import("./main");
  const left = listen.mock.calls.find(([type]) => type === "pagehide")?.[1];
  unload = typeof left === "function" ? (left as (ev: Event) => void) : null;
  listen.mockRestore();
  for (let i = 0; i < 100 && !app.querySelector(".chrome-device > button"); i++) await flush();
  return app;
}

/** A key pressed and let go where the focus stands. */
async function press(key: string): Promise<void> {
  const node = document.activeElement ?? document.body;
  node.dispatchEvent(new KeyboardEvent("keydown", { key, bubbles: true, cancelable: true }));
  await flush();
  node.dispatchEvent(new KeyboardEvent("keyup", { key, bubbles: true, cancelable: true }));
  for (let i = 0; i < 10; i++) await flush();
}

const deviceControl = (): HTMLButtonElement => document.querySelector<HTMLButtonElement>('.chrome-device > button')!;
const chooseDevice = (operation: "current" | "reset"): void => {
  if (!document.querySelector('.chrome-device [role="menu"]')) {
    if (deviceControl().getAttribute("aria-expanded") === "true") deviceControl().click();
    deviceControl().click();
  }
  document.querySelector<HTMLButtonElement>(`.chrome-device [data-operation="${operation}"]`)!.click();
};
const resetButton = (app: HTMLElement, text: string): HTMLElement | undefined =>
  [...app.querySelectorAll<HTMLElement>(".chrome-reset button")].find((b) => b.textContent === text);

/** Waits for the unit `id` to come up on the glass. */
async function startedAs(app: HTMLElement, id: string): Promise<void> {
  for (let i = 0; i < 100 && app.querySelector(".lcd")?.getAttribute("aria-label") !== `${id} LCD`; i++) await flush();
}

describe("[Unit model]", () => {
  it("opens the page with the focus on none of the chrome", async () => {
    await open(SAVED);
    expect(document.activeElement).toBe(document.body);
  });

  it("keeps the focus through the change of model it makes, so the next key goes on choosing", async () => {
    const app = await open(SAVED);
    const before = app.querySelector<HTMLSelectElement>('select[aria-label="Unit model"]');
    before?.focus();
    if (before) before.value = "URX22";
    before?.dispatchEvent(new Event("change", { bubbles: true }));
    await startedAs(app, "URX22");
    const after = app.querySelector<HTMLSelectElement>('select[aria-label="Unit model"]');
    expect([after === before, after?.value, document.activeElement === after]).toEqual([false, "URX22", true]);
  });
});

describe("[GitHub]", () => {
  it("is a link to the repository that opens in another tab without handing over the opener", async () => {
    const app = await open(SAVED);
    const link = app.querySelector<HTMLAnchorElement>(".chrome-controls > a.chrome-repository");
    expect([link?.getAttribute("aria-label"), link?.getAttribute("href"), link?.target, link?.rel]).toEqual([
      "GitHub", "https://github.com/semnil/urx-lcd-sim", "_blank", "noopener",
    ]);
  });
});

describe("[Device menu]", () => {
  it("keeps the menu during an internal focus transition before the destination receives focus", async () => {
    const app = await open(SAVED);
    deviceControl().click();
    const current = app.querySelector<HTMLElement>('[data-operation="current"]')!;
    const all = app.querySelector<HTMLElement>('[data-operation="reset"]')!;
    const active = vi.spyOn(document, "activeElement", "get").mockReturnValue(document.body);
    try {
      current.dispatchEvent(new FocusEvent("focusout", { bubbles: true, relatedTarget: all }));
      await flush();
      expect(app.querySelector<HTMLElement>('[role="menu"]')?.hidden).toBe(false);
    } finally {
      active.mockRestore();
    }
    all.focus();
    all.click();
    expect(app.querySelector(".chrome-reset-ask")?.textContent).toContain("Initialize all memories?");
    expect(document.activeElement?.textContent).toBe("Cancel");
    (document.activeElement as HTMLElement).click();
    expect(app.querySelector(".chrome-reset-ask")).toBeNull();
    expect(document.activeElement).toBe(deviceControl());
    expect(await readSaved("URX44V")).toMatchObject({ "ch.ch1.level": -9 });
  });

  it.each([
    ["ArrowDown", "Initialize Current Memories"],
    ["ArrowUp", "Initialize All Memories"],
  ])("opens with %s and navigates to endpoints and around the menu", async (key, first) => {
    await open(SAVED);
    deviceControl().focus();
    await press(key);
    expect(document.activeElement?.textContent).toBe(first);
    await press("Home");
    expect(document.activeElement?.textContent).toBe("Initialize Current Memories");
    await press("ArrowUp");
    expect(document.activeElement?.textContent).toBe("Initialize All Memories");
    await press("ArrowDown");
    expect(document.activeElement?.textContent).toBe("Initialize Current Memories");
    await press("End");
    expect(document.activeElement?.textContent).toBe("Initialize All Memories");
    await press("ArrowUp");
    expect(document.activeElement?.textContent).toBe("Initialize Current Memories");
    await press("Escape");
    expect(document.activeElement).toBe(deviceControl());
  });

  it("leaves composing keys and inside pointers alone, and ignores an action from the replaced menu", async () => {
    const app = await open(SAVED);
    deviceControl().focus();
    const composing = new KeyboardEvent("keydown", { key: "ArrowDown", isComposing: true, bubbles: true, cancelable: true });
    deviceControl().dispatchEvent(composing);
    expect(composing.defaultPrevented).toBe(false);
    expect(app.querySelector<HTMLElement>(".chrome-device-popup")!.hidden).toBe(true);
    await press("ArrowDown");
    const menu = app.querySelector<HTMLElement>('[role="menu"]')!;
    const action = menu.querySelector<HTMLButtonElement>('[data-operation="current"]')!;
    action.dispatchEvent(new Event("pointerdown", { bubbles: true }));
    expect(app.querySelector('[role="menu"]')).toBe(menu);
    action.click();
    const question = app.querySelector(".chrome-reset-ask");
    action.click();
    expect(app.querySelector(".chrome-reset-ask")).toBe(question);
    expect(document.activeElement?.textContent).toBe("Cancel");
    await press("Escape");
    expect(await readSaved("URX44V")).toMatchObject({ "ch.ch1.level": -9 });
  });

  it("uses the selector style before the link indicator and offers only actions without a selected item", async () => {
    const app = await open(SAVED);
    expect(deviceControl().classList.contains("chrome-select")).toBe(true);
    expect(deviceControl().parentElement?.nextElementSibling?.classList.contains("chrome-link")).toBe(true);
    expect(app.querySelector(".chrome-actions")).toBeNull();
    expect(app.querySelector<HTMLElement>(".chrome-device-popup")!.hidden).toBe(true);
    deviceControl().click();
    const menu = app.querySelector<HTMLElement>('[role="menu"]')!;
    expect([...menu.querySelectorAll('[role="menuitem"]')].map((item) => item.textContent)).toEqual([
      "Initialize Current Memories", "Initialize All Memories",
    ]);
    expect(menu.querySelector('option, [aria-selected], [aria-checked], [role="menuitemradio"], [role="menuitemcheckbox"]')).toBeNull();
    expect(document.activeElement?.textContent).toBe("Initialize Current Memories");
    await press("ArrowDown");
    expect(document.activeElement?.textContent).toBe("Initialize All Memories");
    await press("Home");
    expect(document.activeElement?.textContent).toBe("Initialize Current Memories");
    await press("Escape");
    expect(document.activeElement).toBe(deviceControl());
    expect(await readSaved("URX44V")).toMatchObject({ "ch.ch1.level": -9 });
  });

  it("permits the same command after cancellation and closes the menu when focus or a pointer moves outside", async () => {
    const app = await open(SAVED);
    chooseDevice("current");
    expect(document.activeElement?.textContent).toBe("Cancel");
    await press("Escape");
    expect(document.activeElement).toBe(deviceControl());
    chooseDevice("current");
    expect(app.querySelector(".chrome-current .chrome-reset-ask")).not.toBeNull();
    await press("Escape");
    deviceControl().click();
    const model = app.querySelector<HTMLSelectElement>('[aria-label="Unit model"]')!;
    model.focus();
    await flush();
    expect(app.querySelector<HTMLElement>(".chrome-device-popup")!.hidden).toBe(true);
    expect(document.activeElement).toBe(model);
    deviceControl().click();
    document.body.dispatchEvent(new Event("pointerdown", { bubbles: true }));
    expect(app.querySelector<HTMLElement>(".chrome-device-popup")!.hidden).toBe(true);
    expect(await readSaved("URX44V")).toMatchObject({ "ch.ch1.level": -9 });
  });
});

describe("[Initialize All Memories]", () => {
  it("gives the focus back to [Device] once [Cancel] takes the question back", async () => {
    const app = await open(SAVED);
    chooseDevice("reset");
    resetButton(app, "Cancel")?.focus();
    await press("Enter");
    expect(app.querySelector(".chrome-reset-ask"), "the question is gone").toBeNull();
    expect(document.activeElement).toBe(deviceControl());
  });

  it("puts the focus on [Device] of the unit started again from [Initialize]", async () => {
    const app = await open(SAVED);
    const lcd = app.querySelector(".lcd");
    chooseDevice("reset");
    resetButton(app, "Initialize")?.focus();
    await press("Enter");
    for (let i = 0; i < 100 && app.querySelector(".lcd") === lcd; i++) await flush();
    expect(app.querySelector(".lcd"), "the unit started again").not.toBe(lcd);
    expect(document.activeElement).toBe(deviceControl());
  });

  it("asks with the focus on [Cancel], one Shift+Tab short of [Initialize]", async () => {
    const app = await open(SAVED);
    chooseDevice("reset");
    expect(app.querySelector(".chrome-reset-ask"), "it asks").not.toBeNull();
    expect(document.activeElement?.textContent).toBe("Cancel");
    const buttons = [...app.querySelectorAll<HTMLElement>(".chrome-reset button")].map((b) => b.textContent);
    expect(buttons.indexOf("Initialize"), "[Initialize] stands just before [Cancel]").toBe(buttons.indexOf("Cancel") - 1);
  });

  it("keeps everything the unit holds through Enter pressed twice", async () => {
    const app = await open(SAVED);
    chooseDevice("reset");
    await press("Enter");
    expect(window.localStorage.getItem(KEY), "the unit is still stored").toBe(SAVED);
    expect(app.querySelector(".chrome-reset-ask"), "the question is gone").toBeNull();
  });

  it("takes the question back on Escape as [Cancel] does, the focus on [Device] and the glass where it was", async () => {
    const seen: (string | boolean | null | undefined)[][] = [];
    for (const on of ["Cancel", "Initialize"]) {
      const app = await open(SAVED);
      app.querySelector<HTMLElement>('.lcd .icon-btn[aria-label="SETUP"]')?.click();
      await flush();
      chooseDevice("reset");
      resetButton(app, on)?.focus();
      await press("Escape");
      seen.push([
        on,
        app.querySelector(".chrome-reset-ask") === null,
        document.activeElement === deviceControl(),
        app.querySelector<HTMLElement>(".lcd .toolbar")?.dataset["screen"],
        window.localStorage.getItem(KEY) === SAVED,
      ]);
      letGo();
      app.remove();
    }
    expect(seen).toEqual([
      ["Cancel", true, true, "setup", true],
      ["Initialize", true, true, "setup", true],
    ]);
  });

  it.each(["reset", "current"] as const)("takes the %s question back as [Cancel] does once the focus moves out of [Device], leaving the focus where it moved", async (operation) => {
    const app = await open(SAVED);
    chooseDevice(operation);
    expect(app.querySelector(".chrome-reset-ask"), "it asks").not.toBeNull();
    const setup = app.querySelector<HTMLElement>('.lcd .icon-btn[aria-label="SETUP"]')!;
    setup.focus();
    await flush();
    expect(app.querySelector(".chrome-reset-ask"), "the question is gone").toBeNull();
    expect(document.activeElement, "the focus stays where it moved").toBe(setup);
    expect(window.localStorage.getItem(KEY), "the unit is still stored").toBe(SAVED);
  });

  it("leaves Escape alone on [Device] while it asks nothing", async () => {
    await open(SAVED);
    const ask = deviceControl();
    ask.focus();
    const down = new KeyboardEvent("keydown", { key: "Escape", bubbles: true, cancelable: true });
    ask.dispatchEvent(down);
    await flush();
    expect([down.defaultPrevented, deviceControl() === ask]).toEqual([false, true]);
  });

  it("drops everything the unit holds once [Initialize] itself is pressed", async () => {
    const app = await open(SAVED);
    chooseDevice("reset");
    resetButton(app, "Initialize")?.focus();
    await press("Enter");
    for (let i = 0; i < 100 && (await readSaved("URX44V"))?.["ch.ch1.level"] !== 0; i++) await flush();
    expect((await readSaved("URX44V"))?.["ch.ch1.level"], "the unit as it ships is stored in place of what was").toBe(0);
    expect(app.querySelector(".chrome-reset-ask"), "the unit starts again").toBeNull();
  });
});

describe("[Initialize Current Memories]", () => {
  const currentBox = (): HTMLElement => document.querySelector<HTMLElement>(".chrome-current")!;
  const button = (text: string): HTMLElement => {
    return [...currentBox().querySelectorAll<HTMLElement>("button")].find((node) => node.textContent === text)!;
  };
  const click = (node: HTMLElement): void => {
    node.dispatchEvent(new MouseEvent("click", { bubbles: true, detail: 1 }));
  };

  it("asks with [Cancel] focused and leaves the unit where it was when canceled", async () => {
    window.localStorage.setItem(STATE_KEY, JSON.stringify({ version: 1, model: "URX44V", values: { "ch.ch1.level": -9 } }));
    await openPage();
    chooseDevice("current");
    expect(currentBox().querySelector(".chrome-reset-ask")?.textContent).toBe(
      "Initialize current memories? Current values and settings will return to factory defaults. Saved scene memories and the microSD card will stay. This cannot be undone.",
    );
    expect(document.activeElement).toBe(button("Cancel"));
    click(button("Cancel"));
    expect(currentBox().querySelector(".chrome-reset-ask")).toBeNull();
    expect(document.activeElement).toBe(deviceControl());
    expect(firstLevel()?.getAttribute("aria-valuenow")).toBe("-9");
  });

  it("opens one initialization question at a time and returns focus on Escape", async () => {
    await openPage();
    chooseDevice("current");
    chooseDevice("reset");
    expect(currentBox().querySelector(".chrome-reset-ask")).toBeNull();
    expect(document.querySelectorAll(".chrome-reset-ask").length).toBe(1);
    chooseDevice("current");
    expect(document.querySelector(".chrome-reset .chrome-reset-ask")).toBeNull();
    await press("Escape");
    expect(document.querySelector(".chrome-reset-ask")).toBeNull();
    expect(document.activeElement).toBe(deviceControl());
  });

  it("rejects the second click and the click before 500 ms, and initializes at 500 ms", async () => {
    window.localStorage.setItem(STATE_KEY, JSON.stringify({ version: 1, model: "URX44V", values: { "ch.ch1.level": -9 } }));
    await openPage();
    const now = vi.spyOn(performance, "now").mockReturnValue(0);
    const { SimTransport } = await import("./device/sim-transport");
    const close = vi.spyOn(SimTransport.prototype, "close");
    try {
      chooseDevice("current");
      now.mockReturnValue(600);
      button("Initialize").dispatchEvent(new MouseEvent("click", { bubbles: true, detail: 2 }));
      now.mockReturnValue(499);
      click(button("Initialize"));
      expect(close, "neither rejected click tears down the unit").not.toHaveBeenCalled();
      expect(shownLevel()).toBe("-9");
      expect(currentBox().querySelector(".chrome-reset-ask")).not.toBeNull();
      now.mockReturnValue(500);
      click(button("Initialize"));
      expect(close, "the accepted click starts the unit again").toHaveBeenCalledTimes(1);
      await until("current values reset at the hold boundary", () => shownLevel() === "0");
    } finally {
      now.mockRestore();
      close.mockRestore();
    }
  });

  it("starts the unit once when the confirmation is activated again while its storage read is pending", async () => {
    window.localStorage.setItem(STATE_KEY, JSON.stringify({ version: 1, model: "URX44V", values: { "ch.ch1.level": -9 } }));
    await openPage();
    const { SimTransport } = await import("./device/sim-transport");
    const snapshot = vi.spyOn(SimTransport.prototype, "snapshot");
    const now = vi.spyOn(performance, "now").mockReturnValue(0);
    try {
      chooseDevice("current");
      now.mockReturnValue(500);
      idb.hold();
      const initialize = button("Initialize");
      const cancel = button("Cancel");
      click(initialize);
      const startingTrigger = deviceControl();
      expect(startingTrigger.getAttribute("aria-disabled")).toBe("true");
      click(initialize);
      click(cancel);
      startingTrigger.click();
      await press("ArrowDown");
      await press("Escape");
      expect(deviceControl()).toBe(startingTrigger);
      expect(document.querySelector<HTMLElement>(".chrome-device-popup")!.hidden).toBe(true);
      idb.release();
      await until("the initialized unit", () => shownLevel() === "0");
      await idb.idle();
      expect(snapshot, "one new simulated unit was attached").toHaveBeenCalledTimes(1);
    } finally {
      idb.release();
      now.mockRestore();
      snapshot.mockRestore();
    }
  });

  it.each(["URX44V", "URX44", "URX22"])("resets %s's current values while keeping scene memories and its card in storage", async (model) => {
    const sceneState = JSON.stringify({ "ch.ch1.level": -9 });
    const card = JSON.stringify([
      { name: "Live.urxf", kind: "data", seconds: 0, tracks: 0, stamp: "", dir: "/" },
      { name: "Take.wav", kind: "take", seconds: 2, tracks: 2, stamp: "", dir: "/" },
    ]);
    const memories = {
      "scene.Standard.5.title": "Live",
      "scene.Standard.5.state": sceneState,
      "scene.Standard.5.protect": 1,
      "scene.Simple.63.title": "Acoustic",
      "scene.Simple.63.state": sceneState,
      "scene.Simple.63.protect": 0,
    };
    const cardValues = model === "URX22" ? {} : {
      "sd.card": card,
      "sd.cardName": "MYCARD",
      "sd.file./Live.urxf": JSON.stringify({ "ch.ch1.level": -9 }),
      "sd.trackCount": 8,
    };
    const values = {
      "ch.ch1.level": -9,
      "setup.brightness": 3,
      "scene.current": 5,
      "scene.bank": "Simple",
      ...memories,
      ...cardValues,
    };
    window.localStorage.setItem(STATE_KEY, JSON.stringify({ version: 1, model, values }));
    await openPage();
    chooseDevice("current");
    expect(currentBox().querySelector(".chrome-reset-ask")?.textContent).toBe(model === "URX22"
      ? "Initialize current memories? Current values and settings will return to factory defaults. Saved scene memories will stay. This cannot be undone."
      : "Initialize current memories? Current values and settings will return to factory defaults. Saved scene memories and the microSD card will stay. This cannot be undone.");
    await pause(600);
    click(button("Initialize"));
    await until("current values reset", () => shownLevel() === "0");
    await until("current values stored", async () => (await readSaved(model))?.["ch.ch1.level"] === 0);
    const kept = (await readSaved(model))!;
    expect([kept["ch.ch1.level"], kept["setup.brightness"], kept["scene.current"], kept["scene.bank"]]).toEqual([
      0, 10, 0, "Standard",
    ]);
    expect(Object.fromEntries(Object.keys(memories).map((key) => [key, kept[key]]))).toEqual(memories);
    if (model !== "URX22") {
      expect(kept["sd.trackCount"]).toBe(16);
      expect([kept["sd.card"], kept["sd.cardName"], kept["sd.file./Live.urxf"]]).toEqual([
        card, "MYCARD", cardValues["sd.file./Live.urxf"],
      ]);
    }
    expect(document.activeElement).toBe(deviceControl());
  });
});

describe("initialization and model changes share one startup", () => {
  it.each(["current", "reset"] as const)("keeps %s initialization exclusive until startup completes", async (operation) => {
    window.localStorage.setItem(STATE_KEY, SAVED);
    await openPage();
    const { SimTransport } = await import("./device/sim-transport");
    const snapshot = vi.spyOn(SimTransport.prototype, "snapshot");
    const now = vi.spyOn(performance, "now").mockReturnValue(0);
    try {
      chooseDevice(operation);
      expect(modelSelect()?.disabled).toBe(false);
      now.mockReturnValue(500);
      idb.hold();
      document.querySelector<HTMLButtonElement>(".chrome-reset-panel .is-danger")!.click();
      const select = modelSelect()!;
      expect(select.disabled).toBe(true);
      select.value = "URX22";
      select.dispatchEvent(new Event("change"));
      idb.release();
      await until("initialized current values", () => shownLevel() === "0");
      await idb.idle();
      expect(snapshot).toHaveBeenCalledTimes(1);
      expect(modelSelect()?.disabled).toBe(false);
      expect([modelSelect()?.value, lcdModel(), (await keeper.read())?.model]).toEqual(["URX44V", "URX44V LCD", "URX44V"]);
      const edited = await nudgeLevel("URX44V");
      expect(document.querySelector(".chrome-notice")?.textContent).not.toMatch(/another tab/i);
      await openPage();
      expect([modelSelect()?.value, shownLevel()]).toEqual(["URX44V", edited]);
      await chooseModel("URX22");
      const changed = await nudgeLevel("URX22");
      await openPage();
      expect([modelSelect()?.value, shownLevel()]).toEqual(["URX22", changed]);
    } finally {
      idb.release();
      now.mockRestore();
      snapshot.mockRestore();
    }
  });

  it.each(["current", "reset"] as const)("permits a model change during %s confirmation and blocks initialization during its startup", async (operation) => {
    window.localStorage.setItem(STATE_KEY, SAVED);
    await openPage();
    const { SimTransport } = await import("./device/sim-transport");
    const snapshot = vi.spyOn(SimTransport.prototype, "snapshot");
    const now = vi.spyOn(performance, "now").mockReturnValue(0);
    try {
      chooseDevice(operation);
      expect(modelSelect()?.disabled).toBe(false);
      const confirm = document.querySelector<HTMLButtonElement>(".chrome-reset-panel .is-danger")!;
      now.mockReturnValue(500);
      idb.hold();
      const select = modelSelect()!;
      select.focus();
      select.value = "URX22";
      select.dispatchEvent(new Event("change"));
      expect(select.disabled).toBe(true);
      confirm.click();
      select.value = "URX44";
      select.dispatchEvent(new Event("change"));
      idb.release();
      await until("selected model", () => lcdModel() === "URX22 LCD");
      await idb.idle();
      expect(snapshot).toHaveBeenCalledTimes(1);
      expect(document.activeElement).toBe(modelSelect());
      expect(modelSelect()?.disabled).toBe(false);
      expect((await keeper.read())?.model).toBe("URX22");
      const edited = await nudgeLevel("URX22");
      expect(document.querySelector(".chrome-notice")?.textContent).not.toMatch(/another tab/i);
      await openPage();
      expect([modelSelect()?.value, shownLevel()]).toEqual(["URX22", edited]);
    } finally {
      idb.release();
      now.mockRestore();
      snapshot.mockRestore();
    }
  });
});

describe("a page in another page's frame", () => {
  const parent = Object.getOwnPropertyDescriptor(window, "parent")!;
  afterEach(() => {
    Object.defineProperty(window, "parent", parent);
  });

  it("draws nothing, so another page cannot lead a visitor's clicks onto the glass", async () => {
    Object.defineProperty(window, "parent", { value: {}, configurable: true });
    const app = await open(SAVED);
    expect(app.childElementCount).toBe(0);
  });

  it("draws the page when it stands in no frame", async () => {
    expect(window.parent).toBe(window);
    const app = await open(SAVED);
    expect(app.querySelector(".lcd")).not.toBeNull();
  });
});

describe("the page's landmarks", () => {
  it("holds the glass in the page's one main landmark, between the header and the footer", async () => {
    const app = await open(SAVED);
    const glass = app.querySelector('.lcd[role="application"]');
    expect([...app.children].map((n) => n.tagName.toLowerCase()), "the header, the main landmark and the footer").toEqual(["header", "main", "footer"]);
    expect(app.querySelectorAll("main, [role='main']").length, "one main landmark").toBe(1);
    expect(glass?.closest("main, [role='main']")?.parentElement, "and the glass inside it").toBe(app);
  });
});

// The page as a visitor opens it: main.ts run against an #app, its chrome and
// the screen it mounts. A reload is the page torn down and main.ts run afresh.

const STATE_KEY = "urx-lcd-sim.state";
const MODEL_KEY = "urx-lcd-sim.model";

/** The browser's own timer, which keeps running while a test holds the page's timers still. */
const realSetTimeout = globalThis.setTimeout;
const pause = (ms: number): Promise<void> => new Promise((resolve) => realSetTimeout(resolve, ms));

/** Wait for `ready` to hold, and fail with `what` when it does not. */
async function until(what: string, ready: () => boolean | Promise<boolean>, ms = 4000): Promise<void> {
  const end = Date.now() + ms;
  while (!(await ready())) {
    if (Date.now() > end) throw new Error(`timed out waiting for ${what}`);
    await pause(10);
  }
}

const modelSelect = (): HTMLSelectElement | null => document.querySelector<HTMLSelectElement>('select[aria-label="Unit model"]');
const lcdModel = (): string | null => document.querySelector(".lcd[role='application']")?.getAttribute("aria-label") ?? null;
const firstLevel = (): HTMLElement | null => document.querySelector<HTMLElement>(".strip-level[role='slider']");

/** What the browser fires on the page as it is left; `kept` where it keeps the page to bring back. */
function leave(kept: boolean): void {
  window.dispatchEvent(new Event("beforeunload"));
  window.dispatchEvent(new PageTransitionEvent("pagehide", { persisted: kept }));
}

/** Open the page, or reload it: the page before is let go, then main.ts runs again. */
async function openPage(): Promise<void> {
  leave(false);
  document.body.replaceChildren();
  const app = document.createElement("div");
  app.id = "app";
  document.body.append(app);
  vi.resetModules();
  await import("./main");
  await until("the screen", () => modelSelect() !== null && firstLevel() !== null);
}

async function chooseModel(id: string): Promise<void> {
  const select = modelSelect()!;
  select.value = id;
  select.dispatchEvent(new Event("change"));
  await until(`the ${id} screen`, () => lcdModel() === `${id} LCD` && firstLevel() !== null);
}

const shownLevel = (): string | null => firstLevel()?.getAttribute("aria-valuenow") ?? null;

/** Turn CH 1's level up one step from the keyboard; the level it shows after. */
async function nudge(): Promise<string | null> {
  const before = shownLevel();
  const level = firstLevel()!;
  level.focus();
  level.dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowUp", bubbles: true }));
  await until("the level to move", () => shownLevel() !== before);
  return shownLevel();
}

/** Turn CH 1's level up one step, and wait for the browser to hold it. */
async function nudgeLevel(model: string): Promise<string | null> {
  const now = await nudge();
  await until("the unit to be stored", async () => (await readSaved(model))?.["ch.ch1.level"] === Number(now));
  return now;
}

afterEach(() => {
  vi.useRealTimers();
  leave(false);
  document.body.replaceChildren();
  window.localStorage.clear();
});

describe("the model the page opens on", () => {
  it("opens on the model it was last used as, with what that model kept", async () => {
    await openPage();
    expect(modelSelect()?.value, "a first visit opens on a URX44V").toBe("URX44V");
    await chooseModel("URX22");
    const factory = firstLevel()?.getAttribute("aria-valuenow");
    const edited = await nudgeLevel("URX22");
    expect(edited).not.toBe(factory);

    await openPage();
    expect([modelSelect()?.value, lcdModel()]).toEqual(["URX22", "URX22 LCD"]);
    expect(firstLevel()?.getAttribute("aria-valuenow"), "the URX22's level comes back").toBe(edited);
  });

  it("opens on a model picked and left untouched", async () => {
    await openPage();
    await chooseModel("URX44");
    await openPage();
    expect(modelSelect()?.value).toBe("URX44");
  });

  it("opens a unit stored before the model was kept apart on that unit's model", async () => {
    window.localStorage.setItem(STATE_KEY, JSON.stringify({ version: 1, model: "URX22", values: { "ch.ch1.level": -9 } }));
    await openPage();
    expect(modelSelect()?.value).toBe("URX22");
    expect(firstLevel()?.getAttribute("aria-valuenow")).toBe("-9");
  });

  it("keeps on storing after another tab picks another model, and opens next on the model of the unit stored last", async () => {
    await openPage();
    await chooseModel("URX22");
    // Another tab picks a URX44V: a write of the record under a token of its own, which it tells the others.
    const now = (await keeper.read()) as Kept;
    expect(await keeper.write(now.token, { ...now, token: "theirs", model: "URX44V" })).toBe("written");
    const channel = new BroadcastChannel("urx-lcd-sim.state");
    channel.postMessage("theirs");
    channel.close();
    const edited = await nudgeLevel("URX22");
    expect(notice()?.textContent ?? "", "nothing says this tab stopped").not.toMatch(/Another tab has stored the unit/);

    await openPage();
    expect([modelSelect()?.value, lcdModel()]).toEqual(["URX22", "URX22 LCD"]);
    expect(firstLevel()?.getAttribute("aria-valuenow"), "the URX22's level comes back").toBe(edited);
  });

  it("opens on a URX44V where the kept model is none the simulator has", async () => {
    window.localStorage.setItem(MODEL_KEY, "URX99");
    await openPage();
    expect(modelSelect()?.value).toBe("URX44V");
  });
});

describe("[Initialize All Memories]", () => {
  const resetBox = (): HTMLElement => document.querySelector<HTMLElement>(".chrome-reset")!;
  const button = (text: string): HTMLElement => {
    return [...resetBox().querySelectorAll<HTMLElement>("button")].find((b) => b.textContent === text)!;
  };
  const click = (node: HTMLElement, detail: number): void => {
    node.dispatchEvent(new MouseEvent("click", { bubbles: true, detail }));
  };

  /** A URX44V with CH 1's level stored at -9 beside `values`, and [Initialize All Memories] asking. */
  async function asking(values: Record<string, string | number> = {}): Promise<void> {
    window.localStorage.setItem(STATE_KEY, JSON.stringify({ version: 1, model: "URX44V", values: { "ch.ch1.level": -9, ...values } }));
    await openPage();
    chooseDevice("reset");
    expect(button("Initialize"), "the question is up").toBeDefined();
  }

  it.each(["URX22", "URX44", "URX44V"])("warns what %s's all-memory initialization changes and keeps", async (model) => {
    await openPage();
    if (model !== "URX44V") await chooseModel(model);
    chooseDevice("reset");
    expect(resetBox().querySelector(".chrome-reset-ask")?.textContent).toBe(model === "URX22"
      ? "Initialize all memories? Current values, settings and saved scene memories will return to factory defaults. This cannot be undone."
      : "Initialize all memories? Current values, settings and saved scene memories will return to factory defaults. The microSD card will stay. This cannot be undone.");
  });

  it("leaves the unit alone when the second click of a double click lands on [Initialize]", async () => {
    await asking();
    click(button("Initialize"), 2);
    expect(window.localStorage.getItem(STATE_KEY), "what the unit holds is still stored").not.toBeNull();
    expect(firstLevel()?.getAttribute("aria-valuenow")).toBe("-9");
  });

  it("leaves the unit alone for the second click of a double click slower than the question's hold", async () => {
    await asking();
    await pause(600);
    click(button("Initialize"), 2);
    await pause(100);
    expect((await readSaved("URX44V"))?.["ch.ch1.level"]).toBe(-9);
    expect(firstLevel()?.getAttribute("aria-valuenow")).toBe("-9");
  });

  it("leaves the unit alone when [Initialize] is pressed the moment the question appears", async () => {
    await asking();
    click(button("Initialize"), 1);
    await pause(100);
    expect((await readSaved("URX44V"))?.["ch.ch1.level"]).toBe(-9);
    expect(firstLevel()?.getAttribute("aria-valuenow")).toBe("-9");
  });

  it("starts again from the unit as it ships when [Initialize] is pressed once the question is up", async () => {
    await asking();
    await pause(600);
    click(button("Initialize"), 1);
    await until("the unit as it ships", () => firstLevel()?.getAttribute("aria-valuenow") !== "-9");
    await until("the unit as it ships to be stored", async () => (await readSaved("URX44V"))?.["ch.ch1.level"] === Number(shownLevel()));
  });

  it("leaves the card in the slot as it is", async () => {
    const stamp = "01/01/2026\n12:00:00";
    const card = JSON.stringify([
      { name: "Live.urxf", kind: "data", seconds: 0, tracks: 0, stamp, dir: "/" },
      { name: "20260101_120000.wav", kind: "take", seconds: 3, tracks: 2, stamp, dir: "/" },
    ]);
    const file = JSON.stringify({ "ch.ch1.level": -3 });
    await asking({ "sd.card": card, "sd.cardName": "MYCARD", "sd.file./Live.urxf": file, "sd.trackCount": 8 });
    await pause(600);
    click(button("Initialize"), 1);
    await until("the unit as it ships", () => shownLevel() === "0");
    await until("the card to be stored", async () => (await readSaved("URX44V"))?.["sd.cardName"] === "MYCARD");
    const kept = (await readSaved("URX44V"))!;
    expect([kept["sd.card"], kept["sd.file./Live.urxf"]], "the card").toEqual([card, file]);
    expect([kept["ch.ch1.level"], kept["sd.trackCount"]], "the unit as it ships").toEqual([0, 16]);
  });

  it("keeps one confirmation when the command is selected again", async () => {
    await asking();
    chooseDevice("reset");
    expect(document.querySelectorAll(".chrome-reset-ask")).toHaveLength(1);
    expect(button("Initialize"), "the question is still up").toBeDefined();
  });
});

describe("a change still waiting to be stored", () => {
  /** Hold the page's timers still, so a change stays waiting until something stores it. */
  const holdTimers = (): void => {
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
  };

  it("is stored when the page is left", async () => {
    await openPage();
    holdTimers();
    const shown = await nudge();
    expect(await readSaved("URX44V"), "the change is still waiting").toBeNull();
    await openPage();
    expect(shownLevel()).toBe(shown);
    expect((await readSaved("URX44V"))?.["ch.ch1.level"], "and the start took it in").toBe(Number(shown));
  });

  it("is stored when another model is picked", async () => {
    await openPage();
    holdTimers();
    const shown = await nudge();
    await chooseModel("URX22");
    await chooseModel("URX44V");
    expect(shownLevel()).toBe(shown);
  });

  it("is dropped with the rest when the unit is reset", async () => {
    window.localStorage.setItem(STATE_KEY, JSON.stringify({ version: 1, model: "URX44V", values: { "ch.ch1.level": -9 } }));
    await openPage();
    holdTimers();
    await nudge();
    chooseDevice("reset");
    await pause(600);
    const reset = [...document.querySelectorAll<HTMLElement>(".chrome-reset button")].find((b) => b.textContent === "Initialize")!;
    reset.dispatchEvent(new MouseEvent("click", { bubbles: true, detail: 1 }));
    await until("the unit as it ships", () => shownLevel() === "0");
    await until("the unit as it ships to be stored", async () => (await readSaved("URX44V"))?.["ch.ch1.level"] === 0);
    expect((await readSaved("URX44V"))?.["ch.ch1.level"], "the change is not written back, and the unit as it ships is").toBe(0);
  });
});

describe("a page the browser brings back", () => {
  const screenId = (): string | undefined => document.querySelector<HTMLElement>(".toolbar")?.dataset["screen"];

  it("changes and stores its values, and steps back on Escape, after another page and [Back]", async () => {
    await openPage();
    leave(true);
    window.dispatchEvent(new PageTransitionEvent("pageshow", { persisted: true }));
    expect(await nudgeLevel("URX44V")).not.toBe("0");
    document.querySelector<HTMLElement>('.toolbar [aria-label="SETUP"]')!.click();
    await until("SETUP", () => screenId() === "setup");
    window.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape" }));
    await until("HOME again", () => screenId() === "home");
  });
});

/** The banner over the top of the page that says the unit is not being kept. */
const notice = (): HTMLElement | null => document.querySelector<HTMLElement>("header.chrome > .chrome-notice");
const noticeClose = (): HTMLElement => notice()!.querySelector<HTMLElement>('button[aria-label="Close"]')!;

/** Make the browser refuse every write of the unit until the returned step is run. */
function refuseWrites(): () => void {
  idb.refuse = true;
  return () => {
    idb.refuse = false;
  };
}

/** Another tab storing a unit with CH 1 at -20, and saying so where `heard`: the record it leaves. */
async function storedElsewhere(heard = true): Promise<Kept> {
  const theirs: Kept = { token: "theirs", model: "URX44V", unit: JSON.stringify({ version: 1, model: "URX44V", values: { "ch.ch1.level": -20 } }) };
  expect(await keeper.write(undefined, theirs)).toBe("written");
  if (heard) {
    const channel = new BroadcastChannel("urx-lcd-sim.state");
    channel.postMessage(theirs.token);
    channel.close();
  }
  return theirs;
}

describe("a browser that does not take the unit", () => {
  it("is told so on a banner over the page until a write is taken again", async () => {
    await openPage();
    expect(notice()?.hidden, "there is nothing to tell").toBe(true);
    expect(notice()?.closest(".chrome-controls"), "the banner is not among the header's controls").toBeNull();
    const allow = refuseWrites();
    try {
      await nudge();
      await until("the notice", () => notice()?.hidden === false);
      expect(notice()?.querySelector("p")?.getAttribute("role")).toBe("status");
      expect(notice()?.textContent).toMatch(/not keeping the unit/);
    } finally {
      allow();
    }
    await nudge();
    await until("the notice to go", () => notice()?.hidden === true);
  });

  it("closes on [Close], stays closed while the browser refuses the same unit again, and comes back at a refused write of a later change", async () => {
    await openPage();
    const allow = refuseWrites();
    try {
      await nudge();
      await until("the notice", () => notice()?.hidden === false);
      noticeClose().click();
      expect(notice()?.hidden, "closed").toBe(true);
      const before = idb.refusals;
      // The page writes the refused unit again every 400 ms.
      await until("the unit written again and refused", () => idb.refusals >= before + 2);
      expect(notice()?.hidden, "the writes made again leave it closed").toBe(true);
      await nudge();
      await until("the notice again", () => notice()?.hidden === false);
    } finally {
      allow();
    }
  });

  it("closes on Escape without stepping the screen back, and hands the focus to the model selector", async () => {
    await openPage();
    const screenId = (): string | undefined => document.querySelector<HTMLElement>(".toolbar")?.dataset["screen"];
    const allow = refuseWrites();
    try {
      await nudge();
      await until("the notice", () => notice()?.hidden === false);
      document.querySelector<HTMLElement>('.toolbar [aria-label="SETUP"]')!.click();
      await until("SETUP", () => screenId() === "setup");
      noticeClose().focus();
      noticeClose().dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowDown", bubbles: true }));
      expect(notice()?.hidden, "another key leaves it up").toBe(false);
      noticeClose().dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
      expect(notice()?.hidden, "closed").toBe(true);
      await pause(200);
      expect(screenId(), "the screen stays where it was").toBe("setup");
      expect(document.activeElement, "the focus goes to the model selector").toBe(modelSelect());
    } finally {
      allow();
    }
  });
});

describe("a database the browser lets go of while the page is open", () => {
  it.each(["deleted", "closed"] as const)("keeps the model selector working, and stores the unit, after the database is %s", async (how) => {
    await openPage();
    await chooseModel("URX44");
    idb.lose("urx-lcd-sim", how);
    await chooseModel("URX22");
    await chooseModel("URX44V");
    expect([modelSelect()?.disabled, deviceControl().getAttribute("aria-disabled")], "the selector and [Device] are back").toEqual([false, null]);
    await nudgeLevel("URX44V");
  });

  it.each(["deleted", "closed"] as const)("stores a change made after the database is %s on the same page, and says no other tab stored the unit", async (how) => {
    await openPage();
    await nudgeLevel("URX44V");
    idb.lose("urx-lcd-sim", how);
    await nudgeLevel("URX44V");
    expect(notice()?.hidden, "nothing to tell").toBe(true);
  });

  it.each(["deleted", "closed"] as const)("brings back a change made after the database is %s that the page left before writing it", async (how) => {
    await openPage();
    await nudgeLevel("URX44V");
    idb.lose("urx-lcd-sim", how);
    const level = await nudge();
    await openPage();
    expect(shownLevel()).toBe(level);
    expect(notice()?.textContent ?? "", "nothing was dropped").not.toMatch(/Another tab|not kept/);
  });

  it.each(["deleted", "closed"] as const)("keeps a change made after the database is %s through a model picked before it was written", async (how) => {
    await openPage();
    await nudgeLevel("URX44V");
    idb.lose("urx-lcd-sim", how);
    const level = await nudge();
    await chooseModel("URX22");
    await chooseModel("URX44V");
    expect(shownLevel()).toBe(level);
  });
});

describe("a browser with nowhere to keep the unit", () => {
  it("is told so from the start, and nothing is stored or left behind", async () => {
    Object.defineProperty(window, "indexedDB", { value: undefined, configurable: true, writable: true });
    await openPage();
    expect(notice()?.hidden, "told at once").toBe(false);
    expect(notice()?.textContent).toMatch(/does not let the simulator keep the unit/);
    await nudge();
    await pause(600);
    leave(false);
    expect([await keeper.read(), window.localStorage.length]).toEqual([null, 0]);
  });
});

describe("a browser that blocks storage", () => {
  it("is told so from the start", async () => {
    idb.blocked = true;
    await openPage();
    expect(notice()?.hidden, "told at once").toBe(false);
    expect(notice()?.textContent).toMatch(/does not let the simulator keep the unit/);
  });
});

describe("an initialization after a start the browser refused to read the record for", () => {
  const RECORD = { "scene.Standard.1.title": "Live", "scene.Standard.1.state": JSON.stringify({ "ch.ch1.level": -9 }), "sd.cardName": "MYCARD", "ch.ch1.level": -5 };
  const SHIPPED_LEVEL = factoryState(unitById("URX44V")).get("ch.ch1.level");

  /**
   * The page opened over RECORD (or over nothing stored) with every open of the
   * database refused, `refusal` as given, until `lift` is called or, where
   * `refusedOpens` is given, after that many opens.
   */
  async function refusedStart(
    refusal: "throws at once" | "reports an error",
    record = true,
    refusedOpens = Infinity,
  ): Promise<{ lift: () => void }> {
    if (record) await keeper.write(undefined, { token: "theirs", model: "URX44V", unit: JSON.stringify({ version: 1, model: "URX44V", values: RECORD }) });
    let refusing = true;
    let opens = 0;
    const factory = {
      open: (name: string, version?: number): IDBOpenDBRequest => {
        opens++;
        const refused = refusing && opens <= refusedOpens;
        if (refused && refusal === "throws at once") throw new DOMException("The browser blocks storage", "SecurityError");
        idb.blocked = refused;
        return idb.factory.open(name, version);
      },
    };
    Object.defineProperty(window, "indexedDB", { value: factory, configurable: true, writable: true });
    await openPage();
    return { lift: () => (refusing = false) };
  }

  /** Confirm `operation` once its question has been up long enough to take a click (`justBefore` running first), and wait for the unit to start again. */
  async function initialize(operation: "current" | "reset", justBefore = (): void => {}): Promise<void> {
    const lcd = document.querySelector(".lcd");
    chooseDevice(operation);
    await pause(600);
    justBefore();
    [...document.querySelectorAll<HTMLElement>(`.chrome-${operation} button`)].find((b) => b.textContent === "Initialize")!.click();
    await until("the unit to start again", () => document.querySelector(".lcd") !== lcd && firstLevel() !== null);
  }

  const stored = async (): Promise<unknown[]> => {
    const kept = await keeper.read();
    const unit = readUnit(kept, "URX44V");
    return [kept?.token === "theirs", unit?.["scene.Standard.1.title"], unit?.["sd.cardName"], unit?.["ch.ch1.level"]];
  };

  const REFUSALS = ["throws at once", "reports an error"] as const;
  const CASES = (["current", "reset"] as const).flatMap((operation) => REFUSALS.map((refusal) => [operation, refusal] as const));

  it.each(CASES)("%s, the open %s, the browser letting it before the initialization reads: leaves in place what the record holds", async (operation, refusal) => {
    const { lift } = await refusedStart(refusal);
    lift();
    await initialize(operation);
    await until("the initialized unit to be stored", async () => (await keeper.read())?.token !== "theirs");
    expect(await stored()).toEqual([false, operation === "current" ? "Live" : undefined, "MYCARD", SHIPPED_LEVEL]);
  });

  it.each(CASES)("%s, the open %s, the browser letting it only after the initialization read: writes nothing over the record", async (operation, refusal) => {
    const { lift } = await refusedStart(refusal);
    await initialize(operation);
    lift();
    await nudge();
    await until("the write to find the record", () => /Another tab has stored the unit/.test(notice()?.textContent ?? ""));
    expect(await stored()).toEqual([true, "Live", "MYCARD", -5]);
  });

  // The page's read and the initialization's read are refused; the browser lets the open the initialization writes with.
  it.each(REFUSALS)("stores the initialized unit at once, nothing changed after it, where no record is kept and the open %s for its read", async (refusal) => {
    await refusedStart(refusal, false, 2);
    await initialize("current");
    await until("the initialized unit to be stored", async () => (await keeper.read()) !== null);
    expect(readUnit(await keeper.read(), "URX44V")?.["ch.ch1.level"]).toBe(SHIPPED_LEVEL);
  });

  it.each(REFUSALS)("writes the initialized unit at once over no record it could not read, the open %s for its read", async (refusal) => {
    await refusedStart(refusal, true, 2);
    await initialize("current");
    await until("the write to find the record", () => /Another tab has stored the unit/.test(notice()?.textContent ?? ""));
    expect(await stored()).toEqual([true, "Live", "MYCARD", -5]);
  });

  /** Store scene 01 from SCENE LIST, as the glass does: [Store] on the row, then [OK] on its title. */
  async function storeSceneOnGlass(): Promise<void> {
    const glassButton = (text: string): HTMLElement | undefined =>
      [...document.querySelectorAll<HTMLElement>(".lcd button, .lcd [role=button], .lcd .btn")].find((b) => (b.textContent ?? "").replace(/\s+/g, " ").includes(text));
    glassButton("Initial Data")?.click();
    await until("SCENE", () => glassButton("Scene List") !== undefined);
    glassButton("Scene List")?.click();
    await until("SCENE LIST", () => document.querySelector(".lcd .list-row") !== null);
    [...document.querySelectorAll<HTMLElement>(".lcd .list-row")].find((r) => /^\s*01/.test(r.textContent ?? ""))?.click();
    await flush();
    [...document.querySelectorAll<HTMLElement>(".lcd .btn")].find((b) => b.textContent === "Store")?.click();
    await until("the title sheet", () => document.querySelector(".pick-dialog-ok") !== null);
    document.querySelector<HTMLElement>(".pick-dialog-ok")?.click();
    await flush();
    // The store stands `Scene store is in progress...` over the list for a while:
    // run it to its end here, rather than leave it to go off after the test is done.
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
    try {
      [...document.querySelectorAll<HTMLElement>(".dialog-actions .btn")].find((b) => b.textContent === "OK")?.click();
      for (let i = 0; i < 5; i++) await Promise.resolve();
      vi.advanceTimersByTime(SHORT_PROGRESS_MS);
      expect(vi.getTimerCount(), "no timer left for the real clock to drop, such as the save's").toBe(0);
    } finally {
      vi.useRealTimers();
    }
    await until("scene 01 stored", () => [...document.querySelectorAll(".lcd .list-row")].some((r) => /^\s*01\S/.test((r.textContent ?? "").trim())));
    expect(document.querySelector('.dialog-overlay[role="status"]'), "the store in progress is over").toBeNull();
  }

  it.each(["no record", "the record this page wrote"] as const)(
    "keeps a scene stored on the page while its writes were refused, the refusal lifted just before [Initialize], over %s",
    async (record) => {
      const { lift } = await refusedStart("reports an error", false);
      if (record === "the record this page wrote") {
        // The page opens the database and writes; then the browser refuses its writes, the database still open.
        lift();
        await nudge();
        await until("the page's write", async () => (await keeper.read().catch(() => null)) !== null);
        idb.refuse = true;
      }
      await storeSceneOnGlass();
      await initialize("current", () => {
        lift();
        idb.refuse = false;
      });
      await until("the initialized unit to be stored", async () => readUnit(await keeper.read(), "URX44V")?.["ch.ch1.level"] === SHIPPED_LEVEL);
      expect(readUnit(await keeper.read(), "URX44V")?.["scene.Standard.1.title"], "scene 01 as the page stored it").toBeTruthy();
    },
  );

  /** A record a version before IndexedDB left as the model was picked: its unit kept, its token null. */
  const UNTOKENED: Kept = { token: null, model: "URX44V", unit: JSON.stringify({ version: 1, model: "URX44V", values: RECORD }) };
  const untokened = async (): Promise<unknown[]> => {
    const kept = await keeper.read();
    const unit = readUnit(kept, "URX44V");
    return [kept?.token ?? null, unit?.["scene.Standard.1.title"], unit?.["sd.cardName"], unit?.["ch.ch1.level"]];
  };

  it.each(["current", "reset"] as const)("%s writes over no record whose token is null, the record it could not read", async (operation) => {
    await keeper.write(undefined, UNTOKENED);
    await refusedStart("reports an error", false, 2);
    await initialize(operation);
    await until("the write to find the record", () => /Another tab has stored the unit/.test(notice()?.textContent ?? ""));
    expect(await untokened()).toEqual([null, "Live", "MYCARD", -5]);
  });

  it("writes what a page left of such an initialization over no record whose token is null at the next start", async () => {
    await keeper.write(undefined, UNTOKENED);
    await refusedStart("reports an error", false);
    await initialize("current");
    leave(false);
    Object.defineProperty(window, "indexedDB", { value: idb.factory, configurable: true, writable: true });
    idb.blocked = false;
    await openPage();
    expect(await untokened()).toEqual([null, "Live", "MYCARD", -5]);
  });

  it.each(REFUSALS)("writes a change on a page started with the read refused (%s) over no record whose token is null", async (refusal) => {
    await keeper.write(undefined, UNTOKENED);
    const { lift } = await refusedStart(refusal, false);
    lift();
    await nudge();
    await until("the write to find the record", () => /Another tab has stored the unit/.test(notice()?.textContent ?? ""));
    expect(await untokened(), "the record it could not read").toEqual([null, "Live", "MYCARD", -5]);
  });

  it("writes a change on a page started with the read refused into an empty store", async () => {
    const { lift } = await refusedStart("reports an error", false);
    lift();
    const shown = await nudge();
    await until("the change to be stored", async () => readUnit(await keeper.read().catch(() => null), "URX44V")?.["ch.ch1.level"] === Number(shown));
  });

  const URX44_RECORD: Kept = { token: null, model: "URX44", unit: JSON.stringify({ version: 1, model: "URX44", values: RECORD }) };
  const urx44 = async (): Promise<unknown[]> => {
    const kept = await keeper.read();
    const unit = readUnit(kept, "URX44");
    return [kept?.token ?? null, unit?.["scene.Standard.1.title"], unit?.["sd.cardName"], unit?.["ch.ch1.level"]];
  };

  it("writes a change after a model picked with the read refused, carried by a start that could not store it, over no record whose token is null", async () => {
    await refusedStart("throws at once", false);
    await chooseModel("URX44");
    leave(false);
    Object.defineProperty(window, "indexedDB", { value: idb.factory, configurable: true, writable: true });
    idb.refuse = true;
    await openPage();
    await until("the start's write of it to be refused", () => /not keeping the unit/.test(notice()?.textContent ?? ""));
    idb.refuse = false;
    await keeper.write(undefined, URX44_RECORD);
    await nudge();
    await until("the write to find the record", () => /Another tab has stored the unit/.test(notice()?.textContent ?? ""));
    expect(await urx44()).toEqual([null, "Live", "MYCARD", -5]);
  });

  it.each(["nothing", "a unit a version before IndexedDB kept"] as const)("keeps a change made after a model picked with the read refused over %s, the page left before the pick's own write landed", async (before) => {
    if (before !== "nothing") window.localStorage.setItem(KEY, SAVED);
    await refusedStart("throws at once", false, 2);
    idb.hold();
    await chooseModel("URX44");
    const shown = await nudge();
    leave(false);
    idb.release();
    await until("the pick to be stored", async () => (await keeper.read()) !== null);
    Object.defineProperty(window, "indexedDB", { value: idb.factory, configurable: true, writable: true });
    await openPage();
    expect(readUnit(await keeper.read(), "URX44")?.["ch.ch1.level"], "CH 1 as the page left it").toBe(Number(shown));
  });

  it("leaves a model another tab picked after a page left its own pick, made with the read refused, still to be stored", async () => {
    await refusedStart("throws at once", false);
    await chooseModel("URX44");
    // Another tab, open already and reading the record empty, picks a URX22 alone once this page has left.
    const other = new DeviceStore();
    await other.attach(new SimTransport(factoryState(unitById("URX22"))));
    const otherKeeper = openKeeper(idb.factory) as Keeper;
    const { kept: otherRead } = await openKept(otherKeeper);
    leave(false);
    const picking = startSaving(other, "URX22", 10, undefined, undefined, { keeper: otherKeeper, kept: otherRead, first: "model", tab: "other" });
    await until("the other tab's pick", async () => (await keeper.read())?.model === "URX22");
    picking.stop();
    const theirs = (await keeper.read())?.token;
    Object.defineProperty(window, "indexedDB", { value: idb.factory, configurable: true, writable: true });
    await openPage();
    expect([(await keeper.read())?.token, modelSelect()?.value]).toEqual([theirs, "URX22"]);
  });

  it("leaves a model an earlier version kept alone, put in after a page left its own pick made with the read refused", async () => {
    await refusedStart("throws at once", false);
    await chooseModel("URX44");
    leave(false);
    // An earlier version kept a model picked alone under the record's token, here none.
    await keeper.write(undefined, { token: null, model: "URX22", unit: null });
    Object.defineProperty(window, "indexedDB", { value: idb.factory, configurable: true, writable: true });
    await openPage();
    expect([(await keeper.read())?.model, modelSelect()?.value]).toEqual(["URX22", "URX22"]);
  });

  it("stops a page started with the read refused at a model an earlier version kept alone, rather than following it", async () => {
    await keeper.write(undefined, { token: null, model: "URX22", unit: null });
    const { lift } = await refusedStart("reports an error", false);
    lift();
    await nudge();
    await until("the write to find the record", () => /Another tab has stored the unit/.test(notice()?.textContent ?? ""));
    expect(await keeper.read(), "the record it could not read").toEqual({ token: null, model: "URX22", unit: null });
  });

  const scene01 = async (): Promise<unknown> => readUnit(await keeper.read(), "URX44V")?.["scene.Standard.1.title"];

  it("keeps a scene stored on the page over a unit only a version before IndexedDB kept, the refusal lifted just before [Initialize]", async () => {
    window.localStorage.setItem(KEY, SAVED);
    const { lift } = await refusedStart("reports an error", false);
    await storeSceneOnGlass();
    await initialize("current", lift);
    await until("the initialized unit to be stored", async () => readUnit(await keeper.read(), "URX44V")?.["ch.ch1.level"] === SHIPPED_LEVEL);
    expect(await scene01(), "scene 01 as the page stored it").toBeTruthy();
  });

  it("keeps a scene stored on the page while the page's own write was still under way at [Initialize]", async () => {
    const { lift } = await refusedStart("reports an error", false);
    lift();
    // The page's write of CH 1 is under way, held, as scene 01 is stored after it.
    idb.hold();
    await nudge();
    await pause(500);
    await storeSceneOnGlass();
    await initialize("current", () => void pause(40).then(() => idb.release()));
    await until("the initialized unit to be stored", async () => readUnit(await keeper.read(), "URX44V")?.["ch.ch1.level"] === SHIPPED_LEVEL);
    expect(await scene01(), "scene 01 as the page stored it").toBeTruthy();
  });

  it("writes what a page left of such an initialization, carried by a start that could not store it, over no record whose token is null", async () => {
    await refusedStart("throws at once", false);
    await initialize("current");
    leave(false);
    // The next start reads nothing stored and is refused the write that would take the page's initialization in.
    Object.defineProperty(window, "indexedDB", { value: idb.factory, configurable: true, writable: true });
    idb.refuse = true;
    await openPage();
    await until("the start's write of it to be refused", () => /not keeping the unit/.test(notice()?.textContent ?? ""));
    idb.refuse = false;
    await keeper.write(undefined, UNTOKENED);
    await nudge();
    await until("the write to find the record", () => /Another tab has stored the unit/.test(notice()?.textContent ?? ""));
    expect(await untokened()).toEqual([null, "Live", "MYCARD", -5]);
  });

  it("keeps a change made while the initialization's own write was under way, the page left before that write landed", async () => {
    await refusedStart("throws at once", false, 2);
    await initialize("current", () => idb.hold());
    const shown = await nudge();
    leave(false);
    idb.release();
    await until("the initialized unit to be stored", async () => (await keeper.read()) !== null);
    Object.defineProperty(window, "indexedDB", { value: idb.factory, configurable: true, writable: true });
    await openPage();
    expect(readUnit(await keeper.read(), "URX44V")?.["ch.ch1.level"], "CH 1 as the page left it").toBe(Number(shown));
  });
});

describe("a change made just before another model is picked", () => {
  it("is dropped where another tab stored the unit first, unheard, and the next start says so", async () => {
    await openPage();
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
    await storedElsewhere(false);
    await nudge();
    expect(notice()?.hidden, "nothing told yet").toBe(true);
    await chooseModel("URX22");
    await until("the notice", () => notice()?.hidden === false);
    expect(notice()?.textContent).toMatch(/were not kept/);
    expect(readUnit(await keeper.read(), "URX44V")?.["ch.ch1.level"], "what the other tab stored stays").toBe(-20);
  });

  it("says nothing where it was stored", async () => {
    await openPage();
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
    const shown = await nudge();
    await chooseModel("URX22");
    expect(notice()?.hidden).toBe(true);
    expect((await readSaved("URX44V"))?.["ch.ch1.level"]).toBe(Number(shown));
  });
});

describe("a change made while a write is under way, then another model picked", () => {
  it("is stored before the picked model starts, and nothing is told", async () => {
    await openPage();
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
    idb.hold();
    await nudge();
    vi.advanceTimersByTime(500);
    const shown = await nudge();
    const switching = chooseModel("URX22");
    await pause(50);
    idb.release();
    await switching;
    expect((await readSaved("URX44V"))?.["ch.ch1.level"], "the later change stored").toBe(Number(shown));
    expect(notice()?.hidden).toBe(true);
  });

  it("is told on the picked model's start where the browser refused to store it", async () => {
    await openPage();
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
    idb.refuse = true;
    await nudge();
    await chooseModel("URX22");
    await until("the notice", () => notice()?.hidden === false);
    expect(notice()?.textContent).toMatch(/refused to store the last changes made before this start/);
    expect(await keeper.read(), "nothing stored").toBeNull();
  });
});

describe("a change left on leaving the page that the browser refuses to take in", () => {
  it("is shown on the next start and told, kept for later, and stored once the browser takes a write", async () => {
    await openPage();
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
    const shown = await nudge();
    leave(false);
    idb.refuse = true;
    await openPage();
    expect(shownLevel(), "the start shows what was left").toBe(shown);
    await until("the notice", () => notice()?.hidden === false);
    expect(notice()?.textContent).toMatch(/shown here/);
    expect([await keeper.read(), window.localStorage.length], "nothing stored, and what was left kept").toEqual([null, 1]);
    idb.refuse = false;
    const now = await nudge();
    vi.advanceTimersByTime(500);
    await until("the unit to be stored", async () => (await readSaved("URX44V"))?.["ch.ch1.level"] === Number(now));
    expect([notice()?.hidden, window.localStorage.length], "the notice goes, and what was left with it").toEqual([true, 0]);
  });
});

describe("what another tab left on another model, which the browser refuses to take in", () => {
  it("opens the page on that model, with what was left", async () => {
    await openPage();
    await nudgeLevel("URX44V");
    const record = (await keeper.read()) as Kept;
    window.localStorage.setItem(
      "urx-lcd-sim.left.y",
      JSON.stringify({ basis: record.token, inFlight: null, model: "URX22", unit: JSON.stringify({ version: 1, model: "URX22", values: { "ch.ch1.level": -9 } }), at: Date.now() }),
    );
    idb.refuse = true;
    await openPage();
    expect([modelSelect()?.value, shownLevel()]).toEqual(["URX22", "-9"]);
  });
});

describe("what another tab left, which the browser refuses to take in when a model is picked", () => {
  it("stays where it was left, and the picked model starts from what is stored", async () => {
    await openPage();
    window.localStorage.setItem(
      "urx-lcd-sim.left.x",
      JSON.stringify({ basis: null, inFlight: null, model: "URX22", unit: JSON.stringify({ version: 1, model: "URX22", values: { "ch.ch1.level": -9 } }), at: Date.now() }),
    );
    idb.refuse = true;
    await chooseModel("URX22");
    expect(shownLevel(), "not the other tab's level").not.toBe("-9");
    expect(window.localStorage.getItem("urx-lcd-sim.left.x"), "kept for a later start").not.toBeNull();
  });
});

describe("the banner closed over changes lost before the start", () => {
  it("does not bring them back with what it says next", async () => {
    await openPage();
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
    await nudge();
    leave(false);
    await storedElsewhere(false);
    await openPage();
    await until("the notice", () => notice()?.hidden === false);
    noticeClose().click();
    idb.refuse = true;
    await nudge();
    vi.advanceTimersByTime(500);
    await until("the notice again", () => notice()?.hidden === false);
    expect(notice()?.querySelector("p")?.textContent, "only how storing stands now").toBe("The browser is not keeping the unit: changes made now will not come back after a reload.");
  });
});

describe("a change left on leaving the page", () => {
  it("is dropped where another tab stored the unit before the next start, and that start says so", async () => {
    await openPage();
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
    await nudge();
    leave(false);
    expect(window.localStorage.length, "what was waiting is left behind").toBe(1);
    await storedElsewhere();
    await openPage();
    expect(shownLevel(), "the start opens on what the other tab stored").toBe("-20");
    await until("the notice", () => notice()?.hidden === false);
    expect(notice()?.textContent).toMatch(/were not kept/);
    expect(window.localStorage.length, "and lets what was left go").toBe(0);
  });
});

describe("a unit another tab stores", () => {
  it("is left as that tab stored it, with the chrome saying so, until a reload", async () => {
    await openPage();
    const theirs = await storedElsewhere();
    await nudge();
    await pause(600);
    expect(await keeper.read(), "what the other tab stored stays").toEqual(theirs);
    expect(notice()?.hidden, "the chrome says this tab stores no more").toBe(false);
    expect(notice()?.textContent).toMatch(/another tab/i);

    await openPage();
    expect(shownLevel(), "a reload opens on what the other tab stored").toBe("-20");
    expect(notice()?.hidden).toBe(true);
    expect(await nudgeLevel("URX44V"), "and stores again").not.toBe("-20");
  });

  it("comes back on the banner at the next change once closed", async () => {
    await openPage();
    await storedElsewhere();
    await until("the notice", () => notice()?.hidden === false);
    expect(notice()?.textContent, "as soon as it hears").toMatch(/another tab/i);
    noticeClose().click();
    expect(notice()?.hidden, "closed").toBe(true);
    await nudge();
    await until("the notice again", () => notice()?.hidden === false);
    expect(notice()?.textContent).toMatch(/another tab/i);
  });

  it("is stored by this tab again once [Initialize All Memories] starts it again", async () => {
    await openPage();
    const theirs = await storedElsewhere();
    await nudge();
    await pause(600);
    expect(await keeper.read(), "this tab has stopped storing").toEqual(theirs);

    chooseDevice("reset");
    await pause(600);
    const reset = [...document.querySelectorAll<HTMLElement>(".chrome-reset button")].find((b) => b.textContent === "Initialize")!;
    reset.dispatchEvent(new MouseEvent("click", { bubbles: true, detail: 1 }));
    await until("the unit as it ships", () => shownLevel() === "0");
    expect(notice()?.hidden, "the chrome has nothing to tell").toBe(true);
    const now = await nudge();
    await until("this tab to store the unit", async () => (await readSaved("URX44V"))?.["ch.ch1.level"] === Number(now), 2000);
  });
});
