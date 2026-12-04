import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { BindingTable, scaledCodec } from "../device/binding";
import { BridgeTransport, type DeviceLink } from "../device/bridge-transport";
import type { ParamPath, ParamValue } from "../device/path";
import { DeviceStore } from "../device/store";
import { SimTransport } from "../device/sim-transport";
import type { DeviceTransport } from "../device/transport";
import { factoryState } from "../model/defaults";
import type { CardEntry } from "../model/card";
import { filePath, writeCard } from "../model/card";
import { captureScene } from "../model/scene-state";
import { captureSettings } from "../model/settings-file";
import type { ModelId } from "../model/types";
import { unitById } from "../model/units";
import { toJson } from "../device/value-json";
import { type FakeIndexedDb, fakeIndexedDb } from "./fake-indexeddb";
import {
  type From,
  type Keeper,
  type Kept,
  modelOf,
  openKeeper,
  openKept,
  persisted,
  readUnit,
  restore,
  type Saving,
  snapshot,
  startSaving,
} from "./persist";

// The unit comes back as it was left, and what it was doing does not.

const MODEL = "URX44V";

/** A timer of the page's own, which a test's fake timers leave alone. */
const later = globalThis.setTimeout.bind(globalThis);

async function unit(model: ModelId = MODEL): Promise<DeviceStore> {
  const store = new DeviceStore();
  await store.attach(new SimTransport(factoryState(unitById(model))));
  return store;
}

/** The browser's IndexedDB, fresh for each test and shared by the tabs it starts. */
let idb: FakeIndexedDb;
let keeper: Keeper;
/** The savings a test started, stopped after it. */
let started: Saving[] = [];

beforeEach(() => {
  idb = fakeIndexedDb();
  keeper = openKeeper(idb.factory) as Keeper;
});

afterEach(() => {
  for (const saving of started) saving.stop();
  started = [];
  window.localStorage.clear();
  vi.useRealTimers();
});

/** Runs what the browser has to run, and lets a tab hear what another told it. */
async function settle(): Promise<void> {
  await idb.idle();
  await new Promise((resolve) => later(resolve, 5));
  await idb.idle();
}

/** The values the browser holds for `model`. */
async function stored(model: string = MODEL): Promise<Record<string, unknown> | null> {
  return readUnit(await keeper.read(), model);
}

/** A tab's saving, how many times it was told another tab stored the unit, and whether the browser took each write. */
interface Tab {
  saving: Saving;
  told: () => number;
  took: boolean[];
}

/** A tab started on what the browser holds now, as the page starts one. */
async function start(store: DeviceStore, model: string = MODEL, from: Partial<From> = {}, delayMs = 10): Promise<Tab> {
  const { kept } = await openKept(keeper);
  let told = 0;
  const took: boolean[] = [];
  const saving = startSaving(store, model, delayMs, (k) => took.push(k), () => told++, { keeper, kept, ...from });
  started.push(saving);
  return { saving, told: () => told, took };
}

/** Bring back into `store` what the next start brings back for `model`. */
async function bring(store: DeviceStore, model: ModelId = MODEL): Promise<void> {
  await restore(store, model, (await openKept(keeper)).kept);
}

/** How many times the unit has been written out as text since `JSON.stringify` was spied on. */
function unitTexts(stringify: { mock: { calls: unknown[][] } }): number {
  return stringify.mock.calls.filter(([value]) => typeof value === "object" && value !== null && "values" in value && "version" in value).length;
}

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

