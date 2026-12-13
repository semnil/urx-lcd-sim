import { describe, expect, it, vi } from "vitest";
import { DeviceStore, type WriteFailure } from "./store";
import { SimTransport } from "./sim-transport";
import type { DeviceTransport, Notify, WriteOrigin } from "./transport";
import type { ParamPath, ParamValue } from "./path";
import { applyScene } from "../model/scene-state";

const tick = (): Promise<void> => new Promise((resolve) => setTimeout(resolve, 0));

function simStore(initial: [ParamPath, ParamValue][] = []): { store: DeviceStore; transport: SimTransport } {
  const transport = new SimTransport(initial);
  const store = new DeviceStore();
  return { store, transport };
}

/** A write sent to a held device, which the test takes, holding `held` (the value written unless given), or refuses, and on a device that queues, sends. */
interface HeldWrite {
  path: ParamPath;
  value: ParamValue;
  take: (held?: ParamValue) => void;
  refuse: () => void;
  send: () => void;
}

/**
 * A device whose writes wait until the test takes or refuses each one, and
 * that can announce a value, its own change or an echo. A write goes out to it
 * as it is written, or with `queues` only when the test sends it.
 */
function heldDevice(
  initial: [ParamPath, ParamValue][],
  queues = false,
): {
  transport: DeviceTransport;
  writes: HeldWrite[];
  announce: (path: ParamPath, value: ParamValue, echo?: boolean) => void;
} {
  const writes: HeldWrite[] = [];
  let listener: ((n: Notify) => void) | null = null;
  const transport: DeviceTransport = {
    kind: "bridge",
    snapshot: () => Promise.resolve(new Map(initial)),
    write: (path, value, onSent) =>
      new Promise<ParamValue>((resolve, reject) => {
        const send = (): void => onSent?.();
        writes.push({ path, value, take: (held = value) => resolve(held), refuse: () => reject(new Error("device said no")), send });
        if (!queues) send();
      }),
    onNotify: (l) => {
      listener = l;
      return () => {
        listener = null;
      };
    },
    close: () => {},
  };
  return { transport, writes, announce: (path, value, echo = false) => listener?.({ path, value, echo }) };
}

/** A store on `device`, and each refusal it reports as [attempted, restored]. */
async function storeOn(device: { transport: DeviceTransport }): Promise<{ store: DeviceStore; failures: [ParamValue, ParamValue | undefined][] }> {
  const store = new DeviceStore();
  await store.attach(device.transport);
  const failures: [ParamValue, ParamValue | undefined][] = [];
  store.onWriteFailure((f: WriteFailure) => failures.push([f.attempted, f.restored]));
  return { store, failures };
}

