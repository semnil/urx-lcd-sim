import { describe, expect, it, vi } from "vitest";
import { Shell } from "../app/shell";
import { DeviceStore } from "../device/store";
import { SimTransport } from "../device/sim-transport";
import { readCard } from "../model/card";
import { factoryState } from "../model/defaults";
import type { UnitModel } from "../model/types";
import { unitById } from "../model/units";
import { buildRegistry } from "./index";
import { applyScene, captureScene, inScene, readScene } from "../model/scene-state";
import { applySettings, captureSettings } from "../model/settings-file";
import { recallScene, storeScene } from "./scene";
import { setSignalType } from "./stereo-link";
import { setCueMode, toggleCue } from "./cue";
import { LEVEL_MIN_DB } from "../ui/param-spec";
import { SHORT_PROGRESS_MS } from "../ui/widgets";
import { fromJson, toJson } from "../device/value-json";
import type { ParamValue } from "../device/path";
import { restore } from "../app/persist";
import { type CardEntry, filePath, writeCard } from "../model/card";

const flush = (): Promise<void> => new Promise((resolve) => setTimeout(resolve, 0));

async function mount(model: UnitModel["id"] = "URX44V"): Promise<Shell> {
  const store = new DeviceStore();
  await store.attach(new SimTransport(factoryState(unitById(model))));
  const shell = new Shell(buildRegistry(), store, unitById(model));
  await flush();
  return shell;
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

describe("what a scene carries", () => {
  it("takes the mixer and the output patch, and leaves the unit's own settings where they are", () => {
    // A scene holds the routing, the sends, the faders, the processing, the
    // names and the colours, and since System firmware V1.5 the output patch
    // and the streaming bus but its frame rate. It leaves out each strip's
    // [CUE], the monitor and phones buses, the oscillator, the recorder and the
    // unit's settings.
    for (const path of [
      "ch.ch1.level",
      "ch.ch1.send.bus.mix1.on",
      "ch.ch1.gain",
      "ch.ch1.phantom",
      "ch.ch1.comp.threshold",
      "ch.ch1.name",
      "ch.ch1.color",
      "ch.ch1.source",
      "ch.bus.stereo.level",
      "source.usb-daw-1-2.digitalGain",
      "ch.bus.stream.delay.on",
      "ch.bus.stream.delay.ms",
      "ch.bus.stream.color",
      "ch.bus.stream.source",
      "setup.outputPatch.mainOut",
      "setup.outputPatch.lineOut",
      "setup.outputPatch.usbMainA",
      "setup.outputPatch.usbSub",
    ]) {
      expect(inScene(path), path).toBe(true);
    }
    for (const path of [
      "ch.bus.stream.delay.frameRate",
      "ch.ch1.cue",
      "ch.bus.stream.cue",
      "ch.bus.stereo.cue",
      "monitor.1.level",
      "phones.1.level",
      "osc.on",
      "setup.outputPatch.tab",
      "sd.trackCount",
      "setup.brightness",
      "ui.selectedStrip",
      "scene.current",
    ]) {
      expect(inScene(path), path).toBe(false);
    }
  });

  it("reads a number holding text that is not a stored mixer as holding none", async () => {
    const store = new DeviceStore();
    await store.attach(new SimTransport([["s.mixer", toJson({ "ch.ch1.level": -9 })], ["s.broken", "{"], ["s.number", "1"]]));
    expect(readScene(store, "s.mixer"), "a stored mixer").toEqual({ "ch.ch1.level": -9 });
    expect([readScene(store, "s.broken"), readScene(store, "s.number")]).toEqual([undefined, undefined]);
  });
});

describe("storing and recalling a scene", () => {
  it("puts the mixer back where it was when the scene was stored", async () => {
    const shell = await mount();
    await shell.ctx.store.set("ch.ch1.level", -12);
    await shell.ctx.store.set("ch.ch1.name", "Kick");
    await shell.ctx.store.set("ch.ch2.comp.on", true);
    await shell.ctx.store.set("scene.Standard.1.title", "take one");
    await storeScene(shell.ctx, "Standard", 1);

    // Move the mixer somewhere else, then come back.
    await shell.ctx.store.set("ch.ch1.level", 3);
    await shell.ctx.store.set("ch.ch1.name", "Snare");
    await shell.ctx.store.set("ch.ch2.comp.on", false);
    await recallScene(shell.ctx, 1);
    expect([
      shell.ctx.store.num("ch.ch1.level", 0),
      shell.ctx.store.str("ch.ch1.name", ""),
      shell.ctx.store.bool("ch.ch2.comp.on", false),
    ]).toEqual([-12, "Kick", true]);
    expect(shell.ctx.store.num("scene.current", -1), "and it is the scene in view").toBe(1);
  });

  it("puts back a ratio stored at the top of its travel", async () => {
    const shell = await mount();
    await shell.ctx.store.set("ch.ch1.ssmcs.comp.ratio", Number.POSITIVE_INFINITY);
    await shell.ctx.store.set("scene.Standard.1.title", "top");
    await storeScene(shell.ctx, "Standard", 1);
    await shell.ctx.store.set("ch.ch1.ssmcs.comp.ratio", 40);
    await recallScene(shell.ctx, 1);
    expect(shell.ctx.store.num("ch.ch1.ssmcs.comp.ratio", 0)).toBe(Number.POSITIVE_INFINITY);
  });

  it("puts the output patch and the streaming bus back, and leaves the streaming bus's frame rate where it stands", async () => {
    const shell = await mount();
    const s = shell.ctx.store;
    await s.set("ch.bus.stream.delay.ms", 4);
    await s.set("ch.bus.stream.delay.frameRate", "25");
    await s.set("setup.outputPatch.mainOut", "MIX 1");
    await s.set("scene.Standard.1.title", "take one");
    await storeScene(shell.ctx, "Standard", 1);
    await s.set("ch.bus.stream.delay.ms", 18);
    await s.set("ch.bus.stream.delay.frameRate", "30");
    await s.set("setup.outputPatch.mainOut", "STEREO");
    await recallScene(shell.ctx, 1);
    expect([s.num("ch.bus.stream.delay.ms", 99), s.str("setup.outputPatch.mainOut", ""), s.str("ch.bus.stream.delay.frameRate", "")]).toEqual([4, "MIX 1", "30"]);
    const stored = Object.keys(JSON.parse(s.str("scene.Standard.1.state", "{}")) as object);
    expect(stored.filter((p) => p.endsWith(".frameRate") || p.endsWith(".cue") || p === "setup.outputPatch.tab"), "and the stored copy holds none of what it leaves").toEqual([]);
  });

  it.each(["a scene recall", "a settings file load"] as const)("leaves every [CUE] where it stands on %s", async (route) => {
    const shell = await mount();
    const s = shell.ctx.store;
    await s.set("ch.ch1.cue", true);
    await s.set("scene.Standard.1.title", "CH 1 cued");
    await storeScene(shell.ctx, "Standard", 1);
    const file = captureSettings(s);
    expect(Object.keys(file).filter((p) => p.endsWith(".cue")), "a settings file holds no [CUE]").toEqual([]);
    await s.set("ch.ch1.cue", false);
    await s.set("ch.ch2.cue", true);
    if (route === "a scene recall") await recallScene(shell.ctx, 1);
    else await applySettings(s, { ...file, "ch.ch1.cue": true, "ch.ch2.cue": false });
    expect([s.bool("ch.ch1.cue", true), s.bool("ch.ch2.cue", false)]).toEqual([false, true]);
  });

  it("puts the sends into a bus on Pan Link where their sources are, whatever the stored scene holds", async () => {
    // A scene stored while Pan Link left each send's own placing where it was.
    const shell = await mount();
    const s = shell.ctx.store;
    await s.set("ch.ch1.pan", -40);
    await s.set("ch.bus.mix1.panLink", true);
    await s.restore("ch.ch1.send.bus.mix1.balance", 21);
    await storeScene(shell.ctx, "Standard", 1);
    await recallScene(shell.ctx, 1);
    expect(s.num("ch.ch1.send.bus.mix1.balance", 0)).toBe(-40);
  });

  it("puts back only what a scene carries, whatever the stored copy holds", async () => {
    const shell = await mount();
    const brightness = shell.ctx.store.num("setup.brightness", 99);
    await applyScene(shell.ctx.store, { "ch.ch1.level": -9, "monitor.1.level": -40, "setup.brightness": 1 });
    expect([
      shell.ctx.store.num("ch.ch1.level", 99),
      shell.ctx.store.num("monitor.1.level", 99),
      shell.ctx.store.num("setup.brightness", 99),
    ]).toEqual([-9, 0, brightness]);
  });

  it("leaves the monitor, the oscillator and the unit's settings alone", async () => {
    const shell = await mount();
    await storeScene(shell.ctx, "Standard", 1);
    await shell.ctx.store.set("scene.Standard.1.title", "take one");
    await shell.ctx.store.set("monitor.1.level", -20);
    await shell.ctx.store.set("osc.on", true);
    await shell.ctx.store.set("setup.brightness", 3);
    await recallScene(shell.ctx, 1);
    expect([
      shell.ctx.store.num("monitor.1.level", 0),
      shell.ctx.store.bool("osc.on", false),
      shell.ctx.store.num("setup.brightness", 0),
    ]).toEqual([-20, true, 3]);
  });

  it("puts back a gain above +40 dB stored with HI-Z off, over a connector whose HI-Z is on", async () => {
    const shell = await mount();
    await shell.ctx.store.set("ch.ch3.gain", 60);
    await storeScene(shell.ctx, "Standard", 1);
    await shell.ctx.store.set("scene.Standard.1.title", "take one");
    await shell.ctx.store.set("ch.ch3.hiZ", true);
    expect(shell.ctx.store.num("ch.ch3.gain", 99), "HI-Z brought it down").toBe(40);
    await recallScene(shell.ctx, 1);
    expect([shell.ctx.store.num("ch.ch3.gain", 99), shell.ctx.store.bool("ch.ch3.hiZ", true)]).toEqual([60, false]);
  });

  it("brings the unit's own mixer back from scene 00, which nothing stores over", async () => {
    const shell = await mount();
    const factory = shell.ctx.store.num("ch.ch1.level", 99);
    await shell.ctx.store.set("ch.ch1.level", -30);
    await shell.ctx.store.set("ch.ch1.gain", 40);
    await recallScene(shell.ctx, 0);
    expect([shell.ctx.store.num("ch.ch1.level", 99), shell.ctx.store.num("ch.ch1.gain", 99)]).toEqual([factory, -8]);
    expect(shell.ctx.store.num("scene.current", -1)).toBe(0);
  });

  it("brings the factory's output patch back from scene 00", async () => {
    // On a URX44V: USB SUB set to MIX 1 came back on STEREO when 00 Initial Data was recalled.
    const shell = await mount();
    const s = shell.ctx.store;
    await s.set("setup.outputPatch.usbSub", "MIX 1");
    await recallScene(shell.ctx, 0);
    expect(s.str("setup.outputPatch.usbSub", "")).toBe("STEREO");
  });

  it("brings the factory's output patch and streaming bus back from P01", async () => {
    // On a URX44V: USB SUB and the streaming bus's source, both set to MIX 1,
    // came back on STEREO when P01 was recalled.
    const shell = await mount();
    const s = shell.ctx.store;
    await s.set("setup.outputPatch.usbSub", "MIX 1");
    await s.set("ch.bus.stream.source", "MIX 1");
    await recallScene(shell.ctx, 101);
    expect([s.str("setup.outputPatch.usbSub", ""), s.str("ch.bus.stream.source", "")]).toEqual(["STEREO", "STEREO"]);
  });

  it("brings an FX channel's and an output bus's BALANCE back from scene 00, and from a scene stored before it moved", async () => {
    const shell = await mount();
    const s = shell.ctx.store;
    const strips = [...shell.ctx.model.inputs, ...shell.ctx.model.outputs].filter((x) => ["fx", "mix", "stereo"].includes(x.kind));
    const paths = strips.map((x) => `ch.${x.id}.balance`);
    const turn = async (): Promise<void> => {
      for (const strip of strips) {
        shell.ctx.nav.openTop({ id: "channel-view", strip: strip.id });
        await flush();
        for (let i = 0; i < 5; i++) {
          shell.root
            .querySelector('.knob-cell[role="slider"][aria-label="BALANCE"]')
            ?.dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowUp", bubbles: true, cancelable: true }));
          await flush();
        }
      }
      expect(paths.map((p) => s.num(p, 99)), "the channel view's BALANCE cell turns each").toEqual(paths.map(() => 5));
    };
    expect(paths).toEqual(["ch.fx1.balance", "ch.fx2.balance", "ch.bus.mix1.balance", "ch.bus.mix2.balance", "ch.bus.stereo.balance"]);

    await s.set("scene.Standard.1.title", "take one");
    await storeScene(shell.ctx, "Standard", 1);
    await turn();
    await recallScene(shell.ctx, 1);
    expect(paths.map((p) => s.num(p, 99)), "a scene stored before it moved").toEqual(paths.map(() => 0));

    await turn();
    await recallScene(shell.ctx, 0);
    expect(paths.map((p) => s.num(p, 99)), "scene 00").toEqual(paths.map(() => 0));
  });

  it("lays P01 over the unit's own mixer, as the unit holds it", async () => {
    const shell = await mount();
    const s = shell.ctx.store;
    const shippedColor = s.str("ch.ch1.color", "");
    await s.set("ch.ch1.color", "Green");
    const stereo = (): string[] => ["ch_5_6", "ch_7_8", "ch_9_10", "ch_11_12"].map((id) => s.str(`ch.${id}.source`, ""));

    await recallScene(shell.ctx, 101);
    expect([s.str("ch.ch1.name", ""), s.num("ch.ch1.gain", 0), s.bool("ch.ch1.comp.on", false), s.str("ch.ch1.eq.low.shape", ""), s.num("ch.ch1.level", 0)]).toEqual([
      "Dyn.Mic",
      40,
      true,
      "HPF",
      LEVEL_MIN_DB,
    ]);
    expect(stereo(), "P01's stereo channels").toEqual(["AUX IN", "USB MAIN A", "USB SUB", "None"]);
    expect([s.str("ch.fx1.effect.type", ""), s.str("ch.fx1.name", "-"), s.bool("ch.fx2.on", true), s.str("ch.fx2.name", "-"), s.str("ch.bus.mix2.name", "")]).toEqual([
      "Rev-X Plate",
      "Reverb",
      false,
      "",
      "MIX3",
    ]);
    expect(s.num("source.usb-main-a.digitalGain", -1), "USB MAIN A's digital gain").toBe(0);
    expect(s.str("ch.ch1.color", ""), "what a preset does not set comes back as the unit ships it").toBe(shippedColor);
    expect([s.num("ch.ch1.eq.high.gain", 99), s.bool("ch.ch1.ssmcs.on", true)], "HIGH shows 0 dB, and SSMCS is off").toEqual([0, false]);
    await s.set("ch.ch1.eq.oneKnob.level", 100);
    expect(s.num("ch.ch1.eq.lowMid.gain", 0), "1-knob's Intensity scales the preset's curve").toBe(-16);
    expect(s.num("ch.ch1.eq.high.gain", 0), "HIGH from the +7 dB the preset keeps under a band at 0 dB").toBe(14);
    await s.set("ch.ch1.eq.oneKnob.level", 25);
    expect(s.num("ch.ch1.eq.lowMid.gain", 0), "from the curve the preset holds at 50").toBe(-4);
  });

  it("lays P02 over the unit's own mixer, as the unit holds it", async () => {
    const shell = await mount();
    const s = shell.ctx.store;
    await recallScene(shell.ctx, 102);
    expect([s.str("ch.ch3.name", ""), s.num("ch.ch3.gain", 0), s.bool("ch.ch3.hiZ", false), s.bool("ch.ch3.eq.on", true)]).toEqual(["Gt./Ba.", 15, true, false]);
    expect(s.str("ch.ch1.name", ""), "P02's CH 1").toBe("Dyn.Mic");
  });

  it("lays P03 over the unit's own mixer, as the unit holds it, and 00 puts the unit's own back", async () => {
    const shell = await mount();
    const s = shell.ctx.store;
    const stereo = (): string[] => ["ch_5_6", "ch_7_8", "ch_9_10", "ch_11_12"].map((id) => s.str(`ch.${id}.source`, ""));
    await s.set("ch.ch1.eq.oneKnob.on", true);

    await recallScene(shell.ctx, 103);
    expect(stereo(), "P03's stereo channels").toEqual(["USB DAW 1/2", "None", "None", "None"]);
    expect([s.str("ch.ch1.recPoint", ""), s.str("ch.ch_5_6.recPoint", ""), s.bool("ch.ch1.eq.oneKnob.on", true), s.bool("ch.bus.mix1.eq.on", true)]).toEqual([
      "PRE GATE",
      "PRE EQ",
      false,
      false,
    ]);
    expect(s.num("scene.current", -1)).toBe(103);

    await recallScene(shell.ctx, 0);
    expect([s.str("ch.ch1.name", ""), s.str("ch.ch1.eq.low.shape", ""), s.str("ch.ch_5_6.source", ""), s.num("source.usb-main-a.digitalGain", 0)]).toEqual([
      "ch 1",
      "L.Shelf",
      "AUX IN",
      -14,
    ]);
  });

  it("lays a preset's channels onto a URX22's, its HI-Z CH 2 taking the preset's CH 3 and the four stereo channels from CH 3/4 in order", async () => {
    const shell = await mount("URX22");
    const s = shell.ctx.store;
    await recallScene(shell.ctx, 101);
    expect(["ch1", "ch2"].map((id) => s.str(`ch.${id}.name`, "")), "P01's CH 1-2").toEqual(["Dyn.Mic", "Dyn.Mic"]);
    await recallScene(shell.ctx, 102);
    expect(["ch1", "ch2"].map((id) => s.str(`ch.${id}.name`, "")), "P02's CH 1-2").toEqual(["Dyn.Mic", "Gt./Ba."]);
    expect([s.bool("ch.ch2.hiZ", false), s.num("ch.ch2.gain", 0), s.bool("ch.ch1.hiZ", true)], "CH 2 on HI-Z at +15 dB, CH 1 not").toEqual([true, 15, false]);
    expect(["ch_3_4", "ch_5_6", "ch_7_8", "ch_9_10"].map((id) => s.str(`ch.${id}.source`, ""))).toEqual(["AUX IN", "USB MAIN A", "USB SUB", "None"]);
    expect(s.has("ch.ch3.name"), "and no channel it does not have").toBe(false);
    await recallScene(shell.ctx, 103);
    expect([s.str("ch.ch2.name", ""), s.str("ch.ch2.recPoint", "")], "P03's CH 2").toEqual(["Gt./Ba.", "PRE GATE"]);
  });

  it.each([0, 101, 102, 103, 104, 107])("puts each MIX's GEQ Link off from factory scene %i, as the unit holds it", async (no) => {
    const shell = await mount();
    const s = shell.ctx.store;
    const links = (): string[] => ["bus.mix1", "bus.mix2", "bus.stereo"].map((id) => s.str(`ch.${id}.geq.link`, ""));
    expect(links(), "the factory unit").toEqual(["Off", "Off", "Off"]);
    await s.set("ch.bus.mix1.geq.link", "L>R");
    await s.set("ch.bus.mix2.geq.link", "R>L");
    expect(links(), "linked before the recall").toEqual(["L>R", "R>L", "Off"]);
    await recallScene(shell.ctx, no);
    expect(links()).toEqual(["Off", "Off", "Off"]);
  });

  it("lays P04 to P07 over 00 Initial Data, as the unit holds them", async () => {
    const shell = await mount();
    const s = shell.ctx.store;
    const names = (ids: string[]): string[] => ids.map((id) => s.str(`ch.${id}.name`, ""));
    const mono = ["ch1", "ch2", "ch3", "ch4"];
    const stereo = ["ch_5_6", "ch_7_8", "ch_9_10", "ch_11_12"];
    const patch = (): string[] => ["usbMainA", "usbMainB", "usbMainC", "usbSub"].map((p) => s.str(`setup.outputPatch.${p}`, ""));

    await recallScene(shell.ctx, 104);
    expect(names(mono), "P04's mono channels").toEqual(["Keys L", "Keys R", "Vocal", "E. Gt"]);
    expect(names(stereo), "P04's stereo channels").toEqual(["DAW PB 1", "DAW PB 2", "Click", "AUX"]);
    expect([s.str("ch.ch1.signalType", ""), s.str("ch.ch1.panBal", ""), s.str("ch.ch4.insFx.effect", ""), s.bool("ch.ch4.hiZ", false)]).toEqual([
      "STEREO",
      "BAL",
      "Clean",
      true,
    ]);
    expect([s.str("ch.ch_5_6.source", ""), s.str("ch.ch_5_6.recPoint", ""), s.bool("ch.ch_7_8.send.bus.stereo.on", true)]).toEqual(["USB DAW 1/2", "PRE EQ", false]);
    expect([s.str("ch.bus.stereo.name", ""), s.num("ch.bus.stereo.level", 0), s.str("ch.bus.mix1.geq.link", "")], "STEREO down, MIX's GEQ Link as 00 holds it").toEqual([
      "Main",
      LEVEL_MIN_DB,
      "Off",
    ]);
    expect(s.num("scene.current", -1)).toBe(104);

    await recallScene(shell.ctx, 105);
    expect(names(mono), "P05's mono channels").toEqual(["Vocal 1", "Vocal 2", "EA. Gt", "E. Gt"]);
    expect([s.bool("ch.ch_9_10.ducker.on", false), s.num("ch.ch_9_10.ducker.decay", 0)], "Music ducked").toEqual([true, 4200]);
    expect(patch(), "P05's output patch").toEqual(["STREAMING", "STEREO", "STEREO", "STREAMING"]);

    await recallScene(shell.ctx, 106);
    expect(names(mono), "P06's mono channels").toEqual(["Talk", "Singing", "Keys L", "Keys R"]);
    expect([s.bool("ch.ch2.phantom", false), s.num("ch.ch2.send.fx1.level", 0)], "Singing on +48V into FX 1").toEqual([true, -20]);
    expect([s.str("ch.bus.stereo.insFx.effect", ""), s.bool("ch.bus.stereo.insFx.on", false)], "STEREO through M.B.Comp").toEqual(["M.B.Comp", true]);
    expect(patch(), "P06's output patch").toEqual(["STREAMING", "MIX 1", "MIX 2", "STREAMING"]);

    await recallScene(shell.ctx, 107);
    expect(names(mono), "P07's mono channels").toEqual(["Talk", "CH 2", "CH 3", "CH 4"]);
    expect(["ch2", "ch3", "ch4"].map((id) => s.num(`ch.${id}.level`, 0)), "with the faders down").toEqual([LEVEL_MIN_DB, LEVEL_MIN_DB, LEVEL_MIN_DB]);
    expect(names(stereo), "P07's stereo channels").toEqual(["Game", "Music", "V. Chat", "USB SUB"]);
    expect(names(["bus.mix1", "bus.mix2"]), "P07's MIX buses").toEqual(["Monitor", "V. Chat"]);
    expect([s.bool("ch.ch1.gate.on", false), s.bool("ch.ch1.send.bus.mix1.on", true)], "Talk gated, and kept off MIX 1").toEqual([true, false]);
  });

  it("keeps the gains P04 to P07 give a voice channel's 1-knob EQ, so its Level scales them and not what it set last", async () => {
    const shell = await mount();
    const s = shell.ctx.store;
    const gains = (): number[] => ["lowMid", "highMid", "high"].map((b) => s.num(`ch.ch3.eq.${b}.gain`, 0));
    await recallScene(shell.ctx, 104);
    expect(gains(), "the curve at Level 50").toEqual([5, -7.3, 4]);
    await s.set("ch.ch3.eq.oneKnob.level", 100);
    expect(gains(), "twice the gains kept").toEqual([10, -14.6, 8]);
    await s.set("ch.ch3.eq.oneKnob.level", 70);
    expect(gains(), "from the gains kept, not from those at 100").toEqual([7, -10.2, 5.6]);
  });

  it("lays P04 to P07 onto a URX22's two mono channels as the unit does, and their stereo channels from CH 3/4 in order", async () => {
    const shell = await mount("URX22");
    const s = shell.ctx.store;
    const names = (ids: string[]): string[] => ids.map((id) => s.str(`ch.${id}.name`, ""));
    const seen: [string[], boolean[]][] = [];
    for (const no of [104, 105, 106, 107]) {
      await recallScene(shell.ctx, no);
      seen.push([names(["ch1", "ch2"]), ["ch1", "ch2"].map((id) => s.bool(`ch.${id}.hiZ`, false))]);
    }
    expect(seen, "each preset's two channels, and whether each is on HI-Z").toEqual([
      [["Vocal", "E. Gt"], [false, true]],
      [["Vocal 1", "EA. Gt"], [false, true]],
      [["Talk", "Singing"], [false, false]],
      [["Talk", "CH 2"], [false, false]],
    ]);
    expect(names(["ch_3_4", "ch_5_6", "ch_7_8", "ch_9_10"]), "P07's stereo channels").toEqual(["Game", "Music", "V. Chat", "USB SUB"]);
    await recallScene(shell.ctx, 104);
    expect([s.str("ch.ch2.insFx.effect", ""), s.bool("ch.ch1.comp.on", false)], "P04's guitar and voice").toEqual(["Clean", true]);
    expect(s.has("ch.ch3.name"), "and no channel it does not have").toBe(false);
  });

  it("brings a source's digital gain the scene does not name back to 0 dB", async () => {
    const shell = await mount();
    const s = shell.ctx.store;
    await s.set("scene.Standard.1.title", "take one");
    await storeScene(shell.ctx, "Standard", 1);
    await s.set("source.usb-daw-1-2.digitalGain", 10);
    await recallScene(shell.ctx, 1);
    expect(s.num("source.usb-daw-1-2.digitalGain", 99), "a stored scene").toBe(0);
    await s.set("source.hdmi.digitalGain", -6);
    await recallScene(shell.ctx, 0);
    expect([s.num("source.hdmi.digitalGain", 99), s.num("source.usb-main-a.digitalGain", 0)], "scene 00").toEqual([0, -14]);
  });

  it("brings a source's digital gain a settings file does not name back to 0 dB", async () => {
    const shell = await mount();
    const s = shell.ctx.store;
    await s.set("source.usb-main-a.digitalGain", 6);
    const file = captureSettings(s);
    await s.set("source.usb-daw-1-2.digitalGain", 10);
    await s.set("source.usb-main-a.digitalGain", -3);
    await applySettings(s, file);
    expect([s.num("source.usb-daw-1-2.digitalGain", 99), s.num("source.usb-main-a.digitalGain", 99)]).toEqual([0, 6]);
  });

  it("recalls Pitch Fix from a scene as its MIDI Control leaves it, and a Custom keyboard under Setting as it was", async () => {
    const shell = await mount();
    const s = shell.ctx.store;
    for (const [p, v] of PITCH_OLD) await s.set(p, v);
    await s.set("scene.Standard.1.title", "older");
    await storeScene(shell.ctx, "Standard", 1);
    await recallScene(shell.ctx, 1);
    expect(pitchRead((p) => s.str(p, ""), (p) => s.bool(p, true))).toEqual(PITCH_PUT_BACK);
  });

  it("leaves out what an older scene holds and the unit does not, and puts back the rest", async () => {
    // A scene stored while every send into STEREO kept a level and a tap, FX 1 an EQ and CH 2 a BALANCE of its own.
    const shell = await mount();
    const s = shell.ctx.store;
    const unheld = ["ch.ch1.send.bus.stereo.level", "ch.ch1.send.bus.stereo.pre", "ch.ch1.send.fx1.balance", "ch.fx1.eq.low.gain", "ch.ch2.balance"];
    await s.set("scene.Standard.1.title", "older");
    await s.set("scene.Standard.1.state", toJson({ ...Object.fromEntries(unheld.map((p) => [p, 5])), "ch.ch1.level": -9 }));
    await recallScene(shell.ctx, 1);
    expect(unheld.filter((p) => s.has(p))).toEqual([]);
    expect(s.num("ch.ch1.level", 0), "the rest comes back").toBe(-9);
  });

  it("puts a GATE, COMP or DUCKER time an older scene holds off its stops on the stop nearest it", async () => {
    // CH 1 and CH 5/6 as an earlier version left them a detent up from where they ship, by that version's steps.
    const shell = await mount();
    const s = shell.ctx.store;
    const older: [string, number][] = [
      ["ch.ch1.gate.attack", 20.27],
      ["ch.ch1.gate.decay", 151.2],
      ["ch.ch1.comp.release", 219],
      ["ch.ch_5_6.ducker.attack", 20.27],
      ["ch.ch_5_6.ducker.decay", 1001],
      ["ch.ch1.ssmcs.comp.attack", 4.124],
    ];
    for (const [p, v] of older) await s.set(p, v);
    await s.set("scene.Standard.1.title", "older");
    await storeScene(shell.ctx, "Standard", 1);
    await recallScene(shell.ctx, 1);
    expect(
      older.map(([p]) => s.num(p, 0)),
      "each on its nearest stop, the SSMCS strip's Attack on its own",
    ).toEqual([20.17, 150.2, 218, 20.17, 1000, 4.122]);
  });

  it("brings a BALANCE an older scene or settings file does not name back to the centre, and puts back one it names", async () => {
    // A scene or a settings file stored before FX 1-2, MIX 1-2 and STEREO shipped a BALANCE, and before their
    // BALANCE was turned, names none for them.
    const shell = await mount();
    const s = shell.ctx.store;
    const absent = ["ch.fx1.balance", "ch.fx2.balance", "ch.bus.mix1.balance", "ch.bus.mix2.balance", "ch.bus.stereo.balance"];
    const read = (): number[] => [...absent, "ch.ch_5_6.balance"].map((p) => s.num(p, 99));
    await s.set("ch.ch_5_6.balance", 9);
    const scene = captureScene(s);
    const file = captureSettings(s);
    for (const p of absent) {
      delete scene[p];
      delete file[p];
    }
    expect(absent.map((p) => s.has(p)), "the unit holds each").toEqual(absent.map(() => true));

    await s.set("scene.Standard.1.title", "older");
    await s.set("scene.Standard.1.state", toJson(scene));
    await s.set("ch.ch_5_6.balance", 0);
    for (const p of absent) await s.set(p, 5);
    await recallScene(shell.ctx, 1);
    expect(read(), "an older scene").toEqual([0, 0, 0, 0, 0, 9]);

    await s.set("ch.ch_5_6.balance", 0);
    for (const p of absent) await s.set(p, 7);
    await applySettings(s, file);
    expect(read(), "an older settings file").toEqual([0, 0, 0, 0, 0, 9]);
  });

  it("puts HOME's [Sends] on ST for a settings file that does not name its destination", async () => {
    // A settings file an earlier version saved left the destination out.
    const shell = await mount();
    const s = shell.ctx.store;
    await s.set("ui.sendsTarget", "MIX1");
    const file = captureSettings(s);
    expect(file["ui.sendsTarget"], "a file saved now names it").toBe("MIX1");
    delete file["ui.sendsTarget"];
    await s.set("ui.sendsTarget", "FX1");
    await applySettings(s, file);
    expect(s.str("ui.sendsTarget", "")).toBe("ST");
  });

  it("brings the unit back on Mix CUE for a settings file saved before the CUE Mode was kept, and puts back one it names", async () => {
    const shell = await mount();
    const s = shell.ctx.store;
    await s.set("monitor.cueMode", "Last CUE");
    const file = captureSettings(s);
    expect(file["monitor.cueMode"], "a file saved now names it").toBe("Last CUE");
    await s.set("monitor.cueMode", "Mix CUE");
    await applySettings(s, file);
    expect(s.str("monitor.cueMode", ""), "the mode a file names").toBe("Last CUE");
    delete file["monitor.cueMode"];
    await applySettings(s, file);
    expect(s.str("monitor.cueMode", ""), "an older file").toBe("Mix CUE");
  });

  it("leaves the CUE Mode where it stands on a recall", async () => {
    const shell = await mount();
    const s = shell.ctx.store;
    await s.set("ch.ch1.level", -10);
    await s.set("scene.Standard.1.title", "CUE MODE");
    await storeScene(shell.ctx, "Standard", 1);
    await s.set("monitor.cueMode", "Last CUE");
    await s.set("ch.ch1.level", 0);
    await recallScene(shell.ctx, 1);
    expect(s.num("ch.ch1.level", 0), "the scene is recalled").toBe(-10);
    expect(s.str("monitor.cueMode", "")).toBe("Last CUE");
  });

  it("leaves HOME's [Sends] where it stands on a recall", async () => {
    // As on the unit: a scene stored on MIX 1 and recalled over FX 1 leaves FX 1 (URX44V, 2026-10-04).
    const shell = await mount();
    const s = shell.ctx.store;
    await s.set("ui.sendsTarget", "MIX1");
    await s.set("ch.ch1.level", -10);
    await s.set("scene.Standard.1.title", "SENDS");
    await storeScene(shell.ctx, "Standard", 1);
    await s.set("ui.sendsTarget", "FX1");
    await s.set("ch.ch1.level", 0);
    await recallScene(shell.ctx, 1);
    expect(s.num("ch.ch1.level", 0), "the scene is recalled").toBe(-10);
    expect(s.str("ui.sendsTarget", "")).toBe("FX1");
  });

  it.each([
    ["ch.ch1", "Compander-H", 300, 304],
    ["ch.bus.stereo", "Compander-S", 300, 304],
    ["ch.bus.mix1", "Compander-H", 300, 304],
    ["ch.bus.mix2", "Compander-S", 300, 304],
    ["ch.bus.stereo", "M.B.Comp", 100, 100],
  ])("puts %s's %s release an older scene holds back on the compander's stops alone", async (base, effect, held, back) => {
    // A scene stored by an earlier version, which stopped the compander's release on every millisecond under a second.
    const shell = await mount();
    const s = shell.ctx.store;
    await s.set(`${base}.insFx.effect`, effect);
    await s.set(`${base}.insFx.release`, held);
    await s.set("scene.Standard.1.title", "older");
    await storeScene(shell.ctx, "Standard", 1);
    await recallScene(shell.ctx, 1);
    expect(s.num(`${base}.insFx.release`, 0)).toBe(back);
  });

  it("puts an SSMCS frequency, Attack or Release an older scene holds off the stops on the stop nearest it", async () => {
    // CH 1's strip as an earlier version shipped it, with LOW at that version's top and MID on one of its stops.
    const shell = await mount();
    const s = shell.ctx.store;
    const older: [string, number][] = [
      ["ch.ch1.ssmcs.sc.freq", 89],
      ["ch.ch1.ssmcs.eq.low.freq", 1002],
      ["ch.ch1.ssmcs.eq.mid.freq", 946],
      ["ch.ch1.ssmcs.eq.high.freq", 10024],
      ["ch.ch1.ssmcs.comp.attack", 4.124],
      ["ch.ch1.ssmcs.comp.release", 91.6],
      ["ch.ch1.comp.attack", 4.124],
    ];
    for (const [p, v] of older) await s.set(p, v);
    await s.set("scene.Standard.1.title", "older");
    await storeScene(shell.ctx, "Standard", 1);
    await recallScene(shell.ctx, 1);
    expect(
      older.map(([p]) => s.num(p, 0)),
      "the strip's on its stops, and the COMP's own Attack on its own",
    ).toEqual([90, 1000, 950, 10000, 4.122, 92, 4.122]);
  });

  it("stores the mixer when a number is named for the first time", async () => {
    const shell = await mount();
    await shell.ctx.store.set("ch.ch3.level", -7);
    await shell.ctx.store.set("ch.ch1.ssmcs.comp.ratio", Number.POSITIVE_INFINITY);
    shell.ctx.nav.push({ id: "scene" });
    shell.ctx.nav.push({ id: "scene.list" });
    await shell.ctx.store.set("scene.selected", 2);
    await flush();
    [...shell.root.querySelectorAll<HTMLElement>(".scene-actions .btn")].find((b) => b.textContent === "Store")?.click();
    await flush();
    const field = shell.root.querySelector<HTMLElement>(".title-field");
    expect(field, "the title sheet opens on a number that holds nothing").not.toBeNull();
    [...shell.root.querySelectorAll<HTMLElement>(".pick-dialog-ok")][0]?.click();
    await flush();
    // The store stands `Scene store is in progress...` over the list for a while:
    // run it to its end here, rather than leave it to go off after this file is done.
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
    try {
      [...shell.root.querySelectorAll<HTMLElement>(".dialog-actions .btn")].find((b) => b.textContent === "OK")?.click();
      for (let i = 0; i < 5; i++) await Promise.resolve();
      vi.advanceTimersByTime(SHORT_PROGRESS_MS);
    } finally {
      vi.useRealTimers();
    }
    await flush();
    expect(shell.root.querySelector('.dialog-overlay[role="status"]'), "the store in progress is over").toBeNull();

    await shell.ctx.store.set("ch.ch3.level", 0);
    await shell.ctx.store.set("ch.ch1.ssmcs.comp.ratio", 40);
    await recallScene(shell.ctx, 2);
    expect(shell.ctx.store.num("ch.ch3.level", 99)).toBe(-7);
    expect(shell.ctx.store.num("ch.ch1.ssmcs.comp.ratio", 0), "a ratio at the top of its travel too").toBe(Number.POSITIVE_INFINITY);
  });
});

describe("a recall puts back what the stored copy holds", () => {
  // An edit carries other writes with it (Sync's delay time, a linked pair's
  // partner). Putting a stored copy back is not an edit: every value comes back
  // as it was stored, whatever order the copy holds them in.
  const targets = [
    ["scene", async (shell: Shell, apply: () => Promise<void>) => {
      await shell.ctx.store.set("scene.Standard.1.title", "take one");
      await storeScene(shell.ctx, "Standard", 1);
      await apply();
      await recallScene(shell.ctx, 1);
    }],
    ["settings file", async (shell: Shell, apply: () => Promise<void>) => {
      const saved = captureSettings(shell.ctx.store);
      await apply();
      await applySettings(shell.ctx.store, saved);
    }],
  ] as const;

  for (const [target, roundTrip] of targets) {
    for (const type of ["Mono Delay", "Ping Pong"]) {
      it(`keeps a ${type} time turned by hand under Sync (${target})`, async () => {
        const shell = await mount();
        const store = shell.ctx.store;
        await store.set("ch.fx2.effect.type", type);
        await store.set("ch.fx2.effect.bpm", 120);
        await store.set("ch.fx2.effect.note", "1/4");
        await store.set("ch.fx2.effect.sync", true);
        expect(store.num("ch.fx2.effect.delay", 0), "Sync set the time from the note").toBe(500);
        await store.set("ch.fx2.effect.delay", 505);
        await roundTrip(shell, async () => {
          await store.set("ch.fx2.effect.sync", false);
          await store.set("ch.fx2.effect.delay", 600);
        });
        expect([store.num("ch.fx2.effect.delay", 0), store.bool("ch.fx2.effect.sync", false)]).toEqual([505, true]);
      });
    }

    it(`keeps two channels stored apart over a linked pair (${target})`, async () => {
      const shell = await mount();
      const store = shell.ctx.store;
      await store.set("ch.ch1.level", -10);
      await store.set("ch.ch2.level", -20);
      const strip = unitById("URX44V").inputs[0];
      if (!strip) throw new Error("no CH 1");
      await roundTrip(shell, async () => {
        setSignalType(shell.ctx, strip, "STEREO");
        await flush();
        expect(store.num("ch.ch2.level", 0), "linking put the pair on CH 1's values").toBe(-10);
      });
      expect([store.num("ch.ch1.level", 0), store.num("ch.ch2.level", 0), store.str("ch.ch2.signalType", "")]).toEqual([
        -10,
        -20,
        "MONO x 2",
      ]);
    });
  }

  const UNREADABLE: ParamValue[] = [
    "[]",
    "[1]",
    "{",
    "42",
    "null",
    '{"ch.ch1.level":[1]}',
    '{"ch.ch1.level":null}',
    '{"ch.ch1.level":-9,"ch.ch1.name":{}}',
    42,
    0,
    false,
    true,
  ];
  it.each((["Standard", "Simple"] as const).flatMap((bank) => UNREADABLE.map((held) => [bank, held] as const)))(
    "recalls nothing from a number in %s holding %j, which is no mixer: the mixer and the scene recalled stay",
    async (bank, held) => {
      const shell = await mount();
      const store = shell.ctx.store;
      await store.set(`scene.${bank}.1.title`, "unreadable");
      await store.set(`scene.${bank}.1.state`, held);
      await store.set("source.usb-main-a.digitalGain", -12);
      await store.set("ch.ch1.level", -3);
      const recalled = store.num("scene.current", -1);
      await recallScene(shell.ctx, 1);
      expect([store.num("source.usb-main-a.digitalGain", 0), store.num("ch.ch1.level", 0), store.num("scene.current", -1)]).toEqual([-12, -3, recalled]);
    },
  );

  // A stored record names each scene memory's mixer by its place in `shared`.
  const NAMED: [string, string[], number, number][] = [
    ["a place holding nothing", [], -3, 0],
    ["the place holding its mixer", [toJson({ "ch.ch1.level": -9 })], -9, 1],
  ];
  const unitText = (values: Record<string, unknown>, shared: string[]): string => JSON.stringify({ version: 1, model: "URX44V", values, shared });

  it.each(NAMED)("recalls a scene memory a stored record names by %s as that place has it", async (_, shared, level, current) => {
    const shell = await mount();
    const store = shell.ctx.store;
    await store.set("ch.ch1.level", -3);
    // A value that is no scene memory, naming a place that holds nothing, is not put back.
    const values = { "scene.Standard.1.title": "Live", "scene.Standard.1.state": { shared: 0 }, "ch.ch1.level": { shared: 5 } };
    await restore(store, "URX44V", { token: null, model: "URX44V", unit: unitText(values, shared) });
    expect(store.get<ParamValue>("ch.ch1.level", 0), "CH 1 as it was").toBe(-3);
    await recallScene(shell.ctx, 1);
    expect([store.num("ch.ch1.level", 0), store.num("scene.current", -1)]).toEqual([level, current]);
  });

  it.each(NAMED)("recalls a scene memory a settings file on the card in a stored record names by %s as that place has it", async (_, shared, level, current) => {
    const shell = await mount();
    const store = shell.ctx.store;
    const entry: CardEntry = { name: "Live.urxf", kind: "data", seconds: 0, tracks: 0, stamp: "", dir: "/" };
    await writeCard(store, [entry]);
    const file = { "scene.Standard.1.title": "Live", "scene.Standard.1.state": { shared: 0 } };
    await restore(store, "URX44V", { token: null, model: "URX44V", unit: unitText({ "sd.card": store.str("sd.card", ""), [filePath(entry)]: file }, shared) });
    await applySettings(store, fromJson(store.str(filePath(entry), "")) as Record<string, ParamValue>);
    await store.set("ch.ch1.level", -3);
    await store.set("scene.current", 0);
    await recallScene(shell.ctx, 1);
    expect([store.num("ch.ch1.level", 0), store.num("scene.current", -1)]).toEqual([level, current]);
  });

  it("recalls a stored copy holding an infinite ratio, which is a mixer", async () => {
    const shell = await mount();
    const store = shell.ctx.store;
    await store.set("scene.Standard.1.title", "top");
    await store.set("scene.Standard.1.state", toJson({ "ch.ch1.level": -9, "ch.ch1.ssmcs.comp.ratio": Number.POSITIVE_INFINITY }));
    await recallScene(shell.ctx, 1);
    expect([store.num("ch.ch1.level", 0), store.num("ch.ch1.ssmcs.comp.ratio", 0), store.num("scene.current", -1)]).toEqual([-9, Number.POSITIVE_INFINITY, 1]);
  });

  it("still marks a number holding a title and no stored copy as recalled, and puts nothing back", async () => {
    const shell = await mount();
    const store = shell.ctx.store;
    await store.set("scene.Standard.1.title", "a title alone");
    await store.set("ch.ch1.level", -3);
    expect(store.num("scene.current", -1), "another scene recalled before").not.toBe(1);
    await recallScene(shell.ctx, 1);
    expect([store.num("ch.ch1.level", 0), store.num("scene.current", -1)]).toEqual([-3, 1]);
  });
});

describe("what SCENE LIST's rows tell assistive technology", () => {
  it("describes each row by the marks it carries: the factory, the padlock and the recalled scene's glyph", async () => {
    const shell = await mount();
    const s = shell.ctx.store;
    await s.set("scene.Standard.1.title", "Prot");
    await s.set("scene.Standard.2.title", "Open");
    shell.ctx.nav.push({ id: "scene" });
    shell.ctx.nav.push({ id: "scene.list" });
    await flush();
    const rows = (): HTMLElement[] => [...shell.root.querySelectorAll<HTMLElement>(".scene-list .list-row")];
    // 00 and P04, then 01 and 02 below P04 to P07.
    const described = (): (string | null)[] => [0, 1, 5, 6].map((i) => rows()[i]?.getAttribute("aria-description") ?? null);
    const button = (label: string): HTMLElement | undefined =>
      [...shell.root.querySelectorAll<HTMLElement>(".scene-actions .btn")].find((b) => (b.getAttribute("aria-label") ?? b.textContent) === label);
    const tap = async (node: HTMLElement | undefined): Promise<void> => {
      node?.click();
      await flush();
    };
    expect(described(), "00 and P04 ship with the unit and 00 is the one recalled; 01 and 02 carry no mark").toEqual([
      "recalled, factory scene",
      "factory scene",
      null,
      null,
    ]);

    await tap(rows()[5]);
    await s.set("ui.sceneMenu", "Edit");
    await flush();
    expect(button("Protect")?.getAttribute("aria-pressed"), "[Protect] before it is pressed").toBe("false");
    await tap(button("Protect"));
    expect(s.num("scene.Standard.1.protect", 0)).toBe(1);
    expect(button("Protect")?.getAttribute("aria-pressed"), "[Protect] once 01 is protected").toBe("true");
    expect(described(), "the Edit tab draws no recalled glyph").toEqual(["factory scene", "factory scene", "protected", null]);

    await s.set("ui.sceneMenu", "Store/Recall");
    await flush();
    await tap(rows()[6]);
    await tap(button("Recall"));
    await tap([...shell.root.querySelectorAll<HTMLElement>("[role=dialog] .btn")].find((b) => b.textContent === "OK"));
    await flush();
    expect(s.num("scene.current", -1)).toBe(2);
    expect(described(), "02 recalled").toEqual(["factory scene", "factory scene", "protected", "recalled"]);
  });

  it("names the list, whose rows the arrow keys, Home and End step the focus along, the selection staying where it is", async () => {
    const shell = await mount();
    document.body.appendChild(shell.root);
    try {
      shell.ctx.nav.push({ id: "scene" });
      shell.ctx.nav.push({ id: "scene.list" });
      await flush();
      const body = shell.root.querySelector(".scene-list .list-body");
      const rows = [...shell.root.querySelectorAll<HTMLElement>(".scene-list .list-row")];
      /** A key going down on the row holding the focus: whether the list took it, and the rows that hold the focus and the selection then. */
      const key = (name: string): (boolean | number)[] => {
        const ev = new KeyboardEvent("keydown", { key: name, bubbles: true, cancelable: true });
        document.activeElement?.dispatchEvent(ev);
        return [ev.defaultPrevented, rows.indexOf(document.activeElement as HTMLElement), shell.ctx.store.num("scene.selected", 0)];
      };
      // 00, P04 to P07 and 01 to 63.
      expect([body?.getAttribute("role"), body?.getAttribute("aria-label"), rows.length]).toEqual(["listbox", "Scene List", 68]);
      rows[0]?.focus();
      const seen = ["ArrowDown", "ArrowDown", "ArrowUp", "End", "ArrowDown", "Home", "ArrowUp", "ArrowRight"].map((name) => [name, ...key(name)]);
      expect(seen).toEqual([
        ["ArrowDown", true, 1, 0],
        ["ArrowDown", true, 2, 0],
        ["ArrowUp", true, 1, 0],
        ["End", true, 67, 0],
        ["ArrowDown", true, 67, 0],
        ["Home", true, 0, 0],
        ["ArrowUp", true, 0, 0],
        ["ArrowRight", false, 0, 0],
      ]);
      const selected = [...shell.root.querySelectorAll(".scene-list .list-row")].map((r) => r.getAttribute("aria-selected")).indexOf("true");
      expect([shell.ctx.store.num("scene.selected", 0), selected], "the selection where it was").toEqual([0, 0]);
      (body as HTMLElement | null)?.focus();
      expect([document.activeElement === body, ...key("ArrowDown")], "the list itself takes the key to scroll by").toEqual([true, true, -1, 0]);
    } finally {
      shell.destroy();
      shell.root.remove();
    }
  });
});

describe("a settings file load and the CUE Mode", () => {
  const byText = (root: ParentNode, sel: string, text: string): HTMLElement | null =>
    [...root.querySelectorAll<HTMLElement>(sel)].find((b) => b.textContent === text) ?? null;

  /** Save the unit as it stands to `name`.urxf from SAVE/LOAD, as the page does. */
  async function saveAs(shell: Shell, name: string): Promise<void> {
    shell.ctx.nav.home();
    shell.ctx.nav.push({ id: "microsd" });
    shell.ctx.nav.push({ id: "microsd.saveload" });
    await flush();
    byText(shell.root, ".sd-actions .btn", "Save as")?.click();
    await flush();
    await shell.ctx.store.set("ui.titleEntry.text", name);
    await flush();
    shell.root.querySelector<HTMLElement>(".pick-dialog-ok")?.click();
    await flush();
    expect(readCard(shell.ctx.store).some((e) => e.name === `${name}.urxf`), "the file is on the card").toBe(true);
  }

  /** Load `name`.urxf from SAVE/LOAD's [Load], and let it finish. */
  async function load(shell: Shell, name: string): Promise<void> {
    shell.ctx.nav.home();
    shell.ctx.nav.push({ id: "microsd" });
    shell.ctx.nav.push({ id: "microsd.saveload" });
    await shell.ctx.store.set("sd.selectedFile", readCard(shell.ctx.store).findIndex((e) => e.name === `${name}.urxf`));
    await flush();
    const button = byText(shell.root, ".sd-actions .btn", "Load");
    if (!button) throw new Error("no [Load]");
    button.click();
    for (let i = 0; i < 20; i++) await flush();
  }

  const cued = (shell: Shell): string[] => [...shell.ctx.model.inputs, ...shell.ctx.model.outputs].filter((x) => shell.ctx.store.bool(`ch.${x.id}.cue`, false)).map((x) => x.id);
  const press = (shell: Shell, id: string): void => {
    const strip = [...shell.ctx.model.inputs, ...shell.ctx.model.outputs].find((x) => x.id === id);
    if (!strip) throw new Error(`no ${id}`);
    toggleCue(shell.ctx, strip);
  };

  it("takes every cue out where the file switches the CUE Mode", async () => {
    const shell = await mount();
    setCueMode(shell.ctx, "Last CUE");
    await saveAs(shell, "LAST");
    setCueMode(shell.ctx, "Mix CUE");
    press(shell, "ch1");
    press(shell, "ch2");
    await flush();
    expect(cued(shell)).toEqual(["ch1", "ch2"]);
    await load(shell, "LAST");
    expect([shell.ctx.store.str("monitor.cueMode", ""), ...cued(shell)]).toEqual(["Last CUE"]);
  });

  it("leaves the cues where they stand where the file keeps the CUE Mode", async () => {
    const shell = await mount();
    await saveAs(shell, "MIX");
    press(shell, "ch1");
    press(shell, "ch2");
    await flush();
    await load(shell, "MIX");
    expect([shell.ctx.store.str("monitor.cueMode", ""), ...cued(shell)]).toEqual(["Mix CUE", "ch1", "ch2"]);
  });
});

describe("drawing the glass over a recall and a load", () => {
  const byText = (root: ParentNode, sel: string, text: string): HTMLElement | null =>
    [...root.querySelectorAll<HTMLElement>(sel)].find((b) => b.textContent === text) ?? null;
  /** Let the timers run until `done` holds, and once more for the drawing it asked for. */
  const settle = async (done: () => boolean): Promise<void> => {
    for (let i = 0; i < 50 && !done(); i++) await flush();
    if (!done()) throw new Error("never settled");
    await flush();
  };
  async function recallRow(shell: Shell, bank: "Simple" | "Standard", no: string, current: number): Promise<number> {
    shell.ctx.nav.home();
    shell.ctx.nav.push({ id: "scene" });
    shell.ctx.nav.push({ id: "scene.list" });
    await flush();
    byText(shell.root, ".scene-banks .btn", bank)?.click();
    await flush();
    [...shell.root.querySelectorAll<HTMLElement>(".scene-list .list-row")].find((r) => r.querySelector(".scene-no")?.textContent?.endsWith(no))?.click();
    await flush();
    const recall = byText(shell.root, ".scene-actions .btn", "Recall");
    if (!recall) throw new Error(`no [Recall] on ${bank} ${no}`);
    const render = vi.spyOn(shell, "render");
    recall.click();
    await settle(() => shell.ctx.store.num("scene.current", -1) === current);
    const renders = render.mock.calls.length;
    render.mockRestore();
    return renders;
  }

  it("draws the glass a few times for a recall of P01 and a load of a settings file, not once for every value put back", async () => {
    const shell = await mount();
    const s = shell.ctx.store;
    const reference = await mount();
    await recallScene(reference.ctx, 101);

    const p01 = await recallRow(shell, "Simple", "P01", 101);
    expect(captureScene(s), "P01's mixer, every value of it").toEqual(captureScene(reference.ctx.store));
    expect(s.str("ch.ch1.name", ""), "P01's CH 1").toBe("Dyn.Mic");

    // A settings file written with P01 in force, loaded over 00.
    shell.ctx.nav.home();
    shell.ctx.nav.push({ id: "microsd" });
    shell.ctx.nav.push({ id: "microsd.saveload" });
    await flush();
    const saved = captureSettings(s);
    byText(shell.root, ".sd-actions .btn", "Save as")?.click();
    await flush();
    await s.set("ui.titleEntry.text", "P1");
    await flush();
    shell.root.querySelector<HTMLElement>(".pick-dialog-ok")?.click();
    await flush();
    expect(readCard(s).some((e) => e.name === "P1.urxf"), "the file is on the card").toBe(true);
    const back = await recallRow(shell, "Standard", "00", 0);
    shell.ctx.nav.home();
    shell.ctx.nav.push({ id: "microsd" });
    shell.ctx.nav.push({ id: "microsd.saveload" });
    await s.set("sd.selectedFile", readCard(s).findIndex((e) => e.name === "P1.urxf"));
    await flush();
    const load = byText(shell.root, ".sd-actions .btn", "Load");
    if (!load) throw new Error("no [Load]");
    const render = vi.spyOn(shell, "render");
    load.click();
    await settle(() => s.num("scene.current", -1) === 101);
    const loaded = render.mock.calls.length;
    render.mockRestore();
    expect(captureSettings(s), "the file's values, every one").toEqual(saved);

    expect(Math.max(p01, back, loaded), `drawn ${JSON.stringify({ p01, back, loaded })}`).toBeLessThanOrEqual(3);
  });
});

describe("the SCENE LIST", () => {
  it("stays where it was scrolled when a row is touched, and opens the other bank at its top", async () => {
    const shell = await mount();
    shell.ctx.nav.push({ id: "scene" });
    shell.ctx.nav.push({ id: "scene.list" });
    await flush();
    const body = (): HTMLElement | null => shell.root.querySelector<HTMLElement>(".scene-list .list-body");
    const before = body();
    if (before) before.scrollTop = 1400;
    // 40 stands below 00 and P04 to P07.
    before?.querySelectorAll<HTMLElement>(".list-row")[44]?.click();
    await flush();
    expect(shell.ctx.store.num("scene.selected", -1)).toBe(40);
    expect(body(), "the touch drew the list again").not.toBe(before);
    expect(body()?.scrollTop, "the row touched stays in view").toBe(1400);

    [...shell.root.querySelectorAll<HTMLElement>(".scene-bank")].find((b) => b.textContent === "Simple")?.click();
    await flush();
    expect(body()?.scrollTop, "Simple's list from its first row").toBe(0);
  });

  it("stays where it was scrolled for the arrow keys a row takes to step the focus, and scrolls for one the list itself holds", async () => {
    const shell = await mount();
    document.body.appendChild(shell.root);
    try {
      shell.ctx.nav.push({ id: "scene" });
      shell.ctx.nav.push({ id: "scene.list" });
      await flush();
      const body = shell.root.querySelector<HTMLElement>(".scene-list .list-body");
      const rows = [...shell.root.querySelectorAll<HTMLElement>(".scene-list .list-row")];
      /** A key going down where the focus stands: the row holding the focus then, and how far the list is scrolled. */
      const key = (name: string): (string | number | undefined)[] => {
        document.activeElement?.dispatchEvent(new KeyboardEvent("keydown", { key: name, bubbles: true, cancelable: true }));
        return [name, rows.indexOf(document.activeElement as HTMLElement), body?.scrollTop];
      };
      if (body) body.scrollTop = 380;
      rows[10]?.focus();
      expect(["ArrowDown", "ArrowDown", "ArrowUp"].map(key)).toEqual([
        ["ArrowDown", 11, 380],
        ["ArrowDown", 12, 380],
        ["ArrowUp", 11, 380],
      ]);
      body?.focus();
      const [, held, scrolled] = key("ArrowDown");
      expect([held, Number(scrolled) > 380], "the list holding the focus scrolls on").toEqual([-1, true]);
    } finally {
      shell.destroy();
      shell.root.remove();
    }
  });
});
