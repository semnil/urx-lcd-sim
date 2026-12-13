import { afterEach, describe, expect, it, vi } from "vitest";
import { Shell } from "../app/shell";
import { DeviceStore } from "../device/store";
import { SimTransport } from "../device/sim-transport";
import { factoryState } from "../model/defaults";
import { unitById } from "../model/units";
import { buildRegistry } from "./index";
import type { CardEntry } from "../model/card";
import { freeBytes, readCard, writeCard } from "../model/card";
import { recordTake, stopTake } from "./recording";
import { spoken } from "../ui/spoken";

// Track Count is a value with eight settings. It sits in the toolbar as a box
// that opens the list of them, rather than as eight buttons taking up the screen.

const flush = (): Promise<void> => new Promise((resolve) => setTimeout(resolve, 0));

async function mount(): Promise<Shell> {
  const model = unitById("URX44V");
  const store = new DeviceStore();
  await store.attach(new SimTransport(factoryState(model)));
  const shell = new Shell(buildRegistry(), store, model);
  shell.ctx.nav.push({ id: "microsd.recorder" });
  await flush();
  return shell;
}

const box = (shell: Shell): HTMLElement | null => shell.root.querySelector<HTMLElement>(".dropdown-box");
const options = (shell: Shell): HTMLElement[] => [...shell.root.querySelectorAll<HTMLElement>(".dropdown-option")];

async function openList(shell: Shell): Promise<HTMLElement[]> {
  box(shell)?.click();
  await flush();
  return options(shell);
}

describe("the RECORDER track count", () => {
  it("sits in the toolbar, not as a row of buttons on the screen", async () => {
    const shell = await mount();
    expect(box(shell)?.textContent).toBe("Track Count▼");
    expect(shell.root.querySelector(".toolbar-left .dropdown-box"), "it is a toolbar control").not.toBeNull();
    expect(options(shell).length, "the settings are out of sight until it is opened").toBe(0);
  });

  it("opens every setting, with the one in force lit", async () => {
    const shell = await mount();
    const listed = await openList(shell);
    expect(listed.map((o) => o.textContent)).toEqual([
      "2 Tracks",
      "4 Tracks",
      "6 Tracks",
      "8 Tracks",
      "10 Tracks",
      "12 Tracks",
      "14 Tracks",
      "16 Tracks",
    ]);
    expect(listed.filter((o) => o.classList.contains("is-on")).map((o) => o.textContent)).toEqual(["16 Tracks"]);
  });

  it("puts the counts a rising sampling frequency cannot carry out of reach while the list is up, and takes nothing from them", async () => {
    const shell = await mount();
    const outOfReach = (): string[] => options(shell).filter((o) => o.getAttribute("aria-disabled") === "true").map((o) => o.textContent ?? "");
    await shell.ctx.store.set("sd.trackCount", 4);
    await flush();
    await openList(shell);
    expect(outOfReach()).toEqual([]);
    await shell.ctx.store.set("setup.samplingFrequency", 96000);
    await flush();
    expect(outOfReach()).toEqual(["10 Tracks", "12 Tracks", "14 Tracks", "16 Tracks"]);
    options(shell).find((o) => o.textContent === "12 Tracks")?.click();
    await flush();
    expect(shell.ctx.store.num("sd.trackCount", 0), "the count is kept").toBe(4);
    expect(shell.root.querySelector(".dropdown-sheet"), "the list stays up").not.toBeNull();
    // And back within reach once it comes down again, keeping the focus on the count it stood on.
    document.body.append(shell.root);
    options(shell).find((o) => o.textContent === "4 Tracks")?.focus();
    await shell.ctx.store.set("setup.samplingFrequency", 48000);
    await flush();
    expect(outOfReach()).toEqual([]);
    expect(document.activeElement?.textContent).toBe("4 Tracks");
    options(shell).find((o) => o.textContent === "12 Tracks")?.click();
    await flush();
    expect(shell.ctx.store.num("sd.trackCount", 0)).toBe(12);
    shell.root.remove();
  });

  it("lights the count the recorder holds as it moves while the list is up", async () => {
    const shell = await mount();
    const lit = (): string[] => options(shell).filter((o) => o.classList.contains("is-on")).map((o) => o.textContent ?? "");
    const selected = (): string[] =>
      options(shell).filter((o) => o.getAttribute("aria-selected") === "true").map((o) => o.textContent ?? "");
    await openList(shell);
    expect(lit()).toEqual(["16 Tracks"]);
    await shell.ctx.store.set("sd.trackCount", 8);
    await flush();
    expect([lit(), selected()]).toEqual([["8 Tracks"], ["8 Tracks"]]);
    // And with the frequency's ceiling moving at once.
    await shell.ctx.store.set("setup.samplingFrequency", 192000);
    await shell.ctx.store.set("sd.trackCount", 2);
    await flush();
    expect([lit(), selected()]).toEqual([["2 Tracks"], ["2 Tracks"]]);
  });

  it("takes the setting picked and closes", async () => {
    const shell = await mount();
    const listed = await openList(shell);
    listed.find((o) => o.textContent === "8 Tracks")?.click();
    await flush();
    expect(shell.ctx.store.num("sd.trackCount", 0)).toBe(8);
    expect(shell.root.querySelector(".dropdown-sheet"), "picking closes the list").toBeNull();
    // Four stereo slots for eight tracks, which is what the count is for.
    expect(shell.root.querySelectorAll(".rec-slot").length).toBe(4);
    expect((await openList(shell)).filter((o) => o.classList.contains("is-on")).map((o) => o.textContent)).toEqual([
      "8 Tracks",
    ]);
  });

  it("closes on a tap beside the list, leaving the setting alone", async () => {
    const shell = await mount();
    await openList(shell);
    const before = shell.ctx.store.num("sd.trackCount", 0);
    shell.root.querySelector(".dropdown-sheet")?.dispatchEvent(new MouseEvent("click", { bubbles: true }));
    await flush();
    expect(shell.root.querySelector(".dropdown-sheet")).toBeNull();
    expect(shell.ctx.store.num("sd.trackCount", 0)).toBe(before);
  });

  it("keeps a tap on the list itself from closing it", async () => {
    const shell = await mount();
    await openList(shell);
    shell.root.querySelector(".dropdown-list")?.dispatchEvent(new MouseEvent("click", { bubbles: true }));
    await flush();
    expect(shell.root.querySelector(".dropdown-sheet"), "the tray is not a way out").not.toBeNull();
  });

  it("gives Escape to the list, not to the screen behind it", async () => {
    const shell = await mount();
    await openList(shell);
    window.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape" }));
    await flush();
    expect(shell.root.querySelector(".dropdown-sheet"), "the list closed").toBeNull();
    expect(shell.ctx.nav.current.id, "RECORDER stayed open").toBe("microsd.recorder");

    // With the list shut, the key goes back to leaving the screen.
    window.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape" }));
    await flush();
    expect(shell.ctx.nav.current.id).toBe("home");
  });
});