describe("DeviceStore", () => {
  it("serves the transport snapshot after attach", async () => {
    const { store, transport } = simStore([
      ["ch.ch1.level", -3.2],
      ["ch.ch1.on", true],
      ["ch.ch1.name", "VocalMic"],
    ]);
    await store.attach(transport);

    expect(store.num("ch.ch1.level")).toBe(-3.2);
    expect(store.bool("ch.ch1.on")).toBe(true);
    expect(store.str("ch.ch1.name")).toBe("VocalMic");
  });

  it("tells its listeners of the values a transport it moves onto does not hold", async () => {
    const store = new DeviceStore();
    await store.attach(new SimTransport([["a", 1], ["b", 2]]));
    const changed: ParamPath[] = [];
    store.onChange((paths) => changed.push(...paths));

    await store.attach(new SimTransport([]));
    store.flush();

    expect(store.has("a")).toBe(false);
    expect([...changed].sort()).toEqual(["a", "b"]);
  });

  it("keeps the screens' own values the transport it moves onto cannot write, and takes the rest from its snapshot", async () => {
    const store = new DeviceStore();
    store.setScreenOnly((path) => path.startsWith("ui."));
    await store.attach(new SimTransport([["ui.menu", "Edit"], ["ui.tab", "Play"], ["ui.read", "old"], ["a", 1]]));
    const changed: ParamPath[] = [];
    store.onChange((paths) => changed.push(...paths));
    // The new transport writes ui.tab and none of the others, and its snapshot holds ui.read.
    const unit: DeviceTransport = {
      kind: "bridge",
      snapshot: () => Promise.resolve(new Map<ParamPath, ParamValue>([["ui.read", "new"]])),
      writable: (path) => path === "ui.tab",
      write: (_path, value) => Promise.resolve(value),
      onNotify: () => () => undefined,
      close: () => {},
    };

    await store.attach(unit);
    store.flush();

    expect([store.str("ui.menu", ""), store.has("ui.tab"), store.str("ui.read", ""), store.has("a")]).toEqual(["Edit", false, "new", false]);
    expect([...changed].sort(), "what stays is no change").toEqual(["a", "ui.read", "ui.tab"]);
  });

  it("stays on its transport when the new one's snapshot cannot be read", async () => {
    const { store, transport: sim } = simStore([["ch.ch1.gain", 20]]);
    await store.attach(sim);
    const sent: ParamValue[] = [];
    let unsubscribed = false;
    const unreadable: DeviceTransport = {
      kind: "bridge",
      snapshot: () => Promise.reject(new Error("read timed out")),
      write: (_path, value) => {
        sent.push(value);
        return Promise.resolve(value);
      },
      onNotify: () => () => {
        unsubscribed = true;
      },
      close: () => {},
    };

    await expect(store.attach(unreadable)).rejects.toThrow("read timed out");
    expect([store.kind, store.num("ch.ch1.gain")]).toEqual(["sim", 20]);
    expect(unsubscribed, "it no longer listens to the transport it could not read").toBe(true);

    await store.set("ch.ch1.gain", 21);
    expect(sent, "nothing is sent to the transport it could not read").toEqual([]);
    expect(sim.peek("ch.ch1.gain"), "the edit goes where the store still is").toBe(21);
  });

  it("drops a snapshot that comes in after a later attach", async () => {
    const store = new DeviceStore();
    let answer: (snap: Map<ParamPath, ParamValue>) => void = () => {};
    let unsubscribed = false;
    const slow: DeviceTransport = {
      kind: "bridge",
      snapshot: () =>
        new Promise((resolve) => {
          answer = resolve;
        }),
      write: (_path, value) => Promise.resolve(value),
      onNotify: () => () => {
        unsubscribed = true;
      },
      close: () => {},
    };

    const first = store.attach(slow);
    await store.attach(new SimTransport([["p1", 0], ["p2", 0]]));
    answer(new Map([["p1", -40]]));
    await first;

    expect([store.kind, store.num("p1", 99), store.has("p2")]).toEqual(["sim", 0, true]);
    expect(unsubscribed, "it no longer listens to the transport it moved past").toBe(true);
  });

  it("takes what the transport announces while its snapshot is read", async () => {
    const store = new DeviceStore();
    let answer: (snap: Map<ParamPath, ParamValue>) => void = () => {};
    let announce: (n: Notify) => void = () => {};
    const unit: DeviceTransport = {
      kind: "bridge",
      snapshot: () =>
        new Promise((resolve) => {
          answer = resolve;
        }),
      write: (_path, value) => Promise.resolve(value),
      onNotify: (listener) => {
        announce = listener;
        return () => {};
      },
      close: () => {},
    };

    const attaching = store.attach(unit);
    announce({ path: "p", value: 55, echo: false });
    answer(new Map([["p", 10]]));
    await attaching;

    expect(store.num("p")).toBe(55);
  });

  it("leaves the new transport's value alone when a write to the old one is refused", async () => {
    const old = heldDevice([["p", 0]]);
    const { store } = await storeOn(old);
    const write = store.set("p", 5);
    await store.attach(new SimTransport([["p", 5]]));

    old.writes[0]!.refuse();
    await write;

    expect(store.num("p")).toBe(5);
  });

  it("goes back to what the new transport holds when writes on both sides of the move are refused", async () => {
    const old = heldDevice([["p", 0]]);
    const { store } = await storeOn(old);
    const before = store.set("p", 5);
    const next = heldDevice([["p", 7]]);
    await store.attach(next.transport);
    const second = store.set("p", 8);

    old.writes[0]!.refuse();
    await before;
    const third = store.set("p", 9);
    next.writes[0]!.refuse();
    await second;
    next.writes[1]!.refuse();
    await third;

    expect(store.num("p")).toBe(7);
  });

  it("returns the fallback for a path the device never reported", async () => {
    const { store, transport } = simStore();
    await store.attach(transport);
    expect(store.num("ch.ch9.level", -96)).toBe(-96);
    expect(store.has("ch.ch9.level")).toBe(false);
  });

  it("writes through to the transport and reads back the same value", async () => {
    const { store, transport } = simStore([["ch.ch1.level", 0]]);
    await store.attach(transport);

    await store.set("ch.ch1.level", -6);

    expect(store.num("ch.ch1.level")).toBe(-6);
    expect(transport.peek("ch.ch1.level")).toBe(-6);
  });

  it("adopts a change the device made on its own", async () => {
    const { store, transport } = simStore([["ch.ch1.on", true]]);
    await store.attach(transport);

    transport.inject("ch.ch1.on", false);

    expect(store.bool("ch.ch1.on")).toBe(false);
  });

  it("reverts the mirror when the device refuses the write", async () => {
    const failing: DeviceTransport = {
      kind: "sim",
      snapshot: () => Promise.resolve(new Map<ParamPath, ParamValue>([["ch.ch1.level", -3]])),
      write: () => Promise.reject(new Error("device said no")),
      onNotify: () => () => {},
      close: () => {},
    };
    const store = new DeviceStore();
    await store.attach(failing);
    const failures: unknown[] = [];
    store.onWriteFailure((f) => failures.push(f));

    await store.set("ch.ch1.level", 5);

    expect(store.num("ch.ch1.level")).toBe(-3);
    expect(failures).toHaveLength(1);
  });

  it("takes every notify that differs from the mirror, whether it is an echo or not", async () => {
    const device = heldDevice([["ch.ch1.level", 0]]);
    const { store } = await storeOn(device);
    const shown: number[] = [];
    store.onChange(() => shown.push(store.num("ch.ch1.level")));

    void store.set("ch.ch1.level", -2);
    store.flush();
    device.announce("ch.ch1.level", -1, true);
    store.flush();
    device.announce("ch.ch1.level", -3, false);
    store.flush();
    device.announce("ch.ch1.level", -3, true);
    store.flush();

    expect(shown).toEqual([-2, -1, -3]);
  });

  it("keeps a later write the device took when an earlier one is refused", async () => {
    const device = heldDevice([["ch.ch1.level", 0]]);
    const { store, failures } = await storeOn(device);
    const first = store.set("ch.ch1.level", -1);
    const second = store.set("ch.ch1.level", -2);

    device.writes[1]!.take();
    await second;
    device.writes[0]!.refuse();
    await first;

    expect(store.num("ch.ch1.level")).toBe(-2);
    expect(failures).toEqual([[-1, -2]]);
  });

  it("keeps what the device announced while a refused write waited", async () => {
    const device = heldDevice([["ch.ch1.level", 0]]);
    const { store, failures } = await storeOn(device);
    const write = store.set("ch.ch1.level", -1);

    device.announce("ch.ch1.level", -40);
    device.writes[0]!.refuse();
    await write;

    expect(store.num("ch.ch1.level")).toBe(-40);
    expect(failures).toEqual([[-1, -40]]);
  });

  it("goes back to what the device holds when every write is refused", async () => {
    const device = heldDevice([["ch.ch1.level", 0]]);
    const { store, failures } = await storeOn(device);
    const first = store.set("ch.ch1.level", -1);
    const second = store.set("ch.ch1.level", -2);

    device.writes[0]!.refuse();
    await first;
    device.writes[1]!.refuse();
    await second;

    expect(store.num("ch.ch1.level")).toBe(0);
    expect(failures).toEqual([[-1, -2], [-2, 0]]);
  });

  it("goes back to the write the device took when a later one is refused", async () => {
    const device = heldDevice([["ch.ch1.level", 0]]);
    const { store, failures } = await storeOn(device);
    const first = store.set("ch.ch1.level", -1);
    const second = store.set("ch.ch1.level", -2);

    device.writes[0]!.take();
    await first;
    device.writes[1]!.refuse();
    await second;

    expect(store.num("ch.ch1.level")).toBe(-1);
    expect(failures).toEqual([[-2, -1]]);
  });

  it("goes back to what the device announced when a later write is refused", async () => {
    const device = heldDevice([["ch.ch1.level", 0]]);
    const { store, failures } = await storeOn(device);
    const first = store.set("ch.ch1.level", -1);
    device.announce("ch.ch1.level", -40);
    const second = store.set("ch.ch1.level", -3);

    device.writes[0]!.refuse();
    await first;
    device.writes[1]!.refuse();
    await second;

    expect(store.num("ch.ch1.level")).toBe(-40);
    expect(failures).toEqual([[-1, -3], [-3, -40]]);
  });

  it("goes back to what the device announced for a write it then took when a later write is refused", async () => {
    const device = heldDevice([["ch.ch1.gain", 0]]);
    const { store, failures } = await storeOn(device);
    const first = store.set("ch.ch1.gain", 15);
    device.announce("ch.ch1.gain", 10);
    const second = store.set("ch.ch1.gain", 3);

    device.writes[0]!.take();
    await first;
    device.writes[1]!.refuse();
    await second;

    expect(store.num("ch.ch1.gain")).toBe(10);
    expect(failures).toEqual([[3, 10]]);
  });

  it("goes back to what the device holds after a write it took when a later write is refused", async () => {
    const device = heldDevice([["ch.ch1.gain", 0]]);
    const { store, failures } = await storeOn(device);
    const first = store.set("ch.ch1.gain", 1.25);
    const second = store.set("ch.ch1.gain", 3);

    device.writes[0]!.take(1.3);
    await first;
    device.writes[1]!.refuse();
    await second;

    expect(store.num("ch.ch1.gain")).toBe(1.3);
    expect(failures).toEqual([[3, 1.3]]);
  });

  it("goes back to a write the device took after it announced a value when a later write is refused", async () => {
    const device = heldDevice([["ch.ch1.level", 0]]);
    const { store, failures } = await storeOn(device);
    const first = store.set("ch.ch1.level", -1);
    device.announce("ch.ch1.level", -40);
    const second = store.set("ch.ch1.level", -2);
    const third = store.set("ch.ch1.level", -3);

    device.writes[1]!.take();
    await second;
    device.writes[2]!.refuse();
    await third;
    device.writes[0]!.refuse();
    await first;

    expect(store.num("ch.ch1.level")).toBe(-2);
    expect(failures).toEqual([[-3, -2], [-1, -2]]);
  });

  it("keeps a write still to go out on screen over what the device announces, and goes back to a write it took after that when the last is refused", async () => {
    const device = heldDevice([["ch.ch1.level", 0]], true);
    const { store, failures } = await storeOn(device);
    const first = store.set("ch.ch1.level", -1);
    const second = store.set("ch.ch1.level", -2);
    const third = store.set("ch.ch1.level", -3);
    device.writes[0]!.send();

    device.announce("ch.ch1.level", -40);
    expect(store.num("ch.ch1.level"), "while later writes wait to go out").toBe(-3);
    device.writes[0]!.take();
    await first;
    device.writes[1]!.send();
    device.writes[1]!.take();
    await second;
    device.writes[2]!.send();
    device.writes[2]!.refuse();
    await third;

    expect(store.num("ch.ch1.level")).toBe(-2);
    expect(failures).toEqual([[-3, -2]]);
  });

  it("goes back to what the device announced before writes still to go out when every write is refused", async () => {
    const device = heldDevice([["ch.ch1.level", 0]], true);
    const { store, failures } = await storeOn(device);
    const first = store.set("ch.ch1.level", -1);
    const second = store.set("ch.ch1.level", -2);
    const third = store.set("ch.ch1.level", -3);
    device.writes[0]!.send();

    device.announce("ch.ch1.level", -40);
    device.writes[0]!.refuse();
    await first;
    device.writes[1]!.send();
    device.writes[1]!.refuse();
    await second;
    device.writes[2]!.send();
    device.writes[2]!.refuse();
    await third;

    expect(store.num("ch.ch1.level")).toBe(-40);
    expect(failures).toEqual([
      [-1, -3],
      [-2, -3],
      [-3, -40],
    ]);
  });

  it("goes back to the later of two writes the device took when their answers come in the other order", async () => {
    const device = heldDevice([["ch.ch1.level", 0]]);
    const { store, failures } = await storeOn(device);
    const first = store.set("ch.ch1.level", -1);
    const second = store.set("ch.ch1.level", -2);
    const third = store.set("ch.ch1.level", -3);

    device.writes[1]!.take();
    await second;
    device.writes[0]!.take();
    await first;
    device.writes[2]!.refuse();
    await third;

    expect(store.num("ch.ch1.level")).toBe(-2);
    expect(failures).toEqual([[-3, -2]]);
  });

  it("keeps a newer write of the same value when an earlier one is refused", async () => {
    const device = heldDevice([["ch.ch1.level", 0]]);
    const { store, failures } = await storeOn(device);
    const first = store.set("ch.ch1.level", -1);
    void store.set("ch.ch1.level", -2);
    const third = store.set("ch.ch1.level", -1);

    device.writes[0]!.refuse();
    await first;
    expect(store.num("ch.ch1.level"), "while the newer write waits").toBe(-1);
    device.writes[1]!.take();
    device.writes[2]!.take();
    await third;

    expect(store.num("ch.ch1.level")).toBe(-1);
    expect(failures).toEqual([[-1, -1]]);
  });

  it("keeps what the device announced after the refused write was sent", async () => {
    const device = heldDevice([["ch.ch1.level", 0]]);
    const { store, failures } = await storeOn(device);
    const first = store.set("ch.ch1.level", -1);
    const second = store.set("ch.ch1.level", -2);
    device.announce("ch.ch1.level", -40);

    device.writes[0]!.take();
    await first;
    device.writes[1]!.refuse();
    await second;

    expect(store.num("ch.ch1.level")).toBe(-40);
    expect(failures).toEqual([[-2, -40]]);
  });

  it("says a refusal put the value back only when it did", async () => {
    const device = heldDevice([["ch.ch1.level", 0]]);
    const store = new DeviceStore();
    await store.attach(device.transport);
    const putBack: [ParamValue, ParamValue | undefined, boolean][] = [];
    store.onWriteFailure((f) => putBack.push([f.attempted, f.restored, f.putBack]));
    const first = store.set("ch.ch1.level", -1);
    const second = store.set("ch.ch1.level", -2);
    device.writes[0]!.refuse();
    await first;
    device.writes[1]!.refuse();
    await second;
    const third = store.set("ch.ch1.level", -3);
    device.announce("ch.ch1.level", -40);
    device.writes[2]!.refuse();
    await third;

    expect(putBack).toEqual([[-1, -2, false], [-2, 0, true], [-3, -40, false]]);
  });

  it("tells its device listeners of the device's own values, and not of echoes or of what the mirror holds already", async () => {
    const device = heldDevice([["ch.ch1.level", 0]]);
    const store = new DeviceStore();
    await store.attach(device.transport);
    const heard: [ParamPath, ParamValue][] = [];
    store.onDeviceValue((path, value) => heard.push([path, value]));
    device.announce("ch.ch1.level", -40);
    device.announce("ch.ch1.level", -40);
    device.announce("ch.ch1.level", -30, true);
    const write = store.set("ch.ch1.level", -1);
    device.announce("ch.ch1.level", -1);
    device.writes[0]!.take();
    await write;

    expect(heard).toEqual([["ch.ch1.level", -40], ["ch.ch1.level", -1]]);
  });

  it("hears no move in a value announced again while a write awaits the device", async () => {
    const device = heldDevice([["ch.ch1.level", 0]]);
    const store = new DeviceStore();
    await store.attach(device.transport);
    const heard: ParamValue[] = [];
    store.onDeviceValue((_, value) => heard.push(value));
    device.announce("ch.ch1.level", -30);
    const write = store.set("ch.ch1.level", -1);
    device.announce("ch.ch1.level", -30);
    device.writes[0]!.take();
    await write;

    expect(heard).toEqual([-30]);
  });

  it.each(["refused", "taken"] as const)("hears a move announced while a write was yet to go out only once a refusal puts it on screen, the write %s", async (answer) => {
    const device = heldDevice([["ch.ch1.level", 0]], true);
    const store = new DeviceStore();
    await store.attach(device.transport);
    const heard: ParamValue[] = [];
    store.onDeviceValue((_, value) => heard.push(value));
    const write = store.set("ch.ch1.level", -1);
    device.announce("ch.ch1.level", -40);
    expect([heard, store.num("ch.ch1.level")], "held behind the write").toEqual([[], -1]);
    device.writes[0]!.send();
    if (answer === "refused") device.writes[0]!.refuse();
    else device.writes[0]!.take();
    await write;

    expect([heard, store.num("ch.ch1.level")]).toEqual(answer === "refused" ? [[-40], -40] : [[], -1]);
  });

  it.each(["nothing", "the device", "a later write", "a move onto another transport"] as const)("says whether a late refusal of a path it cannot write put the value back, with %s changing it since", async (since) => {
    const device = heldDevice([["ch.ch1.level", 0]]);
    Object.assign(device.transport, { writable: (path: ParamPath) => path !== "ch.ch1.level" });
    const store = new DeviceStore();
    await store.attach(device.transport);
    const failures: [ParamValue | undefined, boolean][] = [];
    store.onWriteFailure((f) => failures.push([f.restored, f.putBack]));
    void store.set("ch.ch1.level", -1);
    expect(store.num("ch.ch1.level"), "taken back at once").toBe(0);
    if (since === "the device") device.announce("ch.ch1.level", -42);
    if (since === "a later write") {
      Object.assign(device.transport, { writable: () => true });
      void store.set("ch.ch1.level", -42);
    }
    if (since === "a move onto another transport") await store.attach(new SimTransport([["ch.ch1.level", -42]]));
    device.writes[0]!.refuse();
    await tick();

    expect(failures).toEqual([since === "nothing" ? [0, true] : [-42, false]]);
  });

  it("hears a move once, though a refusal then puts the same value back while an earlier write still awaits", async () => {
    const device = heldDevice([["ch.ch1.level", 0]]);
    const store = new DeviceStore();
    await store.attach(device.transport);
    const heard: ParamValue[] = [];
    store.onDeviceValue((_, value) => heard.push(value));
    const first = store.set("ch.ch1.level", -1);
    device.announce("ch.ch1.level", -40);
    const second = store.set("ch.ch1.level", -2);
    device.writes[1]!.refuse();
    await second;
    device.writes[0]!.refuse();
    await first;

    expect([heard, store.num("ch.ch1.level")]).toEqual([[-40], -40]);
  });

  it("hears a move held behind queued writes once, when the first refusal puts it on screen and not when a later one does again", async () => {
    const device = heldDevice([["ch.ch1.level", 0]], true);
    const store = new DeviceStore();
    await store.attach(device.transport);
    const heard: ParamValue[] = [];
    store.onDeviceValue((_, value) => heard.push(value));
    const first = store.set("ch.ch1.level", -1);
    const second = store.set("ch.ch1.level", -2);
    device.announce("ch.ch1.level", -40);
    device.writes[1]!.send();
    device.writes[1]!.refuse();
    await second;
    const third = store.set("ch.ch1.level", -3);
    device.writes[2]!.send();
    device.writes[2]!.refuse();
    await third;
    device.writes[0]!.send();
    device.writes[0]!.refuse();
    await first;

    expect([heard, store.num("ch.ch1.level")]).toEqual([[-40], -40]);
  });

  it("tells no one of a change when a write the device's announcement took off the screen is refused", async () => {
    const device = heldDevice([["ch.ch1.level", 0]]);
    const { store, failures } = await storeOn(device);
    const write = store.set("ch.ch1.level", -1);
    device.announce("ch.ch1.level", -40);
    store.flush();
    const heard: ParamPath[][] = [];
    store.onChange((paths) => heard.push([...paths]));

    device.writes[0]!.refuse();
    await write;
    store.flush();

    expect({ level: store.num("ch.ch1.level"), heard, failures }).toEqual({ level: -40, heard: [], failures: [[-1, -40]] });
  });

  it("drops a path the device never held when its write is refused", async () => {
    const device = heldDevice([]);
    const { store, failures } = await storeOn(device);
    const write = store.set("ch.ch9.level", -6);

    device.writes[0]!.refuse();
    await write;

    expect(store.has("ch.ch9.level")).toBe(false);
    expect(failures).toEqual([[-6, undefined]]);
  });

  it("sends a restore of the value a write still awaits, and settles it on the device's answer", async () => {
    const device = heldDevice([["ch.ch1.level", 5]]);
    const { store, failures } = await storeOn(device);
    const first = store.set("ch.ch1.level", 7);
    let restored = false;
    const restore = store.restore("ch.ch1.level", 7).then(() => {
      restored = true;
    });

    await tick();
    expect(device.writes.map((w) => w.value)).toEqual([7, 7]);
    expect(restored, "before the device answers").toBe(false);
    device.writes[0]!.refuse();
    await first;
    device.writes[1]!.take();
    await restore;

    expect(store.num("ch.ch1.level")).toBe(7);
    expect(failures).toEqual([[7, 7]]);
  });

  it("tells its listeners of no change when it sends again a value a write still awaits", async () => {
    const device = heldDevice([["ch.ch1.level", 5]]);
    const { store } = await storeOn(device);
    void store.set("ch.ch1.level", 7);
    await tick();
    const heard: ParamPath[][] = [];
    store.onChange((paths) => heard.push([...paths]));
    const revision = store.revision;

    void store.set("ch.ch1.level", 7);
    await tick();

    expect(device.writes.map((w) => w.value), "the value goes out again").toEqual([7, 7]);
    expect(heard).toEqual([]);
    expect(store.revision).toBe(revision);
  });

  it("tells its listeners of no change for a value sent again in an operation a lock refuses", async () => {
    const device = heldDevice([
      ["ch.ch1.level", 5],
      ["ch.ch1.on", true],
    ]);
    const { store } = await storeOn(device);
    void store.set("ch.ch1.level", 7);
    await tick();
    store.setLocked((path) => path === "ch.ch1.on");
    const heard: ParamPath[][] = [];
    store.onChange((paths) => heard.push([...paths]));

    store.operation(() => {
      void store.set("ch.ch1.level", 7);
      void store.set("ch.ch1.on", false);
    });
    await tick();

    expect(device.writes.map((w) => [w.path, w.value]), "the operation sends nothing").toEqual([["ch.ch1.level", 7]]);
    expect(heard).toEqual([]);
    expect(store.num("ch.ch1.level")).toBe(7);
  });

  it("tells its listeners of no change where a refusal puts back the value the screen shows", async () => {
    const device = heldDevice([["ch.ch1.level", 5]]);
    const { store, failures } = await storeOn(device);
    const first = store.set("ch.ch1.level", 7);
    const again = store.set("ch.ch1.level", 7);
    device.writes[0]!.take();
    await first;
    await tick();
    const heard: ParamPath[][] = [];
    store.onChange((paths) => heard.push([...paths]));

    device.writes[1]!.refuse();
    await again;
    await tick();

    expect(failures).toEqual([[7, 7]]);
    expect(heard).toEqual([]);
  });

  it("puts a scene's value back over a write of the same value that is refused", async () => {
    const device = heldDevice([
      ["ch.ch1.level", 5],
      ["ch.ch2.level", 0],
    ]);
    const { store } = await storeOn(device);
    const first = store.set("ch.ch1.level", 7);
    const recall = applyScene(store, { "ch.ch1.level": 7, "ch.ch2.level": -3 });

    device.writes[0]!.refuse();
    await first;
    device.writes[1]!.take();
    await tick();
    device.writes[2]?.take();
    await recall;

    expect({
      screen: [store.num("ch.ch1.level"), store.num("ch.ch2.level")],
      sent: device.writes.map((w) => [w.path, w.value]),
    }).toEqual({
      screen: [7, -3],
      sent: [
        ["ch.ch1.level", 7],
        ["ch.ch1.level", 7],
        ["ch.ch2.level", -3],
      ],
    });
  });

  it("puts a scene's value back over a write of another value that is refused", async () => {
    const device = heldDevice([
      ["ch.ch1.level", 5],
      ["ch.ch2.level", 0],
    ]);
    const { store } = await storeOn(device);
    const first = store.set("ch.ch1.level", 9);
    const recall = applyScene(store, { "ch.ch1.level": 7, "ch.ch2.level": -3 });

    device.writes[0]!.refuse();
    await first;
    device.writes[1]!.take();
    await tick();
    device.writes[2]?.take();
    await recall;

    expect({
      screen: [store.num("ch.ch1.level"), store.num("ch.ch2.level")],
      sent: device.writes.map((w) => [w.path, w.value]),
    }).toEqual({
      screen: [7, -3],
      sent: [
        ["ch.ch1.level", 9],
        ["ch.ch1.level", 7],
        ["ch.ch2.level", -3],
      ],
    });
  });

  it("carries the values a write rule names along with the write", async () => {
    const { store, transport } = simStore([
      ["ch.ch1.level", 0],
      ["ch.ch2.level", 0],
    ]);
    await store.attach(transport);
    store.setWriteRule((path, value) => (path === "ch.ch1.level" ? [["ch.ch2.level", value]] : []));

    await store.set("ch.ch1.level", -9);
    expect([store.num("ch.ch1.level"), store.num("ch.ch2.level")]).toEqual([-9, -9]);
    expect(transport.peek("ch.ch2.level"), "and it reached the device").toBe(-9);

    store.setWriteRule(null);
    await store.set("ch.ch1.level", -4);
    expect([store.num("ch.ch1.level"), store.num("ch.ch2.level")]).toEqual([-4, -9]);
  });

  it("puts back the rule a rule replaced when that rule is let go, and leaves a later one in place", async () => {
    const { store, transport } = simStore([
      ["a", 0],
      ["b", 0],
      ["c", 0],
    ]);
    await store.attach(transport);
    const toB = (path: ParamPath, value: ParamValue): [ParamPath, ParamValue][] => (path === "a" ? [["b", value]] : []);
    const toC = (path: ParamPath, value: ParamValue): [ParamPath, ParamValue][] => (path === "a" ? [["c", value]] : []);
    store.setWriteRule(toB);
    const letGoC = store.setWriteRule(toC);
    await store.set("a", 1);
    expect([store.num("b"), store.num("c")], "the second rule is held").toEqual([0, 1]);

    letGoC();
    await store.set("a", 2);
    expect([store.num("b"), store.num("c")], "the first rule is back").toEqual([2, 1]);

    // Let go after another rule has taken its place, a rule leaves that one held.
    const letGoB = store.setWriteRule(toB);
    store.setWriteRule(toC);
    letGoB();
    await store.set("a", 3);
    expect([store.num("b"), store.num("c")], "the later rule stays").toEqual([2, 3]);
  });

  it("puts back the screens' own values the list it replaced names when that list is let go, and leaves a later one in place", async () => {
    // A unit that writes none of `ui.`: a value the screens keep stays unsent, any other edit of one is refused.
    const store = new DeviceStore();
    const unit: DeviceTransport = {
      kind: "bridge",
      snapshot: () => Promise.resolve(new Map<ParamPath, ParamValue>([["ui.x", 0], ["ui.y", 0]])),
      writable: (path) => !path.startsWith("ui."),
      write: (_path, value) => Promise.resolve(value),
      onNotify: () => () => undefined,
      close: () => {},
    };
    await store.attach(unit);
    const kept = async (path: ParamPath, value: number): Promise<boolean> => {
      await store.set(path, value);
      return store.num(path, -1) === value;
    };
    store.setScreenOnly((path) => path === "ui.x");
    const letGoY = store.setScreenOnly((path) => path === "ui.y");
    expect([await kept("ui.x", 1), await kept("ui.y", 1)], "the second list is held").toEqual([false, true]);

    letGoY();
    expect([await kept("ui.x", 2), await kept("ui.y", 2)], "the first list is back").toEqual([true, false]);

    // Let go after another list has taken its place, a list leaves that one held.
    const letGoX = store.setScreenOnly((path) => path === "ui.x");
    store.setScreenOnly((path) => path === "ui.y");
    letGoX();
    expect([await kept("ui.x", 3), await kept("ui.y", 3)], "the later list stays").toEqual([false, true]);
  });

  it("puts a restored value back alone, without the writes a rule names", async () => {
    const { store, transport } = simStore([
      ["ch.ch1.level", 0],
      ["ch.ch2.level", 0],
    ]);
    await store.attach(transport);
    store.setWriteRule((path, value) => (path === "ch.ch1.level" ? [["ch.ch2.level", value]] : []));

    await store.restore("ch.ch1.level", -9);
    expect([store.num("ch.ch1.level"), store.num("ch.ch2.level")]).toEqual([-9, 0]);
    expect(transport.peek("ch.ch1.level"), "and it reached the device").toBe(-9);
  });

  it("sends an operation's origin with each write it makes, and none with a write a rule carries or one made after it", async () => {
    const { store, transport } = simStore([
      ["a", 0],
      ["b", 0],
      ["c", 0],
    ]);
    await store.attach(transport);
    store.setWriteRule((path, value) => (path === "a" ? [["b", value]] : []));
    const sent: [ParamPath, ParamValue, WriteOrigin | undefined][] = [];
    const original = transport.write.bind(transport);
    vi.spyOn(transport as DeviceTransport, "write").mockImplementation((path, value, onSent, origin) => {
      sent.push([path, value, origin]);
      return original(path, value, onSent);
    });

    store.operation(() => {
      void store.set("a", 3);
      void store.set("c", 4);
    }, "copy");
    await store.set("c", 5);
    expect(sent).toEqual([
      ["b", 3, undefined],
      ["a", 3, "copy"],
      ["c", 4, "copy"],
      ["c", 5, undefined],
    ]);
  });

  it("sends a copy's value with its origin where a write the same operation carried put it on the path already", async () => {
    const { store, transport } = simStore([
      ["a", 0],
      ["b", 0],
    ]);
    await store.attach(transport);
    store.setWriteRule((path, value) => (path === "a" ? [["b", value]] : []));
    const sent: [ParamPath, ParamValue, WriteOrigin | undefined][] = [];
    const original = transport.write.bind(transport);
    vi.spyOn(transport as DeviceTransport, "write").mockImplementation((path, value, onSent, origin) => {
      sent.push([path, value, origin]);
      return original(path, value, onSent);
    });

    store.operation(() => {
      void store.set("a", 3);
      void store.set("b", 3);
    }, "copy");
    await tick();
    // Without an origin, the same edits send the value the rule put there once.
    store.operation(() => {
      void store.set("a", 4);
      void store.set("b", 4);
    });
    await tick();
    expect(sent).toEqual([
      ["b", 3, undefined],
      ["a", 3, "copy"],
      ["b", 3, "copy"],
      ["b", 4, undefined],
      ["a", 4, undefined],
    ]);
  });

  it("settles rather than looping when a rule points back at the write", async () => {
    const { store, transport } = simStore([
      ["a", 0],
      ["b", 0],
    ]);
    await store.attach(transport);
    const changed: ParamPath[] = [];
    store.onChange((paths) => changed.push(...paths));
    // Each path answers with the other, which is the shape a mirrored pair has.
    store.setWriteRule((path, value) => [[path === "a" ? "b" : "a", value]]);

    await store.set("a", 5);
    expect([store.num("a"), store.num("b")]).toEqual([5, 5]);
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect([...changed].sort()).toEqual(["a", "b"]);
  });

  it("settles rather than looping when a rule points back at a path whose write the device has not answered", async () => {
    const device = heldDevice([
      ["a", 0],
      ["b", 0],
    ]);
    const { store } = await storeOn(device);
    store.setWriteRule((path, value) => [[path === "a" ? "b" : "a", value]]);

    void store.set("a", 5);
    void store.set("a", 6);

    expect([store.num("a"), store.num("b")]).toEqual([6, 6]);
    expect(device.writes.map((w) => [w.path, w.value])).toEqual([
      ["b", 5],
      ["a", 5],
      ["b", 6],
      ["a", 6],
    ]);
  });

  it("coalesces a burst of changes into one notification", async () => {
    const { store, transport } = simStore([["a", 1]]);
    await store.attach(transport);
    const listener = vi.fn();
    store.onChange(listener);

    void store.set("a", 2);
    void store.set("b", 3);
    void store.set("c", 4);
    store.flush();

    expect(listener).toHaveBeenCalledTimes(1);
    expect([...(listener.mock.calls[0]?.[0] as Set<string>)]).toEqual(["a", "b", "c"]);
  });

  it("holds the notification back over a batch of awaited writes, and delivers it once when the batch settles or throws", async () => {
    const { store, transport } = simStore([["a", 1]]);
    await store.attach(transport);
    store.flush();
    const seen: string[][] = [];
    store.onChange((paths) => seen.push([...paths]));

    // A change made just before the batch waits for it too.
    void store.set("a", 2);
    await store.batch(async () => {
      for (const [p, v] of [["b", 3], ["c", 4]] as const) {
        await store.restore(p, v);
        await new Promise((resolve) => setTimeout(resolve, 0));
      }
      await store.batch(async () => {
        await store.restore("d", 5);
      });
      expect([seen, store.get("d", 0)], "nothing told while it runs, every value in place").toEqual([[], 5]);
    });
    expect(seen, "once, when it settles").toEqual([["a", "b", "c", "d"]]);

    await expect(
      store.batch(async () => {
        await store.restore("e", 6);
        throw new Error("refused");
      }),
    ).rejects.toThrow("refused");
    void store.set("f", 7);
    await Promise.resolve();
    expect(seen.slice(1), "a batch that throws delivers too, and lets go").toEqual([["e"], ["f"]]);
  });

  it("enumerates a subtree without matching a same-prefixed sibling", async () => {
    const { store, transport } = simStore([
      ["ch.ch1.level", 0],
      ["ch.ch1.gate.on", false],
      ["ch.ch11.level", 0],
    ]);
    await store.attach(transport);

    expect(store.pathsUnder("ch.ch1").sort()).toEqual(["ch.ch1.gate.on", "ch.ch1.level"]);
  });
});