describe("what a reload carries over", () => {
  it("leaves out what the unit was doing at that moment", () => {
    for (const path of ["ch.ch1.level", "setup.brightness", "sd.card", "ui.selectedStrip", "ui.eqBand", "scene.Standard.1.state"]) {
      expect(persisted(path), path).toBe(true);
    }
    for (const path of ["sd.rec", "sd.playing", "sd.playSeconds", "sd.playingFile", "ui.titleEntry.text", "ui.dateTimeDraft.hour"]) {
      expect(persisted(path), path).toBe(false);
    }
  });

  it("leaves out the result of a card test, as a unit switched off does", async () => {
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
    const store = await unit();
    const { saving } = await start(store);
    await store.set("ui.sdToolsTab", "Test");
    await store.set("sd.tested", true);
    vi.advanceTimersByTime(20);
    await settle();
    saving.stop();

    const next = await unit();
    await bring(next);
    expect([next.str("ui.sdToolsTab", ""), next.bool("sd.tested", false)], "the tab back, and no result on it").toEqual(["Test", false]);
  });

  it("brings the values back on the next start", async () => {
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
    const store = await unit();
    const { saving } = await start(store);
    await store.set("ch.ch1.level", -9);
    await store.set("ch.ch1.name", "Kick");
    await store.set("setup.brightness", 3);
    await store.set("sd.rec", "recording");
    vi.advanceTimersByTime(20);
    await settle();
    saving.stop();

    const next = await unit();
    expect(next.num("ch.ch1.level", 0), "before it is restored, the unit as it ships").not.toBe(-9);
    await bring(next);
    expect([next.num("ch.ch1.level", 0), next.str("ch.ch1.name", ""), next.num("setup.brightness", 0)]).toEqual([-9, "Kick", 3]);
    expect(next.str("sd.rec", "idle"), "the recorder comes back stopped").toBe("idle");
  });

  it("brings back what each settings file on the card holds", async () => {
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
    const store = await unit();
    const { saving } = await start(store);
    const files: CardEntry[] = ["/", "/Recordings/"].map((dir) => ({ name: "mine.urxf", kind: "data", seconds: 0, tracks: 0, stamp: "", dir }));
    await writeCard(store, [{ name: "Recordings", kind: "folder", seconds: 0, tracks: 0, stamp: "", dir: "/" }, ...files]);
    for (const file of files) await store.set(filePath(file), `held in ${file.dir}`);
    vi.advanceTimersByTime(20);
    await settle();
    saving.stop();

    const next = await unit();
    await bring(next);
    expect(files.map((file) => next.str(filePath(file), ""))).toEqual(["held in /", "held in /Recordings/"]);
  });

  it("brings back a settings file whose text opens as JSON and is not, as the text it holds", async () => {
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
    const store = await unit();
    const { saving } = await start(store);
    const file: CardEntry = { name: "mine.urxf", kind: "data", seconds: 0, tracks: 0, stamp: "", dir: "/" };
    await writeCard(store, [file]);
    await store.set(filePath(file), "{ not JSON");
    vi.advanceTimersByTime(20);
    await settle();
    saving.stop();

    const next = await unit();
    await bring(next);
    expect(next.str(filePath(file), "")).toBe("{ not JSON");
  });

  it("brings back a ratio left at the top of its travel", async () => {
    // The SSMCS Ratio's last stop is infinite, which JSON has no number for.
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
    const store = await unit();
    const { saving } = await start(store);
    await store.set("ch.ch1.ssmcs.comp.ratio", Number.POSITIVE_INFINITY);
    await store.set("ch.ch2.ssmcs.comp.ratio", 40);
    vi.advanceTimersByTime(20);
    await settle();
    saving.stop();

    const next = await unit();
    await bring(next);
    expect([next.num("ch.ch1.ssmcs.comp.ratio", 0), next.num("ch.ch2.ssmcs.comp.ratio", 0)]).toEqual([Number.POSITIVE_INFINITY, 40]);
  });

  it("leaves out what the unit is doing even where it was stored", async () => {
    // A unit stored by a version that kept more than this one does.
    window.localStorage.setItem(
      "urx-lcd-sim.state",
      JSON.stringify({ version: 1, model: MODEL, values: { "ch.ch1.level": -4, "sd.playing": true, "sd.rec": "recording" } }),
    );
    const store = await unit();
    await bring(store);
    expect(store.num("ch.ch1.level", 0), "the mixer comes back").toBe(-4);
    expect([store.bool("sd.playing", false), store.str("sd.rec", "idle")], "and it is doing nothing").toEqual([false, "idle"]);
  });

  it("brings a [SAFE] kept apart from [Clip Safe] back as Clip Safe", async () => {
    // A unit stored while the channel view's [SAFE] held a value of its own.
    window.localStorage.setItem(
      "urx-lcd-sim.state",
      JSON.stringify({ version: 1, model: MODEL, values: { "ch.ch1.safe": true, "ch.ch1.clipSafe": false, "ch.ch2.safe": false } }),
    );
    const store = await unit();
    await bring(store);
    expect([store.bool("ch.ch1.clipSafe", false), store.bool("ch.ch2.clipSafe", true)]).toEqual([true, false]);
    expect(store.has("ch.ch1.safe"), "the old name is not put back").toBe(false);
  });

  it("leaves out what a stored unit holds and the unit does not, and brings back the rest", async () => {
    // A unit stored while every send into STEREO kept a level, FX 1 an EQ and STREAMING a fader.
    const unheld = ["ch.ch1.send.bus.stereo.level", "ch.ch1.send.fx1.balance", "ch.fx1.eq.low.gain", "ch.bus.stream.level", "ch.bus.stream.insFx.on", "ch.ch2.balance"];
    window.localStorage.setItem(
      "urx-lcd-sim.state",
      JSON.stringify({ version: 1, model: MODEL, values: { ...Object.fromEntries(unheld.map((p) => [p, 5])), "ch.ch1.level": -4, "ch.ch1.send.fx1.level": -12 } }),
    );
    const store = await unit();
    await bring(store);
    expect(unheld.filter((p) => store.has(p))).toEqual([]);
    expect([store.num("ch.ch1.level", 0), store.num("ch.ch1.send.fx1.level", 0)], "the rest comes back").toEqual([-4, -12]);
  });

  it("leaves LINE OUT's patch out of a URX22 stored with one", async () => {
    window.localStorage.setItem("urx-lcd-sim.state", JSON.stringify({ version: 1, model: "URX22", values: { "setup.outputPatch.lineOut": "MIX 2", "setup.outputPatch.mainOut": "MIX 2" } }));
    const store = await unit("URX22");
    await bring(store, "URX22");
    expect([store.has("setup.outputPatch.lineOut"), store.str("setup.outputPatch.mainOut", "")]).toEqual([false, "MIX 2"]);
  });

  it("brings the sends into a bus on Pan Link back where their sources are, and a FIXED bus off Pan Link", async () => {
    // A unit stored while Pan Link left each send's own placing where it was.
    window.localStorage.setItem(
      "urx-lcd-sim.state",
      JSON.stringify({
        version: 1,
        model: MODEL,
        values: {
          "ch.bus.mix1.panLink": true, "ch.ch1.pan": -40, "ch.ch1.send.bus.mix1.balance": 21, "ch.ch1.send.bus.mix2.balance": 21,
          "ch.bus.mix2.busType": "FIXED", "ch.bus.mix2.panLink": true,
        },
      }),
    );
    const store = await unit();
    await bring(store);
    expect(
      [store.num("ch.ch1.send.bus.mix1.balance", 0), store.num("ch.ch1.send.bus.mix2.balance", 0)],
      "MIX 1 is on Pan Link and MIX 2, a FIXED bus, is not",
    ).toEqual([-40, 21]);
    expect(store.bool("ch.bus.mix2.panLink", true), "and a FIXED bus comes back with Pan Link off").toBe(false);
  });

  it("brings an amp's type written as its name back at the place on its knob that reads it", async () => {
    // A unit stored while Type and Amp Type were lists held by name.
    window.localStorage.setItem(
      "urx-lcd-sim.state",
      JSON.stringify({
        version: 1,
        model: MODEL,
        values: {
          "ch.ch1.insFx.effect": "Lead", "ch.ch1.insFx.type": "Low",
          "ch.ch2.insFx.effect": "Drive", "ch.ch2.insFx.ampType": "Modern1",
          "ch.ch3.insFx.effect": "Crunch", "ch.ch3.insFx.type": "Loud",
        },
      }),
    );
    const store = await unit();
    await bring(store);
    expect([store.get("ch.ch1.insFx.type", ""), store.get("ch.ch2.insFx.ampType", "")]).toEqual([1, 4]);
    expect(store.has("ch.ch3.insFx.type"), "a name the amp does not have is not put back").toBe(false);
  });

  it("leaves a clock that stood still behind, and keeps a clock that was set", async () => {
    // A unit stored while the clock was kept as parts that did not run.
    window.localStorage.setItem(
      "urx-lcd-sim.state",
      JSON.stringify({ version: 1, model: MODEL, values: { "setup.dateTime.year": 2020, "setup.dateTime.hour": 9, "setup.dateTime.offsetMs": 3_600_000 } }),
    );
    const store = await unit();
    await bring(store);
    expect([store.has("setup.dateTime.year"), store.has("setup.dateTime.hour")], "the old parts are not put back").toEqual([false, false]);
    expect(store.num("setup.dateTime.offsetMs", 0), "how far the clock was set apart comes back").toBe(3_600_000);
  });

  it("brings back a recorder the stored frequency cannot hold at the count it can", async () => {
    // A unit stored before the recorder followed the frequency: 16 tracks at 192 kHz.
    window.localStorage.setItem(
      "urx-lcd-sim.state",
      JSON.stringify({ version: 1, model: MODEL, values: { "setup.samplingFrequency": 192000, "sd.trackCount": 16 } }),
    );
    const store = await unit();
    await bring(store);
    await Promise.resolve();
    expect(store.num("sd.trackCount", 0)).toBe(2);
  });

  it("moves HOME's [Sends] off FX 2 on a unit stored at a rate that puts FX 2 out of reach, on each model", async () => {
    // A unit an earlier version stored with [Sends] on FX 2 at the rate it ran at.
    const seen: Record<string, string> = {};
    const want: Record<string, string> = {};
    for (const model of ["URX22", "URX44", "URX44V"] as const) {
      for (const rate of [96000, 176400, 192000]) {
        window.localStorage.setItem("urx-lcd-sim.state", JSON.stringify({ version: 1, model, values: { "setup.samplingFrequency": rate, "ui.sendsTarget": "FX2" } }));
        const store = await unit(model);
        await bring(store, model);
        seen[`${model} ${rate}`] = `${store.num("setup.samplingFrequency", 0)} ${store.str("ui.sendsTarget", "")}`;
        want[`${model} ${rate}`] = `${rate} ${rate > 96000 ? "FX1" : "FX2"}`;
      }
    }
    expect(seen).toEqual(want);
  });

  it("brings Pitch Fix back as its MIDI Control leaves it, and a Custom keyboard under Setting as it was", async () => {
    window.localStorage.setItem("urx-lcd-sim.state", JSON.stringify({ version: 1, model: MODEL, values: Object.fromEntries(PITCH_OLD) }));
    const store = await unit();
    await bring(store);
    expect(pitchRead((p) => store.str(p, ""), (p) => store.bool(p, true))).toEqual(PITCH_PUT_BACK);
  });

  it("brings Pitch Fix stored under Setting with no Scale back off the Chromatic keyboard it ships on", async () => {
    window.localStorage.setItem("urx-lcd-sim.state", JSON.stringify({ version: 1, model: MODEL, values: { "ch.ch1.insFx.midiControl": "Setting" } }));
    const store = await unit();
    await bring(store);
    expect(pitchRead((p) => store.str(p, ""), (p) => store.bool(p, true))[0]).toBe("Custom:");
  });

  it("brings a GATE, COMP or DUCKER time stored off its stops back on the stop nearest it", async () => {
    // A unit stored by an earlier version: each time a detent up from where it ships, by that version's steps.
    const times: [string, number][] = [
      ["ch.ch1.gate.attack", 20.27],
      ["ch.ch1.gate.hold", 16.3],
      ["ch.ch1.gate.decay", 151.2],
      ["ch.ch1.comp.release", 219],
      ["ch.ch_5_6.ducker.decay", 1001],
      ["ch.ch1.ssmcs.comp.attack", 4.124],
    ];
    window.localStorage.setItem("urx-lcd-sim.state", JSON.stringify({ version: 1, model: MODEL, values: Object.fromEntries(times) }));
    const store = await unit();
    await bring(store);
    expect(
      times.map(([p]) => store.num(p, 0)),
      "each on its nearest stop, the SSMCS strip's Attack on its own",
    ).toEqual([20.17, 16, 150.2, 218, 1000, 4.122]);
  });

  it.each([
    ["ch.ch1", "Compander-H"],
    ["ch.ch2", "Compander-S"],
    ["ch.bus.stereo", "Compander-S"],
    ["ch.bus.mix1", "Compander-H"],
    ["ch.bus.mix2", "Compander-S"],
  ])("brings %s's %s release stored off its stops back on the stop nearest it", async (base, effect) => {
    // A unit stored by an earlier version, which stopped the release on every millisecond under a second.
    window.localStorage.setItem(
      "urx-lcd-sim.state",
      JSON.stringify({ version: 1, model: MODEL, values: { [`${base}.insFx.effect`]: effect, [`${base}.insFx.release`]: 300 } }),
    );
    const store = await unit();
    await bring(store);
    expect(store.num(`${base}.insFx.release`, 0)).toBe(304);
  });

  it("leaves another effect's release where it was stored", async () => {
    // 100 ms is a stop of the multi-band compressor's own, and the compander's nearest stop to it is 101 ms.
    window.localStorage.setItem(
      "urx-lcd-sim.state",
      JSON.stringify({ version: 1, model: MODEL, values: { "ch.bus.stereo.insFx.effect": "M.B.Comp", "ch.bus.stereo.insFx.release": 100 } }),
    );
    const store = await unit();
    await bring(store);
    expect(store.num("ch.bus.stereo.insFx.release", 0)).toBe(100);
  });

  it("brings an SSMCS frequency, Attack or Release stored off the stops back on the stop nearest it", async () => {
    // A unit stored by an earlier version, on that version's stops.
    window.localStorage.setItem(
      "urx-lcd-sim.state",
      JSON.stringify({
        version: 1,
        model: MODEL,
        values: { "ch.ch1.ssmcs.sc.freq": 946, "ch.ch1.ssmcs.eq.high.freq": 532, "ch.ch1.ssmcs.comp.attack": 2.2, "ch.ch1.ssmcs.comp.release": 110.4 },
      }),
    );
    const store = await unit();
    await bring(store);
    expect(
      ["sc.freq", "eq.high.freq", "comp.attack", "comp.release"].map((k) => store.num(`ch.ch1.ssmcs.${k}`, 0)),
    ).toEqual([950, 530, 2.197, 110.8]);
  });

  it("keeps a delay time's hundredths of a ms, and brings one stored off them back on the hundredth nearest it", async () => {
    // Times the unit holds, odd hundredths among them, times an earlier version stored a meter and a feet step past
    // 24 ms, and a time half way between two hundredths, held in binary just under the half, which goes up.
    const back: number[] = [];
    for (const held of [2.01, 3.41, 3.4, 24.0291545, 24.0088889, 2.005]) {
      window.localStorage.setItem("urx-lcd-sim.state", JSON.stringify({ version: 1, model: MODEL, values: { "ch.bus.stream.delay.ms": held } }));
      const store = await unit();
      await bring(store);
      back.push(store.num("ch.bus.stream.delay.ms", 0));
    }
    expect(back).toEqual([2.01, 3.41, 3.4, 24.03, 24.01, 2.01]);
  });

  it("leaves another model's unit alone", async () => {
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
    const store = await unit();
    const { saving } = await start(store);
    await store.set("ch.ch1.level", -9);
    vi.advanceTimersByTime(20);
    await settle();
    saving.stop();
    expect(await stored("URX22"), "what was stored was another unit's").toBeNull();

    const next = await unit("URX22");
    await bring(next, "URX22");
    expect(next.num("ch.ch1.level", 99)).not.toBe(-9);
  });

  it("names the model it opens as: the one the record keeps, or where it keeps none, its unit's", () => {
    const unitOf = (version: number): string => JSON.stringify({ version, model: "URX22", values: {} });
    expect(modelOf({ token: null, model: null, unit: null }), "nothing stored").toBeNull();
    expect(modelOf({ token: null, model: null, unit: unitOf(2) }), "a unit of another version").toBeNull();
    expect(modelOf({ token: null, model: null, unit: unitOf(1) }), "a unit stored before the model was kept with it").toBe("URX22");
    expect(modelOf({ token: "t", model: "URX44", unit: unitOf(1) }), "the model kept").toBe("URX44");
  });

  it("reads a unit stored as text that is not JSON, or holding no values, as nothing stored", () => {
    const broken: Kept = { token: null, model: null, unit: "{" };
    expect([modelOf(broken), readUnit(broken, MODEL)], "not JSON").toEqual([null, null]);
    // Without the check for null, values of null still read as nothing: unpacking them throws into the catch.
    const empty: Kept = { token: null, model: null, unit: JSON.stringify({ version: 1, model: MODEL, values: null }) };
    expect([modelOf(empty), readUnit(empty, MODEL)], "no values").toEqual([MODEL, null]);
  });

  it("stores the unit as it ships at once when it starts again from it", async () => {
    // [Initialize All Memories]: the unit as it ships takes the place of what was stored.
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
    const store = await unit();
    const first = await start(store);
    await store.set("ch.ch1.level", -9);
    vi.advanceTimersByTime(20);
    await settle();
    first.saving.stop();
    expect((await stored())?.["ch.ch1.level"]).toBe(-9);

    const next = await unit();
    const shipped = next.num("ch.ch1.level", 99);
    const again = await start(next, MODEL, { first: "unit" });
    await settle();
    expect((await stored())?.["ch.ch1.level"], "before any change falls due").toBe(shipped);
    expect(again.took).toEqual([true]);
    again.saving.stop();
    const after = await unit();
    await bring(after);
    expect(after.num("ch.ch1.level", 99)).toBe(shipped);
  });

  it("runs on where the browser refuses to store anything or to read what it holds", async () => {
    idb.refuse = true;
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
    const store = await unit();
    const tab = await start(store);
    await store.set("ch.ch1.level", -9);
    vi.advanceTimersByTime(20);
    await settle();
    expect(tab.took, "a refused write is told, not a crash").toEqual([false]);
    expect(await keeper.read(), "and nothing is stored").toBeNull();
    const blocked: Keeper = { read: () => Promise.reject(new Error("storage is blocked")), write: () => Promise.resolve("refused") };
    const opened = await openKept(blocked);
    const nothing = { token: null, model: null, unit: null };
    expect(opened, "a refused read is nothing stored, and told").toEqual({ kept: nothing, shown: nothing, carried: null, dropped: false, refused: true, recorded: false, whereNone: false });
    await expect(restore(store, MODEL, opened.kept)).resolves.toBeUndefined();
  });

  it.each([
    ["read", "throws at once"],
    ["write", "throws at once"],
    ["read", "reports an error"],
    ["write", "reports an error"],
  ] as const)("stores once the browser lets it, where opening its database at the first %s %s", async (first, refusal) => {
    let opens = 0;
    const factory = {
      open: (name: string, version?: number): IDBOpenDBRequest => {
        opens++;
        if (opens === 1 && refusal === "throws at once") throw new DOMException("The browser blocks storage", "SecurityError");
        idb.blocked = opens === 1;
        return idb.factory.open(name, version);
      },
    } as unknown as IDBFactory;
    const refusing = openKeeper(factory) as Keeper;
    const next: Kept = { token: "t", model: MODEL, unit: null };
    if (first === "read") await expect(refusing.read()).rejects.toMatchObject({ name: "SecurityError" });
    else expect(await refusing.write(undefined, next)).toBe("refused");
    expect(await refusing.write(undefined, next), "the next write, the browser letting it").toBe("written");
    expect([await refusing.read(), opens], "read back, the database opened again").toEqual([next, 2]);
  });

  it("stores the unit only once for a burst of changes", async () => {
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
    const store = await unit();
    const write = vi.fn(keeper.write);
    const stringify = vi.spyOn(JSON, "stringify");
    await start(store, MODEL, { keeper: { read: keeper.read, write } });
    for (let i = 0; i < 20; i++) await store.set("ch.ch1.level", -i);
    vi.advanceTimersByTime(20);
    await settle();
    expect(write).toHaveBeenCalledTimes(1);
    expect(unitTexts(stringify), "and writes it out as text once").toBe(1);
    expect((await stored())?.["ch.ch1.level"]).toBe(-19);
  });

  it("writes no more often than its delay while changes keep coming", async () => {
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
    const store = await unit();
    const write = vi.fn(keeper.write);
    await start(store, MODEL, { keeper: { read: keeper.read, write } }, 400);
    for (let i = 0; i < 10; i++) {
      await store.set("ch.ch1.level", -i);
      vi.advanceTimersByTime(100);
      await settle();
    }
    vi.advanceTimersByTime(400);
    await settle();
    expect(write.mock.calls.length, "a write each 400 ms over a second of changes, not one each change").toBe(3);
    expect((await stored())?.["ch.ch1.level"]).toBe(-9);
  });

  it("writes a change still waiting when it settles, and nothing where none waits", async () => {
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
    const store = await unit();
    const { saving } = await start(store);
    const stringify = vi.spyOn(JSON, "stringify");
    await saving.settle();
    expect(await keeper.read(), "nothing waited").toBeNull();
    expect(unitTexts(stringify), "nor is the unit written out as text").toBe(0);
    await store.set("ch.ch1.level", -9);
    await settle();
    expect(await stored(), "the change is still waiting").toBeNull();
    await saving.settle();
    expect((await stored())?.["ch.ch1.level"]).toBe(-9);
  });

  it("drops a change still waiting when it stops, and leaves nothing behind for the next start", async () => {
    // [Initialize All Memories] stops the unit before it starts again: the change is not stored.
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
    const store = await unit();
    const { saving } = await start(store, MODEL, { tab: "a" });
    await store.set("ch.ch1.level", -9);
    saving.stop();
    vi.advanceTimersByTime(20);
    await saving.settle();
    saving.leave();
    await settle();
    expect(await keeper.read()).toBeNull();
    expect(window.localStorage.length, "nothing left for the next start").toBe(0);
  });

  it("takes in what the unit holds, and nothing of what it is doing", async () => {
    const store = await unit();
    await store.set("sd.playing", true);
    const values = snapshot(store);
    expect(Object.keys(values).some((p) => p.startsWith("ch.")), "the mixer").toBe(true);
    expect(values["sd.playing"], "not what it is doing").toBeUndefined();
  });

  it("tells whether the browser took each write", async () => {
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
    const store = await unit();
    const tab = await start(store);
    idb.refuse = true;
    await store.set("ch.ch1.level", -9);
    await tab.saving.settle();
    idb.refuse = false;
    await store.set("ch.ch1.level", -8);
    await tab.saving.settle();
    expect(tab.took).toEqual([false, true]);
    expect((await stored())?.["ch.ch1.level"]).toBe(-8);
  });

  it("opens on what a version before IndexedDB kept, and lets it go once the unit is written", async () => {
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
    window.localStorage.setItem("urx-lcd-sim.state", JSON.stringify({ version: 1, model: "URX22", values: { "ch.ch1.level": -4 } }));
    window.localStorage.setItem("urx-lcd-sim.model", "URX22");
    const opened = await openKept(keeper);
    expect(modelOf(opened.kept), "the model it kept").toBe("URX22");
    const store = await unit("URX22");
    await restore(store, "URX22", opened.kept);
    expect(store.num("ch.ch1.level", 0)).toBe(-4);
    const tab = await start(store, "URX22");
    await store.set("ch.ch2.level", -5);
    await tab.saving.settle();
    expect([(await stored("URX22"))?.["ch.ch1.level"], (await stored("URX22"))?.["ch.ch2.level"]]).toEqual([-4, -5]);
    expect(modelOf((await keeper.read()) as Kept)).toBe("URX22");
    expect([window.localStorage.getItem("urx-lcd-sim.state"), window.localStorage.getItem("urx-lcd-sim.model")], "let go").toEqual([null, null]);
  });

  it("refuses a write while the browser blocks opening its database, and writes once it lets it", async () => {
    const next: Kept = { token: "t", model: MODEL, unit: null };
    idb.blocked = true;
    expect(await keeper.write(undefined, next)).toBe("refused");
    idb.blocked = false;
    expect(await keeper.write(undefined, next)).toBe("written");
    expect(await keeper.read()).toEqual(next);
  });

  it.each(["deleted", "closed"] as const)("opens its database again for the next write once the connection is %s", async (how) => {
    const next: Kept = { token: "t", model: MODEL, unit: null };
    expect(await keeper.write(undefined, next)).toBe("written");
    idb.lose("urx-lcd-sim", how);
    expect(await keeper.write(undefined, next), "the next write").toBe("written");
    expect(await keeper.read(), "read back from the database opened again").toEqual(next);
  });

  it("writes where no record is kept, whatever token the write names", async () => {
    const next: Kept = { token: "t", model: MODEL, unit: null };
    expect(await keeper.write("gone", next)).toBe("written");
    expect(await keeper.write("other", { ...next, token: "u" }), "a record kept under another token").toBe("moved");
  });

  it("opens as ever where the database was let go before anything opened it", async () => {
    idb.lose("urx-lcd-sim", "closed");
    expect(await keeper.write(undefined, { token: "t", model: MODEL, unit: null })).toBe("written");
  });

  it("leaves the open that took a connection's place alone when the old connection says late that it closed", async () => {
    const requests: IDBOpenDBRequest[] = [];
    const factory = {
      open: (name: string, version?: number): IDBOpenDBRequest => {
        const request = idb.factory.open(name, version);
        requests.push(request);
        return request;
      },
    } as unknown as IDBFactory;
    const watched = openKeeper(factory) as Keeper;
    const next: Kept = { token: "t", model: MODEL, unit: null };
    expect(await watched.write(undefined, next)).toBe("written");
    idb.lose("urx-lcd-sim", "deleted");
    expect(await watched.write(undefined, next), "the next write, on a connection opened again").toBe("written");
    const first = requests[0]?.result as IDBDatabase;
    first.onclose?.call(first, new Event("close"));
    expect(await watched.write(undefined, { ...next, token: "u" }), "the write after the late word").toBe("written");
    expect(requests.length, "no third open").toBe(2);
  });

  it("refuses a write and rejects a read on a connection closed without telling it", async () => {
    const next: Kept = { token: "t", model: MODEL, unit: null };
    expect(await keeper.write(undefined, next)).toBe("written");
    idb.lose("urx-lcd-sim", "closed unannounced");
    expect(await keeper.write(undefined, next)).toBe("refused");
    await expect(keeper.read()).rejects.toMatchObject({ name: "InvalidStateError" });
  });

  it("settles as refused, and writes again on the next change, where the keeper's write throws", async () => {
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
    const store = await unit();
    let throwing = true;
    const write: Keeper["write"] = (...args) => (throwing ? Promise.reject(new Error("closing")) : keeper.write(...args));
    const tab = await start(store, MODEL, { keeper: { read: keeper.read, write } });
    await store.set("ch.ch1.level", -9);
    expect(await tab.saving.settle()).toBe("refused");
    throwing = false;
    await store.set("ch.ch1.level", -8);
    expect(await tab.saving.settle()).toBe("kept");
    expect(tab.took).toEqual([false, true]);
    expect((await stored())?.["ch.ch1.level"]).toBe(-8);
  });

  it("opens on nothing stored where the browser refuses to touch its local storage", async () => {
    const blocked = vi.spyOn(window, "localStorage", "get").mockImplementation(() => {
      throw new DOMException("The browser blocks storage", "SecurityError");
    });
    const nothing = { token: null, model: null, unit: null };
    try {
      expect(await openKept(keeper), "an empty record").toMatchObject({ kept: nothing, shown: nothing, carried: null, dropped: false, refused: false });
      idb.blocked = true;
      expect(await openKept(openKeeper(idb.factory)), "a record the browser refuses to read").toMatchObject({ kept: nothing, shown: nothing, carried: null, dropped: false, refused: true });
    } finally {
      blocked.mockRestore();
    }
  });

  it("writes nothing where the browser has no IndexedDB", async () => {
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
    expect(openKeeper(undefined), "no keeper").toBeNull();
    const store = await unit();
    const tab = await start(store, MODEL, { keeper: null, tab: "a" });
    await store.set("ch.ch1.level", -9);
    vi.advanceTimersByTime(20);
    await tab.saving.settle();
    tab.saving.leave();
    expect([tab.took, window.localStorage.length]).toEqual([[], 0]);
  });
});