describe("the record-track source buttons", () => {
  it("name the tracks they record to, apart from one another where two record the same source", async () => {
    const shell = await mount();
    await shell.ctx.store.set("sd.track.1", shell.ctx.store.str("sd.track.0", ""));
    await shell.ctx.store.set("sd.track.2", "None");
    await shell.ctx.store.set("sd.track.3", "None");
    await flush();
    const names = [...shell.root.querySelectorAll(".rec-slot-src")].map((n) => n.getAttribute("aria-label"));
    expect(names.slice(0, 4)).toEqual([
      spoken(`1/2 Source: ${shell.ctx.store.str("sd.track.0", "")}`),
      spoken(`3/4 Source: ${shell.ctx.store.str("sd.track.0", "")}`),
      "5 slash 6 Source: None",
      "7 slash 8 Source: None",
    ]);
    expect(new Set(names).size, "no two alike").toBe(names.length);
  });
});

describe("the record-track source sheet", () => {
  it("covers the RECORDER rather than replacing it, and names the track", async () => {
    const shell = await mount();
    const depth = shell.ctx.nav.depth;
    shell.root.querySelector<HTMLElement>(".rec-slot-src")?.click();
    await flush();

    expect(shell.ctx.nav.depth, "a sheet is not a screen").toBe(depth);
    expect(shell.root.querySelector(".rec-slots"), "the recorder is still under it").not.toBeNull();
    expect(shell.root.querySelector(".source-title")?.textContent).toBe("REC Track 1/2");
  });

  it("marks each track's source button with the softened copy mark", async () => {
    const shell = await mount();
    const marks = [...shell.root.querySelectorAll(".rec-slot-copy svg")];
    expect(marks.length).toBeGreaterThan(0);
    for (const m of marks) expect(m.querySelectorAll("rect").length, "drawn a pixel at a time").toBeGreaterThan(0);
  });

  it("lists the stereo pairs three rows deep, with the two that stand apart on the first", async () => {
    const shell = await mount();
    shell.root.querySelector<HTMLElement>(".rec-slot-src")?.click();
    await flush();

    const rows = [...shell.root.querySelectorAll(".source-row")].map((row) =>
      [...row.children].map((cell) => (cell.classList.contains("source-spacer") ? null : cell.textContent)),
    );
    expect(rows).toEqual([
      ["None", null, null, "STEREO"],
      ["CH 1/2", "CH 3/4", "CH 5/6", "CH 7/8"],
      ["CH 9/10", "CH 11/12", "MIX 1", "MIX 2"],
    ]);
  });

  it("writes the pick the recorder card reads back", async () => {
    const shell = await mount();
    shell.root.querySelector<HTMLElement>(".rec-slot-src")?.click();
    await flush();
    [...shell.root.querySelectorAll<HTMLElement>(".source-btn")].find((b) => b.textContent === "MIX 2")?.click();
    await flush();

    expect(shell.root.querySelector(".source-popup"), "the sheet is gone").toBeNull();
    expect(shell.root.querySelector<HTMLElement>(".rec-slot-src")?.textContent).toBe("MIX 2");
  });
});