describe("DeviceStore locks", () => {
  it("refuses an edit of a held path, sending nothing, until the hold is let go", async () => {
    const { transport, writes } = heldDevice([["a", 1], ["b", 1]]);
    const store = new DeviceStore();
    await store.attach(transport);
    const release = store.setLocked((path) => path === "a");

    await store.set("a", 2);
    void store.set("b", 2);
    expect(store.num("a"), "the held path keeps what it held").toBe(1);
    expect(store.num("b")).toBe(2);
    expect(writes.map((w) => w.path)).toEqual(["b"]);

    release();
    void store.set("a", 3);
    expect(store.num("a")).toBe(3);
    expect(writes.map((w) => w.path)).toEqual(["b", "a"]);
  });

  it("takes an operation that edits a held path to the value it holds, writing nothing to that path", async () => {
    const { transport, writes } = heldDevice([["a", 1], ["b", 1]]);
    const store = new DeviceStore();
    await store.attach(transport);
    store.setLocked((path) => path === "a");

    store.operation(() => {
      void store.set("a", 1);
      void store.set("b", 2);
    });
    await tick();
    expect([store.num("a"), store.num("b")]).toEqual([1, 2]);
    expect(writes.map((w) => [w.path, w.value])).toEqual([["b", 2]]);

    store.operation(() => {
      void store.set("a", 3);
      void store.set("b", 3);
    });
    await tick();
    expect([store.num("a"), store.num("b")], "one that would change it is refused whole").toEqual([1, 2]);
    expect(writes.map((w) => [w.path, w.value])).toEqual([["b", 2]]);
  });

  it("takes an edit that carries the value a held path holds onto it, and refuses one that carries another", async () => {
    const { transport, writes } = heldDevice([["a", 1], ["c", 2]]);
    const store = new DeviceStore();
    await store.attach(transport);
    store.setWriteRule((path, value) => (path === "a" ? [["c", value]] : []));
    store.setLocked((path) => path === "c");

    void store.set("a", 3);
    await tick();
    expect([store.num("a"), store.num("c")], "refused whole").toEqual([1, 2]);
    expect(writes).toEqual([]);

    void store.set("a", 2);
    await tick();
    expect([store.num("a"), store.num("c")]).toEqual([2, 2]);
    expect(writes.map((w) => [w.path, w.value]), "the held path is not written").toEqual([["a", 2]]);
  });

  it("refuses an operation that edits a held path to the value it holds while a write of it awaits the device", async () => {
    const { transport, writes } = heldDevice([["a", 1], ["b", 1]]);
    const store = new DeviceStore();
    await store.attach(transport);
    void store.set("a", 2);
    store.setLocked((path) => path === "a");

    store.operation(() => {
      void store.set("a", 2);
      void store.set("b", 2);
    });
    await tick();
    expect(store.num("b"), "the edit would send the held path again").toBe(1);
    expect(writes.map((w) => [w.path, w.value])).toEqual([["a", 2]]);
  });

  it("holds nothing once it is handed no function", async () => {
    const { transport, writes } = heldDevice([["a", 1]]);
    const store = new DeviceStore();
    await store.attach(transport);
    store.setLocked((path) => path === "a");
    store.setLocked(null);

    void store.set("a", 2);
    expect(store.num("a")).toBe(2);
    expect(writes.map((w) => w.path)).toEqual(["a"]);
  });

  it("puts the mirror back, sending nothing, when an operation throws part-way", async () => {
    const { transport, writes } = heldDevice([["a", 1], ["b", 1]]);
    const store = new DeviceStore();
    await store.attach(transport);

    expect(() =>
      store.operation(() => {
        void store.set("a", 2);
        throw new Error("the screen gave up");
      }),
    ).toThrow("the screen gave up");
    expect(store.num("a"), "the edit made before the throw is undone").toBe(1);
    expect(writes).toEqual([]);

    void store.set("b", 2);
    expect(writes.map((w) => w.path), "the next edit is an operation of its own").toEqual(["b"]);
  });
});

