import { describe, expect, it, vi } from "vitest";
import { Shell } from "../app/shell";
import { DeviceStore } from "../device/store";
import { SimTransport } from "../device/sim-transport";
import { COMP_DEFAULTS, SSMCS_DEFAULTS, factoryState } from "../model/defaults";
import { unitById } from "../model/units";
import { buildRegistry } from "./index";
import { recallScene } from "./scene";

// The unit holds COMP -> EQ and the morphing strip as two separate banks, and
// loads one of them whole when the type is taken. The EQ 1-knob has its own
// chain: taking a curve puts the level on that curve's neutral point, and
// switching the knob on takes the curve back to Intensity.

const flush = (): Promise<void> => new Promise((resolve) => setTimeout(resolve, 0));

interface Mounted {
  shell: Shell;
  store: DeviceStore;
}

async function mount(): Promise<Mounted> {
  const model = unitById("URX44V");
  const store = new DeviceStore();
  await store.attach(new SimTransport(factoryState(model)));
  const shell = new Shell(buildRegistry(), store, model);
  await flush();
  return { shell, store };
}

async function open(shell: Shell, id: string, strip: string): Promise<void> {
  shell.ctx.nav.push({ id, strip });
  await flush();
}

/** Take CH SETTING's COMP / EQ pulldown to `value`. */
async function pickCompEq(shell: Shell, value: string): Promise<void> {
  const field = [...shell.root.querySelectorAll<HTMLElement>(".chs-field")].find((f) =>
    (f.textContent ?? "").startsWith("COMP / EQ"),
  );
  field?.querySelector<HTMLElement>(".pulldown")?.click();
  await flush();
  [...shell.root.querySelectorAll<HTMLElement>(".dropdown-option")].find((o) => o.textContent === value)?.click();
  await flush();
}

/** Mount a unit whose store holds none of the paths given, the factory's everywhere else. */
async function mountWithout(paths: string[]): Promise<Mounted> {
  const model = unitById("URX44V");
  const store = new DeviceStore();
  await store.attach(new SimTransport(new Map([...factoryState(model)].filter(([path]) => !paths.includes(path)))));
  const shell = new Shell(buildRegistry(), store, model);
  await flush();
  for (const path of paths) if (store.has(path)) throw new Error(`the premise: ${path} is still held`);
  return { shell, store };
}

describe("what a screen reads where the store holds nothing", () => {
  it("an FX channel's fader at the bottom, in the channel view and on HOME", async () => {
    const { shell } = await mountWithout(["ch.fx1.level"]);
    await open(shell, "channel-view", "fx1");
    expect(shell.root.querySelector(".cv-level .value-box")?.textContent).toBe("-\u221e");
    shell.ctx.nav.home();
    await shell.ctx.store.set("ui.bank", 2);
    await flush();
    expect(shell.root.querySelector(".strip-level")?.getAttribute("aria-label"), "the premise: FX 1 leads the bank").toBe("FX1 LEVEL");
    expect(shell.root.querySelector(".strip-level-value")?.textContent).toBe("-\u221e");
  });

  it("a send switched on, but MIX's into STEREO off, on SEND TO and on HOME", async () => {
    const { shell } = await mountWithout(["ch.ch1.send.bus.mix1.on", "ch.bus.mix1.send.bus.stereo.on"]);
    await open(shell, "ch.sendto", "ch1");
    expect(shell.root.querySelector(".sendto-cell .btn-on")?.getAttribute("aria-pressed"), "CH 1 into MIX 1").toBe("true");
    shell.ctx.nav.home();
    await open(shell, "ch.sendto", "bus.mix1");
    expect(shell.root.querySelector(".sendto-cell .btn-on")?.getAttribute("aria-pressed"), "MIX 1 into STEREO").toBe("false");
    shell.ctx.nav.home();
    await shell.ctx.store.set("ui.bankSide", "output");
    await shell.ctx.store.set("ui.bank", 0);
    await flush();
    const knob = shell.root.querySelector(".strip-level");
    expect(knob?.getAttribute("aria-label"), "the premise: MIX 1 leads the bank").toBe("MIX 1 LEVEL");
    expect(knob?.classList.contains("is-send-off"), "HOME darkens it").toBe(true);
  });

  it("an EQ band's shape as the band ships it", async () => {
    const { shell } = await mountWithout(["ch.ch1.eq.low.shape"]);
    await open(shell, "channel-view", "ch1");
    await open(shell, "ch.eq", "ch1");
    expect(shell.root.querySelector(".eq-screen > .pulldown")?.getAttribute("aria-label")).toContain("L.Shelf");
  });
});

