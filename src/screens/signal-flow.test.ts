import { describe, expect, it, vi } from "vitest";
import { DeviceStore } from "../device/store";
import { SimTransport } from "../device/sim-transport";
import { factoryState } from "../model/defaults";
import { geqBandPath } from "../model/geq";
import { bandResponse } from "../model/eq-response";
import { CLIP_DB, OVER_DB, insertCurveGainDb, insertDetector } from "../model/levels";
import { panLawDb } from "../model/pan-law";
import { unitById } from "../model/units";
import { blockReduction, meterLevels, shownLevels } from "./meters";
import { guitarOutputDb } from "../model/effects";
import { CUE_METER, drawAtOneMoment, flowCtx, gateSpec, listenedTap, tapId } from "./signal-flow";

// The synthetic signal is carried through the mixer the way the unit routes it.
// Each case reads two meters at one moment, so the signal's own wander cancels
// out of the difference between them.

const AT = 1_700_000_000_000;

async function unit(model: "URX44V" | "URX22" = "URX44V"): Promise<DeviceStore> {
  const store = new DeviceStore();
  await store.attach(new SimTransport(factoryState(unitById(model))));
  return store;
}

/** Leave only `keep` of the input channels on a source; every other one on None. */
async function only(store: DeviceStore, ...keep: (string | string[])[]): Promise<void> {
  const kept = keep.flat();
  for (const id of ["ch1", "ch2", "ch3", "ch4", "ch_5_6", "ch_7_8", "ch_9_10", "ch_11_12"]) {
    if (!kept.includes(id)) await store.set(`ch.${id}.source`, "None");
  }
}

const read = (store: DeviceStore, id: string, at = AT): number[] => meterLevels(store, id, 2, at);
const mono = (store: DeviceStore, id: string, at = AT): number => meterLevels(store, id, 1, at)[0] ?? -96;
const SILENT = -96;

describe("the input sources", () => {
  it("put out -26 dB at their shipped D.Gain, give or take the wander, on every source a stereo channel ships on", async () => {
    const store = await unit();
    for (const id of ["ch_5_6", "ch_7_8", "ch_9_10", "ch_11_12"]) {
      for (let t = 0; t < 20_000; t += 997) {
        for (const db of read(store, tapId(id, "input"), AT + t)) {
          expect(db, `${id} at +${t} ms`).toBeGreaterThanOrEqual(-26 - 7.01);
          expect(db, `${id} at +${t} ms`).toBeLessThanOrEqual(-26 + 7.01);
        }
      }
    }
  });

  it("move with the source's D.Gain, which every channel on the source shares", async () => {
    const store = await unit();
    await store.set("ch.ch3.source", "USB MAIN A");
    const before = [mono(store, tapId("ch3", "input")), read(store, tapId("ch_7_8", "input"))[0] ?? SILENT];
    await store.set("source.usb-main-a.digitalGain", -4);
    const after = [mono(store, tapId("ch3", "input")), read(store, tapId("ch_7_8", "input"))[0] ?? SILENT];
    expect(after.map((db, i) => db - (before[i] ?? 0))).toEqual([10, 10].map((v) => expect.closeTo(v, 9)));
  });

  it("give a mono channel its own side of a stereo source: an odd channel the left, an even one the right", async () => {
    const store = await unit();
    await store.set("ch.ch3.source", "USB MAIN A");
    await store.set("ch.ch4.source", "USB MAIN A");
    const [l, r] = read(store, tapId("ch_7_8", "input"));
    expect([mono(store, tapId("ch3", "input")), mono(store, tapId("ch4", "input"))]).toEqual([l, r]);
  });

  it("sound microSD Playback only while a file plays, and None not at all", async () => {
    const store = await unit();
    await store.set("ch.ch_5_6.source", "microSD Playback");
    expect(read(store, tapId("ch_5_6", "input"))).toEqual([SILENT, SILENT]);
    await store.set("sd.playing", true);
    expect(Math.max(...read(store, tapId("ch_5_6", "input")))).toBeGreaterThan(-40);
    await store.set("ch.ch_5_6.source", "None");
    expect(read(store, tapId("ch_5_6", "input"))).toEqual([SILENT, SILENT]);
  });
});

describe("a channel into the stereo bus", () => {
  it("places a mono channel by the unit's pan law at every step", async () => {
    const store = await unit();
    await only(store, "ch3");
    await store.set("ch.ch3.source", "USB MAIN A");
    for (const pan of [-63, -40, -8, 0, 8, 40, 63]) {
      await store.set("ch.ch3.pan", pan);
      const input = mono(store, tapId("ch3", "input"));
      const [l, r] = panLawDb(pan);
      const expected = [l, r].map((g) => (g === Number.NEGATIVE_INFINITY ? SILENT : input + g));
      expect(read(store, tapId("bus.stereo", "sum")), `PAN ${pan}`).toEqual(expected.map((v) => expect.closeTo(v, 6)));
    }
    expect(panLawDb(-63)).toEqual([3, Number.NEGATIVE_INFINITY]);
    expect(panLawDb(32)).toEqual([-6, 1.5]);
  });

  it("takes each side of a stereo channel by its own side of the balance, with nothing crossing over", async () => {
    const store = await unit();
    await only(store, "ch_7_8");
    await store.set("ch.ch_7_8.balance", -63);
    const [inL] = read(store, tapId("ch_7_8", "input"));
    expect(read(store, tapId("bus.stereo", "sum"))).toEqual([expect.closeTo((inL ?? 0) + 3, 6), SILENT]);
  });

  it("puts a linked pair on its balance each channel on its own side: the odd one left, the even one right", async () => {
    const store = await unit();
    await only(store, "ch3", "ch4");
    for (const id of ["ch3", "ch4"]) {
      await store.set(`ch.${id}.source`, "USB MAIN A");
      await store.set(`ch.${id}.signalType`, "STEREO");
      await store.set(`ch.${id}.panBal`, "BAL");
    }
    await store.set("ch.ch3.balance", 0);
    const [l, r] = read(store, tapId("bus.stereo", "sum"));
    expect([l, r]).toEqual([mono(store, tapId("ch3", "input")), mono(store, tapId("ch4", "input"))].map((v) => expect.closeTo(v, 6)));
  });

  it("stops at the channel's [ON], its fader and its assign to the stereo bus", async () => {
    const store = await unit();
    await only(store, "ch_7_8");
    const [inL = 0] = read(store, tapId("ch_7_8", "input"));
    await store.set("ch.ch_7_8.level", -20);
    expect(read(store, tapId("bus.stereo", "sum"))[0]).toBeCloseTo(inL - 20, 6);
    await store.set("ch.ch_7_8.send.bus.stereo.on", false);
    expect(read(store, tapId("bus.stereo", "sum"))).toEqual([SILENT, SILENT]);
    await store.set("ch.ch_7_8.send.bus.stereo.on", true);
    await store.set("ch.ch_7_8.on", false);
    expect(read(store, tapId("bus.stereo", "sum"))).toEqual([SILENT, SILENT]);
  });
});