describe("DeviceStore.writesOf", () => {
  it("counts every path an operation's edits would write, the writes the rule carries included, writing none of them", async () => {
    const { transport, writes } = heldDevice([["a", 1], ["b", 1], ["c", 1]]);
    const store = new DeviceStore();
    await store.attach(transport);
    store.setWriteRule((path, value) => (path === "a" ? [["c", value]] : []));
    const heard = vi.fn();
    store.onChange(heard);

    const counted = store.writesOf(() =>
      store.operation(() => {
        void store.set("a", 2);
        void store.set("b", 1);
        // An edit reads what an edit before it took.
        if (store.num("a") === 2) void store.set("d", 3);
      }),
    );
    await tick();
    expect(counted, "b holds 1 already, so its edit writes nothing").toEqual(["a", "c", "d"]);
    expect([store.num("a"), store.num("b"), store.num("c"), store.has("d")], "the mirror is as it was").toEqual([1, 1, 1, false]);
    expect(writes, "nothing reached the device").toEqual([]);
    expect(heard, "and no listener heard of it").not.toHaveBeenCalled();

    void store.set("a", 2);
    expect(writes.map((w) => w.path).sort(), "an edit after it writes as ever").toEqual(["a", "c"]);
  });

  it("counts a path the page holds shut", async () => {
    const { transport } = heldDevice([["a", 1]]);
    const store = new DeviceStore();
    await store.attach(transport);
    store.setLocked((path) => path === "a");
    expect(store.writesOf(() => void store.set("a", 2))).toEqual(["a"]);
  });

  it("counts an edit of the value a path holds already only while a write of it awaits the device", async () => {
    const { transport, writes } = heldDevice([["a", 1]]);
    const store = new DeviceStore();
    await store.attach(transport);
    expect(store.writesOf(() => void store.set("a", 1))).toEqual([]);

    void store.set("a", 2);
    expect(store.writesOf(() => void store.set("a", 2)), "the edit would send it again").toEqual(["a"]);
    writes[0]!.take();
    await tick();
    expect(store.writesOf(() => void store.set("a", 2))).toEqual([]);
  });

  it("counts the edits of a count taken inside an operation in the count around it, the inner count naming none", async () => {
    const { transport, writes } = heldDevice([["a", 1], ["b", 1]]);
    const store = new DeviceStore();
    await store.attach(transport);
    let inner: string[] | undefined;
    const counted = store.writesOf(() => {
      void store.set("a", 2);
      inner = store.writesOf(() => void store.set("b", 2));
    });
    await tick();
    expect([counted, inner]).toEqual([["a", "b"], []]);
    expect([store.num("a"), store.num("b"), writes], "nothing written").toEqual([1, 1, []]);
  });

  it("refuses an operation that returns a promise, with the mirror put back", async () => {
    const { transport } = heldDevice([["a", 1]]);
    const store = new DeviceStore();
    await store.attach(transport);
    expect(() =>
      store.writesOf((async () => {
        void store.set("a", 2);
      }) as () => void),
    ).toThrow("writesOf counts a synchronous op");
    expect(store.num("a")).toBe(1);
  });
});