describe("one tab at a time", () => {
  /** Two tabs started on what the browser holds now, each on its own unit. */
  async function twoTabs(model: ModelId = MODEL): Promise<{ a: DeviceStore; b: DeviceStore; tabA: Tab; tabB: Tab }> {
    const a = await unit(model);
    const b = await unit(model);
    const tabA = await start(a, model, { tab: "a" });
    const tabB = await start(b, model, { tab: "b" });
    return { a, b, tabA, tabB };
  }

  it("stops writing once another tab stores the unit, and tells so", async () => {
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
    const { a, b, tabA, tabB } = await twoTabs();
    await a.set("ch.ch1.level", -9);
    await tabA.saving.settle();
    await settle();
    expect(tabB.told(), "told as it hears").toBe(1);
    await b.set("ch.ch2.level", -5);
    await tabB.saving.settle();
    vi.advanceTimersByTime(20);
    await settle();
    expect([(await stored())?.["ch.ch1.level"], (await stored())?.["ch.ch2.level"]], "what the other tab stored stays").toEqual([-9, a.num("ch.ch2.level", 0)]);
    await a.set("ch.ch1.level", -8);
    await tabA.saving.settle();
    await settle();
    expect([tabA.told(), tabB.told()], "told once, having stopped").toEqual([0, 1]);
  });

  it("keeps on storing where another tab's word of a write comes in after it started on what that write stored", async () => {
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
    // The first tab's browser stores its write at once and hands it the outcome only when the test lets it.
    let answer = (): void => {};
    const slow: Keeper = {
      read: keeper.read,
      write: async (basis, next, whereNone) => {
        const outcome = await keeper.write(basis, next, whereNone);
        await new Promise<void>((resolve) => {
          answer = () => resolve();
        });
        return outcome;
      },
    };
    const a = await unit();
    const tabA = await start(a, MODEL, { keeper: slow, tab: "a" });
    await a.set("ch.ch1.level", -9);
    vi.advanceTimersByTime(20);
    await settle();
    // The second tab starts on what the first stored, before the first tells of it.
    const b = await unit();
    await bring(b);
    const tabB = await start(b, MODEL, { tab: "b" });
    expect(b.num("ch.ch1.level", 0), "the second tab started on the first one's write").toBe(-9);
    answer();
    await tabA.saving.settle();
    await settle();
    await b.set("ch.ch2.level", -5);
    await tabB.saving.settle();
    await settle();
    expect({ told: tabB.told(), stored: [(await stored())?.["ch.ch1.level"], (await stored())?.["ch.ch2.level"]] }).toEqual({ told: 0, stored: [-9, -5] });
  });

  it("settles on whether a change was left unwritten because another tab stored the unit", async () => {
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
    const { a, b, tabA, tabB } = await twoTabs();
    expect(await tabB.saving.settle(), "nothing was waiting").toBe("kept");
    await a.set("ch.ch1.level", -9);
    expect(await tabA.saving.settle(), "written").toBe("kept");
    await settle();
    await b.set("ch.ch2.level", -5);
    expect(await tabB.saving.settle(), "left unwritten").toBe("moved");
  });

  it("settles only once every change made up to it is stored, one made while a write was under way included", async () => {
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
    const store = await unit();
    const tab = await start(store);
    idb.hold();
    await store.set("ch.ch1.level", -9);
    vi.advanceTimersByTime(20);
    await store.set("ch.ch2.level", -5);
    const settled = tab.saving.settle();
    idb.release();
    const outcome = await settled;
    tab.saving.stop();
    await settle();
    expect([(await stored())?.["ch.ch1.level"], (await stored())?.["ch.ch2.level"]], "both changes stored before it settles").toEqual([-9, -5]);
    expect(outcome).toBe("kept");
  });

  it("settles on refused where the browser refuses the write, and leaves nothing behind for the next start", async () => {
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
    const store = await unit();
    const tab = await start(store, MODEL, { tab: "a" });
    await store.set("ch.ch1.level", -9);
    tab.saving.leave();
    idb.refuse = true;
    const outcome = await tab.saving.settle();
    expect([await keeper.read(), window.localStorage.length], "nothing stored, and what was left let go with it").toEqual([null, 0]);
    expect(outcome).toBe("refused");
  });

  it("stops at its next write, and tells so, where another tab's write moved the record on unheard", async () => {
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
    const store = await unit();
    const tab = await start(store);
    const theirs: Kept = { token: "theirs", model: MODEL, unit: JSON.stringify({ version: 1, model: MODEL, values: { "ch.ch1.level": -20 } }) };
    expect(await keeper.write(null, theirs)).toBe("written");
    await store.set("ch.ch2.level", -5);
    await tab.saving.settle();
    await settle();
    expect(await stored(), "what the other tab stored stays").toEqual({ "ch.ch1.level": -20 });
    expect([tab.told(), tab.took], "told, with no write to report").toEqual([1, []]);
  });

  it("keeps on storing where another tab picks a model over the unit it holds, taking that write's token", async () => {
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
    const a = await unit();
    const tabA = await start(a);
    const before = (await keeper.read())?.token ?? null;
    await start(await unit("URX22"), "URX22", { first: "model" });
    await settle();
    const picked = (await keeper.read()) as Kept;
    expect([modelOf(picked), picked.token === before], "the model picked is kept under a token of its own").toEqual(["URX22", false]);
    await a.set("ch.ch1.level", -9);
    await tabA.saving.settle();
    await settle();
    const after = (await keeper.read()) as Kept;
    expect([tabA.told(), (await stored())?.["ch.ch1.level"]], "a model picked is no reason to stop").toEqual([0, -9]);
    expect([after.token === picked.token, modelOf(after)], "the change is a write of its own, on the model of the unit stored").toEqual([false, MODEL]);
  });

  it("writes again, rather than stopping, where another tab's model pick lands while its own write is under way", async () => {
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
    const a = await unit();
    const tabA = await start(a);
    // The other tab reads the record, then its pick, and this tab's write made on the record as it read it, wait their turn.
    const other = await unit("URX22");
    const { kept: otherRead } = await openKept(keeper);
    idb.hold();
    started.push(startSaving(other, "URX22", 10, undefined, undefined, { keeper, kept: otherRead, first: "model", tab: "b" }));
    await a.set("ch.ch1.level", -9);
    vi.advanceTimersByTime(20);
    idb.release();
    await settle();
    const after = (await keeper.read()) as Kept;
    expect([tabA.told(), (await stored())?.["ch.ch1.level"], modelOf(after)], "the pick landed first; this tab's change is written after it").toEqual([0, -9, MODEL]);
  });

  it("leaves a write made while another tab was bringing the unit back where it is, and tells that tab", async () => {
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
    const a = await unit();
    const tabA = await start(a);
    await a.set("ch.ch1.level", -9);
    await tabA.saving.settle();
    // The second tab reads what is stored, and the first writes while the second puts it back.
    const b = await unit();
    const { kept } = await openKept(keeper);
    const bringing = restore(b, MODEL, kept);
    await a.set("ch.ch1.level", -8);
    await tabA.saving.settle();
    await bringing;
    expect(b.num("ch.ch1.level", 0), "the second tab brought back what it read").toBe(-9);
    let told = 0;
    const saving = startSaving(b, MODEL, 10, undefined, () => told++, { keeper, kept });
    started.push(saving);
    await b.set("ch.ch2.level", -5);
    await saving.settle();
    await settle();
    expect((await stored())?.["ch.ch1.level"], "the first tab's later level stays").toBe(-8);
    expect(told, "the second tab is told").toBe(1);
  });

  for (const leaving of [false, true]) {
    const how = leaving ? "the first leaves the page" : "the first's write falls due";
    it(`stores one tab's change and tells the other, where both change before either write lands and ${how}`, async () => {
      vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
      const { a, b, tabA, tabB } = await twoTabs();
      await a.set("ch.ch1.level", -9);
      await b.set("ch.ch2.level", -5);
      idb.hold();
      if (leaving) {
        tabA.saving.leave();
        tabA.saving.stop();
      }
      vi.advanceTimersByTime(20);
      idb.release();
      await settle();
      const { kept, dropped } = await openKept(keeper);
      const levels = [readUnit(kept, MODEL)?.["ch.ch1.level"], readUnit(kept, MODEL)?.["ch.ch2.level"]];
      if (leaving) {
        expect(levels, "the second tab's unit, whole").toEqual([b.num("ch.ch1.level", 0), -5]);
        expect([dropped, tabB.took], "the first tab's change is dropped, and the next start says so").toEqual([true, [true]]);
      } else {
        expect(levels, "the first tab's unit, whole").toEqual([-9, a.num("ch.ch2.level", 0)]);
        expect([dropped, tabA.told(), tabB.told(), tabB.took], "the second tab is told, with no write to report").toEqual([false, 0, 1, []]);
      }
    });
  }

  it("keeps a tab's change left on leaving where nothing was written after it, with its model and card", async () => {
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
    const store = await unit("URX22");
    const tab = await start(store, "URX22", { tab: "a" });
    await writeCard(store, [{ name: "mine.urxf", kind: "data", seconds: 0, tracks: 0, stamp: "", dir: "/" }]);
    await store.set("sd.file./mine.urxf", "held");
    await store.set("ch.ch1.level", -9);
    tab.saving.leave();
    tab.saving.stop();
    const { kept, dropped } = await openKept(keeper);
    expect(dropped).toBe(false);
    expect([kept.model, readUnit(kept, "URX22")?.["ch.ch1.level"], readUnit(kept, "URX22")?.["sd.file./mine.urxf"]]).toEqual(["URX22", -9, "held"]);
    expect(await keeper.read(), "and it is written").toEqual(kept);
    expect(window.localStorage.length, "what was left is let go").toBe(0);
  });

  it("keeps a change left while its write was still under way, whether or not that write lands", async () => {
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
    for (const lands of [true, false]) {
      const store = await unit();
      const tab = await start(store, MODEL, { tab: "a" });
      idb.hold();
      await store.set("ch.ch1.level", -9);
      vi.advanceTimersByTime(20);
      await store.set("ch.ch2.level", -5);
      tab.saving.leave();
      tab.saving.stop();
      idb.refuse = !lands;
      idb.release();
      await settle();
      idb.refuse = false;
      const { kept, dropped } = await openKept(keeper);
      expect([dropped, readUnit(kept, MODEL)?.["ch.ch1.level"], readUnit(kept, MODEL)?.["ch.ch2.level"]], lands ? "the write landed" : "the write did not").toEqual([false, -9, -5]);
      idb = fakeIndexedDb();
      keeper = openKeeper(idb.factory) as Keeper;
    }
  });

  it("keeps a model picked and left while its write was still under way, on the unit stored, whether or not that write lands", async () => {
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
    for (const lands of [true, false]) {
      const store = await unit();
      const tab = await start(store, MODEL, { tab: "a" });
      await store.set("ch.ch1.level", -9);
      await tab.saving.settle();
      tab.saving.stop();
      const { kept: before } = await openKept(keeper);
      const picked = await unit("URX22");
      idb.hold();
      const saving = startSaving(picked, "URX22", 10, undefined, undefined, { keeper, kept: before, first: "model", tab: "b" });
      saving.leave();
      saving.stop();
      idb.refuse = !lands;
      idb.release();
      await settle();
      idb.refuse = false;
      const { kept, dropped } = await openKept(keeper);
      expect([dropped, modelOf(kept), readUnit(kept, MODEL)?.["ch.ch1.level"]], lands ? "the write landed" : "the write did not").toEqual([false, "URX22", -9]);
      expect(kept.token, "a token of its own: the pick is a write").not.toBe(before.token);
      expect(await keeper.read(), "and it is written").toEqual(kept);
      expect(window.localStorage.length, "what was left is let go").toBe(0);
      idb = fakeIndexedDb();
      keeper = openKeeper(idb.factory) as Keeper;
    }
  });

  it("writes a change made while its write was under way once that write lands, as the same tab", async () => {
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
    const store = await unit();
    const tab = await start(store);
    idb.hold();
    await store.set("ch.ch1.level", -9);
    vi.advanceTimersByTime(20);
    await store.set("ch.ch2.level", -5);
    vi.advanceTimersByTime(20);
    idb.release();
    await settle();
    vi.advanceTimersByTime(20);
    await settle();
    expect([(await stored())?.["ch.ch1.level"], (await stored())?.["ch.ch2.level"]]).toEqual([-9, -5]);
    expect([tab.told(), tab.took], "one write after the other, neither over the other").toEqual([0, [true, true]]);
  });

  it("drops nothing it finds taken in already by a start that came first", async () => {
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
    const store = await unit();
    const tab = await start(store, MODEL, { tab: "a" });
    await store.set("ch.ch1.level", -9);
    tab.saving.leave();
    tab.saving.stop();
    const left = Object.entries({ ...window.localStorage });
    expect((await openKept(keeper)).dropped).toBe(false);
    // A start that read what was left before the first let it go.
    for (const [key, value] of left) window.localStorage.setItem(key, value);
    const again = await openKept(keeper);
    expect([again.dropped, readUnit(again.kept, MODEL)?.["ch.ch1.level"], window.localStorage.length]).toEqual([false, -9, 0]);
  });

  it("lets go of what it left at its next write, as a page brought back does, so a later start drops nothing", async () => {
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
    const store = await unit();
    const tab = await start(store, MODEL, { tab: "a" });
    await store.set("ch.ch1.level", -9);
    tab.saving.leave();
    await tab.saving.settle();
    const { kept, dropped } = await openKept(keeper);
    expect([dropped, readUnit(kept, MODEL)?.["ch.ch1.level"], window.localStorage.length]).toEqual([false, -9, 0]);
  });

  it("tells the tabs still open as soon as a start takes in what a tab left", async () => {
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
    const { a, tabA, tabB } = await twoTabs();
    await a.set("ch.ch1.level", -9);
    tabA.saving.leave();
    tabA.saving.stop();
    await openKept(keeper);
    await settle();
    expect(tabB.told(), "the other tab hears of it").toBe(1);
  });

  it("opens on what a page left where the browser refuses to take it in, keeps it for later, and stores it at the next write the browser takes", async () => {
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
    const store = await unit("URX22");
    const tab = await start(store, "URX22", { tab: "a" });
    await writeCard(store, [{ name: "mine.urxf", kind: "data", seconds: 0, tracks: 0, stamp: "", dir: "/" }]);
    await store.set("ch.ch1.level", -9);
    tab.saving.leave();
    tab.saving.stop();
    idb.refuse = true;
    const opened = await openKept(keeper);
    expect([opened.dropped, opened.carried, window.localStorage.length], "kept for later, and told").toEqual([false, "a", 1]);
    expect([modelOf(opened.shown), readUnit(opened.shown, "URX22")?.["ch.ch1.level"], readUnit(opened.shown, "URX22")?.["sd.card"]], "what it opens on").toEqual(["URX22", -9, store.str("sd.card", "")]);
    // The start puts back what was left, and stores it with its next change once the browser takes it.
    const next = await unit("URX22");
    await restore(next, "URX22", opened.shown);
    const saving = startSaving(next, "URX22", 10, undefined, undefined, { keeper, kept: opened.kept, tab: opened.carried as string, carried: true });
    started.push(saving);
    idb.refuse = false;
    expect(await saving.settle(), "with no change made yet").toBe("kept");
    expect(readUnit(await keeper.read(), "URX22")?.["ch.ch1.level"], "what was left is stored").toBe(-9);
    await next.set("ch.ch2.level", -5);
    expect(await saving.settle()).toBe("kept");
    const kept = (await keeper.read()) as Kept;
    expect([modelOf(kept), readUnit(kept, "URX22")?.["ch.ch1.level"], readUnit(kept, "URX22")?.["ch.ch2.level"], readUnit(kept, "URX22")?.["sd.card"]]).toEqual(["URX22", -9, -5, store.str("sd.card", "")]);
    expect(window.localStorage.length, "what was left is let go once stored").toBe(0);
  });

  it("drops what a tab left, and says so, where another tab writes while a start takes it in", async () => {
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
    const store = await unit();
    const tab = await start(store, MODEL, { tab: "a" });
    await store.set("ch.ch1.level", -9);
    tab.saving.leave();
    tab.saving.stop();
    const theirs: Kept = { token: "theirs", model: MODEL, unit: JSON.stringify({ version: 1, model: MODEL, values: { "ch.ch1.level": -20 } }) };
    const racing: Keeper = {
      read: keeper.read,
      write: async (basis, next, whereNone) => {
        await keeper.write(undefined, theirs);
        return keeper.write(basis, next, whereNone);
      },
    };
    const { kept, dropped } = await openKept(racing);
    expect([dropped, kept.token, readUnit(kept, MODEL)?.["ch.ch1.level"]]).toEqual([true, "theirs", -20]);
  });

  it("takes what a tab left in once where two tabs open at the same time", async () => {
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
    const store = await unit();
    const tab = await start(store, MODEL, { tab: "a" });
    await store.set("ch.ch1.level", -9);
    tab.saving.leave();
    tab.saving.stop();
    const [one, two] = await Promise.all([openKept(keeper), openKept(keeper)]);
    expect([one.dropped, two.dropped], "neither drops it").toEqual([false, false]);
    expect([readUnit(one.kept, MODEL)?.["ch.ch1.level"], readUnit(two.kept, MODEL)?.["ch.ch1.level"], one.kept.token === two.kept.token]).toEqual([-9, -9, true]);
  });

  it("lets [Initialize All Memories] in one tab stand over another tab's change, with its card and model, and tells that tab", async () => {
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
    const { a, tabA } = await twoTabs();
    await a.set("ch.ch1.level", -9);
    // The second tab starts again from the unit as it ships, with its card in the slot.
    const b = await unit("URX22");
    await writeCard(b, [{ name: "mine.urxf", kind: "data", seconds: 0, tracks: 0, stamp: "", dir: "/" }]);
    const reset = await start(b, "URX22", { first: "unit", tab: "b" });
    await settle();
    vi.advanceTimersByTime(20);
    await settle();
    const kept = (await keeper.read()) as Kept;
    expect([modelOf(kept), readUnit(kept, "URX22")?.["ch.ch1.level"], readUnit(kept, "URX22")?.["sd.card"]]).toEqual(["URX22", b.num("ch.ch1.level", 0), b.str("sd.card", "")]);
    expect([tabA.told(), reset.told(), reset.took], "the first tab is told").toEqual([1, 0, [true]]);
  });

  it("opens next on the model written last, a model picked in another tab before or after a unit stored, the tab storing on", async () => {
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
    for (const pickedFirst of [true, false]) {
      const a = await unit("URX22");
      const tabA = await start(a, "URX22");
      const pick = async (): Promise<void> => {
        await start(await unit(), MODEL, { first: "model" });
        await settle();
      };
      if (pickedFirst) await pick();
      await a.set("ch.ch1.level", -9);
      await tabA.saving.settle();
      await settle();
      if (!pickedFirst) {
        expect(modelOf((await keeper.read()) as Kept)).toBe("URX22");
        await pick();
      }
      const { kept } = await openKept(keeper);
      expect([modelOf(kept), tabA.told()], pickedFirst ? "the unit stored after the pick, on its own model" : "the model picked after the unit was stored").toEqual([
        pickedFirst ? "URX22" : MODEL,
        0,
      ]);
      expect(readUnit(kept, "URX22")?.["ch.ch1.level"], "the URX22's unit as it was stored").toBe(-9);
      idb = fakeIndexedDb();
      keeper = openKeeper(idb.factory) as Keeper;
    }
  });
});