describe("moving between the RECORDER tabs", () => {
  const tab = (shell: Shell, name: string): HTMLElement | undefined =>
    [...shell.root.querySelectorAll<HTMLElement>(".side-tab")].find((t) => t.textContent === name);

  const dialogText = (shell: Shell): string | null => shell.root.querySelector(".dialog-text")?.textContent ?? null;
  const lit = (shell: Shell): string | null =>
    shell.root.querySelector('.side-tab[aria-pressed="true"] .side-tab-label')?.textContent ?? null;

  afterEach(() => {
    vi.useRealTimers();
  });

  it("holds a loading modal up before the tab that reads the card appears", async () => {
    const shell = await mount();
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
    tab(shell, "Play")?.click();
    await vi.advanceTimersByTimeAsync(0);

    expect(dialogText(shell)).toBe("Loading...");
    expect(shell.root.querySelector(".dialog-actions"), "there is nothing to answer").toBeNull();
    expect(shell.root.querySelector(".dialog-spinner"), "it waits on a ring").not.toBeNull();
    expect(shell.ctx.store.str("ui.sdTab", "Record"), "the tab has not moved yet").toBe("Record");

    await vi.advanceTimersByTimeAsync(1999);
    expect([shell.ctx.store.str("ui.sdTab", "Record"), dialogText(shell), lit(shell)], "at 1999 ms").toEqual(["Record", "Loading...", "Record"]);
    await vi.advanceTimersByTimeAsync(1);
    expect([shell.ctx.store.str("ui.sdTab", "Record"), dialogText(shell), lit(shell)], "at 2000 ms").toEqual(["Play", null, "Play"]);
  });

  it("loads nothing when the tab already open is tapped", async () => {
    const shell = await mount();
    await shell.ctx.store.set("ui.sdTab", "Play");
    await flush();
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });

    tab(shell, "Play")?.click();
    await vi.advanceTimersByTimeAsync(0);
    expect([shell.ctx.store.str("ui.sdTab", "Record"), dialogText(shell)], "Play is already open").toEqual(["Play", null]);

    tab(shell, "Edit")?.click();
    await vi.advanceTimersByTimeAsync(0);
    expect(dialogText(shell), "a tab that is not open waits").toBe("Loading...");
  });

  it("holds the recorder out of reach while a tab loads, and stays on Record if recording mode comes on under it", async () => {
    const shell = await mount();
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
    try {
      tab(shell, "Play")?.click();
      for (let i = 0; i < 5; i++) await Promise.resolve();
      expect(shell.root.querySelector(".dialog-text")?.textContent).toBe("Loading...");
      const record = shell.root.querySelector<HTMLElement>('.rec-transport [aria-label="Record"]');
      expect([record !== null, record?.closest("[inert]") !== null, tab(shell, "Edit")?.closest("[inert]") !== null], "[●] and the tabs are under it").toEqual([
        true,
        true,
        true,
      ]);

      await shell.ctx.store.set("sd.rec", "armed");
      for (let i = 0; i < 5; i++) await Promise.resolve();
      vi.advanceTimersByTime(60_000);
    } finally {
      vi.useRealTimers();
    }
    await flush();
    expect(shell.root.querySelector(".dialog-text"), "the modal takes itself down").toBeNull();
    expect(shell.ctx.store.str("ui.sdTab", "Record"), "recording mode keeps the tab it came on in").toBe("Record");
    expect(shell.root.querySelector(".rec-transport"), "with [■] there to leave it").not.toBeNull();
  });

  it("goes straight to Record, which is the tab the screen opens on", async () => {
    const shell = await mount();
    tab(shell, "Play")?.click();
    await flush();
    // Leave and come back so the wait is not still running.
    shell.ctx.nav.home();
    await flush();
    await shell.ctx.store.set("ui.sdTab", "Play");
    shell.ctx.nav.push({ id: "microsd.recorder" });
    await flush();

    tab(shell, "Record")?.click();
    await flush();
    expect(shell.root.querySelector(".dialog-text"), "no wait for it").toBeNull();
    expect(shell.ctx.store.str("ui.sdTab", "Play")).toBe("Record");
  });
});