describe("SimTransport", () => {
  it("marks its own write echoes and a device-side change differently", async () => {
    const transport = new SimTransport([["p", 1]]);
    const seen: Notify[] = [];
    transport.onNotify((n) => seen.push(n));

    await transport.write("p", 2);
    transport.inject("p", 3);

    expect(seen.map((n) => n.echo)).toEqual([true, false]);
  });

  it("resolves a write with the value it holds after it", async () => {
    const transport = new SimTransport([["p", 1]]);

    await expect(transport.write("p", 2)).resolves.toBe(2);
  });

  it("puts on the store's screen a change made while a write to the value awaits its answer", async () => {
    const transport = new SimTransport([["p", 1]]);
    const store = new DeviceStore();
    await store.attach(transport);

    const write = store.set("p", 2);
    transport.inject("p", 5);
    await write;

    expect([store.num("p"), transport.peek("p")]).toEqual([5, 5]);
  });

  it("stops notifying after close", async () => {
    const transport = new SimTransport([["p", 1]]);
    const seen: Notify[] = [];
    transport.onNotify((n) => seen.push(n));
    transport.close();

    transport.inject("p", 2);
    await expect(transport.write("p", 3)).rejects.toThrow("transport closed");

    expect(seen).toHaveLength(0);
  });
});