describe("signals meeting on a bus", () => {
  it("add as amplitudes where they are the same signal, and cancel where one is inverted", async () => {
    const store = await unit();
    await only(store, "ch3", "ch_7_8");
    await store.set("ch.ch3.source", "USB MAIN A");
    await store.set("ch.ch3.pan", -63);
    await store.set("ch.ch_7_8.balance", -63);
    const one = mono(store, tapId("ch3", "input")) + 3;
    expect(read(store, tapId("bus.stereo", "sum"))[0]).toBeCloseTo(one + 20 * Math.log10(2), 6);
    await store.set("ch.ch3.phase", true);
    expect(read(store, tapId("bus.stereo", "sum"))[0]).toBe(SILENT);
  });

  it("add as powers where they are different signals", async () => {
    const store = await unit();
    await only(store, "ch_7_8", "ch_9_10");
    await store.set("ch.ch_7_8.balance", -63);
    await store.set("ch.ch_9_10.balance", -63);
    const [a = 0] = read(store, tapId("ch_7_8", "input"));
    const [b = 0] = read(store, tapId("ch_9_10", "input"));
    const power = 10 * Math.log10(10 ** ((a + 3) / 10) + 10 ** ((b + 3) / 10));
    expect(read(store, tapId("bus.stereo", "sum"))[0]).toBeCloseTo(power, 6);
  });

  it("add a sine oscillator to another signal as amplitudes, and pink noise as powers", async () => {
    const store = await unit();
    await only(store, "ch_7_8");
    await store.set("ch.ch_7_8.balance", -63);
    await store.set("osc.on", true);
    await store.set("osc.level", -20);
    const [a = 0] = read(store, tapId("ch_7_8", "input"));
    const amp = (db: number): number => 10 ** (db / 20);
    expect(read(store, tapId("bus.stereo", "sum"))[0]).toBeCloseTo(20 * Math.log10(amp(a + 3) + amp(-20)), 6);
    await store.set("osc.mode", "Pink Noise");
    expect(read(store, tapId("bus.stereo", "sum"))[0]).toBeCloseTo(10 * Math.log10(10 ** ((a + 3) / 10) + 10 ** (-22 / 10)), 6);
  });
});

describe("the sends", () => {
  it("take PRE after the EQ and before the fader, POST after it, and neither once the channel's [ON] is off", async () => {
    const store = await unit();
    await only(store, "ch3");
    await store.set("ch.ch3.source", "USB MAIN A");
    await store.set("ch.ch3.send.bus.mix1.level", 0);
    await store.set("ch.ch3.eq.lowMid.gain", 6);
    const pre = mono(store, tapId("ch3", "preFader"));
    await store.set("ch.ch3.level", -20);
    expect(read(store, tapId("bus.mix1", "sum"))[0], "POST").toBeCloseTo(pre - 20, 6);
    await store.set("ch.ch3.send.bus.mix1.pre", true);
    expect(read(store, tapId("bus.mix1", "sum"))[0], "PRE").toBeCloseTo(pre, 6);
    await store.set("ch.ch3.on", false);
    expect(read(store, tapId("bus.mix1", "sum")), "[ON] off").toEqual([SILENT, SILENT]);
  });

  it("place a send into a MIX bus by its own position, or by the channel's on FIXED and on Pan Link", async () => {
    const store = await unit();
    await only(store, "ch3");
    await store.set("ch.ch3.source", "USB MAIN A");
    await store.set("ch.ch3.send.bus.mix1.level", 0);
    await store.set("ch.ch3.send.bus.mix1.balance", -63);
    await store.set("ch.ch3.pan", 63);
    const input = mono(store, tapId("ch3", "input"));
    expect(read(store, tapId("bus.mix1", "sum")), "its own").toEqual([expect.closeTo(input + 3, 6), SILENT]);
    await store.set("ch.bus.mix1.panLink", true);
    expect(read(store, tapId("bus.mix1", "sum")), "Pan Link").toEqual([SILENT, expect.closeTo(input + 3, 6)]);
    await store.set("ch.bus.mix1.panLink", false);
    await store.set("ch.bus.mix1.busType", "FIXED");
    await store.set("ch.ch3.send.bus.mix1.level", -30);
    expect(read(store, tapId("bus.mix1", "sum")), "FIXED, at 0 dB whatever the send's level").toEqual([SILENT, expect.closeTo(input + 3, 6)]);
    await store.set("ch.ch3.send.bus.mix1.pre", true);
    await store.set("ch.ch3.level", -20);
    expect(read(store, tapId("bus.mix1", "sum")), "FIXED, after the fader whatever the send's tap").toEqual([SILENT, expect.closeTo(input + 3 - 20, 6)]);
  });

  it("place a stereo channel's and an FX channel's send into a FIXED bus by their own BAL, after their fader, whatever the send's", async () => {
    // URX44V, 2026-09-29: CH 7/8 and FX1 into a FIXED MIX 1 and MIX 2 alike.
    const closeTo = (lanes: number[], by = 0): unknown[] => lanes.map((v) => (v === SILENT ? SILENT : expect.closeTo(v + by, 6)));
    const stereo = await unit();
    await only(stereo, "ch_7_8");
    await stereo.set("ch.bus.mix1.busType", "FIXED");
    await stereo.set("ch.ch_7_8.send.bus.mix1.on", true);
    const st = read(stereo, tapId("bus.mix1", "sum"));
    expect(st.every((v) => v > SILENT), "MIX 1 carries CH 7/8").toBe(true);
    await stereo.set("ch.ch_7_8.send.bus.mix1.balance", -63);
    expect(read(stereo, tapId("bus.mix1", "sum")), "CH 7/8: the send's own BAL moves nothing").toEqual(closeTo(st));
    await stereo.set("ch.ch_7_8.send.bus.mix1.balance", 0);
    await stereo.set("ch.ch_7_8.balance", -63);
    expect(read(stereo, tapId("bus.mix1", "sum"))[1], "the channel's BAL places it").toBe(SILENT);
    await stereo.set("ch.ch_7_8.balance", 0);
    await stereo.set("ch.ch_7_8.send.bus.mix1.pre", true);
    await stereo.set("ch.ch_7_8.level", -20);
    expect(read(stereo, tapId("bus.mix1", "sum")), "after the fader whatever the send's tap").toEqual(closeTo(st, -20));

    const fx = await unit();
    await only(fx, "ch3");
    await fx.set("ch.ch3.source", "USB MAIN A");
    await fx.set("ch.ch3.send.fx1.level", 0);
    await fx.set("ch.ch3.send.bus.mix1.on", false);
    await fx.set("ch.bus.mix1.busType", "FIXED");
    await fx.set("ch.fx1.send.bus.mix1.on", true);
    await fx.set("ch.fx1.level", 0);
    const ret = read(fx, tapId("bus.mix1", "sum"));
    expect(ret.every((v) => v > SILENT), "MIX 1 carries FX1").toBe(true);
    await fx.set("ch.fx1.send.bus.mix1.balance", -63);
    expect(read(fx, tapId("bus.mix1", "sum")), "FX1: the send's own BAL moves nothing").toEqual(closeTo(ret));
    await fx.set("ch.fx1.send.bus.mix1.balance", 0);
    await fx.set("ch.fx1.balance", -63);
    expect(read(fx, tapId("bus.mix1", "sum"))[1], "the FX channel's BAL places it").toBe(SILENT);
    await fx.set("ch.fx1.balance", 0);
    await fx.set("ch.fx1.send.bus.mix1.pre", true);
    await fx.set("ch.fx1.level", -20);
    expect(read(fx, tapId("bus.mix1", "sum")), "after the fader whatever the send's tap").toEqual(closeTo(ret, -20));
  });

  it("take a stereo channel's send into a FIXED bus after its DUCKER, whatever the send's tap", async () => {
    // URX44V, 2026-09-29: CH 5/6, 7/8, 9/10 and 11/12 into a FIXED MIX fell by the DUCKER's range with the
    // tap at PRE or at POST, as a POST send into a VARI MIX did.
    const store = await unit();
    await only(store, "ch3", "ch_7_8");
    await store.set("ch.ch3.source", "USB MAIN A");
    await store.set("ch.ch3.gain", 0);
    await store.set("ch.ch3.send.bus.mix1.on", false);
    await store.set("ch.ch_7_8.ducker.source", "3");
    await store.set("ch.ch_7_8.ducker.threshold", -60);
    await store.set("ch.bus.mix1.busType", "FIXED");
    await store.set("ch.ch_7_8.send.bus.mix1.on", true);
    await store.set("ch.ch_7_8.send.bus.mix1.pre", true);
    const into = read(store, tapId("ch_7_8", "preDucker"));
    expect(read(store, tapId("bus.mix1", "sum")), "DUCKER off").toEqual(into.map((v) => expect.closeTo(v, 6)));
    await store.set("ch.ch_7_8.ducker.on", true);
    expect(read(store, tapId("bus.mix1", "sum")), "DUCKER on: down by its range").toEqual(into.map((v) => expect.closeTo(v - 24, 6)));
  });

  it("fold a stereo channel into an FX bus as its two sides summed 3 dB down, whatever its balance", async () => {
    const store = await unit();
    await only(store, "ch_7_8");
    await store.set("ch.ch_7_8.send.fx1.level", 0);
    const [l = 0, r = 0] = read(store, tapId("ch_7_8", "post"));
    const folded = 10 * Math.log10((10 ** (l / 10) + 10 ** (r / 10)) / 2);
    expect(mono(store, tapId("fx1", "input"))).toBeCloseTo(folded, 6);
    await store.set("ch.ch_7_8.balance", -63);
    expect(mono(store, tapId("fx1", "input"))).toBeCloseTo(folded, 6);
  });
});

