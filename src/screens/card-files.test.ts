import { describe, expect, it, vi } from "vitest";
import { Shell } from "../app/shell";
import { DeviceStore } from "../device/store";
import { SimTransport } from "../device/sim-transport";
import type { Route } from "../app/navigator";
import { clockParts, setClock } from "../model/clock";
import { factoryState } from "../model/defaults";
import { unitById } from "../model/units";
import { entryBytes, filePath, freeBytes, readCard, roomSeconds, writeCard } from "../model/card";
import { toJson } from "../device/value-json";
import type { CardEntry } from "../model/card";
import { buildRegistry } from "./index";
import { restore } from "../app/persist";
import { pausePlayback, playedSeconds, recordTake, startPlayback, startRecorderClock, stopPlayback, stopTake } from "./recording";
import { openTitleEntry } from "./title-entry";

// The card holds what is written to it: a take the recorder leaves, a settings
// file SAVE/LOAD writes, and the room they take up.

const flush = (): Promise<void> => new Promise((resolve) => setTimeout(resolve, 0));

async function mount(route: Route, card?: CardEntry[], id: "URX44V" | "URX44" | "URX22" = "URX44V"): Promise<Shell> {
  const model = unitById(id);
  const store = new DeviceStore();
  await store.attach(new SimTransport(factoryState(model)));
  const shell = new Shell(buildRegistry(), store, model);
  if (card) await writeCard(store, card);
  shell.ctx.nav.push(route);
  await flush();
  return shell;
}

const names = (shell: Shell): string[] => readCard(shell.ctx.store).map((e) => e.name);
const cursorName = (shell: Shell): string | undefined => readCard(shell.ctx.store)[shell.ctx.store.num("sd.selectedFile", -1)]?.name;
const action = (shell: Shell, label: string): HTMLElement | null =>
  shell.root.querySelector<HTMLElement>(`.sd-actions [aria-label="${label}"]`) ??
  [...shell.root.querySelectorAll<HTMLElement>(".sd-actions .btn")].find((b) => b.textContent === label) ??
  null;
const okDialog = async (shell: Shell): Promise<void> => {
  [...shell.root.querySelectorAll<HTMLElement>(".dialog-actions .btn")].find((b) => b.textContent === "OK")?.click();
  await flush();
};
const typeTitle = async (shell: Shell, text: string): Promise<void> => {
  await shell.ctx.store.set("ui.titleEntry.text", text);
  await flush();
  shell.root.querySelector<HTMLElement>(".pick-dialog-ok")?.click();
  await flush();
};

// Pitch Fix as an earlier version could leave it: Real Time over Chromatic with every note on (CH 1), Setting over
// Chromatic (CH 3) and Real Time over Single with its note on (CH 2), beside a Custom keyboard under Setting (CH 4).
const PITCH_OLD: [string, string | boolean][] = [
  ["ch.ch1.insFx.midiControl", "Real Time"], ["ch.ch1.insFx.scale", "Chromatic"],
  ["ch.ch3.insFx.midiControl", "Setting"], ["ch.ch3.insFx.scale", "Chromatic"],
  ["ch.ch2.insFx.midiControl", "Real Time"], ["ch.ch2.insFx.scale", "Single"], ["ch.ch2.insFx.note0", true],
  ["ch.ch4.insFx.midiControl", "Setting"], ["ch.ch4.insFx.scale", "Custom"],
  ...Array.from({ length: 12 }, (_, i): [string, boolean] => [`ch.ch4.insFx.note${i}`, i === 0 || i === 4 || i === 7]),
];
/** Each channel's Scale and the notes it holds on, read back. */
const pitchRead = (str: (p: string) => string, on: (p: string) => boolean): string[] =>
  ["ch1", "ch3", "ch2", "ch4"].map((ch) => `${str(`ch.${ch}.insFx.scale`)}:${Array.from({ length: 12 }, (_, i) => i).filter((i) => on(`ch.${ch}.insFx.note${i}`)).join(",")}`);
const PITCH_PUT_BACK = ["Custom:", "Custom:", "Single:", "Custom:0,4,7"];

describe("the card the simulator ships with", () => {
  it("is in the slot with nothing on it", async () => {
    const shell = await mount({ id: "microsd.saveload" });
    expect(shell.ctx.store.bool("sd.mounted", false), "a card in the slot").toBe(true);
    expect(readCard(shell.ctx.store), "and nothing on it").toEqual([]);
    expect(shell.root.querySelectorAll(".sd-list .list-row").length).toBe(0);
    expect(shell.root.querySelector(".sd-free")?.textContent, "under its name, the room a formatted card leaves").toBe("test\n116.4GB Free");
  });

  it("reads a list it cannot read as nothing on the card, and an entry naming no folder as at the root", async () => {
    const card = async (text: string): Promise<CardEntry[]> => {
      const store = new DeviceStore();
      await store.attach(new SimTransport([["sd.card", text]]));
      return readCard(store);
    };
    expect(await card("[{"), "not JSON").toEqual([]);
    // Without the check for a list, "{}" still reads as nothing: `map` on it throws into the catch.
    expect(await card("{}"), "not a list").toEqual([]);
    expect((await card(JSON.stringify([{ name: "take", dir: "/new sound/" }, { name: "older" }]))).map((e) => e.dir)).toEqual(["/new sound/", "/"]);
  });
});

describe("what the recorder leaves on the card", () => {
  it("writes the take it recorded, named from the unit's clock", async () => {
    const shell = await mount({ id: "microsd.recorder" }, []);
    const store = shell.ctx.store;
    // The clock stands at 14:05 on 20 September 2026 at the start, and the take stops 26 seconds on.
    await setClock(store, { year: 2026, month: 9, day: 20, hour: 14, minute: 5 }, 0);
    await store.set("sd.trackCount", 4);
    await store.set("sd.rec", "armed");
    recordTake(store, 1_000);
    stopTake(store, 26_000);
    await flush();

    const [take] = readCard(store);
    expect(take?.name, "the moment it was taken, to the second").toBe("20260920_140526.wav");
    expect([take?.kind, take?.seconds, take?.tracks], "as long as it ran, on the tracks it was set to").toEqual(["take", 25, 4]);
    expect(take?.written).toEqual({ year: 2026, month: 9, day: 20, hour: 14, minute: 5, second: 26 });
  });

  it("gives a take the next second when the card already carries the name its own second gives", async () => {
    const held: CardEntry = { name: "20260920_140526.wav", kind: "take", seconds: 5, tracks: 2, stamp: "", dir: "/" };
    const shell = await mount({ id: "microsd.recorder" }, [held]);
    const store = shell.ctx.store;
    // The clock stands at 14:05 on 20 September 2026 at the start, and the take stops 26 seconds on.
    await setClock(store, { year: 2026, month: 9, day: 20, hour: 14, minute: 5 }, 0);
    await store.set("sd.rec", "armed");
    recordTake(store, 1_000);
    stopTake(store, 26_000);
    await flush();
    expect(names(shell).sort()).toEqual(["20260920_140526.wav", "20260920_140527.wav"]);
  });

  it("gives a take stopped at second 59 the first second of the next minute when the card already carries its name", async () => {
    const held: CardEntry = { name: "20261001_120059.wav", kind: "take", seconds: 5, tracks: 2, stamp: "", dir: "/" };
    const shell = await mount({ id: "microsd.recorder" }, [held]);
    const store = shell.ctx.store;
    // The clock stands at 12:00 on 1 October 2026 at the start, and the take stops 59 seconds on.
    await setClock(store, { year: 2026, month: 10, day: 1, hour: 12, minute: 0 }, 0);
    await store.set("sd.rec", "armed");
    recordTake(store, 1_000);
    stopTake(store, 59_000);
    await flush();
    expect(names(shell)).toEqual(["20261001_120059.wav", "20261001_120100.wav"]);
    expect(readCard(store)[1]?.written, "written at 12:00:59").toEqual({ year: 2026, month: 10, day: 1, hour: 12, minute: 0, second: 59 });
  });

  it("gives a take a name the card does not carry when every second of its minute is taken", async () => {
    const minute: CardEntry[] = Array.from({ length: 60 }, (_, s) => ({ name: `20261001_1200${String(s).padStart(2, "0")}.wav`, kind: "take", seconds: 5, tracks: 2, stamp: "", dir: "/" }));
    const shell = await mount({ id: "microsd.recorder" }, minute);
    const store = shell.ctx.store;
    await setClock(store, { year: 2026, month: 10, day: 1, hour: 12, minute: 0 }, 0);
    await store.set("sd.rec", "armed");
    recordTake(store, 1_000);
    stopTake(store, 20_000);
    await flush();
    expect(names(shell).length, "one take more").toBe(61);
    expect(new Set(names(shell)).size, "no name twice").toBe(61);
    expect(names(shell).at(-1)).toBe("20261001_120100.wav");
  });

  it("gives a take the next second when the card carries the name its own second gives in other case", async () => {
    const held: CardEntry = { name: "20260920_140526.WAV", kind: "folder", seconds: 0, tracks: 0, stamp: "", dir: "/" };
    const shell = await mount({ id: "microsd.recorder" }, [held]);
    const store = shell.ctx.store;
    await setClock(store, { year: 2026, month: 9, day: 20, hour: 14, minute: 5 }, 0);
    await store.set("sd.rec", "armed");
    recordTake(store, 1_000);
    stopTake(store, 26_000);
    await flush();
    expect(names(shell)).toEqual(["20260920_140526.WAV", "20260920_140527.wav"]);
  });

  it("writes the take into the folder the card browser is open on", async () => {
    const shell = await mount({ id: "microsd.recorder" }, [
      { name: "Recordings", kind: "folder", seconds: 0, tracks: 0, stamp: "", dir: "/" },
    ]);
    const store = shell.ctx.store;
    await store.set("sd.path", "/Recordings/");
    await store.set("sd.rec", "armed");
    recordTake(store, 1_000);
    stopTake(store, 6_000);
    await flush();
    expect(readCard(store).map((e) => [e.kind, e.dir])).toEqual([
      ["folder", "/"],
      ["take", "/Recordings/"],
    ]);
  });

  it("leaves nothing behind when the take recorded nothing", async () => {
    const shell = await mount({ id: "microsd.recorder" }, []);
    await shell.ctx.store.set("sd.rec", "armed");
    stopTake(shell.ctx.store, 5_000);
    await flush();
    expect(readCard(shell.ctx.store)).toEqual([]);
  });

  it("does nothing on [●] once the card has no room for a second of take", async () => {
    const shell = await mount({ id: "microsd.recorder" }, [{ name: "full.wav", kind: "take", seconds: 10, tracks: 2, stamp: "", dir: "/" }]);
    const store = shell.ctx.store;
    await store.set("sd.trackCount", 2);
    const second = 48_000 * 3 * 2;
    const press = async (capacity: number): Promise<string> => {
      await store.set("sd.capacity", capacity);
      await flush();
      shell.root.querySelector<HTMLElement>(".rec-rec")?.click();
      await flush();
      const rec = store.str("sd.rec", "");
      await store.set("sd.rec", "idle");
      return rec;
    };
    expect(await press(11 * second), "the control: room for a second").toBe("armed");
    expect(await press(10 * second + 1_000), "room for less than a second").toBe("idle");
    expect(await press(10 * second), "nothing free").toBe("idle");
    expect(shell.root.querySelector(".dialog-text"), "saying nothing").toBeNull();
  });

  it("leaves the Record tab's progress bar an empty groove whatever room the card has, recording or not", async () => {
    const shell = await mount({ id: "microsd.recorder" }, []);
    const store = shell.ctx.store;
    const bar = (): string | undefined => shell.root.querySelector(".rec-progress")?.outerHTML;
    const groove = '<div class="rec-progress"></div>';
    expect([shell.root.querySelector(".rec-slots") !== null, bar()], "an empty card, on the Record tab").toEqual([true, groove]);
    const free = freeBytes(store);
    await writeCard(store, [{ name: "full.wav", kind: "take", seconds: 10_000_000, tracks: 16, stamp: "", dir: "/" }]);
    await flush();
    expect([freeBytes(store) < free, freeBytes(store), bar()], "a full card").toEqual([true, 0, groove]);
    await writeCard(store, [{ name: "half.wav", kind: "take", seconds: 200_000, tracks: 2, stamp: "", dir: "/" }]);
    await store.set("sd.rec", "armed");
    recordTake(store);
    await flush();
    expect([store.str("sd.rec", ""), bar()], "a take recording").toEqual(["recording", groove]);
    stopTake(store);
  });

  it("takes the room the take needs off the card", async () => {
    const shell = await mount({ id: "microsd.recorder" }, []);
    const store = shell.ctx.store;
    const before = freeBytes(store);
    await store.set("sd.trackCount", 2);
    await store.set("sd.rec", "armed");
    recordTake(store, 1_000);
    stopTake(store, 11_000);
    await flush();
    // Ten seconds of two tracks, 24-bit at 48 kHz.
    expect(before - freeBytes(store)).toBe(10 * 48_000 * 3 * 2);
  });
});