describe("switching a channel's COMP / EQ type", () => {
  it("loads the morphing strip's factory values, and leaves the bank it came from", async () => {
    const { shell, store } = await mount();
    // Both banks are moved off their factory values first.
    await store.set("ch.ch1.ssmcs.morphing", 62);
    await store.set("ch.ch1.ssmcs.comp.ratio", 8);
    await store.set("ch.ch1.ssmcs.data", "07 Vocal");
    await store.set("ch.ch1.comp.threshold", -33);
    await store.set("ch.ch1.gate.threshold", -41);
    // COMP and EQ stand off as the type is switched.
    await store.set("ch.ch1.comp.on", false);
    await store.set("ch.ch1.eq.on", false);

    await open(shell, "ch.setting", "ch1");
    await pickCompEq(shell, "SSMCS");

    expect(store.num("ch.ch1.ssmcs.morphing", -1), "the bank taken is back at the factory").toBe(0);
    expect(store.num("ch.ch1.ssmcs.comp.ratio", -1)).toBe(SSMCS_DEFAULTS.ratio);
    expect(store.str("ch.ch1.ssmcs.data", "")).toBe(SSMCS_DEFAULTS.data);
    expect([store.bool("ch.ch1.comp.on", false), store.bool("ch.ch1.eq.on", false)], "and switched on").toEqual([
      true,
      true,
    ]);
    expect(store.num("ch.ch1.comp.threshold", 0), "the bank left keeps its own").toBe(-33);
    expect(store.num("ch.ch1.gate.threshold", 0), "GATE is the same either way").toBe(-41);
  });

  it("switches SSMCS, its compressor, its side chain and its EQ on when taken after P01, which leaves SSMCS off", async () => {
    const { shell, store } = await mount();
    await recallScene(shell.ctx, 101);
    await store.set("ch.ch1.ssmcs.sc.on", false);
    await store.set("ch.ch1.ssmcs.eq.mid.on", false);
    expect(store.bool("ch.ch1.ssmcs.on", true), "P01 leaves SSMCS off").toBe(false);

    await open(shell, "ch.setting", "ch1");
    await pickCompEq(shell, "SSMCS");
    expect(
      [
        store.bool("ch.ch1.ssmcs.on", false),
        store.bool("ch.ch1.comp.on", false),
        store.bool("ch.ch1.ssmcs.sc.on", false),
        ...["low", "mid", "high"].map((band) => store.bool(`ch.ch1.ssmcs.eq.${band}.on`, false)),
      ],
      "[SSMCS], COMP, Side Chain and the EQ bands",
    ).toEqual([true, true, true, true, true, true]);
  });

  it("loads the COMP -> EQ bank's factory values on the way back", async () => {
    const { shell, store } = await mount();
    await open(shell, "ch.setting", "ch1");
    await pickCompEq(shell, "SSMCS");
    await store.set("ch.ch1.comp.threshold", -33);
    await store.set("ch.ch1.eq.low.gain", 7);
    await store.set("ch.ch1.eq.oneKnob.on", true);
    await store.set("ch.ch1.ssmcs.morphing", 62);

    await pickCompEq(shell, "COMP->EQ");
    expect(store.num("ch.ch1.comp.threshold", 0)).toBe(COMP_DEFAULTS.threshold);
    expect(store.num("ch.ch1.eq.low.gain", -1)).toBe(0);
    expect(store.bool("ch.ch1.eq.oneKnob.on", true)).toBe(false);
    expect(store.bool("ch.ch1.comp.on", true), "the compressor comes back off").toBe(false);
    expect(store.num("ch.ch1.ssmcs.morphing", -1), "and the morphing strip keeps its own").toBe(62);
  });

  it("leaves both banks alone when the type it is given is the one it holds", async () => {
    const { shell, store } = await mount();
    await store.set("ch.ch1.comp.threshold", -33);
    await open(shell, "ch.setting", "ch1");
    await pickCompEq(shell, "COMP->EQ");
    expect(store.num("ch.ch1.comp.threshold", 0)).toBe(-33);
  });
});