describe("the FX channels", () => {
  it("return each effect at its own level over what goes in", async () => {
    const store = await unit();
    await only(store, "ch3");
    await store.set("ch.ch3.source", "USB MAIN A");
    await store.set("ch.ch3.send.fx1.level", 0);
    const into = mono(store, tapId("fx1", "input"));
    // Each effect's own figures, left and right, as the unit's meters read them on pink noise.
    for (const [effect, l, r] of [["Rev-X Hall", -3, -3], ["Rev-X Room", -5, -6], ["Ping Pong", 0, 0]] as const) {
      await store.set("ch.fx1.effect.type", effect);
      expect(read(store, tapId("fx1", "effect")), effect).toEqual([into + l, into + r].map((v) => expect.closeTo(v, 6)));
    }
  });

  it("run FX 2 silent above 96 kHz, and FX 1 as it was", async () => {
    const store = await unit();
    await store.set("osc.on", true);
    await store.set("osc.level", -20);
    await store.set("osc.assign.fx1", true);
    await store.set("osc.assign.fx2", true);
    await store.set("setup.samplingFrequency", 192000);
    expect(mono(store, tapId("fx2", "input"))).toBe(SILENT);
    expect(read(store, tapId("fx2", "effect"))).toEqual([SILENT, SILENT]);
    expect(mono(store, tapId("fx1", "input"))).toBeCloseTo(-20, 6);
  });
});