describe("playing a file back", () => {
  it("counts from where it was started, holds where it was paused, and starts another file from nothing", async () => {
    const shell = await mount({ id: "microsd.recorder" });
    const store = shell.ctx.store;
    startPlayback(store, 1, 1_000);
    expect(playedSeconds(store, 4_000)).toBe(3);
    pausePlayback(store, 4_000);
    expect(playedSeconds(store, 9_000), "paused, holding where it reached").toBe(3);
    startPlayback(store, 1, 9_000);
    expect(playedSeconds(store, 11_000), "resumed, counting on from there").toBe(5);
    startPlayback(store, 2, 11_000);
    expect(playedSeconds(store, 12_000), "another file, from its own start").toBe(1);
    stopPlayback(store);
    expect(playedSeconds(store, 20_000), "stopped, holding nothing").toBe(0);
  });

  it("keeps the counter empty while playback holds no file", async () => {
    vi.useFakeTimers({ toFake: ["setInterval", "clearInterval"] });
    try {
      const shell = await mount({ id: "microsd.recorder" }, [
        { name: "short.wav", kind: "take", seconds: 20, tracks: 2, stamp: "", dir: "/" },
      ]);
      const store = shell.ctx.store;
      await store.set("ui.sdTab", "Play");
      await flush();
      const counter = (): string => shell.root.querySelector("[data-play-clock]")?.textContent ?? "missing";
      const stop = startRecorderClock(store, shell.root, { kind: "simulated" }, 50);
      vi.advanceTimersByTime(60);
      expect(counter(), "nothing held").toBe("");
      startPlayback(store, 0, Date.now() - 3_000);
      vi.advanceTimersByTime(60);
      expect(counter(), "the control: a file held counts").toBe("00:00:03");
      stop();
    } finally {
      vi.useRealTimers();
    }
  });

  it("lets go of the file it holds once the unit's sampling frequency changes", async () => {
    const shell = await mount({ id: "setup.rate" }, [{ name: "a.wav", kind: "take", seconds: 20, tracks: 2, stamp: "", dir: "/" }]);
    const store = shell.ctx.store;
    // The unit on its own clock, so the row takes a frequency.
    await store.set("setup.followUsb", false);
    const rate = async (label: string): Promise<void> => {
      [...shell.root.querySelectorAll<HTMLElement>(".rate-btn")].find((b) => b.textContent === label)?.click();
      await flush();
    };
    startPlayback(store, 0, Date.now() - 4_000);
    pausePlayback(store);
    await flush();
    await rate("48kHz");
    expect(store.num("sd.playingFile", -1), "the control: the frequency it already runs at").toBe(0);
    await rate("44.1kHz");
    expect([store.num("sd.playingFile", -1), store.bool("sd.playing", true), playedSeconds(store)], "44.1 kHz").toEqual([-1, false, 0]);
  });

  it("puts the sends into a bus on Pan Link where their sources are, whatever the loaded file holds", async () => {
    // A file saved while Pan Link left each send's own placing where it was.
    const shell = await mount({ id: "microsd.saveload" }, [{ name: "Recordings", kind: "folder", seconds: 0, tracks: 0, stamp: "", dir: "/" }]);
    const store = shell.ctx.store;
    await store.set("ch.ch1.pan", -40);
    await store.set("ch.bus.mix1.panLink", true);
    await store.restore("ch.ch1.send.bus.mix1.balance", 21);
    action(shell, "Save as")?.click();
    await flush();
    await typeTitle(shell, "linked");
    await store.set("sd.selectedFile", readCard(store).findIndex((e) => e.name === "linked.urxf"));
    await flush();
    action(shell, "Load")?.click();
    await flush();
    await flush();
    expect(store.num("ch.ch1.send.bus.mix1.balance", 0)).toBe(-40);
  });

  it("puts back a ratio saved at the top of its travel", async () => {
    const shell = await mount({ id: "microsd.saveload" }, [{ name: "Recordings", kind: "folder", seconds: 0, tracks: 0, stamp: "", dir: "/" }]);
    const store = shell.ctx.store;
    await store.set("ch.ch1.ssmcs.comp.ratio", Number.POSITIVE_INFINITY);
    action(shell, "Save as")?.click();
    await flush();
    await typeTitle(shell, "inf");
    await store.set("ch.ch1.ssmcs.comp.ratio", 40);
    await store.set("sd.selectedFile", readCard(store).findIndex((e) => e.name === "inf.urxf"));
    await flush();
    action(shell, "Load")?.click();
    await flush();
    await flush();
    expect(store.num("ch.ch1.ssmcs.comp.ratio", 0)).toBe(Number.POSITIVE_INFINITY);
  });

  it("loads Pitch Fix from a settings file as its MIDI Control leaves it, and a Custom keyboard under Setting as it was", async () => {
    const shell = await mount({ id: "microsd.saveload" }, [{ name: "Recordings", kind: "folder", seconds: 0, tracks: 0, stamp: "", dir: "/" }]);
    const store = shell.ctx.store;
    for (const [p, v] of PITCH_OLD) await store.set(p, v);
    action(shell, "Save as")?.click();
    await flush();
    await typeTitle(shell, "older");
    await store.set("sd.selectedFile", readCard(store).findIndex((e) => e.name === "older.urxf"));
    await flush();
    action(shell, "Load")?.click();
    await flush();
    await flush();
    expect(pitchRead((p) => store.str(p, ""), (p) => store.bool(p, true))).toEqual(PITCH_PUT_BACK);
  });

  it("leaves out what an older settings file holds and the unit does not, and loads the rest", async () => {
    // A file saved while every send into STEREO kept a level, FX 1 an EQ and STREAMING a fader and an insert.
    const older: CardEntry = { name: "older.urxf", kind: "data", seconds: 0, tracks: 0, stamp: "", dir: "/" };
    const shell = await mount({ id: "microsd.saveload" }, [older]);
    const store = shell.ctx.store;
    const unheld = ["ch.ch1.send.bus.stereo.level", "ch.ch1.send.fx1.balance", "ch.fx1.eq.low.gain", "ch.bus.stream.level", "ch.bus.stream.insFx.effect", "ch.ch2.balance"];
    await store.set(filePath(older), toJson({ ...Object.fromEntries(unheld.map((p) => [p, 5])), "ch.ch1.level": -9 }));
    await store.set("sd.selectedFile", readCard(store).findIndex((e) => e.name === older.name));
    await flush();
    action(shell, "Load")?.click();
    await flush();
    await flush();
    expect(unheld.filter((p) => store.has(p))).toEqual([]);
    expect(store.num("ch.ch1.level", 0), "the rest comes back").toBe(-9);
  });

  it("puts a GATE, COMP or DUCKER time an older settings file holds off its stops on the stop nearest it", async () => {
    // A file saved by an earlier version, with the times a detent up from where they ship by that version's steps.
    const shell = await mount({ id: "microsd.saveload" }, [{ name: "Recordings", kind: "folder", seconds: 0, tracks: 0, stamp: "", dir: "/" }]);
    const store = shell.ctx.store;
    const times: [string, number][] = [
      ["ch.ch1.gate.hold", 16.3],
      ["ch.ch1.comp.attack", 34.68],
      ["ch.ch_5_6.ducker.decay", 1001],
      ["ch.ch1.ssmcs.comp.attack", 4.124],
    ];
    for (const [p, v] of times) await store.set(p, v);
    action(shell, "Save as")?.click();
    await flush();
    await typeTitle(shell, "older");
    await store.set("sd.selectedFile", readCard(store).findIndex((e) => e.name === "older.urxf"));
    await flush();
    action(shell, "Load")?.click();
    await flush();
    await flush();
    expect(times.map(([p]) => store.num(p, 0)), "each on its nearest stop, the SSMCS strip's Attack on its own").toEqual([16, 34.58, 1000, 4.122]);
  });

  it.each([
    ["ch.ch1", "Compander-H", 300, 304],
    ["ch.bus.stereo", "Compander-S", 300, 304],
    ["ch.bus.mix1", "Compander-H", 300, 304],
    ["ch.bus.mix2", "Compander-S", 300, 304],
    ["ch.bus.stereo", "M.B.Comp", 100, 100],
  ])("puts %s's %s release an older settings file holds back on the compander's stops alone", async (base, effect, held, back) => {
    // A file saved by an earlier version, which stopped the compander's release on every millisecond under a second.
    const shell = await mount({ id: "microsd.saveload" }, [{ name: "Recordings", kind: "folder", seconds: 0, tracks: 0, stamp: "", dir: "/" }]);
    const store = shell.ctx.store;
    await store.set(`${base}.insFx.effect`, effect);
    await store.set(`${base}.insFx.release`, held);
    action(shell, "Save as")?.click();
    await flush();
    await typeTitle(shell, "older");
    await store.set("sd.selectedFile", readCard(store).findIndex((e) => e.name === "older.urxf"));
    await flush();
    action(shell, "Load")?.click();
    await flush();
    await flush();
    expect(store.num(`${base}.insFx.release`, 0)).toBe(back);
  });

  it("puts an SSMCS frequency, Attack or Release an older settings file holds off the stops on the stop nearest it", async () => {
    // A file saved by an earlier version, with the side chain and Release where that version shipped them.
    const shell = await mount({ id: "microsd.saveload" }, [{ name: "Recordings", kind: "folder", seconds: 0, tracks: 0, stamp: "", dir: "/" }]);
    const store = shell.ctx.store;
    await store.set("ch.ch1.ssmcs.sc.freq", 89);
    await store.set("ch.ch1.ssmcs.comp.release", 91.6);
    action(shell, "Save as")?.click();
    await flush();
    await typeTitle(shell, "older");
    await store.set("sd.selectedFile", readCard(store).findIndex((e) => e.name === "older.urxf"));
    await flush();
    action(shell, "Load")?.click();
    await flush();
    await flush();
    expect([store.num("ch.ch1.ssmcs.sc.freq", 0), store.num("ch.ch1.ssmcs.comp.release", 0)]).toEqual([90, 92]);
  });

  it("keeps a delay time's hundredths of a ms from a settings file, and puts one an older file holds off them on the hundredth nearest it", async () => {
    // A file saved by an earlier version, with STREAMING's delay where that version's meter step of 0.01 m left it from 45.86 ms.
    const shell = await mount({ id: "microsd.saveload" }, [{ name: "Recordings", kind: "folder", seconds: 0, tracks: 0, stamp: "", dir: "/" }]);
    const store = shell.ctx.store;
    await store.set("ch.bus.stream.delay.ms", 45.86 + 0.01 / 0.343);
    action(shell, "Save as")?.click();
    await flush();
    await typeTitle(shell, "older");
    await store.set("sd.selectedFile", readCard(store).findIndex((e) => e.name === "older.urxf"));
    await flush();
    action(shell, "Load")?.click();
    await flush();
    await flush();
    expect(store.num("ch.bus.stream.delay.ms", 0), "off the hundredths").toBe(45.89);

    // A time the unit holds, on an odd hundredth.
    await store.set("ch.bus.stream.delay.ms", 3.41);
    action(shell, "Save as")?.click();
    await flush();
    await typeTitle(shell, "odd");
    await store.set("ch.bus.stream.delay.ms", 24);
    await store.set("sd.selectedFile", readCard(store).findIndex((e) => e.name === "odd.urxf"));
    await flush();
    action(shell, "Load")?.click();
    await flush();
    await flush();
    expect(store.num("ch.bus.stream.delay.ms", 0), "an odd hundredth").toBe(3.41);
  });

  it("stops at the end of the file and lets it go", async () => {
    vi.useFakeTimers({ toFake: ["setInterval", "clearInterval"] });
    try {
      const shell = await mount({ id: "microsd.recorder" }, [
        { name: "f", kind: "folder", seconds: 0, tracks: 0, stamp: "", dir: "/" },
        { name: "long.wav", kind: "take", seconds: 30, tracks: 2, stamp: "", dir: "/" },
        { name: "short.wav", kind: "take", seconds: 2, tracks: 2, stamp: "", dir: "/" },
      ]);
      const store = shell.ctx.store;
      await store.set("sd.selectedFile", 2);
      const stop = startRecorderClock(store, shell.root, { kind: "simulated" }, 50);
      startPlayback(store, 2, Date.now() - 1_000);
      vi.advanceTimersByTime(60);
      expect(store.bool("sd.playing", false), "a second in, still playing").toBe(true);
      startPlayback(store, 2, Date.now() - 5_000);
      vi.advanceTimersByTime(60);
      expect(
        [store.bool("sd.playing", true), playedSeconds(store), store.num("sd.playingFile", -1)],
        "past its end: stopped, the counter cleared, the file let go",
      ).toEqual([false, 0, -1]);
      shell.ctx.nav.openTop({ id: "microsd" });
      await flush();
      expect(
        [".sd-eject", ".usb-storage"].map((sel) => [shell.root.querySelector(sel)?.classList.contains("is-disabled"), shell.root.querySelector(sel)?.getAttribute("aria-disabled")]),
        "the microSD top's eject button and USB Storage Mode in reach",
      ).toEqual([
        [false, null],
        [false, null],
      ]);
      shell.ctx.nav.push({ id: "microsd.recorder" });
      await flush();
      expect(store.num("sd.selectedFile", -1), "the cursor on the file that played, after a visit to the top").toBe(2);

      // Played again, with the cursor taken to the folder by a touch while the file plays.
      await store.set("ui.sdTab", "Play");
      startPlayback(store, 2, Date.now() - 1_000);
      await flush();
      shell.root.querySelectorAll(".sd-list .list-row")[0]?.dispatchEvent(new MouseEvent("click", { bubbles: true }));
      await flush();
      expect([store.num("sd.selectedFile", -1), store.str("sd.path", "/"), store.bool("sd.playing", false)], "the folder under the cursor, shut, the file playing").toEqual([0, "/", true]);
      startPlayback(store, 2, Date.now() - 5_000);
      vi.advanceTimersByTime(60);
      expect([store.num("sd.playingFile", -1), store.num("sd.selectedFile", -1)], "past its end: the file let go, the cursor on the folder").toEqual([-1, 0]);
      stop();
    } finally {
      vi.useRealTimers();
    }
  });
});