describe("the EQ 1-knob's chain", () => {
  const panel = (shell: Shell): Element | null => shell.root.querySelector(".oneknob-panel");

  it("puts the level on the neutral point of the curve that is taken", async () => {
    const { shell, store } = await mount();
    await store.set("ch.ch1.eq.oneKnob.on", true);
    await store.set("ch.ch1.eq.oneKnob.level", 30);
    await open(shell, "channel-view", "ch1");
    await open(shell, "ch.eq", "ch1");

    panel(shell)?.querySelector<HTMLElement>(".pulldown")?.click();
    await flush();
    [...shell.root.querySelectorAll<HTMLElement>(".dropdown-option")].find((o) => o.textContent === "Vocal")?.click();
    await flush();
    expect([store.str("ch.ch1.eq.oneKnob.type", ""), store.num("ch.ch1.eq.oneKnob.level", -1)]).toEqual(["Vocal", 0]);

    panel(shell)?.querySelector<HTMLElement>(".pulldown")?.click();
    await flush();
    [...shell.root.querySelectorAll<HTMLElement>(".dropdown-option")].find((o) => o.textContent === "Intensity")?.click();
    await flush();
    expect([store.str("ch.ch1.eq.oneKnob.type", ""), store.num("ch.ch1.eq.oneKnob.level", -1)]).toEqual([
      "Intensity",
      50,
    ]);
  });

  it("changes nothing when the curve in use is picked again, and switching the knob on still starts Intensity at 50", async () => {
    const { shell, store } = await mount();
    await store.set("ch.ch1.eq.low.gain", 6);
    await open(shell, "channel-view", "ch1");
    await open(shell, "ch.eq", "ch1");
    const pick = async (type: string): Promise<void> => {
      panel(shell)?.querySelector<HTMLElement>(".pulldown")?.click();
      await flush();
      [...shell.root.querySelectorAll<HTMLElement>(".dropdown-option")].find((o) => o.textContent === type)?.click();
      await flush();
    };
    const held = (): (string | number)[] => [
      store.str("ch.ch1.eq.oneKnob.type", ""),
      store.num("ch.ch1.eq.oneKnob.level", -1),
      ...["low", "lowMid", "highMid", "high"].map((b) => store.num(`ch.ch1.eq.${b}.gain`, NaN)),
      store.num("ch.ch1.eq.oneKnob.base.low", NaN),
    ];
    shell.root.querySelector<HTMLElement>(".oneknob")?.click();
    await flush();
    await store.set("ch.ch1.eq.oneKnob.level", 80);
    await flush();
    expect(held(), "Intensity at 80 from LOW +6").toEqual(["Intensity", 80, 9.6, 0, 0, 0, 6]);
    await pick("Intensity");
    expect(held(), "Intensity picked again").toEqual(["Intensity", 80, 9.6, 0, 0, 0, 6]);

    for (const [type, level] of [["Loudness", 40], ["Vocal", 30]] as const) {
      await pick(type);
      await store.set("ch.ch1.eq.oneKnob.level", level);
      await flush();
      const before = held();
      await pick(type);
      expect(held(), `${type} picked again`).toEqual(before);
    }

    // Off and on again: the knob takes Intensity back on its neutral point over the gains as they stand.
    await pick("Intensity");
    await store.set("ch.ch1.eq.oneKnob.level", 80);
    await flush();
    const gains80 = held().slice(2, 6);
    panel(shell)?.querySelector<HTMLElement>(".oneknob")?.click();
    await flush();
    shell.root.querySelector<HTMLElement>(".oneknob")?.click();
    await flush();
    expect([store.bool("ch.ch1.eq.oneKnob.on", false), ...held().slice(0, 6)]).toEqual([true, "Intensity", 50, ...gains80]);
  });

  it("takes the curve back to Intensity when the knob is switched on", async () => {
    const { shell, store } = await mount();
    await store.set("ch.ch1.eq.oneKnob.type", "Loudness");
    await store.set("ch.ch1.eq.oneKnob.level", 30);
    await open(shell, "channel-view", "ch1");
    await open(shell, "ch.eq", "ch1");

    shell.root.querySelector<HTMLElement>(".oneknob")?.click();
    await flush();
    expect([
      store.bool("ch.ch1.eq.oneKnob.on", false),
      store.str("ch.ch1.eq.oneKnob.type", ""),
      store.num("ch.ch1.eq.oneKnob.level", -1),
    ]).toEqual([true, "Intensity", 50]);

    // Switching it off leaves the curve and the level where the unit put them.
    panel(shell)?.querySelector<HTMLElement>(".oneknob")?.click();
    await flush();
    expect([
      store.bool("ch.ch1.eq.oneKnob.on", true),
      store.str("ch.ch1.eq.oneKnob.type", ""),
      store.num("ch.ch1.eq.oneKnob.level", -1),
    ]).toEqual([false, "Intensity", 50]);
  });

  const bands = ["low", "lowMid", "highMid", "high"] as const;
  const gains = (store: DeviceStore): number[] => bands.map((b) => store.num(`ch.ch1.eq.${b}.gain`, NaN));

  it("scales the gains the bands stood at when it went on, by level / 50 under Intensity", async () => {
    // User guide, "How 1-knob EQ works": 50% is the EQ as set, 0% no EQ and
    // 100% more than the midpoint.
    const { shell, store } = await mount();
    for (const [b, db] of [["low", 6.5], ["lowMid", -3.3], ["highMid", 12], ["high", -10]] as const) {
      await store.set(`ch.ch1.eq.${b}.gain`, db);
    }
    await open(shell, "channel-view", "ch1");
    await open(shell, "ch.eq", "ch1");
    const curve = (): string | null | undefined => shell.root.querySelector(".eq-curve-line")?.getAttribute("points");
    const shaped = curve();
    shell.root.querySelector<HTMLElement>(".oneknob")?.click();
    await flush();
    expect(gains(store), "switching it on leaves the curve as it was").toEqual([6.5, -3.3, 12, -10]);
    expect(curve()).toBe(shaped);

    await store.set("ch.ch1.eq.oneKnob.level", 0);
    await flush();
    expect(gains(store), "0% takes the EQ away").toEqual([0, 0, 0, 0]);
    expect(new Set(curve()?.split(" ").map((p) => p.split(",")[1])), "and the curve is flat").toEqual(new Set(["68.0"]));

    await store.set("ch.ch1.eq.oneKnob.level", 70);
    expect(gains(store), "each from where it stood, not from the last level, to a tenth of a dB").toEqual([9.1, -4.6, 16.8, -14]);
    await store.set("ch.ch1.eq.oneKnob.level", 100);
    expect(gains(store), "stopping at the ends of a band's range").toEqual([13, -6.6, 18, -18]);

    // Switching it off leaves the bands where the level put them.
    panel(shell)?.querySelector<HTMLElement>(".oneknob")?.click();
    await flush();
    expect(gains(store)).toEqual([13, -6.6, 18, -18]);
  });

  it("sets Loudness's own curve when it is taken, and its level sets each band at its own rate", async () => {
    const { shell, store } = await mount();
    await store.set("ch.ch1.eq.low.gain", 6.5);
    await open(shell, "channel-view", "ch1");
    await open(shell, "ch.eq", "ch1");
    shell.root.querySelector<HTMLElement>(".oneknob")?.click();
    await flush();
    panel(shell)?.querySelector<HTMLElement>(".pulldown")?.click();
    await flush();
    [...shell.root.querySelectorAll<HTMLElement>(".dropdown-option")].find((o) => o.textContent === "Loudness")?.click();
    await flush();
    expect(
      bands.map((b) => [store.str(`ch.ch1.eq.${b}.shape`, ""), store.num(`ch.ch1.eq.${b}.q`, 0), store.num(`ch.ch1.eq.${b}.freq`, 0)]),
    ).toEqual([
      ["Bell", 0.56, 90],
      ["Bell", 1, 400],
      ["Bell", 1, 2000],
      ["H.Shelf", 1, 6000],
    ]);
    expect(gains(store), "at its neutral point, 0%, no gain").toEqual([0, 0, 0, 0]);

    await store.set("ch.ch1.eq.oneKnob.level", 50);
    expect(gains(store)).toEqual([10, -10, 1, 5]);
    await store.set("ch.ch1.eq.oneKnob.level", 100);
    expect(gains(store), "the two strongest stop at the ends").toEqual([18, -18, 2, 10]);

    // Intensity taken after it keeps Loudness's curve and scales from there.
    await store.set("ch.ch1.eq.oneKnob.level", 50);
    panel(shell)?.querySelector<HTMLElement>(".pulldown")?.click();
    await flush();
    [...shell.root.querySelectorAll<HTMLElement>(".dropdown-option")].find((o) => o.textContent === "Intensity")?.click();
    await flush();
    expect(gains(store)).toEqual([10, -10, 1, 5]);
    await store.set("ch.ch1.eq.oneKnob.level", 70);
    expect(gains(store)).toEqual([14, -14, 1.4, 7]);
  });

  it.each([
    ["Loudness", [18, -18, 2, 10], [18, -18, 2.8, 14], [9, -9, 1, 5]],
    ["Vocal", [0, -6, 2, 0], [0, -8.4, 2.8, 0], [0, -3, 1, 0]],
  ] as const)("scales the gains %s stood at when Intensity is taken back, not the curve's own at 50", async (type, at100, at70, at25) => {
    const { shell, store } = await mount();
    for (const [b, db] of [["low", -10], ["lowMid", -8], ["highMid", -6], ["high", -4]] as const) {
      await store.set(`ch.ch1.eq.${b}.gain`, db);
    }
    await open(shell, "channel-view", "ch1");
    await open(shell, "ch.eq", "ch1");
    shell.root.querySelector<HTMLElement>(".oneknob")?.click();
    await flush();
    const pick = async (t: string): Promise<void> => {
      panel(shell)?.querySelector<HTMLElement>(".pulldown")?.click();
      await flush();
      [...shell.root.querySelectorAll<HTMLElement>(".dropdown-option")].find((o) => o.textContent === t)?.click();
      await flush();
    };
    await pick(type);
    await store.set("ch.ch1.eq.oneKnob.level", 100);
    expect(gains(store), `${type} at 100`).toEqual(at100);

    await pick("Intensity");
    expect([store.num("ch.ch1.eq.oneKnob.level", -1), ...gains(store)], "Intensity at 50 leaves the gains").toEqual([50, ...at100]);
    await store.set("ch.ch1.eq.oneKnob.level", 70);
    expect(gains(store), "70").toEqual(at70);
    await store.set("ch.ch1.eq.oneKnob.level", 25);
    expect(gains(store), "25").toEqual(at25);
  });

  it("lands Loudness's H-MID on a tenth of a dB below its 10% steps", async () => {
    const { store } = await mount();
    await store.set("ch.ch1.eq.oneKnob.on", true);
    await store.set("ch.ch1.eq.oneKnob.type", "Loudness");
    for (const [level, db] of [[1, 0], [3, 0.1], [97, 1.9], [98, 2]] as const) {
      await store.set("ch.ch1.eq.oneKnob.level", level);
      expect(store.num("ch.ch1.eq.highMid.gain", NaN), `${level}%`).toBe(db);
    }
  });

  it("sets Vocal's own curve when it is taken, and its level walks LOW's corner and the three gains", async () => {
    const { shell, store } = await mount();
    await store.set("ch.ch1.eq.lowMid.gain", 6.5);
    await open(shell, "channel-view", "ch1");
    await open(shell, "ch.eq", "ch1");
    shell.root.querySelector<HTMLElement>(".oneknob")?.click();
    await flush();
    panel(shell)?.querySelector<HTMLElement>(".pulldown")?.click();
    await flush();
    [...shell.root.querySelectorAll<HTMLElement>(".dropdown-option")].find((o) => o.textContent === "Vocal")?.click();
    await flush();
    const state = (): unknown[] => [
      store.bool("ch.ch1.eq.low.on", true),
      store.str("ch.ch1.eq.low.shape", ""),
      store.num("ch.ch1.eq.low.freq", 0),
      ...gains(store).slice(1),
    ];
    expect(
      bands.map((b) => [store.str(`ch.ch1.eq.${b}.shape`, ""), store.num(`ch.ch1.eq.${b}.q`, 0), store.num(`ch.ch1.eq.${b}.freq`, 0)]),
    ).toEqual([
      ["HPF", 0.71, 80],
      ["Bell", 0.71, 335],
      ["Bell", 0.71, 3000],
      ["Bell", 0.71, 8000],
    ]);
    expect(state(), "at 0% LOW is off and nothing is lifted").toEqual([false, "HPF", 80, 0, 0, 0]);
    for (const [level, want] of [
      [1, [true, "HPF", 80, 0, 0, 0]],
      [17, [true, "HPF", 100, -0.7, 0.1, 0.1]],
      [50, [true, "HPF", 125, -4.2, 0.3, 0.4]],
      // HIGH peaks at 77% and falls back to nothing by 93%.
      [77, [true, "HPF", 132, -6, 0.5, 2]],
      [78, [true, "HPF", 132, -6, 0.5, 1.9]],
      [100, [true, "HPF", 140, -6, 2, 0]],
    ] as const) {
      await store.set("ch.ch1.eq.oneKnob.level", level);
      expect(state(), `${level}%`).toEqual(want);
    }
  });

  it("sets every band's switch when a curve is taken, whatever the bands held", async () => {
    const { shell, store } = await mount();
    await open(shell, "channel-view", "ch1");
    await open(shell, "ch.eq", "ch1");
    shell.root.querySelector<HTMLElement>(".oneknob")?.click();
    await flush();
    const take = async (type: string): Promise<void> => {
      panel(shell)?.querySelector<HTMLElement>(".pulldown")?.click();
      await flush();
      [...shell.root.querySelectorAll<HTMLElement>(".dropdown-option")].find((o) => o.textContent === type)?.click();
      await flush();
    };
    const switches = (): boolean[] => bands.map((b) => store.bool(`ch.ch1.eq.${b}.on`, false));
    const allOff = async (): Promise<void> => {
      for (const b of bands) await store.set(`ch.ch1.eq.${b}.on`, false);
    };

    await allOff();
    await take("Loudness");
    expect(switches(), "Loudness takes all four on").toEqual([true, true, true, true]);
    // Loudness at 0% and Vocal at 0% hold the same level, so nothing but the
    // curve taken can move LOW.
    await take("Vocal");
    expect(switches(), "Vocal from Loudness at 0% takes LOW off").toEqual([false, true, true, true]);
    await take("Loudness");
    expect(switches(), "and Loudness puts it back on").toEqual([true, true, true, true]);
    await allOff();
    await take("Vocal");
    expect(switches(), "Vocal takes the other three on").toEqual([false, true, true, true]);
  });

  it("leaves the EQ 1-knob alone when COMP's 1-knob is switched on", async () => {
    const { shell, store } = await mount();
    await store.set("ch.ch1.eq.oneKnob.type", "Loudness");
    await store.set("ch.ch1.eq.oneKnob.level", 40);
    await open(shell, "channel-view", "ch1");
    await open(shell, "ch.comp", "ch1");
    shell.root.querySelector<HTMLElement>(".oneknob")?.click();
    await flush();
    expect([
      store.bool("ch.ch1.comp.oneKnob.on", false),
      store.bool("ch.ch1.eq.oneKnob.on", true),
      store.str("ch.ch1.eq.oneKnob.type", ""),
      store.num("ch.ch1.eq.oneKnob.level", -1),
    ]).toEqual([true, false, "Loudness", 40]);
  });
});