describe("the buses", () => {
  it("take the oscillator into their sum, before their EQ", async () => {
    const store = await unit();
    await only(store);
    await store.set("osc.on", true);
    await store.set("osc.level", -20);
    await store.set("ch.bus.stereo.eq.lowMid.gain", -12);
    const [sum = 0] = read(store, tapId("bus.stereo", "sum"));
    expect(sum).toBeCloseTo(-20, 6);
    expect(read(store, tapId("bus.stereo", "preFader"))[0]).toBeLessThan(sum - 1);
  });

  it("send a MIX bus into the stereo bus at 0 dB after its fader, its balance and its insert, where TO ST is on", async () => {
    const store = await unit();
    await only(store);
    await store.set("osc.on", true);
    await store.set("osc.level", -20);
    await store.set("osc.assign.stereoL", false);
    await store.set("osc.assign.stereoR", false);
    await store.set("osc.assign.mix1L", true);
    expect(read(store, tapId("bus.stereo", "sum")), "TO ST ships off").toEqual([SILENT, SILENT]);
    await store.set("ch.bus.mix1.send.bus.stereo.on", true);
    await store.set("ch.bus.mix1.level", -10);
    expect(read(store, tapId("bus.stereo", "sum"))).toEqual([expect.closeTo(-30, 6), SILENT]);
  });

  it("take the oscillator's sine through their EQ at its frequency, and its noise by the EQ's pink-noise gain", async () => {
    const store = await unit();
    await only(store);
    await store.set("osc.on", true);
    await store.set("osc.level", -20);
    await store.set("osc.assign.stereoL", false);
    await store.set("osc.assign.stereoR", false);
    await store.set("osc.assign.mix1L", true);
    const lanes = (): number[] => (["sum", "preFader", "post"] as const).map((tap) => read(store, tapId("bus.mix1", tap))[0] ?? SILENT);
    const at = async (hz: number): Promise<number[]> => {
      await store.set("osc.frequency", hz);
      return lanes();
    };
    expect(await at(100), "a flat EQ passes the sine").toEqual([-20, -20, -20].map((db) => expect.closeTo(db, 6)));
    await store.set("ch.bus.mix1.eq.low.shape", "HPF");
    await store.set("ch.bus.mix1.eq.low.freq", 2000);
    const hpf = bandResponse({ on: true, shape: "HPF", freq: 2000, q: 0.71, gain: 0 });
    const [, low = 0, lowPost = 0] = await at(100);
    const [, high = 0, highPost = 0] = await at(10000);
    expect(low, "100 Hz under a 2 kHz HPF").toBeCloseTo(-20 + hpf(100), 6);
    expect(high, "10 kHz over it").toBeCloseTo(-20 + hpf(10000), 6);
    expect(low, "the HPF takes 100 Hz far further down").toBeLessThan(high - 40);
    expect([lowPost, highPost], "and the bus puts out what its EQ leaves").toEqual([low, high].map((db) => expect.closeTo(db, 6)));
    await store.set("ch.bus.mix1.eq.on", false);
    expect(await at(100), "the EQ switched off passes it again").toEqual([-20, -20, -20].map((db) => expect.closeTo(db, 6)));
    await store.set("ch.bus.mix1.eq.on", true);
    await store.set("osc.mode", "Pink Noise");
    const [pinkLow, pinkHigh] = [(await at(100))[1], (await at(10000))[1]];
    expect(pinkHigh, "noise takes no frequency of the oscillator's").toBe(pinkLow);
  });
});

describe("a bus on Flex12GEQ", () => {
  it("takes the oscillator's sine through each side's own bands, and passes it flat on a side whose [GEQ] is off", async () => {
    const store = await unit();
    await only(store);
    await store.set("osc.on", true);
    await store.set("osc.level", -20);
    await store.set("osc.frequency", 1000);
    await store.set("ch.bus.stereo.eq.low.gain", -15);
    await store.set("ch.bus.stereo.eq.low.freq", 1000);
    await store.set("ch.bus.stereo.eqType", "Flex12GEQ");
    expect(read(store, tapId("bus.stereo", "preFader")), "the 4-band EQ is out").toEqual([-20, -20].map((db) => expect.closeTo(db, 6)));
    await store.set(geqBandPath("ch.bus.stereo", "l", 17), 12);
    await store.set(geqBandPath("ch.bus.stereo", "r", 17), -6);
    expect(read(store, tapId("bus.stereo", "preFader"))).toEqual([-8, -26].map((db) => expect.closeTo(db, 6)));
    await store.set("ch.bus.stereo.geq.l.on", false);
    expect(read(store, tapId("bus.stereo", "preFader"))).toEqual([-20, -26].map((db) => expect.closeTo(db, 6)));
    await store.set("ch.bus.stereo.eqType", "4band PEQ");
    expect(read(store, tapId("bus.stereo", "preFader"))[0], "back on 4band PEQ, the EQ again").toBeLessThan(-30);
  });
});

describe("the cue bus", () => {
  it("takes a channel before its fader, its [ON] and its position, on both sides", async () => {
    const store = await unit();
    await only(store, "ch3");
    await store.set("ch.ch3.source", "USB MAIN A");
    await store.set("ch.ch3.cue", true);
    await store.set("ch.ch3.level", -20);
    await store.set("ch.ch3.pan", -63);
    await store.set("ch.ch3.on", false);
    const pre = mono(store, tapId("ch3", "preFader"));
    expect(read(store, CUE_METER)).toEqual([pre, pre]);
  });

  it.each(["PAN", "BAL"])("takes each channel of a linked pair on %s on both sides, as two mono channels", async (panBal) => {
    const store = await unit();
    for (const id of ["ch3", "ch4"]) {
      await store.set(`ch.${id}.signalType`, "STEREO");
      await store.set(`ch.${id}.panBal`, panBal);
      await store.set(`ch.${id}.cue`, true);
    }
    for (const id of ["ch3", "ch4"]) {
      await only(store, id);
      await store.set(`ch.${id}.source`, "USB MAIN A");
      const pre = mono(store, tapId(id, "preFader"));
      expect(pre, `${id} carries the source`).toBeGreaterThan(SILENT);
      expect(read(store, CUE_METER), `${id} alone`).toEqual([pre, pre]);
    }
  });

  it("takes a bus after its fader and its insert", async () => {
    const store = await unit();
    await only(store);
    await store.set("osc.on", true);
    await store.set("osc.level", -20);
    await store.set("ch.bus.stereo.level", -10);
    await store.set("ch.bus.stereo.cue", true);
    expect(read(store, CUE_METER)).toEqual([-30, -30].map((v) => expect.closeTo(v, 6)));
  });

  it("takes the place of a monitor's source while CUE Interrupt is on", async () => {
    const store = await unit();
    await only(store, "ch3");
    await store.set("ch.ch3.source", "USB MAIN A");
    await store.set("osc.on", true);
    await store.set("osc.level", -20);
    await store.set("ch.ch3.cue", true);
    const pre = mono(store, tapId("ch3", "preFader"));
    expect(read(store, "monitor.1")).toEqual([pre, pre]);
    await store.set("monitor.1.cueInterrupt", false);
    expect(Math.max(...read(store, "monitor.1"))).toBeGreaterThan(pre + 1);
  });
});

describe("a monitor bus", () => {
  it("folds to mono as its two sides summed 3 dB down, after which its ON and LEVEL act", async () => {
    const store = await unit();
    await only(store);
    await store.set("osc.on", true);
    await store.set("osc.level", -20);
    await store.set("osc.assign.stereoR", false);
    await store.set("monitor.1.mono", true);
    expect(read(store, "monitor.1")).toEqual([-23, -23].map((v) => expect.closeTo(v, 1)));
    await store.set("osc.assign.stereoR", true);
    expect(read(store, "monitor.1")).toEqual([-17, -17].map((v) => expect.closeTo(v, 1)));
    await store.set("monitor.1.level", -20);
    expect(read(store, "monitor.1")).toEqual([-37, -37].map((v) => expect.closeTo(v, 1)));
    expect(read(store, tapId("monitor.1", "input")), "what the monitor takes in is before all of it").toEqual([-20, -20]);
  });
});

