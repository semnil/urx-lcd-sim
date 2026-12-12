// A selection the unit makes itself: the channel screens come onto it and HOME turns to its bank.
import { afterEach, describe, expect, it } from "vitest";
import { Shell } from "../app/shell";
import type { Route } from "../app/navigator";
import { DeviceStore } from "../device/store";
import { SimTransport } from "../device/sim-transport";
import { factoryState } from "../model/defaults";
import { unitById } from "../model/units";
import { buildRegistry } from "./index";

const flush = (): Promise<void> => new Promise((resolve) => setImmediate(resolve));

const shells: Shell[] = [];
afterEach(() => {
  for (const shell of shells.splice(0)) shell.destroy();
  document.body.replaceChildren();
});

async function mount(start: Route[] = []): Promise<{ shell: Shell; transport: SimTransport }> {
  const model = unitById("URX44V");
  const store = new DeviceStore();
  const transport = new SimTransport(factoryState(model));
  await store.attach(transport);
  const shell = new Shell(buildRegistry(), store, model, start);
  shells.push(shell);
  await flush();
  return { shell, transport };
}

const home = (shell: Shell) => ({
  side: shell.ctx.store.str("ui.bankSide", "input"),
  bank: shell.ctx.store.num("ui.bank", 0),
  shown: [...shell.root.querySelectorAll(".home-main .strip:not(.strip-empty)")].length,
  selected: shell.root.querySelector(".home-main .strip.is-selected .strip-labels")?.firstChild?.textContent,
});

describe("a selection the unit makes itself", () => {
  it("turns HOME to the side and the bank that hold it", async () => {
    const { shell, transport } = await mount();

    transport.inject("ui.selectedStrip", "fx2");
    await flush();
    expect(home(shell)).toMatchObject({ side: "input", bank: 2, selected: "FX2" });

    transport.inject("ui.selectedStrip", "bus.stereo");
    await flush();
    expect(home(shell)).toMatchObject({ side: "output", bank: 0, selected: "STEREO" });
  });

  it("leaves HOME where it is when it shows the strip already", async () => {
    const { shell, transport } = await mount();
    transport.inject("ui.selectedStrip", "ch3");
    await flush();
    expect(home(shell)).toMatchObject({ side: "input", bank: 0, selected: "CH 3" });
  });

  it("moves nothing when it names no strip of the model", async () => {
    const { shell, transport } = await mount([{ id: "channel-view", strip: "ch1" }]);
    transport.inject("ui.selectedStrip", "fx2");
    await flush();
    // A URX22's stereo input: the URX44V has no such strip.
    transport.inject("ui.selectedStrip", "ch_3_4");
    await flush();
    expect([shell.ctx.store.str("ui.bankSide", "input"), shell.ctx.store.num("ui.bank", 0)]).toEqual(["input", 2]);
    expect(shell.ctx.nav.current).toEqual({ id: "channel-view", strip: "fx2" });
  });

  it("brings the channel screens onto it, and a screen with no strip stays on top", async () => {
    const { shell, transport } = await mount([{ id: "channel-view", strip: "ch1" }]);

    transport.inject("ui.selectedStrip", "ch_7_8");
    await flush();
    expect(shell.ctx.nav.current).toEqual({ id: "channel-view", strip: "ch_7_8" });

    shell.ctx.nav.push({ id: "setup" });
    transport.inject("ui.selectedStrip", "bus.mix1");
    await flush();
    expect(shell.ctx.nav.current).toEqual({ id: "setup" });
    shell.ctx.nav.back();
    expect(shell.ctx.nav.current).toEqual({ id: "channel-view", strip: "bus.mix1" });
  });

  it("is the unit's alone: a strip selected on the glass moves neither HOME's bank nor the screens", async () => {
    const { shell } = await mount([{ id: "channel-view", strip: "ch1" }]);
    shell.ctx.nav.back();
    await flush();
    shell.ctx.nav.push({ id: "channel-view", strip: "ch1" });
    shell.ctx.nav.push({ id: "setup" });

    void shell.ctx.store.set("ui.selectedStrip", "fx2");
    await flush();

    expect([shell.ctx.store.str("ui.bankSide", "input"), shell.ctx.store.num("ui.bank", 0)]).toEqual(["input", 0]);
    shell.ctx.nav.back();
    expect(shell.ctx.nav.current).toEqual({ id: "channel-view", strip: "ch1" });
  });
});
