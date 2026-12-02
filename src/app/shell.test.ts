import { afterEach, describe, expect, it } from "vitest";
import { SimTransport } from "../device/sim-transport";
import { DeviceStore } from "../device/store";
import { factoryState } from "../model/defaults";
import { unitById } from "../model/units";
import { buildRegistry } from "../screens";
import { Shell } from "./shell";

const shells: Shell[] = [];

afterEach(() => {
  for (const shell of shells.splice(0)) shell.destroy();
  document.body.replaceChildren();
});

describe("a route naming no screen", () => {
  it("says so where the screen goes, and steps back to the screen under it", async () => {
    const model = unitById("URX44V");
    const store = new DeviceStore();
    await store.attach(new SimTransport(factoryState(model)));
    const shell = new Shell(buildRegistry(), store, model, [{ id: "nowhere" }], { ownsDocument: false });
    shells.push(shell);
    document.body.appendChild(shell.root);
    expect(shell.root.querySelector(".main .screen-missing")?.textContent).toBe('No screen registered for "nowhere"');
    shell.ctx.nav.back();
    await new Promise((resolve) => setImmediate(resolve));
    expect([shell.root.dataset["screen"], shell.root.querySelector(".screen-missing")]).toEqual(["home", null]);
  });
});