describe("the processing on a channel", () => {
  it("holds a gate shut by the noise's own level as its detector hears it, 2 dB under the meter", async () => {
    const store = await unit();
    await only(store, "ch3");
    await store.set("ch.ch3.source", "USB MAIN A");
    await store.set("ch.ch3.gate.on", true);
    const input = mono(store, tapId("ch3", "preGate"));
    await store.set("ch.ch3.gate.threshold", Math.round(input - 1));
    expect(blockReduction(store, gateSpec({ store, model: unitById("URX44V") }, unitById("URX44V").inputs[2]!), AT), "1 dB under the meter is shut").toBe(56);
    await store.set("ch.ch3.gate.threshold", Math.round(input - 3));
    expect(blockReduction(store, gateSpec({ store, model: unitById("URX44V") }, unitById("URX44V").inputs[2]!), AT), "3 dB under is open").toBe(0);
  });

  it("takes an amp insert through the unit's own curve", async () => {
    const store = await unit();
    await only(store, "ch3");
    await store.set("ch.ch3.source", "USB MAIN A");
    await store.set("ch.ch3.insFx.effect", "Drive");
    await store.set("ch.ch3.insFx.on", true);
    const into = mono(store, tapId("ch3", "preIns"));
    expect(mono(store, tapId("ch3", "preFader"))).toBeCloseTo(into + insertCurveGainDb("Drive", into), 6);
    expect(insertCurveGainDb("Drive", -42)).toBeCloseTo(30, 9);
    await store.set("setup.samplingFrequency", 192000);
    expect(mono(store, tapId("ch3", "preFader")), "above 96 kHz the insert passes the signal").toBeCloseTo(into, 6);
  });

  it("takes a MONO IN channel's HPF by its frequency", async () => {
    const store = await unit();
    await only(store, "ch3");
    await store.set("ch.ch3.source", "USB MAIN A");
    await store.set("ch.ch3.hpf.on", true);
    const cut = (): number => mono(store, tapId("ch3", "input")) - mono(store, tapId("ch3", "preGate"));
    await store.set("ch.ch3.hpf.freq", 40);
    const low = cut();
    await store.set("ch.ch3.hpf.freq", 300);
    expect(cut(), "a higher corner takes more of the noise away").toBeGreaterThan(low + 1);
  });

  it("takes the SSMCS strip's EQ by its bands", async () => {
    const store = await unit();
    await only(store, "ch3");
    await store.set("ch.ch3.source", "USB MAIN A");
    await store.set("ch.ch3.compEqOrder", "SSMCS");
    await store.set("ch.ch3.ssmcs.on", true);
    const made = (): number => mono(store, tapId("ch3", "preIns")) - mono(store, tapId("ch3", "preComp"));
    await store.set("ch.ch3.ssmcs.eq.mid.gain", 0);
    const flat = made();
    await store.set("ch.ch3.ssmcs.eq.mid.gain", 12);
    expect(made(), "a raised MID raises the level").toBeGreaterThan(flat + 1);
  });

  it("leaves a stereo channel's EQ out above 96 kHz", async () => {
    const store = await unit();
    await store.set("ch.ch_7_8.eq.lowMid.gain", 12);
    const [boosted = 0, input = 0] = [read(store, tapId("ch_7_8", "preFader"))[0], read(store, tapId("ch_7_8", "input"))[0]];
    expect(boosted).toBeGreaterThan(input + 1);
    await store.set("setup.samplingFrequency", 192000);
    expect(read(store, tapId("ch_7_8", "preFader"))[0]).toBeCloseTo(input, 9);
  });

  it("ducks a stereo channel by a key heard at the key channel's Rec Point", async () => {
    const store = await unit();
    await store.set("ch.ch3.source", "USB MAIN A");
    await store.set("ch.ch3.gain", 0);
    await store.set("ch.ch_7_8.ducker.on", true);
    await store.set("ch.ch_7_8.ducker.source", "3");
    await store.set("ch.ch_7_8.ducker.threshold", -60);
    const [into = 0] = read(store, tapId("ch_7_8", "preDucker"));
    expect(read(store, tapId("ch_7_8", "post"))[0], "the key is well over the threshold").toBeCloseTo(into - 24, 6);
    await store.set("ch.ch3.recPoint", "PRE GATE");
    await store.set("ch.ch3.hpf.on", true);
    expect(read(store, tapId("ch_7_8", "post"))[0]).toBeCloseTo(into - 24, 6);
  });
});

describe("a DUCKER keyed by a bus", () => {
  it("hears the bus's two sides summed, 3 dB under the sum for a tone", async () => {
    const store = await unit();
    await only(store);
    await store.set("osc.on", true);
    await store.set("osc.level", -30);
    await store.set("osc.assign.stereoL", false);
    await store.set("osc.assign.stereoR", false);
    await store.set("osc.assign.mix1L", true);
    await store.set("osc.assign.mix1R", true);
    await store.set("ch.ch_7_8.source", "AUX IN");
    await store.set("ch.ch_7_8.ducker.on", true);
    await store.set("ch.ch_7_8.ducker.source", "MIX 1");
    const [into = 0] = read(store, tapId("ch_7_8", "preDucker"));
    // -30 on each side sums to 6 dB more, heard 3 dB under that. A tone key takes the whole range from a dB
    // over the threshold and none from a dB under it (URX44V, 2026-10-12: MIX 2 keyed by a centred -39 dB tone
    // held the range to a threshold of -36 and let go at -35).
    const heard = -30 + 20 * Math.log10(2) - 3;
    await store.set("ch.ch_7_8.ducker.threshold", heard - 2);
    expect(read(store, tapId("ch_7_8", "post"))[0], "2 dB over").toBeCloseTo(into - 24, 6);
    await store.set("ch.ch_7_8.ducker.threshold", heard + 2);
    expect(read(store, tapId("ch_7_8", "post"))[0], "2 dB under").toBeCloseTo(into, 6);
  });
});