describe("the room a unit takes in the browser", () => {
  /** A URX44V holding a scene in every Standard number and `files` settings files, all taken as it stands. */
  async function fullUnit(files: number): Promise<DeviceStore> {
    const store = await unit();
    for (let no = 1; no <= 63; no++) {
      await store.set("ch.ch1.level", -no / 2);
      await store.set(`scene.Standard.${no}.state`, toJson(captureScene(store)));
      await store.set(`scene.Standard.${no}.title`, `S${no}`);
    }
    for (let f = 1; f <= files; f++) await store.set(`sd.file.F${f}.urxf`, toJson(captureSettings(store)));
    return store;
  }

  it("keeps every scene memory and settings files that each hold them all", async () => {
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
    const store = await fullUnit(4);
    const tab = await start(store);
    await store.set("ch.ch1.level", -33);
    await tab.saving.settle();
    const saved = await stored();
    expect(saved?.["ch.ch1.level"], "the change after the files is stored").toBe(-33);
    for (const path of ["sd.file.F1.urxf", "sd.file.F4.urxf", "scene.Standard.1.state", "scene.Standard.63.state"]) {
      expect(saved?.[path], path).toBe(store.str(path, ""));
    }
    expect(tab.took, "the browser took the write").toEqual([true]);
  });

  it("writes each scene memory's mixer once, however many settings files hold it", async () => {
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
    const lengths: number[] = [];
    let scenes = 0;
    for (const files of [0, 1]) {
      const store = await fullUnit(files);
      scenes = store.paths().filter((p) => /^scene\..+\.state$/.test(p)).reduce((sum, p) => sum + store.str(p, "").length, 0);
      const tab = await start(store, MODEL, { first: "unit" });
      await tab.saving.settle();
      tab.saving.stop();
      lengths.push((await keeper.read())?.unit?.length ?? 0);
    }
    expect(lengths[0], "the unit is stored").toBeGreaterThan(scenes);
    expect(lengths[1]! - lengths[0]!, "a settings file adds a small part of the scene memories it holds").toBeLessThan(scenes / 10);
  });

  it("brings back a unit stored with its settings files written as text", async () => {
    // A unit stored before settings files and scene memories were written once each.
    const store = await fullUnit(1);
    const file: CardEntry = { name: "F1.urxf", kind: "data", seconds: 0, tracks: 0, stamp: "", dir: "/" };
    const text = store.str("sd.file.F1.urxf", "");
    const scene = store.str("scene.Standard.5.state", "");
    const values = { "sd.card": JSON.stringify([file]), [filePath(file)]: text, "scene.Standard.5.state": scene };
    window.localStorage.setItem("urx-lcd-sim.state", toJson({ version: 1, model: MODEL, values }));
    const next = await unit();
    await bring(next);
    expect([next.str(filePath(file), ""), next.str("scene.Standard.5.state", "")]).toEqual([text, scene]);
  });
});