describe("the Record tab's transport", () => {
  it("tells assistive technology what [●] and the middle button stand at, as the Play tab's [Play/Pause] does", async () => {
    const shell = await mount();
    const button = (cls: string): HTMLElement | null => shell.root.querySelector<HTMLElement>(`.rec-transport .${cls}`);
    /** [●]'s pressed state, then the middle button's name and pressed state. */
    const told = (): (string | null | undefined)[] => [
      button("rec-rec")?.getAttribute("aria-pressed"),
      button("rec-play")?.getAttribute("aria-label"),
      button("rec-play")?.getAttribute("aria-pressed"),
    ];
    const press = async (cls: string): Promise<void> => {
      button(cls)?.click();
      await flush();
    };
    const seen = [[shell.ctx.store.str("sd.rec", "idle"), ...told()]];
    for (const cls of ["rec-rec", "rec-play", "rec-play", "rec-play", "rec-stop"]) {
      await press(cls);
      seen.push([shell.ctx.store.str("sd.rec", "idle"), ...told()]);
    }
    expect(seen).toEqual([
      ["idle", "false", "Play", "false"],
      ["armed", "true", "Play", "false"],
      ["recording", "true", "Pause", "false"],
      ["paused", "true", "Pause", "true"],
      ["recording", "true", "Pause", "false"],
      ["idle", "false", "Play", "false"],
    ]);
  });
});

describe("the record-source sheet", () => {
  it("draws no scroll bar, its ten choices fitting its twelve cells", async () => {
    const shell = await mount();
    shell.root.querySelector<HTMLElement>(".rec-slot-src")?.click();
    await flush();
    expect(shell.root.querySelector(`[role="dialog"][aria-label="${spoken("REC Track 1/2 source")}"]`), "the sheet is open").not.toBeNull();
    expect(shell.root.querySelector(".scrollbar")).toBeNull();
  });
});

describe("what a take costs on the card", () => {
  it("costs a take at the frequency it was recorded at", async () => {
    const shell = await mount();
    const store = shell.ctx.store;
    const take = async (from: number, to: number): Promise<number> => {
      const before = freeBytes(store);
      recordTake(store, from);
      await flush();
      stopTake(store, to);
      await flush();
      return before - freeBytes(store);
    };

    await store.set("setup.samplingFrequency", 48000);
    await store.set("sd.trackCount", 2);
    const at48 = await take(1_000, 11_000);

    await store.set("setup.samplingFrequency", 96000);
    const at96 = await take(100_000, 110_000);

    expect(at48, "ten seconds of two tracks at 48 kHz").toBe(10 * 48_000 * 3 * 2);
    expect(at96, "and twice that at 96 kHz").toBe(at48 * 2);
  });

  it("keeps the cursor on the file it stood on when [■] leaves a take that sorts ahead of it", async () => {
    const shell = await mount();
    const store = shell.ctx.store;
    const take = (name: string): CardEntry => ({ name, kind: "take", seconds: 10, tracks: 2, stamp: "", dir: "/" });
    await writeCard(store, [take("m.wav"), take("n.wav")]);
    await store.set("sd.selectedFile", 1);
    await store.set("sd.rec", "armed");
    recordTake(store, Date.now() - 5_000);
    await flush();
    shell.root.querySelector<HTMLElement>('.rec-transport [aria-label="Stop"]')?.click();
    await flush();
    const card = readCard(store);
    expect(card.length, "the take is on the card").toBe(3);
    expect(card[store.num("sd.selectedFile", -1)]?.name).toBe("n.wav");
  });
});