describe("an insert's compander and M.B.Comp", () => {
  /** CH 3 alone on a source, at `db` as it goes into its insert, and MIX 1 fed from it after its fader. */
  async function into(store: DeviceStore, db: number, tone: boolean): Promise<void> {
    await only(store, tone ? [] : ["ch3"]);
    if (tone) {
      await store.set("osc.on", true);
      await store.set("osc.level", db);
      await store.set("osc.assign.stereoL", false);
      await store.set("osc.assign.stereoR", false);
      await store.set("osc.assign.mix1L", true);
      await store.set("osc.assign.mix1R", true);
      return;
    }
    await store.set("ch.ch3.source", "USB MAIN A");
    const [now = 0] = meterLevels(store, tapId("ch3", "preIns"), 1, AT);
    await store.set("source.usb-main-a.digitalGain", -14 + db - now);
  }

  // The unit's own readings at the effect's defaults, in → out, and how close the curve comes to them: within
  // what the curve's fit to the unit's sweeps left, 1.1 dB on the tone and 4.3 dB on pink noise for Compander-S.
  const measured: [string, boolean, number, number, number][] = [
    ["Compander-S", true, -20, -14, 1.5],
    ["Compander-S", true, -44, -43, 1.5],
    ["Compander-S", false, -36, -35, 4.5],
    ["Compander-H", true, -20, -26, 3.5],
    ["Compander-H", true, -26, -56, 3.5],
    ["Compander-H", false, -18, -44, 4.5],
  ];

  it("hears each through its own detector, and an insert of another kind through none", () => {
    expect(["Compander-S", "Compander-H", "M.B.Comp", "Pitch Fix"].map((effect) => insertDetector(effect))).toEqual(["companderS", "companderH", "mbc", undefined]);
  });

  it("puts out a compander's level along its curve, as the unit does on a MIX bus", async () => {
    for (const [effect, tone, level, out, within] of measured) {
      const store = await unit();
      await into(store, level, tone);
      if (!tone) {
        await store.set("ch.ch3.send.bus.mix1.level", 0);
        await store.set("ch.ch3.send.bus.stereo.on", false);
      }
      await store.set("ch.bus.mix1.insFx.effect", effect);
      await store.set("ch.bus.mix1.insFx.on", true);
      const [inL = 0] = read(store, tapId("bus.mix1", "preIns"));
      const [outL = 0] = read(store, tapId("bus.mix1", "post"));
      expect(Math.abs(inL - level), `${effect} ${tone ? "tone" : "noise"} in`).toBeLessThan(0.01);
      expect(Math.abs(outL - out), `${effect} ${tone ? "tone" : "noise"} ${level} → ${out}, read ${outL.toFixed(1)}`).toBeLessThanOrEqual(within);
    }
  });

  it("reads a compander's reduction bar as how far its gain is under the gain on the flat of its curve", async () => {
    const store = await unit();
    await into(store, -20, true);
    await store.set("ch.bus.mix1.insFx.effect", "Compander-H");
    await store.set("ch.bus.mix1.insFx.on", true);
    const [inL = 0] = read(store, tapId("bus.mix1", "preIns"));
    const [outL = 0] = read(store, tapId("bus.mix1", "post"));
    // Threshold -10, ratio 3.5: the flat of the curve lifts the level 10 x (1 - 1/3.5) dB.
    const flat = 10 * (1 - 1 / 3.5);
    const spec = { kind: "over" as const, base: "ch.bus.mix1.insFx", level: tapId("bus.mix1", "preIns"), makeup: 0, detector: "companderH" as const, on: { path: "ch.bus.mix1.insFx.on", fallback: false } };
    expect(blockReduction(store, spec, AT)).toBeCloseTo(flat - (outL - inL), 6);
  });

  const mix1Compander = { kind: "over" as const, base: "ch.bus.mix1.insFx", level: tapId("bus.mix1", "preIns"), makeup: 0, on: { path: "ch.bus.mix1.insFx.on", fallback: false } };

  /** MIX 1's compander `effect` at threshold, ratio and width, the oscillator's tone into it at `level`: out - in and its reduction. */
  async function companderAt(effect: string, threshold: number, ratio: number, width: number, level: number): Promise<{ gain: number; reduction: number }> {
    const store = await unit();
    await into(store, level, true);
    await store.set("ch.bus.mix1.insFx.effect", effect);
    await store.set("ch.bus.mix1.insFx.on", true);
    await store.set("ch.bus.mix1.insFx.threshold", threshold);
    await store.set("ch.bus.mix1.insFx.ratio", ratio);
    await store.set("ch.bus.mix1.insFx.width", width);
    const [inL = 0] = read(store, tapId("bus.mix1", "preIns"));
    const [outL = 0] = read(store, tapId("bus.mix1", "post"));
    const detector = effect === "Compander-H" ? ("companderH" as const) : ("companderS" as const);
    return { gain: outL - inL, reduction: blockReduction(store, { ...mix1Compander, detector }, AT) };
  }

  it.each(["Compander-S", "Compander-H"])("lifts the flat of %s's curve no more than 18 dB, as the unit does", async (effect) => {
    // Threshold, ratio, and the lift the unit read on the flat at -70 dB: the threshold under the ratio, up to 18 dB.
    for (const [threshold, ratio, lift] of [[-30, 2, 15], [-38, 2, 18], [-54, 2, 18], [-54, 20, 18]] as const) {
      const { gain, reduction } = await companderAt(effect, threshold, ratio, 90, -70);
      expect(gain, `T ${threshold} / R ${ratio}`).toBeCloseTo(lift, 6);
      expect(reduction, `T ${threshold} / R ${ratio}: the flat takes nothing off`).toBeCloseTo(0, 6);
    }
  });

  it.each([
    // Effect, threshold, ratio, width, and the reduction the unit stopped at: (threshold - width + 62) x (expansion - 1).
    ["Compander-S", -20, 2, 20, 11],
    ["Compander-H", -54, 2, 4, 16],
  ] as const)("takes off no more under %s's band than its expansion makes of -62 dB, as the unit does", async (effect, threshold, ratio, width, stop) => {
    const deep = await companderAt(effect, threshold, ratio, width, -80);
    const deeper = await companderAt(effect, threshold, ratio, width, -90);
    expect(deep.reduction).toBeCloseTo(stop, 6);
    expect(deeper.reduction).toBeCloseTo(stop, 6);
    expect(deeper.gain).toBeCloseTo(deep.gain, 6);
  });

  it("deepens Compander-S's expansion with the level down to -62 dB", async () => {
    const nearer = await companderAt("Compander-S", -20, 2, 20, -50);
    const further = await companderAt("Compander-S", -20, 2, 20, -56);
    expect(nearer.reduction).toBeGreaterThan(0);
    expect(further.reduction - nearer.reduction).toBeCloseTo(3, 6);
  });

  it("puts out M.B.Comp's level along the unit's own table", async () => {
    const store = await unit();
    await into(store, -20, true);
    await store.set("ch.bus.mix1.insFx.effect", "M.B.Comp");
    await store.set("ch.bus.mix1.insFx.on", true);
    expect(read(store, tapId("bus.mix1", "post"))[0]).toBeCloseTo(-16, 6);
  });

  it("moves M.B.Comp's output by its Out Gain, dB for dB from where it ships, and every meter the bus feeds with it", async () => {
    const store = await unit();
    await into(store, -20, true);
    await store.set("ch.bus.mix1.insFx.effect", "M.B.Comp");
    await store.set("ch.bus.mix1.insFx.on", true);
    await store.set("ch.bus.mix1.send.bus.stereo.on", true);
    await store.set("ch.bus.mix1.cue", true);
    await store.set("monitor.1.source", "MIX 1");
    await store.set("monitor.1.cueInterrupt", false);
    const mix1 = unitById("URX44V").outputs.find((o) => o.id === "bus.mix1");
    const recorded = mix1 ? listenedTap(flowCtx(store), mix1) : "";
    const meters = (): number[] => [tapId("bus.mix1", "post"), tapId("bus.stereo", "sum"), CUE_METER, "monitor.1", recorded].map((id) => read(store, id)[0] ?? SILENT);
    const shipped = meters();
    expect(shipped[0], "at the Out Gain it ships at, the unit's own table").toBeCloseTo(-16, 6);
    for (const [outGain, moved] of [[12, 8], [-12, -16]] as const) {
      await store.set("ch.bus.mix1.insFx.outGain", outGain);
      expect(meters(), `Out Gain ${outGain}: MIX 1, STEREO through TO ST, CUE, MONITOR and the record track`).toEqual(shipped.map((db) => expect.closeTo(db + moved, 6)));
    }
  });
});