// The unit, switching COMP's 1-knob on from off, puts Attack at 24.87 ms, Release at 295.5 ms, Auto Makeup off and
// the level at 0, whatever they held (URX44V); switched off, it moves nothing else.
describe("COMP's 1-knob switch", () => {
  const comp = "ch.ch1.comp";
  const mounted = async (held: [string, number | boolean][]): Promise<Mounted> => {
    const m = await mount();
    for (const [path, value] of held) await m.store.set(`${comp}.${path}`, value);
    await open(m.shell, "channel-view", "ch1");
    await open(m.shell, "ch.comp", "ch1");
    return m;
  };
  const press = async (shell: Shell): Promise<void> => {
    shell.root.querySelector<HTMLElement>(".oneknob")?.click();
    await flush();
  };
  const read = (store: DeviceStore): unknown[] =>
    ["oneKnob.on", "attack", "release", "autoMakeup", "oneKnob.level"].map((p) => store.get(`${comp}.${p}`, "absent"));

  it("switched on from off, takes Attack, Release, Auto Makeup and the level to the knob's, the level after the switch", async () => {
    const { shell, store } = await mounted([
      ["attack", 10],
      ["release", 100],
      ["autoMakeup", true],
      ["oneKnob.level", 30],
    ]);
    const sent = vi.spyOn(SimTransport.prototype, "write");
    await press(shell);
    expect(read(store)).toEqual([true, 24.87, 295.5, false, 0]);
    expect(sent.mock.calls.map(([path]) => String(path).slice(comp.length + 1))).toEqual([
      "attack",
      "release",
      "autoMakeup",
      "oneKnob.on",
      "oneKnob.level",
    ]);
  });

  it("switched off, moves nothing but the switch", async () => {
    const { shell, store } = await mounted([
      ["oneKnob.on", true],
      ["attack", 10],
      ["release", 100],
      ["autoMakeup", true],
      ["oneKnob.level", 30],
    ]);
    const sent = vi.spyOn(SimTransport.prototype, "write");
    await press(shell);
    expect(read(store)).toEqual([false, 10, 100, true, 30]);
    expect(sent.mock.calls.map(([path]) => path)).toEqual([`${comp}.oneKnob.on`]);
  });
});