describe("what the card's own actions do to it", () => {
  const card: CardEntry[] = [
    { name: "Recordings", kind: "folder", seconds: 0, tracks: 0, stamp: "", dir: "/" },
    { name: "take.wav", kind: "take", seconds: 10, tracks: 2, stamp: "", dir: "/" },
  ];

  it("asks in the unit's words before it writes over a file, and loads without asking", async () => {
    const shell = await mount({ id: "microsd.saveload" }, card);
    const ask = (): string | undefined => shell.root.querySelector(".dialog-text")?.textContent ?? undefined;
    action(shell, "Save as")?.click();
    await flush();
    await typeTitle(shell, "mine");
    expect(ask(), "a name the card does not carry is written at once").toBeUndefined();

    await shell.ctx.store.set("sd.selectedFile", 1);
    await flush();
    action(shell, "Save")?.click();
    await flush();
    expect(ask(), "over a file that is already there").toBe("File already exists. Replace it?");
    await okDialog(shell);

    action(shell, "Save as")?.click();
    await flush();
    await typeTitle(shell, "mine");
    expect(ask(), "and under a name the card already carries").toBe("File already exists. Replace it?");
    await okDialog(shell);

    action(shell, "Load")?.click();
    await flush();
    expect(ask(), "loading asks nothing").toBeUndefined();
  });

  it("asks before [Save as] onto a folder of that name, and on [OK] leaves the folder as it is and writes nothing", async () => {
    const shell = await mount({ id: "microsd.saveload" }, [
      { name: "cfg.urxf", kind: "folder", seconds: 0, tracks: 0, stamp: "", dir: "/" },
      { name: "inside.wav", kind: "take", seconds: 10, tracks: 2, stamp: "", dir: "/cfg.urxf/" },
    ]);
    const store = shell.ctx.store;
    const before = readCard(store);
    const free = freeBytes(store);
    action(shell, "Save as")?.click();
    await flush();
    await typeTitle(shell, "cfg");
    expect(shell.root.querySelector(".dialog-text")?.textContent, "asked as over a file").toBe("File already exists. Replace it?");
    expect(shell.root.querySelector(".dialog:not(.is-caution) .dialog-mark svg"), "under the information mark").not.toBeNull();
    expect([...shell.root.querySelectorAll(".dialog-actions .btn")].map((b) => b.textContent)).toEqual(["Cancel", "OK"]);
    await okDialog(shell);
    expect([readCard(store), freeBytes(store), store.str("sd.file./cfg.urxf", "")], "the folder kept, nothing written").toEqual([before, free, ""]);

    action(shell, "Save as")?.click();
    await flush();
    await typeTitle(shell, "set");
    action(shell, "Save as")?.click();
    await flush();
    await typeTitle(shell, "set");
    await okDialog(shell);
    expect(readCard(store).map((e) => `${e.dir}${e.name}:${e.kind}`), "the control: [OK] writes over a settings file").toEqual(["/cfg.urxf:folder", "/set.urxf:data", "/cfg.urxf/inside.wav:take"]);
  });

  it("writes [Save] over the settings file the cursor stands on, not a folder of its name", async () => {
    const shell = await mount({ id: "microsd.saveload" }, [
      { name: "x.urxf", kind: "folder", seconds: 0, tracks: 0, stamp: "", dir: "/" },
      { name: "x.urxf", kind: "data", seconds: 0, tracks: 0, stamp: "", dir: "/" },
    ]);
    const store = shell.ctx.store;
    await store.set("sd.selectedFile", 1);
    await flush();
    action(shell, "Save")?.click();
    await flush();
    await okDialog(shell);
    const after = readCard(store);
    expect(after.map((e) => e.kind), "the folder kept, the file written").toEqual(["folder", "data"]);
    expect([after[1]?.written !== undefined, store.str("sd.file./x.urxf", "") !== "", store.num("sd.selectedFile", -1)], "the file the cursor stood on").toEqual([true, true, 1]);
  });

  it("writes [Save as] over a settings file whose name differs in case alone, without asking, under the name the file carries", async () => {
    const shell = await mount({ id: "microsd.saveload" }, card);
    const store = shell.ctx.store;
    const ask = (): string | null => shell.root.querySelector(".dialog-text")?.textContent ?? null;
    const saveAs = async (title: string): Promise<void> => {
      action(shell, "Save as")?.click();
      await flush();
      await typeTitle(shell, title);
    };
    await store.set("ch.ch1.level", -12);
    await saveAs("mix");
    await saveAs("mix");
    expect(ask(), "the control: the name spelt the same asks").toBe("File already exists. Replace it?");
    [...shell.root.querySelectorAll<HTMLElement>(".dialog-actions .btn")].find((b) => b.textContent === "Cancel")?.click();
    await flush();

    await store.set("ch.ch1.level", 5);
    await saveAs("MIX");
    expect(ask(), "spelt in other case, nothing asks").toBeNull();
    expect(readCard(store).filter((e) => e.kind === "data").map((e) => `${e.dir}${e.name}`), "one file, under the name it carried").toEqual(["/mix.urxf"]);
    expect(store.has("sd.file./MIX.urxf"), "nothing held under the name typed").toBe(false);
    await store.set("ch.ch1.level", 0);
    await store.set("sd.selectedFile", readCard(store).findIndex((e) => e.name === "mix.urxf"));
    await flush();
    action(shell, "Load")?.click();
    await flush();
    await flush();
    expect(store.num("ch.ch1.level", 99), "the file holds what the second save wrote").toBe(5);
  });

  it("writes nothing and asks nothing on [Save as] under a folder's name in other case", async () => {
    const shell = await mount({ id: "microsd.saveload" }, [{ name: "Cfg.urxf", kind: "folder", seconds: 0, tracks: 0, stamp: "", dir: "/" }]);
    const store = shell.ctx.store;
    const before = readCard(store);
    action(shell, "Save as")?.click();
    await flush();
    await typeTitle(shell, "cfg");
    expect([shell.root.querySelector(".dialog-text")?.textContent ?? null, readCard(store), store.has("sd.file./cfg.urxf")], "the folder kept, nothing written").toEqual([null, before, false]);

    action(shell, "Save as")?.click();
    await flush();
    await typeTitle(shell, "other");
    expect(names(shell), "the control: a name the folder does not carry").toEqual(["Cfg.urxf", "other.urxf"]);
  });

  it("takes a file off the card once the dialog is answered", async () => {
    const shell = await mount({ id: "microsd.saveload" }, card);
    await shell.ctx.store.set("ui.sdSaveTab", "Edit");
    await shell.ctx.store.set("sd.selectedFile", 1);
    await flush();
    action(shell, "Delete")?.click();
    await flush();
    expect(shell.root.querySelector(".dialog-text")?.textContent).toBe("Delete the selected file?");
    expect(names(shell), "nothing goes until it is answered").toEqual(["Recordings", "take.wav"]);
    await okDialog(shell);
    expect(names(shell)).toEqual(["Recordings"]);
  });

  it("leaves the cursor on the last row left once RECORDER's Edit tab deletes the last row, with Delete and Rename in reach", async () => {
    const takes: CardEntry[] = ["a.wav", "b.wav", "c.wav"].map((name) => ({ name, kind: "take", seconds: 20, tracks: 2, stamp: "", dir: "/" }));
    const shell = await mount({ id: "microsd.recorder" }, takes);
    await shell.ctx.store.set("ui.sdTab", "Edit");
    await shell.ctx.store.set("sd.selectedFile", 2);
    await flush();
    action(shell, "Delete")?.click();
    await flush();
    await okDialog(shell);
    expect(names(shell)).toEqual(["a.wav", "b.wav"]);
    expect(shell.ctx.store.num("sd.selectedFile", -1)).toBe(1);
    expect(["Delete", "Rename"].map((l) => action(shell, l)?.classList.contains("is-disabled"))).toEqual([false, false]);
  });

  it("renames the entry the cursor stands on", async () => {
    const shell = await mount({ id: "microsd.saveload" }, card);
    await shell.ctx.store.set("ui.sdSaveTab", "Edit");
    await shell.ctx.store.set("sd.selectedFile", 1);
    await flush();
    action(shell, "Rename")?.click();
    await flush();
    await typeTitle(shell, "keeper");
    expect(names(shell)).toEqual(["Recordings", "keeper.wav"]);
    expect(cursorName(shell), "the cursor stays on it").toBe("keeper.wav");
  });

  it("keeps the cursor on the file it stood on when a new file or folder sorts ahead of it", async () => {
    const shell = await mount({ id: "microsd.saveload" }, []);
    const store = shell.ctx.store;
    const saveAs = async (title: string, level: number): Promise<void> => {
      await store.set("ch.ch1.level", level);
      action(shell, "Save as")?.click();
      await flush();
      await typeTitle(shell, title);
    };
    await saveAs("b", -30);
    await saveAs("c", -10);
    await store.set("sd.selectedFile", readCard(store).findIndex((e) => e.name === "c.urxf"));
    await flush();

    await saveAs("a", -20);
    expect([names(shell), cursorName(shell)], "after [Save as] a").toEqual([["a.urxf", "b.urxf", "c.urxf"], "c.urxf"]);
    await store.set("ui.sdSaveTab", "Edit");
    await flush();
    action(shell, "New folder")?.click();
    await flush();
    await typeTitle(shell, "Z");
    expect([names(shell), cursorName(shell)], "after [New folder] Z").toEqual([["Z", "a.urxf", "b.urxf", "c.urxf"], "c.urxf"]);
    const lit = [...shell.root.querySelectorAll(".sd-list .list-row.is-selected .list-cell")].map((c) => c.textContent);
    expect(lit[1], "the row drawn under the cursor").toBe("c.urxf");

    await store.set("ui.sdSaveTab", "Save/\nLoad");
    await store.set("ch.ch1.level", 0);
    await flush();
    action(shell, "Load")?.click();
    await flush();
    await flush();
    expect(store.num("ch.ch1.level", 99), "[Load] brings back c.urxf").toBe(-10);
  });

  it("renames nothing onto a name the folder already carries, saying so and going back to the sheet as it was typed", async () => {
    const shell = await mount({ id: "microsd.saveload" }, card);
    const store = shell.ctx.store;
    const saveAs = async (title: string, level: number): Promise<void> => {
      await store.set("ch.ch1.level", level);
      action(shell, "Save as")?.click();
      await flush();
      await typeTitle(shell, title);
    };
    await saveAs("a", -5);
    await saveAs("b", -30);
    await store.set("ui.sdSaveTab", "Edit");
    await store.set("sd.selectedFile", readCard(store).findIndex((e) => e.name === "b.urxf"));
    await flush();
    action(shell, "Rename")?.click();
    await flush();
    await typeTitle(shell, "a");
    expect(shell.root.querySelector(".dialog-text")?.textContent).toBe("File already exists.");
    expect(shell.root.querySelector(".dialog:not(.is-caution) .dialog-mark svg"), "under the information mark").not.toBeNull();
    expect([...shell.root.querySelectorAll(".dialog-actions .btn")].map((b) => b.textContent), "[OK] alone").toEqual(["OK"]);
    expect(names(shell), "nothing renamed").toEqual(["Recordings", "a.urxf", "b.urxf", "take.wav"]);

    await okDialog(shell);
    expect(shell.root.querySelector(".dialog-overlay"), "[OK] takes the dialog down").toBeNull();
    expect([shell.ctx.nav.current.id, shell.root.querySelector(".title-text")?.textContent], "back on the sheet, the name as it was typed").toEqual([
      "microsd.name",
      "a",
    ]);
    shell.root.querySelector<HTMLElement>(".pick-dialog-cancel")?.click();
    await flush();
    await store.set("ui.sdSaveTab", "Save/\nLoad");
    const loads: number[] = [];
    for (const name of ["a.urxf", "b.urxf"]) {
      await store.set("ch.ch1.level", 0);
      await store.set("sd.selectedFile", readCard(store).findIndex((e) => e.name === name));
      await flush();
      action(shell, "Load")?.click();
      await flush();
      await flush();
      loads.push(store.num("ch.ch1.level", 99));
    }
    expect(loads, "each file still holds what it was saved with").toEqual([-5, -30]);
  });

  it("renames nothing onto a name another entry of the folder carries in other case, a file's or a folder's", async () => {
    const data = (name: string): CardEntry => ({ name, kind: "data", seconds: 0, tracks: 0, stamp: "", dir: "/" });
    const shell = await mount({ id: "microsd.saveload" }, [{ name: "SUB.urxf", kind: "folder", seconds: 0, tracks: 0, stamp: "", dir: "/" }, data("b.urxf"), data("mix.urxf")]);
    const store = shell.ctx.store;
    await store.set("ui.sdSaveTab", "Edit");
    const before = readCard(store);
    const rename = async (title: string): Promise<string | null> => {
      await store.set("sd.selectedFile", readCard(store).findIndex((e) => e.name === "b.urxf"));
      await flush();
      action(shell, "Rename")?.click();
      await flush();
      await typeTitle(shell, title);
      const said = shell.root.querySelector(".dialog-text")?.textContent ?? null;
      if (said !== null) {
        await okDialog(shell);
        shell.root.querySelector<HTMLElement>(".pick-dialog-cancel")?.click();
        await flush();
      }
      return said;
    };
    for (const title of ["MIX", "sub"]) {
      expect(await rename(title), `${title}: said`).toBe("File already exists.");
      expect(readCard(store), `${title}: nothing renamed`).toEqual(before);
    }

    expect(await rename("c"), "the control: a name the folder does not carry").toBeNull();
    expect(names(shell)).toEqual(["SUB.urxf", "c.urxf", "mix.urxf"]);
  });

  it("compares the name a [Rename] gives, its extension on, with the folder's files and folders, and the name typed with its files' alone", async () => {
    const folder = (name: string): CardEntry => ({ name, kind: "folder", seconds: 0, tracks: 0, stamp: "", dir: "/" });
    const shell = await mount({ id: "microsd.saveload" }, [
      folder("Qz"),
      folder("fold.urxf"),
      folder("zz.urxf"),
      { name: "b.urxf", kind: "data", seconds: 0, tracks: 0, stamp: "", dir: "/" },
      { name: "mix.urxf", kind: "data", seconds: 0, tracks: 0, stamp: "", dir: "/" },
      { name: "take.wav", kind: "take", seconds: 10, tracks: 2, stamp: "", dir: "/" },
    ]);
    const store = shell.ctx.store;
    await store.set("ui.sdSaveTab", "Edit");
    const before = readCard(store);
    const rename = async (from: string, title: string): Promise<[string | null, string | null | undefined]> => {
      await store.set("sd.selectedFile", readCard(store).findIndex((e) => e.name === from));
      await flush();
      action(shell, "Rename")?.click();
      await flush();
      await typeTitle(shell, title);
      const said = shell.root.querySelector(".dialog-text")?.textContent ?? null;
      if (said === null) return [said, null];
      await okDialog(shell);
      const field = shell.ctx.nav.current.id === "microsd.name" ? shell.root.querySelector(".title-text")?.textContent : null;
      shell.root.querySelector<HTMLElement>(".pick-dialog-cancel")?.click();
      await flush();
      return [said, field];
    };
    expect(await rename("b.urxf", "Fold"), "onto the folder fold.urxf in other case: said, and [OK] back on the sheet as it was typed").toEqual(["File already exists.", "Fold"]);
    expect(await rename("b.urxf", "mix.urxf"), "typed as the file mix.urxf is named").toEqual(["File already exists.", "mix.urxf"]);
    expect(await rename("b.urxf", "MIX.urxf"), "and in other case").toEqual(["File already exists.", "MIX.urxf"]);
    expect(readCard(store), "nothing renamed").toEqual(before);

    expect(await rename("b.urxf", "qz"), "beside the folder Qz").toEqual([null, null]);
    expect(await rename("qz.urxf", "take"), "beside the take take.wav").toEqual([null, null]);
    expect(names(shell)).toEqual(["fold.urxf", "Qz", "zz.urxf", "mix.urxf", "take.urxf", "take.wav"]);
    expect(await rename("take.urxf", "zz.urxf"), "typed as the folder zz.urxf is named").toEqual([null, null]);
    expect(names(shell), "the extension on whatever is typed").toEqual(["fold.urxf", "Qz", "zz.urxf", "mix.urxf", "take.wav", "zz.urxf.urxf"]);
  });

  it("renames a file onto its own name in other case", async () => {
    const shell = await mount({ id: "microsd.saveload" }, [{ name: "Fold", kind: "folder", seconds: 0, tracks: 0, stamp: "", dir: "/" }]);
    const store = shell.ctx.store;
    await store.set("ch.ch1.level", -25);
    action(shell, "Save as")?.click();
    await flush();
    await typeTitle(shell, "b");
    await store.set("ui.sdSaveTab", "Edit");
    await store.set("sd.selectedFile", readCard(store).findIndex((e) => e.name === "b.urxf"));
    await flush();
    action(shell, "Rename")?.click();
    await flush();
    await typeTitle(shell, "B");
    expect([shell.root.querySelector(".dialog-text")?.textContent ?? null, shell.ctx.nav.current.id, names(shell)], "nothing said, back on Edit, renamed").toEqual([
      null,
      "microsd.saveload",
      ["Fold", "B.urxf"],
    ]);

    await store.set("ui.sdSaveTab", "Save/\nLoad");
    await store.set("ch.ch1.level", 0);
    await store.set("sd.selectedFile", readCard(store).findIndex((e) => e.name === "B.urxf"));
    await flush();
    action(shell, "Load")?.click();
    await flush();
    await flush();
    expect(store.num("ch.ch1.level", 99), "the file holds what it was saved with").toBe(-25);
  });

  it("renames no take on RECORDER's Edit tab onto a name the folder already carries", async () => {
    const take = (name: string): CardEntry => ({ name, kind: "take", seconds: 10, tracks: 2, stamp: "", dir: "/" });
    const shell = await mount({ id: "microsd.recorder" }, [take("x.wav"), take("y.wav")]);
    await shell.ctx.store.set("ui.sdTab", "Edit");
    await shell.ctx.store.set("sd.selectedFile", 1);
    await flush();
    action(shell, "Rename")?.click();
    await flush();
    await typeTitle(shell, "x");
    expect(shell.root.querySelector(".dialog-text")?.textContent).toBe("File already exists.");
    await okDialog(shell);
    expect(shell.ctx.nav.current.id).toBe("microsd.name");
    expect(names(shell)).toEqual(["x.wav", "y.wav"]);

    await typeTitle(shell, "z");
    expect(names(shell), "the control: a name the folder does not carry").toEqual(["x.wav", "z.wav"]);
  });

  it("puts a folder on the card under the name that is typed", async () => {
    const shell = await mount({ id: "microsd.saveload" }, card);
    await shell.ctx.store.set("ui.sdSaveTab", "Edit");
    await flush();
    action(shell, "New folder")?.click();
    await flush();
    await typeTitle(shell, "Takes");
    expect(names(shell), "folders stand ahead of the files").toEqual(["Recordings", "Takes", "take.wav"]);
    expect(readCard(shell.ctx.store)[1]?.kind).toBe("folder");
  });

  it("makes no folder under a name the folder already carries, a folder's or a file's, in any case, saying `Directory already exists.` over the sheet as it was typed", async () => {
    const shell = await mount({ id: "microsd.saveload" }, [...card, { name: "mix.urxf", kind: "data", seconds: 0, tracks: 0, stamp: "", dir: "/" }]);
    const store = shell.ctx.store;
    await store.set("ui.sdSaveTab", "Edit");
    await flush();
    const before = readCard(store);
    const made = async (name: string): Promise<[string, string, string | null]> => {
      action(shell, "New folder")?.click();
      await flush();
      await typeTitle(shell, name);
      return [shell.ctx.nav.current.id, store.str("ui.sdSaveTab", ""), shell.root.querySelector(".dialog-text")?.textContent ?? null];
    };
    // A folder's name and a file's, each spelt the same and in other case.
    for (const name of ["Recordings", "RECORDINGS", "take.wav", "Take.WAV", "mix.urxf", "MIX.urxf"]) {
      expect((await made(name))[2], `${name}: said`).toBe("Directory already exists.");
      expect(shell.root.querySelector(".dialog:not(.is-caution) .dialog-mark svg"), `${name}: under the information mark`).not.toBeNull();
      expect([...shell.root.querySelectorAll(".dialog-actions .btn")].map((b) => b.textContent), `${name}: [OK] alone`).toEqual(["OK"]);
      expect(readCard(store), `${name}: nothing made`).toEqual(before);
      await okDialog(shell);
      expect(
        [shell.root.querySelector(".dialog-overlay"), shell.ctx.nav.current.id, shell.root.querySelector(".title-text")?.textContent, readCard(store)],
        `${name}: [OK] goes back to the sheet as it was typed, making nothing`,
      ).toEqual([null, "microsd.name", name, before]);
      shell.root.querySelector<HTMLElement>(".pick-dialog-cancel")?.click();
      await flush();
    }

    expect(await made("Takes"), "the control: a name the folder does not carry goes back to Edit").toEqual(["microsd.saveload", "Edit", null]);
    expect(names(shell)).toEqual(["Recordings", "Takes", "mix.urxf", "take.wav"]);
    await store.set("sd.path", "/Recordings/");
    await flush();
    expect(await made("Recordings"), "a name another folder carries").toEqual(["microsd.saveload", "Edit", null]);
    expect(readCard(store).filter((e) => e.kind === "folder").map((e) => `${e.dir}${e.name}`)).toEqual(["/Recordings", "/Takes", "/Recordings/Recordings"]);
  });

  it("puts what is made next into the folder that is open", async () => {
    const shell = await mount({ id: "microsd.saveload" }, card);
    const store = shell.ctx.store;
    await store.set("sd.path", "/Recordings/");
    await flush();
    action(shell, "Save as")?.click();
    await flush();
    await typeTitle(shell, "inner");
    await store.set("ui.sdSaveTab", "Edit");
    await flush();
    action(shell, "New folder")?.click();
    await flush();
    await typeTitle(shell, "Deeper");
    const made = readCard(store).filter((e) => e.dir === "/Recordings/").map((e) => e.name);
    expect(made, "both landed in the folder that was open").toEqual(["Deeper", "inner.urxf"]);
  });

  it("writes the settings under a new name, and brings them back", async () => {
    const shell = await mount({ id: "microsd.saveload" }, card);
    const store = shell.ctx.store;
    await store.set("ch.ch1.level", -12);
    await store.set("setup.brightness", 3);
    await flush();
    action(shell, "Save as")?.click();
    await flush();
    await typeTitle(shell, "mine");
    expect(names(shell)).toEqual(["Recordings", "mine.urxf", "take.wav"]);

    await store.set("ch.ch1.level", 5);
    await store.set("setup.brightness", 8);
    await store.set("sd.selectedFile", 1);
    await flush();
    action(shell, "Load")?.click();
    await okDialog(shell);
    await flush();
    expect([store.num("ch.ch1.level", 0), store.num("setup.brightness", 0)]).toEqual([-12, 3]);
  });

  it("prints the day each file was written in the order DATE / TIME's Display Format is set to now, over the time on the 24-hour clock", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    try {
      vi.setSystemTime(1_800_000_000_000);
      // A take whose moment the card kept as the list printed it.
      const shell = await mount({ id: "microsd.saveload" }, [{ name: "kept.wav", kind: "take", seconds: 10, tracks: 2, stamp: "04/30/2026\n15:29:28", dir: "/" }]);
      const store = shell.ctx.store;
      await setClock(store, { year: 2026, month: 10, day: 1, hour: 22, minute: 5 });
      vi.setSystemTime(Date.now() + 7_000);
      const column = (): Record<string, string> =>
        Object.fromEntries(
          [...shell.root.querySelectorAll(".sd-list .list-row")].map((r) => [...r.querySelectorAll(".list-cell")].map((c) => c.textContent ?? "")).map((c) => [c[1], c[2]]),
        );
      action(shell, "Save as")?.click();
      await flush();
      await typeTitle(shell, "first");
      expect(column(), "the control: the formats the unit ships with").toEqual({ "first.urxf": "10/01/2026\n22:05:07", "kept.wav": "04/30/2026\n15:29:28" });

      await store.set("setup.dateTime.dateFormat", "DD/MM/YYYY");
      await store.set("setup.dateTime.timeFormat", "12h");
      await flush();
      action(shell, "Save as")?.click();
      await flush();
      await typeTitle(shell, "second");
      expect(column(), "day first, both files, the hour still on 24").toEqual({
        "first.urxf": "01/10/2026\n22:05:07",
        "kept.wav": "04/30/2026\n15:29:28",
        "second.urxf": "01/10/2026\n22:05:07",
      });

      await store.set("setup.dateTime.dateFormat", "YYYY/MM/DD");
      await flush();
      expect(column()["first.urxf"], "year first").toBe("2026/10/01\n22:05:07");
    } finally {
      vi.useRealTimers();
    }
  });

  it("leaves a scene number the settings file holds nothing under empty once the file is loaded", async () => {
    const shell = await mount({ id: "microsd.saveload" }, card);
    const store = shell.ctx.store;
    const storeUnder = async (no: number, title: string): Promise<void> => {
      shell.ctx.nav.push({ id: "scene.list" });
      await store.set("scene.selected", no);
      await flush();
      [...shell.root.querySelectorAll<HTMLElement>(".scene-actions .btn")].find((b) => b.textContent === "Store")?.click();
      await flush();
      await typeTitle(shell, title);
      // The sheet's [OK] asks before it stores.
      [...shell.root.querySelectorAll<HTMLElement>(".dialog-actions .btn")].find((b) => b.textContent === "OK")?.click();
      await flush();
      shell.ctx.nav.back();
      await flush();
    };
    const listed = async (): Promise<Record<string, string>> => {
      shell.ctx.nav.push({ id: "scene.list" });
      await flush();
      const titles = Object.fromEntries(
        [...shell.root.querySelectorAll(".scene-list .list-row")].map((r) => [...r.querySelectorAll(".list-cell")].map((c) => c.textContent ?? "")).map(([no, title]) => [no, title]),
      );
      shell.ctx.nav.back();
      await flush();
      return { "03": titles["03"] ?? "?", "05": titles["05"] ?? "?" };
    };
    await storeUnder(3, "EARLY");
    action(shell, "Save as")?.click();
    await flush();
    await typeTitle(shell, "A");

    await storeUnder(5, "LATER");
    await store.set("scene.Standard.5.protect", 1);
    await store.set("scene.Standard.3.title", "RENAMED");
    expect(await listed(), "before [Load]").toEqual({ "03": "RENAMED", "05": "LATER" });

    await store.set("sd.selectedFile", readCard(store).findIndex((e) => e.name === "A.urxf"));
    await flush();
    action(shell, "Load")?.click();
    await flush();
    await flush();
    expect(
      [store.str("scene.Standard.5.title", "?"), store.str("scene.Standard.5.state", "?").length, store.num("scene.Standard.5.protect", -1)],
      "05, stored after the file was written: its title, the length of its mixer, and its protection",
    ).toEqual(["", 0, 0]);
    expect(await listed(), "SCENE LIST after [Load]: 03 as the file holds it, 05 empty").toEqual({ "03": "EARLY", "05": "" });
  });

  it("leaves the clock where it stands when settings come back", async () => {
    // The file is written with the clock set a year on; the clock is then set back before loading.
    const shell = await mount({ id: "microsd.saveload" }, card);
    const store = shell.ctx.store;
    await setClock(store, { year: 2027, month: 9, day: 21, hour: 12, minute: 0 });
    await store.set("setup.dateTime.timeZone", "London");
    await flush();
    action(shell, "Save as")?.click();
    await flush();
    await typeTitle(shell, "mine");

    await setClock(store, { year: 2026, month: 9, day: 21, hour: 12, minute: 0 });
    await store.set("setup.dateTime.timeZone", "Tokyo");
    await store.set("sd.selectedFile", 1);
    await flush();
    action(shell, "Load")?.click();
    await okDialog(shell);
    await flush();
    expect(clockParts(store).year, "the clock is not in the file").toBe(2026);
    expect(store.str("setup.dateTime.timeZone", ""), "the time zone is").toBe("London");
  });

  it("takes the recorder down to the tracks the sampling frequency a settings file brings can carry", async () => {
    // A settings file holds the frequency and not the track count: Load meets the recorder's own count with the file's frequency.
    const shell = await mount({ id: "microsd.saveload" }, card);
    const store = shell.ctx.store;
    // The unit on its own clock, so the row takes a frequency.
    await store.set("setup.followUsb", false);
    const open = async (...routes: Route[]): Promise<void> => {
      shell.ctx.nav.home();
      for (const route of routes) shell.ctx.nav.push(route);
      await flush();
    };
    const rate = async (label: string): Promise<void> => {
      await open({ id: "setup" }, { id: "setup.rate" });
      [...shell.root.querySelectorAll<HTMLElement>(".rate-btn")].find((b) => b.textContent === label)?.click();
      await flush();
    };
    const held = (): number[] => [store.num("setup.samplingFrequency", 0), store.num("sd.trackCount", 0)];
    await rate("192kHz");
    await open({ id: "microsd" }, { id: "microsd.saveload" });
    action(shell, "Save as")?.click();
    await flush();
    await typeTitle(shell, "fast");

    await rate("48kHz");
    await open({ id: "microsd" }, { id: "microsd.recorder" });
    shell.root.querySelector<HTMLElement>(".dropdown-box")?.click();
    await flush();
    [...shell.root.querySelectorAll<HTMLElement>(".dropdown-option")].find((o) => o.textContent === "16 Tracks")?.click();
    await flush();
    expect(held(), "the recorder at 48 kHz, raised to sixteen tracks").toEqual([48_000, 16]);

    await open({ id: "microsd" }, { id: "microsd.saveload" });
    await store.set("sd.selectedFile", readCard(store).findIndex((e) => e.name === "fast.urxf"));
    await flush();
    action(shell, "Load")?.click();
    await flush();
    await flush();
    expect(held(), "the file's 192 kHz carries two").toEqual([192_000, 2]);
  });

  it("leaves the screens' tabs where they stand when settings come back", async () => {
    // The file is written with OUTPUT PATCH on USB, PERIPHERAL on HDMI and SCENE LIST on Simple; all are moved back before loading.
    const shell = await mount({ id: "microsd.saveload" }, card);
    const store = shell.ctx.store;
    const tabs = (): unknown[] => [store.str("setup.outputPatch.tab", ""), store.str("setup.peripheral.tab", ""), store.str("scene.bank", "")];
    await store.set("setup.outputPatch.tab", "USB");
    await store.set("setup.peripheral.tab", "HDMI");
    await store.set("scene.bank", "Simple");
    await store.set("ch.ch1.level", -10);
    await flush();
    action(shell, "Save as")?.click();
    await flush();
    await typeTitle(shell, "mine");

    await store.set("setup.outputPatch.tab", "Analog");
    await store.set("setup.peripheral.tab", "Main");
    await store.set("scene.bank", "Standard");
    await store.set("ch.ch1.level", 0);
    await store.set("sd.selectedFile", 1);
    await flush();
    action(shell, "Load")?.click();
    await okDialog(shell);
    await flush();
    expect(tabs(), "where they were moved before loading").toEqual(["Analog", "Main", "Standard"]);
    expect(store.num("ch.ch1.level", 0), "the settings the file was saved with").toBe(-10);
  });

  it("puts SCENE LIST's cursor back where it stood when the file was saved", async () => {
    const shell = await mount({ id: "microsd.saveload" }, card);
    const store = shell.ctx.store;
    await store.set("scene.selected", 5);
    await store.set("ch.ch1.level", -10);
    await flush();
    action(shell, "Save as")?.click();
    await flush();
    await typeTitle(shell, "mine");

    await store.set("scene.selected", 0);
    await store.set("ch.ch1.level", 0);
    await store.set("sd.selectedFile", 1);
    await flush();
    action(shell, "Load")?.click();
    await okDialog(shell);
    await flush();
    expect(store.num("ch.ch1.level", 0), "the file is loaded").toBe(-10);
    expect(store.num("scene.selected", -1), "Standard's 05").toBe(5);
  });

  for (const [row, opens, why] of [
    [102, "Simple", "a row only Simple lists opens Simple"],
    [9, "Standard", "a row Standard lists too leaves Standard open"],
  ] as const) {
    it(`puts the cursor back on Simple's ${row === 102 ? "P02" : "09"} with Standard open: ${why}`, async () => {
      const shell = await mount({ id: "microsd.saveload" }, card);
      const store = shell.ctx.store;
      await store.set("scene.bank", "Simple");
      await store.set("scene.selected", row);
      await store.set("ch.ch1.level", -10);
      await flush();
      action(shell, "Save as")?.click();
      await flush();
      await typeTitle(shell, "mine");

      await store.set("scene.bank", "Standard");
      await store.set("scene.selected", 0);
      await store.set("ch.ch1.level", 0);
      await store.set("sd.selectedFile", 1);
      await flush();
      action(shell, "Load")?.click();
      await okDialog(shell);
      await flush();
      expect(store.num("ch.ch1.level", 0), "the file is loaded").toBe(-10);
      expect([store.str("scene.bank", ""), store.num("scene.selected", -1)]).toEqual([opens, row]);
    });
  }

  it("brings back the bank USER DEFINED KNOBS stood on when the file was saved", async () => {
    // As on the unit: saved on bank 2, switched to bank 1, loaded, back on bank 2 (URX44V, 2026-10-03).
    const shell = await mount({ id: "microsd.saveload" }, card);
    const store = shell.ctx.store;
    await store.set("setup.udk.bank", 2);
    await store.set("ch.ch1.level", -10);
    await flush();
    action(shell, "Save as")?.click();
    await flush();
    await typeTitle(shell, "mine");

    await store.set("setup.udk.bank", 1);
    await store.set("ch.ch1.level", 0);
    await store.set("sd.selectedFile", 1);
    await flush();
    action(shell, "Load")?.click();
    await flush();
    expect(store.num("ch.ch1.level", 0), "the settings the file was saved with").toBe(-10);
    expect(store.num("setup.udk.bank", 0), "the bank the file was saved on").toBe(2);
  });

  it("moves HOME's [Sends] off FX 2 when a file holding a rate that puts FX 2 out of reach is loaded, on each model", async () => {
    // A file holding [Sends] on FX 2 at its rate, as no unit writes one at 176.4 or 192 kHz.
    const seen: Record<string, string> = {};
    const want: Record<string, string> = {};
    for (const model of ["URX22", "URX44", "URX44V"] as const) {
      for (const rate of [96000, 176400, 192000]) {
        const shell = await mount({ id: "microsd.saveload" }, card, model);
        const store = shell.ctx.store;
        await store.set("setup.samplingFrequency", rate);
        await store.set("ui.sendsTarget", "FX2");
        await flush();
        action(shell, "Save as")?.click();
        await flush();
        await typeTitle(shell, "fx2");

        await store.set("setup.samplingFrequency", 48000);
        await store.set("ui.sendsTarget", "ST");
        await store.set("sd.selectedFile", readCard(store).findIndex((e) => e.name === "fx2.urxf"));
        await flush();
        action(shell, "Load")?.click();
        await okDialog(shell);
        await flush();
        seen[`${model} ${rate}`] = `${store.num("setup.samplingFrequency", 0)} ${store.str("ui.sendsTarget", "")}`;
        want[`${model} ${rate}`] = `${rate} ${rate > 96000 ? "FX1" : "FX2"}`;
        shell.destroy();
      }
    }
    expect(seen).toEqual(want);
  });

  for (const [saved, over, why] of [
    [{ rate: 48_000, target: "MIX1" }, { rate: 48_000, target: "FX1" }, "saved on MIX 1 and loaded over FX 1"],
    [{ rate: 192_000, target: "ST" }, { rate: 48_000, target: "FX2" }, "saved on ST at 192 kHz and loaded over FX 2 at 48 kHz"],
  ] as const) {
    it(`brings back the destination HOME's [Sends] showed when the file was saved: ${why}`, async () => {
      // As on the unit (URX44V, 2026-10-04).
      const shell = await mount({ id: "microsd.saveload" }, card);
      const store = shell.ctx.store;
      await store.set("setup.samplingFrequency", saved.rate);
      await store.set("ui.sendsTarget", saved.target);
      await store.set("ch.ch1.level", -10);
      await flush();
      action(shell, "Save as")?.click();
      await flush();
      await typeTitle(shell, "mine");

      await store.set("setup.samplingFrequency", over.rate);
      await store.set("ui.sendsTarget", over.target);
      await store.set("ch.ch1.level", 0);
      await store.set("sd.selectedFile", readCard(store).findIndex((e) => e.name === "mine.urxf"));
      await flush();
      action(shell, "Load")?.click();
      await okDialog(shell);
      await flush();
      expect(store.num("ch.ch1.level", 0), "the file is loaded").toBe(-10);
      expect([store.num("setup.samplingFrequency", 0), store.str("ui.sendsTarget", "")], "the rate and the destination it was saved with").toEqual([saved.rate, saved.target]);
    });
  }

  it("keeps what a settings file holds when it is renamed", async () => {
    const shell = await mount({ id: "microsd.saveload" }, card);
    const store = shell.ctx.store;
    await store.set("ch.ch1.level", -3);
    await flush();
    action(shell, "Save as")?.click();
    await flush();
    await typeTitle(shell, "mine");

    await store.set("ui.sdSaveTab", "Edit");
    await store.set("sd.selectedFile", 1);
    await flush();
    action(shell, "Rename")?.click();
    await flush();
    await typeTitle(shell, "yours");
    expect(names(shell), "under its new name, where the card now sorts it").toEqual(["Recordings", "take.wav", "yours.urxf"]);
    expect(cursorName(shell), "the cursor goes with it").toBe("yours.urxf");

    await store.set("ch.ch1.level", 5);
    await store.set("ui.sdSaveTab", "Save/\nLoad");
    await flush();
    action(shell, "Load")?.click();
    await okDialog(shell);
    await flush();
    expect(store.num("ch.ch1.level", 0), "the settings the file was saved with").toBe(-3);
  });

  it("sorts the card's names in one order, whatever language the browser runs in", async () => {
    const shell = await mount({ id: "microsd.saveload" });
    const store = shell.ctx.store;
    const sorted = async (...names: string[]): Promise<string[]> => {
      await writeCard(store, names.map((name) => ({ name, kind: "data", seconds: 0, tracks: 0, dir: "/" })));
      return readCard(store).map((e) => e.name);
    };
    const sortedFolders = async (...dirs: string[]): Promise<string[]> => {
      await writeCard(store, dirs.map((dir) => ({ name: "a.urxf", kind: "data", seconds: 0, tracks: 0, dir })));
      return readCard(store).map((e) => e.dir);
    };
    const own = String.prototype.localeCompare;
    // A comparison that names no language takes the one given here, as a browser running in it does.
    for (const language of [undefined, "lt", "da"]) {
      vi.spyOn(String.prototype, "localeCompare").mockImplementation(function (this: string, that: string, locales?: Intl.LocalesArgument, options?: Intl.CollatorOptions) {
        return own.call(this, that, locales ?? language, options);
      });
      expect([await sorted("Y", "J"), await sorted("Zz", "Aa"), await sorted("yours.urxf", "take.wav"), await sortedFolders("/Y/", "/J/")], language ?? "the language the tests run in").toEqual([
        ["J", "Y"],
        ["Aa", "Zz"],
        ["take.wav", "yours.urxf"],
        ["/J/", "/Y/"],
      ]);
      vi.restoreAllMocks();
    }
  });

  it("keeps apart what two settings files of one name in two folders hold", async () => {
    const shell = await mount({ id: "microsd.saveload" }, card);
    const store = shell.ctx.store;
    const saveAs = async (title: string): Promise<void> => {
      action(shell, "Save as")?.click();
      await flush();
      await typeTitle(shell, title);
    };
    const select = async (dir: string): Promise<void> => {
      await store.set("sd.path", dir);
      await store.set("sd.selectedFile", readCard(store).findIndex((e) => e.dir === dir && e.name === "mine.urxf"));
      await flush();
    };
    const load = async (dir: string): Promise<number> => {
      await store.set("ui.sdSaveTab", "Save/\nLoad");
      await store.set("ch.ch1.level", 0);
      await select(dir);
      action(shell, "Load")?.click();
      await flush();
      await flush();
      return store.num("ch.ch1.level", 99);
    };
    await store.set("ch.ch1.level", -12);
    await saveAs("mine");
    await store.set("sd.path", "/Recordings/");
    await store.set("ch.ch1.level", 5);
    await flush();
    await saveAs("mine");
    expect(readCard(store).filter((e) => e.name === "mine.urxf").map((e) => e.dir)).toEqual(["/", "/Recordings/"]);
    expect([await load("/"), await load("/Recordings/")], "each brings back what it was saved with").toEqual([-12, 5]);

    await store.set("ui.sdSaveTab", "Edit");
    await select("/Recordings/");
    action(shell, "Delete")?.click();
    await flush();
    await okDialog(shell);
    expect(readCard(store).filter((e) => e.name === "mine.urxf").map((e) => e.dir)).toEqual(["/"]);
    expect(await load("/"), "the file left in the root still holds its own").toBe(-12);
  });

  it("brings back what a settings file held where the browser kept it under the file's name alone", async () => {
    // A unit stored while a settings file's contents were kept under its name, whatever folder held it.
    const file = (dir: string): CardEntry => ({ name: "mine.urxf", kind: "data", seconds: 0, tracks: 0, stamp: "", dir });
    window.localStorage.setItem(
      "urx-lcd-sim.state",
      JSON.stringify({
        version: 1,
        model: "URX44V",
        values: {
          "sd.card": JSON.stringify([{ name: "Recordings", kind: "folder", seconds: 0, tracks: 0, stamp: "", dir: "/" }, file("/"), file("/Recordings/")]),
          "sd.file.mine.urxf": JSON.stringify({ "ch.ch1.level": -12 }),
        },
      }),
    );
    try {
      const model = unitById("URX44V");
      const store = new DeviceStore();
      await store.attach(new SimTransport(factoryState(model)));
      await restore(store, "URX44V", { token: null, model: null, unit: window.localStorage.getItem("urx-lcd-sim.state") });
      const shell = new Shell(buildRegistry(), store, model);
      shell.ctx.nav.push({ id: "microsd.saveload" });
      await flush();
      expect(store.has("sd.file.mine.urxf"), "the old place is not put back").toBe(false);
      for (const dir of ["/", "/Recordings/"]) {
        await store.set("ch.ch1.level", 0);
        await store.set("sd.path", dir);
        await store.set("sd.selectedFile", readCard(store).findIndex((e) => e.dir === dir && e.name === "mine.urxf"));
        await flush();
        action(shell, "Load")?.click();
        await flush();
        await flush();
        expect(store.num("ch.ch1.level", 99), dir).toBe(-12);
      }
    } finally {
      window.localStorage.removeItem("urx-lcd-sim.state");
    }
  });

  it("leaves nothing free once the card is full", async () => {
    const shell = await mount({ id: "microsd.saveload" }, [
      { name: "huge.wav", kind: "take", seconds: 10_000_000, tracks: 16, stamp: "", dir: "/" },
    ]);
    expect(freeBytes(shell.ctx.store)).toBe(0);
  });

  it("writes no new settings file onto a card without room for one, and writes over a settings file there with no room left", async () => {
    const shell = await mount({ id: "microsd.saveload" }, [{ name: "old.urxf", kind: "data", seconds: 0, tracks: 0, stamp: "", dir: "/", scenes: 0 }]);
    const store = shell.ctx.store;
    const size = entryBytes({ name: "x.urxf", kind: "data", seconds: 0, tracks: 0, dir: "/", scenes: 0 });
    const used = (): number => readCard(store).reduce((sum, e) => sum + entryBytes(e), 0);
    const leave = async (free: number): Promise<void> => {
      await store.set("sd.capacity", used() + free);
      await flush();
    };
    const saveAs = async (free: number, name: string): Promise<[string[], boolean, number]> => {
      await leave(free);
      action(shell, "Save as")?.click();
      await flush();
      await typeTitle(shell, name);
      return [names(shell), store.has(`sd.file./${name}.urxf`), freeBytes(store)];
    };
    expect(await saveAs(size - 1, "short"), "a byte short of a file").toEqual([["old.urxf"], false, size - 1]);
    expect(await saveAs(0, "full"), "nothing free").toEqual([["old.urxf"], false, 0]);
    expect(await saveAs(size, "just"), "the control: room for a file to the byte").toEqual([["just.urxf", "old.urxf"], true, 0]);
    expect(await saveAs(size + 1, "more"), "a byte over").toEqual([["just.urxf", "more.urxf", "old.urxf"], true, 1]);

    await leave(0);
    const held = (): string => store.str("sd.file./old.urxf", "");
    const before = held();
    await store.set("ch.ch1.level", -7);
    await store.set("sd.selectedFile", 2);
    await flush();
    action(shell, "Save")?.click();
    await flush();
    await okDialog(shell);
    expect([names(shell), held() !== before, freeBytes(store)], "[Save] over a settings file on a full card").toEqual([["just.urxf", "more.urxf", "old.urxf"], true, 0]);
    const saved = held();
    await store.set("ch.ch1.level", -9);
    await saveAs(0, "OLD");
    expect([names(shell), held() !== saved, freeBytes(store)], "[Save as] over it in other case").toEqual([["just.urxf", "more.urxf", "old.urxf"], true, 0]);
  });

  it("costs a settings file by the scenes stored when it is written", async () => {
    // URX44V, 2026-10-12: files the unit wrote measured 28,696 bytes with no stored scene, 50,668 with one and 72,640 with two.
    const shell = await mount({ id: "microsd.saveload" }, []);
    const store = shell.ctx.store;
    const saveAs = async (name: string): Promise<number> => {
      action(shell, "Save as")?.click();
      await flush();
      await typeTitle(shell, name);
      const entry = readCard(store).find((e) => e.name === `${name}.urxf`);
      return entry ? entryBytes(entry) : -1;
    };
    expect(await saveAs("none"), "no scene stored").toBe(28_696);
    await store.set("scene.Standard.1.title", "one");
    await flush();
    expect(await saveAs("one"), "one scene stored").toBe(50_668);
    await store.set("scene.Standard.5.title", "two");
    await flush();
    expect(await saveAs("two"), "two scenes stored").toBe(72_640);
    expect(entryBytes({ name: "old.urxf", kind: "data", seconds: 0, tracks: 0, dir: "/" }), "a file that carries no count").toBe(50_668);
  });

  it("writes over a settings file only where the card holds what it grows by, by every way of writing over it", async () => {
    const grown = entryBytes({ name: "x.urxf", kind: "data", seconds: 0, tracks: 0, dir: "/", scenes: 1 });
    const growth = grown - entryBytes({ name: "x.urxf", kind: "data", seconds: 0, tracks: 0, dir: "/", scenes: 0 });
    const ways: [string, (shell: Shell) => Promise<void>][] = [
      ["Save", async (shell) => {
        action(shell, "Save")?.click();
        await flush();
        await okDialog(shell);
      }],
      ["Save as, the same name", async (shell) => {
        action(shell, "Save as")?.click();
        await flush();
        await typeTitle(shell, "cfg");
        await okDialog(shell);
      }],
      ["Save as, the name in other case", async (shell) => {
        action(shell, "Save as")?.click();
        await flush();
        await typeTitle(shell, "CFG");
      }],
    ];
    for (const [way, write] of ways) {
      for (const spare of [-1, 0, 1]) {
        const shell = await mount({ id: "microsd.saveload" }, [{ name: "cfg.urxf", kind: "data", seconds: 0, tracks: 0, stamp: "", dir: "/", scenes: 0 }]);
        const store = shell.ctx.store;
        await store.set("sd.capacity", readCard(store).reduce((sum, e) => sum + entryBytes(e), 0) + growth + spare);
        await store.set("sd.selectedFile", 0);
        await store.set("scene.Standard.1.title", "one");
        await flush();
        const held = store.str("sd.file./cfg.urxf", "");
        await write(shell);
        const [entry] = readCard(store);
        const label = `${way}, ${spare} byte(s) to spare`;
        if (spare < 0) {
          expect([entry?.scenes, store.str("sd.file./cfg.urxf", "") === held, freeBytes(store)], `${label}: nothing written`).toEqual([0, true, growth - 1]);
        } else {
          expect([entry?.scenes, store.str("sd.file./cfg.urxf", "") === held, freeBytes(store)], `${label}: written`).toEqual([1, false, spare]);
        }
        expect(roomSeconds(store, 48_000, 2), `${label}: the recorder's time from what is left`).toBe(Math.floor(freeBytes(store) / (48_000 * 3 * 2)));
      }
    }

    for (const [kind, held] of [["the same size", 0], ["shrinking", 1], ["a file that carries no count", undefined]] as const) {
      const shell = await mount({ id: "microsd.saveload" }, [{ name: "cfg.urxf", kind: "data", seconds: 0, tracks: 0, stamp: "", dir: "/", ...(held === undefined ? {} : { scenes: held }) }]);
      const store = shell.ctx.store;
      await store.set("sd.capacity", readCard(store).reduce((sum, e) => sum + entryBytes(e), 0));
      await store.set("sd.selectedFile", 0);
      await flush();
      await ways[0]?.[1](shell);
      expect([readCard(store)[0]?.scenes, freeBytes(store)], `${kind} on a full card`).toEqual([0, held === 0 ? 0 : growth]);
    }
  });

  it("leaves Save and Load out of reach until a settings file is under the cursor", async () => {
    const shell = await mount({ id: "microsd.saveload" }, card);
    const reach = (): boolean[] =>
      ["Save", "Save as", "Load"].map((l) => action(shell, l)?.classList.contains("is-disabled") === false);
    await shell.ctx.store.set("sd.selectedFile", 1);
    await flush();
    expect(reach(), "a take is not a settings file").toEqual([false, true, false]);
    await writeCard(shell.ctx.store, [...card, { name: "a.urxf", kind: "data", seconds: 0, tracks: 0, stamp: "", dir: "/" }]);
    await shell.ctx.store.set("sd.selectedFile", 1);
    await flush();
    expect(reach(), "the settings file the card sorts first").toEqual([true, true, true]);
  });

  it("leaves the card with nothing on it after a format", async () => {
    const shell = await mount({ id: "microsd.saveload" }, card);
    // The browser is open on /Recordings/ with the cursor on the file saved there.
    await shell.ctx.store.set("sd.path", "/Recordings/");
    action(shell, "Save as")?.click();
    await flush();
    await typeTitle(shell, "mine");
    await shell.ctx.store.set("sd.selectedFile", 2);
    expect(names(shell), "the card before the format").toEqual(["Recordings", "take.wav", "mine.urxf"]);
    shell.ctx.nav.back();
    shell.ctx.nav.push({ id: "microsd.tools" });
    await flush();
    const free = freeBytes(shell.ctx.store);
    shell.root.querySelector<HTMLElement>(".tools-screen .btn")?.click();
    await flush();
    await typeTitle(shell, "blank");
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
    try {
      [...shell.root.querySelectorAll<HTMLElement>(".dialog-actions .btn")].find((b) => b.textContent === "OK")?.click();
      for (let i = 0; i < 5; i++) await Promise.resolve();
      // The unit holds a modal up while it formats, and the card is as it was until it is done.
      expect(shell.root.querySelector(".dialog-text")?.textContent).toBe("Formatting in progress...");
      expect(shell.root.querySelector(".dialog-spinner"), "it waits on a ring").not.toBeNull();
      vi.advanceTimersByTime(1);
      expect(names(shell), "nothing gone while it runs").not.toEqual([]);
      vi.advanceTimersByTime(60_000);
    } finally {
      vi.useRealTimers();
    }
    await flush();
    expect(shell.root.querySelector(".dialog-overlay"), "the modal takes itself down").toBeNull();
    expect(shell.ctx.nav.current.id, "back on the Format screen").toBe("microsd.tools");
    expect(names(shell)).toEqual([]);
    expect([shell.ctx.store.str("sd.path", ""), shell.ctx.store.num("sd.selectedFile", -1)], "the browser back at the root with the cursor at the top").toEqual(["/", 0]);
    expect(shell.ctx.store.str("sd.cardName", ""), "under the label typed").toBe("blank");
    expect(shell.root.querySelector(".tools-free")?.textContent).toBe("blank\n116.4GB Free");
    expect(freeBytes(shell.ctx.store), "and the room the takes held back").toBeGreaterThan(free);
    const held = shell.ctx.store.paths().filter((path) => path.startsWith("sd.file.") && shell.ctx.store.str(path, "") !== "");
    expect(held, "nothing of what the files held is left behind").toEqual([]);
  });

  it("asks for the volume label on the keyboard sheet, with the card's name in the field, and warns after [OK]", async () => {
    const shell = await mount({ id: "microsd.tools" }, card);
    const before = names(shell);
    const format = async (): Promise<void> => {
      shell.root.querySelector<HTMLElement>(".tools-screen .btn")?.click();
      await flush();
    };
    await format();
    expect(shell.root.querySelector(".dialog-overlay"), "nothing asked before the label").toBeNull();
    expect(shell.ctx.nav.current.id).toBe("microsd.name");
    expect(shell.root.querySelector(".pick-dialog-title")?.textContent).toBe("Volume Label");
    expect(shell.root.querySelector(".title-text")?.textContent).toBe("test");

    shell.root.querySelector<HTMLElement>(".pick-dialog-cancel")?.click();
    await flush();
    expect([shell.ctx.nav.current.id, names(shell)], "[Cancel] formats nothing").toEqual(["microsd.tools", before]);

    await format();
    shell.root.querySelector<HTMLElement>(".pick-dialog-ok")?.click();
    await flush();
    // The unit's words and line breaks, in the dialog that warns.
    expect(shell.ctx.nav.current.id, "the warning stands over the Format screen").toBe("microsd.tools");
    expect(shell.root.querySelector(".dialog.is-caution .dialog-text")?.textContent).toBe(
      "Formatting will erase ALL data on this card.\nFormatting time depends on card capacity.\n(Approx. 3 minutes for 128GB)",
    );
    expect(shell.root.querySelector(".dialog.is-caution .dialog-mark svg")?.getAttribute("class")).toBe("icon-caution");
    expect([...shell.root.querySelectorAll(".dialog-actions .btn")].map((b) => b.textContent)).toEqual(["Cancel", "OK"]);
    [...shell.root.querySelectorAll<HTMLElement>(".dialog-actions .btn")].find((b) => b.textContent === "Cancel")?.click();
    await flush();
    expect([shell.ctx.nav.current.id, names(shell)], "[Cancel] on the warning formats nothing").toEqual(["microsd.tools", before]);

    // The other sheets the card screens open carry no heading.
    shell.ctx.nav.push({ id: "microsd.saveload" });
    await flush();
    action(shell, "Save as")?.click();
    await flush();
    expect(shell.root.querySelector(".pick-dialog-ok"), "the sheet is open").not.toBeNull();
    expect(shell.root.querySelector(".pick-dialog-title")).toBeNull();
  });

  it("names the sheet's field by what it takes: the volume label, a name on the card, or a scene's title", async () => {
    const shell = await mount({ id: "microsd.tools" }, card);
    /** The name assistive technology reads for the sheet's field: the nodes it is labelled by, or its label. */
    const fieldName = (): string => {
      const field = shell.root.querySelector(".title-field");
      const by = field?.getAttribute("aria-labelledby");
      if (by) return by.split(" ").map((id) => shell.root.querySelector(`#${id}`)?.textContent ?? `<missing ${id}>`).join(" ");
      return field?.getAttribute("aria-label") ?? "";
    };
    shell.root.querySelector<HTMLElement>(".tools-screen .btn")?.click();
    await flush();
    expect(fieldName(), "under the sheet's heading").toBe("Volume Label");
    [...shell.root.querySelectorAll<HTMLElement>(".title-key")].find((k) => k.textContent === "a")?.click();
    await flush();
    expect(fieldName(), "and still once a key has drawn the sheet again").toBe("Volume Label");
    shell.root.querySelector<HTMLElement>(".pick-dialog-cancel")?.click();
    await flush();

    shell.ctx.nav.push({ id: "microsd.saveload" });
    await flush();
    const opened: string[] = [];
    for (const [tab, label] of [["Save/\nLoad", "Save as"],["Edit", "Rename"], ["Edit", "New folder"]] as const) {
      await shell.ctx.store.set("ui.sdSaveTab", tab);
      await shell.ctx.store.set("sd.selectedFile", 1);
      await flush();
      action(shell, label)?.click();
      await flush();
      opened.push(`${label}: ${shell.ctx.nav.current.id} ${fieldName()}`);
      shell.root.querySelector<HTMLElement>(".pick-dialog-cancel")?.click();
      await flush();
    }
    expect(opened, "a name on the card").toEqual(["Save as: microsd.name Name", "Rename: microsd.name Name", "New folder: microsd.name Name"]);

    openTitleEntry(shell.ctx, "scene.a.1.title", "");
    await flush();
    expect([shell.ctx.nav.current.id, fieldName()], "a scene's title").toEqual(["scene.title", "Title"]);
  });

  it("takes eleven characters at most for the volume label, where [Save as] takes fourteen and does not go on empty", async () => {
    const shell = await mount({ id: "microsd.tools" }, card);
    const typed = (): string => shell.root.querySelector(".title-text")?.textContent ?? "";
    const type = async (times: number): Promise<void> => {
      shell.root.querySelector<HTMLElement>(".title-clear")?.click();
      await flush();
      for (let i = 0; i < times; i++) {
        [...shell.root.querySelectorAll<HTMLElement>(".title-key")].find((k) => k.textContent === "a")?.click();
        await flush();
      }
    };
    shell.root.querySelector<HTMLElement>(".tools-screen .btn")?.click();
    await flush();
    await type(12);
    expect(typed()).toBe("a".repeat(11));

    shell.root.querySelector<HTMLElement>(".pick-dialog-cancel")?.click();
    await flush();
    shell.ctx.nav.push({ id: "microsd.saveload" });
    await flush();
    action(shell, "Save as")?.click();
    await flush();
    await type(15);
    expect(typed()).toBe("a".repeat(14));
    // Nor does it go on empty, as the volume label does.
    shell.root.querySelector<HTMLElement>(".title-clear")?.click();
    await flush();
    shell.root.querySelector<HTMLElement>(".pick-dialog-ok")?.click();
    await flush();
    expect(shell.ctx.nav.current.id, "[OK] on an empty field does nothing").toBe("microsd.name");
  });

  describe("the name sheet a card screen opens", () => {
    const tapKey = async (shell: Shell, face: string): Promise<void> => {
      [...shell.root.querySelectorAll<HTMLElement>(".title-key")].find((k) => k.textContent === face || k.getAttribute("aria-label") === face)?.click();
      await flush();
    };
    const field = (shell: Shell): [string, string | null] => [
      shell.root.querySelector(".title-text")?.textContent ?? "",
      shell.root.querySelector(".title-suffix")?.textContent ?? null,
    ];
    const draft = async (shell: Shell, text: string): Promise<void> => {
      await shell.ctx.store.set("ui.titleEntry.text", text);
      await shell.ctx.store.set("ui.titleEntry.cursor", text.length);
      await flush();
    };

    it("opens a take the recorder named on its name alone, the extension beside the field, and puts the extension back on [OK]", async () => {
      const take: CardEntry = { name: "20261001_123456.wav", kind: "take", seconds: 10, tracks: 2, stamp: "", dir: "/" };
      const shell = await mount({ id: "microsd.recorder" }, [take]);
      await shell.ctx.store.set("ui.sdTab", "Edit");
      await shell.ctx.store.set("sd.selectedFile", 0);
      await flush();
      action(shell, "Rename")?.click();
      await flush();
      expect(field(shell)).toEqual(["20261001_123456", ".wav"]);
      // One digit retyped.
      await tapKey(shell, "Backspace");
      await tapKey(shell, "123");
      await tapKey(shell, "7");
      expect(field(shell)).toEqual(["20261001_123457", ".wav"]);
      shell.root.querySelector<HTMLElement>(".pick-dialog-ok")?.click();
      await flush();
      expect(names(shell)).toEqual(["20261001_123457.wav"]);
    });

    it("writes a settings file under fourteen characters at most, `.urxf` standing beside the field", async () => {
      const shell = await mount({ id: "microsd.saveload" }, []);
      action(shell, "Save as")?.click();
      await flush();
      expect(field(shell), "opened empty").toEqual(["", ".urxf"]);
      await draft(shell, "a".repeat(13));
      await tapKey(shell, "b");
      await tapKey(shell, "c");
      expect(field(shell), "the fifteenth key changes nothing").toEqual([`${"a".repeat(13)}b`, ".urxf"]);
      shell.root.querySelector<HTMLElement>(".pick-dialog-ok")?.click();
      await flush();
      expect(names(shell)).toEqual([`${"a".repeat(13)}b.urxf`]);
    });

    it("takes 255 characters for a name with its extension on [Rename], and 255 for a folder on [New folder]", async () => {
      const file = (name: string, kind: CardEntry["kind"]): CardEntry => ({ name, kind, seconds: 0, tracks: kind === "take" ? 2 : 0, stamp: "", dir: "/" });
      const shell = await mount({ id: "microsd.saveload" }, [file("mine.urxf", "data"), file("take.wav", "take")]);
      await shell.ctx.store.set("ui.sdSaveTab", "Edit");
      const typedTo = async (open: () => Promise<void>, length: number): Promise<number> => {
        await open();
        await draft(shell, "a".repeat(length - 1));
        await tapKey(shell, "b");
        await tapKey(shell, "c");
        const text = field(shell)[0];
        shell.root.querySelector<HTMLElement>(".pick-dialog-cancel")?.click();
        await flush();
        return text.endsWith("b") ? text.length : -1;
      };
      const rename = (row: number) => async (): Promise<void> => {
        await shell.ctx.store.set("sd.selectedFile", row);
        await flush();
        action(shell, "Rename")?.click();
        await flush();
      };
      const newFolder = async (): Promise<void> => {
        action(shell, "New folder")?.click();
        await flush();
      };
      expect([await typedTo(rename(0), 250), await typedTo(rename(1), 251), await typedTo(newFolder, 255)], ".urxf, .wav, a folder").toEqual([250, 251, 255]);
      await newFolder();
      expect(field(shell), "a folder carries no extension").toEqual(["", null]);
    });

    it("lays out the card's own number and symbol keys, and takes from a browser's keyboard only what they type", async () => {
      const shell = await mount({ id: "microsd.saveload" }, []);
      action(shell, "Save as")?.click();
      await flush();
      const faces = (): string[] => [...shell.root.querySelectorAll(".title-key")].map((k) => k.textContent ?? "");
      const placed = (face: string): string =>
        [...shell.root.querySelectorAll<HTMLElement>(".title-key")].find((k) => k.textContent === face)?.style.gridColumn ?? "";
      await tapKey(shell, "123");
      expect(faces().slice(0, 10).join("")).toBe("1234567890");
      expect(faces().slice(10, 15).join("")).toBe("-;()&");
      expect(faces().slice(15, 21), "#+-, four marks and backspace").toEqual(["#+-", ...".,!'", ""]);
      expect(faces()[21]).toBe("ABC");
      expect([placed("-"), placed(",")], "the shorter rows centred, as the title's rows stand").toEqual(["11 / span 4", "15 / span 4"]);
      await tapKey(shell, "#+-");
      expect(faces().slice(0, 9).join("")).toBe("[]{}#%^+=");
      expect(faces().slice(9, 12).join("")).toBe("_~$");
      expect(faces().slice(12, 18), "123, four marks and backspace").toEqual(["123", ...".,!'", ""]);
      expect([placed("["), placed("_")]).toEqual(["3 / span 4", "15 / span 4"]);

      for (const key of ["/", ":", "*", "?", "\"", "<", ">", "|", "\\", "-"]) {
        shell.root.querySelector<HTMLElement>(".title-field")?.dispatchEvent(new KeyboardEvent("keydown", { key, bubbles: true, cancelable: true }));
        await flush();
      }
      expect(field(shell)[0], "the marks the card's keys do not carry are left alone").toBe("-");
    });
  });

  it("formats with the volume label left empty, under the name Untitled", async () => {
    const shell = await mount({ id: "microsd.tools" }, card);
    shell.root.querySelector<HTMLElement>(".tools-screen .btn")?.click();
    await flush();
    shell.root.querySelector<HTMLElement>(".title-clear")?.click();
    await flush();
    shell.root.querySelector<HTMLElement>(".pick-dialog-ok")?.click();
    await flush();
    expect(shell.root.querySelector(".dialog.is-caution"), "[OK] on an empty field goes on to the warning").not.toBeNull();
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
    try {
      [...shell.root.querySelectorAll<HTMLElement>(".dialog-actions .btn")].find((b) => b.textContent === "OK")?.click();
      vi.advanceTimersByTime(60_000);
    } finally {
      vi.useRealTimers();
    }
    await flush();
    expect(names(shell)).toEqual([]);
    // A card formatted with no label is read as Untitled, and Format offers that name next time.
    expect(shell.ctx.store.str("sd.cardName", "")).toBe("Untitled");
    shell.root.querySelector<HTMLElement>(".tools-screen .btn")?.click();
    await flush();
    expect(shell.root.querySelector(".title-text")?.textContent).toBe("Untitled");
  });

  it("drops a format that is still running once the card goes, leaving the card as it was", async () => {
    const shell = await mount({ id: "home" }, card);
    shell.ctx.nav.openTop({ id: "microsd" });
    shell.ctx.nav.push({ id: "microsd.tools" });
    await flush();
    const before = names(shell);
    shell.root.querySelector<HTMLElement>(".tools-screen .btn")?.click();
    await flush();
    shell.root.querySelector<HTMLElement>(".pick-dialog-ok")?.click();
    await flush();
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
    try {
      [...shell.root.querySelectorAll<HTMLElement>(".dialog-actions .btn")].find((b) => b.textContent === "OK")?.click();
      expect(shell.root.querySelector(".dialog-text")?.textContent).toBe("Formatting in progress...");
      await shell.ctx.store.set("sd.mounted", false);
      for (let i = 0; i < 5; i++) await Promise.resolve();
      vi.advanceTimersByTime(60_000);
    } finally {
      vi.useRealTimers();
    }
    await flush();
    expect(shell.ctx.nav.current.id).toBe("microsd");
    expect(names(shell)).toEqual(before);
  });

  it("holds the screen out of reach while Format runs, so nothing under the modal can leave it", async () => {
    const shell = await mount({ id: "home" }, card);
    shell.ctx.nav.openTop({ id: "microsd" });
    shell.ctx.nav.push({ id: "microsd.tools" });
    await flush();
    shell.root.querySelector<HTMLElement>(".tools-screen .btn")?.click();
    await flush();
    shell.root.querySelector<HTMLElement>(".pick-dialog-ok")?.click();
    await flush();
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
    try {
      [...shell.root.querySelectorAll<HTMLElement>(".dialog-actions .btn")].find((b) => b.textContent === "OK")?.click();
      for (let i = 0; i < 5; i++) await Promise.resolve();
      expect(shell.root.querySelector(".dialog-text")?.textContent).toBe("Formatting in progress...");
      const controls = [...shell.root.querySelectorAll<HTMLElement>(".toolbar button, .side button, .main button")];
      expect(controls.map((n) => n.getAttribute("aria-label") ?? n.textContent), "the toolbar's way out is under it").toEqual(
        expect.arrayContaining(["Back", "HOME", "Format microSD"]),
      );
      expect(controls.filter((n) => !n.closest("[inert]")).map((n) => n.getAttribute("aria-label") ?? n.textContent), "and none of them answers").toEqual([]);
      vi.advanceTimersByTime(60_000);
    } finally {
      vi.useRealTimers();
    }
    await flush();
    expect(names(shell), "the format went through").toEqual([]);
    expect(shell.root.querySelectorAll("[inert]").length, "and the screen is back once the modal is down").toBe(0);
  });

  it("names the card and what it has left", async () => {
    const shell = await mount({ id: "microsd.tools" }, card);
    expect(shell.root.querySelector(".tools-free")?.textContent).toBe("test\n116.4GB Free");
  });
});