describe("an input insert's amp", () => {
  /** CH 3 alone on a source at -30 dB into its insert, the amp `effect` on it. */
  async function amp(effect: string): Promise<DeviceStore> {
    const store = await unit();
    await only(store, "ch3");
    await store.set("ch.ch3.source", "USB MAIN A");
    const [now = 0] = meterLevels(store, tapId("ch3", "preIns"), 1, AT);
    await store.set("source.usb-main-a.digitalGain", -14 - 30 - now);
    await store.set("ch.ch3.insFx.effect", effect);
    await store.set("ch.ch3.insFx.on", true);
    return store;
  }
  const out = (store: DeviceStore): number[] => [tapId("ch3", "preFader"), tapId("ch3", "post"), tapId("bus.stereo", "sum")].map((id) => read(store, id)[0] ?? SILENT);

  it("moves the amp's output by its Output, along the Output's own scale from where it ships, and what the channel feeds with it", async () => {
    for (const [effect, shipped] of [["Clean", 64], ["Crunch", 47], ["Lead", 42], ["Drive", 43]] as const) {
      const store = await amp(effect);
      const before = out(store);
      await store.set("ch.ch3.insFx.output", 96);
      const moved = guitarOutputDb(96) - guitarOutputDb(shipped);
      expect(out(store), `${effect} Output ${shipped} → 96`).toEqual(before.map((db) => expect.closeTo(db + moved, 6)));
      await store.set("ch.ch3.insFx.output", 0);
      expect(out(store)[0], `${effect} Output at its bottom`).toBe(SILENT);
    }
  });

  it("silences Lead and Drive at the bottom of their Master, and leaves them where they are over where it ships", async () => {
    for (const effect of ["Lead", "Drive"]) {
      const store = await amp(effect);
      const before = out(store);
      await store.set("ch.ch3.insFx.master", 10);
      expect(out(store), `${effect} Master at its top`).toEqual(before);
      await store.set("ch.ch3.insFx.master", 0);
      expect(out(store), `${effect} Master at its bottom`).toEqual([SILENT, SILENT, SILENT]);
    }
  });
});

describe("the meters after a fader", () => {
  it("read over while what goes into the fader is over, the fader down and [ON] off, and pass nothing on", async () => {
    const store = await unit();
    await only(store, "ch3");
    await store.set("ch.ch3.source", "USB MAIN A");
    await store.set("source.usb-main-a.digitalGain", 24);
    await store.set("ch.ch3.eq.lowMid.gain", 18);
    await store.set("ch.ch3.on", false);
    await store.set("ch.ch3.level", -20);
    expect(mono(store, tapId("ch3", "preFader"))).toBeGreaterThan(CLIP_DB);
    expect(mono(store, tapId("ch3", "post"))).toBe(OVER_DB);
    expect(read(store, tapId("bus.stereo", "sum"))).toEqual([SILENT, SILENT]);
  });

  it("read over on the side whose input to the fader is over, and the other side at its own level", async () => {
    const store = await unit();
    await only(store, "ch3");
    await store.set("ch.ch3.gain", 60);
    await store.set("ch.ch3.pan", -63);
    await store.set("ch.bus.stereo.level", -20);
    const [sumL = SILENT] = read(store, tapId("bus.stereo", "preFader"));
    expect(sumL, "the stereo bus's left goes into its fader over").toBeGreaterThan(CLIP_DB);
    expect(read(store, tapId("bus.stereo", "preIns")), "the stereo bus before its INS FX").toEqual([OVER_DB, SILENT]);

    const stereo = await unit();
    await only(stereo, "ch_5_6");
    await stereo.set("ch.ch_5_6.source", "MIC/LINE 1/2");
    await stereo.set("ch.ch1.gain", 60);
    await stereo.set("ch.ch2.gain", 40);
    await stereo.set("ch.ch_5_6.level", -20);
    const [preL = SILENT, preR = SILENT] = read(stereo, tapId("ch_5_6", "preFader"));
    expect([preL > CLIP_DB, preR <= CLIP_DB], "only the left goes into the fader over").toEqual([true, true]);
    expect(read(stereo, tapId("ch_5_6", "preDucker")), "the stereo channel before its DUCKER").toEqual([OVER_DB, expect.closeTo(preR - 20, 6)]);
  });
});