describe("COMP's makeup gain while Auto Makeup is on", () => {
  it("reads it out on the bar and does not turn it", async () => {
    const { shell, store } = await mount();
    await open(shell, "channel-view", "ch1");
    await open(shell, "ch.comp", "ch1");
    const gain = (): HTMLElement | undefined =>
      [...shell.root.querySelectorAll<HTMLElement>(".knob-cell")].find(
        (c) => c.querySelector(".knob-cell-label")?.textContent === "Gain",
      );
    expect(gain()?.classList.contains("is-driven")).toBe(false);
    expect(gain()?.getAttribute("aria-disabled")).toBeNull();

    await store.set("ch.ch1.comp.autoMakeup", true);
    await flush();
    const before = store.num("ch.ch1.comp.gain", 0);
    expect(gain()?.querySelector(".knob-cell-value")?.textContent, "the reading stays").toBe("2.0dB");
    expect(gain()?.classList.contains("is-driven")).toBe(true);
    expect(gain()?.getAttribute("aria-disabled")).toBe("true");

    gain()?.dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowUp", bubbles: true }));
    await flush();
    expect(store.num("ch.ch1.comp.gain", 0), "and the key does not move it").toBe(before);
  });
});

describe("the EQ screen's readout bar", () => {
  const labels = (shell: Shell): string[] =>
    [...shell.root.querySelectorAll(".knob-cell")].map((c) => c.querySelector(".knob-cell-label")?.textContent ?? "");

  // Q on a Bell alone and the gain on every shape but a pass filter, each in its own box.
  it.each([
    ["low", "HPF", ["", "", "LOW Freq.", ""]],
    ["low", "L.Shelf", ["", "", "LOW Freq.", "LOW Gain"]],
    ["low", "Bell", ["", "LOW Q", "LOW Freq.", "LOW Gain"]],
    ["high", "LPF", ["", "", "HIGH Freq.", ""]],
    ["high", "H.Shelf", ["", "", "HIGH Freq.", "HIGH Gain"]],
    ["high", "Bell", ["", "HIGH Q", "HIGH Freq.", "HIGH Gain"]],
  ])("carries what a %s band's %s reads", async (band, shape, want) => {
    const { shell, store } = await mount();
    await store.set("ui.eqBand", band);
    await store.set(`ch.ch1.eq.${band}.shape`, shape);
    await open(shell, "channel-view", "ch1");
    await open(shell, "ch.eq", "ch1");
    expect(labels(shell)).toEqual(want);
  });

  // The unit's knob takes a band's Q a twelfth of an octave a detent, and down to a wider bell turned to the right.
  it("turns a band's Q down the stops of twelve an octave, the way the unit's knob turns it", async () => {
    const { shell, store } = await mount();
    await store.set("ui.eqBand", "lowMid");
    await open(shell, "channel-view", "ch1");
    await open(shell, "ch.eq", "ch1");
    const q = (): HTMLElement | undefined =>
      [...shell.root.querySelectorAll<HTMLElement>(".knob-cell")].find((c) => c.querySelector(".knob-cell-label")?.textContent === "L-MID Q");
    const turn = async (key: string, times = 1): Promise<string[]> => {
      const read: string[] = [];
      for (let i = 0; i < times; i++) {
        q()?.dispatchEvent(new KeyboardEvent("keydown", { key, bubbles: true, cancelable: true }));
        await flush();
        read.push(q()?.querySelector(".knob-cell-value")?.textContent ?? "");
      }
      return read;
    };
    expect(q()?.querySelector(".knob-cell-value")?.textContent).toBe("0.71");
    expect(await turn("ArrowRight", 4), "a detent to the right, a stop wider").toEqual(["0.67", "0.63", "0.59", "0.56"]);
    expect(await turn("ArrowLeft", 11), "and to the left, a stop narrower").toEqual(
      ["0.59", "0.63", "0.67", "0.71", "0.75", "0.79", "0.84", "0.89", "0.94", "1.00", "1.06"],
    );
    expect(store.num("ch.ch1.eq.lowMid.q", 0), "the value kept is the stop shown").toBe(1.06);
    expect([...(await turn("Home")), ...(await turn("End"))], "the travel starts at the narrowest").toEqual(["16.00", "0.50"]);
    expect([q()?.getAttribute("aria-valuemin"), q()?.getAttribute("aria-valuemax")]).toEqual(["0.5", "16"]);

    // A value the stops do not hold, as a scene the unit saved can carry, turns a stop on from the stop nearest it.
    await store.set("ch.ch1.eq.lowMid.q", 0.7);
    await flush();
    expect([...(await turn("ArrowRight")), ...(await turn("ArrowLeft"))]).toEqual(["0.67", "0.71"]);

    // A drag from it leaves it as it is until the drag reaches a stop other than the one nearest it (0.71), and
    // then takes it the drag's way: a stop is 3.2px past the 4px slop, and 16px with Shift.
    const drag = async (dy: number, shiftKey = false, from = 0.7): Promise<number> => {
      await store.set("ch.ch1.eq.lowMid.q", from);
      await flush();
      q()?.dispatchEvent(new MouseEvent("pointerdown", { clientX: 100, clientY: 100, bubbles: true }));
      window.dispatchEvent(new MouseEvent("pointermove", { clientX: 100, clientY: 100 + dy, shiftKey, bubbles: true }));
      await flush();
      const held = store.num("ch.ch1.eq.lowMid.q", 0);
      window.dispatchEvent(new MouseEvent("pointerup", { clientX: 100, clientY: 100 + dy, bubbles: true }));
      await flush();
      return held;
    };
    const drags: number[] = [];
    for (const [dy, shift] of [[-5, false], [-6, false], [5, false], [6, false], [-6, true], [-13, true], [6, true], [13, true]] as const) {
      drags.push(await drag(dy, shift));
    }
    expect(drags, "up and down 5px and 6px, then with Shift 6px and 13px").toEqual([0.7, 0.67, 0.7, 0.75, 0.7, 0.67, 0.7, 0.75]);
    // Next to an end, as 15.90 that the 0.1 steps of an earlier version could save: the drag reaches that end.
    const ends: number[] = [];
    for (const [dy, shift] of [[5, false], [6, false], [200, false], [13, true], [-6, false], [-13, true]] as const) {
      ends.push(await drag(dy, shift, 15.9));
    }
    expect(ends, "down 5px, 6px and 200px, down 13px with Shift, then up 6px and up 13px with Shift").toEqual([15.9, 16, 16, 16, 15.1, 15.1]);
    // Taken a stop and brought back inside it in the same drag, it goes back to the value it was pressed at.
    await store.set("ch.ch1.eq.lowMid.q", 0.7);
    await flush();
    q()?.dispatchEvent(new MouseEvent("pointerdown", { clientX: 100, clientY: 100, bubbles: true }));
    const back: number[] = [];
    for (const dy of [-6, -5]) {
      window.dispatchEvent(new MouseEvent("pointermove", { clientX: 100, clientY: 100 + dy, bubbles: true }));
      await flush();
      back.push(store.num("ch.ch1.eq.lowMid.q", 0));
    }
    window.dispatchEvent(new MouseEvent("pointerup", { clientX: 100, clientY: 95, bubbles: true }));
    await flush();
    expect(back, "up 6px, then back to 5px").toEqual([0.67, 0.7]);
  });

  /** Open a strip's EQ screen on `band`, with `values` set first, and turn that band's Q cell. */
  async function eqQ(strip: string, band: string, box: string, values: Record<string, string | number> = {}) {
    const model = unitById("URX44V");
    const store = new DeviceStore();
    await store.attach(new SimTransport(factoryState(model)));
    for (const [path, value] of Object.entries({ "ui.eqBand": band, ...values })) await store.set(path, value);
    const shell = new Shell(buildRegistry(), store, model, [{ id: "channel-view", strip }, { id: "ch.eq", strip }]);
    await flush();
    const q = (): HTMLElement | undefined =>
      [...shell.root.querySelectorAll<HTMLElement>(".knob-cell")].find((c) => c.querySelector(".knob-cell-label")?.textContent === `${box} Q`);
    const read = (): string => q()?.querySelector(".knob-cell-value")?.textContent ?? "";
    const turn = async (key: string, times = 1): Promise<string[]> => {
      const seen: string[] = [];
      for (let i = 0; i < times; i++) {
        q()?.dispatchEvent(new KeyboardEvent("keydown", { key, bubbles: true, cancelable: true }));
        await flush();
        seen.push(read());
      }
      return seen;
    };
    return { read, turn };
  }

  // The bands and buses read on a URX44V take the same stops the same way: CH 1's LOW and HIGH taken to Bell, and
  // the L-MID of MIX 1 and of STEREO, from 0.71 to 0.67 a detent to the right and back to 0.71 a detent to the left.
  it.each([
    ["ch1", "low", "LOW"],
    ["ch1", "high", "HIGH"],
    ["bus.mix1", "lowMid", "L-MID"],
    ["bus.stereo", "lowMid", "L-MID"],
  ])("turns %s's %s Q a stop down to the right and back to the left", async (strip, band, box) => {
    const { read, turn } = await eqQ(strip, band, box, { [`ch.${strip}.eq.${band}.shape`]: "Bell" });
    expect(read()).toBe("0.71");
    expect([...(await turn("ArrowRight")), ...(await turn("ArrowLeft"))]).toEqual(["0.67", "0.71"]);
  });

  // The table's ends are 0.50 and 16.00, and the knob stops at them (confirmed on a URX44V: CH 1's H-MID Q stayed at
  // 0.50 a detent to the right, and read 0.53 and 0.56 a detent at a time to the left; from 16.00 it read 15.10,
  // 14.25 and 13.45 a detent at a time to the right).
  it.each([
    [0.5, "ArrowRight", 1, ["0.50"]],
    [0.5, "ArrowLeft", 2, ["0.53", "0.56"]],
    [16, "ArrowLeft", 1, ["16.00"]],
    [16, "ArrowRight", 3, ["15.10", "14.25", "13.45"]],
  ])("turns H-MID's Q from %s with %s %s time(s)", async (from, key, times, reads) => {
    const { read, turn } = await eqQ("ch1", "highMid", "H-MID", { "ch.ch1.eq.highMid.q": from });
    expect(read()).toBe(from.toFixed(2));
    expect(await turn(key, times)).toEqual(reads);
  });
});