/** A unit behind a BridgeTransport holding CH 1's A.Gain at 40 dB, and every write that reaches it. */
function connected(): { transport: BridgeTransport; writes: [string, number][] } {
  const held = new Map<string, number>([["A1", 400]]);
  const writes: [string, number][] = [];
  const link: DeviceLink = {
    get: (addr) => Promise.resolve(held.get(addr) ?? 0),
    set: (addr, raw) => {
      writes.push([addr, raw]);
      held.set(addr, raw);
      return Promise.resolve();
    },
    getStr: () => Promise.resolve(""),
    setStr: () => Promise.resolve(),
    subscribe: () => Promise.resolve(() => {}),
  };
  const bindings = new BindingTable();
  bindings.bind("ch.ch1.gain", { addr: "A1", codec: scaledCodec(10) });
  return { transport: new BridgeTransport(link, bindings), writes };
}

const CONNECTED_KEY = "urx-lcd-sim.bridge.state";

/** The values the browser keeps for a connected unit, or nothing where it keeps none. */
function connectedValues(): unknown {
  const kept = JSON.parse(window.localStorage.getItem(CONNECTED_KEY) ?? "null") as { values?: unknown } | null;
  return kept?.values;
}

describe("a unit connected through a BridgeTransport", () => {
  it("is not written to from what the browser kept", async () => {
    await keeper.write(null, {
      token: "stored",
      model: MODEL,
      unit: toJson({ version: 1, model: MODEL, values: { "ch.ch1.gain": 20, "ch.ch1.level": -4 } }),
    });
    const other = connected();
    const store = new DeviceStore();
    await store.attach(other.transport);
    await bring(store);
    expect(other.writes, "nothing reached the unit").toEqual([]);
    expect(store.num("ch.ch1.gain", 0), "the screen shows what the unit holds").toBe(40);
  });

  it("is stored apart, leaving the simulated unit as it was stored", async () => {
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
    const store = await unit();
    await start(store);
    await store.set("ch.ch1.gain", 20);
    await store.set("scene.Standard.1.state", '{"ch.ch1.gain":20}');
    vi.advanceTimersByTime(20);
    await settle();
    const simulated = await stored();
    expect(simulated?.["scene.Standard.1.state"], "the simulated unit holds a scene").toBe('{"ch.ch1.gain":20}');

    const other = connected();
    await store.attach(other.transport);
    vi.advanceTimersByTime(20);
    await store.set("ch.ch1.gain", 30);
    vi.advanceTimersByTime(20);
    await settle();

    expect(await stored(), "the simulated unit stays as it was stored").toEqual(simulated);
    expect(connectedValues(), "the connected unit is kept under a key of its own").toEqual({ "ch.ch1.gain": 30 });
    expect(other.writes, "and only the edit reached the unit").toEqual([["A1", 300]]);
  });

  it("leaves the record as it was when it starts over what is stored on a connected unit", async () => {
    const shipped = await unit();
    await shipped.set("ch.ch1.level", -4);
    const first = await start(shipped, MODEL, { first: "unit" });
    await first.saving.settle();
    first.saving.stop();
    const before = await keeper.read();
    const store = new DeviceStore();
    await store.attach(connected().transport);

    const { saving } = await start(store, MODEL, { first: "unit" });
    await saving.settle();

    expect(await keeper.read()).toEqual(before);
  });

  it("settles on kept once a change on it made while a write of the simulated unit was under way is under its own key", async () => {
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
    const store = await unit();
    const { saving } = await start(store);
    idb.hold();
    await store.set("ch.ch1.level", -9);
    vi.advanceTimersByTime(20);
    await store.attach(connected().transport);
    const settled = saving.settle();
    await store.set("ch.ch1.gain", 30);
    idb.release();

    expect(await settled).toBe("kept");
    expect([(await stored())?.["ch.ch1.level"], connectedValues()]).toEqual([-9, { "ch.ch1.gain": 30 }]);
  });

  it("leaves nothing of it for the record when the page goes while a write of the simulated unit is under way", async () => {
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
    const store = await unit();
    const { saving } = await start(store);
    idb.hold();
    await store.set("ch.ch1.level", -9);
    vi.advanceTimersByTime(20);
    await store.attach(connected().transport);
    saving.leave();
    saving.stop();
    idb.release();
    await settle();

    const next = await unit();
    const shipped = next.num("ch.ch1.gain", 0);
    await bring(next);
    expect([next.num("ch.ch1.level", 0), next.num("ch.ch1.gain", 0)], "the simulated unit, not the connected one").toEqual([-9, shipped]);
  });

  it("writes a change on it under its own key when it settles and when the page is left", async () => {
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
    const store = new DeviceStore();
    await store.attach(connected().transport);
    const { saving } = await start(store);

    await store.set("ch.ch1.gain", 30);
    expect(await saving.settle()).toBe("kept");
    expect(connectedValues(), "on a settle").toEqual({ "ch.ch1.gain": 30 });
    await store.set("ch.ch1.gain", 35);
    saving.leave();
    expect(connectedValues(), "on leaving").toEqual({ "ch.ch1.gain": 35 });
    const left = Object.keys(window.localStorage).filter((key) => key.startsWith("urx-lcd-sim.left."));
    expect(left, "and nothing left for the record").toEqual([]);
  });

  it("leaves an edit made just before the store moves onto it stored with the simulated unit", async () => {
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
    const store = await unit();
    await start(store);
    await store.set("ch.ch1.level", -9);
    await store.attach(connected().transport);
    vi.advanceTimersByTime(20);
    await settle();

    expect((await stored())?.["ch.ch1.level"], "the edit is stored with the simulated unit").toBe(-9);
    expect(connectedValues(), "and the connected unit under its own key").toEqual({ "ch.ch1.gain": 40 });
  });

  it("writes an edit made just before the move with the simulated unit once the write under way lands", async () => {
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
    const store = await unit();
    const { saving } = await start(store);
    idb.hold();
    await store.set("ch.ch1.level", -9);
    vi.advanceTimersByTime(20);
    await store.set("ch.ch2.level", -5);
    await store.attach(connected().transport);
    const settled = saving.settle();
    idb.release();
    await settled;
    await settle();

    expect([(await stored())?.["ch.ch1.level"], (await stored())?.["ch.ch2.level"]]).toEqual([-9, -5]);
    expect((await stored())?.["ch.ch1.gain"], "with the simulated unit's own gain").not.toBe(40);
  });

  it("leaves an edit made just before the move for the next start when the page goes while a write is under way", async () => {
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
    const store = await unit();
    const { saving } = await start(store);
    idb.hold();
    await store.set("ch.ch1.level", -9);
    vi.advanceTimersByTime(20);
    await store.set("ch.ch2.level", -5);
    await store.attach(connected().transport);
    saving.leave();
    saving.stop();
    idb.release();
    await settle();

    const next = await unit();
    await bring(next);
    expect([next.num("ch.ch1.level", 0), next.num("ch.ch2.level", 0)]).toEqual([-9, -5]);
  });

  it("keeps an edit made on it just before the store moves back to the simulated unit", async () => {
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
    const store = new DeviceStore();
    await store.attach(connected().transport);
    await start(store);
    await store.set("ch.ch1.gain", 30);
    await store.attach(new SimTransport(factoryState(unitById(MODEL))));
    vi.advanceTimersByTime(20);

    expect(connectedValues()).toEqual({ "ch.ch1.gain": 30 });
  });

  it("leaves an edit the store has not announced yet as it moves onto it stored with the simulated unit", async () => {
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
    const store = await unit();
    await start(store);
    let answer = (_snap: Map<ParamPath, ParamValue>): void => {};
    const other: DeviceTransport = {
      kind: "bridge",
      snapshot: () =>
        new Promise((resolve) => {
          answer = resolve;
        }),
      write: (_path, value) => Promise.resolve(value),
      onNotify: () => () => {},
      close: () => {},
    };
    const moving = store.attach(other);
    answer(new Map([["ch.ch1.gain", 40]]));
    void store.set("ch.ch1.level", -9);
    await moving;
    vi.advanceTimersByTime(20);
    await settle();

    expect((await stored())?.["ch.ch1.level"]).toBe(-9);
  });

  it("leaves what the browser stores for the simulated unit as it was when nothing changed before the move", async () => {
    // Another model's unit is stored, and the simulator opened on this one starts as it ships.
    const other = await unit("URX22");
    await other.set("ch.ch1.level", -4);
    const first = await start(other, "URX22", { first: "unit" });
    await first.saving.settle();
    first.saving.stop();
    const before = await keeper.read();
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
    const store = await unit();
    await bring(store);
    await start(store);
    await store.attach(connected().transport);
    vi.advanceTimersByTime(20);
    await settle();

    expect(await keeper.read()).toEqual(before);
  });

  it("writes the simulated unit no more on the move once its last edit is stored", async () => {
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
    const store = await unit();
    await start(store);
    await store.set("ch.ch1.level", -9);
    vi.advanceTimersByTime(20);
    await settle();
    const write = vi.spyOn(keeper, "write");
    const set = vi.spyOn(Storage.prototype, "setItem");
    await store.attach(connected().transport);
    vi.advanceTimersByTime(20);
    await settle();
    const keys = set.mock.calls.map(([key]) => key);
    set.mockRestore();

    expect([write.mock.calls.length, keys], "only the connected unit is written").toEqual([0, [CONNECTED_KEY]]);
  });

  it("tries the simulated unit's last edit again on the move where the browser refused it", async () => {
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
    const store = await unit();
    await start(store);
    idb.refuse = true;
    await store.set("ch.ch1.level", -9);
    vi.advanceTimersByTime(20);
    await settle();
    idb.refuse = false;
    await store.attach(connected().transport);
    vi.advanceTimersByTime(20);
    await settle();

    expect((await stored())?.["ch.ch1.level"]).toBe(-9);
  });

  it("is let go when the unit starts again as it ships", async () => {
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
    const store = new DeviceStore();
    await store.attach(connected().transport);
    const { saving } = await start(store);
    await store.set("ch.ch1.gain", 30);
    vi.advanceTimersByTime(20);
    saving.stop();
    expect(window.localStorage.getItem(CONNECTED_KEY), "the connected unit was stored").not.toBeNull();

    await start(await unit(), MODEL, { first: "unit" });

    expect(window.localStorage.getItem(CONNECTED_KEY)).toBeNull();
  });
});