describe("the streaming bus", () => {
  it("puts out what it is fed its DELAY later", async () => {
    const store = await unit();
    await store.set("ch.bus.stream.delay.on", true);
    await store.set("ch.bus.stream.delay.ms", 500);
    expect(read(store, tapId("bus.stream", "post"), AT)).toEqual(read(store, tapId("bus.stream", "input"), AT - 500));
    expect(read(store, tapId("bus.stream", "input"), AT)).toEqual(read(store, tapId("bus.stereo", "post"), AT));
  });

  it("puts out what it is fed its DELAY later while Clip Safe holds a connector down", async () => {
    // At +60 the connector clips each time Clip Safe lets go; at +46 it reaches the
    // clip level only now and then, and stands at its own level between the holds.
    for (const gain of [60, 46]) {
      const store = await unit();
      await only(store, "ch1");
      await store.set("ch.ch1.gain", gain);
      await store.set("ch.ch1.clipSafe", true);
      await store.set("ch.bus.stream.delay.on", true);
      await store.set("ch.bus.stream.delay.ms", 1000);
      // Read as the ticker reads every 100 ms: the stereo bus first, then STREAMING after its DELAY.
      const stereo: number[][] = [];
      const delayed: number[][] = [];
      for (let k = 0; k < 160; k++) {
        stereo.push(read(store, tapId("bus.stereo", "post"), AT + k * 100));
        delayed.push(read(store, tapId("bus.stream", "post"), AT + k * 100));
      }
      const clips = stereo.flatMap((lanes, k) => (Math.max(...lanes) >= 0 ? [k] : []));
      expect(clips.length, `+${gain}: the stereo bus clips more than once`).toBeGreaterThanOrEqual(2);
      expect(clips.length, `+${gain}: and is held down after each clip`).toBeLessThan(20);
      for (let k = 10; k < 160; k++) expect(delayed[k], `+${gain}, ${k * 100} ms`).toEqual(stereo[k - 10]);
    }
  });

  it("shows each clip Clip Safe lets through once, its DELAY later, on a beat a few milliseconds off", async () => {
    const store = await unit();
    await only(store, "ch1");
    await store.set("ch.ch1.gain", 60);
    await store.set("ch.ch1.clipSafe", true);
    await store.set("ch.bus.stream.delay.on", true);
    await store.set("ch.bus.stream.delay.ms", 1000);
    const late = [0, 7, -5, 3, -2, 6, -6, 1];
    const moments = Array.from({ length: 320 }, (_, k) => AT + k * 100 + (late[k % late.length] ?? 0));
    const fed: number[] = [];
    const shown: number[] = [];
    for (const t of moments) {
      if (Math.max(...read(store, tapId("bus.stereo", "post"), t)) >= 0) fed.push(t);
      if (Math.max(...read(store, tapId("bus.stream", "post"), t)) >= 0) shown.push(t - 1000);
    }
    // Past the first second, and short of the last, STREAMING shows what was fed while the stereo bus was read.
    const end = (moments.at(-1) ?? AT) - 1100;
    const inside = (t: number): boolean => t > AT + 1000 && t < end;
    expect(fed.filter(inside).length, "the stereo bus clips each time Clip Safe lets go").toBeGreaterThanOrEqual(5);
    expect(shown.filter(inside).map((t) => fed.find((f) => Math.abs(f - t) < 50))).toEqual(fed.filter(inside));
  });

  it("reads its DELAY back as Clip Safe held it then after a pause in the readings, on its LEVEL meter, DELAY's OUT and the cue bus alike", async () => {
    const setUp = async (): Promise<DeviceStore> => {
      const store = await unit();
      await only(store, "ch1");
      await store.set("ch.ch1.gain", 60);
      await store.set("ch.ch1.clipSafe", true);
      await store.set("ch.bus.stream.delay.on", true);
      await store.set("ch.bus.stream.delay.ms", 1000);
      await store.set("ch.bus.stream.cue", true);
      return store;
    };
    // Each moment the stereo bus is read, then STREAMING's three meters.
    const streaming = (store: DeviceStore, t: number): number[][] => {
      read(store, tapId("bus.stereo", "post"), t);
      return [read(store, "bus.stream", t), read(store, tapId("bus.stream", "post"), t), read(store, CUE_METER, t)];
    };
    // A clip at AT, then a pause past Clip Safe's 5 s hold; a clip at AT, then a pause inside it.
    for (const { before, after } of [
      { before: [AT, AT + 100], after: AT + 5_100 },
      { before: [AT], after: AT + 1_500 },
    ]) {
      const steady = await setUp();
      const stereo: number[][] = [];
      for (let t = AT; t < after; t += 100) {
        stereo.push(read(steady, tapId("bus.stereo", "post"), t));
        streaming(steady, t);
      }
      const then = stereo[(after - 1000 - AT) / 100];
      expect(Math.max(...(then ?? [])), `${after - AT} ms: held down a second before`).toBeLessThan(0);
      expect(streaming(steady, after), `${after - AT} ms, read every 100 ms`).toEqual([then, then, then]);
      const paused = await setUp();
      for (const t of before) streaming(paused, t);
      expect(streaming(paused, after), `${after - AT} ms, read after a pause`).toEqual([then, then, then]);
    }
  });
});

describe("a bar's fall", () => {
  it("rises at once and falls no faster than 30 dB a second", async () => {
    const store = await unit();
    await only(store);
    await store.set("osc.on", true);
    await store.set("osc.level", -6);
    expect(shownLevels(store, "osc", 1, AT)).toEqual([-6]);
    await store.set("osc.on", false);
    expect(shownLevels(store, "osc", 1, AT + 100)).toEqual([expect.closeTo(-9, 9)]);
    expect(shownLevels(store, "osc", 1, AT + 1000)).toEqual([expect.closeTo(-36, 9)]);
    await store.set("osc.on", true);
    expect(shownLevels(store, "osc", 1, AT + 1100)).toEqual([-6]);
  });
});

describe("the moment a screen reads at", () => {
  it("reads every meter of one draw at one moment, and each reading outside a draw at its own", async () => {
    const store = await unit();
    const id = tapId("ch_5_6", "input");
    let now = AT;
    const clock = vi.spyOn(Date, "now").mockImplementation(() => (now += 250));
    try {
      const twice = (): number[][] => [meterLevels(store, id, 2), meterLevels(store, id, 2)];
      const [drawnFirst, drawnSecond] = drawAtOneMoment(twice);
      expect(drawnSecond).toEqual(drawnFirst);
      const [outer, inner, after] = drawAtOneMoment(() => [meterLevels(store, id, 2), drawAtOneMoment(() => meterLevels(store, id, 2)), meterLevels(store, id, 2)]);
      expect([inner, after], "a draw inside a draw keeps the outer one's moment").toEqual([outer, outer]);
      const [first, second] = twice();
      expect(second).not.toEqual(first);
    } finally {
      clock.mockRestore();
    }
  });
});

describe("a URX22", () => {
  it("carries its two mono channels through the same laws", async () => {
    const store = await unit("URX22");
    await store.set("ch.ch1.source", "USB MAIN A");
    await store.set("ch.ch1.pan", -63);
    await store.set("ch.ch2.source", "None");
    for (const id of ["ch_3_4", "ch_5_6", "ch_7_8", "ch_9_10"]) await store.set(`ch.${id}.source`, "None");
    expect(read(store, tapId("bus.stereo", "sum"))).toEqual([expect.closeTo(mono(store, tapId("ch1", "input")) + 3, 6), SILENT]);
  });
});
